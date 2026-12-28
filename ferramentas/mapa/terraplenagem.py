"""Terraplenagem: mexe nos nós de 8 m do relevo até toda rua ficar lisa.

O gerar.py enfiava a cota da rua mais perto em cada nó, um por um. Com duas pistas lado a lado em cotas diferentes o nó
ficava pulando de uma pra outra e a BR virava costela de vaca: 20 cm de onda a cada 10 m, carro raspando o assoalho a 100.
Aqui é uma conta só por região: mínimos quadrados onde o que se cobra é o asfalto (que o jogo interpola em Catmull-Rom),
sem quina no comprimento nem barriga na largura, e o terreno em volta acompanha. Rodar dps do pontes.py.
"""
import pickle
import sys
import time
from collections import defaultdict
from multiprocessing import Pool

import numpy as np
import shapely
from scipy import ndimage as nd
from scipy.sparse import csr_matrix, diags, vstack
from scipy.sparse.linalg import cg
from scipy.spatial import cKDTree

from base import BLOCO, CACHE, SAIDA
from gerar import bytes2, delta2
from marcos import Bloco

G, LADO, FOLGA = 8, 4096, 16                 # nó, região (m) e folga (nós)
N = LADO // G + 2 * FOLGA + 1
DS = 2.5                                     # amostra no asfalto
COTA, CURVA, SEGURA, MACIO = .35, .0022, 1.2, .3
g_ = {}


def fios(ar):
    """Emenda os trechos que seguem reto no cruzamento: avenida é uma linha só, não um colar de quarteirões."""
    nos = defaultdict(list)
    for i, a in enumerate(ar):
        if a["ponte"]:
            continue
        for w, no in ((0, a["a"]), (-1, a["b"])):
            q = a["p"][1 if w == 0 else -2] - a["p"][w]
            nos[no].append((i, w, q / max(np.hypot(*q), 1e-6)))
    par = {}
    for l in nos.values():
        c = sorted((float(np.dot(p[2], q[2])), x, y) for x, p in enumerate(l) for y, q in enumerate(l[:x]) if p[0] != q[0])
        usado = set()
        for d, x, y in c:
            if d > -.8 or x in usado or y in usado:
                continue
            usado |= {x, y}
            a, b = l[x][:2], l[y][:2]
            par[a], par[b] = b, a
    feito, saida = set(), []
    for i0, a in enumerate(ar):
        if a["ponte"] or i0 in feito:
            continue
        i, w, volta = i0, 0, set()               # anda até a ponta livre
        while (i, w) in par and i not in volta:
            volta.add(i)
            i, w = par[(i, w)]
            w = -1 - w
        fio = []
        while i not in feito:
            feito.add(i)
            fio.append((i, w == 0))
            if (i, -1 - w) not in par:
                break
            i, w = par[(i, -1 - w)]
        saida.append(fio)
    return saida


def amostras(ar):
    """Tudo que é asfalto virando ponto: E, N, normal, meia largura, cota pedida, fio e ordem no fio."""
    P = []
    for f, fio in enumerate(fios(ar)):
        p = np.vstack([(ar[i]["p"] if vai else ar[i]["p"][::-1])[(0 if k == 0 else 1):] for k, (i, vai) in enumerate(fio)])
        z = np.concatenate([(ar[i]["zd"] if vai else ar[i]["zd"][::-1])[(0 if k == 0 else 1):] for k, (i, vai) in enumerate(fio)])
        m = np.concatenate([np.full(len(ar[i]["p"]) - (0 if k == 0 else 1), ar[i]["meia"]) for k, (i, _) in enumerate(fio)])
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        if s[-1] < 1:
            continue
        n = max(2, int(round(s[-1] / DS)) + 1)
        q = np.linspace(0, s[-1], n)
        e, y = np.interp(q, s, p[:, 0]), np.interp(q, s, p[:, 1])
        te, ty = np.gradient(e), np.gradient(y)
        L = np.maximum(np.hypot(te, ty), 1e-6)
        P.append(np.c_[e, y, -ty / L, te / L, np.interp(q, s, m), np.interp(q, s, z), np.full(n, f), np.arange(n), np.full(n, .6)])
    P = np.vstack(P)
    # longe de ponte a cota pedida só vale como palpite. na cabeceira ela é ordem: tem que chegar no tabuleiro
    pontas = np.array([a["p"][w] for a in ar if a["ponte"] for w in (0, -1)])
    d, _ = cKDTree(pontas).query(P[:, :2], distance_upper_bound=60)
    P[:, 8] = np.where(d < 45, 5, .6)
    return P


def catmull(f):
    return np.stack([f * (-.5 + f * (1 - .5 * f)), 1 + f * f * (-2.5 + 1.5 * f), f * (.5 + f * (2 - 1.5 * f)), f * f * (-.5 + .5 * f)], 1)


def quadro(m):
    """Relevo da região mais a folga, linha 0 no norte. NaN onde não tem bloco."""
    z = np.full((N, N), np.nan)
    for bx in range(m[0] * 4 - 1, m[0] * 4 + 5):
        for by in range(m[1] * 4 - 1, m[1] * 4 + 5):
            a = g_["alt"].get((bx, by))
            if a is None:
                continue
            c, r = (bx - m[0] * 4) * 128 + FOLGA, (m[1] * 4 + 3 - by) * 128 + FOLGA
            c0, c1, r0, r1 = max(c, 0), min(c + 129, N), max(r, 0), min(r + 129, N)
            z[r0:r1, c0:c1] = a[r0 - r:r1 - r, c0 - c:c1 - c]
    return z


def linhas(P, x0, y1, z, presos):
    """Matriz que tira a cota do asfalto dos nós, igualzinho ao Grade.em do jogo."""
    u, v = (P[:, 0] - x0) / G, (y1 - P[:, 1]) / G
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    ok = (i >= 1) & (j >= 1) & (i < N - 2) & (j < N - 2)
    i, j = np.clip(i, 1, N - 3), np.clip(j, 1, N - 3)
    a, b = catmull(u - i), catmull(v - j)
    no = ((j[:, None] + np.arange(-1, 3))[:, :, None] * N + (i[:, None] + np.arange(-1, 3))[:, None, :]).reshape(len(P), 16)
    w = (b[:, :, None] * a[:, None, :]).reshape(len(P), 16)
    ok &= np.isfinite(z.ravel()[no]).all(1) & ((np.abs(w) * presos.ravel()[no]).sum(1) < .04)
    return csr_matrix((w.ravel(), no.ravel(), np.arange(0, 16 * len(P) + 1, 16)), (len(P), N * N)), ok


def regiao(m):
    x0, y1 = m[0] * LADO - FOLGA * G, (m[1] + 1) * LADO + FOLGA * G
    z = quadro(m)
    S = g_["S"]
    lado = (N - 1) * G
    P = S[(S[:, 0] > x0) & (S[:, 0] < x0 + lado) & (S[:, 1] < y1) & (S[:, 1] > y1 - lado)]
    if len(P) < 3 or not np.isfinite(z).any():
        return m, None, None
    # chão debaixo de viaduto foi rebaixado de propósito, ninguém mexe
    presos = np.zeros((N, N))
    for e, n, h in g_["vaos"][(np.abs(g_["vaos"][:, 0] - x0 - lado / 2) < lado / 2 + 30) & (np.abs(g_["vaos"][:, 1] - y1 + lado / 2) < lado / 2 + 30)]:
        c, r, k = (e - x0) / G, (y1 - n) / G, (h + 5) / G
        i0, i1, j0, j1 = max(int(np.ceil(c - k)), 0), min(int(c + k) + 1, N), max(int(np.ceil(r - k)), 0), min(int(r + k) + 1, N)
        if i0 < i1 and j0 < j1:
            jj, ii = np.mgrid[j0:j1, i0:i1]
            presos[j0:j1, i0:i1][np.hypot(ii - c, jj - r) < k] = 1
    A, b = [], []
    h0 = np.where(np.isfinite(z), z, 0).ravel()
    antes, dps = [], []
    for o in (0, .85, -.85):
        q = P.copy()
        q[:, :2] += q[:, 2:4] * (o * q[:, 4:5])
        R, ok = linhas(q, x0, y1, z, presos)
        w = ok * ((1 if o == 0 else 1.1) / COTA)      # beirada cobra mais: rua de lado de morro é cortada no plano
        A.append(diags(w) @ R)
        b.append(w * np.clip(P[:, 5] - R @ h0, -P[:, 8], P[:, 8]))
        k = np.flatnonzero(ok[:-2] & ok[1:-1] & ok[2:] & (P[:-2, 6] == P[2:, 6]) & (P[2:, 7] - P[:-2, 7] == 2))
        if len(k):
            D = (R[k] - 2 * R[k + 1] + R[k + 2]) / DS ** 2
            A.append(D / CURVA)
            b.append(-(D @ h0) / CURVA)
            antes.append(D @ h0)
            dps.append(D)
    A, b = vstack(A).tocsr(), np.concatenate(b)
    toca = np.zeros(N * N, bool)
    toca[np.unique(A.indices[np.abs(A.data) > 0])] = True
    livre = nd.binary_dilation(toca.reshape(N, N), np.ones((3, 3)), iterations=2) & np.isfinite(z) & (presos == 0)
    livre[:1] = livre[-1:] = livre[:, :1] = livre[:, -1:] = False
    k = np.flatnonzero(livre)
    if not len(k):
        return m, None, None
    # o terreno do lado acompanha a rua: laplaciano da mudança, não da cota, senão o morro derrete
    li = np.repeat(np.arange(len(k)), 5)
    co = np.stack([k, k - 1, k + 1, k - N, k + N], 1).ravel()
    L = csr_matrix((np.tile([-4, 1, 1, 1, 1], len(k)) / MACIO, (li, co)), (len(k), N * N))
    A, L = A[:, k], L[:, k]
    K = (A.T @ A + L.T @ L + diags(np.full(len(k), 1 / SEGURA ** 2))).tocsr()
    M = diags(1 / K.diagonal())
    d, info = cg(K, A.T @ b, rtol=1e-5, maxiter=900, M=M)
    muda = np.zeros(N * N)
    muda[k] = np.clip(d, -5, 5)
    D = vstack(dps)
    a = np.concatenate(antes)
    return m, muda.reshape(N, N).astype("f4"), (np.percentile(np.abs(a), [90, 99]), np.percentile(np.abs(a + D @ muda), [90, 99]), np.abs(d).max(), np.percentile(np.abs(d), 95), info)


def peso():
    d = np.minimum(np.arange(N), np.arange(N)[::-1]) / FOLGA / 2
    p = np.clip(d, 0, 1)
    return np.minimum.outer(p, p)


def principal():
    t = time.time()
    quais = [tuple(map(int, a.split("_"))) for a in sys.argv[1:] if "_" in a]
    blocos = {}
    for arq in (SAIDA / "b").glob("*.bin"):
        q = Bloco(arq)
        blocos[tuple(map(int, arq.stem.split("_")))] = q
    g_["alt"] = {k: q.alt for k, q in blocos.items()}
    ar = pickle.load(open(CACHE / "vias.pkl", "rb"))
    g_["S"] = amostras(ar)
    v = []
    for a in ar:
        if a["ponte"]:
            # as pontas ficam livres: é ali que entra o aterro da cabeceira
            livre = min(14, a["s"][-1] * .22)
            s = np.linspace(livre, a["s"][-1] - livre, max(2, int(a["s"][-1] / 4)))
            v.append(np.c_[np.interp(s, a["s"], a["p"][:, 0]), np.interp(s, a["s"], a["p"][:, 1]), np.full(len(s), a["meia"])])
    g_["vaos"] = np.vstack(v)
    print(len(blocos), "blocos,", len(g_["S"]), "pontos de asfalto", f"{time.time() - t:.0f}s", flush=True)
    regs = quais or sorted({(k[0] // 4, k[1] // 4) for k in blocos})
    muda, tudo = {}, []
    with Pool(4) as p:
        for m, d, r in p.imap_unordered(regiao, regs):
            if d is not None:
                muda[m] = d
                tudo.append(r)
                if quais:
                    print(m, "curvatura p90/p99 antes", r[0].round(4), "dps", r[1].round(4), "mexeu até", round(r[2], 2), "p95", round(r[3], 2), "cg", r[4])
    print("curvatura média p99:", np.mean([r[0][1] for r in tudo]).round(4), "→", np.mean([r[1][1] for r in tudo]).round(4), "mexeu até", round(max(r[2] for r in tudo), 2), f"{time.time() - t:.0f}s", flush=True)
    pe, n = peso(), 0
    for (bx, by), q in blocos.items():
        soma, tot = np.zeros((129, 129)), np.zeros((129, 129))
        for mx in {(bx * 128 - FOLGA) // 512, (bx * 128 + 128 + FOLGA) // 512}:
            for my in {(by * 128 - FOLGA) // 512, (by * 128 + 128 + FOLGA) // 512}:
                c, r = (bx - mx * 4) * 128 + FOLGA, (my * 4 + 3 - by) * 128 + FOLGA
                c0, c1, r0, r1 = max(c, 0), min(c + 129, N), max(r, 0), min(r + 129, N)
                if c0 >= c1 or r0 >= r1:
                    continue
                corte = np.s_[r0 - r:r1 - r, c0 - c:c1 - c]
                w = pe[r0:r1, c0:c1]
                tot[corte] += w
                if (mx, my) in muda:
                    soma[corte] += w * muda[(mx, my)][r0:r1, c0:c1]
        d = soma / np.maximum(tot, 1e-9)
        if np.abs(d).max() < .01:
            continue
        q.s["alt"] = bytes2(delta2(np.round((q.alt + d) * 32)).ravel())
        q.salva()
        n += 1
    print("regravou", n, "blocos", f"{time.time() - t:.0f}s")


if __name__ == "__main__":
    principal()
# RNCWEB
