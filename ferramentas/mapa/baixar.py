"""Baixa relevo, ortofoto, altura de prédio e uso do solo por macrobloco de 4 km.

Fontes: GeobasES/IEMA (domínio público), Google Open Buildings 2.5D (CC-BY 4.0),
ESA WorldCover 2021 (CC-BY 4.0). Servidor público é de todo mundo: pouca conexão e cache.
"""
import json
import os
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np

for k in ("AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_SESSION_TOKEN"):
    os.environ.pop(k, None)  # os buckets são abertos, credencial só atrapalha

import rasterio
from rasterio.enums import Resampling
from rasterio.windows import from_bounds

from base import CACHE, pasta, para_geo

MACRO = 4096
FOLGA = 160
WCS = "https://ide.geobases.es.gov.br/geoserver/ows?service=WCS&version=2.0.1&request=GetCoverage&format=image/geotiff"
WMS = "https://ide.geobases.es.gov.br/geoserver/ows?service=WMS&version=1.1.1&request=GetMap&styles=&srs=EPSG:31984&format=image/jpeg"
ORTO = "geonode:iema_ortofotomosaico_es_025m_2012-2015"
SUL = "geonode__mapes-2012-2015-mdt-es-sul-5m-epsg_31984"
NORTE = "geonode__mapes-2012-2015-mdt-es-norte-5m-epsg_31984"
CORTE_N = 7839744
COG = dict(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY="4", GDAL_HTTP_RETRY_DELAY="2", VSI_CACHE="TRUE")


def pega(url, destino, minimo=2000):
    if destino.exists() and destino.stat().st_size > minimo:
        return True
    for t in range(4):
        try:
            with urllib.request.urlopen(url, timeout=90) as r:
                dado = r.read()
            if len(dado) > minimo and not dado.lstrip()[:5].startswith(b"<?xml"):
                destino.write_bytes(dado)
                return True
        except Exception as erro:
            print("tenta de novo", destino.name, erro, flush=True)
        time.sleep(1.5 * (t + 1))
    return False


def relevo(m):
    x, y = m[0] * MACRO, m[1] * MACRO
    if y + MACRO < 7642300:
        return  # o MDT do estado acaba aqui, dali pra baixo já é RJ
    destino = pasta("mdt") / f"{m[0]}_{m[1]}.tif"
    if destino.exists():
        return
    quais = [("s", SUL), ("n", NORTE)] if y < CORTE_N else [("n", NORTE), ("s", SUL)]
    partes = []
    # sul e norte não se encaixam reto: perto do corte cada um tem um pedaço que falta no outro
    for sigla, cob in quais[:2 if abs(y + MACRO / 2 - CORTE_N) < 4.6 * MACRO else 1]:
        q = pasta("mdt_partes") / f"{sigla}_{destino.name}"
        if pega(f"{WCS}&coverageId={cob}&subset=E({x - FOLGA},{x + MACRO + FOLGA})&subset=N({y - FOLGA},{y + MACRO + FOLGA})", q):
            partes.append(q)
    costura(partes, destino)


def costura(partes, destino, vazio=55555):
    """Junta as coberturas na mesma grade de 5 m. Manda a primeira, a outra só tapa buraco."""
    if not partes:
        return
    fs = [rasterio.open(p) for p in partes]
    b = [f.bounds for f in fs]
    x0, y1 = min(q.left for q in b), max(q.top for q in b)
    z = np.full((round((y1 - min(q.bottom for q in b)) / 5), round((max(q.right for q in b) - x0) / 5)), vazio, "u2")
    for f, q in zip(fs, b):
        a, i, j = f.read(1), round((y1 - q.top) / 5), round((q.left - x0) / 5)
        v = z[i:i + a.shape[0], j:j + a.shape[1]]
        falta = (v >= 5000) & (a < 5000)
        v[falta] = a[falta]
    with rasterio.open(destino, "w", driver="GTiff", height=z.shape[0], width=z.shape[1], count=1, dtype="uint16", nodata=vazio,
                       crs=fs[0].crs, transform=rasterio.transform.from_origin(x0, y1, 5, 5), compress="deflate") as f:
        f.write(z, 1)


def ortofoto(m):
    x, y = m[0] * MACRO, m[1] * MACRO
    pega(f"{WMS}&layers={ORTO}&bbox={x},{y},{x + MACRO},{y + MACRO}&width=2048&height=2048", pasta("orto") / f"{m[0]}_{m[1]}.jpg")


_fontes = None


def altura(m):
    """Altura e presença de prédio em 2 m. O dado original é 0,5 m, mas a resolução efetiva é ~4 m."""
    global _fontes
    saida = pasta("altura") / f"{m[0]}_{m[1]}.npz"
    if saida.exists():
        return
    if _fontes is None:
        _fontes = json.load(open(CACHE / "alturas_fontes.json"))
    x, y = m[0] * MACRO, m[1] * MACRO
    n = MACRO // 2
    alt, pre = np.zeros((n, n), "f4"), np.zeros((n, n), "f4")
    with rasterio.Env(**COG):
        for url, x0, y1, lx, ly in _fontes:
            if x0 >= x + MACRO or x0 + lx <= x or y1 <= y or y1 - ly >= y + MACRO:
                continue
            for tent in range(4):
                try:
                    with rasterio.open("/vsicurl/" + url) as d:
                        jan = from_bounds(x, y, x + MACRO, y + MACRO, d.transform)
                        a = d.read([2, 3], window=jan, out_shape=(2, n, n), boundless=True, fill_value=0, resampling=Resampling.average)
                    a = np.nan_to_num(np.where(a < 0, 0, a))
                    troca = a[1] > pre
                    alt[troca], pre[troca] = a[0][troca], a[1][troca]
                    break
                except Exception as erro:
                    print("altura", m, erro, flush=True)
                    time.sleep(2 + tent)
    np.savez_compressed(saida, alt=np.round(alt * 4).clip(0, 65535).astype("u2"), pre=(pre * 255).astype("u1"))


def solo(m):
    saida = pasta("solo") / f"{m[0]}_{m[1]}.npy"
    if saida.exists():
        return
    from rasterio.transform import from_origin
    from rasterio.vrt import WarpedVRT
    x, y = m[0] * MACRO, m[1] * MACRO
    n = MACRO // 8
    lon, lat = para_geo(x + MACRO / 2, y + MACRO / 2)
    fim = np.zeros((n, n), "u1")
    with rasterio.Env(**COG):
        for la in {int(np.floor((lat + d) / 3) * 3) for d in (-.03, .03)}:
            for lo in {int(np.floor((lon + d) / 3) * 3) for d in (-.03, .03)}:
                url = f"/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_S{-la:02d}W{-lo:03d}_Map.tif"
                with rasterio.open(url) as d, WarpedVRT(d, crs="EPSG:31984", transform=from_origin(x, y + MACRO, 8, 8), width=n, height=n, resampling=Resampling.nearest) as v:
                    a = v.read(1)
                    fim = np.where(fim == 0, a, fim)
    np.save(saida, fim)


if __name__ == "__main__":
    macros = [tuple(m) for m in json.load(open(CACHE / "macros.json"))]
    tarefas = {"relevo": (relevo, 3), "ortofoto": (ortofoto, 3), "altura": (altura, 6), "solo": (solo, 6)}
    quais = sys.argv[1:] or list(tarefas)
    for q in quais:
        f, n = tarefas[q]
        t = time.time()
        with ThreadPoolExecutor(n) as ex:
            list(ex.map(f, macros))
        print(q, len(macros), f"{time.time() - t:.0f}s", flush=True)
# feito na RNCWEB
