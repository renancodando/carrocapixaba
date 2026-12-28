"""Malha viária do litoral: grafo limpo, traçado suave, largura real e altura de ponte.

Saída (cache/vias.pkl): lista de trechos prontos pra virar bloco. RNCWEB
"""
import heapq
import json
import pickle
import re
import sys
import time
from collections import Counter, defaultdict

import numpy as np
import shapely
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

from base import BLOCO, CACHE
from relevo import Relevo, suave

CLASSE = {
    "motorway": 0, "trunk": 0, "primary": 1, "secondary": 2, "tertiary": 3, "unclassified": 4,
    "residential": 4, "living_street": 4, "road": 4, "service": 5, "track": 6,
}
#            BR   ES   sec  terc resid serv trilha
MEIA = np.array([7.6, 5.2, 4.6, 4.0, 3.5, 2.3, 1.6])
NOME_RUA = re.compile(r"(Avenida|Rua|Alameda|Travessa|Praça|Beco|Ladeira)\b")
RAIO_CURVA = [260, 170, 110, 55, 16, 9, 22]
SUP = {k: v for ks, v in (
    (("asphalt", "paved", "chipseal", "concrete", "concrete:plates", "concrete:lanes"), 0),
    (("paving_stones", "paving_stones:lanes", "bricks", "brick"), 1),
    (("sett", "cobblestone", "unhewn_cobblestone", "cobblestone:flattened", "stone"), 2),
    (("unpaved", "dirt", "ground", "earth", "compacted", "gravel", "fine_gravel", "pebblestone", "clay", "mud", "grass", "dirt/sand"), 4),
    (("sand",), 5)) for k in ks}


def numero(t, padrao=0.0):
    try:
        return float(str(t).split(";")[0].replace("m", "").replace(",", ".").strip())
    except ValueError:
        return padrao


def atributos(t, comp=1e9):
    hw = t["highway"]
    liga = hw.endswith("_link")
    c = CLASSE.get(hw.replace("_link", ""))
    # túnel de vdd sai, mas passagem de boi e bueiro de 10 m não pode cortar a rodovia no meio
    if c is None or (t.get("tunnel") == "yes" and comp > 45) or t.get("access") in ("no",):
        return None
    if hw == "service" and t.get("service") in ("driveway", "parking_aisle", "drive-through", "emergency_access"):
        return None
    mao = t.get("oneway") in ("yes", "1", "true", "-1") or t.get("junction") in ("roundabout", "circular") or hw == "motorway"
    nf = int(numero(t.get("lanes", 0)))
    ponte = t.get("bridge") not in (None, "no")
    cam = int(numero(t.get("layer", 1 if ponte else 0)))
    return (c, SUP.get(t.get("surface"), -1), nf, mao, ponte, cam if ponte else 0, t.get("name", ""), t.get("ref", ""),
            int(numero(t.get("maxspeed", 0))), numero(t.get("width", 0)), liga, t.get("junction") in ("roundabout", "circular"))


def monta_grafo(vias, cobertura):
    uso, fios = Counter(), []
    for _, ids, pts, t in vias:
        at = atributos(t, float(np.hypot(*np.diff(np.asarray(pts), axis=0).T).sum()))
        if at is None or not any((int(x // BLOCO), int(y // BLOCO)) in cobertura for x, y in pts):
            continue
        if t.get("oneway") == "-1":
            ids, pts = ids[::-1], pts[::-1]
        fios.append((ids, pts, at))
        for k, n in enumerate(ids):
            uso[n] += 1 if k in (0, len(ids) - 1) else 2
    arestas = []
    for ids, pts, at in fios:
        ini = 0
        for k in range(1, len(ids)):
            if k == len(ids) - 1 or uso[ids[k]] > 2:
                if k > ini:
                    arestas.append([ids[ini], ids[k], np.asarray(pts[ini:k + 1], "f8"), at])
                ini = k
    # cola os pedaços que o OSM quebra à toa (mesmo asfalto, mesma mão, mesmo tudo)
    viz = defaultdict(list)
    for i, (a, b, _, _) in enumerate(arestas):
        viz[a].append(i)
        viz[b].append(i)
    vivo = [True] * len(arestas)
    for n, l in list(viz.items()):
        l = [i for i in viz[n] if vivo[i]]
        if len(l) != 2 or l[0] == l[1]:
            continue
        i, j = l
        a, b = arestas[i], arestas[j]
        if a[3] != b[3] or a[0] == a[1] or b[0] == b[1]:
            continue
        if a[1] == n and b[0] == n:
            novo = [a[0], b[1], np.vstack([a[2], b[2][1:]]), a[3]]
        elif b[1] == n and a[0] == n:
            novo = [b[0], a[1], np.vstack([b[2], a[2][1:]]), a[3]]
        elif not a[3][3] and a[1] == n and b[1] == n:
            novo = [a[0], b[0], np.vstack([a[2], b[2][::-1][1:]]), a[3]]
        elif not a[3][3] and a[0] == n and b[0] == n:
            novo = [a[1], b[1], np.vstack([a[2][::-1], b[2][1:]]), a[3]]
        else:
            continue
        vivo[j] = False
        arestas[i] = novo
        for m in (novo[0], novo[1]):
            viz[m] = [i if k == j else k for k in viz[m]]
    return [a for a, v in zip(arestas, vivo) if v]


def alisar(p, raio):
    """Troca quina de polilinha por curva de verdade. Rua do OSM é toda facetada, a 120 por hora isso grita."""
    p = p[np.r_[True, np.hypot(*np.diff(p, axis=0).T) > .4]]
    if len(p) < 3:
        return p
    seg = np.diff(p, axis=0)
    comp = np.hypot(*seg.T)
    u = seg / comp[:, None]
    fora = [p[0]]
    for i in range(1, len(p) - 1):
        ang = np.arccos(np.clip(u[i - 1] @ u[i], -1, 1))
        if ang < .02:
            fora.append(p[i])
            continue
        t = min(comp[i - 1] * .48, comp[i] * .48, raio * np.tan(min(ang, 2.6) / 2))
        a, c = p[i] - u[i - 1] * t, p[i] + u[i] * t
        n = int(np.clip(np.ceil(ang / .11), 2, 12))
        k = np.linspace(0, 1, n + 1)[:, None]
        fora.extend((1 - k) ** 2 * a + 2 * k * (1 - k) * p[i] + k * k * c)
    fora.append(p[-1])
    return np.array(fora)


def reamostra(p, passo):
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    n = max(1, int(np.ceil(s[-1] / passo)))
    alvo = np.unique(np.r_[s, np.linspace(0, s[-1], n + 1)])
    alvo = alvo[np.r_[True, np.diff(alvo) > .35]]
    alvo[-1] = s[-1]
    return np.c_[np.interp(alvo, s, p[:, 0]), np.interp(alvo, s, p[:, 1])]


def completa_piso(ar):
    """Rua sem 'surface' herda o piso das vizinhas do mesmo porte. Em Piúma isso separa bloquete de asfalto certinho."""
    meio = np.array([a["p"][len(a["p"]) // 2] for a in ar])
    grupo = np.array([0 if a["c"] <= 3 else 1 if a["c"] <= 5 else 2 for a in ar])
    sup = np.array([a["sup"] for a in ar])
    for g in (0, 1, 2):
        com, sem = np.where((grupo == g) & (sup >= 0))[0], np.where((grupo == g) & (sup < 0))[0]
        if not len(sem):
            continue
        dist, viz = cKDTree(meio[com]).query(meio[sem], k=7, distance_upper_bound=900)
        for i, dd, vv in zip(sem, dist, viz):
            ok = np.isfinite(dd)
            voto = Counter()
            for q, w in zip(vv[ok], 1 / (40 + dd[ok])):
                voto[int(sup[com[q]])] += w
            ar[i]["sup"] = voto.most_common(1)[0][0] if voto else (0 if g == 0 else 4)


def largura(ar, predios):
    linhas = np.array([shapely.LineString(a["p"]) for a in ar])
    org, nrm, dono, miolo = [], [], [], []
    for i, a in enumerate(ar):
        L = linhas[i].length
        s = np.arange(min(6, L / 2), L, 11.0)
        q = shapely.get_coordinates(shapely.line_interpolate_point(linhas[i], s))
        q2 = shapely.get_coordinates(shapely.line_interpolate_point(linhas[i], np.minimum(s + .8, L)))
        q1 = shapely.get_coordinates(shapely.line_interpolate_point(linhas[i], np.maximum(s - .8, 0)))
        d = q2 - q1
        d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]
        org.append(q); nrm.append(np.c_[-d[:, 1], d[:, 0]]); dono.append(np.full(len(s), i)); miolo.append((s > 9) & (s < L - 9))
    org, nrm, dono, miolo = map(np.concatenate, (org, nrm, dono, miolo))
    livre = np.full((2, len(org)), 30.0)
    par = np.full(len(org), 99.0)
    arv = shapely.STRtree(predios)
    pts = shapely.points(org)
    for lado, sg in enumerate((1, -1)):
        raio = shapely.linestrings(np.stack([org, org + nrm * sg * 13], 1))
        r, p = arv.query(raio, predicate="intersects")
        np.minimum.at(livre[lado], r, shapely.distance(pts[r], shapely.intersection(raio[r], predios[p])))
        r, o = shapely.STRtree(linhas).query(raio, predicate="intersects")
        q = (dono[r] != o) & miolo[r]
        r, o = r[q], o[q]
        onde = shapely.line_locate_point(linhas[o], pts[r])
        a = shapely.get_coordinates(shapely.line_interpolate_point(linhas[o], np.maximum(onde - .8, 0)))
        b = shapely.get_coordinates(shapely.line_interpolate_point(linhas[o], onde + .8))
        d = b - a
        d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]
        paralelo = np.abs(np.einsum("ij,ij->i", d, nrm[r])) < .42
        r, o = r[paralelo], o[paralelo]
        dd = shapely.distance(pts[r], linhas[o])
        w1 = np.array([ar[k]["meia"] for k in dono[r]]) if len(r) else np.zeros(0)
        w2 = np.array([ar[k]["meia"] for k in o]) if len(r) else np.zeros(0)
        np.minimum.at(par, r, dd * w1 / np.maximum(w1 + w2, .1) - .12)
    ordem = np.argsort(dono, kind="stable")
    cortes = np.searchsorted(dono[ordem], np.arange(len(ar) + 1))
    for i, a in enumerate(ar):
        q = ordem[cortes[i]:cortes[i + 1]]
        if not len(q):
            continue
        aperto = np.percentile(np.minimum(livre[0][q], livre[1][q]), 25)
        folga = np.minimum(livre[0][q], 13) + np.minimum(livre[1][q], 13)
        a["urb"] = bool((livre[:, q].min(0) < 12).mean() > .22)
        m = a["meia"]
        if not a["ponte"]:
            m = min(m, max(aperto - 1.1, 1.9))
            m = min(m, max(np.percentile(folga, 30) / 2 - 1.0, 1.9))
        pp = par[q][par[q] < 90]
        if len(pp) > max(2, .3 * len(q)):
            m = min(m, max(np.percentile(pp, 20), 2.6))
        a["meia"] = float(np.clip(m, 1.4, 12))


def cidade(ar, predios):
    """Orla tem prédio de um lado só e longe do meio-fio, mas continua sendo rua de cidade: calçada, poste e faixa."""
    alvo = [a for a in ar if not a["urb"] and not a["ponte"] and 1 <= a["c"] <= 4 and a["sup"] not in (4, 5)]
    pts, dono = [], []
    for i, a in enumerate(alvo):
        a.setdefault("s", np.r_[0, np.cumsum(np.hypot(*np.diff(a["p"], axis=0).T))])
        n = max(1, int(a["s"][-1] / 25))
        for t in (np.arange(n) + .5) / n:
            pts.append([np.interp(t * a["s"][-1], a["s"], a["p"][:, 0]), np.interp(t * a["s"][-1], a["s"], a["p"][:, 1])])
            dono.append(i)
    r, p = shapely.STRtree(predios).query(shapely.points(np.array(pts)), predicate="dwithin", distance=48)
    peso = np.bincount(r, 1 + np.minimum(shapely.area(predios)[p] / 350, 3), len(pts))
    soma, n = np.bincount(dono, peso), np.bincount(dono)
    muda = 0
    for a, v in zip(alvo, soma / np.maximum(n, 1)):
        a["urb"] = bool(v >= (1.6 if NOME_RUA.match(a["nome"]) else 5))
        muda += a["urb"]
    print("viraram cidade", muda, "de", len(alvo), flush=True)
    avenida(ar, predios)


def picos(a, passo=40):
    n = max(1, int(a["s"][-1] / passo))
    t = (np.arange(n) + .5) / n * a["s"][-1]
    return np.c_[np.interp(t, a["s"], a["p"][:, 0]), np.interp(t, a["s"], a["p"][:, 1])]


def avenida(ar, predios):
    """Avenida larga passa longe do prédio e nem por isso vira estrada. Aqui vale o bairro em volta e o resto da própria avenida."""
    soltas = [i for i, a in enumerate(ar) if not a["ponte"] and a["c"] <= 5 and a["sup"] not in (4, 5) and NOME_RUA.match(a["nome"])]
    peso = np.minimum(shapely.area(predios) / 120, 6) + .4
    arv = cKDTree(shapely.get_coordinates(shapely.centroid(predios)))
    antes = [i for i in soltas if not ar[i]["urb"]]
    for i in antes:
        d = [peso[q].sum() if q else 0 for q in arv.query_ball_point(picos(ar[i]), 170)]
        ar[i]["urb"] = bool(np.mean(np.array(d) > 20) > .5)
    # a Dante Michelini tem calçadão de ponta a ponta, só que perto do aeroporto não tem um prédio pra contar história
    por = {}
    for i in soltas:
        por.setdefault(ar[i]["nome"], []).append(i)
    for quais in por.values():
        falta, tem = [i for i in quais if not ar[i]["urb"]], [i for i in quais if ar[i]["urb"]]
        if not falta or not tem:
            continue
        pf = [picos(ar[i]) for i in falta]
        dono, pf, pt = np.repeat(falta, [len(p) for p in pf]), np.vstack(pf), np.vstack([picos(ar[i]) for i in tem])
        k = cKDTree(pf).query_pairs(110, output_type="ndarray")
        _, grupo = connected_components(csr_matrix((np.ones(len(k)), (k[:, 0], k[:, 1])), (len(pf), len(pf))), directed=False)
        d, _ = cKDTree(pt).query(pf, distance_upper_bound=120)
        for g in range(grupo.max() + 1):
            q = grupo == g
            vao, pontas = np.hypot(*np.ptp(pf[q], axis=0)), pf[q & (d < 120)]
            if vao < 1900 and len(pontas) > 1 and np.hypot(*np.ptp(pontas, axis=0)) >= .6 * vao:
                for i in set(dono[q]):
                    ar[i]["urb"] = True
    muda = [ar[i] for i in antes if ar[i]["urb"]]
    print("avenidas que voltaram pra cidade", len(muda), f"{sum(a['s'][-1] for a in muda) / 1000:.0f} km", flush=True)


def respiro(ar, vao=1.05):
    """Pista dupla tem um canteirinho no meio, nem que seja a mureta. Coladas uma na outra elas viravam um terreirão de asfalto sem faixa."""
    quem = np.array([i for i, a in enumerate(ar) if a["mao"] and not a["ponte"] and not a["rot"] and a["c"] <= 4])
    linhas = np.array([shapely.LineString(ar[i]["p"]) for i in quem])
    L = shapely.length(linhas)
    dono = np.repeat(np.arange(len(quem)), np.maximum(1, (L / 11).astype(int)))
    k = np.arange(len(dono)) - np.searchsorted(dono, dono)
    s = (k + .5) / np.bincount(dono)[dono] * L[dono]
    em = lambda q, v: shapely.get_coordinates(shapely.line_interpolate_point(linhas[q], v))
    def rumo(q, v):
        d = em(q, np.minimum(v + .8, L[q])) - em(q, np.maximum(v - .8, 0))
        return d / np.maximum(np.hypot(*d.T), 1e-6)[:, None]
    c, d = em(dono, s), rumo(dono, s)
    n = np.c_[-d[:, 1], d[:, 0]] * 15
    r, o = shapely.STRtree(linhas).query(shapely.linestrings(np.stack([c - n, c + n], 1)), predicate="intersects")
    q = dono[r] != o
    r, o = r[q], o[q]
    contra = np.einsum("ij,ij->i", rumo(o, shapely.line_locate_point(linhas[o], shapely.points(c[r]))), d[r]) < -.93
    r, o = r[contra], o[contra]
    dist, par = np.full(len(c), 99.0), np.zeros(len(c), int)
    for i, j, v in zip(r, o, shapely.distance(shapely.points(c[r]), linhas[o])):
        if v < dist[i]:
            dist[i], par[i] = v, j
    meia = np.array([ar[i]["meia"] for i in quem])
    corte, muda = np.searchsorted(dono, np.arange(len(quem) + 1)), 0
    for j, i in enumerate(quem):
        q = np.s_[corte[j]:corte[j + 1]]
        tem = dist[q] < 90
        if tem.mean() < .3:
            continue
        dd, w2 = np.percentile(dist[q][tem], 20), np.median(meia[par[q][tem]])
        m = max((dd - vao) * meia[j] / (meia[j] + w2), max((ar[i]["nf"] or 2) * 1.42, 2.6))
        if m < ar[i]["meia"] - .02:
            ar[i]["meia"] = float(m)
            muda += L[j]
    print("pista dupla com respiro", f"{muda / 1000:.0f} km", flush=True)


def alturas_de_ponte(ar):
    """Exige vão livre em cima de rua/água e espalha a rampa pelas vias ligadas, com inclinação de gente."""
    rel = Relevo()
    nos = defaultdict(list)
    for i, a in enumerate(ar):
        nos[a["a"]].append(i)
        nos[a["b"]].append(i)
        a["s"] = np.r_[0, np.cumsum(np.hypot(*np.diff(a["p"], axis=0).T))]
    todos = np.vstack([a["p"] for a in ar])
    z = rel(todos[:, 0], todos[:, 1])
    k = 0
    for a in ar:
        a["z"] = z[k:k + len(a["p"])].astype("f8")
        a["sobe"] = np.zeros(len(a["p"]))
        k += len(a["p"])
    pontes = [i for i, a in enumerate(ar) if a["ponte"]]
    linhas = np.array([shapely.LineString(a["p"]) for a in ar])
    arv = shapely.STRtree(linhas)
    pedidos = []
    for i in pontes:
        a = ar[i]
        for j in arv.query(linhas[i], predicate="intersects"):
            b = ar[j]
            if j == i or b["cam"] >= a["cam"] or {a["a"], a["b"]} & {b["a"], b["b"]}:
                continue
            x = shapely.get_coordinates(shapely.intersection(linhas[i], linhas[j]))
            if len(x):
                s = shapely.line_locate_point(linhas[i], shapely.Point(x[0]))
                zb = np.interp(shapely.line_locate_point(linhas[j], shapely.Point(x[0])), b["s"], b["z"])
                pedidos.append((i, s, zb + 6.0 * (a["cam"] - b["cam"]) - np.interp(s, a["s"], a["z"]), .06))
        fundo = a["z"] < .3
        if fundo.any():                              # água embaixo: deck sempre fora do alcance da maré
            s = a["s"][fundo].mean()
            pedidos.append((i, s, 3.4 - a["z"][fundo].mean(), None))
    # Terceira Ponte: 3,3 km e 70 m no vão central. Sem isso ela vira uma lombada
    grande = [i for i in pontes if "Terceira" in ar[i]["nome"] or "Darcy Castello" in ar[i]["nome"]]
    if grande:
        for i in grande:
            m = (ar[i]["p"][:, 1] > 7752150) & (ar[i]["p"][:, 1] < 7752560)
            for s in ar[i]["s"][m]:
                pedidos.append((i, s, 66 - np.interp(s, ar[i]["s"], ar[i]["z"]), .047))
        print("terceira ponte:", len(grande), "trechos,", round(sum(ar[i]["s"][-1] for i in grande)), "m")
    for i, s0, alto, g in pedidos:
        a = ar[i]
        if alto <= 0:
            continue
        if g is None:                                # ponte sobre água: só o próprio deck sobe
            a["sobe"] = np.maximum(a["sobe"], np.where(a["z"] < 3.4, 3.4 - a["z"], 0))
            continue
        fila, visto = [(abs(s0), a["a"], i), (abs(a["s"][-1] - s0), a["b"], i)], {}
        a["sobe"] = np.maximum(a["sobe"], alto - g * np.abs(a["s"] - s0))
        heapq.heapify(fila)
        while fila:
            d, no, veio = heapq.heappop(fila)
            if visto.get(no, 1e9) <= d or alto - g * d <= 0:
                continue
            visto[no] = d
            for j in nos[no]:
                b = ar[j]
                if j == veio or b["c"] > max(a["c"], 3) and not b["ponte"]:
                    continue
                s = b["s"] if b["a"] == no else b["s"][-1] - b["s"]
                b["sobe"] = np.maximum(b["sobe"], alto - g * (d + s))
                heapq.heappush(fila, (d + b["s"][-1], b["b"] if b["a"] == no else b["a"], j))
    for a in ar:
        a["sobe"] = np.maximum(a["sobe"], 0)
        if a["ponte"]:
            # do pilar de cá ao de lá: reta entre as cabeceiras, nunca abaixo do pedido
            reta = np.interp(a["s"], [0, max(a["s"][-1], .1)], [max(a["z"][0], 1.2), max(a["z"][-1], 1.2)])
            a["zd"] = np.maximum(np.maximum(reta, a["z"] * (a["z"] > 1)), a["z"] + a["sobe"])
        else:
            a["zd"] = a["z"] + a["sobe"]
    # junta cabeceira de ponte com a rua no mesmo nó
    zno = defaultdict(list)
    for a in ar:
        zno[a["a"]].append(a["zd"][0])
        zno[a["b"]].append(a["zd"][-1])
    for a in ar:
        if not a["ponte"]:
            continue
        for ponta, no in ((0, a["a"]), (-1, a["b"])):
            dif = np.mean(zno[no]) - a["zd"][ponta]
            d = np.abs(a["s"] - a["s"][ponta])
            a["zd"] = a["zd"] + dif * np.exp(-d / 30)


def suaviza_perfil(ar, voltas=14):
    """Perfil longitudinal liso. Nó de cruzamento é uma variável só, senão cada rua chega numa altura."""
    from scipy.sparse import coo_matrix
    ids, no = [], {}
    k = 0
    for a in ar:
        n = len(a["p"])
        idx = np.empty(n, int)
        for ponta, chave in ((0, a["a"]), (n - 1, a["b"])):
            if chave not in no:
                no[chave] = k
                k += 1
            idx[ponta] = no[chave]
        idx[1:-1] = np.arange(k, k + n - 2)
        k += n - 2
        ids.append(idx)
    z, q = np.zeros(k), np.zeros(k)
    li, co, pe = [], [], []
    for a, idx in zip(ar, ids):
        np.add.at(z, idx, a["zd"])
        np.add.at(q, idx, 1)
        w = 1 / np.maximum(np.diff(a["s"]), 2)
        li += [idx[:-1], idx[1:]]
        co += [idx[1:], idx[:-1]]
        pe += [w, w]
    z /= np.maximum(q, 1)
    li, co, pe = map(np.concatenate, (li, co, pe))
    A = coo_matrix((pe, (li, co)), (k, k)).tocsr()
    soma = np.asarray(A.sum(1)).ravel()
    orig = z.copy()
    for _ in range(voltas):
        z = .4 * z + .6 * (A @ z) / np.maximum(soma, 1e-9)
        z = np.clip(z, orig - 2.2, orig + 2.2)
    for a, idx in zip(ar, ids):
        a["zd"] = z[idx]


def monta():
    t = time.time()
    d = pickle.load(open(CACHE / "osm.pkl", "rb"))
    blocos = {tuple(b) for b in json.load(open(CACHE / "blocos.json"))}
    cob = {(i + a, j + b) for i, j in blocos for a in (-1, 0, 1) for b in (-1, 0, 1)}
    ar = []
    for a, b, p, at in monta_grafo(d["vias"], cob):
        c, sup, nf, mao, ponte, cam, nome, ref, vmax, larg, liga, rot = at
        p = alisar(p, RAIO_CURVA[c] * (.35 if liga else 1))
        if len(p) < 2:
            continue
        p = reamostra(p, 14 if c <= 3 else 18)
        meia = MEIA[c]
        if nf >= 1 and c <= 4:
            meia = nf * (1.75 if c <= 1 else 1.6) + (1.6 if c == 0 else .9 if c == 1 else .4)
        elif mao and c <= 3:
            meia = [5.2, 4.2, 3.9, 3.5][c]
        if liga:
            meia = min(meia, 2.9)
        if larg > 2:
            meia = larg / 2
        ar.append(dict(a=a, b=b, p=p, c=c, sup=sup, nf=nf, mao=mao, ponte=ponte, cam=cam, nome=nome, ref=ref, vmax=vmax, liga=liga, rot=rot, meia=float(meia), urb=False))
    print("arestas", len(ar), f"{time.time() - t:.0f}s", flush=True)
    completa_piso(ar)
    predios = pickle.load(open(CACHE / "pegadas.pkl", "rb"))["geo"]
    largura(ar, predios)
    respiro(ar)
    cidade(ar, predios)
    print("larguras", f"{time.time() - t:.0f}s", flush=True)
    alturas_de_ponte(ar)
    suaviza_perfil(ar)
    print("alturas", f"{time.time() - t:.0f}s", flush=True)
    pickle.dump(ar, open(CACHE / "vias.pkl", "wb"), protocol=5)
    print("km por classe", {k: round(sum(a["s"][-1] for a in ar if a["c"] == k) / 1000) for k in range(7)})
    print("piso", Counter(a["sup"] for a in ar), "pontes", sum(a["ponte"] for a in ar))


if __name__ == "__main__":
    if {"--cidade", "--respiro"} & set(sys.argv):  # só refaz um passo em cima do que já tá pronto
        trechos = pickle.load(open(CACHE / "vias.pkl", "rb"))
        if "--cidade" in sys.argv:
            cidade(trechos, pickle.load(open(CACHE / "pegadas.pkl", "rb"))["geo"])
        if "--respiro" in sys.argv:
            respiro(trechos)
        pickle.dump(trechos, open(CACHE / "vias.pkl", "wb"), protocol=5)
    else:
        monta()
