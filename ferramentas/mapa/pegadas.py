"""Pegadas de prédio (Overture: OSM + Google + Microsoft) em UTM, só do que tá nos blocos. (RNCWEB)"""
import json
import pickle
import sys
import time

import duckdb
import numpy as np
import shapely

from base import BLOCO, CACHE, para_utm

t = time.time()
blocos = {tuple(b) for b in json.load(open(CACHE / "blocos.json"))}
cob = {(i + a, j + b) for i, j in blocos for a in (-1, 0, 1) for b in (-1, 0, 1)}
c = duckdb.connect(sys.argv[1], read_only=True)
c.execute("load spatial" if False else "select 1")
linhas = c.execute("select geometry, height, num_floors, class, src from pred").fetchnumpy()
g = linhas["geometry"]
geo = shapely.from_wkb(np.array([bytes(x) if x is not None else None for x in g], dtype=object))
print("lidas", len(geo), f"{time.time() - t:.0f}s", flush=True)
xy = shapely.get_coordinates(shapely.centroid(geo))
e, n = para_utm(xy[:, 0], xy[:, 1])
fica = np.fromiter(((int(a // BLOCO), int(b // BLOCO)) in cob for a, b in zip(e, n)), bool, len(e))
geo = geo[fica]
geo = shapely.transform(geo, lambda p: np.stack(para_utm(p[:, 0], p[:, 1]), 1))
geo = shapely.simplify(shapely.make_valid(geo), .35)
partes, dono = shapely.get_parts(geo, return_index=True)
ok = (shapely.get_type_id(partes) == 3) & (shapely.area(partes) > 14)
partes, dono = partes[ok], dono[ok]


def limpo(nome, padrao):
    a = np.ma.filled(linhas[nome], padrao) if np.ma.isMaskedArray(linhas[nome]) else linhas[nome]
    return a[fica][dono]


andares = np.nan_to_num(limpo("num_floors", 0).astype("f4"))
classe = np.array([str(x) if x is not None else "" for x in limpo("class", "")])
fonte = np.array([str(x)[:3] for x in limpo("src", "")])
pickle.dump(dict(geo=partes, andares=andares, classe=classe, fonte=fonte), open(CACHE / "pegadas.pkl", "wb"), protocol=5)
print("pegadas", len(partes), "com andares", int((andares > 0).sum()), f"{time.time() - t:.0f}s")
