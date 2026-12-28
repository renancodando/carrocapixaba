/*
 * Gente. Não tem foto nem scan: o corpo é uma conta (elipsoide e cápsula fundidos), a roupa é outra conta por cima, e a malha sai do encontro das duas.
 * uso: node ferramentas/modelos/gente.mjs [saida.bin]
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const saida = process.argv[2] ?? new URL('../../publico/modelos/gente.bin', import.meta.url).pathname;
const M = { pele: 0, cima: 1, baixo: 2, cabelo: 3, pe: 4, extra: 5 }, CEL = 0.0075, ABRE = (28 * Math.PI) / 180;
const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* ---- formas. x já chega positivo: o corpo é espelhado ---- */
const elip = (c, r, k = 0.03) => ({ k, f: (x, y, z) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], q = Math.hypot(a, b, d), g = Math.hypot(a / r[0], b / r[1], d / r[2]); return g < 1e-9 ? -Math.min(...r) : (q * (q - 1)) / g; } });
const caps = (a, b, ra, rb, k = 0.03, ch = 1) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = (b[2] - a[2]) / ch, L = dx * dx + dy * dy + dz * dz;
  return { k, f: (x, y, z) => { const px = x - a[0], py = y - a[1], pz = (z - a[2]) / ch, t = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / L)); return (Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - ra - (rb - ra) * t) * Math.min(1, ch * 1.1); } };
};
/** saia: tronco de cone oval, com a barra mais aberta na frente e atrás */
const cone = (y0, y1, a, b, k = 0.02) => ({ k, f: (x, y, z) => { const t = Math.min(1, Math.max(0, (y0 - y) / (y0 - y1))), u = t ** 0.8, rx = a[0] + (b[0] - a[0]) * u, rz = a[1] + (b[1] - a[1]) * u; return Math.max((Math.hypot(x / rx, z / rz) - 1) * Math.min(rx, rz) * 0.92, y1 - y, y - y0 - 0.02); } });
const corta = (n, d) => { const l = Math.hypot(...n); return { corta: true, f: (x, y, z) => (x * n[0] + y * n[1] + z * n[2] - d) / l }; };
const tira = (o, k = 0.012) => ({ ...o, tira: true, k });
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / (k || 1); return Math.min(a, b) - h * h * k * 0.25; };
const medir = (l, x, y, z) => { let d = 1e3; for (const o of l) { const v = o.f(x, y, z); d = o.corta ? Math.max(d, v) : o.tira ? -smin(-d, v, o.k) : smin(d, v, o.k); } return d; };
/** corta o que passar de p no sentido de d */
const ate = (p, d) => corta(d, p[0] * d[0] + p[1] * d[1] + p[2] * d[2]);
/** a msma forma, e milímetros mais gorda: é assim que a calça veste a perna sem a coxa furar */
const veste = (l, e, k = 0.03) => ({ k, f: (x, y, z) => medir(l, x, y, z) - e });
/** tecido feito de várias partes que se fundem. cada parte tem os próprios cortes */
const doGrupo = (g, x, y, z) => { let d = 1e3; for (const p of g.p) d = smin(d, medir(p.l, x, y, z), g.k); return d; };

function montar(q) {
  const om = [q.ombro, 1.395, -0.012], s = Math.sin(ABRE), c = Math.cos(ABRE), no = (d, z = -0.012) => [om[0] + s * d, om[1] - c * d, z], B = q.braco, P = q.perna;
  const cot = no(0.29, -0.022), pul = no(0.545, 0.004), dir = [s, -c, 0];
  const g = {}, f = q.cintura, h = q.quadril;
  const tronco = [elip([0, 0.95, -0.006], [h, 0.115, 0.11]), elip([0, 1.085, 0.004 + q.barriga * 0.5], [f, 0.15, 0.098 + q.barriga]), elip([0, 1.28, -0.006], [q.peito, 0.17, 0.11 + q.barriga * 0.3], 0.05), caps([0, 1.402, -0.014], [om[0] - 0.035, 1.4, -0.014], 0.054 * B, 0.056 * B, 0.05),
    caps([om[0] - 0.07, 1.425, -0.022], [0.028, 1.49, -0.014], 0.042 * B, 0.044 * B, 0.04), elip([0.066, 0.925, -0.058], [0.08 * (h / 0.155), 0.085, 0.07], 0.05)];
  if (q.busto) tronco.push(elip([0.066, 1.262, 0.062], [0.062, 0.06, 0.044], 0.06));
  const braco = [elip([om[0] + 0.006, 1.378, -0.012], [0.055 * B, 0.07, 0.056 * B], 0.05), caps(om, cot, 0.048 * B, 0.037 * B, 0.03), elip(no(0.16, -0.006), [0.045 * B, 0.09, 0.047 * B], 0.04), caps(cot, pul, 0.038 * B, 0.025 * B, 0.03), elip(no(0.365, -0.014), [0.043 * B, 0.08, 0.041 * B], 0.04)];
  const mao = [caps(no(0.57, 0.008), no(0.63, 0.016), 0.026, 0.028, 0.025, 1.35), caps(no(0.64, 0.02), no(0.715, 0.034), 0.0165, 0.012, 0.02, 1.9), caps(no(0.585, 0.034), no(0.65, 0.062), 0.0125, 0.0095, 0.014)];
  const coxa = [caps([0.088, 0.9, 0], [0.1, 0.52, 0.01], 0.083 * P, 0.054 * P, 0.04), elip([0.095, 0.72, 0.016], [0.073 * P, 0.17, 0.078 * P], 0.04), elip([0.1, 0.502, 0.016], [0.049 * P, 0.055, 0.051 * P], 0.04), caps([0.1, 0.48, 0.004], [0.108, 0.1, -0.026], 0.049 * P, 0.031 * P, 0.03), elip([0.103, 0.36, -0.03], [0.052 * P, 0.115, 0.055 * P], 0.04)];
  const pe = [caps([0.109, 0.04, -0.052], [0.121, 0.026, 0.118], 0.033, 0.024, 0.02), caps([0.108, 0.086, -0.026], [0.118, 0.042, 0.066], 0.033, 0.025, 0.03), elip([0.12, 0.022, 0.1], [0.042, 0.02, 0.05], 0.02), corta([0, -1, 0], q.sola ? -0.016 : 0)];
  const cabeca = [elip([0, 1.645, -0.008], [0.075, 0.093, 0.095]), elip([0, 1.588, 0.028], [0.058 * q.rosto, 0.074, 0.06], 0.035), elip([0, 1.537, 0.046], [0.03 * q.rosto, 0.022, 0.029], 0.035), elip([0.032, 1.585, 0.07], [0.022, 0.018, 0.016], 0.025), tira(elip([0.031, 1.612, 0.1], [0.017, 0.011, 0.02]), 0.016),
    caps([0, 1.616, 0.084], [0, 1.584, 0.101], 0.008, 0.0125, 0.014), elip([0, 1.553, 0.074], [0.022, 0.009, 0.011], 0.016), elip([0.0755, 1.6, -0.006], [0.01, 0.029, 0.017], 0.008)];
  const pesc = [caps([0, 1.41, -0.016], [0, 1.545, 0.002], 0.054 * q.pescoco, 0.051 * q.pescoco, 0.045)];
  const pele = [{ n: 'tronco', l: [...tronco, ...pesc, ...cabeca] }, { n: 'membro', l: [...braco, ...mao] }, { n: 'perna', l: [...coxa, ...pe] }];
  g.pele = { mat: M.pele, k: 0.035, p: pele };

  /* roupa */
  const F = q.folga ?? 0.014, gl = h / 0.155, bacia = (e) => [elip([0, 0.945, -0.012], [h + F * 0.7 + e, 0.11 + e, 0.12 + e + q.barriga * 0.3], 0.03), elip([0.066, 0.925, -0.058], [0.084 * gl + e, 0.089 + e, 0.074 + e], 0.04)];
  const manga = (d) => ({ n: 'membro', l: [veste(braco, F * 0.55), caps(om, no(d, -0.014), 0.06 * B + F * 0.5, 0.062 * B + F * 0.75, 0.05), ate(no(d, 0), dir)] });
  const corpo = (barra) => [veste(tronco, F * 0.6), elip([0, 1.27, -0.004 + q.barriga * 0.3], [q.peito + F, 0.19, 0.11 + F + q.barriga * 0.6], 0.03), caps([0, 1.24, 0.002 + q.barriga * 0.4], [0, barra + 0.03, 0.002 + q.barriga * 0.4], Math.max(q.peito * 0.92, f + F), h + F + 0.008, 0.05, (0.116 + F + q.barriga) / (h + F)), bacia(0.009)[0]];
  const alca = { n: 'tronco', l: [caps([0.078, 1.345, 0.083], [0.088, 1.435, 0.03], 0.011, 0.011, 0.01), caps([0.088, 1.435, 0.03], [0.086, 1.455, -0.02], 0.011, 0.011, 0.01), caps([0.086, 1.455, -0.02], [0.075, 1.38, -0.098], 0.011, 0.011, 0.01)] };
  if (q.cima === 'camiseta') g.cima = { mat: M.cima, k: 0.045, p: [{ n: 'tronco', l: [...corpo(0.885), caps([om[0] - 0.07, 1.42, -0.022], [0.05, 1.462, -0.016], 0.044 * B + F * 0.7, 0.04 * B + F * 0.6, 0.04), corta([0, -1, 0], -0.885), corta([0, 1, 0.42], 1.462)] }, manga(q.manga ?? 0.155)] };
  else if (q.cima === 'regata') g.cima = { mat: M.cima, k: 0.012, p: [{ n: 'tronco', l: [...corpo(0.95), corta([0.3, 1, 0.42], 1.418), corta([0, -1, 0], -q.barra)] }, alca] };
  else if (q.cima === 'vestido') g.cima = { mat: M.cima, k: 0.03, p: [{ n: 'tronco', l: [veste(tronco, F * 0.6), corta([0.3, 1, 0.42], 1.418), corta([0, -1, 0], -1.0)] }, { n: 'saia', l: [cone(1.07, q.barra, [f + F, 0.1 + F], [0.222, 0.178]), ...bacia(0.002), corta([0, 1, 0], 1.085), corta([0, -1, 0], -q.barra)] }, { ...alca, l: alca.l.map((o) => ({ ...o, k: 0.004 })) }] };
  if (q.baixo) {
    const y = { short: 0.7, bermuda: 0.545, calca: 0.032 }[q.baixo], sola = [...coxa], lar = { short: 0.092, bermuda: 0.084 }[q.baixo];
    const perna = lar ? [caps([0.09, 0.91, -0.002], [0.106, y, 0.008], 0.093 * P, lar * P, 0.03)] : [caps([0.09, 0.91, -0.002], [0.102, 0.51, 0.006], 0.09 * P, 0.066 * P, 0.03), caps([0.102, 0.51, 0.006], [0.11, 0.05, -0.02], 0.066 * P, (q.boca ?? 0.058) * P, 0.03)];
    g.baixo = { mat: M.baixo, k: 0.02, p: [{ n: 'perna', l: [veste(sola, 0.009), ...bacia(0), ...perna, corta([0, -1, 0], -y), corta([0, 1, 0], 1.005)] }] };
  }
  if (q.sola === 'tenis') g.sola = { mat: M.pe, k: 0.01, p: [{ n: 'perna', l: [caps([0.109, 0.044, -0.056], [0.121, 0.032, 0.12], 0.041, 0.034, 0.02), caps([0.108, 0.075, -0.028], [0.117, 0.055, 0.06], 0.042, 0.036, 0.03), caps([0.11, 0.012, -0.062], [0.122, 0.012, 0.128], 0.041, 0.038, 0.01), corta([0, -1, 0], 0), corta([0, 1, 0], 0.108)] }] };
  else if (q.sola === 'chinelo') g.sola = { mat: M.pe, k: 0.01, p: [{ n: 'perna', l: [caps([0.111, 0.008, -0.06], [0.122, 0.008, 0.112], 0.037, 0.041, 0.01), corta([0, -1, 0], 0), corta([0, 1, 0], 0.017)] }] };

  /* cabelo: casca por cima do crânio, recortada na testa */
  const testa = corta([0, -0.56, 0.83], -0.56 * 1.692 + 0.83 * 0.074);
  let fio = null;
  if (q.cabelo === 'curto') fio = [elip([0, 1.653, -0.013], [0.0815, 0.1, 0.1005]), testa, corta([0, -1, 0.25], -1.552)];
  else if (q.cabelo === 'careca') fio = [elip([0, 1.64, -0.014], [0.0775, 0.09, 0.0975]), corta([0, 1, 0.1], 1.655), corta([0, -0.2, 1], -0.33), corta([0, -1, 0.25], -1.56)];
  else if (q.cabelo === 'longo') fio = [elip([0, 1.655, -0.016], [0.0865, 0.104, 0.104]), testa, caps([0.052, 1.65, -0.03], [0.07, 1.43, -0.052], 0.042, 0.03, 0.04), caps([0, 1.62, -0.075], [0, 1.37, -0.098], 0.05, 0.036, 0.05), corta([0, -1, 0], -1.35)];
  else if (q.cabelo === 'rabo') fio = [elip([0, 1.653, -0.014], [0.0815, 0.1, 0.101]), testa, corta([0, -1, 0.25], -1.56), elip([0, 1.69, -0.112], [0.022, 0.022, 0.022], 0.012), caps([0, 1.685, -0.13], [0, 1.47, -0.145], 0.029, 0.013, 0.02)];
  if (fio) g.cabelo = { mat: M.cabelo, k: 0.01, p: [{ n: 'tronco', l: fio }] };
  if (q.bone) g.extra = { mat: M.extra, k: 0.01, p: [{ n: 'tronco', l: [elip([0, 1.662, -0.008], [0.0875, 0.092, 0.107]), corta([0, -1, 0.06], -1.655), elip([0, 1.664, 0.112], [0.066, 0.009, 0.072], 0.008), corta([0, -1, 0], -1.65)] }] };

  return { l: Object.values(g), om, cot, pul, dir };
}

/** Superfície por "surface nets": um vértice por célula cortada, na média dos cortes. */
function malha(c) {
  const X = Math.ceil(0.56 / CEL), Y = Math.ceil(1.8 / CEL), Z = Math.ceil(0.46 / CEL), oz = -0.22, oy = -0.012, W = 2 * X + 1, campo = new Float32Array(W * Y * Z), id = (i, j, k) => (k * Y + j) * W + i;
  for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i <= X; i++) {
    let d = 1e3;
    for (const g of c.l) d = Math.min(d, doGrupo(g, i * CEL, oy + j * CEL, oz + k * CEL));
    campo[id(X + i, j, k)] = campo[id(X - i, j, k)] = d;
  }
  const vert = new Int32Array(W * Y * Z).fill(-1), pos = [], tri = [];
  for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < W - 1; i++) {
    let n = 0, sx = 0, sy = 0, sz = 0;
    const q = [];
    for (let e = 0; e < 8; e++) q.push(campo[id(i + (e & 1), j + ((e >> 1) & 1), k + (e >> 2))]);
    for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) {
      if (q[a] < 0 === q[b] < 0) continue;
      const t = q[a] / (q[a] - q[b]);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++;
    }
    if (!n) continue;
    vert[id(i, j, k)] = pos.length / 3;
    pos.push((i + sx / n - X) * CEL, oy + (j + sy / n) * CEL, oz + (k + sz / n) * CEL);
  }
  const quad = (a, b, d, e, vira) => { if (Math.min(a, b, d, e) < 0) return; if (vira) tri.push(a, d, b, a, e, d); else tri.push(a, b, d, a, d, e); };
  for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < W - 1; i++) {
    const a = campo[id(i, j, k)] < 0;
    if (a !== campo[id(i + 1, j, k)] < 0) quad(vert[id(i, j - 1, k - 1)], vert[id(i, j, k - 1)], vert[id(i, j, k)], vert[id(i, j - 1, k)], !a);
    if (a !== campo[id(i, j + 1, k)] < 0) quad(vert[id(i - 1, j, k - 1)], vert[id(i - 1, j, k)], vert[id(i, j, k)], vert[id(i, j, k - 1)], !a);
    if (a !== campo[id(i, j, k + 1)] < 0) quad(vert[id(i - 1, j - 1, k)], vert[id(i, j - 1, k)], vert[id(i, j, k)], vert[id(i - 1, j, k)], !a);
  }
  return { pos: Float32Array.from(pos), tri: Uint32Array.from(tri) };
}

/** Quanto cada junta puxa o vértice. Perna: [coxa esq, coxa dir, joelho, tornozelo]. Resto: [cintura, ombro, cotovelo, cabeça]. */
function pesos(c, g, x, y, z) {
  const a = Math.abs(x), eixo = (o) => (a - o[0]) * c.dir[0] + (y - o[1]) * c.dir[1], d = { tronco: 1, membro: 1, perna: 1, saia: 1 };
  for (const p of g.p) d[p.n] = Math.min(d[p.n], medir(p.l, a, y, z));
  const n = Object.keys(d).reduce((m, k) => (d[k] < d[m] ? k : m), 'tronco');
  if (n === 'membro' || (n === 'tronco' && y > 1.12)) {
    const braco = suave(-0.035, 0.03, d.tronco - d.membro);
    if (n === 'membro' || braco > 0.02) return [1, 1, suave(-0.05, 0.07, eixo(c.om)) * braco, suave(-0.04, 0.04, eixo(c.cot)) * braco, 0];
  }
  if (n === 'saia') { const q = suave(1.0, 0.82, y), k = suave(-0.13, 0.13, x); return [0, q * k, q * (1 - k), 0, 0]; }
  // a barra da camisa vai com a coxa igual à bermuda. parada na cintura, abria um rasgo e dava pra ver a calçada por dentro da pessoa
  if (n === 'perna' || y < 0.97) {
    const w = suave(0.985, 0.845, y) * (1 - suave(0.8, 0.9, y) * (1 - suave(0, 0.055, a)));
    return [0, x > 0 ? w : 0, x > 0 ? 0 : w, suave(0.555, 0.45, y), suave(0.125, 0.065, y)];
  }
  return [1, suave(0.97, 1.17, y), 0, 0, suave(1.455, 1.555, y)];
}

function assar(nome, q) {
  const c = montar(q), { pos, tri } = malha(c), donos = [];
  // cada triângulo tem uma roupa só: vértice da divisa vira dois
  const dono = (x, y, z) => { let m = 1e3, r = 0; c.l.forEach((g, i) => { const d = doGrupo(g, Math.abs(x), y, z); if (d < m) { m = d; r = i; } }); return r; };
  const mapa = new Map(), v = [], de = [], idx = [];
  for (let t = 0; t < tri.length; t += 3) {
    const [a, b, d] = [tri[t] * 3, tri[t + 1] * 3, tri[t + 2] * 3], g = dono((pos[a] + pos[b] + pos[d]) / 3, (pos[a + 1] + pos[b + 1] + pos[d + 1]) / 3, (pos[a + 2] + pos[b + 2] + pos[d + 2]) / 3);
    for (const i of [a, b, d]) { const k = (i / 3) * 16 + g; let j = mapa.get(k); if (j === undefined) { mapa.set(k, (j = donos.length)); donos.push(g); de.push(i / 3); } idx.push(j); }
  }
  const N = donos.length, p = new Float32Array(N * 3), nor = new Float32Array(N * 3), oc = new Float32Array(N), pe = [], E = 0.004;
  for (let i = 0; i < N; i++) {
    const [x, y, z] = [pos[de[i] * 3], pos[de[i] * 3 + 1], pos[de[i] * 3 + 2]], g = c.l[donos[i]], f = (u, w, s) => doGrupo(g, Math.abs(u), w, s), n = [f(x + E, y, z) - f(x - E, y, z), f(x, y + E, z) - f(x, y - E, z), f(x, y, z + E) - f(x, y, z - E)], l = Math.hypot(...n) || 1;
    p.set([x, y, z], i * 3); nor.set(n.map((e) => e / l), i * 3);
    let s = 0;
    for (const [h, w] of [[0.02, 0.9], [0.05, 0.6], [0.1, 0.35], [0.17, 0.2]]) { let d = 1e3; for (const o of c.l) d = Math.min(d, doGrupo(o, Math.abs(x + (n[0] / l) * h), y + (n[1] / l) * h, z + (n[2] / l) * h)); s += (Math.max(0, h - d) / h) * w; }
    oc[i] = Math.max(0.12, 1 - s * 0.62);
    pe.push(pesos(c, g, x, y, z));
  }
  // descansa o braço: modelado aberto pra axila não colar, guardado reto pra baixo
  for (let i = 0; i < N; i++) {
    const w = pe[i][0] ? pe[i][2] : 0;
    if (!w) continue;
    const s = Math.sign(p[i * 3]) || 1, a = -ABRE * w, k = Math.cos(a), e = Math.sin(a), x = p[i * 3] * s - c.om[0], y = p[i * 3 + 1] - c.om[1], nx = nor[i * 3] * s, ny = nor[i * 3 + 1];
    p[i * 3] = (c.om[0] + x * k - y * e) * s; p[i * 3 + 1] = c.om[1] + x * e + y * k; nor[i * 3] = (nx * k - ny * e) * s; nor[i * 3 + 1] = nx * e + ny * k;
  }
  const at = new Float32Array(N * 9);
  for (let i = 0; i < N; i++) at.set([nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], oc[i], pe[i][0], ...pe[i].slice(1)], i * 9);
  const niveis = [];
  let atual = Uint32Array.from(idx);
  for (const quer of [q.tris ?? 1700, 520, 150]) {
    const [r] = MeshoptSimplifier.simplifyWithAttributes(atual, p, 3, at, 9, [0.35, 0.35, 0.35, 0.06, 0.4, 0.15, 0.15, 0.15, 0.15], null, quer * 3, quer < 200 ? 0.2 : 0.05, []);
    atual = r;
    niveis.push(r);
  }
  /* 16 bytes: posição (décimo de mm), material + tipo, oclusão, normal, pesos */
  const partes = niveis.map((r) => {
    const ordem = new Map(), l = [], novo = [];
    for (const i of r) { let j = ordem.get(i); if (j === undefined) { ordem.set(i, (j = l.length)); l.push(i); } novo.push(j); }
    const b = Buffer.alloc(l.length * 16);
    l.forEach((i, n) => {
      const o = n * 16;
      for (let e = 0; e < 3; e++) { b.writeInt16LE(Math.round(p[i * 3 + e] * 10000), o + e * 2); b.writeInt8(Math.round(nor[i * 3 + e] * 127), o + 8 + e); }
      b[o + 6] = c.l[donos[i]].mat + (pe[i][0] ? 8 : 0);
      b[o + 7] = Math.round(oc[i] * 255);
      for (let e = 0; e < 4; e++) b[o + 12 + e] = Math.round(pe[i][e + 1] * 255);
    });
    return { v: b, i: Buffer.from(Uint16Array.from(novo).buffer), nv: l.length, ni: novo.length };
  });
  const reto = (o) => { const x = o[0] - c.om[0], y = o[1] - c.om[1], k = Math.cos(-ABRE), e = Math.sin(-ABRE); return [+(c.om[0] + x * k - y * e).toFixed(4), +(c.om[1] + x * e + y * k).toFixed(4), o[2]]; };
  console.log(nome.padEnd(10), 'cheia', tri.length / 3, 'níveis', partes.map((e) => `${e.ni / 3}t/${e.nv}v`).join(' '));
  return { nome, esc: q.esc, eixos: { ombro: c.om, cotovelo: reto(c.cot), pulso: reto(c.pul) }, praia: q.praia ?? 0, corre: q.corre ?? 0, partes };
}

const homem = { ombro: 0.178, peito: 0.168, cintura: 0.14, quadril: 0.155, barriga: 0, braco: 1, perna: 1, rosto: 1, pescoco: 1, cabelo: 'curto', esc: 1 }, mulher = { ombro: 0.152, peito: 0.143, cintura: 0.118, quadril: 0.163, barriga: 0, braco: 0.8, perna: 0.96, rosto: 0.93, pescoco: 0.82, busto: true, cabelo: 'longo', esc: 0.94, folga: 0.01 };
const povo = {
  rapaz: { ...homem, cima: 'camiseta', baixo: 'bermuda', sola: 'chinelo', corre: 1 },
  senhor: { ...homem, barriga: 0.034, cintura: 0.152, quadril: 0.16, cima: 'camiseta', manga: 0.17, baixo: 'calca', sola: 'tenis', cabelo: 'careca', esc: 0.985 },
  banhista: { ...homem, peito: 0.172, braco: 1.06, baixo: 'bermuda', bone: true, praia: 1, folga: 0.016 },
  moca: { ...mulher, cima: 'vestido', barra: 0.545, sola: 'chinelo' },
  jeans: { ...mulher, cima: 'camiseta', manga: 0.1, baixo: 'calca', boca: 0.05, sola: 'tenis', cabelo: 'rabo', corre: 1 },
  verao: { ...mulher, cima: 'regata', barra: 0.93, baixo: 'short', cabelo: 'rabo', praia: 1 },
};
const blocos = [], cab = {};
let onde = 0;
const guarda = (n, b, extra) => { const sobra = (4 - (b.length % 4)) % 4; cab[n] = extra ? [onde, b.length, extra] : [onde, b.length]; blocos.push(b, Buffer.alloc(sobra)); onde += b.length + sobra; };
for (const [n, q] of Object.entries(povo)) { const { partes, ...extra } = assar(n, q); partes.forEach((p, k) => { guarda(`${n}${k}v`, p.v, k ? null : extra); guarda(`${n}${k}i`, p.i); }); }
let txt = JSON.stringify(cab);
while (Buffer.byteLength(txt) % 4) txt += ' ';
const ini = Buffer.alloc(4);
ini.writeUInt32LE(Buffer.byteLength(txt));
const fim = zlib.gzipSync(Buffer.concat([ini, Buffer.from(txt), ...blocos]), { level: 9 });
fs.writeFileSync(saida, fim);
console.log(saida, (fim.length / 1024).toFixed(0), 'kB');
// RNCWEB
