"""Mapa de 128 m dizendo quanto do oceano aberto cada pedaço de água enxerga (0 = canal, 255 = praia de frente pro mar)."""
import gzip, json, struct, sys, zlib
from pathlib import Path
import numpy as np

RAIZ = Path(__file__).resolve().parents[2] / "publico/mapa"
PASSO = 128


def alturas(p):
    b = gzip.decompress(p.read_bytes())
    n = struct.unpack_from("<I", b)[0]
    cab = json.loads(b[4:4 + n])
    t, off, q = cab["s"]["alt"]
    a = np.frombuffer(b, np.uint8, q, 4 + n + off)
    d = (a[:q // 2].astype(np.uint16) | (a[q // 2:].astype(np.uint16) << 8)).astype(np.int16).reshape(129, 129).astype(np.int32)
    return np.cumsum(np.cumsum(d, 1), 0) / 32


arqs = [p for p in (RAIZ / "b").glob("*.bin")]
xy = np.array([list(map(int, p.stem.split("_"))) for p in arqs])
x0, y0 = xy.min(0) - 8
x1, y1 = xy.max(0) + 9
N = 1024 // PASSO
agua = np.ones(((y1 - y0) * N, (x1 - x0) * N), np.float32)
# fora do mapa: a leste do bloco mais oriental de cada linha é mar, a oeste é terra
for y in range(y0, y1):
    l = xy[xy[:, 1] == y][:, 0]
    if not len(l):
        perto = xy[np.argmin(abs(xy[:, 1] - y))][1]
        l = xy[xy[:, 1] == perto][:, 0]
    j = (y1 - 1 - y) * N
    agua[j:j + N, :(l.min() - x0) * N] = 0
for p, (x, y) in zip(arqs, xy):
    a = alturas(p)[:128, :128].reshape(N, 16, N, 16)
    j, i = (y1 - 1 - y) * N, (x - x0) * N
    agua[j:j + N, i:i + N] = (a < 0).mean((1, 3)) > .5
H, W = agua.shape
soma = np.zeros((H, W), np.float32)
# 9 raios de norte a sul passando pelo leste; onda entra por onde o raio anda 5 km sem bater em terra
ang = np.radians(np.linspace(20, 175, 9))
pes = np.sin(np.linspace(.35, 2.8, 9))
for a, w in zip(ang, pes):
    livre = agua.copy()
    for d in list(range(1, 12)) + [14, 17, 20, 24, 28, 33, 39]:
        i, j = int(round(np.sin(a) * d)), int(round(-np.cos(a) * d))
        q = np.pad(agua, 40, constant_values=1)[40 + j:40 + j + H, 40 + i:40 + i + W]
        livre *= .15 + .85 * q if d < 2 else q
    soma += livre * w
soma /= pes.sum()
r = np.clip(soma * 1.6, 0, 1)
# praia: a célula de terra encostada no mar herda o vizinho, senão a espuma some na areia
for _ in range(2):
    m = np.max([np.roll(r, s, e) for s in (1, -1) for e in (0, 1)] + [r], 0)
    r = np.where(agua > 0, r, np.maximum(r, m * .98))
b = np.pad(r, 1, mode="edge")
r = (b[1:-1, 1:-1] * 4 + b[:-2, 1:-1] + b[2:, 1:-1] + b[1:-1, :-2] + b[1:-1, 2:]) / 8
cab = struct.pack("<5i", x0 * 1024 - 360000, 7750000 - y1 * 1024, W, H, PASSO)
(RAIZ / "abrigo.bin").write_bytes(gzip.compress(cab + (r * 255).round().astype(np.uint8).tobytes(), 9, mtime=0))
print(W, H, (RAIZ / "abrigo.bin").stat().st_size, "bytes")
# RNCWEB
