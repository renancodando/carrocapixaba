// Traça as corridas em cima da rede viária que o jogo carrega e grava em publico/mapa/corridas.
// node ferramentas/mapa/circuitos.mjs
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { abrir, alturas, vias, BLOCO, ORIGEM } from '../../fonte/mundo/formato.js';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url)), PASTA = `${RAIZ}publico/mapa/b/`;
const VEL = [95, 80, 68, 55, 42, 22, 14], GRADE = 128;

/** Lê todos os blocos e devolve arestas em metro no eixo do jogo. */
export function grafo() {
  const g = { arestas: [], nos: new Map(), contra: new Map(), grade: new Map(), chao: new Map() };
  for (const f of readdirSync(PASTA)) {
    const b = abrir(new Uint8Array(gunzipSync(readFileSync(PASTA + f))).buffer), ox = b.bx * BLOCO - ORIGEM[0], oz = ORIGEM[1] - (b.by + 1) * BLOCO;
    g.chao.set(`${b.bx}_${b.by}`, { s: b.s, ox, oz });
    for (const v of vias(b)) {
      if (v.classe > 5) continue;
      const p = new Float64Array(v.p.length), e = { v, L: v.L, i: g.arestas.length };
      for (let i = 0; i < p.length; i += 2) { p[i] = v.p[i] + ox; p[i + 1] = v.p[i + 1] + oz; }
      e.p = p;
      g.arestas.push(e);
      for (const [n, s] of [[v.a, 1], [v.b, -1]]) { const m = s < 0 && v.mao ? g.contra : g.nos; if (!m.has(n)) m.set(n, []); m.get(n).push([e, s]); }
      for (let i = 0; i < p.length; i += 2) { const k = `${Math.floor(p[i] / GRADE)},${Math.floor(p[i + 1] / GRADE)}`; let l = g.grade.get(k); if (!l) g.grade.set(k, (l = new Set())); l.add(e); }
    }
  }
  return g;
}

function altura(g, x, z) {
  const bx = Math.floor((x + ORIGEM[0]) / BLOCO), by = Math.floor((ORIGEM[1] - z) / BLOCO), b = g.chao.get(`${bx}_${by}`);
  if (!b) return 0;
  const H = (b.H ??= alturas(b.s)), i = Math.min(127.999, Math.max(0, (x - b.ox) / 8)), j = Math.min(127.999, Math.max(0, (z - b.oz) / 8)), a = i | 0, c = j | 0, u = i - a, w = j - c, k = c * 129 + a;
  return (H[k] * (1 - u) + H[k + 1] * u) * (1 - w) + (H[k + 129] * (1 - u) + H[k + 130] * u) * w;
}

/** Arestas que passam perto do ponto (avenida de duas pistas tem duas, qualquer uma serve). A primeira é a mais próxima. */
function grudar(g, [e, n, op = {}]) {
  const x = e - ORIGEM[0], z = ORIGEM[1] - n, ci = Math.floor(x / GRADE), cj = Math.floor(z / GRADE), raio = op.r ?? 45, l = [];
  const nome = op.rua && new RegExp(op.rua, 'i'), todas = new Set();
  for (let j = cj - 3; j <= cj + 3; j++) for (let i = ci - 3; i <= ci + 3; i++) for (const a of g.grade.get(`${i},${j}`) ?? []) todas.add(a);
  for (const a of todas) {
    if (nome && !nome.test(a.v.nome ?? '')) continue;
    let s = 0, m = 1e9, r = null;
    for (let k = 0; k < a.p.length - 2; k += 2) {
      const sx = a.p[k + 2] - a.p[k], sz = a.p[k + 3] - a.p[k + 1], L = Math.hypot(sx, sz) || 1e-6, t = Math.min(1, Math.max(0, ((x - a.p[k]) * sx + (z - a.p[k + 1]) * sz) / L / L)), d = Math.hypot(a.p[k] + sx * t - x, a.p[k + 1] + sz * t - z);
      if (d < m) { m = d; r = { a, s: s + t * L, d: d + (a.v.classe > 4 ? 12 : 0), x: a.p[k] + sx * t, z: a.p[k + 1] + sz * t }; }
      s += L;
    }
    l.push(r);
  }
  if (!l.length) throw new Error(`nada perto de ${e},${n}${op.rua ? ` com nome ${op.rua}` : ''}`);
  l.sort((p, q) => p.d - q.d);
  return l.filter((q) => q.d < Math.max(raio, l[0].d + 1));
}

const rumo = (a, s, ini) => { const p = a.p, n = p.length, i = (s > 0) === ini ? 0 : n - 2, j = i ? n - 4 : 2, d = [p[j] - p[i], p[j + 1] - p[i + 1]], l = Math.hypot(...d) || 1, k = ini ? 1 : -1; return [(d[0] / l) * k, (d[1] / l) * k]; };

/** Dijkstra em camadas: estado = (qtos pontos já passou, aresta, sentido). Assim ele não entra num beco só pq o beco era perto do ponto. */
function caminho(g, de, sentidos, camadas, op) {
  const N = g.arestas.length * 2, custo = new Map(), veio = new Map(), fila = [], C = camadas.map((l) => new Map(l.map((q) => [q.a.i, q]))), n = C.length;
  const poe = (c, k) => { let i = fila.length; fila.push([c, k]); while (i) { const p = (i - 1) >> 1; if (fila[p][0] <= c) break; [fila[p], fila[i]] = [fila[i], fila[p]]; i = p; } };
  const tira = () => { const r = fila[0], u = fila.pop(); if (fila.length) { fila[0] = u; let i = 0; for (;;) { let m = i; for (const q of [i * 2 + 1, i * 2 + 2]) if (q < fila.length && fila[q][0] < fila[m][0]) m = q; if (m === i) break; [fila[m], fila[i]] = [fila[i], fila[m]]; i = m; } } return r; };
  const tempo = (a) => (a.L / VEL[a.v.classe]) * 3.6 * (a.v.piso === 4 || a.v.piso === 5 ? (op.terra ? 0.7 : 4) : 1) * (op.evita?.test(a.v.nome ?? '') ? 25 : 1) * (op.prefere?.test(a.v.nome ?? '') ? 0.35 : 1) * (a.v.meia < 2.7 && a.L > 25 ? 4 : 1); // beco não é lugar de corrida
  const chega = (c, k, de) => { if (c < (custo.get(k) ?? 1e12)) { custo.set(k, c); if (de != null) veio.set(k, de); poe(c, k); } };
  for (const s of sentidos) chega(tempo(de.a), de.a.i * 2 + (s > 0 ? 1 : 0));
  while (fila.length) {
    const [c, k] = tira();
    if (c > custo.get(k)) continue;
    let cam = Math.floor(k / N);
    const r = k % N, a = g.arestas[r >> 1], s = r & 1 ? 1 : -1, q = C[cam].get(a.i);
    if (q && !(cam === 0 && !veio.has(k)) && (!q.lado || q.lado === s)) {
      if (cam === n - 1) {
        const l = [];
        for (let x = k; x != null; x = veio.get(x)) { const e = g.arestas[(x % N) >> 1], d = x & 1 ? 1 : -1; if (l[0]?.[0] !== e) l.unshift([e, d]); }
        return { fim: q, passos: l.map(([e, d], i) => [e, d, i ? (d > 0 ? 0 : e.L) : de.s, i === l.length - 1 ? q.s : d > 0 ? e.L : 0]) };
      }
      chega(c, k + N, k);
      continue;
    }
    const da = rumo(a, s, false);
    const no = s > 0 ? a.v.b : a.v.a, saidas = g.nos.get(no) ?? [];
    for (const [e, d] of op.fechada ? saidas.concat(g.contra.get(no) ?? []) : saidas) {
      if (e === a) continue;
      const db = rumo(e, d, true), reto = da[0] * db[0] + da[1] * db[1];
      if (reto < -0.86) continue;
      chega(c + tempo(e) * (d < 0 && e.v.mao ? 2.6 : 1) + (reto < 0.5 ? 5 : reto < 0.85 ? 1.5 : 0), cam * N + e.i * 2 + (d > 0 ? 1 : 0), k);
    }
  }
  let m = 0;
  for (const k of custo.keys()) m = Math.max(m, Math.floor(k / N));
  throw new Error(`sem caminho: parou no ponto ${m + 1}`);
}

/** Costura os pontos do percurso e devolve a linha do meio com largura, altura e piso. */
export function tracar(g, t) {
  const op = { terra: t.terra, fechada: !t.transito && !t.fuga, // rua interditada: placa de mão não manda em ninguém
    evita: t.evita && new RegExp(t.evita, 'i'), prefere: t.prefere && new RegExp(t.prefere, 'i') }, P = t.pontos.map((p) => grudar(g, p));
  let de = P[0][0], sentidos = [1, -1].filter((s) => !(de.a.v.mao && s < 0));
  if (t.rumo != null) {
    const a = (t.rumo * Math.PI) / 180, d = [Math.sin(a), -Math.cos(a)], op = P[0].flatMap((q) => [1, -1].filter((s) => !(q.a.v.mao && s < 0)).map((s) => { const u = rumo(q.a, s, true); return [u[0] * d[0] + u[1] * d[1], q, s]; }));
    const b = op.filter((q) => q[0] > 0.6).sort((p, q) => p[1].d - q[1].d)[0] ?? op.sort((p, q) => q[0] - p[0])[0];
    de = b[1]; sentidos = [b[2]];
  }
  const alvos = t.voltas ? [...P.slice(1), [{ ...de, lado: sentidos.length === 1 ? sentidos[0] : 0 }]] : P.slice(1), partes = caminho(g, de, sentidos, alvos, op).passos, marcos = P.map((l) => l[0]);
  const pts = [], passos = [];
  let terra = 0;
  for (const [a, s, s0, s1] of partes) {
    const L = Math.abs(s1 - s0);
    if (L < 0.01) continue;
    passos.push({ v: a.v, L, s, a });
    if (a.v.piso === 4 || a.v.piso === 5) terra += L;
    const n = Math.max(1, Math.ceil(L / 5)), c = a.v.c;
    for (let i = 0; i <= n; i++) {
      const q = s0 + ((s1 - s0) * i) / n;
      let k = 0;
      while (k < c.length - 2 && c[k + 1] < q) k++;
      const f = (q - c[k]) / (c[k + 1] - c[k] || 1), x = a.p[k * 2] + (a.p[k * 2 + 2] - a.p[k * 2]) * f, z = a.p[k * 2 + 1] + (a.p[k * 2 + 3] - a.p[k * 2 + 1]) * f, u = pts.at(-1);
      if (u && Math.hypot(u.x - x, u.z - z) < 1.2) continue;
      pts.push({ x, z, y: a.v.ponte ? a.v.z[k] + (a.v.z[k + 1] - a.v.z[k]) * f : altura(g, x, z), meia: a.v.meia, piso: a.v.piso, ponte: a.v.ponte ? 1 : 0, vmax: a.v.vmax, nome: a.v.nome, mao: a.v.mao });
    }
  }
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  return { pts, passos, L, terra, marcos, contra: 0 };
}

/** Linha ideal = a que menos dobra: abre, encosta no miolo da curva e abre de novo. Régua flexível presa entre as guias. */
function linhaIdeal(p, fechado) {
  const n = p.length, e = new Float64Array(n), v = (i) => (fechado ? ((i % n) + n) % n : Math.min(n - 1, Math.max(0, i)));
  const N = p.map((_, i) => { const a = p[v(i - 1)], b = p[v(i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; });
  // rua que estreita de repente: já entra apertado uns metros antes, senão o carro acha a guia no susto
  const cru = p.map((q) => Math.max(0.05, q.meia - 1.3)), lim = cru.map((_, i) => Math.min(...[-2, -1, 0, 1, 2].map((k) => cru[v(i + k)] + Math.abs(k) * 0.45)));
  const X = new Float64Array(n), Z = new Float64Array(n);
  for (let i = 0; i < n; i++) { X[i] = p[i].x; Z[i] = p[i].z; }
  const curta = 0.12; // um tiquinho de caminho mais curto, senão ele passeia na reta
  for (const [q, voltas] of [[10, 260], [6, 260], [4, 260], [2, 320], [1, 420]]) for (let w = 0; w < voltas; w++) for (let k = 0; k < n; k++) {
    const i = w & 1 ? n - 1 - k : k, a = v(i - q), b = v(i + q), c = v(i - 2 * q), d = v(i + 2 * q);
    if (a === i || b === i) continue;
    const ax = (4 * (X[a] + X[b]) - X[c] - X[d]) / 6, az = (4 * (Z[a] + Z[b]) - Z[c] - Z[d]) / 6, mx = ax * (1 - curta) + ((X[a] + X[b]) / 2) * curta, mz = az * (1 - curta) + ((Z[a] + Z[b]) / 2) * curta;
    const alvo = (mx - p[i].x) * N[i][0] + (mz - p[i].z) * N[i][1];
    e[i] += (Math.min(lim[i], Math.max(-lim[i], alvo)) - e[i]) * 0.7;
    X[i] = p[i].x + N[i][0] * e[i]; Z[i] = p[i].z + N[i][1] * e[i];
  }
  return e;
}

/** Curva fechada ganha marcador de alinhamento (aquela placa amarela de seta) do lado de fora. */
function marcadores(g, p, fechado) {
  const n = p.length, v = (i) => (fechado ? ((i % n) + n) % n : Math.min(n - 1, Math.max(0, i))), rumo = (i) => { const a = p[v(i)], b = p[v(i + 1)]; return Math.atan2(b.x - a.x, b.z - a.z); }, dif = (a, b) => ((((b - a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI, l = [];
  const giro = p.map((_, i) => dif(rumo(i - 3), rumo(i + 2)));
  for (let i = 3; i < n - 3; i++) {
    const q = Math.abs(giro[i]);
    if (q < 0.5 || [-3, -2, -1, 1, 2, 3].some((k) => Math.abs(giro[v(i + k)]) > q + (k < 0 ? 0 : 1e-6))) continue;
    if (l.length && i - l.at(-1).i < 6) continue;
    const a = rumo(i - 3), dx = Math.sin(a), dz = Math.cos(a), lado = giro[i] > 0 ? 1 : -1, c = p[i], fora = c.meia + 2.2, px = -dz, pz = dx; // px,pz = direita de quem vem
    for (const k of [-1, 0, 1]) {
      const x = c.x + dx * fora + px * (k * 2.6 + lado * 0.6), z = c.z + dz * fora + pz * (k * 2.6 + lado * 0.6);
      l.push({ i, x, z, y: Math.max(altura(g, x, z), c.ponte ? c.y : -9), giro: a + Math.PI, lado });
    }
  }
  return l.map((q) => [q.x, q.y, q.z, q.giro, q.lado].map((w) => +w.toFixed(2)));
}

/** Boca de rua fechada com cone: em circuito ninguém entra nem sai. */
function cones(g, p, passos) {
  if (!g.pontas) { g.pontas = new Map(); for (const a of g.arestas) for (const [n, s] of [[a.v.a, 1], [a.v.b, -1]]) { if (!g.pontas.has(n)) g.pontas.set(n, []); g.pontas.get(n).push([a, s]); } }
  const meu = new Set(passos.map((q) => q.a)), feitas = new Set(), l = [], CEL = 24, gr = new Map();
  p.forEach((q, i) => { const k = `${Math.floor(q.x / CEL)},${Math.floor(q.z / CEL)}`; if (!gr.has(k)) gr.set(k, []); gr.get(k).push(i); });
  const naPista = (x, z, f) => { const a = Math.floor(x / CEL), b = Math.floor(z / CEL); for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) for (const q of gr.get(`${i},${j}`) ?? []) if (Math.hypot(p[q].x - x, p[q].z - z) < p[q].meia + f) return true; return false; };
  for (const { a, s } of passos) for (const [b, sb] of g.pontas.get(s > 0 ? a.v.b : a.v.a) ?? []) {
    if (meu.has(b) || feitas.has(b) || b.v.classe > 5) continue;
    let d = a.v.meia + 2.4, q = null;
    // avança até a boca sair de cima da pista
    for (; d < Math.min(b.L, 40); d += 1.5) {
      const alvo = sb > 0 ? d : b.L - d, c = b.v.c;
      let k = 0;
      while (k < c.length - 2 && c[k + 1] < alvo) k++;
      const f = (alvo - c[k]) / (c[k + 1] - c[k] || 1), x = b.p[k * 2] + (b.p[k * 2 + 2] - b.p[k * 2]) * f, z = b.p[k * 2 + 1] + (b.p[k * 2 + 3] - b.p[k * 2 + 1]) * f, dx = b.p[k * 2 + 2] - b.p[k * 2], dz = b.p[k * 2 + 3] - b.p[k * 2 + 1], h = Math.hypot(dx, dz) || 1;
      if (!naPista(x, z, 1.2)) { q = [x, z, -dz / h, dx / h]; break; }
    }
    if (!q) continue;
    feitas.add(b);
    const n = Math.max(2, Math.round((b.v.meia * 2) / 1.6));
    for (let i = 0; i <= n; i++) { const w = -b.v.meia + (i / n) * b.v.meia * 2, x = q[0] + q[2] * w, z = q[1] + q[3] * w; if (!naPista(x, z, 0.35)) l.push(+x.toFixed(1), +altura(g, x, z).toFixed(1), +z.toFixed(1)); }
  }
  return l;
}

const dm = (l, k) => { let a = 0; return l.map((q) => { const v = Math.round(q * k), d = v - a; a = v; return d; }); };

export function gravar(g, t, pasta) {
  const r = tracar(g, t), p = r.pts, fechado = !!t.voltas;
  if (fechado && Math.hypot(p[0].x - p.at(-1).x, p[0].z - p.at(-1).z) < 3) p.pop();
  const e = linhaIdeal(p, fechado), d = { id: t.id, fechado, x: dm(p.map((q) => q.x), 10), z: dm(p.map((q) => q.z), 10), y: dm(p.map((q) => q.y), 10), m: dm(p.map((q) => q.meia), 10), e: dm([...e], 100), p: p.map((q) => q.piso), c: marcadores(g, p, fechado), k: fechado && !t.transito ? cones(g, p, r.passos) : [] };
  writeFileSync(`${pasta}${t.id}.json`, JSON.stringify(d));
  const passo = Math.max(1, Math.floor(p.length / 90)), traco = p.filter((_, i) => i % passo === 0 || i === p.length - 1).flatMap((q) => [Math.round(q.x), Math.round(q.z)]), ruas = [...r.passos.reduce((m, q) => m.set(q.v.nome, (m.get(q.v.nome) ?? 0) + q.L), new Map())].filter(([n]) => n).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n), a = p[0], b = p[2];
  const { id, serie, nome, cidade, texto, classe, pede, premio, transito, rivais, voltas, terra, fuga } = t;
  return { id, serie, nome, cidade, texto, classe, pede, premio, transito, rivais, voltas, terra, fuga, km: +(r.L / 1000).toFixed(2), chao: +(r.terra / r.L).toFixed(2), ruas, inicio: [Math.round(a.x), Math.round(a.z), +Math.atan2(b.x - a.x, b.z - a.z).toFixed(3)], traco };
}

/** Segunda passada, com a rua já montada igual no jogo: altura de verdade em cada ponto e onde tem lombada no caminho ([s em dm, meio comprimento em dm]). */
async function assentar(id, pasta) {
  const [{ MundoSeco }, { Percurso }, { T }] = await Promise.all([import('../ensaio.mjs'), import('../../fonte/jogo/percurso.js'), import('../../fonte/mundo/malha_vias.js')]);
  const d = JSON.parse(readFileSync(`${pasta}${id}.json`)), P = new Percurso(d), m = new MundoSeco(), O = {}, S = {}, l = [], perto = async (s) => { P.em(Math.min(s, P.L), 0, O); for (const [i, j] of [[0, 0], [40, 0], [-40, 0], [0, 40], [0, -40]]) await m.carregar(O.x + i, O.z + j); };
  const y = [...P.y], pisa = (s) => { P.em(s, null, O); S.tipo = 255; return m.chao(O.x, O.z, O.y + 3, S) && S.tipo !== 255; };
  let ini = null;
  for (let i = 0; i < P.n; i++) { if (i % 4 === 0) await perto(P.s[i]); if (pisa(P.s[i]) && Math.abs(S.y - y[i]) < 2.5) y[i] = S.y; }
  for (let s = 0; s < P.L; s += 0.3) {
    const sobe = pisa(s) && S.tipo === T.lomba;
    if (sobe) ini ??= s;
    else if (ini != null) { if (s - ini > 0.8) l.push([Math.round((s + ini) * 5), Math.round((s - ini) * 5)]); ini = null; }
  }
  writeFileSync(`${pasta}${id}.json`, JSON.stringify({ ...d, y: dm(y, 10), l }));
  return l.length;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { PERCURSOS, SERIES } = await import('./percursos.mjs'), g = grafo(), pasta = `${RAIZ}publico/mapa/corridas/`;
  rmSync(pasta, { recursive: true, force: true });
  mkdirSync(pasta, { recursive: true });
  const l = PERCURSOS.map((t) => { const r = gravar(g, t, pasta); console.log(t.id.padEnd(12), r.km, 'km', r.ruas.join(', ')); return r; });
  writeFileSync(`${RAIZ}publico/mapa/corridas.json`, JSON.stringify({ series: SERIES, corridas: l }));
  for (const t of PERCURSOS) console.log(t.id.padEnd(12), await assentar(t.id, pasta), 'lombadas');
}
// RNCWEB
