"""O povo de carne e osso. A base é a do MakeHuman (CC0): aqui cada um ganha corpo, veste a roupa, relaxa o braço e vira malha com atlas.
uso: python povo.py pecas/ cru/ [nomes]     python povo.py pecas/ cru/ pacote ../../publico/tex/gente.bin     node povo.mjs cru/ ../../publico/modelos/gente.bin
pecas/ = pacotes oficiais abertos (system_assets, shirts01, pants01, dress01, shoes01) mais 3dobjs, rigs e targets do MPFB2
"""
import gzip, io, json, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree
import trimesh
from trimesh.ray.ray_pyembree import RayMeshIntersector

PECAS, SAIDA = Path(sys.argv[1]), Path(sys.argv[2])
SO = sys.argv[3].split(",") if len(sys.argv) > 3 else None
MP = PECAS / "anny/data/mpfb2"
PELE, CIMA, BAIXO, CABELO, PE, OLHO = range(6)
LADO = 512
rnd = np.random.default_rng(28)


# ---------- leitura ----------
def ler_obj(p, grupo=None):
    v, vt, f, ft, dentro = [], [], [], [], grupo is None
    for l in open(p, encoding="utf-8", errors="replace"):
        if l.startswith("v "): v.append([float(x) for x in l.split()[1:4]])
        elif l.startswith("vt "): vt.append([float(x) for x in l.split()[1:3]])
        elif l.startswith(("g ", "o ")) and grupo: dentro = l.split()[1] == grupo
        elif l.startswith("f ") and dentro:
            c = [(q.split("/") + ["", ""])[:2] for q in l.split()[1:]]
            a, b = [int(q[0]) - 1 for q in c], [int(q[1]) - 1 if q[1] else 0 for q in c]
            for k in range(1, len(a) - 1): f.append([a[0], a[k], a[k + 1]]); ft.append([b[0], b[k], b[k + 1]])
    return np.array(v), np.array(vt or [[0, 0]]), np.array(f), np.array(ft)


BASE, BUV, BF, BFT = ler_obj(MP / "3dobjs/base.obj", "body")
GEMEO = cKDTree(BASE[:13380]).query(BASE[:13380] * [-1, 1, 1])[1]
_quad = {frozenset(q): k for k, q in enumerate(np.concatenate([BF[::2], BF[1::2, 2:]], 1).tolist())}
PAR = np.array([_quad.get(frozenset(GEMEO[np.array(q)].tolist()), -1) for q in np.concatenate([BF[::2], BF[1::2, 2:]], 1).tolist()])
GRUPOS = json.load(open(MP / "mesh_metadata/basemesh_vertex_groups.json"))
_pesos = json.load(open(MP / "rigs/standard/weights.default.json"))["weights"]
OSSOS = list(_pesos)
W = np.zeros((len(BASE), len(OSSOS)), np.float32)
for j, n in enumerate(OSSOS):
    for i, w in _pesos[n]: W[int(i), j] = w
W /= np.maximum(W.sum(1, keepdims=True), 1e-6)
junta = lambda V, n: np.concatenate([V[a:b + 1] for a, b in GRUPOS[n]]).mean(0)
_alvos = {}


def alvo(nome):
    if nome not in _alvos:
        d = np.zeros_like(BASE)
        for l in gzip.open(MP / f"targets/{nome}.target.gz", "rt"):
            q = l.split()
            if q and not q[0].startswith("#"): d[int(q[0])] = [float(x) for x in q[1:4]]
        _alvos[nome] = d
    return _alvos[nome]


def faixa(x): return [(n, w) for n, w in (("min", max(0, 1 - 2 * x)), ("average", 1 - abs(2 * x - 1)), ("max", max(0, 2 * x - 1))) if w > 0]


def esculpir(q):
    V, g = BASE.copy(), q["gen"]
    for idade, wi in (("young", 1 - q.get("velho", 0)), ("old", q.get("velho", 0))):
        if wi <= 0: continue
        for r, wr in q["raca"].items(): V += alvo(f"macrodetails/{r}-{g}-{idade}") * wr * wi
        for m, wm in faixa(q.get("musculo", 0.5)):
            for p, wp in faixa(q.get("peso", 0.5)):
                V += alvo(f"macrodetails/universal-{g}-{idade}-{m}muscle-{p}weight") * wi * wm * wp
                V += alvo(f"macrodetails/proportions/{g}-{idade}-{m}muscle-{p}weight-idealproportions") * wi * wm * wp * q.get("ideal", 0.55)
    for n, w in q.get("rosto", {}).items():
        for nome in ([n.replace("lr-", "l-"), n.replace("lr-", "r-")] if "lr-" in n else [n]): V += alvo(nome) * w
    return V


# ---------- roupa ----------
def vestir(pasta, V, obj=None):
    pasta = PECAS / pasta
    m = next(pasta.glob("*.mhclo"))
    esc, l3, lendo = {}, [], False
    for l in open(m, encoding="utf-8", errors="replace"):
        q = l.split()
        if not q or q[0].startswith("#"): continue
        if q[0] == "obj_file": obj = obj or q[1]
        elif q[0] in ("x_scale", "y_scale", "z_scale"): e = "xyz".index(q[0][0]); esc[e] = abs(V[int(q[1]), e] - V[int(q[2]), e]) / float(q[3])
        elif q[0] == "verts": lendo = True
        elif q[0] == "delete_verts": lendo = False
        elif lendo and q[0].lstrip("-").isdigit(): l3.append([float(x) for x in q[:9]] if len(q) >= 9 else [int(q[0])] * 3 + [1, 0, 0, 0, 0, 0])
    l3, s = np.array(l3, float)[:, :9], np.array([esc.get(e, 1) for e in range(3)])
    ids, b, d = l3[:, :3].astype(int), l3[:, 3:6], l3[:, 6:9]
    p = (V[ids] * b[..., None]).sum(1) + d * s
    b = np.clip(b, 0, None); b /= np.maximum(b.sum(1, keepdims=True), 1e-6)
    w = (W[ids] * b[..., None]).sum(1)
    _, vt, f, ft = ler_obj(pasta / obj)
    return {"v": p, "w": w / np.maximum(w.sum(1, keepdims=True), 1e-6), "vt": vt, "f": f, "ft": ft}


def pedacos(f, n):
    """componentes ligados: camiseta e calça vêm costuradas no mesmo arquivo"""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    a = np.concatenate([f[:, :2], f[:, 1:]])
    return connected_components(coo_matrix((np.ones(len(a)), a.T), (n, n)), directed=False)[1]


def fica(p, quais): return {**p, "f": p["f"][quais], "ft": p["ft"][quais]}


def cortar(p, y, acima=True):
    """faz bermuda de calça: corta reto e fecha a barra na altura pedida"""
    s = 1 if acima else -1
    v, w, vt, nv, nf, nft = list(p["v"]), list(p["w"]), list(p["vt"]), {}, [], []
    d = (p["v"][:, 1] - y) * s
    def novo(a, b, ta, tb):
        k = (a, b, ta, tb) if a < b else (b, a, tb, ta)
        if k not in nv:
            i, j, ti, tj = k; t = d[i] / (d[i] - d[j])
            v.append(p["v"][i] * (1 - t) + p["v"][j] * t); w.append(p["w"][i] * (1 - t) + p["w"][j] * t); vt.append(p["vt"][ti] * (1 - t) + p["vt"][tj] * t)
            nv[k] = (len(v) - 1, len(vt) - 1)
        return nv[k]
    for t, u in zip(p["f"], p["ft"]):
        pol = []
        for k in range(3):
            a, b, ta, tb = t[k], t[(k + 1) % 3], u[k], u[(k + 1) % 3]
            if d[a] >= 0: pol.append((a, ta))
            if (d[a] >= 0) != (d[b] >= 0): pol.append(novo(a, b, ta, tb))
        for k in range(1, len(pol) - 1): nf.append([pol[0][0], pol[k][0], pol[k + 1][0]]); nft.append([pol[0][1], pol[k][1], pol[k + 1][1]])
    return {**p, "v": np.array(v), "w": np.array(w), "vt": np.array(vt), "f": np.array(nf), "ft": np.array(nft)}


# ---------- pose ----------
soma = lambda w, *q: w[:, [i for i, n in enumerate(OSSOS) if any(n.startswith(x) for x in q)]].sum(1)
lado = lambda w, s, *q: w[:, [i for i, n in enumerate(OSSOS) if n.endswith(s) and any(n.startswith(x) for x in q)]].sum(1)
BRACO, ANTE, MAO = ("upperarm", "lowerarm", "wrist", "finger", "metacarpal"), ("lowerarm", "wrist", "finger", "metacarpal"), ("wrist", "finger", "metacarpal")


def girar(v, centro, eixo, ang):
    """gira cada vértice o seu tanto: dobra sem murchar a junta"""
    p, k = v - centro, eixo / np.linalg.norm(eixo)
    c, s = np.cos(ang)[:, None], np.sin(ang)[:, None]
    return centro + p * c + np.cross(k, p) * s + k * (p @ k)[:, None] * (1 - c)


def esqueleto(V):
    J = {f"{n}{s}": junta(V, f"joint-{l}-{m}") for s, l in ((".L", "l"), (".R", "r")) for n, m in (("clavicula", "clavicle"), ("ombro", "shoulder"), ("cotovelo", "elbow"), ("pulso", "hand"), ("quadril", "upper-leg"), ("joelho", "knee"), ("tornozelo", "ankle"), ("dedao", "toe-1-1"), ("meio", "toe-3-1"))}
    for s, l in ((".L", "l"), (".R", "r")):
        for d in range(1, 6):
            for f in range(1, 5): J[f"dedo{d}{f}{s}"] = junta(V, f"joint-{l}-finger-{d}-{f}")
    J["nuca"] = junta(V, "joint-neck")
    return J


class Pose:
    """lista de giros gravada uma vez no esqueleto e repetida em cada peça de roupa"""
    def __init__(self, J): self.J, self.giros = dict(J), []
    def gira(self, s, puxa, centro, eixo, ang, leva):
        """puxa = [(peso, ossos...)]; leva = juntas que vão junto"""
        if abs(ang) < 1e-5 or np.linalg.norm(eixo) < 1e-9: return
        c, e = self.J[centro].copy(), np.asarray(eixo, float); self.giros.append((s, puxa, c, e, ang))
        for k in leva: self.J[k + s] = girar(self.J[k + s][None], c, e, np.array([ang]))[0]
    def veste(self, v, w):
        for s, puxa, c, e, ang in self.giros:
            p = np.clip(sum(k * lado(w, s, *q) for k, *q in puxa), 0, 1); m = p > 1e-4
            if m.any(): v = v.copy(); v[m] = girar(v[m], c, e, ang * p[m])
        return v


def relaxar(J, sobra=0.0, queda=8.0, passo=0.105):
    """pose em A do estúdio vira gente parada na calçada: ombro cai, braço solta, mão relaxa, perna fecha. sobra = graus de braço aberto"""
    P = Pose(J); mao = [f"dedo{d}{f}" for d in range(1, 6) for f in range(1, 5)]
    entre = lambda a, b: np.arccos(np.clip(np.dot(a, b) / np.linalg.norm(a) / np.linalg.norm(b), -1, 1))
    for s, sg in ((".L", 1), (".R", -1)):
        P.gira(s, [(1, "clavicle", "shoulder01", *BRACO)], "clavicula" + s, [0, 0, 1], np.radians(-queda * sg), ["ombro", "cotovelo", "pulso", *mao])
        de, baixo = P.J["cotovelo" + s] - P.J["ombro" + s], np.array([np.sin(np.radians(sobra)) * sg, -np.cos(np.radians(sobra)), 0.0])
        P.gira(s, [(1, *BRACO), (0.42, "shoulder01")], "ombro" + s, np.cross(de, baixo), entre(de, baixo), ["cotovelo", "pulso", *mao])
        de, pra = P.J["pulso" + s] - P.J["cotovelo" + s], np.array([np.sin(np.radians(sobra)) * sg, -np.cos(np.radians(sobra)), 0.1])
        P.gira(s, [(1, *ANTE)], "cotovelo" + s, np.cross(de, pra), entre(de, pra), ["pulso", *mao])
        # mão de manequim, com os cinco dedos arregalados, vira mão de quem tá à toa
        no = lambda d, f: P.J[f"dedo{d}{f}{s}"]
        reto = no(3, 4) - no(3, 1); reto /= np.linalg.norm(reto); a = no(5, 1) - no(2, 1); a -= reto * (a @ reto); a /= np.linalg.norm(a); palma = np.cross(a, reto); palma *= np.sign(palma @ (no(1, 4) - no(3, 1)))
        fecha = np.cross(reto, palma)
        for d, k in ((2, 0.75), (3, 0.95), (4, 1.1), (5, 1.25)):
            dd = no(d, 4) - no(d, 1); dd -= palma * (dd @ palma); torto = np.arctan2(np.cross(dd, reto) @ palma, dd @ reto)
            P.gira(s, [(1, f"finger{d}-")], f"dedo{d}1{s}", palma, torto * 0.7, [f"dedo{d}{f}" for f in (2, 3, 4)])
            for f, g in ((1, 20), (2, 27), (3, 17)): P.gira(s, [(1, *[f"finger{d}-{q}" for q in range(f, 4)])], f"dedo{d}{f}{s}", fecha, np.radians(g * k), [f"dedo{d}{q}" for q in range(f + 1, 5)])
        dd = no(1, 4) - no(1, 1); alvo_ = reto * 0.86 + palma * 0.42 + a * 0.12
        P.gira(s, [(1, "finger1-", "metacarpal1")], f"dedo11{s}", np.cross(dd, alvo_), entre(dd, alvo_) * 0.5, ["dedo12", "dedo13", "dedo14"])
        # perna: pé embaixo do quadril e sola chata no chão
        q, t = P.J["quadril" + s], P.J["tornozelo" + s]
        ang = -sg * (np.arctan2(abs(t[0]) - abs(q[0]), q[1] - t[1]) - np.arctan2(passo - abs(q[0]), q[1] - t[1]))
        P.gira(s, [(1, "upperleg", "lowerleg", "foot", "toe")], "quadril" + s, [0, 0, 1], ang, ["joelho", "tornozelo", "dedao", "meio"])
        P.gira(s, [(1, "foot", "toe")], "tornozelo" + s, [0, 0, 1], -ang, ["dedao", "meio"])
        fr = P.J["meio" + s] - P.J["tornozelo" + s]; P.gira(s, [(1, "foot", "toe")], "tornozelo" + s, [0, 1, 0], np.radians(7) * sg - np.arctan2(fr[0], fr[2]), ["dedao", "meio"])
    return P


def normais(v, f):
    n = np.zeros_like(v); c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for k in range(3): np.add.at(n, f[:, k], c)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def esfera(n):
    i = np.arange(n) + 0.5; ph, th = np.arccos(1 - 2 * i / n), np.pi * (1 + 5 ** 0.5) * i
    return np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], 1)


def tampa(raio, p, n, alcance, qtd=72):
    """fração do céu que cada ponto perde pros vizinhos"""
    d, fora = esfera(qtd), np.zeros(len(p)); peso = np.zeros(len(p))
    for u in d:
        c = n @ u; m = c > 0.05
        if not m.any(): continue
        o = p[m] + n[m] * 0.0015
        _, ri, loc = (lambda r: (r[0], r[1], r[2]))(raio.intersects_id(o, np.tile(u, (m.sum(), 1)), return_locations=True, multiple_hits=False))
        dist = np.full(m.sum(), 9.0); dist[ri] = np.linalg.norm(loc - o[ri], axis=1)
        fora[m] += c[m] * np.clip(1 - dist / alcance, 0, 1) ** 0.6; peso[m] += c[m]
    return fora / np.maximum(peso, 1e-6)


# ---------- atlas ----------
def amostra(p, qtd=70000):
    t = p["v"][p["f"]]; c = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); ar = np.linalg.norm(c, axis=1); i = rnd.choice(len(t), qtd, p=ar / ar.sum()); r = rnd.random((qtd, 2)); r = np.where(r.sum(1, keepdims=True) > 1, 1 - r, r)
    return (t[i] * np.concatenate([1 - r.sum(1, keepdims=True), r], 1)[..., None]).sum(1), c[i] / np.maximum(ar[i], 1e-12)[:, None]


def vizinhos(p):
    from scipy.sparse import coo_matrix, diags
    f = p["f"]; i = np.concatenate([f[:, k] for k in (0, 1, 2, 1, 2, 0)]); j = np.concatenate([f[:, k] for k in (1, 2, 0, 0, 1, 2)]); m = coo_matrix((np.ones(len(i)), (i, j)), (len(p["v"]),) * 2).tocsr(); m.data[:] = 1
    return diags(1 / np.maximum(np.asarray(m.sum(1)).ravel(), 1)) @ m


def por_baixo(dentro, fora, folga):
    """empurra pra dentro o que ia furar a peça de cima. o empurrão é alisado, senão vira vinco"""
    x, m = amostra(fora); arv, viz = cKDTree(x), vizinhos(dentro)
    for _ in range(3):
        n = normais(dentro["v"], dentro["f"]); d, i = arv.query(dentro["v"], distance_upper_bound=0.05); ok = np.isfinite(d); i = np.where(ok, i, 0); r = dentro["v"] - x[i]; h = (r * m[i]).sum(1); de_lado = np.linalg.norm(r - h[:, None] * m[i], axis=1)
        k = ok & (h > -folga) & ((n * m[i]).sum(1) > 0.35); anda = -np.where(k, np.clip(h + folga, 0, 0.02) * np.clip(1.5 - de_lado / 0.008, 0, 1), 0)[:, None] * m[i]; liso = anda
        for _ in range(5): liso = viz @ liso
        dentro["v"] = dentro["v"] + np.where(np.linalg.norm(anda, axis=1, keepdims=True) > np.linalg.norm(liso, axis=1, keepdims=True), anda * 0.6 + liso * 0.4, liso)


def encostar(p, corpo, chave, limite, y0):
    """gola e alça em pé depois que o ombro desceu: deita de volta no corpo"""
    x, m = amostra({"v": corpo[chave], "f": corpo["f"]}); arv, viz = cKDTree(x), vizinhos(p)
    for _ in range(3):
        d, i = arv.query(p[chave], distance_upper_bound=0.09); ok = np.isfinite(d); i = np.where(ok, i, 0); h = ((p[chave] - x[i]) * m[i]).sum(1); w = np.clip((p[chave][:, 1] - y0) / 0.05, 0, 1); anda = -np.where(ok & (h > limite), h - limite, 0)[:, None] * m[i] * w[:, None] * 0.8
        for _ in range(2): anda = viz @ anda
        p[chave] = p[chave] + anda


def chinelo(pele, J, altura=0.017):
    """havaiana: sola que acompanha o pé e tira em V passando do lado do dedão"""
    v, w, f, uv0 = [], [], [], []; raio = RayMeshIntersector(trimesh.Trimesh(pele["v"], pele["f"], process=False))
    for s, sg in ((".L", 1), (".R", -1)):
        pe = pele["v"][(lado(pele["w"], s, "foot", "toe") > 0.5) & (pele["v"][:, 1] < altura + 0.03)][:, [0, 2]]; c = pe.mean(0); ang = np.linspace(0, 2 * np.pi, 26, endpoint=False); rum = np.stack([np.cos(ang), np.sin(ang)], 1)
        # contorno por raio, alisado, com meio centímetro de aba
        r = np.array([(pe @ u - c @ u).max() for u in rum]); bor = np.zeros((26, 2))
        for k in range(26):
            a, b, ra, rb = rum[k], rum[(k + 1) % 26], r[k], r[(k + 1) % 26]; det = a[0] * b[1] - a[1] * b[0]; bor[k] = [(ra * b[1] - rb * a[1]) / det, (a[0] * rb - b[0] * ra) / det]
        bor = c + bor * (1 + 0.005 / np.linalg.norm(bor, axis=1, keepdims=True)); o = len(v); osso = np.zeros(len(OSSOS), np.float32); osso[OSSOS.index("foot" + s)] = 1
        for y, k in ((0.0, 0.985), (altura, 1.0)):
            for q in bor: v.append([c[0] + (q[0] - c[0]) * k, y, c[1] + (q[1] - c[1]) * k])
        for y in (0.0, altura): v.append([c[0], y, c[1]])
        for k in range(26): a, b = o + k, o + (k + 1) % 26; f += [[a, a + 26, b], [b, a + 26, b + 26], [o + 52, a, b], [o + 53, b + 26, a + 26]]
        # tira: nasce entre o dedão e o segundo dedo e desce dos dois lados do peito do pé
        no, tz = (J["dedao" + s] * 0.6 + J["meio" + s] * 0.4)[[0, 2]], J["tornozelo" + s][[0, 2]]; frente = J["meio" + s][[0, 2]] - tz; frente /= np.linalg.norm(frente); fora = np.array([frente[1], -frente[0]]) * sg; no = no + frente * 0.012
        for q in (1, -1):
            fim = tz + frente * 0.052 + fora * q * 0.052; meio = (no + fim) / 2 + frente * 0.012 + fora * q * 0.012; o = len(v)
            for k in range(8):
                t = k / 7; x = no * (1 - t) ** 2 + 2 * meio * t * (1 - t) + fim * t * t; d = 2 * (meio - no) * (1 - t) + 2 * (fim - meio) * t; d /= np.linalg.norm(d); l = np.array([d[1], -d[0]]) * (0.004 + 0.0035 * t)
                for e in (-1, 1):
                    z = x + l * e; loc, _, _ = raio.intersects_location(np.array([[z[0], 0.12, z[1]]]), np.array([[0, -1.0, 0]]), multiple_hits=False); y = loc[0][1] if len(loc) else altura; v.append([z[0], max(y, altura) + 0.0035 if t < 0.98 else altura, z[1]])
                if k: a = o + k * 2; f += [[a - 2, a, a - 1], [a - 1, a, a + 1]] if q * sg > 0 else [[a - 2, a - 1, a], [a - 1, a + 1, a]]
        w += [osso] * (len(v) - len(w))
    f = np.array(f); return {"v": np.array(v, float), "w": np.array(w), "vt": np.zeros((1, 2)), "f": f, "ft": np.zeros_like(f)}


def imagem(p, modo="RGB"): return np.asarray(Image.open(p).convert(modo), np.float32) / 255
lin = lambda a: np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def amostrar(im, u0, v0, u1, v1, w, h):
    """recorta a janela uv (que pode dar a volta) e reduz pela média"""
    A, L = im.shape[:2]; k = max(1, int(np.ceil(max((u1 - u0) * L / w, (v1 - v0) * A / h))))
    x = (u0 + (np.arange(w * k) + 0.5) / (w * k) * (u1 - u0)) * L - 0.5; y = (1 - v1 + (np.arange(h * k) + 0.5) / (h * k) * (v1 - v0)) * A - 0.5
    xi, yi = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = (x - xi)[None, :, None], (y - yi)[:, None, None]
    g = lambda a, b: im[np.ix_(a % A, b % L)]
    r = (g(yi, xi) * (1 - fx) + g(yi, xi + 1) * fx) * (1 - fy) + (g(yi + 1, xi) * (1 - fx) + g(yi + 1, xi + 1) * fx) * fy
    return r.reshape(h, k, w, k, -1).mean((1, 3))


def ilhas(p, dens):
    """cada ilha de uv com o tamanho que merece em pixel. ilha repetida (pé esquerdo = pé direito) divide o lugar"""
    comp = pedacos(p["ft"], len(p["vt"])); r = {}
    for c in np.unique(comp[p["ft"][:, 0]]):
        q = comp[p["ft"][:, 0]] == c; t, u = p["v"][p["f"][q]], p["vt"][p["ft"][q]]
        a3 = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1).sum() / 2; e1, e2 = u[:, 1] - u[:, 0], u[:, 2] - u[:, 0]
        a2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum() / 2
        if a2 < 1e-9 or a3 < 1e-7: continue
        lo, hi = u.reshape(-1, 2).min(0), u.reshape(-1, 2).max(0); cy = t[:, :, 1].mean()
        d = dens(cy, a3) * np.sqrt(a3 / a2)
        for k, o in r.items():
            if np.abs(o["lo"] - lo).max() < 0.012 and np.abs(o["hi"] - hi).max() < 0.012: o["f"] |= q; o["lo"] = np.minimum(o["lo"], lo); o["hi"] = np.maximum(o["hi"], hi); break
        else: r[c] = {"f": q, "lo": lo, "hi": hi, "d": d}
    return list(r.values())


def encaixar(caixas, L):
    """prateleira com linha do horizonte: acha o canto mais baixo onde cabe"""
    ceu, lugar = np.zeros(L, int), {}
    for i in sorted(range(len(caixas)), key=lambda i: (-caixas[i][1], -caixas[i][0])):
        w, h = caixas[i]
        if w > L: return None
        tetos = np.lib.stride_tricks.sliding_window_view(ceu, w).max(1); x = int(np.argmin(tetos)); y = int(tetos[x])
        if y + h > L: return None
        ceu[x:x + w] = y + h; lugar[i] = (x, y)
    return lugar


def raster(uv, val, L):
    """posição 3d de cada pixel do atlas"""
    m = np.full((L, L, val.shape[2]), np.nan, np.float32)
    for t, q in zip(uv * L, val):
        lo, hi = np.floor(t.min(0) - 1).astype(int), np.ceil(t.max(0) + 1).astype(int); lo = np.maximum(lo, 0); hi = np.minimum(hi, L)
        if (hi <= lo).any(): continue
        X, Y = np.meshgrid(np.arange(lo[0], hi[0]) + 0.5, np.arange(lo[1], hi[1]) + 0.5); a, b, c = t
        D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(D) < 1e-9: continue
        l0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / D; l1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / D; l2 = 1 - l0 - l1
        k = (l0 > -0.35) & (l1 > -0.35) & (l2 > -0.35); r = m[lo[1]:hi[1], lo[0]:hi[0]]; livre = k & ((l0 >= 0) & (l1 >= 0) & (l2 >= 0) | np.isnan(r[..., 0]))
        r[livre] = (l0[..., None] * q[0] + l1[..., None] * q[1] + l2[..., None] * q[2])[livre]
    return m


def pontos(p, im, qtd=60000):
    """chuva de pontos em cima da peça, com a opacidade da textura: sobrancelha e couro cabeludo saem daqui"""
    t, u = p["v"][p["f"]], p["vt"][p["ft"]]; a = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1); i = rnd.choice(len(t), qtd, p=a / a.sum()); r = rnd.random((qtd, 2)); r = np.where(r.sum(1, keepdims=True) > 1, 1 - r, r)
    b = np.concatenate([1 - r.sum(1, keepdims=True), r], 1)[..., None]; x, c = (t[i] * b).sum(1), (u[i] * b).sum(1); A, L = im.shape[:2]
    return x, im[((1 - c[:, 1]) * A).astype(int) % A, (c[:, 0] * L).astype(int) % L]


def remendar(im, de, pra, borda=24):
    """logo de camiseta dos outros não entra na orla: cobre com o pano do lado"""
    (x0, y0), (x1, y1, w, h) = de, pra; m = np.minimum.reduce([np.clip(np.minimum(np.arange(w), np.arange(w)[::-1]) / borda, 0, 1)[None].repeat(h, 0), np.clip(np.minimum(np.arange(h), np.arange(h)[::-1]) / borda, 0, 1)[:, None].repeat(w, 1)])[..., None]
    im = im.copy(); im[y1:y1 + h, x1:x1 + w] = im[y1:y1 + h, x1:x1 + w] * (1 - m) + im[y0:y0 + h, x0:x0 + w] * m; return im


def tons(c):
    L = np.maximum(c @ [0.3, 0.6, 0.1], 1e-3); return np.stack([np.clip(L / 2.2, 0, 1) ** (1 / 2.2), np.clip(c[..., 0] / L / 2, 0, 1), np.clip(c[..., 2] / L / 2, 0, 1)], -1)


def borrar(a, r):
    from scipy.ndimage import uniform_filter
    return uniform_filter(a, size=(r, r) + (1,) * (a.ndim - 2), mode="nearest")


def pessoa(nome, q):
    V, sola = esculpir(q), 0.017 if q.get("chinelo") else 0.0; J = esqueleto(V)
    partes = [{"n": "pele", "t": PELE, "v": V[:13380], "w": W[:13380], "vt": BUV, "f": BF, "ft": BFT, "cor": q["pele"]}, {"n": "olho", "t": OLHO, **vestir("sis/eyes/low-poly", V), "cor": "sis/eyes/materials/brown_eye.png"}]
    for r in q["roupa"]:
        p = vestir(r["de"], V)
        if "so" in r:
            c = pedacos(p["f"], len(p["v"])); meio = {k: p["v"][c == k][:, 1].mean() for k in np.unique(c)}; corte = np.mean([J["quadril.L"][1], J["ombro.L"][1]]) - 0.6
            p = fica(p, np.array([(meio[k] > corte) == (r["so"] == "cima") for k in c[p["f"][:, 0]]]))
        partes.append({"n": r["n"], "t": r["t"], **p, **{k: r[k] for k in ("cor", "rel", "ao", "barra", "folga", "remendo", "forca") if k in r}})
    sb = vestir(q["sobrancelha"], V)
    # estúdio trabalha em decímetro e com o quadril onde calhou. aqui é metro e quadril no zero
    chao = min(p["v"][:, 1].min() for p in partes); e = 1.74 / (V[:13380, 1].max() - chao); Hz = J["quadril.L"][2]
    arruma = lambda v: np.stack([v[:, 0] * e, (v[:, 1] - chao) * e, (v[:, 2] - Hz) * e], 1)
    for p in (*partes, sb): p["v"] = arruma(p["v"])
    J = {k: arruma(v[None])[0] for k, v in J.items()}
    for p in partes:
        if p.get("folga"): p["v"] = p["v"] + normais(p["v"], p["f"]) * p["folga"]
    fila = lambda t: next((p for p in partes if p["t"] == t), None); pele, cima, baixo, pes = partes[0], fila(CIMA), fila(BAIXO), fila(PE)
    if baixo and cima: por_baixo(baixo, cima, 0.007)
    if pes and baixo: por_baixo(pes, baixo, 0.006)
    for p in (pes, baixo, cima):
        if p: por_baixo(pele, p, 0.006)
    # pose de medir sombra (braço meio aberto) e pose de guardar (braço solto)
    ombro = 11.5 if q["gen"] == "male" else 8.0; P, Pa = relaxar(J, 0, ombro), relaxar(J, 24.0, ombro); sb["v"] = P.veste(sb["v"], sb["w"])
    for p in partes: p["a"], p["v"] = Pa.veste(p["v"], p["w"]), P.veste(p["v"], p["w"])
    ys = [min(p["v"][:, 1].min() for p in partes), *(P.J[f"{k}.L"][1] for k in ("tornozelo", "joelho", "quadril")), pele["v"][:, 1].max()]; zs = [P.J[f"{k}.L"][2] for k in ("tornozelo", "joelho", "quadril")]
    fy = PchipInterpolator([ys[0] - 0.5, *ys, ys[-1] + 0.5], [sola - 0.5, sola, 0.085, 0.505, 0.925, 1.74, 2.24]); fz = PchipInterpolator([-0.5, ys[0], *ys[1:4], 2.4], [0, -0.028 - zs[0], -0.028 - zs[0], 0.006 - zs[1], -zs[2], -zs[2]])
    dobra = lambda v: np.stack([v[:, 0], fy(v[:, 1]), v[:, 2] + fz(v[:, 1])], 1); sb["v"] = dobra(sb["v"])
    for p in partes: p["v"], p["a"] = dobra(p["v"]), dobra(p["a"])
    Jf = {k: dobra(v[None])[0] for k, v in P.J.items()}
    if cima and "encosta" in q:
        for k in ("v", "a"): encostar(cima, pele, k, *q["encosta"])
    for p in partes:
        if p.get("barra"): u = cortar({**p, "w": np.concatenate([p["w"], p["a"]], 1)}, p["barra"]); u["a"] = u["w"][:, -3:]; u["w"] = u["w"][:, :-3]; p.update(u)
    if sola: c = chinelo(pele, Jf); partes.append({"n": "chinelo", "t": PE, **c, "a": c["v"], "cor": None})
    # o que tá debaixo do pano não gasta triângulo nem tem como furar ele de longe
    for t, por_cima, corte in ((PELE, (PE, BAIXO, CIMA), 0.1), (PE, (BAIXO,), 0.12), (BAIXO, (CIMA,), 0.16)):
        fora = [p for p in partes if p["t"] in por_cima and p["n"] != "chinelo"]
        for p in [p for p in partes if p["t"] == t and p["n"] != "chinelo"]:
            if not fora: continue
            r = RayMeshIntersector(trimesh.util.concatenate([trimesh.Trimesh(o["a"], o["f"], process=False) for o in fora])); n = normais(p["a"], p["f"]); escapa, peso = np.zeros(len(n)), np.zeros(len(n))
            for u in esfera(60):
                c = n @ u; m = c > 0.12
                if m.any(): escapa[m] += c[m] * ~r.intersects_any(p["a"][m] - n[m] * 0.004, np.tile(u, (m.sum(), 1))); peso[m] += c[m]
            p.update(fica(p, (escapa > corte * peso)[p["f"]].any(1)))
    olho = partes[1]; olho.update(fica(olho, normais(olho["v"], olho["f"])[olho["f"]][:, :, 2].mean(1) > 0.25))
    cab = [p for p in partes if p["t"] == CABELO]; todos = RayMeshIntersector(trimesh.util.concatenate([trimesh.Trimesh(p["a"], p["f"], process=False) for p in partes]))
    for p in partes: p["oc"] = 1 - tampa(todos, p["a"], normais(p["a"], p["f"]), 0.32) * (0.55 if p["t"] == CABELO else 0.92); p["nor"] = normais(p["v"], p["f"])
    # forro de barra e avesso de gola: ninguém vê, mas o redutor gastava metade da camisa neles
    for p in partes:
        if p["t"] in (CIMA, BAIXO, PE): p.update(fica(p, p["oc"][p["f"]].max(1) >= 0.17))
    # céu da boca, dente e forro do olho não aparecem na rua. o cocuruto fica: é ele que tapa o vão entre as mechas
    alto_olho, c = olho["v"][olho["f"]][..., 1].mean(), pele["v"][pele["f"]].mean(1); aberto = (pele["oc"][pele["f"]].max(1) >= 0.16) | (c[:, 1] > alto_olho + 0.035) | ((c[:, 1] > 1.47) & (c[:, 2] < -0.005))
    origem = {tuple(t): k for k, t in enumerate(BF.tolist())}; vale = np.zeros(len(PAR), bool); vale[[origem[tuple(t)] // 2 for t in pele["f"][aberto].tolist()]] = True; vale |= vale[PAR]; todas = np.flatnonzero(np.repeat(vale, 2)); pele.update({"f": BF[todas], "ft": BFT[todas]})
    for k in ("v", "a", "nor"): pele[k] = (pele[k] + pele[k][GEMEO] * [-1, 1, 1]) / 2
    pele["nor"] /= np.maximum(np.linalg.norm(pele["nor"], axis=1, keepdims=True), 1e-9); pele["oc"] = (pele["oc"] + pele["oc"][GEMEO]) / 2

    for p in cab:
        a = imagem(PECAS / p["cor"], "RGBA")[..., 3]; A, L = a.shape; b = rnd.dirichlet((1, 1, 1), 24); u = p["vt"][p["ft"]]; c = np.einsum("kj,tjd->tkd", b, u); cheio = a[((1 - c[..., 1]) * A).astype(int) % A, (c[..., 0] * L).astype(int) % L].mean(1); p.update(fica(p, cheio > 0.1))

    # ---- atlas ----
    dens = {PELE: lambda y, a: (760.0 if y > 1.5 and a > 0.03 else 420.0) if y > 1.47 else 200.0, OLHO: lambda y, a: 900.0, CIMA: lambda y, a: 290.0, BAIXO: lambda y, a: 230.0, PE: lambda y, a: 260.0, CABELO: lambda y, a: 260.0}
    il = [(p, i) for p in partes if p.get("cor") or p.get("rel") or p.get("ao") for i in ilhas(p, dens[p["t"]])]; lo, hi, bom = 0.15, 3.0, None
    for _ in range(18):
        m = (lo + hi) / 2; cx = [tuple(np.maximum(np.ceil((i["hi"] - i["lo"]) * i["d"] * m).astype(int), 4) + 4) for _, i in il] + [(12, 12)]; lug = encaixar(cx, LADO)
        if lug: lo, bom = m, (cx, lug)
        else: hi = m
    cx, lug = bom; atlas = np.zeros((LADO, LADO, 4), np.float32); atlas[...] = [2.2 ** (-1 / 2.2), 0.5, 0.5, 1]; im, medias = {}, {}
    def pega(n, modo="RGB", conserta=None):
        if (n, modo) not in im: im[n, modo] = remendar(imagem(PECAS / n, modo), *conserta) if conserta else imagem(PECAS / n, modo)
        return im[n, modo]
    neutro = (np.array(lug[len(il)]) + 6) / LADO
    for p in partes: p["uv"] = np.full((len(p["f"]), 3, 2), neutro, np.float32)
    for k, (p, i) in enumerate(il):
        (w, h), (x, y) = cx[k], lug[k]; d = (i["hi"] - i["lo"]) / (np.array([w, h]) - 4); u0, v0 = i["lo"] - 2 * d; u1, v1 = i["hi"] + 2 * d; jan = (u0, v0, u1, v1, w, h)
        t = p["vt"][p["ft"][i["f"]]]; p["uv"][i["f"]] = np.stack([(x + (t[..., 0] - u0) / (u1 - u0) * w) / LADO, (y + (v1 - t[..., 1]) / (v1 - v0) * h) / LADO], -1); i["onde"] = np.s_[y:y + h, x:x + w]
        i["c"] = lin(amostrar(pega(p["cor"], "RGBA" if p["t"] == CABELO else "RGB", p.get("remendo")), *jan)) if p.get("cor") else np.full((h, w, 3), 0.5, np.float32)
        if p["t"] == CABELO: i["a"] = amostrar(pega(p["cor"], "RGBA"), *jan)[..., 3]
        if p.get("ao"): i["ao"] = amostrar(pega(p["ao"]), *jan)[..., 0]
        if p.get("rel"): i["rel"] = amostrar(pega(p["rel"]), *jan)
        c = i["c"][..., :3]; medias.setdefault(p["n"], []).append(c[i["a"] > 0.5] if "a" in i else c.reshape(-1, 3))
    LUM = np.array([0.3, 0.6, 0.1])
    for p, i in il:
        s, c, med = i["onde"], i["c"][..., :3], np.maximum(np.median(np.concatenate(medias[p["n"]]), 0), 0.02)
        if p["t"] == PELE: r = c / med; L = (r @ LUM)[..., None]; atlas[s][..., :3] = tons(np.clip(L, 0.42, 1.75) ** 0.85 * np.clip(r / np.maximum(L, 1e-3), 0.5, 2) ** 0.6)
        elif p["t"] == OLHO: L = (c @ LUM)[..., None]; atlas[s][..., :3] = tons(np.clip((L + (c - L) * 0.45) * [1, 0.92, 0.84], 0, 1) * 1.6)
        else:
            l = (c @ LUM / (med @ LUM)) ** p.get("forca", 1.0)
            if "ao" in i: l = l * (0.35 + 0.65 * i["ao"])
            if "a" in i:
                # fiapo mais fino que o pixel vira pulga na testa: some com ele e puxa a cor do fio pra borda
                a = np.where(np.minimum(borrar(i["a"], 3), borrar(i["a"], 5) * 1.15) < 0.5, i["a"] * 0.2, i["a"]); m = borrar(i["a"], 9); l = np.where(i["a"] > 0.35, l, borrar(l * i["a"], 9) / np.maximum(m, 1e-3)); l = np.where(m > 1e-3, l, 1.0); atlas[s][..., 3] = a
            atlas[s][..., 0] = np.clip(l / 2.2, 0, 1) ** (1 / 2.2)
            if "rel" in i: atlas[s][..., 1:3] = i["rel"][..., :2]
    from scipy.ndimage import distance_transform_edt
    solto = np.isnan(raster(np.concatenate([p["uv"] for p in partes]), np.zeros((sum(len(p["uv"]) for p in partes), 3, 1), np.float32), LADO)[..., 0]); cobre = np.zeros((LADO, LADO), bool)
    for p, i in il: cobre[i["onde"]] |= p["t"] == CABELO
    x, y = lug[len(il)]; cobre[y:y + 12, x:x + 12] = True
    j, k = distance_transform_edt(solto, return_distances=False, return_indices=True); atlas[solto & ~cobre] = atlas[j, k][solto & ~cobre]; atlas[solto & ~cobre, 3] = 1
    # pelo que mora na pele: sobrancelha, barba rala e couro cabeludo guardam "quanto é cabelo" no alfa
    alto = pele["v"][pele["f"]][:, :, 1].min(1) > 1.4; pos = raster(pele["uv"][alto], pele["v"][pele["f"]][alto].astype(np.float32), LADO); tem = ~np.isnan(pos[..., 0]); C = pos[tem]; pelo = np.zeros(len(C))
    x, c = pontos(sb, imagem(next((PECAS / q["sobrancelha"]).glob("*.png")), "RGBA"), 40000); c = c[:, 3]; dd, ii = cKDTree(x[c > 0.2]).query(C, distance_upper_bound=0.008); ok = np.isfinite(dd); pelo[ok] = np.clip(1.5 - dd[ok] / 0.0026, 0, 1) * np.clip(c[c > 0.2][ii[ok]] * 1.5, 0, 1) * 0.92
    globo = olho["v"][olho["f"]].reshape(-1, 3); Y0 = globo[:, 1].mean(); rel = C[:, 1] - Y0
    if cab:
        x = np.concatenate([pontos(p, imagem(PECAS / p["cor"], "RGBA"), 50000)[0] for p in cab]); dd = cKDTree(x).query(C, distance_upper_bound=0.05)[0]; dd = np.where(np.isfinite(dd), dd, 1)
        testa = np.clip((rel - 0.052) / 0.02, 0, 1); costeleta = np.clip((0.045 - C[:, 2]) / 0.02, 0, 1) * np.clip((rel + 0.055) / 0.02, 0, 1)
        pelo = np.maximum(pelo, np.clip((0.022 - dd) / 0.012, 0, 1) * np.maximum(testa, costeleta) * 0.96)
    osso = soma(pele["w"], "oris"); boca = pele["v"][osso > 0.6]; Yb = np.median(boca[:, 1]) if len(boca) else Y0 - 0.068; labio = np.clip(1.6 - np.hypot(C[:, 0] / 0.021, (C[:, 1] - Yb) / 0.0085), 0, 1) * (C[:, 2] > 0.05)
    if q.get("barba"):
        b = np.clip((-0.036 - rel - 0.4 * np.abs(C[:, 0])) / 0.02, 0, 1) * np.clip((rel + 0.122) / 0.018, 0, 1) * np.clip(C[:, 2] / 0.03, 0, 1) * (1 - labio); pelo = np.maximum(pelo, b * q["barba"] * (0.86 + 0.28 * rnd.random(len(C))))
    atlas[..., 3][tem] = 1 - np.clip(pelo, 0, 1); cor_ = atlas[tem]
    # lábio puxa pro vinho em qualquer tom de pele, e a raiz do cílio de cima escurece
    cor_[:, 0] *= 1 - labio * 0.07; cor_[:, 1] += labio * 0.055; beira = cKDTree(globo).query(C, distance_upper_bound=0.02)[0]; beira = np.where(np.isfinite(beira), beira, 1); cor_[:, 0] *= 1 - np.where(rel > -0.001, 0.32, 0.08) * np.clip((0.006 - beira) / 0.0035, 0, 1); atlas[tem] = cor_
    Image.fromarray((np.clip(atlas, 0, 1) * 255 + 0.5).astype(np.uint8), "RGBA").save(SAIDA / f"{nome}.png")

    # boca e olho viram tampa rasa: de longe o buraco abria e a pessoa ficava com cara de susto
    def aros(p):
        e = {(a, b) for t in p["f"].tolist() for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0]))}; prox = {a: b for a, b in e if (b, a) not in e}; r = []
        while prox:
            a, b = prox.popitem(); l = [a]
            while b in prox: l.append(b); b = prox.pop(b)
            r.append(np.array(l))
        return r
    def ziper(l, v):
        # fecha só o lado direito, do canto até o meio, e espelha. inteiro ele nascia torto
        k = int(np.argmax(v[l][:, 0])); l = np.roll(l, -k); meio = np.flatnonzero(GEMEO[l] == l); m, n = (meio[0], meio[-1]) if len(meio) > 1 else (int(np.argmin(v[l][:, 0])),) * 2; A, B = list(l[:m + 1]), [l[0], *l[n:][::-1]]; i = j = 0; r = []
        while i < len(A) - 1 or j < len(B) - 1:
            if j == len(B) - 1 or (i < len(A) - 1 and v[A[i + 1]][0] >= v[B[j + 1]][0]): t = [A[i], B[j], A[i + 1]]; i += 1
            else: t = [A[i], B[j], B[j + 1]]; j += 1
            if len(set(t)) == 3: r.append(t if np.cross(v[t[1]] - v[t[0]], v[t[2]] - v[t[0]])[2] > 0 else [t[0], t[2], t[1]])
        return r + [[int(GEMEO[t[0]]), int(GEMEO[t[2]]), int(GEMEO[t[1]])] for t in r]
    canto = {}
    for t, u in zip(pele["f"].tolist(), pele["uv"]):
        for k in range(3): canto.setdefault(t[k], u[k])
    voltas = [(l, pele["v"][l].mean(0)) for l in aros(pele)]; labios = min((l for l, c in voltas if abs(c[0]) < 0.01 and c[2] > 0.04), key=lambda l: abs(pele["v"][l][:, 1].mean() - Yb), default=None); fio, ge = cKDTree(olho["v"]), {}
    for t, u in zip(olho["f"].tolist(), olho["uv"]):
        for k in range(3): ge.setdefault(t[k], u[k])
    vis = np.array(sorted(ge)); arv = cKDTree(olho["v"][vis]); raso = [t for l, c in voltas if 0.015 < c[0] < 0.05 and abs(c[1] - Y0) < 0.012 and c[2] > 0.03 for t in ziper(l, pele["v"])]
    if labios is not None: t = ziper(labios, pele["v"]); pele["f"] = np.concatenate([pele["f"], t]); pele["uv"] = np.concatenate([pele["uv"], [[canto[k] for k in q] for q in t]]).astype(np.float32)
    if raso: raso = np.array(raso); partes.append({**{k: pele[k] for k in ("v", "w", "a", "oc", "nor")}, "n": "olhoraso", "t": OLHO, "f": raso, "uv": np.array([[ge[vis[arv.query(pele["v"][k])[1]]] for k in q] for q in raso], np.float32)})
    corpo = np.concatenate([p["v"][p["f"].ravel()][(p["w"][p["f"].ravel()][:, [OSSOS.index(o) for o in OSSOS if o.startswith(BRACO)]].sum(1) < 0.05)] for p in partes if p["t"] != CABELO]); mao = pele["v"][lado(pele["w"], ".L", *ANTE) > 0.9]; abre = 0.0
    for y in np.arange(mao[:, 1].min(), Jf["cotovelo.L"][1], 0.03):
        c, m = corpo[(np.abs(corpo[:, 1] - y) < 0.025) & (np.abs(corpo[:, 2] - Jf["pulso.L"][2]) < 0.07) & (corpo[:, 0] > 0)], mao[np.abs(mao[:, 1] - y) < 0.025]
        if len(c) and len(m): abre = max(abre, np.degrees(np.arctan2(c[:, 0].max() + 0.012 - m[:, 0].min(), Jf["ombro.L"][1] - y)))
    # ---- junta tudo pro node reduzir ----
    cab_j, dados = {"nome": nome, "abre": round(float(abre), 1), **{n: Jf[f"{n}.L"].tolist() for n in ("ombro", "cotovelo", "pulso")}, "nuca": Jf["nuca"].tolist(), "relevo": [p["n"] for p in partes if p.get("rel")], "partes": []}, []
    suave = lambda x: (lambda t: t * t * (3 - 2 * t))(np.clip(x, 0, 1))
    for p in partes:
        f = p["f"].reshape(-1); uv = p["uv"].reshape(-1, 2); chave = np.concatenate([f[:, None], np.round(uv * 8192).astype(int)], 1); _, prim, inv = np.unique(chave, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); vi = f[prim]; w, v = p["w"][vi], p["v"][vi]
        braco = soma(w, *BRACO) + 0.4 * soma(w, "shoulder01"); ante = soma(w, *ANTE); perna = [lado(w, s, "upperleg", "lowerleg", "foot", "toe") for s in (".L", ".R")]; joelho = soma(w, "lowerleg", "foot", "toe"); pe = soma(w, "foot", "toe")
        cabeca = np.clip(1 - soma(w, "root", "pelvis", "spine", "clavicle", "shoulder", "breast", "upperarm", "lowerarm", "wrist", "finger", "metacarpal", "upperleg", "lowerleg", "foot", "toe") - 0.65 * soma(w, "neck01") - 0.25 * soma(w, "neck02"), 0, 1)
        tronco = np.where(braco > 0.05, True, v[:, 1] > (1.0 if p["n"] == "vestido" else 0.97)); cint = np.maximum(suave((v[:, 1] - 0.97) / 0.2), np.clip(braco * 2, 0, 1))
        if p["n"] == "vestido": k, l = suave((1.0 - v[:, 1]) / 0.2), suave(0.5 + v[:, 0] / 0.26); perna, joelho, pe = [k * l, k * (1 - l)], np.zeros(len(v)), np.zeros(len(v))
        if p["t"] in (PELE, OLHO): cabeca = np.where(v[:, 1] > 1.52, np.maximum(cabeca, np.clip((v[:, 1] - 1.5) / 0.06, 0, 1)), cabeca)
        if p["t"] == CABELO: cabeca = np.clip((v[:, 1] - 1.36) / 0.16, 0.25, 1)
        ps = np.where(tronco[:, None], np.stack([cint, braco, ante, cabeca], 1), np.stack([*perna, joelho, pe], 1)); a = np.concatenate([v, p["nor"][vi], uv[prim], p["oc"][vi][:, None], np.clip(ps, 0, 1), tronco[:, None]], 1).astype("<f4"); idx = inv.astype("<u4")
        dados += [a.tobytes(), idx.tobytes()]
        if p["n"] in ("pele", "olhoraso"):
            # cada vértice acha o gêmeo do outro lado pelo quad, que é o único que sabe de que lado da costura do uv ele tá
            esp, tri = np.full(len(a), -1, "<i4"), inv.reshape(-1, 3); cantos, unico = {}, {}
            if p["n"] == "pele":
                for t, q4 in zip(tri[:len(todas)], todas // 2):
                    for k in t: cantos[int(q4), int(vi[k])] = int(k)
                for (q4, g), k in cantos.items():
                    o = cantos.get((int(PAR[q4]), int(GEMEO[g])))
                    if o is not None: esp[k] = o
            for k, g in enumerate(vi): unico.setdefault(int(g), k)
            for k in np.flatnonzero(esp < 0): esp[k] = unico.get(int(GEMEO[vi[k]]), -1)
            dados.append(esp.tobytes())
        cab_j["partes"].append({"n": p["n"], "t": p["t"], "nv": len(a), "ni": len(idx), "gemeo": p["n"] in ("pele", "olhoraso")})
    j = json.dumps(cab_j).encode(); (SAIDA / f"{nome}.cru").write_bytes(len(j).to_bytes(4, "little") + j + b"".join(dados))
    print(nome, {p["n"]: len(p["f"]) for p in partes}, "atlas", round(float(lo), 2), "ombro", np.round(Jf["ombro.L"], 3), "cotovelo", np.round(Jf["cotovelo.L"], 3), "pulso", np.round(Jf["pulso.L"], 3), "abre", round(float(abre), 1), flush=True)


# ---------- quem é quem ----------
S1, S2 = "sis/clothes", "sis/skins"
def terno(n, so, t, nome, **k): return {"n": nome, "t": t, "de": f"{S1}/{n}", "so": so, "cor": f"{S1}/{n}/{n}_diffuse.png", "rel": f"{S1}/{n}/{n}_normal.png", "ao": f"{S1}/{n}/{n}_ao.png", **k}
def cabelo(n, tex=None): return {"n": "cabelo", "t": CABELO, "de": f"sis/hair/{n}", "cor": f"sis/hair/{n}/{tex or n + '_diffuse'}.png"}
CARGO = {"n": "bermuda", "t": BAIXO, "de": "calcas/clothes/cortu_cargo_pants", "cor": "calcas/clothes/cortu_cargo_pants/cargo_pants_diff.png", "rel": "calcas/clothes/cortu_cargo_pants/cargo_pants_norm.png"}
JEANS = {"n": "short", "t": BAIXO, "de": "calcas/clothes/cortu_jeans_shorts", "cor": "calcas/clothes/cortu_jeans_shorts/jean_shorts_diff.png", "rel": "calcas/clothes/cortu_jeans_shorts/jean_shorts_norm.png"}
LA = {"n": "calca", "t": BAIXO, "de": "calcas/clothes/toigo_wool_pants", "cor": "calcas/clothes/toigo_wool_pants/Pants_wool.png"}
POLO = {"n": "polo", "t": CIMA, "de": "camisas/clothes/namuhekam_male_polo_shirt", "cor": "camisas/clothes/namuhekam_male_polo_shirt/Polo_Base_Color.png", "rel": "camisas/clothes/namuhekam_male_polo_shirt/Polo_Normal_OpenGL.png"}
REGATA = {"n": "regata", "t": CIMA, "de": "camisas/clothes/toigo_camisole_top", "cor": "camisas/clothes/toigo_camisole_top/CamisoleTop.png"}
VESTIDO = {"n": "vestido", "t": CIMA, "de": "vestidos/clothes/toigo_camisole_dress_with_full_skirt", "cor": None}
def tenis(n): return {"n": "tenis", "t": PE, "de": f"{S1}/{n}", "cor": f"{S1}/{n}/{n}_diffuse.png"}
SAPATILHA = {"n": "sapatilha", "t": PE, "de": "sapatos/clothes/toigo_ballet_flats", "cor": None}
MULATO, SARARA, PARDO = {"african": 0.45, "caucasian": 0.45, "asian": 0.1}, {"african": 0.2, "caucasian": 0.7, "asian": 0.1}, {"african": 0.3, "caucasian": 0.45, "asian": 0.25}
CLARO, ESCURO = "young_caucasian_male/young_lightskinned_male_diffuse.png", "young_african_male/young_darkskinned_male_diffuse.png"
MALHA = terno("male_casualsuit06", "cima", CIMA, "camiseta", cor=None)
JEANS_DELE = terno("male_casualsuit06", "baixo", BAIXO, "calca")
BABY = terno("female_casualsuit01", "cima", CIMA, "camiseta", rel=None, remendo=((1110, 318), (1450, 318, 330, 320)))
POVO = {
    "rapaz": {"gen": "male", "raca": MULATO, "musculo": 0.48, "peso": 0.4, "pele": f"{S2}/{ESCURO}", "chinelo": True, "sobrancelha": "sis/eyebrows/eyebrow005", "rosto": {"head/head-oval": 0.4, "nose/nose-scale-horiz-incr": 0.25},
              "roupa": [MALHA, {**CARGO, "barra": 0.53}, cabelo("short04")]},
    "senhor": {"gen": "male", "raca": SARARA, "velho": 0.55, "musculo": 0.45, "peso": 0.62, "pele": f"{S2}/middleage_caucasian_male/middleage_lightskinned_male_diffuse.png", "barba": 0.5, "sobrancelha": "sis/eyebrows/eyebrow009", "encosta": (0.014, 1.38), "rosto": {"stomach/stomach-pregnant-incr": 0.22},
               "roupa": [POLO, JEANS_DELE, tenis("shoes05"), cabelo("short02")]},
    "banhista": {"gen": "male", "raca": MULATO, "musculo": 0.6, "peso": 0.38, "pele": f"{S2}/{ESCURO}", "sobrancelha": "sis/eyebrows/eyebrow002", "rosto": {"head/head-square": 0.35},
                 "roupa": [{**CARGO, "barra": 0.6}, cabelo("short01")]},
    "moca": {"gen": "female", "raca": MULATO, "musculo": 0.45, "peso": 0.45, "pele": f"{S2}/young_african_female/young_darkskinned_female_diffuse.png", "sobrancelha": "sis/eyebrows/eyebrow001", "rosto": {"head/head-oval": 0.4, "mouth/mouth-scale-horiz-incr": 0.2},
             "encosta": (0.007, 1.24), "roupa": [VESTIDO, SAPATILHA, cabelo("afro01", "afro_diffuse")]},
    "jeans": {"gen": "female", "raca": PARDO, "musculo": 0.45, "peso": 0.5, "pele": f"{S2}/young_caucasian_female/young_lightskinned_female_diffuse.png", "sobrancelha": "sis/eyebrows/eyebrow001", "rosto": {"head/head-round": 0.3},
              "roupa": [BABY, terno("female_casualsuit01", "baixo", BAIXO, "calca"), tenis("shoes06"), cabelo("long01")]},
    "verao": {"gen": "female", "raca": SARARA, "musculo": 0.5, "peso": 0.42, "pele": f"{S2}/young_caucasian_female/young_lightskinned_female_diffuse.png", "sobrancelha": "sis/eyebrows/eyebrow002", "rosto": {"head/head-oval": 0.3, "nose/nose-scale-vert-decr": 0.2},
              "encosta": (0.007, 1.24), "roupa": [{**REGATA, "forca": 0.4}, JEANS, cabelo("ponytail01")]},
    "gordo": {"gen": "male", "raca": PARDO, "musculo": 0.4, "peso": 0.95, "ideal": 0.15, "pele": f"{S2}/{CLARO}", "chinelo": True, "barba": 0.72, "sobrancelha": "sis/eyebrows/eyebrow009", "rosto": {"stomach/stomach-pregnant-incr": 0.42, "head/head-fat-incr": 0.5, "head/head-round": 0.4, "neck/neck-double-incr": 0.4},
              "roupa": [MALHA, {**CARGO, "barra": 0.53}, cabelo("short02")]},
}
def empacotar(destino, lado, q):
    """quatro canais em quatro azulejos cinza: webp borra cor misturada, mas cinza ele respeita"""
    cab, corpo, onde = {}, [], 0
    for n in POVO:
        im = Image.open(SAIDA / f"{n}.png"); c = [x.resize((lado, lado), Image.BOX) if lado != LADO else x for x in im.split()]; f = Image.new("L", (lado * 2, lado * 2))
        for k, x in enumerate(c): f.paste(x, (k % 2 * lado, k // 2 * lado))
        b = io.BytesIO(); f.convert("RGB").save(b, "WEBP", quality=q, method=6); b = b.getvalue(); cab[n] = [onde, len(b)]; b += bytes(-len(b) % 4); corpo.append(b); onde += len(b)
    t = json.dumps(cab, separators=(",", ":")).encode(); t += b" " * (-len(t) % 4); Path(destino).write_bytes(len(t).to_bytes(4, "little") + t + b"".join(corpo)); print(destino, round((onde + len(t)) / 1024), "kB")


if __name__ == "__main__":
    SAIDA.mkdir(parents=True, exist_ok=True)
    if SO and SO[0] == "pacote": empacotar(sys.argv[4], 512, 76); empacotar(sys.argv[4].replace(".bin", "_leve.bin"), 256, 74); sys.exit()
    for n, q in POVO.items():
        if not SO or n in SO: pessoa(n, q)
# RNCWEB
