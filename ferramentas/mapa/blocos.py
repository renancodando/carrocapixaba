"""Decide quais blocos de 1 km entram no jogo e monta o polígono de terra firme."""
import json
import pickle
from collections import Counter

import numpy as np
import shapely
from shapely import LineString, Point, Polygon
from shapely.ops import linemerge, polygonize, unary_union

from base import BLOCO, CACHE

RAIO_COSTA = 1500          # faixa colada no mar
RAIO_RODOVIA = 420         # corredor das estradas que ligam uma praia na outra
RODOVIAS = {"ES-060", "ES-010", "ES-261", "ES-440", "ES-257", "ES-456", "ES-124", "ES-248", "ES-315", "ES-421", "ES-487", "ES-162", "ES-146", "ES-375", "ES-477", "ES-490"}
# caixas urbanas inteiras (UTM): Grande Vitória, Piúma e Guarapari têm prioridade total
CIDADES = {
    "grande_vitoria": (355500, 7741500, 372500, 7762500),
    "piuma": (311500, 7687000, 325500, 7699500),
    "guarapari": (341000, 7710500, 351500, 7726500),
    "serra_litoral": (369000, 7762000, 382500, 7787500),
}


def terra_firme(costa):
    """Costa do OSM tem terra à esquerda. Fecha a linha principal pelo oeste e soma as ilhas."""
    fio = linemerge([LineString(p) for _, p, _ in costa])
    fios = list(fio.geoms) if fio.geom_type == "MultiLineString" else [fio]
    ilhas = [Polygon(f) for f in fios if f.is_ring]
    abertos = sorted((f for f in fios if not f.is_ring), key=lambda f: -f.length)
    print("fios abertos:", [(round(f.length / 1000, 1), [round(c) for c in (*f.coords[0], *f.coords[-1])]) for f in abertos[:6]], "ilhas", len(ilhas))
    p = np.array(abertos[0].coords)
    if p[0][1] < p[-1][1]:
        p = p[::-1]
    # agora vai de norte pra sul; fecha pelo interior
    fecho = np.array([[200000, p[-1][1]], [200000, p[0][1]]])
    corpo = Polygon(np.vstack([p, fecho])).buffer(0)
    return unary_union([corpo, *[i.buffer(0) for i in ilhas]]), abertos[0], ilhas


if __name__ == "__main__":
    d = pickle.load(open(CACHE / "osm.pkl", "rb"))
    terra, costa, ilhas = terra_firme(d["costa"])
    pickle.dump((terra, costa, ilhas), open(CACHE / "terra.pkl", "wb"))

    marca = set()

    def marca_linha(linha, raio):
        for s in np.arange(0, linha.length, 180):
            p = linha.interpolate(s)
            for i in range(int((p.x - raio) // BLOCO), int((p.x + raio) // BLOCO) + 1):
                for j in range(int((p.y - raio) // BLOCO), int((p.y + raio) // BLOCO) + 1):
                    cx, cy = max(i * BLOCO, min(p.x, (i + 1) * BLOCO)), max(j * BLOCO, min(p.y, (j + 1) * BLOCO))
                    if (cx - p.x) ** 2 + (cy - p.y) ** 2 <= raio * raio:
                        marca.add((i, j))

    marca_linha(costa, RAIO_COSTA)
    so_costa = len(marca)
    perto = costa.buffer(26000)
    shapely.prepare(perto)
    kms = Counter()
    for _, _, pts, t in d["vias"]:
        refs = {r.strip() for r in t.get("ref", "").replace(",", ";").split(";")}
        if refs & RODOVIAS and t["highway"] in ("motorway", "trunk", "primary", "secondary", "tertiary", "unclassified"):
            l = LineString(pts)
            if perto.contains(Point(pts[0])) and costa.distance(Point(pts[0])) < 11000:
                marca_linha(l, RAIO_RODOVIA)
                for r in refs & RODOVIAS:
                    kms[r] += l.length / 1000
    print("km por rodovia:", {k: round(v) for k, v in kms.most_common()})
    for x0, y0, x1, y1 in CIDADES.values():
        for i in range(x0 // BLOCO, x1 // BLOCO + 1):
            for j in range(y0 // BLOCO, y1 // BLOCO + 1):
                marca.add((i, j))

    shapely.prepare(terra)
    blocos = sorted(b for b in marca if terra.intersects(shapely.box(b[0] * BLOCO, b[1] * BLOCO, (b[0] + 1) * BLOCO, (b[1] + 1) * BLOCO)))
    macros = sorted({(i // 4, j // 4) for i, j in blocos})
    json.dump(blocos, open(CACHE / "blocos.json", "w"))
    json.dump(macros, open(CACHE / "macros.json", "w"))
    print("só costa", so_costa, "| blocos", len(blocos), "| macros", len(macros), "| costa km", round(costa.length / 1000))
# RNCWEB - litoral do ES de ponta a ponta
