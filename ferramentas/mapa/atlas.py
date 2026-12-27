"""Tudo que aparece de longe: serra no horizonte, mapa da tela cheia e nome de bairro no painel.

Relevo de longe: Copernicus GLO-90 (ESA). Limite de município: IBGE. Rua, costa e bairro: OpenStreetMap.
Saída: distante.bin (512 m, estado todo), longe/{tx}_{ty}.bin (128 m, por região) e atlas.json.
"""
import collections
import gzip
import heapq
import json
import pickle
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import rasterio
import shapely
from rasterio.enums import Resampling
from rasterio.merge import merge
from rasterio.transform import from_origin
from rasterio.warp import reproject
from scipy import ndimage as nd
from shapely.ops import linemerge, transform, unary_union

from base import CACHE, EPSG, ORIGEM_E, ORIGEM_N, REGIAO, SAIDA, _ida, pasta

# caixa do horizonte: 60 km de serra pro lado de Minas e um respiro no norte e no sul. Múltiplo de 16384 pra casar com a região
E0, N0, COL, LIN = 13 * REGIAO, 464 * REGIAO, 14, 25
DEM = "https://copernicus-dem-90m.s3.amazonaws.com/Copernicus_DSM_COG_30_{0}_00_{1}_00_DEM/Copernicus_DSM_COG_30_{0}_00_{1}_00_DEM.tif"
SOLO = "/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{}{}_Map.tif"
IBGE = "https://servicodados.ibge.gov.br/api/"
# WorldCover -> paleta do horizonte: 0 água, 1 mata, 2 pasto, 3 cidade, 4 areia/pedra, 5 brejo
CLASSE = {10: 1, 20: 2, 30: 2, 40: 2, 50: 3, 60: 4, 80: 0, 90: 5, 95: 5, 100: 2, 0: 0}


def baixar(url, arq):
    if not arq.exists():
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "jogo-de-corrida/1.0"}), timeout=120) as r:
            arq.write_bytes(r.read())
    return arq


def relevo(passo):
    """Altura média em nós de `passo` metros. Linha 0 é o norte."""
    p = pasta("dem90")
    nomes = [(f"S{la}", f"W0{lo}") for la in range(18, 23) for lo in (40, 41, 42)]

    def um(q):
        try:
            return baixar(DEM.format(*q), p / f"{q[0]}{q[1]}.tif")
        except Exception as e:                      # quadrado só de mar não existe no acervo
            print("sem", q, e)
            return None
    with ThreadPoolExecutor(6) as ex:
        arqs = [a for a in ex.map(um, nomes) if a]
    fontes = [rasterio.open(a) for a in arqs]
    m, t = merge(fontes, nodata=0)
    w, h = COL * REGIAO // passo + 1, LIN * REGIAO // passo + 1
    z = np.zeros((h, w), "f4")
    reproject(m[0], z, src_transform=t, src_crs=fontes[0].crs, dst_transform=from_origin(E0 - passo / 2, N0 + LIN * REGIAO + passo / 2, passo, passo), dst_crs=EPSG, resampling=Resampling.average if passo > 128 else Resampling.bilinear)
    return z


def solo(passo):
    w, h = COL * REGIAO // passo + 1, LIN * REGIAO // passo + 1
    r = np.zeros((h, w), "u1")
    for la in ("S21", "S24", "S18"):
        for lo in ("W042", "W039"):
            try:
                with rasterio.open(SOLO.format(la, lo)) as f:
                    d = np.zeros((h, w), "u1")
                    # lê o overview mais perto do passo; o arquivo cheio tem 36 mil pixels de lado
                    k = max(1, int(passo / 10 / 1.6))
                    a = f.read(1, out_shape=(f.height // k, f.width // k), resampling=Resampling.nearest)
                    reproject(a, d, src_transform=f.transform * f.transform.scale(f.width / a.shape[1], f.height / a.shape[0]), src_crs=f.crs, dst_transform=from_origin(E0 - passo / 2, N0 + LIN * REGIAO + passo / 2, passo, passo), dst_crs=EPSG, resampling=Resampling.mode)
                    r = np.where(r == 0, d, r)
            except rasterio.errors.RasterioIOError as e:
                print("sem solo", la, lo, str(e)[:80])
    tab = np.zeros(256, "u1")
    for k, v in CLASSE.items():
        tab[k] = v
    return tab[r]


def gravar(arq, z, c, esc):
    """z em passos de `esc` m, guardado como diferença do vizinho (planar baixo/alto). Classe vai de 4 em 4 bits."""
    q = np.round(z / esc).astype("i4")
    d = np.diff(q, axis=1, prepend=0)
    d[:, 0] = np.diff(q[:, 0], prepend=0)
    u = d.astype("i2").view("u2").ravel()
    k = c.ravel()
    if len(k) % 2:
        k = np.r_[k, 0]
    cab = np.array([z.shape[1], z.shape[0], round(esc * 100), 0], "<u2").tobytes()
    arq.parent.mkdir(parents=True, exist_ok=True)
    arq.write_bytes(gzip.compress(cab + (u & 255).astype("u1").tobytes() + (u >> 8).astype("u1").tobytes() + (k[::2] | k[1::2] << 4).astype("u1").tobytes(), 9, mtime=0))
    return arq.stat().st_size


def horizonte():
    z, c = relevo(512), solo(512)
    z[(c == 0) & (z < 3)] = 0
    print("distante.bin", z.shape, gravar(SAIDA / "distante.bin", z, c, 3) // 1024, "KB, pico", z.max())
    z, c = relevo(128), solo(128)
    z[(c == 0) & (z < 3)] = 0
    z = nd.gaussian_filter(z, .6)
    idx = json.loads((SAIDA / "indice.json").read_text())["b"]
    usa = set()
    for y, faixas in idx.items():                   # só região a menos de 13 km de onde dá pra dirigir
        for x0, n in zip(faixas[::2], faixas[1::2]):
            for x in (x0, x0 + n):
                for dx in (-13, 0, 13):
                    for dy in (-13, 0, 13):
                        usa.add(((x + dx) * 1024 // REGIAO, (int(y) + dy) * 1024 // REGIAO))
    n, t, k = REGIAO // 128, 0, 0
    for tx, ty in sorted(usa):
        i, j = (tx - 13) * n, (464 + LIN - 1 - ty) * n
        if i < 0 or j < 0 or i + n >= z.shape[1] or j + n >= z.shape[0]:
            continue
        a, b = z[j:j + n + 1, i:i + n + 1], c[j:j + n + 1, i:i + n + 1]
        if a.max() < 1 and not b.any():
            continue
        t += gravar(SAIDA / "longe" / f"{tx}_{ty}.bin", a, b, 1)
        k += 1
    print("longe/", k, "regiões", t // 1024, "KB")


PASSO = 5   # metro por unidade no atlas


def linha(p):
    """Contorno em diferenças: metade do JSON some."""
    q = np.round(np.c_[p[:, 0] - ORIGEM_E, ORIGEM_N - p[:, 1]] / PASSO).astype(int)
    q = q[np.r_[True, np.any(np.diff(q, axis=0) != 0, axis=1)]]
    return np.r_[q[:1], np.diff(q, axis=0)].ravel().tolist() if len(q) > 1 else None


def partes(g, tipo="LineString"):
    return [q for q in shapely.get_parts(shapely.get_parts(g)) if q.geom_type == tipo and not q.is_empty]


def malha_viaria(ar):
    """Grafo das vias que importam (BR até coletora) + os atalhos locais que ligam um pedaço no outro."""
    viz = collections.defaultdict(list)
    for i, a in enumerate(ar):
        if len(a["p"]) > 1:
            viz[a["a"]].append((a["b"], i)); viz[a["b"]].append((a["a"], i))
    usa = {i for i, a in enumerate(ar) if a["c"] <= 3 and len(a["p"]) > 1}

    def pedacos():
        pai = {}

        def acha(x):
            while pai.setdefault(x, x) != x:
                pai[x] = pai[pai[x]]; x = pai[x]
            return x
        for i in usa:
            pai[acha(ar[i]["a"])] = acha(ar[i]["b"])
        t = collections.Counter()
        for i in usa:
            t[acha(ar[i]["a"])] += ar[i]["s"][-1]
        return acha, t
    acha, t = pedacos()
    maior = t.most_common(1)[0][0]
    # de dentro do maior pedaço pra fora: cada ilha de avenida grande o bastante puxa o caminho dela
    dist, veio, fila = {}, {}, []
    for n in viz:
        if any(i in usa for _, i in viz[n]) and acha(n) == maior:
            dist[n] = 0; fila.append((0, n))
    heapq.heapify(fila)
    while fila:
        d, n = heapq.heappop(fila)
        if d > dist[n]:
            continue
        for m, i in viz[n]:
            q = d + ar[i]["s"][-1] * (.02 if i in usa else 1)
            if q < dist.get(m, 1e18):
                dist[m] = q; veio[m] = (n, i); heapq.heappush(fila, (q, m))
    melhor = {}
    for n in dist:
        if any(i in usa for _, i in viz[n]):
            k = acha(n)
            if k != maior and t[k] > 700 and dist[n] < melhor.get(k, (1e18,))[0]:
                melhor[k] = (dist[n], n)
    for _, n in melhor.values():
        while n in veio:
            n, i = veio[n]; usa.add(i)
    fora = {acha(ar[i]["a"]) for i in usa if ar[i]["c"] <= 3 and acha(ar[i]["a"]) != maior and acha(ar[i]["a"]) not in melhor}
    usa = {i for i in usa if ar[i]["c"] > 3 or acha(ar[i]["a"]) not in fora}
    # nó de passagem vira só um ponto da linha
    grau = collections.Counter()
    for i in usa:
        grau[ar[i]["a"]] += 1; grau[ar[i]["b"]] += 1
    par = collections.defaultdict(list)
    for i in usa:
        par[ar[i]["a"]].append(i); par[ar[i]["b"]].append(i)

    def igual(x, y, n):
        if (x["c"], x["mao"], x["ref"]) != (y["c"], y["mao"], y["ref"]):
            return False
        return not x["mao"] or (x["b"] == n) == (y["a"] == n)
    passa = {n for n, g in grau.items() if g == 2 and len(set(par[n])) == 2 and igual(ar[par[n][0]], ar[par[n][1]], n)}
    feitas, sai = set(), []
    for i in sorted(usa):
        if i in feitas or (ar[i]["a"] in passa and ar[i]["b"] in passa):
            continue
        a = ar[i]
        n0 = a["a"] if a["a"] not in passa else a["b"]
        n, p, q = n0, [], i
        while True:
            feitas.add(q)
            x = ar[q]
            vai = x["a"] == n
            p.append(x["p"] if vai else x["p"][::-1])
            n = x["b"] if vai else x["a"]
            if n not in passa:
                break
            q = next((k for k in par[n] if k not in feitas), None)
            if q is None:
                break
        p = np.concatenate(p)
        dir_ok = not a["mao"] or a["a"] == n0
        sai.append((n0, n, p) if dir_ok else (n, n0, p[::-1]))
        sai[-1] += (a["c"], a["mao"], a["ref"] if a["c"] <= 2 else "")
    return sai


def mapa():
    d = pickle.load(open(CACHE / "osm.pkl", "rb"))
    terra = pickle.load(open(CACHE / "terra.pkl", "rb"))[0]
    aneis = [linha(np.array(g.exterior.coords)) for g in partes(shapely.simplify(terra, 30), "Polygon") if g.area > 15000]
    agua = [shapely.Polygon(a[1]).buffer(0) for a in d["areas"] if a[0] == ("natural", "water") and len(a[1]) > 3]
    agua = unary_union([a for a in agua if a.area > 30000]).buffer(15).buffer(-15)
    lagos = [linha(np.array(g.exterior.coords)) for g in partes(shapely.simplify(agua, 30), "Polygon") if g.area > 150000]

    vias = malha_viaria(pickle.load(open(CACHE / "vias.pkl", "rb")))
    nos, refs, ar, coord = {}, [""], [], []
    for a, b, p, c, mao, ref in vias:
        g = shapely.simplify(shapely.LineString(p), (9, 9, 10, 10, 10, 10, 10)[c])
        q = np.round(np.c_[np.array(g.coords)[:, 0] - ORIGEM_E, ORIGEM_N - np.array(g.coords)[:, 1]] / PASSO).astype(int)
        for n, k in ((a, 0), (b, -1)):
            if n not in nos:
                nos[n] = len(nos); coord.append(q[k])
        ref = ref.split(";")[0].strip()
        if ref not in refs:
            refs.append(ref)
        m = np.diff(q, axis=0)[:-1].ravel().tolist()    # o último ponto é o próprio nó de chegada
        ar += [nos[a], nos[b], c | (8 if mao else 0), refs.index(ref), round(float(np.hypot(*np.diff(p, axis=0).T).sum())), len(m) // 2, *m]
    malha = json.loads(baixar(IBGE + "v3/malhas/estados/32?formato=application/vnd.geo+json&qualidade=intermediaria&intrarregiao=municipio", CACHE / "ibge_es.json").read_text())
    nomes = {str(m["id"]): m["nome"] for m in json.loads(baixar(IBGE + "v1/localidades/estados/32/municipios", CACHE / "munic.json").read_text())}
    mun = [(nomes[f["properties"]["codarea"]], transform(lambda x, y, z=None: _ida.transform(x, y), shapely.geometry.shape(f["geometry"])).buffer(0)) for f in malha["features"]]
    arv = shapely.STRtree([m[1] for m in mun])
    ordem = {"city": 0, "town": 1, "village": 2, "borough": 3, "suburb": 3, "quarter": 3, "neighbourhood": 4, "hamlet": 5}
    lug, cid = [], []
    for _, x, y, t in d["pontos"]:
        tipo, nome = ordem.get(t.get("place")), t.get("name")
        if tipo is None or not nome:
            continue
        i = int(arv.nearest(shapely.Point(x, y)))
        if shapely.distance(mun[i][1], shapely.Point(x, y)) > 4000:
            continue                                 # já é Bahia ou Rio
        if mun[i][0] not in cid:
            cid.append(mun[i][0])
        lug.append([nome, round((x - ORIGEM_E) / PASSO), round((ORIGEM_N - y) / PASSO), cid.index(mun[i][0]), tipo])
    linhas = unary_union([shapely.boundary(m[1]) for m in mun if m[0] in cid])
    linhas = linhas if linhas.geom_type == "LineString" else linemerge(linhas)
    divisas = [linha(np.array(shapely.simplify(g, 120).coords)) for g in partes(linhas) if g.length > 2000]
    s = json.dumps({"passo": PASSO, "terra": aneis, "agua": lagos, "nos": np.array(coord).ravel().tolist(), "refs": refs, "vias": ar, "divisas": divisas, "cidades": cid, "lugares": lug}, ensure_ascii=False, separators=(",", ":"))
    (SAIDA / "atlas.json").write_text(s)
    print("atlas.json", len(s) // 1024, "KB cru,", len(gzip.compress(s.encode())) // 1024, "KB gz;", len(aneis), "terra", len(lagos), "lagos", len(vias), "vias", len(nos), "nós", len(lug), "lugares", len(cid), "cidades", refs[:20])


if __name__ == "__main__":
    quer = sys.argv[1:] or ["horizonte", "mapa"]
    for q in quer:
        globals()[q]()
# RNCWEB
