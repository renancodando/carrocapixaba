"""Terreno em 4 m por macrobloco: tira os degraus do MDT e esculpe praia, mar e rio."""
import json
import pickle
import sys
import time
from functools import lru_cache
from multiprocessing import Pool

import numpy as np
import rasterio
import shapely
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy import ndimage as nd

from base import CACHE, pasta

MACRO, FOLGA, PASSO = 4096, 160, 4
N = (MACRO + 2 * FOLGA) // PASSO + 1


def suave(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def desquantizar(z, valido):
    """O MDT vem em metro inteiro. Acha a superfície mais lisa que ainda respeita ±0,5 m."""
    bruto = z.copy()
    for s in (6, 5, 4, 3, 3, 2, 2, 2, 1.5, 1.5, 1.2, 1.2):
        z = nd.gaussian_filter(z, s)
        z = np.where(valido, np.clip(z, bruto - .5, bruto + .5), z)
    return nd.gaussian_filter(z, 1)


@lru_cache(1)
def _camadas():
    d = pickle.load(open(CACHE / "osm.pkl", "rb"))
    terra, _, _ = pickle.load(open(CACHE / "terra.pkl", "rb"))
    agua = [shapely.Polygon(a, b).buffer(0) for (k, v), a, b, _ in d["areas"] if v in ("water", "riverbank", "dock") and len(a) > 3]
    agua = [a for a in agua if not a.is_empty and a.area > 250]
    rios = [shapely.LineString(p).buffer({"river": 9, "canal": 5}.get(t.get("waterway"), 0)) for _, p, t in d["linhas"] if t.get("waterway") in ("river", "canal")]
    return terra, agua, shapely.STRtree(agua), rios, shapely.STRtree(rios)


def _pinta(geoms, tr, n):
    geoms = [g for g in geoms if not g.is_empty]
    return rasterize(geoms, out_shape=(n, n), transform=tr, fill=0, default_value=1, dtype="u1").astype(bool) if geoms else np.zeros((n, n), bool)


def macro(m):
    saida = pasta("relevo4") / f"{m[0]}_{m[1]}.npz"
    if saida.exists():
        return
    x0, y0 = m[0] * MACRO - FOLGA, m[1] * MACRO - FOLGA
    arq = CACHE / "mdt" / f"{m[0]}_{m[1]}.tif"
    # norte em cima; centro do pixel cai exatamente no nó da grade
    xs = x0 + np.arange(N) * PASSO
    ys = y0 + np.arange(N)[::-1] * PASSO
    if arq.exists():
        with rasterio.open(arq) as r:
            b, t = r.read(1).astype("f4"), r.transform
        ok = (b < 5000) & (b >= 0)
        z = desquantizar(np.where(ok, b, 0), ok)
        col = (xs - t.c) / t.a - .5
        lin = (ys - t.f) / t.e - .5
        g = np.meshgrid(lin, col, indexing="ij")
        mdt = nd.map_coordinates(z, g, order=1, mode="nearest")
        ok = nd.map_coordinates(ok.astype("f4"), g, order=0, mode="nearest") > .5
    else:
        mdt, ok = np.full((N, N), 2.5, "f4"), np.zeros((N, N), bool)

    terra, agua, arv, rios, arv_r = _camadas()
    extra = 100                                    # borda a mais só pra distância até a costa sair certa
    n2 = N + 2 * extra
    tr = from_origin(x0 - (extra + .5) * PASSO, y0 + (N - 1 + extra + .5) * PASSO, PASSO, PASSO)
    cx = shapely.box(x0 - extra * PASSO, y0 - extra * PASSO, x0 + (N + extra) * PASSO, y0 + (N + extra) * PASSO)
    seco = _pinta([terra.intersection(cx)], tr, n2)
    dist = (nd.distance_transform_edt(seco) - nd.distance_transform_edt(~seco)) * PASSO if seco.any() and not seco.all() else np.where(seco, 9999., -9999.)
    rio = _pinta([agua[i].intersection(cx) for i in arv.query(cx)] + [rios[i].intersection(cx) for i in arv_r.query(cx)], tr, n2) & seco
    drio = nd.distance_transform_edt(rio) * PASSO
    fora = nd.distance_transform_edt(~rio) * PASSO if rio.any() else np.full((n2, n2), 9999.)
    c = slice(extra, extra + N)
    dist, rio, drio, fora = (a[c, c].astype("f4") for a in (dist, rio, drio, fora))

    # fora do MDT mas em terra (ponta de praia, mangue, divisa): sai da última cota medida e vai morrendo na planície
    chute = np.clip(1.5 + dist * .03, 0, 4.2)
    if ok.any() and not ok.all():
        longe, q = nd.distance_transform_edt(~ok, return_indices=True)
        chute += (nd.gaussian_filter(mdt[tuple(q)], 5) - chute) * np.exp(-longe * PASSO / 260)
    base = np.where(ok, mdt, chute)
    # o MDT saiu de curva de 5 m: a baixada inteira trava em 5, até com o pé na areia. Desce ela pro real
    base = base - 2.3 * (1 - suave(5, 24, base))
    ingreme = nd.maximum_filter(np.where(dist > 0, base, 0), 31) > 9
    praia = .75 + 2.9 * (1 - np.exp(-np.maximum(dist, 0) / 48))
    peso = np.where(ingreme, suave(0, 26, dist), suave(18, 85, dist))
    peso = nd.gaussian_filter(peso.astype("f4"), 2)
    z = base * peso + praia * (1 - peso)
    z = np.maximum(z, np.where(dist > 30, 1.35, .6))
    fundo = -np.minimum(-dist * .042, 3) - np.clip((-dist - 70) * .011, 0, 22)
    z = np.where(dist < 0, .75 + fundo, z)

    # rio: no nível do mar vira calha; subindo o vale a lâmina acompanha o terreno e o sombreador faz a água
    r = rio.astype(bool)
    lamina = np.maximum(nd.gaussian_filter(base, 14) - 3.5, 0)
    calha = lamina - (.4 + np.minimum(drio * .07, 2.6)) * (1 - suave(0, .6, lamina))
    z = np.where(r & (dist > 0), calha, z)
    beira = (fora > 0) & (fora < 14) & (dist > 12)
    z = np.where(beira, np.maximum(np.minimum(z, lamina + 1.3 + fora * .22), lamina + .9 + fora * .05), z)
    z = nd.gaussian_filter(z, .8)
    np.savez_compressed(saida, z=np.round(z * 32).astype("i2"), costa=np.clip(np.round(dist / 4), -127, 127).astype("i1"), agua=(rio > 0))


class Relevo:
    """Amostra o terreno em qualquer ponto do litoral, sem se preocupar com emenda."""

    def __init__(self, camada="relevo4", campo="z"):
        self.camada, self.campo = camada, campo
        self._cache = {}

    def _pega(self, m):
        if m not in self._cache:
            if len(self._cache) > 24:
                self._cache.pop(next(iter(self._cache)))
            p = CACHE / self.camada / f"{m[0]}_{m[1]}.npz"
            self._cache[m] = np.load(p)[self.campo].astype("f4") / (32 if self.campo == "z" else 1) if p.exists() else None
        return self._cache[m]

    def _perto(self, m, e, n):
        """Região que não tem relevo: responde a vizinha mais perto, com a cota da beirada dela."""
        viz = [(m[0] + i, m[1] + j) for i in (-1, 0, 1) for j in (-1, 0, 1) if (i or j) and self._pega((m[0] + i, m[1] + j)) is not None]
        if not viz:
            return None
        d = np.stack([np.hypot(np.maximum(np.maximum(v[0] * MACRO - e, e - (v[0] + 1) * MACRO), 0), np.maximum(np.maximum(v[1] * MACRO - n, n - (v[1] + 1) * MACRO), 0)) for v in viz])
        return np.array(viz)[d.argmin(0)]

    def __call__(self, e, n):
        e, n = np.atleast_1d(np.asarray(e, "f8")), np.atleast_1d(np.asarray(n, "f8"))
        s = np.full(e.shape, 2.0, "f4")
        mx, my = (e // MACRO).astype(int), (n // MACRO).astype(int)
        # aqui valia 2 m pra quem saísse do mapa: a rua mergulhava 30 m na divisa e cavava o terreno junto
        for m in {(int(a), int(b)) for a, b in zip(mx.ravel(), my.ravel())}:
            if self._pega(m) is None:
                q = (e // MACRO == m[0]) & (n // MACRO == m[1])
                v = self._perto(m, e[q], n[q])
                if v is not None:
                    mx[q], my[q] = v[..., 0], v[..., 1]
        for m in {(int(a), int(b)) for a, b in zip(mx.ravel(), my.ravel())}:
            q = (mx == m[0]) & (my == m[1])
            z = self._pega(m)
            if z is None:
                continue
            col = (e[q] - (m[0] * MACRO - FOLGA)) / PASSO
            lin = (N - 1) - (n[q] - (m[1] * MACRO - FOLGA)) / PASSO
            s[q] = nd.map_coordinates(z, [lin, col], order=1, mode="nearest")
        return s


if __name__ == "__main__":
    ms = [tuple(x) for x in json.load(open(CACHE / "macros.json"))]
    if len(sys.argv) > 1:
        ms = [tuple(map(int, a.split("_"))) for a in sys.argv[1:]]
    ms = [m for m in ms if (CACHE / "mdt" / f"{m[0]}_{m[1]}.tif").exists() or (m[1] + 1) * MACRO < 7642300]
    t = time.time()
    _camadas()
    with Pool(3) as p:
        for i, _ in enumerate(p.imap_unordered(macro, ms)):
            if i % 20 == 0:
                print(i, len(ms), f"{time.time() - t:.0f}s", flush=True)
    print("relevo ok", len(ms), f"{time.time() - t:.0f}s")
# RNCWEB
