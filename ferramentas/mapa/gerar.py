"""Empacota cada km² do litoral num binário enxuto: relevo, cor, piso, vias, cruzamentos, guias, prédios e árvores."""
import gzip
import io
import json
import pickle
import re
import sys
import time
from multiprocessing import Pool

import numpy as np
import shapely
from PIL import Image
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from shapely import LineString, Polygon
from shapely.ops import substring, unary_union

from base import BLOCO, CACHE, SAIDA, pasta
from relevo import FOLGA, MACRO, N, PASSO, suave

G = 8                      # passo do relevo no jogo
LADO = BLOCO // G + 1      # 129, do jeito que o martini gosta
Q = 16                     # 1/16 m nas coordenadas
COD = {"água": 0, "areia": 1, "grama": 2, "restinga": 3, "mata": 4, "terra": 5, "rocha": 6, "urbano": 7, "lavoura": 8, "brejo": 9, "cimento": 10}
WC = {10: 4, 20: 3, 30: 2, 40: 8, 50: 7, 60: 5, 70: 5, 80: 0, 90: 9, 95: 9, 100: 2, 0: 0}
AREA = {"beach": 1, "sand": 1, "dune": 1, "shoal": 1, "bare_rock": 6, "cliff": 6, "scrub": 3, "heath": 3, "wood": 4, "forest": 4, "wetland": 9,
        "grass": 2, "meadow": 2, "grassland": 2, "pitch": 2, "park": 2, "golf_course": 2, "garden": 2, "recreation_ground": 2, "quarry": 5, "construction": 5,
        "parking": 10, "apron": 10, "runway": 10, "taxiway": 10, "port": 10, "farmland": 8, "orchard": 8}
ORLA = re.compile(r"Beira.?Mar|Praiana|Dante Michelini|Gil Veloso|Saturnino|Orla|Estudante|Atl[âa]ntica|Oce[âa]nica|Itaparica|Castelo Branco|Beira Rio", re.I)
g_ = {}


def carrega():
    if g_:
        return
    ar = pickle.load(open(CACHE / "vias.pkl", "rb"))
    num = {}
    for a in ar:
        a["na"], a["nb"] = num.setdefault(a["a"], len(num)), num.setdefault(a["b"], len(num))
    grau = np.zeros(len(num), int)
    for a in ar:
        grau[a["na"]] += 1
        grau[a["nb"]] += 1
    prox = len(num)
    # rodovia comprida vira gomo de ~350 m, senão um bloco carrega estrada de outro município
    pedacos = []
    for a in ar:
        a["fa"], a["fb"] = grau[a["na"]] > 1, grau[a["nb"]] > 1
        L = a["s"][-1]
        n = max(1, int(round(L / 350)))
        if n == 1:
            pedacos.append(a)
            continue
        cortes = [int(np.argmin(np.abs(a["s"] - L * k / n))) for k in range(n + 1)]
        cortes = sorted(set(cortes))
        ant = a["na"]
        for k in range(len(cortes) - 1):
            i, j = cortes[k], cortes[k + 1]
            fim = a["nb"] if k == len(cortes) - 2 else prox
            if fim == prox:
                prox += 1
            p = dict(a, p=a["p"][i:j + 1], zd=a["zd"][i:j + 1], s=a["s"][i:j + 1] - a["s"][i], na=ant, nb=fim)
            p["emenda_a"], p["emenda_b"] = k > 0, k < len(cortes) - 2
            pedacos.append(p)
            ant = fim
    preferencia(pedacos)
    linhas = np.array([LineString(a["p"]) for a in pedacos])
    meio = shapely.get_coordinates(shapely.line_interpolate_point(linhas, .5, normalized=True))
    peg = pickle.load(open(CACHE / "pegadas.pkl", "rb"))
    osm = pickle.load(open(CACHE / "osm.pkl", "rb"))
    areas = [(AREA[v], Polygon(a, b).buffer(0), k) for (k, v), a, b, _ in osm["areas"] if v in AREA and len(a) > 3]
    ordem = {1: 5, 6: 6, 10: 7}
    areas.sort(key=lambda x: ordem.get(x[0], 1 if x[0] in (4, 8) else 2))
    pts = [(e, n, t) for _, e, n, t in osm["pontos"] if t.get("highway") in ("traffic_signals", "crossing", "bus_stop", "speed_camera") or t.get("traffic_calming") or t.get("natural") == "tree"]
    g_.update(ar=pedacos, linhas=linhas, meio=meio, arv=shapely.STRtree(linhas), peg=peg, arvp=shapely.STRtree(peg["geo"]), cp=shapely.get_coordinates(shapely.centroid(peg["geo"])),
              areas=[a[1] for a in areas], cods=[a[0] for a in areas], arva=shapely.STRtree([a[1] for a in areas]),
              pts=np.array([(e, n) for e, n, _ in pts]), tpts=[t for *_, t in pts])


def preferencia(pedacos):
    """Quem tem a vez em cada esquina: segue a via mais importante que passa reto. O resto cede e ganha retenção com PARE."""
    nos = {}
    for i, a in enumerate(pedacos):
        a["cede"], p = 0, a["p"]
        if a["c"] > 5:                               # trilha não manda em ninguém
            continue
        k = min(2, len(p) - 1)
        for fim, o, q in ((0, p[0], p[k]), (1, p[-1], p[-1 - k])):
            nos.setdefault(a["nb"] if fim else a["na"], []).append((i, fim, (q - o) / max(np.hypot(*(q - o)), 1e-6)))
    for l in nos.values():
        if len(l) < 3:
            continue
        melhor, manda = None, [min(range(len(l)), key=lambda k: pedacos[l[k][0]]["c"])]
        for x in range(len(l)):
            for y in range(x):
                a, b, reto = pedacos[l[x][0]], pedacos[l[y][0]], -float(l[x][2] @ l[y][2])
                if reto < .5:
                    continue
                nota = (not (a["rot"] and b["rot"]), max(a["c"], b["c"]), a["nome"] != b["nome"] or not a["nome"], -min(a["nf"], b["nf"]), -min(a["meia"], b["meia"]), -round(reto, 2), a["nome"])
                if melhor is None or nota < melhor:
                    melhor, manda = nota, [x, y]
        for k, (i, fim, d) in enumerate(l):
            # quem chega quase de lado tá entrando na mesma pista, não cruzando
            if k not in manda and max(-float(d @ l[m][2]) for m in manda) < .82:
                pedacos[i]["cede"] |= 1 << fim


# ---------------------------------------------------------------- relevo casado com as ruas
def conforma(m):
    arq = pasta("relevo8") / f"{m[0]}_{m[1]}.npy"
    if arq.exists():
        return np.load(arq)
    x0, y0 = m[0] * MACRO, m[1] * MACRO
    f = CACHE / "relevo4" / f"{m[0]}_{m[1]}.npz"
    z4 = np.load(f)["z"].astype("f4") / 32 if f.exists() else np.full((N, N), 2.4, "f4")
    b = FOLGA // PASSO
    z = nd.gaussian_filter(z4, .7)[b:N - b:2, b:N - b:2].astype("f8")
    n = MACRO // G + 1
    cx = shapely.box(x0 - 60, y0 - 60, x0 + MACRO + 60, y0 + MACRO + 60)
    ps, zs, hs, pb, zb, hb = [], [], [], [], [], []
    for i in g_["arv"].query(cx):
        a = g_["ar"][i]
        s = np.arange(0, a["s"][-1] + 1.4, 2.8)
        s[-1] = min(s[-1], a["s"][-1])
        q = np.c_[np.interp(s, a["s"], a["p"][:, 0]), np.interp(s, a["s"], a["p"][:, 1])]
        zz = np.interp(s, a["s"], a["zd"])
        alvo = (pb, zb, hb) if a["ponte"] else (ps, zs, hs)
        alvo[0].append(q); alvo[1].append(zz); alvo[2].append(np.full(len(s), a["meia"]))
    gx, gy = np.meshgrid(x0 + np.arange(n) * G, y0 + np.arange(n)[::-1] * G)
    nos = np.c_[gx.ravel(), gy.ravel()]
    if ps:
        P, Z, H = np.vstack(ps), np.concatenate(zs), np.concatenate(hs)
        d, k = cKDTree(P).query(nos, k=min(14, len(P)), distance_upper_bound=36)
        ok = np.isfinite(d)
        k = np.where(ok, k, 0)
        w = np.where(ok, 1 / (d ** 2 + 2) ** 2, 0)
        sw = w.sum(1)
        zr = np.where(sw > 0, (w * Z[k]).sum(1) / np.maximum(sw, 1e-12), 0)
        beira = np.where(ok, d - H[k], 99).min(1)
        mistura = np.where(sw > 0, 1 - suave(9.5, 26, beira), 0)
        z = (z.ravel() * (1 - mistura) + zr * mistura).reshape(n, n)
    if pb:                                           # debaixo do viaduto o chão respeita o vão
        P, Z, H = np.vstack(pb), np.concatenate(zb), np.concatenate(hb)
        d, k = cKDTree(P).query(nos, k=1, distance_upper_bound=20)
        ok = np.isfinite(d)
        k = np.where(ok, k, 0)
        perto = ok & (d < H[k] + 7)
        zf = z.ravel()
        z = np.where(perto, np.minimum(zf, Z[k] - .55), zf).reshape(n, n)
    np.save(arq, z.astype("f4"))
    return z.astype("f4")


# ---------------------------------------------------------------- cruzamentos e guias
def quebra(p, lim=60, prof=0, minimo=.35):
    """Polígono sem furo e com poucos vértices: o corta-orelha do worker agradece."""
    if p.is_empty or p.area < minimo:
        return []
    if p.geom_type != "Polygon":
        return [x for q in getattr(p, "geoms", []) for x in quebra(q, lim, prof, minimo)]
    if (len(p.exterior.coords) <= lim and not p.interiors) or prof > 9:
        return [Polygon(p.exterior)]
    a, b, c, d = p.bounds
    if c - a > d - b:
        x = (a + c) / 2 if not p.interiors else p.interiors[0].centroid.x
        cortes = (shapely.box(a - 1, b - 1, x, d + 1), shapely.box(x, b - 1, c + 1, d + 1))
    else:
        y = (b + d) / 2 if not p.interiors else p.interiors[0].centroid.y
        cortes = (shapely.box(a - 1, b - 1, c + 1, y), shapely.box(a - 1, y, c + 1, d + 1))
    return [x for q in cortes for x in quebra(p.intersection(q), lim, prof + 1, minimo)]


def vagos(U, cx):
    """Terra estreita entre duas pistas. Canteiro de avenida comprida nem sempre fecha dentro do quadro, então vale o aberto na moldura tb."""
    r = []
    for f in shapely.get_parts(cx.difference(U)):
        if f.geom_type != "Polygon" or f.area > 60000 or f.area < .2:
            continue
        toca = f.boundary.intersection(cx.boundary).length
        larg = 2 * f.area / max(f.length - toca, 1)
        if larg > 8.5 or toca > larg * 3:
            continue
        geo = g_["peg"]["geo"][g_["arvp"].query(f, predicate="intersects")]
        if len(geo) and shapely.area(shapely.intersection(geo, f)).sum() > .05 * f.area:
            continue
        r.append(f)
    return r


def canteiro(f):
    """(pedaços com a ponta arredondada, a união deles)"""
    a = shapely.simplify(f.buffer(-.42, quad_segs=3).buffer(.41, quad_segs=3), .03)
    l = [q for q in shapely.get_parts(a) if q.geom_type == "Polygon" and q.area > 2.5]
    return l, unary_union(l) if l else Polygon()


def segmentos(g):
    l = [shapely.get_coordinates(p) for p in shapely.get_parts(g)]
    return shapely.linestrings(np.concatenate([np.stack([p[:-1], p[1:]], 1) for p in l if len(p) > 1]))


def passeio(p, U, arv, chao, beira):
    """Calçada e acostamento com largura viva: aperta no muro, no poste e no bico da quadra em vez de atravessar a rua de trás."""
    ar, ped = g_["ar"], g_["arvp"]
    c, f = np.array(p.interpolate(.5, normalized=True).coords[0]), np.array(p.interpolate(min(p.length, p.length / 2 + .2)).coords[0])
    if not shapely.contains_xy(U, *(c + np.array([c[1] - f[1], f[0] - c[0]]) * .5)):
        p = p.reverse()                              # asfalto sempre na esquerda, senão metade das calçadas nasce do avesso
    anel = p.is_ring
    sv = np.r_[0, np.cumsum(np.hypot(*np.diff(np.array(p.coords), axis=0).T))]
    s = np.r_[sv, np.linspace(0, p.length, max(2, int(p.length / 4) + 1))]
    fixo = np.r_[np.ones(len(sv), bool), np.zeros(len(s) - len(sv), bool)]
    od = np.argsort(s, kind="stable")
    s, fixo = s[od], fixo[od]
    fica = np.r_[True, np.diff(s) > .05]
    fica[-1] = True
    s, fixo = s[fica], fixo[fica]
    fixo[0] = fixo[-1] = True
    n = len(s)
    q = shapely.get_coordinates(shapely.line_interpolate_point(p, s))
    em = lambda v: shapely.get_coordinates(shapely.line_interpolate_point(p, v % p.length if anel else np.clip(v, 0, p.length)))
    t = em(s + .3) - em(s - .3)
    t /= np.maximum(np.hypot(*t.T), 1e-6)[:, None]
    nrm = np.c_[t[:, 1], -t[:, 0]]
    pts = shapely.points(q)
    folga = np.full(n, 9.0)
    (r, _), d = ped.query_nearest(pts, max_distance=6, return_distance=True, all_matches=False)
    folga[r] = d
    livre = np.full(n, 30.0)                         # até a rua de trás
    raio = shapely.linestrings(np.stack([q + nrm * .25, q + nrm * 11], 1))
    r, k = beira[0].query(raio, predicate="intersects")
    np.minimum.at(livre, r, shapely.distance(pts[r], shapely.intersection(raio[r], beira[1][k])))
    tipo, larg = np.zeros(n, int), np.zeros(n)
    for i, k in enumerate(arv.nearest(pts)):
        a = ar[chao[int(k)]]
        if a["sup"] in (4, 5) and not a["urb"]:
            larg[i] = 1.0
        elif a["urb"] or a["c"] == 5:
            tipo[i], larg[i] = 1, 4.8 if a["c"] <= 3 and ORLA.search(a["nome"]) and folga[i] > 8 else 2.4 if a["c"] > 2 else 3.0
        else:
            larg[i] = 1.3 if a["c"] > 1 else 2.0
    # o tipo só troca se durar: calçada de 5 m no meio do acostamento é erro, não obra
    b = np.r_[0, np.flatnonzero(np.diff(tipo)) + 1, n]
    for i, j in zip(b[:-1], b[1:]):
        if j - i < n and s[j - 1] - s[i] < 9:
            tipo[i:j] = tipo[i - 1] if i else tipo[min(j, n - 1)]
    larg = np.where((tipo == 1) & (larg < 2.4), 2.4, larg)
    teto = np.where(tipo == 1, livre / 2 - .02, livre / 4.6)
    w = np.where(tipo == 1, np.maximum(np.minimum(larg, folga - .15), .9), larg)
    w = np.minimum(w, teto)
    modo = "wrap" if anel else "edge"
    e = np.pad(w[:-1] if anel else w, 2, mode=modo)
    m = np.minimum(np.minimum(e[1:-3], e[2:-2]), e[3:-1])
    e = np.pad(m, 1, mode=modo)
    m = (e[:-2] + 2 * e[1:-1] + e[2:]) / 4
    w = np.clip(np.minimum(np.r_[m, m[0]] if anel else m, np.maximum(teto, .1)), .1, 9)
    saida, b = [], np.r_[0, np.flatnonzero(np.diff(tipo)) + 1, n]
    for i, j in zip(b[:-1], b[1:]):
        j = min(j + 1, n)                            # o ponto da troca é dos dois
        if j - i < 2:
            continue
        guarda = fixo[i:j].copy()
        guarda[0] = guarda[-1] = True
        while True:                                  # só fica o ponto que muda a largura de verdade
            k = np.flatnonzero(guarda)
            erro = np.abs(w[i:j] - np.interp(s[i:j], s[i:j][k], w[i:j][k]))
            pior = int(erro.argmax())
            if erro[pior] < .09 or guarda[pior]:
                break
            guarda[pior] = True
        saida.append((int(tipo[i]), w[i:j][guarda], q[i:j][guarda]))
    return saida


def comprido(f):
    """Canteiro curto é tira de largura constante. Bico de entroncamento e canto de esquina afinam, esses viram asfalto."""
    if f.area < 11:
        return False
    r = shapely.length(shapely.maximum_inscribed_circle(f, tolerance=.1))
    return .45 < r < 2 and f.area > .8 * 2 * r * (f.length / 2 - 2 * r)


def rasante(i, k):
    """As duas vias dividem um nó e saem dele com menos de 37° entre si."""
    a, b = g_["ar"][i], g_["ar"][k]
    for no in {a["na"], a["nb"]} & {b["na"], b["nb"]}:
        u, v = ((q["p"][min(2, len(q["p"]) - 1)] - q["p"][0]) if q["na"] == no else (q["p"][-1 - min(2, len(q["p"]) - 1)] - q["p"][-1]) for q in (a, b))
        if u @ v > .8 * np.hypot(*u) * np.hypot(*v):
            return True
    return False


def cruza(i, c, d, chao, L, arv):
    """Dos pontos com a beirada coberta por outro asfalto, quais são cruzamento mesmo. Pista paralela encostada não é."""
    ar, m = g_["ar"], g_["ar"][i]["meia"]
    pts = shapely.points(c)
    r, o = arv.query(pts, predicate="dwithin", distance=m + 22)
    q = np.array([chao[k] != i for k in o], bool)
    r, o = r[q], o[q]
    if not len(r):
        return np.ones(len(c), bool)
    dono, C = np.array([chao[k] for k in o]), shapely.length(L[o])
    s = shapely.line_locate_point(L[o], pts[r])
    em = lambda v: shapely.get_coordinates(shapely.line_interpolate_point(L[o], v))
    t = em(np.minimum(s + .8, C)) - em(np.maximum(s - .8, 0))
    t /= np.maximum(np.hypot(*t.T), 1e-6)[:, None]
    reto = np.abs(np.einsum("ij,ij->i", t, d[r]))
    m2 = np.array([ar[k]["meia"] for k in dono])
    longe = shapely.distance(pts[r], L[o]) - m2
    nos = {ar[i]["na"], ar[i]["nb"]}
    segue = ((s < .5) | (s > C - .5)) & np.array([bool(nos & {ar[k]["na"], ar[k]["nb"]}) for k in dono]) & (reto > .8)
    # saem do mesmo nó quase pro mesmo lado: não é continuação, é uma entrando de raspão na outra. sem isso a rua de barro subia no meio da avenida
    raspa = np.array([rasante(i, k) for k in dono])
    segue &= ~raspa
    torta = (reto < .94) & (longe < m + 4.3 * (1 + reto) + .1) & ~segue & ~raspa
    monta = ((reto >= .94) | raspa) & (longe - m < -.05) & ~segue
    # duas pistas uma em cima da outra por muito tempo: a mais importante fica com a faixa
    vez = lambda k: (ar[k]["c"], -ar[k]["nf"], -ar[k]["meia"], k)
    for k in np.unique(dono[monta]):
        w = monta & (dono == k)
        if (w.sum() > 50 or raspa[w].any()) and vez(i) < vez(k):
            monta &= ~w
    fecha = np.zeros(len(c), bool)
    fecha[r[torta | monta]] = True
    return fecha


def malha(bx, by):
    x0, y0 = bx * BLOCO, by * BLOCO
    cx = shapely.box(x0 - 70, y0 - 70, x0 + BLOCO + 70, y0 + BLOCO + 70)
    miolo = shapely.box(x0, y0, x0 + BLOCO, y0 + BLOCO)
    idx = g_["arv"].query(cx)
    ar, linhas = g_["ar"], g_["linhas"]
    donos = [i for i in idx if x0 <= g_["meio"][i][0] < x0 + BLOCO and y0 <= g_["meio"][i][1] < y0 + BLOCO]
    chao = [i for i in idx if not ar[i]["ponte"]]
    vaos = {i: (0.0, ar[i]["s"][-1]) for i in donos}
    areas, guias = [], []
    if not chao:
        return donos, vaos, areas, guias, None
    m = np.array([ar[i]["meia"] for i in chao])
    L = linhas[chao]
    corpos = shapely.buffer(L, m, cap_style="flat", join_style="round", quad_segs=4)
    nos = {}
    for i in chao:
        a = ar[i]
        for no, q, livre in ((a["na"], a["p"][0], a["fa"] or a.get("emenda_a")), (a["nb"], a["p"][-1], a["fb"] or a.get("emenda_b"))):
            if livre:
                v = nos.setdefault(no, [q, 9, 0])
                v[1], v[2] = min(v[1], a["meia"]), v[2] + 1
    discos = [shapely.Point(q).buffer(r * .985, quad_segs=5) for q, r, k in nos.values() if k > 1]
    U = unary_union([*corpos, *discos]).buffer(.3, quad_segs=2).buffer(-.3, quad_segs=2)
    R = 4.2
    filete = shapely.get_parts(U.buffer(R, quad_segs=3).buffer(-R, quad_segs=3).difference(U))
    U = unary_union([U, *[f.buffer(.02) for f in filete if .05 < f.area < 42 and not comprido(f)]]).buffer(0)
    U = shapely.simplify(U, .05)
    shapely.prepare(U)
    fitas, lado = [], shapely.STRtree(L)
    for i in chao:
        a = ar[i]
        C = a["s"][-1]
        s = np.arange(0, C + .5, 1.0)
        s[-1] = C
        c = shapely.get_coordinates(shapely.line_interpolate_point(linhas[i], s))
        d = shapely.get_coordinates(shapely.line_interpolate_point(linhas[i], np.minimum(s + .5, C))) - shapely.get_coordinates(shapely.line_interpolate_point(linhas[i], np.maximum(s - .5, 0)))
        d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]
        nrm = np.c_[-d[:, 1], d[:, 0]] * (a["meia"] + .14)
        cob = shapely.contains_xy(U, c + nrm) | shapely.contains_xy(U, c - nrm)
        if cob.any():
            cob[cob] = cruza(i, c[cob], d[cob], chao, L, lado)
        livre = np.where(~cob)[0]
        if a.get("emenda_a") and cob[0] and len(livre):
            livre = np.r_[0, livre]
        if a.get("emenda_b") and len(livre):
            livre = np.r_[livre, len(s) - 1]
        if not len(livre):
            vao = (C / 2, C / 2)
        else:
            t0 = 0.0 if livre[0] == 0 else s[livre[0]] + .3
            t1 = C if livre[-1] == len(s) - 1 else s[livre[-1]] - .3
            vao = (t0, t1) if t1 - t0 > 1.5 else (C / 2, C / 2)
        if i in vaos:
            vaos[i] = vao
        if vao[1] > vao[0]:
            fitas.append(substring(linhas[i], *vao).buffer(a["meia"], cap_style="flat", join_style="round", quad_segs=4))
    J = U.difference(unary_union(fitas).buffer(.004)) if fitas else U
    arv = lado

    def dono_de(pt):
        k = arv.nearest(pt)
        return ar[chao[int(k)]]

    def piso_de(p, raio):
        """Encontro de asfalto com terra é do asfalto."""
        perto = [ar[chao[int(k)]] for k in arv.query(p.buffer(raio), predicate="intersects")] or [dono_de(p.representative_point())]
        return min(perto, key=lambda a: (a["c"], a["sup"]))["sup"]

    for p in shapely.get_parts(J):
        if p.geom_type != "Polygon" or p.area < .35:
            continue
        sup = piso_de(p, 1)
        for q in quebra(p):
            k = q.centroid
            if miolo.covers(k):
                areas.append((sup, q))
    vazios = [(f, *canteiro(f)) for f in vagos(U, cx)]
    for f, partes, uniao in vazios:
        # ponta mais fina que um palmo e meio ninguém concreta: vira asfalto
        for q in shapely.get_parts(f.difference(uniao.buffer(.03)).intersection(miolo)):
            if q.geom_type == "Polygon" and q.area > .04:
                areas += [(piso_de(q, 3), k) for k in quebra(q.buffer(.04, join_style="mitre"), minimo=.04)]
        for g in partes:
            tipo = 101 if 2 * g.area / g.length > .8 else 102
            areas += [(tipo, k) for q in shapely.get_parts(g.buffer(-.13, join_style="mitre").intersection(miolo)) for k in quebra(q)]
            for p in shapely.get_parts(shapely.line_merge(g.boundary.intersection(miolo))):
                if p.geom_type != "LineString" or p.length < .3:
                    continue
                c, d = shapely.get_coordinates(shapely.line_interpolate_point(p, [p.length / 2, p.length / 2 + .05]))
                if not shapely.contains_xy(g, *(c + np.array([d[1] - c[1], c[0] - d[0]]))):
                    p = p.reverse()
                guias.append((2, np.full(len(p.coords), .15), np.array(p.coords)))
    borda, lados = U.boundary.intersection(miolo), segmentos(U.boundary)
    beira = shapely.STRtree(lados), lados
    fora = [f.buffer(.06) for f, *_ in vazios]
    # boca de ponte: o asfalto do chão acaba reto ali e a calçada dava a volta por cima da pista
    fora += [linhas[i].buffer(ar[i]["meia"] - .12, cap_style="square") for i in idx if ar[i]["ponte"]]
    if fora:
        borda = borda.difference(unary_union(fora))
    for p in shapely.get_parts(shapely.line_merge(borda)):
        if p.geom_type == "LineString" and p.length > .5:
            guias += passeio(p, U, arv, chao, beira)
    return donos, vaos, areas, guias, U


# ---------------------------------------------------------------- bloco
def orto(m):
    p = CACHE / "orto" / f"{m[0]}_{m[1]}.jpg"
    if not p.exists():
        return None
    im = Image.open(p).convert("RGB")
    return np.asarray(im if im.size == (2048, 2048) else im.resize((2048, 2048)))


def grava(destino, cab, sec):
    corpo, off, mapa = [], 0, {}
    for nome, a in sec.items():
        b = a.tobytes()
        mapa[nome] = [a.dtype.str[1:], off, int(a.size)]
        b += b"\0" * (-len(b) % 4)
        corpo.append(b)
        off += len(b)
    cab = json.dumps({**cab, "s": mapa}, ensure_ascii=False, separators=(",", ":")).encode()
    cab += b" " * (-len(cab) % 4)
    dado = gzip.compress(len(cab).to_bytes(4, "little") + cab + b"".join(corpo), 9, mtime=0)
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_bytes(dado)
    return len(dado)


def delta2(a):
    """Diferença nos dois eixos: planície vira um monte de zero e o gzip faz a festa."""
    a = a.astype("i4")
    d = a.copy()
    d[:, 1:] -= a[:, :-1]
    e = d.copy()
    e[1:] -= d[:-1]
    return e.astype("i2")


def bytes2(a):
    b = np.ascontiguousarray(a).astype("<i2").view("u1").reshape(-1, 2)
    return np.concatenate([b[:, 0], b[:, 1]])


def cat(l, dt="i2", forma=(0,)):
    return np.concatenate(l).astype(dt) if l else np.zeros(forma, dt)


def aneis(l):
    return cat([np.vstack([p[:1], np.diff(p, axis=0)]).ravel() for p in l])


def secoes_rua(x0, y0, areas, guias):
    """gl é a largura de cada vértice, em 1/20 m. gt: 0 acostamento, 1 calçada, 2 meio-fio de canteiro."""
    ip = lambda p: np.round((np.asarray(p) - (x0, y0)) * (Q, Q)).astype("i4")
    ja, gu = [ip(shapely.geometry.polygon.orient(q, 1).exterior.coords[:-1]) for _, q in areas], [ip(c) for *_, c in guias]
    return {
        "jt": np.array([t for t, _ in areas], "u1"), "jn": np.array([len(q) for q in ja], "u1"), "jxy": bytes2(aneis(ja)),
        "gt": np.array([t for t, *_ in guias], "u1"), "gl": np.concatenate([np.clip(np.round(l * 20), 1, 255) for _, l, _ in guias] or [np.zeros(0)]).astype("u1"),
        "gn": np.array([len(q) for q in gu], "u2"), "gxy": bytes2(aneis(gu)),
    }


def gramado(piso, foto, bx, by):
    """Pro satélite tudo que não é mato é cidade. Sem prédio por perto e com cara de verde na foto, é gramado de orla."""
    j, i = np.where(piso == 7)
    if not len(j):
        return piso
    perto = np.zeros(len(j), bool)
    perto[g_["arvp"].query(shapely.points(bx * BLOCO + i * 8 + 4, (by + 1) * BLOCO - j * 8 - 4), predicate="dwithin", distance=38)[0]] = True
    c = foto.reshape(128, 2, 128, 2, 3).astype("f4").mean((1, 3))[j, i]
    k = ~perto & (c[:, 1] - (c[:, 0] + c[:, 2]) / 2 > 2) & (c.mean(1) < 128)
    piso = piso.copy()
    piso[j[k], i[k]] = 2
    return piso


def solo(bx, by):
    ns, fs = BLOCO // G, CACHE / "solo" / f"{bx // 4}_{by // 4}.npy"
    qx, qy = (bx % 4) * ns, (3 - by % 4) * ns
    return np.load(fs)[qy:qy + ns, qx:qx + ns] if fs.exists() else np.full((ns, ns), 30, "u1")


def mangue(piso, wc, foto, mata, bx, by):
    """Beirada de baía não é praia. Onde a regra da costa jogou areia dentro da baía de Vitória, ou em cima de brejo, vira mangue; colado na cidade vira gramado com pedra na beira."""
    e, n = np.meshgrid(bx * BLOCO + np.arange(128) * 8 + 4, (by + 1) * BLOCO - np.arange(128) * 8 - 4)
    baia = (n > 7749500) & (n < 7766000) & ((e < 363900) | ((e < 364400) & (n > 7757600)))
    troca = (piso == 1) & (baia | np.isin(wc, (90, 95)))
    if not troca.any() and not (wc == 95).any():
        return piso, mata
    cidade = nd.binary_dilation(piso == 7, iterations=4) & baia
    agua = nd.binary_dilation(piso == 0, iterations=1)
    novo = np.where(troca, np.where(cidade, np.where(agua, 6, 2), 9), piso).astype("u1")
    c = foto.reshape(128, 2, 128, 2, 3).astype("f4").mean((1, 3))
    # lama aparece cinza na foto; copa de mangue é escura e puxa pro verde
    copa = np.clip((c[..., 1] - np.maximum(c[..., 0], c[..., 2])) / 7 + (92 - c.mean(-1)) / 60, 0, 1) * (troca & (novo == 9))
    # tem faixa de voo em que o mangue saiu azul e a conta do verde deu zero: 830 ha pelados no Lameirão. quem desempata é o satélite
    certo = (wc == 95) & (novo == 9) & (c.mean(-1) < 74)
    copa = np.maximum(copa, certo * (.66 + .34 * lattice(e, n, 23, 5)))
    copa = copa.reshape(64, 2, 64, 2).mean((1, 3)).ravel()
    return novo, np.maximum(mata, np.round(copa * 15).astype("u1"))


def rebaixa(sec):
    """Casa no meio da mata vinha com a altura da copa: na crista do Convento tinha uma caixa preta de 19 m."""
    if not len(sec.get("pn", ())):
        return 0
    b, n = sec["pxy"], sec["pn"].astype("i4")
    d = (b[:len(b) // 2].astype("i4") | b[len(b) // 2:].astype("i4") << 8).astype("i2").astype("i4").reshape(-1, 2)
    mato, tipo, alt, ini, tot = np.isin(sec["piso"].reshape(128, 128), (3, 4)), sec["pt"].copy(), sec["ph"].copy(), 0, 0
    for i, k in enumerate(n):
        c = np.cumsum(d[ini:ini + k], axis=0) / 8
        ini += k
        if alt[i] < 14 or tipo[i] & 16 or tipo[i] & 7 == 4:
            continue
        x, y = c.T
        if abs(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1))) / 2 > 260:
            continue
        q, l = int(x.mean()) >> 3, int(BLOCO - y.mean()) >> 3
        if mato[max(l - 3, 0):l + 4, max(q - 3, 0):q + 4].mean() > .7:
            tipo[i], alt[i], tot = tipo[i] & 8, 7 + i % 6, tot + 1
    if tot:
        sec["pt"], sec["ph"] = tipo, alt
    return tot


def so_mato(b):
    arq = SAIDA / "b" / f"{b[0]}_{b[1]}.bin"
    cab, sec = abre(arq)
    m = rebaixa(sec)
    if m:
        grava(arq, cab, sec)
    return m


def abre(arq):
    d = gzip.decompress(arq.read_bytes())
    n = int.from_bytes(d[:4], "little")
    cab = json.loads(d[4:4 + n])
    return cab, {k: np.frombuffer(d, t if t.endswith("1") else "<" + t, q, 4 + n + o) for k, (t, o, q) in cab.pop("s").items()}


def so_mangue(b):
    arq = SAIDA / "b" / f"{b[0]}_{b[1]}.bin"
    cab, sec = abre(arq)
    antes = sec["piso"].reshape(128, 128)
    novo, mata = mangue(antes, solo(*b), np.asarray(Image.open(io.BytesIO(sec["cor"].tobytes())).convert("RGB")), sec["mata"], *b)
    m = int((novo != antes).sum() + (mata != sec["mata"]).sum())
    if m:
        sec["piso"], sec["mata"] = novo.ravel(), mata
        grava(arq, cab, sec)
    return m


def lattice(e, n, passo, s):
    """Ruído pregado na coordenada do mundo, senão cada bloco sorteava o seu e a emenda aparecia."""
    x, y = e / passo, n / passo
    i, j = np.floor(x).astype("i8"), np.floor(y).astype("i8")
    u, v = (f * f * (3 - 2 * f) for f in (x - i, y - j))

    def h(a, b):
        k = (a * 374761393 + b * 668265263 + s * 1442695041) & 0xffffffff
        k = ((k ^ (k >> 13)) * 1274126177) & 0xffffffff
        return ((k ^ (k >> 16)) & 0xffff) / 65535
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v


# cor média de cada piso nos blocos que têm foto. água e areia do fundo ficam como estão, que o shader resolve
COR_PISO = np.array([(37, 44, 39), (205, 193, 164), (72, 76, 60), (56, 65, 52), (33, 45, 37), (118, 100, 84), (50, 56, 48), (92, 89, 81), (62, 67, 52), (43, 51, 42), (98, 100, 92)], "f4")


def sem_foto(b):
    """O voo do governo acaba em cima da divisa. Pra lá a foto vem branca, e a pessoa saía do estado dirigindo na neve."""
    arq = SAIDA / "b" / f"{b[0]}_{b[1]}.bin"
    cab, sec = abre(arq)
    rgb, piso = np.asarray(Image.open(io.BytesIO(sec["cor"].tobytes())).convert("RGB")).astype("f4"), sec["piso"].reshape(128, 128)
    p2 = piso.repeat(2, 0).repeat(2, 1)
    vazio = nd.binary_opening(nd.uniform_filter((rgb.min(-1) > 247).astype("f4"), 9, mode="nearest") > .93, iterations=2)
    if (vazio & ~np.isin(p2, (0, 1))).sum() < 60:
        return 0
    e, n = np.meshgrid(b[0] * 256 + np.arange(256) + .5, (b[1] + 1) * 256 - np.arange(256) - .5)
    larga, media, fina = lattice(e, n, 41, 1), lattice(e, n, 11, 2), lattice(e, n, 2.3, 3)
    cor = nd.gaussian_filter(COR_PISO[np.minimum(p2, 10)], (1.2, 1.2, 0), mode="nearest")
    cor = cor * (.72 + .3 * larga + .16 * media + .12 * fina)[..., None] + (media - .5)[..., None] * np.array((9, 2, -3), "f4")
    k = np.clip(nd.gaussian_filter(nd.binary_dilation(vazio, iterations=5).astype("f4"), 1.4, mode="nearest") * 1.6 - .1, 0, 1)[..., None]
    buf = io.BytesIO()
    Image.fromarray(np.clip(rgb * (1 - k) + cor * k, 0, 255).astype("u1")).save(buf, "WEBP", quality=52, method=6)
    sec["cor"] = np.frombuffer(buf.getvalue(), "u1")
    # sem foto também não teve quem contasse copa
    falta, m = vazio.reshape(64, 4, 64, 4).mean((1, 3)) > .5, piso[::2, ::2]
    copa = np.select([m == 4, m == 3, m == 9], [.62 + .38 * media[2::4, 2::4], .3 + .35 * media[2::4, 2::4], .12 + .3 * media[2::4, 2::4]], 0)
    sec["mata"] = np.where(falta.ravel(), np.maximum(sec["mata"], np.round(copa.ravel() * 15)), sec["mata"]).astype("u1")
    return grava(arq, cab, sec)


def remenda(b):
    """Refaz largura, preferência, cruzamento, calçada, canteiro e gramado de um bloco pronto. O resto do .bin não é tocado."""
    carrega()
    arq = SAIDA / "b" / f"{b[0]}_{b[1]}.bin"
    cab, sec = abre(arq)
    if not len(sec.get("vc", ())) and not len(sec.get("jt", ())):
        return 0
    donos, vaos, areas, guias, _ = malha(*b)
    ar = g_["ar"]
    if len(donos):
        assert [ar[i]["na"] for i in donos] == list(sec["va"]), f"{b} saiu de outro vias.pkl"
        sec["vf"] = (sec["vf"] & ~np.uint16(2048)) | np.array([ar[i]["urb"] << 11 for i in donos], "u2")
        sec["vm"] = np.array([int(round(ar[i]["meia"] * 10)) for i in donos], "u1")
        sec["vt"] = np.array([int(round(v * 10)) for i in donos for v in vaos[i]], "u2")
        sec["vy"] = np.array([ar[i]["cede"] for i in donos], "u1")
    sec["piso"] = gramado(sec["piso"].reshape(128, 128), np.asarray(Image.open(io.BytesIO(sec["cor"].tobytes())).convert("RGB")), *b).ravel()
    sec.update(secoes_rua(b[0] * BLOCO, b[1] * BLOCO, areas, guias))
    return grava(arq, cab, sec)


def bloco(b, foto):
    bx, by = b
    m = (bx // 4, by // 4)
    x0, y0 = bx * BLOCO, by * BLOCO
    z = conforma(m)
    ox, oy = (bx % 4) * (BLOCO // G), (by % 4) * (BLOCO // G)
    n = MACRO // G
    alt = z[n - oy - LADO + 1:n - oy + 1, ox:ox + LADO]
    ip = lambda p: np.round((np.asarray(p) - (x0, y0)) * (Q, Q)).astype("i4")

    donos, vaos, areas, guias, U = malha(bx, by)
    cx = shapely.box(x0, y0, x0 + BLOCO, y0 + BLOCO)
    t2 = from_origin(x0, y0 + BLOCO, 2, 2)
    asfalto = rasterize([U.buffer(.8)], out_shape=(512, 512), transform=t2, dtype="u1").astype(bool) if U is not None and not U.is_empty else np.zeros((512, 512), bool)

    # ---- prédios
    pk = [k for k in g_["arvp"].query(cx) if x0 <= g_["cp"][k][0] < x0 + BLOCO and y0 <= g_["cp"][k][1] < y0 + BLOCO]
    geo = g_["peg"]["geo"]
    rot = np.zeros((512, 512), "i4")
    if pk:
        rot = rasterize([(geo[k], i + 1) for i, k in enumerate(pk)], out_shape=(512, 512), transform=t2, dtype="i4")
    todos = g_["arvp"].query(cx)
    cheio = rasterize([geo[k].buffer(1.6) for k in todos], out_shape=(512, 512), transform=t2, dtype="u1").astype(bool) if len(todos) else np.zeros((512, 512), bool)
    fa = CACHE / "altura" / f"{m[0]}_{m[1]}.npz"
    px, py = (bx % 4) * 512, (3 - by % 4) * 512
    ah = np.load(fa)["alt"][py:py + 512, px:px + 512].astype("f4") / 4 if fa.exists() else np.zeros((512, 512), "f4")
    rgb = foto[py:py + 512, px:px + 512].astype("f4") if foto is not None else np.full((512, 512, 3), (96, 104, 74), "f4")

    P = dict(tipo=[], alt=[], cor=[], n=[], xy=[])
    if pk:
        ids = np.arange(1, len(pk) + 1)
        medias = np.stack([nd.mean(rgb[..., c], rot, ids) for c in range(3)], 1)
        topo = np.array([np.percentile(v, 82) if len(v) else 0 for v in (ah[f][rot[f] == i + 1] if f is not None else np.zeros(0) for i, f in enumerate(nd.find_objects(rot, len(pk))))])
        for i, k in enumerate(pk):
            pol = geo[k]
            if U is not None and pol.intersects(U):
                corte = pol.difference(U.buffer(.7))
                if corte.is_empty or corte.area < .55 * pol.area:
                    continue
                pol = max(shapely.get_parts(corte), key=lambda q: q.area)
            pol = shapely.simplify(pol, .3)
            if pol.geom_type != "Polygon" or pol.area < 12:
                continue
            c = np.array(shapely.geometry.polygon.orient(pol, 1).exterior.coords)[:-1]
            if len(c) < 3 or len(c) > 90:
                continue
            nv, cl = g_["peg"]["andares"][k], g_["peg"]["classe"][k]
            h = topo[i]
            if nv >= 5 or (nv > 0 and h < 2.5):
                h = nv * 3.05 + (1.2 if nv > 3 else .5)
            elif nv > 0:
                h = .5 * h + .5 * (nv * 3.1 + .6)
            h = float(np.clip(h if h > 2.6 else 3.3 + (k % 5) * .28, 2.6, 125))
            area = pol.area
            comp = 4 * np.pi * area / pol.length ** 2
            if cl in ("church", "cathedral", "chapel", "religious"):
                tipo = 4
            elif cl in ("industrial", "warehouse", "hangar", "shed", "cowshed", "farm_auxiliary", "roof", "storage_tank", "silo") or (area > 650 and h < 11):
                tipo = 3
            elif h > 13.5:
                tipo = 1
            elif h > 8.2 or (area > 330 and h > 6):
                tipo = 2
            else:
                tipo = 0
            r, gg, bb = np.nan_to_num(medias[i], nan=130).clip(0, 255)
            P["tipo"].append(tipo | (8 if comp > .62 and len(c) <= 7 else 0))
            P["alt"].append(int(round(h * 2)))
            P["cor"].append((int(r) >> 3) << 11 | (int(gg) >> 2) << 5 | int(bb) >> 3)
            P["n"].append(len(c))
            P["xy"].append(np.round((c - (x0, y0)) * 8).astype("i4"))

    # ---- piso (8 m)
    ns = BLOCO // G
    qx, qy = (bx % 4) * ns, (3 - by % 4) * ns
    wc = solo(bx, by)
    piso = np.vectorize(WC.get, otypes=["u1"])(wc)
    t8 = from_origin(x0, y0 + BLOCO, G, G)
    ii = [i for i in sorted(g_["arva"].query(cx))]
    f4 = CACHE / "relevo4" / f"{m[0]}_{m[1]}.npz"
    if f4.exists():
        d4 = np.load(f4)
        r0 = (FOLGA + (3 - by % 4) * BLOCO) // PASSO
        c0 = (FOLGA + (bx % 4) * BLOCO) // PASSO
        costa = d4["costa"][r0:r0 + 256, c0:c0 + 256].reshape(128, 2, 128, 2).mean((1, 3)) * 4
        agua = d4["agua"][r0:r0 + 256, c0:c0 + 256].reshape(128, 2, 128, 2).mean((1, 3)) > .5
    else:
        costa, agua = np.full((ns, ns), 400.0), np.zeros((ns, ns), bool)
    if ii:
        osm = rasterize([(g_["areas"][i], g_["cods"][i]) for i in ii], out_shape=(ns, ns), transform=t8, fill=255, dtype="u1")
        piso = np.where((osm != 255) & ~((piso == 7) & np.isin(osm, (4, 8))), osm, piso)
    gy, gx = np.gradient(alt, G)
    inc = np.hypot(gx, gy)[:-1, :-1]
    baixo = alt[:-1, :-1] < 6
    piso = np.where((inc > .82) & (piso != 7), 6, piso)
    piso = np.where((costa > -60) & (costa < 26) & baixo & (inc < .3) & ~np.isin(piso, (6, 10)), 1, piso)
    piso = np.where((costa >= 26) & (piso == 0) & ~agua, 9, piso)
    piso = np.where(costa <= -60, 1, piso)
    piso = np.where(agua & (costa > 0), 0, piso)
    piso = np.where((costa > -10) & (costa < 40) & ~baixo & (inc > .35), 6, piso)

    # ---- árvores: copa escura e verde na ortofoto = árvore de verdade naquele lugar
    r, gg, bb = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    lum = rgb.mean(-1)
    verde = (gg > r * 1.03) & (gg > bb * 1.04) & (lum < 88) & (lum > 14)
    copa = nd.gaussian_filter((verde & ~asfalto & (rot == 0)).astype("f4"), 1.5)
    p2 = np.kron(piso, np.ones((4, 4), "u1"))
    solto = ~np.isin(p2, (0, 4, 9)) & (np.kron(costa, np.ones((4, 4))) > 16)
    # pasto escuro inteiro virava um tapete de árvore empilhada: agora só vale quem é mais escuro que o entorno
    sombra = nd.gaussian_filter(lum, 1.1)
    destaque = nd.gaussian_filter(lum, 9) - sombra + np.random.default_rng(bx * 9176 + by).random(lum.shape) * .01
    pico = (destaque == nd.maximum_filter(destaque, 5)) & (destaque > 5) & (copa > .34) & solto
    ly, lx = np.where(pico)
    forca = destaque[ly, lx]
    if len(ly) > 1100:
        fica = np.argsort(-forca)[:1100]
        ly, lx, forca = ly[fica], lx[fica], forca[fica]
    tam = nd.gaussian_filter(verde.astype("f4"), 3)[ly, lx]
    arvx, arvy = lx * 2 + 1, 1023 - (ly * 2 + 1)
    od = np.lexsort((arvx, arvy // 32))
    mata = np.where(np.isin(p2, (4, 9)), copa, np.where(p2 == 3, copa * .7 + .12, 0))
    mata = np.where(asfalto | (rot > 0), 0, mata).reshape(64, 8, 64, 8).mean((1, 3))

    # ---- cor: apaga telhado e carro do chão com média dos vizinhos limpos
    suja = cheio | asfalto | (lum < 13)
    peso = (~suja).astype("f4")
    limpa = rgb.copy()
    if suja.any() and peso.sum() > 400:
        ac, pe = np.zeros_like(rgb), np.zeros((512, 512), "f4")
        for s in (2, 6, 18, 60):
            w = nd.gaussian_filter(peso, s)
            v = np.stack([nd.gaussian_filter(rgb[..., c] * peso, s) for c in range(3)], -1)
            falta = np.clip(1 - pe, 0, 1)
            k = np.minimum(w * 6, 1) * falta
            ac += v / np.maximum(w, 1e-4)[..., None] * k[..., None]
            pe += k
        ench = ac / np.maximum(pe, 1e-3)[..., None]
        limpa = np.where(suja[..., None], ench, rgb)
    im = Image.fromarray(np.clip(limpa, 0, 255).astype("u1")).resize((256, 256), Image.BOX)
    buf = io.BytesIO()
    im.save(buf, "WEBP", quality=52, method=6)
    piso = gramado(piso, np.asarray(im), bx, by)
    piso, mata = mangue(piso, wc, np.asarray(im), np.round(np.clip(mata, 0, 1) * 15).astype("u1").ravel(), bx, by)

    # ---- vias
    nomes, V = [""], dict(a=[], b=[], f=[], m=[], v=[], nm=[], t=[], n=[], xy=[], z=[])
    ar = g_["ar"]
    for i in donos:
        a = ar[i]
        rotulo = a["nome"] or a["ref"].split(";")[0]
        if rotulo not in nomes:
            nomes.append(rotulo)
        V["a"].append(a["na"]); V["b"].append(a["nb"])
        nf = a["nf"] if a["nf"] else (1 if a["mao"] and a["meia"] < 2.6 else 2)
        fl = a["c"] | a["sup"] << 3 | min(nf, 7) << 6 | a["mao"] << 9 | a["ponte"] << 10 | a["urb"] << 11 | a["liga"] << 12 | a["rot"] << 13
        fl |= bool(a["fa"] and not a.get("emenda_a")) << 14 | bool(a["fb"] and not a.get("emenda_b")) << 15
        V["f"].append(fl); V["m"].append(int(round(a["meia"] * 10))); V["v"].append(min(a["vmax"], 255)); V["nm"].append(nomes.index(rotulo))
        V["t"] += [int(round(vaos[i][0] * 10)), int(round(vaos[i][1] * 10))]
        V["n"].append(len(a["p"]))
        p = ip(a["p"])
        V["xy"].append(np.vstack([p[:1], np.diff(p, axis=0)]))
        if a["ponte"]:
            V["z"].append(np.round(a["zd"] * 32).astype("i4"))

    # ---- pontos de rua
    O = []
    if len(g_["pts"]):
        q = np.where((g_["pts"][:, 0] >= x0) & (g_["pts"][:, 0] < x0 + BLOCO) & (g_["pts"][:, 1] >= y0) & (g_["pts"][:, 1] < y0 + BLOCO))[0]
        for k in q:
            t = g_["tpts"][k]
            tp = 1 if t.get("highway") == "traffic_signals" else 2 if t.get("highway") == "crossing" else 3 if t.get("highway") == "bus_stop" else 4 if t.get("traffic_calming") else 5 if t.get("highway") == "speed_camera" else 6
            O.append((tp, *ip(g_["pts"][k])))

    sec = {
        "alt": bytes2(delta2(np.round(alt * 32)).ravel()),
        "piso": piso.astype("u1").ravel(),
        "mata": mata,
        "arv": bytes2(np.stack([np.diff(arvx[od], prepend=0), np.diff(arvy[od], prepend=0)]).ravel()) if len(od) else np.zeros(0, "u1"),
        "arvt": np.round(np.clip(tam[od], 0, 1) * 15).astype("u1"),
        "va": np.array(V["a"], "u4"), "vb": np.array(V["b"], "u4"), "vf": np.array(V["f"], "u2"), "vm": np.array(V["m"], "u1"), "vv": np.array(V["v"], "u1"),
        "vy": np.array([ar[i]["cede"] for i in donos], "u1"),
        "vn": np.array(V["nm"], "u2"), "vt": np.array(V["t"], "u2"), "vc": np.array(V["n"], "u2"), "vxy": bytes2(cat([x.ravel() for x in V["xy"]])), "vz": bytes2(cat(V["z"])),
        **secoes_rua(x0, y0, areas, guias),
        "pt": np.array(P["tipo"], "u1"), "ph": np.array(P["alt"], "u1"), "pc": np.array(P["cor"], "u2"), "pn": np.array(P["n"], "u1"), "pxy": bytes2(aneis(P["xy"])),
        "ot": np.array([o[0] for o in O], "u1"), "oxy": np.array([o[1:] for o in O], "i2").ravel(),
        "cor": np.frombuffer(buf.getvalue(), "u1"),
    }
    rebaixa(sec)
    tam_ = grava(SAIDA / "b" / f"{bx}_{by}.bin", {"v": 1, "x": bx, "y": by, "nomes": nomes}, sec)
    return tam_, len(P["n"]), len(donos), len(od)


def macro(m):
    carrega()
    foto = orto(m)
    r = []
    for b in g_["blocos"].get(m, []):
        try:
            r.append((b, bloco(b, foto)))
        except Exception as e:
            import traceback
            print("FALHOU", b, repr(e), traceback.format_exc()[-600:], flush=True)
    return r


if __name__ == "__main__":
    t = time.time()
    for modo, fn in (("--mangue", so_mangue), ("--mato", so_mato), ("--foto", sem_foto)):
        if modo in sys.argv:
            quais = sorted(tuple(map(int, a.stem.split("_"))) for a in (SAIDA / "b").glob("*.bin"))
            with Pool(4) as p:
                tams = p.map(fn, quais, 8)
            print(modo[2:], "em", sum(k > 0 for k in tams), "blocos,", sum(tams), "trocas", f"{time.time() - t:.0f}s")
            sys.exit()
    if "--ruas" in sys.argv:
        quais = [tuple(map(int, a.split("_"))) for a in sys.argv[2:]] or sorted(tuple(map(int, a.stem.split("_"))) for a in (SAIDA / "b").glob("*.bin"))
        carrega()
        with Pool(4) as p:
            tams = list(p.imap_unordered(remenda, quais, 2))
        print("ruas refeitas em", sum(k > 0 for k in tams), "blocos", f"{time.time() - t:.0f}s")
        sys.exit()
    por = {}
    for b in json.load(open(CACHE / "blocos.json")):
        por.setdefault((b[0] // 4, b[1] // 4), []).append(tuple(b))
    carrega()
    g_["blocos"] = por
    alvo = [tuple(map(int, a.split("_"))) for a in sys.argv[1:]] or sorted(por)
    print("carregou", f"{time.time() - t:.0f}s", len(alvo), "macros", flush=True)
    tot, n = 0, 0
    with Pool(4) as p:
        for k, r in enumerate(p.imap_unordered(macro, alvo)):
            tot += sum(x[1][0] for x in r)
            n += len(r)
            if k % 10 == 0 or len(alvo) < 9:
                print(k + 1, len(alvo), f"{tot / 1e6:.1f} MB", n, "blocos", f"{time.time() - t:.0f}s", flush=True)
    linhas = {}
    for q in (SAIDA / "b").glob("*.bin"):
        x, y = map(int, q.stem.split("_"))
        linhas.setdefault(y, []).append(x)
    ind = {}
    for y, xs in sorted(linhas.items()):
        l = []
        for x in sorted(xs):
            if l and l[-2] + l[-1] == x:
                l[-1] += 1
            else:
                l += [x, 1]
        ind[y] = l
    (SAIDA / "indice.json").write_text(json.dumps({"b": ind}, separators=(",", ":")))
    print("pronto", n, f"{tot / 1e6:.1f} MB", f"{time.time() - t:.0f}s")
# RNCWEB / litoral inteiro no bolso
