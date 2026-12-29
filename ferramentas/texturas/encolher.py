"""Pacote de textura na metade do tamanho pro celular: ele já reduzia dps de baixar, então os bytes a mais eram jogados fora.
uso: python encolher.py ../../publico/tex/detalhes.bin ../../publico/tex/detalhes_leve.bin 58"""
import io, json, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image


def abrir(p):
    b = Path(p).read_bytes()
    n = struct.unpack("<I", b[:4])[0]
    return {k: (b[4 + n + v[0]:4 + n + v[0] + v[1]], v[2:]) for k, v in json.loads(b[4:4 + n]).items()}


def metade(im):
    # canal por canal: o reduce do PIL multiplica pelo alfa e a folha ganhava contorno preto
    return Image.merge(im.mode, [c.reduce(2) for c in im.split()])


# RNCWEB
def inclinacao(im):
    """quanto o relevo sobe entre texels, medido igual ao detalhe_assar.glsl"""
    a = np.asarray(im.convert("L"), dtype=np.float32) / 255
    a = a[:, a.shape[1] // 2:]
    if a.shape[0] == 512:
        m = (a + np.roll(a, -1, 0) + np.roll(a, -1, 1) + np.roll(np.roll(a, -1, 0), -1, 1)) / 4
        g = [np.roll(m, 1, e) - np.roll(m, -1, e) for e in (0, 1)]
        return float(np.std([q[::2, ::2] for q in g]))
    return float(np.std([(np.roll(a, 1, e) - np.roll(a, -1, e)) / 2 for e in (0, 1)]))


def principal(origem, destino, q):
    cab, partes, pos = {}, [], 0
    for nome, (dados, extra) in abrir(origem).items():
        if dados[:4] == b"RIFF":
            im = Image.open(io.BytesIO(dados))
            im.load()
            p, b = metade(im), io.BytesIO()
            p.save(b, "WEBP", quality=int(q), method=6, **({"alpha_quality": 90, "exact": True} if im.mode == "RGBA" else {}))
            dados = b.getvalue()
            # relevo na metade perde ladeira: guarda aqui quanto o sombreador precisa devolver
            extra = [round(inclinacao(im) / inclinacao(Image.open(io.BytesIO(dados))), 2)] if extra else []
        cab[nome] = [pos, len(dados), *extra]
        sobra = b"\0" * (-len(dados) % 4)
        partes.append(dados + sobra)
        pos += len(dados) + len(sobra)
        print(nome, len(dados) // 1000, "kB", *extra)
    j = json.dumps(cab, separators=(",", ":")).encode()
    j += b" " * (-len(j) % 4)
    Path(destino).write_bytes(struct.pack("<I", len(j)) + j + b"".join(partes))
    print("total", Path(destino).stat().st_size // 1000, "kB, era", Path(origem).stat().st_size // 1000)


if __name__ == "__main__":
    principal(*sys.argv[1:4])
