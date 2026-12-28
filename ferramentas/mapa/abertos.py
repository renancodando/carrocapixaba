"""Puxa o que é grande e é de todo mundo: prédio do litoral (Overture) e a lista de rasters de altura (Google Open Buildings 2.5D).

python abertos.py 2026-12-16.0      # versão do Overture; as que existem tão em docs.overturemaps.org/release-calendar
"""
import json
import os
import sys
import urllib.request

import duckdb

from base import CACHE

for k in ("AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_SESSION_TOKEN"):
    os.environ.pop(k, None)  # os baldes são abertos, credencial só atrapalha

CAIXA = (-41.10, -21.35, -39.60, -18.30)
ALTURAS = "https://storage.googleapis.com/open-buildings-temporal-data/v1/manifests/{}_EPSG_32724_2023_06_30.json"


def predios(versao, destino):
    """Um milhão e meio de telhado do ES. Uns 20 s numa conexão boa, vai passar um café."""
    x0, y0, x1, y1 = CAIXA
    c = duckdb.connect(str(destino))
    c.execute("install httpfs; load httpfs; set s3_region = 'us-west-2'; set threads = 8")
    c.execute("create or replace secret aberto (type s3, provider config, key_id '', secret '', region 'us-west-2')")
    c.execute(f"""
        create or replace table pred as
        select geometry, height, num_floors, class, sources[1].dataset src
        from read_parquet('s3://overturemaps-us-west-2/release/{versao}/theme=buildings/type=building/*', hive_partitioning = 1)
        where bbox.xmin between {x0} and {x1} and bbox.ymin between {y0} and {y1}""")
    print(c.execute("select src, count(*) from pred group by 1 order by 2 desc").fetchall())


def alturas(destino):
    """O raster de altura vem picado em centenas de arquivos: guarda onde cada um começa e baixa só a janela que precisa."""
    fontes = []
    for zona in ("01", "07"):
        with urllib.request.urlopen(ALTURAS.format(zona), timeout=60) as r:
            d = json.load(r)
        base = d["uriPrefix"].replace("gs://", "https://storage.googleapis.com/")
        for jogo in d["tilesets"]:
            for f in jogo["sources"]:
                t, m = f["affineTransform"], f["dimensions"]
                fontes.append((base + f["uris"][0], t["translateX"], t["translateY"], m["width"] * .5, m["height"] * .5))
    destino.write_text(json.dumps(fontes))
    print(len(fontes), "rasters de altura")


if __name__ == "__main__":
    CACHE.mkdir(parents=True, exist_ok=True)
    alturas(CACHE / "alturas_fontes.json")
    if len(sys.argv) > 1:
        predios(sys.argv[1], CACHE / "predios.duckdb")

# RNCWEB
