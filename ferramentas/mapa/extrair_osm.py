"""Lê o extrato do OSM do ES e separa só o que o jogo usa. (RNCWEB)"""
import pickle
import sys
import time

import numpy as np
import osmium

from base import CACHE, para_utm

CAIXA = (-41.12, -21.36, -39.58, -18.28)
VIAS = {
    "motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential",
    "living_street", "service", "track", "road", "motorway_link", "trunk_link", "primary_link",
    "secondary_link", "tertiary_link", "pedestrian", "footway", "cycleway",
}
TAGS_VIA = (
    "highway", "name", "ref", "lanes", "width", "oneway", "surface", "bridge", "tunnel", "layer",
    "maxspeed", "junction", "sidewalk", "lit", "service", "footway", "access", "tracktype",
)
AREAS = {
    "natural": {"beach", "sand", "bare_rock", "scrub", "wood", "water", "wetland", "heath", "grassland", "cliff", "shoal", "dune"},
    "landuse": {"forest", "grass", "meadow", "farmland", "orchard", "residential", "commercial", "industrial", "retail", "cemetery", "quarry", "port", "harbour", "recreation_ground", "construction", "military"},
    "leisure": {"park", "pitch", "golf_course", "garden", "stadium", "nature_reserve", "marina"},
    "waterway": {"riverbank", "dock"},
    "amenity": {"parking", "school", "university"},
    "aeroway": {"runway", "taxiway", "apron", "aerodrome"},
    "place": {"islet", "island"},
}
PONTOS = {
    "highway": {"traffic_signals", "crossing", "bus_stop", "speed_camera", "stop", "street_lamp"},
    "traffic_calming": None, "natural": {"tree", "peak", "beach", "bay", "cape"}, "man_made": None,
    "place": None, "tourism": None, "historic": None, "power": {"tower"}, "amenity": {"fuel", "place_of_worship", "townhall", "lighthouse"},
    "leisure": {"marina", "park"}, "seamark:type": None,
}


def dentro(x, y):
    return CAIXA[0] < x < CAIXA[2] and CAIXA[1] < y < CAIXA[3]


class Leitor:
    def __init__(self):
        self.vias, self.predios, self.costa, self.areas, self.pontos, self.linhas = [], [], [], [], [], []

    def _pts(self, nos):
        ids, xy = [], []
        for n in nos:
            if not n.location.valid():
                continue
            ids.append(n.ref)
            xy.append((n.location.lon, n.location.lat))
        return ids, xy

    def node(self, n):
        if not len(n.tags) or not n.location.valid() or not dentro(n.location.lon, n.location.lat):
            return
        for k, vals in PONTOS.items():
            v = n.tags.get(k)
            if v and (vals is None or v in vals):
                e, nn = para_utm(n.location.lon, n.location.lat)
                self.pontos.append((n.id, e, nn, dict((t.k, t.v) for t in n.tags)))
                return

    def way(self, w):
        t = w.tags
        hw = t.get("highway")
        tipo = None
        if hw in VIAS:
            tipo = self.vias
        elif t.get("natural") == "coastline":
            tipo = self.costa
        elif t.get("man_made") in ("pier", "breakwater", "groyne") or t.get("power") == "line" or t.get("barrier") in ("wall", "retaining_wall") or t.get("natural") == "tree_row" or t.get("railway") == "rail" or t.get("waterway") in ("river", "canal", "stream"):
            tipo = self.linhas
        if tipo is None:
            return
        ids, xy = self._pts(w.nodes)
        if len(xy) < 2 or not any(dentro(*p) for p in xy):
            return
        xs, ys = zip(*xy)
        e, n = para_utm(np.array(xs), np.array(ys))
        pts = np.stack([e, n], 1)
        if tipo is self.vias:
            tipo.append((w.id, ids, pts, {k: t[k] for k in TAGS_VIA if k in t}))
        else:
            tipo.append((w.id, pts, dict((x.k, x.v) for x in t)))

    def area(self, a):
        t = a.tags
        eh_predio = "building" in t and t["building"] != "no"
        classe = None
        if not eh_predio:
            for k, vals in AREAS.items():
                if t.get(k) in vals:
                    classe = (k, t[k])
                    break
            if classe is None:
                return
        for ext in a.outer_rings():
            _, xy = self._pts(ext)
            if len(xy) < 4 or not dentro(*xy[0]):
                continue
            xs, ys = zip(*xy)
            e, n = para_utm(np.array(xs), np.array(ys))
            anel = np.stack([e, n], 1)
            if eh_predio:
                uteis = {k: t[k] for k in ("building", "building:levels", "height", "name", "amenity", "roof:shape", "building:colour", "roof:colour", "min_height", "tourism", "historic") if k in t}
                self.predios.append((a.orig_id(), anel, uteis))
            else:
                buracos = []
                for i in a.inner_rings(ext):
                    _, b = self._pts(i)
                    if len(b) >= 4:
                        bx, by = zip(*b)
                        be, bn = para_utm(np.array(bx), np.array(by))
                        buracos.append(np.stack([be, bn], 1))
                self.areas.append((classe, anel, buracos, t.get("name")))


if __name__ == "__main__":
    t0 = time.time()
    leitor = Leitor()
    # o filtro sem-tag roda em C++; sem ele o Python passa por 25 mi de nós à toa
    fluxo = osmium.FileProcessor(sys.argv[1]).with_areas().with_filter(osmium.filter.EmptyTagFilter())
    for o in fluxo:
        if o.is_node():
            leitor.node(o)
        elif o.is_way():
            leitor.way(o)
        elif o.is_area():
            leitor.area(o)
    dados = {k: getattr(leitor, k) for k in ("vias", "predios", "costa", "areas", "pontos", "linhas")}
    with open(CACHE / "osm.pkl", "wb") as f:
        pickle.dump(dados, f, protocol=5)
    print({k: len(v) for k, v in dados.items()}, f"{time.time() - t0:.0f}s")
