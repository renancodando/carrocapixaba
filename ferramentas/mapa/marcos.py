"""Acha o que faz o litoral capixaba ser reconhecido de longe: convento, igreja, farol, porto, píer, navio fundeado e barco de pesca.

Marca nos blocos o prédio genérico que sai de cena (bit 16 do tipo) e grava marcos.json. Rodar dps do gerar.py.
RNCWEB
"""
import gzip
import json
import math
import pickle
import random
import re
import sys

import numpy as np
import shapely

from base import BLOCO, CACHE, ORIGEM_E, ORIGEM_N, SAIDA, para_utm
from gerar import grava

PE = .3048
SAI = 16
TIPOS = {"u1": "u1", "i1": "i1", "u2": "<u2", "i2": "<i2", "u4": "<u4", "i4": "<i4", "f4": "<f4"}


class Bloco:
    """Lê, consulta e devolve um .bin sem mexer no resto."""

    def __init__(self, arq):
        self.arq = arq
        d = gzip.decompress(arq.read_bytes())
        n = int.from_bytes(d[:4], "little")
        self.cab = json.loads(d[4:4 + n])
        self.s = {k: np.frombuffer(d, TIPOS[t], q, 4 + n + o).copy() for k, (t, o, q) in self.cab["s"].items()}
        self.x0, self.y0 = self.cab["x"] * BLOCO, self.cab["y"] * BLOCO
        a = junta(self.s["alt"]).reshape(129, 129)
        self.alt = np.cumsum(np.cumsum(a, 1), 0) / 32
        self.piso = self.s["piso"].reshape(128, 128)
        xy, c = junta(self.s["pxy"]).reshape(-1, 2), self.s["pn"].astype("i4")
        f = np.cumsum(c)
        self.centro = np.array([np.cumsum(xy[b - q:b], 0).mean(0) / 8 for q, b in zip(c, f)]) if len(c) else np.zeros((0, 2))
        cantos = [np.cumsum(xy[b - q:b], 0) / 8 for q, b in zip(c, f)]
        self.planta = np.array([abs(np.dot(p[:, 0], np.roll(p[:, 1], -1)) - np.dot(p[:, 1], np.roll(p[:, 0], -1))) / 2 for p in cantos]) if len(c) else np.zeros(0)
        self.mudou = False

    def cota(self, e, n):
        x, y = np.clip((e - self.x0) / 8, 0, 127.99), np.clip((self.y0 + BLOCO - n) / 8, 0, 127.99)
        i, j = int(x), int(y)
        f, h = x - i, y - j
        a = self.alt
        return float((a[j, i] * (1 - f) + a[j, i + 1] * f) * (1 - h) + (a[j + 1, i] * (1 - f) + a[j + 1, i + 1] * f) * h)

    def chao(self, e, n):
        return int(self.piso[min(127, max(0, int((self.y0 + BLOCO - n) // 8))), min(127, max(0, int((e - self.x0) // 8)))])

    def tira(self, area):
        """Some com o prédio genérico debaixo do marco e devolve a altura que ele tinha."""
        h = 0
        for k in np.where((np.abs(self.centro - (np.array(area.centroid.coords[0]) - (self.x0, self.y0))) < 80).all(1))[0]:
            if area.contains(shapely.Point(*(self.centro[k] + (self.x0, self.y0)))):
                h = max(h, self.s["ph"][k] / 2)
                self.s["pt"][k] |= SAI
                self.mudou = True
        return h

    def senta(self, e, n, raio=14, area=90):
        """A lista de faróis erra uns metros; o satélite viu a torre. Fica com a posição do satélite e tira o predinho."""
        for k in np.argsort(np.hypot(*(self.centro - (e - self.x0, n - self.y0)).T))[:4]:
            c = self.centro[k] + (self.x0, self.y0)
            if math.dist(c, (e, n)) < raio and self.planta[k] < area:
                self.s["pt"][k] |= SAI
                self.mudou = True
                return float(c[0]), float(c[1])
        return e, n

    def salva(self):
        grava(self.arq, {k: v for k, v in self.cab.items() if k != "s"}, self.s)


def junta(b):
    n = len(b) // 2
    return (b[:n].astype("u2") | b[n:].astype("u2") << 8).astype("<i2").astype("i4")


blocos = {}


def em(e, n):
    k = (int(e // BLOCO), int(n // BLOCO))
    if k not in blocos:
        a = SAIDA / "b" / f"{k[0]}_{k[1]}.bin"
        blocos[k] = Bloco(a) if a.exists() else None
    return blocos[k]


def retangulo(pol):
    """Centro, meio eixo comprido, meio eixo curto e rumo do eixo comprido (matemático, a partir do leste)."""
    c = np.array(shapely.minimum_rotated_rectangle(pol).exterior.coords)[:4]
    a, b = c[1] - c[0], c[2] - c[1]
    if np.hypot(*a) < np.hypot(*b):
        a, b = b, a
    return c.mean(0), np.hypot(*a) / 2, np.hypot(*b) / 2, math.atan2(a[1], a[0])


def giro(e, n):
    """Leste/norte da frente → giro do jogo (z cresce pro sul)."""
    return round(math.atan2(e, -n), 3)


saida = {}


def poe(tipo, e, n, y, g, *resto):
    saida.setdefault(tipo, []).append([round(e - ORIGEM_E, 1), round(y, 1), round(ORIGEM_N - n, 1), round(g, 3), *[round(float(r), 2) for r in resto]])


def igrejas(predios, ruas):
    arv = shapely.STRtree(ruas)
    grande = re.compile(r"catedral|santu[aá]rio|matriz|bas[ií]lica", re.I)
    for pid, xy, t in predios:
        nome = t.get("name", "")
        if not (t.get("building") in ("church", "cathedral", "chapel") or t.get("amenity") == "place_of_worship") or t.get("denomination") in ("baptist", "pentecostal", "evangelical", "adventist", "seventh_day_adventist", "spiritist", "assemblies_of_god", "mormon", "jehovahs_witness"):
            continue
        if not re.search(r"igreja|matriz|capela|santu|par[oó]quia|catedral|comunidade|nossa|s[aã]o |santa|convento|bas[ií]lica", nome, re.I) or re.search(r"batista|assembl|evang|adventist|maranata|universal|presbit|luteran|deus|quadrangular|metodista|gigantes|testemunha|esp[ií]rita|crist[aã] ", nome, re.I):
            continue
        pol = shapely.Polygon(xy).buffer(0)
        if pol.is_empty or pol.geom_type != "Polygon":
            continue
        (e, n), a, b, r = retangulo(pol)
        q = em(e, n)
        if q is None:
            continue
        if pid == 298241604:
            q.tira(pol.buffer(26))
            poe("convento", e, n, max(q.cota(e + dx, n + dy) for dx in range(-16, 17, 4) for dy in range(-24, 25, 4)) + .3, giro(-math.cos(math.radians(11.5)), -math.sin(math.radians(11.5))), 1, 1, 1, 1)
            continue
        if pid == 460907347:
            # conjunto jesuítico de Anchieta: a planta é um U com igreja e torre grudadas, não cabe em caixinha de capela
            q.tira(pol.buffer(2))
            cotas = [q.cota(*p) for p in pol.exterior.coords]
            poe("santuario", 327865.9, 7698649.8, (min(cotas) + max(cotas)) / 2 + .15, giro(math.sqrt(.5), -math.sqrt(.5)), 1, 1, 1, 1)
            print("santuário", round(min(cotas), 1), "a", round(max(cotas), 1))
            continue
        if not (4 < b < 17 and 5 < a < 34) or pol.area < 70 or pol.area < .55 * 4 * a * b:
            continue
        h = q.tira(pol.buffer(1))
        ux, uy = math.cos(r), math.sin(r)
        pontas = [ruas[arv.nearest(p)].distance(p) for p in (shapely.Point(e + ux * a * s, n + uy * a * s) for s in (1, -1))]
        s = 1 if pontas[0] < pontas[1] else -1
        cotas = [q.cota(*p) for p in pol.exterior.coords]
        tipo = "catedral" if pid == 49840192 or "cathedral" == t.get("building") else "matriz" if (grande.search(nome) or a * b > 150) and b > 5 else "capela"
        poe(tipo, e, n, (min(cotas) + np.mean(cotas)) / 2 + .1, giro(ux * s, uy * s), 2 * b, min(max(h, 4.2), 9 + b * .25), 2 * a, pid % 997)


def cilindros(predios):
    for pid, xy, t in predios:
        k = t.get("building")
        if k not in ("silo", "storage_tank"):
            continue
        pol = shapely.Polygon(xy).buffer(0)
        if pol.is_empty or pol.geom_type != "Polygon":
            continue
        (e, n), a, b, _ = retangulo(pol)
        q = em(e, n)
        if q is None or b < 1.4 or a / b > 1.35:
            continue
        q.tira(pol.buffer(1))
        h = float(t["height"]) if re.fullmatch(r"[\d.]+", t.get("height", "")) else min(max(a * (2.6 if k == "silo" else 1.05), 5), 26 if k == "silo" else 15)
        poe("silo" if k == "silo" else "tanque", e, n, q.cota(e, n), 0, a, h, a, pid % 997)


def farois(pontos):
    # tipo, raio de baixo, raio de cima, altura, cores. Altura vem da lista de faróis (em pé), que o OSM repete na descrição
    e, n = para_utm(-(40 + 16 / 60 + 3.43 / 3600), -(20 + 19 / 60 + 27.88 / 3600))
    q = em(e, n)
    e, n = q.senta(e, n)
    poe("farol_ferro", e, n, q.cota(e, n), 0, 1, 1, 1, 4)
    for pid, e, n, t in pontos:
        forma = t.get("lighthouse:shape", "")
        if t.get("man_made") == "lighthouse" and forma:
            m = re.search(r";\s*(\d+)", forma)
            h = float(m[1]) * PE if m else 15
            q = em(e, n)
            if q:
                e, n = q.senta(e, n)
            y = q.cota(e, n) if q else 3
            tipo = "farol_trelica" if re.search("framework|frmework", forma) else "farol_torre"
            tom = 1 if forma.startswith("Red") else 2 if forma.startswith("Green") else 3 if "black" in forma else 0
            poe(tipo, e, n, max(y, 1), 0, h / 20, h / 20, h / 20, tom)
        elif t.get("tower:type") == "communication" and em(e, n):
            poe("torre", e, n, em(e, n).cota(e, n), pid % 6, 1, .8 + pid % 7 / 10, 1, pid % 997)
        elif t.get("man_made") == "water_tower" and em(e, n):
            poe("caixa", e, n, em(e, n).cota(e, n), 0, 1, 1, 1, pid % 997)
        elif t.get("man_made") == "chimney" and em(e, n):
            poe("chamine", e, n, em(e, n).cota(e, n), 0, 1, 1, 1, pid % 997)
        elif t.get("man_made") == "crane" and em(e, n):
            poe("guindaste", e, n, 2.6, giro(0, 1), 1, 1, 1, pid % 997)


def pieres(linhas):
    l = []
    for pid, xy, t in linhas:
        if t.get("man_made") != "pier" or em(*np.asarray(xy).mean(0)) is None:
            continue
        p = np.asarray(xy)
        area = t.get("area") == "yes" and np.hypot(*(p[0] - p[-1])) < .1
        g = shapely.simplify(shapely.Polygon(p).buffer(0) if area else shapely.LineString(p), .4)
        if g.is_empty or g.geom_type not in ("Polygon", "LineString"):
            continue
        L = g.length / (2 if area else 1)
        if L < 7:
            continue
        c = np.array(g.exterior.coords[:-1] if area else g.coords)
        larg = 0 if area else 2 if L < 60 else 4 if L < 250 else 14
        l.append([1 if L > 140 or (area and g.area > 900) else 0, larg, [round(float(v), 1) for q in c for v in (q[0] - ORIGEM_E, ORIGEM_N - q[1])]])
    return l


# leste, norte, quantos, tipos. O lugar é aproximado: o barco procura a água mais perto
FROTA = [
    (363900, 7752560, 24, "traineira"), (365250, 7754850, 34, "veleiro lancha"), (364800, 7751800, 8, "traineira bote"), (364900, 7747700, 12, "bote traineira"),
    (362100, 7742150, 8, "bote traineira"), (357000, 7730800, 6, "bote"), (343900, 7713650, 22, "traineira escuna lancha"), (344600, 7713900, 8, "lancha escuna"),
    (339900, 7705700, 9, "bote traineira"), (334700, 7699200, 7, "bote"), (328400, 7698200, 16, "traineira bote"), (323700, 7695000, 7, "bote lancha"),
    (320700, 7694700, 18, "traineira bote"), (319800, 7693900, 10, "traineira bote"), (315950, 7688750, 36, "atuneiro traineira"), (312300, 7676900, 18, "traineira atuneiro"),
    (311000, 7672400, 8, "bote traineira"), (375200, 7770600, 8, "bote traineira"), (376000, 7782000, 9, "bote traineira"), (379800, 7793600, 14, "traineira bote escuna"),
    (388800, 7805900, 6, "traineira"), (413400, 7827300, 10, "bote traineira"), (422900, 7944000, 20, "traineira bote atuneiro"), (421600, 7927600, 5, "bote"), (366500, 7753600, 7, "lancha veleiro"),
]
# navio parado esperando vaga em Tubarão, Vitória, Portocel e Ubu: a linha de luz que se vê da Praia da Costa de noite
FUNDEIO = [(376400, 7749200, 5200, 15), (380500, 7757500, 4600, 6), (394800, 7801900, 2800, 5), (342200, 7695400, 2600, 4)]
CAIS = [(371700, 7755560, 0, "graneleiro"), (370950, 7755700, 6, "graneleiro"), (360700, 7751990, 3, "graneleiro"), (361330, 7752150, 11, "conteiner"), (359560, 7752130, 3, "graneleiro"), (389080, 7805600, 20, "graneleiro"), (336350, 7700760, 14, "graneleiro")]


def molhado(e, n):
    q = em(e, n)
    return -9 if q is None else q.cota(e, n)


def embarcacoes():
    rnd = random.Random(28)
    for e, n, quantos, tipos in FROTA:
        postos, tipos, vento, raio = [], tipos.split(), rnd.uniform(0, 6.28), 60
        # abre o raio devagar: enche primeiro a água mais perto do lugar marcado
        while len(postos) < quantos and raio < 900:
            raio *= 1.0025
            a, d = rnd.uniform(0, 6.283), raio * math.sqrt(rnd.random())
            p = (e + math.cos(a) * d, n + math.sin(a) * d)
            if any(molhado(p[0] + dx, p[1] + dy) > -.7 for dx in (-13, 0, 13) for dy in (-13, 0, 13)) or any(math.dist(p, q) < 17 for q in postos):
                continue
            postos.append(p)
            poe(tipos[0] if rnd.random() < .6 else rnd.choice(tipos), *p, 0, vento + rnd.gauss(0, .35), 1, 1, .9 + rnd.random() * .25, rnd.randrange(997))
        print(f"{e} {n}: {len(postos)} de {quantos} barcos, até {raio:.0f} m")
    for e, n, raio, quantos in FUNDEIO:
        postos = []
        while len(postos) < quantos:
            a, d = rnd.uniform(0, 6.283), raio * math.sqrt(rnd.random())
            p = (e + math.cos(a) * d, n + math.sin(a) * d)
            if any(math.dist(p, q) < 950 for q in postos):
                continue
            postos.append(p)
            k = .72 + rnd.random() * .5
            poe(rnd.choice(["graneleiro"] * 4 + ["conteiner", "petroleiro"]), *p, 0, giro(math.sin(.75), math.cos(.75)) + rnd.gauss(0, .16), k, k, k, rnd.randrange(997))
    for e, n, rumo, tipo in CAIS:
        poe(tipo, e, n, 0, giro(math.cos(math.radians(rumo)), math.sin(math.radians(rumo))), .8, .8, .8, rnd.randrange(997))


# colônia que puxa o barco pra areia no fim da pescaria: leste, norte, quantos
AREIA = [(357000, 7730800, 11), (375200, 7770600, 10), (413400, 7827300, 9), (364900, 7747700, 9), (320700, 7694700, 6), (312300, 7676900, 7), (376000, 7782000, 6), (421600, 7927600, 6)]


def encalhados():
    rnd = random.Random(280)
    for e, n, quantos in AREIA:
        # primeiro acha a areia mais perto do porto, depois junta a turma em volta dela
        perto = sorted((math.hypot(dx, dy), e + dx, n + dy) for dx in range(-1200, 1201, 16) for dy in range(-1200, 1201, 16) if seca(e + dx, n + dy))
        if not perto:
            print(f"{e} {n}: sem areia por perto")
            continue
        _, ce, cn = perto[0]
        postos, raio = [], 14
        while len(postos) < quantos and raio < 260:
            raio *= 1.004
            a, d = rnd.uniform(0, 6.283), raio * math.sqrt(rnd.random())
            p = (ce + math.cos(a) * d, cn + math.sin(a) * d)
            if not all(seca(p[0] + dx, p[1] + dy) for dx in (-4, 4) for dy in (-4, 4)) or any(math.dist(p, q) < 6.5 for q in postos):
                continue
            postos.append(p)
            q = em(*p)
            de, dn = q.cota(p[0] - 6, p[1]) - q.cota(p[0] + 6, p[1]), q.cota(p[0], p[1] - 6) - q.cota(p[0], p[1] + 6)
            poe("bote", *p, q.cota(*p) + .2, giro(de, dn) + rnd.gauss(0, .3) + (math.pi if rnd.random() < .3 else 0), 1, 1, .85 + rnd.random() * .3, rnd.randrange(997))
        print(f"{e} {n}: {len(postos)} de {quantos} na areia, a {_:.0f} m do porto")


def seca(e, n):
    q = em(e, n)
    return q is not None and q.chao(e, n) == 1 and .7 < q.cota(e, n) < 3.2


BARCOS = ("traineira", "atuneiro", "bote", "lancha", "escuna", "veleiro", "graneleiro", "conteiner", "petroleiro")


def so_barcos():
    """Refaz a frota sem encostar no resto: python marcos.py --barcos"""
    antes = json.loads((SAIDA / "marcos.json").read_text())
    embarcacoes()
    encalhados()
    itens = {k: v for k, v in antes["itens"].items() if k not in BARCOS} | dict(saida)
    (SAIDA / "marcos.json").write_text(json.dumps({"itens": itens, "pieres": antes["pieres"]}, separators=(",", ":")))
    print({k: len(v) for k, v in itens.items()})


def principal():
    d = pickle.load(open(CACHE / "osm.pkl", "rb"))
    ruas = [shapely.LineString(v[2]) for v in d["vias"] if len(v[2]) > 1 and v[3].get("highway") not in ("footway", "cycleway", "track")]
    predios = [(p[0], p[1], p[2]) for p in d["predios"]]
    igrejas(predios, ruas)
    cilindros(predios)
    farois(d["pontos"])
    embarcacoes()
    encalhados()
    fora = {"itens": saida, "pieres": pieres([(q[0], q[1], q[2]) for q in d["linhas"]])}
    (SAIDA / "marcos.json").write_text(json.dumps(fora, separators=(",", ":")))
    n = 0
    for b in blocos.values():
        if b and b.mudou:
            b.salva()
            n += 1
    print({k: len(v) for k, v in saida.items()}, "píeres", len(fora["pieres"]), "blocos mexidos", n, (SAIDA / "marcos.json").stat().st_size, "bytes")


if __name__ == "__main__":
    so_barcos() if "--barcos" in sys.argv else principal()
