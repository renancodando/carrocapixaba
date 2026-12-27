"""Estrelas do Bright Star Catalogue e a face visível da Lua (NASA/LRO), prontas pro jogo.

uso: python empacotar.py bsc5.dat.gz lroc_color_poles_1k.jpg
"""
import gzip
import sys
from pathlib import Path

import numpy as np
from PIL import Image

SAIDA = Path(__file__).resolve().parents[2] / "publico" / "ceu"
SAIDA.mkdir(parents=True, exist_ok=True)

linhas = []
for l in gzip.open(sys.argv[1], "rt", encoding="latin-1"):
    try:
        ar = (int(l[75:77]) + int(l[77:79]) / 60 + float(l[79:83]) / 3600) * 15
        dec = (int(l[84:86]) + int(l[86:88]) / 60 + int(l[88:90]) / 3600) * (-1 if l[83] == "-" else 1)
        mag, bv = float(l[102:107]), float(l[109:114] or 0.4)
    except ValueError:
        continue
    if mag < 5.9:
        linhas.append((mag, ar, dec, bv))
linhas.sort()                      # mais brilhante primeiro: celular fraco desenha só o começo da lista
m, ar, dec, bv = np.array(linhas).T
dado = np.zeros(len(m), [("ar", "<u2"), ("dec", "<i2"), ("mag", "u1"), ("bv", "u1")])
dado["ar"], dado["dec"] = np.round(ar / 360 * 65535), np.round(dec / 90 * 32767)
dado["mag"], dado["bv"] = np.clip(np.round((m + 2) * 30), 0, 255), np.clip(np.round((bv + .5) * 100), 0, 255)
(SAIDA / "estrelas.bin").write_bytes(dado.tobytes())
print(len(m), "estrelas,", dado.nbytes, "bytes; mais brilhante", m[0], ar[0], dec[0])

mapa = np.asarray(Image.open(sys.argv[2]).convert("RGB")).astype("f4")
n = 256
y, x = np.mgrid[1:-1:n * 1j, -1:1:n * 1j]
z = np.sqrt(np.clip(1 - x * x - y * y, 0, 1))
lat, lon = np.arcsin(np.clip(y, -1, 1)), np.arctan2(x, np.maximum(z, 1e-3))
u, v = (lon / (2 * np.pi) + .5) * mapa.shape[1] - .5, (.5 - lat / np.pi) * mapa.shape[0] - .5
i, j = np.floor(v).astype(int), np.floor(u).astype(int)
fv, fu = (v - i)[..., None], (u - j)[..., None]
p = lambda a, b: mapa[np.clip(a, 0, mapa.shape[0] - 1), b % mapa.shape[1]]
d = (p(i, j) * (1 - fu) + p(i, j + 1) * fu) * (1 - fv) + (p(i + 1, j) * (1 - fu) + p(i + 1, j + 1) * fu) * fv
Image.fromarray(np.clip(d, 0, 255).astype("u1")).save(SAIDA / "lua.webp", quality=72, method=6)
print("lua", (SAIDA / "lua.webp").stat().st_size, "bytes")
# RNCWEB
