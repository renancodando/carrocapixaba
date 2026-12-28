"""De onde vieram RAY, OZO e SOL_FORA (fonte/glsl/atmosfera.glsl e fonte/ceu/ceu.js).

Calcula o céu em 48 comprimentos de onda, converte pra sRGB linear e procura os três canais que dão a mesma cor
do meio-dia ao fim do crepúsculo. Só precisa rodar de novo se alguém mexer na receita do ar. ~20 s.
    pip install numpy scipy && python ferramentas/ceu/ajuste.py
"""
import numpy as np
from scipy.optimize import least_squares

R0, R1 = 6360.0, 6460.0
MIE, MIE_ESCALA, MIE_ALBEDO, MIE_G = 0.012, 1.2, 0.9, 0.76
ELEVACOES = [70, 40, 20, 10, 5, 2, 0, -2, -4, -6]
PESOS = [1.6, 1.2, 0.7, 0.7, 1.6]  # luz no chão, zênite, horizonte do sol, horizonte oposto, sol direto

ONDA = np.arange(360, 840, 10) * 1e-3  # µm
SOL = np.array([
    1.11776, 1.14259, 1.01249, 1.14716, 1.72765, 1.73054, 1.6887, 1.61253, 1.91198, 2.03474, 2.02042, 2.02212, 1.93377, 1.95809, 1.91686, 1.8298,
    1.8685, 1.8931, 1.85149, 1.8504, 1.8341, 1.8345, 1.8147, 1.78158, 1.7533, 1.6965, 1.68194, 1.64654, 1.6048, 1.52143, 1.55622, 1.5113,
    1.474, 1.4482, 1.41018, 1.36775, 1.34188, 1.31429, 1.28303, 1.26758, 1.2367, 1.2082, 1.18737, 1.14683, 1.12362, 1.1058, 1.07124, 1.04992])
OZONIO = np.array([
    1.18e-27, 2.182e-28, 2.818e-28, 6.636e-28, 1.527e-27, 2.763e-27, 5.52e-27, 8.451e-27, 1.582e-26, 2.316e-26, 3.669e-26, 4.924e-26,
    7.752e-26, 9.016e-26, 1.48e-25, 1.602e-25, 2.139e-25, 2.755e-25, 3.091e-25, 3.5e-25, 4.266e-25, 4.672e-25, 4.398e-25, 4.701e-25,
    5.019e-25, 4.305e-25, 3.74e-25, 3.215e-25, 2.662e-25, 2.238e-25, 1.852e-25, 1.473e-25, 1.209e-25, 9.423e-26, 7.455e-26, 6.566e-26,
    5.105e-26, 4.15e-26, 4.228e-26, 3.237e-26, 2.451e-26, 2.801e-26, 2.534e-26, 1.624e-26, 1.465e-26, 2.078e-26, 1.383e-26, 7.105e-27]) * 5.374e21
RAYLEIGH = 1.24062e-3 * ONDA ** -4


def para_srgb():
    """Matriz que leva a transmissão espectral direto pra sRGB linear, já com a cor do sol embutida."""
    nm = ONDA * 1e3
    lobo = lambda centro, esq, dirt: np.exp(-0.5 * ((nm - centro) / np.where(nm < centro, esq, dirt)) ** 2)
    xyz = np.stack([
        1.056 * lobo(599.8, 37.9, 31.0) + 0.362 * lobo(442.0, 16.0, 26.7) - 0.065 * lobo(501.1, 20.4, 26.2),
        0.821 * lobo(568.8, 46.9, 40.5) + 0.286 * lobo(530.9, 16.3, 31.1),
        1.217 * lobo(437.0, 11.8, 36.0) + 0.681 * lobo(459.0, 26.0, 13.8)])
    m = np.array([[3.2406, -1.5372, -0.4986], [-0.9689, 1.8758, 0.0415], [0.0557, -0.2040, 1.0570]]) @ xyz * SOL
    return m / m.sum(1)[1]


def densidades(h):
    h = np.maximum(h, 0)
    return np.exp(-h / 8), MIE * np.exp(-h / MIE_ESCALA) + 3.6e-3 * np.exp(-h / 1.2), np.maximum(0, 1 - np.abs(h - 25) / 15)


def saida(r, mu, raio):
    return -r * mu + np.sqrt(np.maximum(r * r * (mu * mu - 1) + raio * raio, 0))


def horizonte(r):
    return -np.sqrt(np.maximum(1 - (R0 / r) ** 2, 0))


NH, NM = 64, 256


def tabela_colunas(passos=200):
    """Quanto de cada gás tem até sair do ar. Não depende da cor, então serve pros 48 canais e pros 3."""
    h, u = np.meshgrid(np.linspace(0, 1, NH) ** 2 * 100, np.linspace(0, 1, NM), indexing="ij")
    r = R0 + h
    hor = horizonte(r)
    mu = hor + (1 - hor) * u ** 2
    longe, col = saida(r, mu, R1), np.zeros((3, NH, NM))
    for i in range(passos):
        t0, t1 = longe * (i / passos) ** 2, longe * ((i + 1) / passos) ** 2
        t = (t0 + t1) / 2
        col += np.stack(densidades(np.sqrt(r ** 2 + t * t + 2 * r * mu * t) - R0)) * (t1 - t0)
    return col


COLUNAS = tabela_colunas()


def bilinear(tab, v, u):
    i, j = np.minimum(v.astype(int), tab.shape[-2] - 2), np.minimum(u.astype(int), tab.shape[-1] - 2)
    a, b = v - i, u - j
    return (tab[:, i, j] * (1 - b) + tab[:, i, j + 1] * b) * (1 - a) + (tab[:, i + 1, j] * (1 - b) + tab[:, i + 1, j + 1] * b) * a


def transmissao(r, mu, ray, ozo):
    hor = horizonte(r)
    c = bilinear(COLUNAS, np.sqrt(np.clip((r - R0) / 100, 0, 1)) * (NH - 1), np.sqrt(np.clip((mu - hor) / (1 - hor), 0, 1)) * (NM - 1))
    borda = np.clip((mu - hor + 0.012) / 0.024, 0, 1)
    return np.exp(-(c[0][..., None] * ray + c[1][..., None] + c[2][..., None] * ozo)) * (borda * borda * (3 - 2 * borda))[..., None]


def meio(r, ray, ozo):
    a, m, o = (q[..., None] for q in densidades(r - R0))
    return a * ray, m * MIE_ALBEDO, a * ray + m + o * ozo


def multiplo(ray, ozo, n=24):
    """Luz que já quicou mais de uma vez, igual ao multi.glsl."""
    mu_sol, h = np.meshgrid(np.linspace(-1, 1, n), np.linspace(0.01, 99.9, n), indexing="ij")
    zero = np.zeros_like(h)
    o, s = np.stack([zero, R0 + h, zero], -1), np.stack([np.sqrt(1 - mu_sol ** 2), mu_sol, zero], -1)
    luz, volta = np.zeros(h.shape + (len(ray),)), np.zeros(h.shape + (len(ray),))
    for k in range(64):
        z, a = 1 - (k + 0.5) / 32, 2.39996323 * k
        d = np.array([np.sqrt(1 - z * z) * np.cos(a), z, np.sqrt(1 - z * z) * np.sin(a)])
        r = np.linalg.norm(o, axis=-1)
        mu = (o @ d) / r
        disc = r * r * (mu * mu - 1) + R0 * R0
        chao = np.where((disc > 0) & (mu < 0), -r * mu - np.sqrt(np.maximum(disc, 0)), -1)
        dt, passa = np.where(chao > 0, chao, saida(r, mu, R1)) / 20, np.ones_like(luz)
        for i in range(20):
            p = o + d * ((i + 0.5) * dt)[..., None]
            rp = np.linalg.norm(p, axis=-1)
            dr, dm, ext = meio(rp, ray, ozo)
            tp = np.exp(-ext * dt[..., None])
            w = passa * (1 - tp) * (dr + dm) / np.maximum(ext, 1e-9)
            luz += w * transmissao(rp, np.sum(p * s, -1) / rp, ray, ozo) / (4 * np.pi)
            volta += w
            passa = passa * tp
        p = o + d * np.maximum(chao, 0)[..., None]
        rp = np.linalg.norm(p, axis=-1)
        ms = np.sum(p * s, -1) / rp
        luz += np.where(chao[..., None] > 0, passa * transmissao(np.maximum(rp, R0 + 1e-3), ms, ray, ozo) * np.maximum(ms, 0)[..., None] * 0.16 / np.pi, 0)
    return luz / 64 / (1 - volta / 64)


def direcoes():
    """Meio hemisfério com peso de cosseno (o céu é simétrico) e três direções soltas: zênite, frente e costas do sol a 12°."""
    d, w = [], []
    for ze in np.radians(np.arange(7.5, 90, 15)):
        for az in np.radians(np.arange(15, 180, 30)):
            d.append([np.sin(ze) * np.cos(az), np.cos(ze), np.sin(ze) * np.sin(az)])
            w.append(np.cos(ze) * np.sin(ze) * np.radians(15) * np.radians(30) * 2)
    b = np.radians(12)
    return np.array(d + [[0, 1, 0], [np.cos(b), np.sin(b), 0], [-np.cos(b), np.sin(b), 0]]), np.array(w + [0, 0, 0])


DIR, PESO_DIR = direcoes()


def fase_mie(c, g):
    return 3 / (8 * np.pi) * (1 - g * g) * (1 + c * c) / ((2 + g * g) * (1 + g * g - 2 * g * c) ** 1.5)


def ceu(el, ray, ozo, psi, passos=30):
    s, o = np.array([np.cos(np.radians(el)), np.sin(np.radians(el)), 0]), np.array([0, R0 + 0.01, 0])
    c, longe = DIR @ s, saida(R0 + 0.01, DIR[:, 1], R1)
    fr, fm = 3 / (16 * np.pi) * (1 + c * c)[:, None], (0.72 * fase_mie(c, MIE_G) + 0.28 * fase_mie(c, 0.25))[:, None]
    passa, luz, t, n = np.ones((len(DIR), len(ray))), np.zeros((len(DIR), len(ray))), 0 * longe, psi.shape[0]
    tab = np.moveaxis(psi, -1, 0)
    for i in range(passos):
        t1 = longe * ((i + 1) / passos) ** 2
        p, dt = o + DIR * ((t + t1) / 2)[:, None], (t1 - t)[:, None]
        rp = np.linalg.norm(p, axis=1)
        ms = p @ s / rp
        dr, dm, ext = meio(rp, ray, ozo)
        tp = np.exp(-ext * dt)
        volta = bilinear(tab, (ms * 0.5 + 0.5) * (n - 1), np.clip((rp - R0) / 100, 0, 1) * (n - 1)).T
        luz += passa * (transmissao(rp, ms, ray, ozo) * (dr * fr + dm * fm) + volta * (dr + dm)) * (1 - tp) / np.maximum(ext, 1e-9)
        passa, t = passa * tp, t1
    return luz


def cores(ray, ozo, pinta):
    """[elevação][luz no chão, zênite, frente, costas, sol direto][rgb]"""
    psi, tudo = multiplo(ray, ozo), []
    for el in ELEVACOES:
        s = ceu(el, ray, ozo, psi)
        reto = transmissao(np.array([R0 + 0.01]), np.array([np.sin(np.radians(el))]), ray, ozo)[0]
        tudo.append([pinta(v) for v in ((s * PESO_DIR[:, None]).sum(0), s[-3], s[-2], s[-1], reto)])
    return np.array(tudo)


def ajustar(chute):
    m = para_srgb()
    alvo = cores(RAYLEIGH, OZONIO, lambda s: m @ s)

    def erro(x):
        q, e = np.exp(x), []
        tem = cores(q[:3], q[3:6], lambda s: s * [q[6], 1, q[7]])
        for i, el in enumerate(ELEVACOES):
            for k in range(5 if el >= 2 else 4):
                a, b = tem[i][k], alvo[i][k]
                e += [PESOS[k] * np.log(a[c] / a[1] * b[1] / b[c]) for c in (0, 2) if b[c] > 0.05 * b[1]]
                e.append(0.5 * PESOS[k] * np.log(a[1] / b[1]))
        return np.array(e)

    r = least_squares(erro, np.log(chute), diff_step=0.02, max_nfev=18)
    return np.exp(r.x), np.sqrt((erro(np.log(chute)) ** 2).mean()), np.sqrt((r.fun ** 2).mean())


if __name__ == "__main__":
    tabela_de_sempre = [5.802e-3, 13.558e-3, 33.1e-3, 0.65e-3, 1.881e-3, 0.085e-3, 1.031, 0.953]
    x, antes, depois = ajustar(tabela_de_sempre)
    print("RAY", x[:3].round(6), "OZO", x[3:6].round(6), "sol r e b sobre g", x[6:].round(3), f"erro {antes:.3f} -> {depois:.3f}")
# RNCWEB
