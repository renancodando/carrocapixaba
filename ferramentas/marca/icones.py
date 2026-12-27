"""Escudo do jogo em SVG com a letra já virada em curva: ícone de app não carrega fonte, e Arial em placa de rodovia é crime."""
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

RAIZ = Path(__file__).resolve().parents[2]
FONTE = TTFont(RAIZ / "publico/fontes/overpass-900.woff2")
FORA = "M60 2c9 6.5 19 9 31 7.5 3-.4 6-1.2 8.8-2.5L117 24c-5.3 11-5.2 21-1.6 33 6.6 22 .8 47-22.4 60-11 6.2-22.4 8.5-33 13-10.6-4.5-22-6.8-33-13C3.8 104-2 79 4.6 57 8.2 45 8.3 35 3 24L20.2 7c2.8 1.3 5.8 2.1 8.8 2.5C41 11 51 8.5 60 2z"
FRISO = "M60 8.5c9 5.5 19.5 7.5 31 6 2.7-.3 5.2-.9 7.7-1.8l12.8 12.4c-4.3 10.7-3.9 21-.4 32.9 6 20.5.6 43-20.6 54.8-10 5.5-20.5 7.8-30.5 11.9-10-4.1-20.5-6.4-30.5-11.9C8.3 101 2.9 78.5 8.9 58c3.5-11.9 3.9-22.2-.4-32.9l12.8-12.4c2.5.9 5 1.5 7.7 1.8 11.5 1.5 22-.5 31-6z"


def letreiro(texto, y, corpo, folga):
    mapa, glifos, upm = FONTE.getBestCmap(), FONTE.getGlyphSet(), FONTE["head"].unitsPerEm
    e = corpo / upm
    larg = sum(glifos[mapa[ord(c)]].width * e + folga for c in texto) - folga
    x, saida = 60 - larg / 2, SVGPathPen(glifos, ntos=lambda v: f"{v:.1f}".rstrip("0").rstrip("."))
    for c in texto:
        g = glifos[mapa[ord(c)]]
        g.draw(TransformPen(saida, (e, 0, 0, -e, x, y)))
        x += g.width * e + folga
    return saida.getCommands()


def escudo():
    return (f'<path fill="#f7f8f5" d="{FORA}"/><path fill="none" stroke="#17191b" stroke-width="4" d="{FRISO}"/>'
            f'<path fill="#17191b" d="M10.2 46.5h99.6v4H10.2z"/><path fill="#17191b" d="{letreiro("FUGA", 39.5, 24, 1.5)}{letreiro("028", 98, 54, -1.5)}"/>')


def quadrado(folga):
    """Fundo verde de placa com a faixa amarela da pista. 'folga' é quanto o Android pode mastigar da borda."""
    e = (512 - 2 * folga) / 132
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path fill="#00613d" d="M0 0h512v512H0z"/>'
            f'<path fill="#2b2e31" d="M176 512 238 0h36l62 512z"/><path fill="#f6b400" d="M249 0h14l5 96h-24zM240 392h32l6 120h-44z"/>'
            f'<g transform="translate({256 - 60 * e:.2f} {folga}) scale({e:.4f})">{escudo()}</g></svg>')


pasta = RAIZ / "publico/icones"
pasta.mkdir(exist_ok=True)
(pasta / "escudo.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 0 132 132">{escudo()}</svg><!-- RNCWEB -->\n')
(pasta / "app.svg").write_text(quadrado(44))
(pasta / "app-solto.svg").write_text(quadrado(96))
