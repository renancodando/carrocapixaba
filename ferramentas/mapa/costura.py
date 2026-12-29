"""Fecha o degrau na divisa dos blocos.

Cada região de 4 km sai sozinha do relevo.py, e onde o MDT tem furo as duas chutam diferente: sobrava um degrau de 2 m
atravessando o mangue do Lameirão. Aqui os dois lados andam até o meio do caminho e a diferença some em 320 m.
É o último passo do relevo. Pode repetir à vontade, bloco que já casa ninguém toca.
"""
import numpy as np

from base import SAIDA
from gerar import bytes2, delta2
from marcos import Bloco

SOME = 40        # nós até a correção morrer
RASO = -1.2      # mais fundo que isso ninguém vê


def suave(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def casa(alt, dx, dy, some):
    """Um sentido por vez: leste com oeste, dps norte com sul. RNCWEB"""
    pior = 0
    for (x, y), a in alt.items():
        b = alt.get((x + dx, y + dy))
        if b is None:
            continue
        a, b = (a, b) if dx else (a.T, b.T)      # deitado, a divisa de baixo é igual à do lado
        u, v = a[:, -1].copy(), b[:, 0].copy()
        d = (u - v) / 2 * suave(np.maximum(u, v) - RASO + 1)
        pior = max(pior, np.abs(d).max() * 2)
        a -= d[:, None] * some[::-1]
        b += d[:, None] * some
    return pior


def main():
    blocos = {b.stem: Bloco(b) for b in (SAIDA / "b").glob("*.bin")}
    alt = {tuple(map(int, k.split("_"))): q.alt.copy() for k, q in blocos.items()}
    some = suave(1 - np.arange(129) / SOME)
    for volta in range(4):
        print("degrau que sobra", round(casa(alt, 1, 0, some), 2), round(casa(alt, 0, -1, some), 2))
    n = 0
    for k, q in blocos.items():
        a = alt[tuple(map(int, k.split("_")))]
        if np.abs(a - q.alt).max() > .02:
            q.s["alt"] = bytes2(delta2(np.round(a * 32)).ravel())
            q.salva()
            n += 1
    print("costurou", n, "blocos de", len(blocos))


if __name__ == "__main__":
    main()
