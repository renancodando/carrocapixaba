"""Base comum do pipeline do mapa: pastas, projeção e contas de bloco."""
import os
from pathlib import Path

from pyproj import Transformer

RAIZ = Path(__file__).resolve().parents[2]
CACHE = Path(os.environ.get("FUGA_CACHE", RAIZ / ".cache-mapa"))
SAIDA = Path(os.environ.get("FUGA_SAIDA", RAIZ / "publico" / "mapa"))

# UTM 24S em metro puro. Trabalhar em lat/lon aqui é pedir pra sofrer.
EPSG = 31984
ORIGEM_E, ORIGEM_N = 360000, 7750000
BLOCO = 1024      # lado do bloco de perto (m)
REGIAO = 16384    # lado da região distante (m)

_ida = Transformer.from_crs(4326, EPSG, always_xy=True)
_volta = Transformer.from_crs(EPSG, 4326, always_xy=True)


def para_utm(lon, lat):
    return _ida.transform(lon, lat)


def para_geo(e, n):
    return _volta.transform(e, n)


def bloco_de(e, n):
    return int(e // BLOCO), int(n // BLOCO)


def limites(bx, by, lado=BLOCO, folga=0):
    return bx * lado - folga, by * lado - folga, (bx + 1) * lado + folga, (by + 1) * lado + folga


def pasta(nome):
    p = CACHE / nome
    p.mkdir(parents=True, exist_ok=True)
    return p

# RNCWEB
