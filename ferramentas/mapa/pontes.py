"""Alisa o perfil de tudo que é ponte e viaduto.

O relevo de satélite enxerga morro, prédio e a própria ponte, e a conta de altura somava isso no tabuleiro: a Terceira
Ponte tinha uma lombada de 51 m no meio da subida. Aqui o tabuleiro vira viga de verdade: a curva mais lisa que passa
pelas cabeceiras, livra a rua de baixo e deixa os 66 m do vão central. Rodar dps do gerar.py e antes do circuitos.mjs.
"""
import math
from collections import defaultdict

import numpy as np
import shapely
from scipy.optimize import lsq_linear
from scipy.sparse import coo_matrix

from base import SAIDA
from marcos import Bloco, junta

VAO = (7752150, 7752560, 66.0)   # vão central da Terceira: norte de, norte até, cota
LIVRA = 5.2
TENSO = 90.0                     # m: até onde dura a curva vertical. fora dela a rampa é reta, igual projeto do DER


def separa(v):
    b = np.asarray(v, "<i2").view("u1").reshape(-1, 2)
    return np.r_[b[:, 0], b[:, 1]].astype("u1")


def concreto():
    """Placa de concreto no OSM caía no bloquete: a Terceira Ponte tava com piso de calçadão. Rodovia não tem bloquete."""
    n = 0
    for arq in sorted((SAIDA / "b").glob("*.bin")):
        b = Bloco(arq)
        if "vf" not in b.s or not len(b.s["vf"]):
            continue
        f = b.s["vf"]
        errado = ((f & 7) <= 2) & ((f >> 3 & 7) == 1)
        if errado.any():
            f[errado] &= 0xFFFF ^ (7 << 3)
            n += int(errado.sum())
            b.salva()
    print(n, "trechos de rodovia saíram do bloquete")


def main():
    trechos, chegam, blocos = [], defaultdict(list), {}
    for arq in sorted((SAIDA / "b").glob("*.bin")):
        b = Bloco(arq)
        s = b.s
        if "vc" not in s or not len(s["vc"]) or not (s["vf"] & 1024).any():
            if "vc" in s and len(s["vc"]):
                xy, fim = junta(s["vxy"]).reshape(-1, 2), np.cumsum(s["vc"].astype("i4"))
                for i, (q, f) in enumerate(zip(s["vc"].astype("i4"), fim)):
                    chegam_de(chegam, b, s, i, np.cumsum(xy[f - q:f], 0) / 16 + (b.x0, b.y0))
            continue
        blocos[arq] = b
        b.vz = junta(s["vz"]).astype("f8") / 32
        xy, fim, k = junta(s["vxy"]).reshape(-1, 2), np.cumsum(s["vc"].astype("i4")), 0
        ps = [np.cumsum(xy[f - q:f], 0) / 16 + (b.x0, b.y0) for q, f in zip(s["vc"].astype("i4"), fim)]
        linhas, zs = np.array([shapely.LineString(p) for p in ps]), []
        for i, p in enumerate(ps):
            if s["vf"][i] & 1024:
                zs.append((k, b.vz[k:k + len(p)]))
                k += len(p)
            else:
                zs.append(None)
                chegam_de(chegam, b, s, i, p)
        arv = shapely.STRtree(linhas)
        for i, p in enumerate(ps):
            if zs[i] is None:
                continue
            d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
            z, chao = zs[i][1], np.array([b.cota(*q) for q in p])
            baixo = np.where(chao < .3, np.minimum(z, 3.4), chao + .7)
            baixo = np.minimum(baixo, z)
            pede = []
            for j in arv.query(linhas[i], predicate="intersects"):
                if j == i or {int(s["va"][i]), int(s["vb"][i])} & {int(s["va"][j]), int(s["vb"][j])}:
                    continue
                for c in shapely.get_coordinates(shapely.intersection(linhas[i], linhas[j])):
                    m = shapely.line_locate_point(linhas[i], shapely.Point(c))
                    o = zs[j]
                    zo = b.cota(*c) if o is None else np.interp(shapely.line_locate_point(linhas[j], shapely.Point(c)), np.r_[0, np.cumsum(np.hypot(*np.diff(ps[j], axis=0).T))], o[1])
                    if zo < np.interp(m, d, z) - 2.5:
                        pede.append((m, zo + LIVRA))
            nome = b.cab["nomes"][s["vn"][i]] if len(b.cab["nomes"]) else ""
            trechos.append(dict(b=b, k=zs[i][0], p=p, d=d, z=z, baixo=baixo, pede=pede, a=int(s["va"][i]), f=int(s["vb"][i]), nome=nome or ""))

    # uma variável por vértice; nó dividido é a mesma variável
    no, n = {}, 0
    pontas = defaultdict(list)
    for i, t in enumerate(trechos):
        idx = np.empty(len(t["p"]), int)
        for w, c in ((0, t["a"]), (-1, t["f"])):
            if c not in no:
                no[c] = n
                n += 1
            idx[w] = no[c]
            pontas[c].append((i, w))
        idx[1:-1] = np.arange(n, n + len(idx) - 2)
        n += len(idx) - 2
        t["i"] = idx
    z0, lo, preso, lin, col, val, dado = np.zeros(n), np.full(n, -1e3), np.zeros(n, bool), [], [], [], []

    def curva(ia, ib, ic, da, dc, fixo=None):
        """Curvatura no ponto do meio. fixo = cota conhecida do vizinho que não é ponte."""
        peso = math.sqrt((da + dc) / 2)
        r = len(dado)
        A, C = 2 / (da * (da + dc)) * peso, 2 / (dc * (da + dc)) * peso
        lin.extend([r, r]); col.extend([ib, ic]); val.extend([-(A + C), C])
        if fixo is None:
            lin.append(r); col.append(ia); val.append(A); dado.append(0)
        else:
            dado.append(-A * fixo)

    for t in trechos:
        i, d = t["i"], t["d"]
        z0[i] = t["z"]
        lo[i] = np.maximum(lo[i], t["baixo"])
        for m, zq in t["pede"]:
            q = int(np.argmin(np.abs(d - m)))
            lo[i[q]] = max(lo[i[q]], min(zq, t["z"][q]))
        if "Darcy Castello" in t["nome"]:
            lo[i] = np.where((t["p"][:, 1] > VAO[0]) & (t["p"][:, 1] < VAO[1]), np.maximum(lo[i], VAO[2]), lo[i])
        for q in range(len(i) - 1):
            w = 1 / (TENSO * math.sqrt(max(d[q + 1] - d[q], .5)))
            lin.extend([len(dado)] * 2); col.extend([i[q], i[q + 1]]); val.extend([-w, w]); dado.append(0)
        for q in range(1, len(i) - 1):
            curva(i[q - 1], i[q], i[q + 1], max(d[q] - d[q - 1], .5), max(d[q + 1] - d[q], .5))
    for c, l in pontas.items():
        v = no[c]
        fora = [f for f in chegam.get(c, []) if f is not None]
        sai = []
        for i, w in l:
            t = trechos[i]
            q = 1 if w == 0 else -2
            u = t["p"][q] - t["p"][w]
            sai.append((t["i"][q], max(np.hypot(*u), .5), u / max(np.hypot(*u), 1e-6)))
        if fora or len(l) == 1:
            preso[v] = True
            for iv, dv, u in sai:
                for zf, df, uf in fora:
                    if np.dot(u, uf) < -.75:
                        curva(None, v, iv, df, dv, z0[v] - np.clip(z0[v] - zf, -.04 * df, .04 * df))
        for x in range(len(sai)):
            for y in range(x + 1, len(sai)):
                if np.dot(sai[x][2], sai[y][2]) < -.75:
                    curva(sai[x][0], v, sai[y][0], sai[x][1], sai[y][1])
    # cisco de peso na cota antiga, só pra ponta solta não sair voando
    for v in range(n):
        lin.append(len(dado)); col.append(v); val.append(2e-6); dado.append(2e-6 * z0[v])
    M = coo_matrix((val, (lin, col)), (len(dado), n)).tocsr()

    # cada ilha de ponte ligada resolve sozinha: matriz pequena, resposta na hora
    from scipy.sparse.csgraph import connected_components
    G = coo_matrix((np.ones(sum(len(t["i"]) - 1 for t in trechos)), (np.concatenate([t["i"][:-1] for t in trechos]), np.concatenate([t["i"][1:] for t in trechos]))), (n, n))
    q, rot = connected_components(G, False)
    z = z0.copy()
    B = np.array(dado)
    for g in range(q):
        vs = np.where(rot == g)[0]
        sub = M[:, vs]
        linhas = np.unique(sub.nonzero()[0])
        inf = np.where(preso[vs], z0[vs] - 1e-4, np.minimum(lo[vs], 1e3))
        sup = np.where(preso[vs], z0[vs] + 1e-4, 2e3)
        r = lsq_linear(sub[linhas].toarray(), B[linhas], (inf, sup), method="bvls" if len(vs) < 900 else "trf", max_iter=4000)
        z[vs] = r.x
    pior = np.abs(z - z0)
    print(f"{len(trechos)} trechos, {q} pontes, mexeu até {pior.max():.1f} m, média {pior.mean():.2f} m")
    for t in trechos:
        t["b"].vz[t["k"]:t["k"] + len(t["p"])] = z[t["i"]]
        if "Darcy Castello" in t["nome"]:
            g = np.diff(z[t["i"]]) / np.maximum(np.diff(t["d"]), .5)
            print(f"  terceira {t['p'][0][1]:.0f}→{t['p'][-1][1]:.0f}: {z[t['i']][0]:.1f} a {z[t['i']][-1]:.1f} m, rampa máx {np.abs(g).max() * 100:.1f}%")
    for b in blocos.values():
        b.s["vz"] = separa(np.round(b.vz * 32))
        b.salva()


def chegam_de(chegam, b, s, i, p):
    """Rua no chão que encosta numa cabeceira: guarda a cota e o rumo dela 12 m pra trás."""
    for w, c, q in ((0, int(s["va"][i]), p), (-1, int(s["vb"][i]), p[::-1])):
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]
        m = min(12., d[-1])
        if m < .5:
            continue
        x, y = np.interp(m, d, q[:, 0]), np.interp(m, d, q[:, 1])
        u = np.array([x, y]) - q[0]
        chegam[c].append((b.cota(x, y), m, u / max(np.hypot(*u), 1e-6)))


if __name__ == "__main__":
    concreto()
    main()
# RNCWEB
