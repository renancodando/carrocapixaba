"""Junta as texturas do Poly Haven (CC0) num pacote só: luminância e altura em cinza. Normal sai da altura, na placa de vídeo.
uso: python detalhes.py <pasta com as texturas> ../../publico/tex/detalhes.bin"""
import io, json, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

# nome, usa ao na luminância, qualidade do webp
CAMADAS = [("asphalt_04", 1, 62), ("asphalt_02", 1, 58), ("hexagonal_concrete_paving", 1, 58), ("square_cobblestone", 1, 56), ("red_dirt_mud_01", 1, 50), ("coast_sand_01", 1, 50),
           ("leafy_grass", 1, 52), ("forest_leaves_03", 1, 50), ("rock_face_03", 1, 54), ("square_concrete_pavers", 1, 56), ("concrete_tiles_02", 1, 54), ("clay_roof_tiles_02", 1, 58),
           ("grey_plaster_03", 1, 50), ("concrete_wall_008", 1, 52), ("palm_tree_bark", 1, 50), ("concrete_pavers_02", 1, 54)]
LADO = 512


def abrir(p, modo="RGB"):
    im = Image.open(p)
    if im.mode in ("I;16", "I"):
        a = np.asarray(im, dtype=np.float32)
        return a / max(a.max(), 1)
    return np.asarray(im.convert(modo).resize((LADO, LADO), Image.LANCZOS), dtype=np.float32) / 255


def achatar(a, raio=70):
    """tira mancha grande: a cor de verdade vem da ortofoto, aqui só interessa o grão"""
    im = np.pad(a, LADO // 2, mode="wrap")
    b = np.asarray(Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(raio)), dtype=np.float32) / 255
    b = b[LADO // 2:-LADO // 2, LADO // 2:-LADO // 2]
    return a - b + b.mean()


def principal(origem, destino):
    origem, partes, cab, pos = Path(origem), [], {}, 0
    for i, (nome, ao, q) in enumerate(CAMADAS):
        d = origem / nome
        cor = abrir(d / "cor.jpg")
        lin = np.where(cor <= .04045, cor / 12.92, ((cor + .055) / 1.055) ** 2.4)
        lum = lin @ np.array([.2126, .7152, .0722], dtype=np.float32)
        if ao and (d / "ao.jpg").exists():
            lum = lum * (.45 + .55 * abrir(d / "ao.jpg", "L"))
        lum = achatar(lum / lum.mean() * .5)
        desv = lum.std()
        # .5 = média. ganho por camada pra usar os 8 bits inteiros sem estourar
        ganho = float(min(.17 / max(desv, 1e-3), 3))
        lum = np.clip(.5 + (lum - .5) * ganho, 0, 1)
        alt = abrir(d / "alt.jpg", "L")
        alt = achatar(alt, 90)
        a0, a1 = np.percentile(alt, [.5, 99.5])
        alt = np.clip((alt - a0) / max(a1 - a0, 1e-3), 0, 1)
        im = Image.fromarray((np.concatenate([lum, alt], 1) * 255).round().astype(np.uint8), "L")
        b = io.BytesIO()
        im.convert("RGB").save(b, "WEBP", quality=q, method=6)
        partes.append(b.getvalue())
        cab[f"{i}"] = [pos, len(partes[-1]), round(ganho, 3)]
        pos += len(partes[-1])
        print(nome, len(partes[-1]) // 1024, "KB ganho", round(ganho, 2), "alt", round(float(alt.std()), 3))
    j = json.dumps(cab, separators=(",", ":")).encode()
    Path(destino).parent.mkdir(parents=True, exist_ok=True)
    Path(destino).write_bytes(struct.pack("<I", len(j)) + j + b"".join(partes))
    print("total", Path(destino).stat().st_size // 1024, "KB")


# RNCWEB
if __name__ == "__main__":
    principal(*sys.argv[1:3])
