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
def quebra(p, lim=60, prof=0):
    """Polígono sem furo e com poucos vértices: o corta-orelha do worker agradece."""
    if p.is_empty or p.area < .35:
        return []
    if p.geom_type != "Polygon":
        return [x for q in getattr(p, "geoms", []) for x in quebra(q, lim, prof)]
    if (len(p.exterior.coords) <= lim and not p.interiors) or prof > 9:
        return [Polygon(p.exterior)]
    a, b, c, d = p.bounds
    if c - a > d - b:
        x = (a + c) / 2 if not p.interiors else p.interiors[0].centroid.x
        cortes = (shapely.box(a - 1, b - 1, x, d + 1), shapely.box(x, b - 1, c + 1, d + 1))
    else:
        y = (b + d) / 2 if not p.interiors else p.interiors[0].centroid.y
        cortes = (shapely.box(a - 1, b - 1, c + 1, y), shapely.box(a - 1, y, c + 1, d + 1))
    return [x for q in cortes for x in quebra(p.intersection(q), lim, prof + 1)]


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
    U = unary_union([*corpos, *discos]).buffer(.6, quad_segs=2).buffer(-.6, quad_segs=2)
    R = 4.2
    filete = shapely.get_parts(U.buffer(R, quad_segs=3).buffer(-R, quad_segs=3).difference(U))
    U = unary_union([U, *[f.buffer(.02) for f in filete if .05 < f.area < 42]]).buffer(0)
    U = shapely.simplify(U, .05)
    shapely.prepare(U)
    fitas = []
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
    arv = shapely.STRtree(L)

    def dono_de(pt):
        k = arv.nearest(pt)
        return ar[chao[int(k)]]

    for p in shapely.get_parts(J):
        if p.geom_type != "Polygon" or p.area < .35:
            continue
        c = p.representative_point()
        perto = [ar[chao[int(k)]] for k in arv.query(p.buffer(1), predicate="intersects")] or [dono_de(c)]
        sup = min(perto, key=lambda a: (a["c"], a["sup"]))["sup"]
        for q in quebra(p):
            k = q.centroid
            if miolo.covers(k):
                areas.append((sup, q))
    # canteiro central: furo comprido e estreito entre duas pistas
    for p in shapely.get_parts(U):
        for f in getattr(p, "interiors", []):
            f = Polygon(f)
            if f.area > 7000 or 2 * f.area / f.length > 7.5:
                continue
            tipo = 101 if f.area > 45 and 2 * f.area / f.length > 1.0 else 102
            for q in quebra(f):
                if miolo.covers(q.centroid):
                    areas.append((tipo, q))
    ped = g_["arvp"]
    geo = g_["peg"]["geo"]
    borda = U.boundary.intersection(miolo)
    partes = [p for p in shapely.get_parts(shapely.line_merge(borda)) if p.length > .5]
    for p in partes:
        n = max(1, int(np.ceil(p.length / 90)))
        for k in range(n):
            q = substring(p, p.length * k / n, p.length * (k + 1) / n) if n > 1 else p
            if q.geom_type != "LineString" or q.length < .3:
                continue
            meio = q.interpolate(.5, normalized=True)
            a = dono_de(meio)
            c, f = np.array(meio.coords[0]), np.array(q.interpolate(min(q.length, q.length / 2 + .2)).coords[0])
            if not shapely.contains_xy(U, *(c + np.array([c[1] - f[1], f[0] - c[0]]) * .5)):
                q = q.reverse()                      # asfalto sempre na esquerda, senão metade das calçadas nasce do avesso
            if a["sup"] in (4, 5) and not a["urb"]:
                tipo, larg = 0, 1.0
            elif a["urb"] or a["c"] == 5:
                perto = ped.query(q.buffer(5), predicate="intersects")
                folga = shapely.distance(q, geo[perto]).min() if len(perto) else 9
                orla = not len(perto) and a["c"] <= 3 and ORLA.search(a["nome"])
                tipo, larg = 1, 4.8 if orla else float(np.clip(folga - .15, .9, 2.4 if a["c"] > 2 else 3.0))
            else:
                tipo, larg = 0, 1.3 if a["c"] > 1 else 2.0
            guias.append((tipo, larg, np.array(q.coords)))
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
    fs = CACHE / "solo" / f"{m[0]}_{m[1]}.npy"
    qx, qy = (bx % 4) * ns, (3 - by % 4) * ns
    wc = np.load(fs)[qy:qy + ns, qx:qx + ns] if fs.exists() else np.full((ns, ns), 30, "u1")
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

    def cat(l, dt="i2", forma=(0,)):
        return np.concatenate(l).astype(dt) if l else np.zeros(forma, dt)

    def aneis(l):
        return cat([np.vstack([p[:1], np.diff(p, axis=0)]).ravel() for p in l])

    ja = [ip(shapely.geometry.polygon.orient(q, 1).exterior.coords[:-1]) for _, q in areas]
    gu = [ip(c) for *_, c in guias]
    sec = {
        "alt": bytes2(delta2(np.round(alt * 32)).ravel()),
        "piso": piso.astype("u1").ravel(),
        "mata": np.round(np.clip(mata, 0, 1) * 15).astype("u1").ravel(),
        "arv": bytes2(np.stack([np.diff(arvx[od], prepend=0), np.diff(arvy[od], prepend=0)]).ravel()) if len(od) else np.zeros(0, "u1"),
        "arvt": np.round(np.clip(tam[od], 0, 1) * 15).astype("u1"),
        "va": np.array(V["a"], "u4"), "vb": np.array(V["b"], "u4"), "vf": np.array(V["f"], "u2"), "vm": np.array(V["m"], "u1"), "vv": np.array(V["v"], "u1"),
        "vn": np.array(V["nm"], "u2"), "vt": np.array(V["t"], "u2"), "vc": np.array(V["n"], "u2"), "vxy": bytes2(cat([x.ravel() for x in V["xy"]])), "vz": bytes2(cat(V["z"])),
        "jt": np.array([t for t, _ in areas], "u1"), "jn": np.array([len(q) for q in ja], "u1"), "jxy": bytes2(aneis(ja)),
        "gt": np.array([t for t, *_ in guias], "u1"), "gl": np.array([int(round(l * 10)) for _, l, _ in guias], "u1"), "gn": np.array([len(q) for q in gu], "u2"), "gxy": bytes2(aneis(gu)),
        "pt": np.array(P["tipo"], "u1"), "ph": np.array(P["alt"], "u1"), "pc": np.array(P["cor"], "u2"), "pn": np.array(P["n"], "u1"), "pxy": bytes2(aneis(P["xy"])),
        "ot": np.array([o[0] for o in O], "u1"), "oxy": np.array([o[1:] for o in O], "i2").ravel(),
        "cor": np.frombuffer(buf.getvalue(), "u1"),
    }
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
