/* Escultura por conta: cada forma é uma função de distância, elas se fundem e a malha sai do encontro. Gente e gado nascem daqui. RNCWEB */
import fs from 'node:fs';
import zlib from 'node:zlib';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
export const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* ---- formas. x já chega positivo: o corpo é espelhado ---- */
export const elip = (c, r, k = 0.03) => ({ k, f: (x, y, z) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], q = Math.hypot(a, b, d), g = Math.hypot(a / r[0], b / r[1], d / r[2]); return g < 1e-9 ? -Math.min(...r) : (q * (q - 1)) / g; } });
export const caps = (a, b, ra, rb, k = 0.03, ch = 1) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = (b[2] - a[2]) / ch, L = dx * dx + dy * dy + dz * dz;
  return { k, f: (x, y, z) => { const px = x - a[0], py = y - a[1], pz = (z - a[2]) / ch, t = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / L)); return (Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - ra - (rb - ra) * t) * Math.min(1, ch * 1.1); } };
};
/** saia: tronco de cone oval, com a barra mais aberta na frente e atrás */
export const cone = (y0, y1, a, b, k = 0.02) => ({ k, f: (x, y, z) => { const t = Math.min(1, Math.max(0, (y0 - y) / (y0 - y1))), u = t ** 0.8, rx = a[0] + (b[0] - a[0]) * u, rz = a[1] + (b[1] - a[1]) * u; return Math.max((Math.hypot(x / rx, z / rz) - 1) * Math.min(rx, rz) * 0.92, y1 - y, y - y0 - 0.02); } });
export const corta = (n, d) => { const l = Math.hypot(...n); return { corta: true, f: (x, y, z) => (x * n[0] + y * n[1] + z * n[2] - d) / l }; };
export const tira = (o, k = 0.012) => ({ ...o, tira: true, k });
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / (k || 1); return Math.min(a, b) - h * h * k * 0.25; };
export const medir = (l, x, y, z) => { let d = 1e3; for (const o of l) { const v = o.f(x, y, z); d = o.corta ? Math.max(d, v) : o.tira ? -smin(-d, v, o.k) : smin(d, v, o.k); } return d; };
/** corta o que passar de p no sentido de d */
export const ate = (p, d) => corta(d, p[0] * d[0] + p[1] * d[1] + p[2] * d[2]);
/** a msma forma, e milímetros mais gorda: é assim que a calça veste a perna sem a coxa furar */
export const veste = (l, e, k = 0.03) => ({ k, f: (x, y, z) => medir(l, x, y, z) - e });
/** tecido feito de várias partes que se fundem. cada parte tem os próprios cortes */
export const doGrupo = (g, x, y, z) => { let d = 1e3; for (const p of g.p) d = smin(d, medir(p.l, x, y, z), g.k); return d; };

/** Superfície por "surface nets": um vértice por célula cortada, na média dos cortes. */
function superficie(c, { x, y, z, oy, oz, cel: CEL }) {
  const X = Math.ceil(x / CEL), Y = Math.ceil(y / CEL), Z = Math.ceil(z / CEL), W = 2 * X + 1, campo = new Float32Array(W * Y * Z), id = (i, j, k) => (k * Y + j) * W + i;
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

/** Da conta pra malha cheia: superfície, de quem é cada triângulo, normal e oclusão. c.l = grupos {mat, k, p} */
export function esculpir(c, caixa, alcance = [0.02, 0.05, 0.1, 0.17]) {
  const { pos, tri } = superficie(c, caixa), donos = [];
  // cada triângulo tem uma roupa só: vértice da divisa vira dois
  const dono = (x, y, z) => { let m = 1e3, r = 0; c.l.forEach((g, i) => { const d = doGrupo(g, Math.abs(x), y, z); if (d < m) { m = d; r = i; } }); return r; };
  const mapa = new Map(), v = [], de = [], idx = [];
  for (let t = 0; t < tri.length; t += 3) {
    const [a, b, d] = [tri[t] * 3, tri[t + 1] * 3, tri[t + 2] * 3], g = dono((pos[a] + pos[b] + pos[d]) / 3, (pos[a + 1] + pos[b + 1] + pos[d + 1]) / 3, (pos[a + 2] + pos[b + 2] + pos[d + 2]) / 3);
    for (const i of [a, b, d]) { const k = (i / 3) * 16 + g; let j = mapa.get(k); if (j === undefined) { mapa.set(k, (j = donos.length)); donos.push(g); de.push(i / 3); } idx.push(j); }
  }
  const N = donos.length, p = new Float32Array(N * 3), nor = new Float32Array(N * 3), oc = new Float32Array(N), E = 0.004;
  for (let i = 0; i < N; i++) {
    const [x, y, z] = [pos[de[i] * 3], pos[de[i] * 3 + 1], pos[de[i] * 3 + 2]], g = c.l[donos[i]], f = (u, w, s) => doGrupo(g, Math.abs(u), w, s), n = [f(x + E, y, z) - f(x - E, y, z), f(x, y + E, z) - f(x, y - E, z), f(x, y, z + E) - f(x, y, z - E)], l = Math.hypot(...n) || 1;
    p.set([x, y, z], i * 3); nor.set(n.map((e) => e / l), i * 3);
    let s = 0;
    for (const [h, w] of alcance.map((q, i) => [q, [0.9, 0.6, 0.35, 0.2][i]])) { let d = 1e3; for (const o of c.l) d = Math.min(d, doGrupo(o, Math.abs(x + (n[0] / l) * h), y + (n[1] / l) * h, z + (n[2] / l) * h)); s += (Math.max(0, h - d) / h) * w; }
    oc[i] = Math.max(0.12, 1 - s * 0.62);
  }
  return { p, nor, oc, donos, idx };
}

/**
 * Malha cheia mais peso das juntas e três níveis de detalhe.
 * pesos(c, grupo, x, y, z) = [tipo, junta 1..4], depois(p, nor, pe) mexe na pose antes de guardar.
 */
export function assar(nome, c, { caixa, pesos, depois, tris, erro = [0.05, 0.05, 0.2], alcance }) {
  const { p, nor, oc, donos, idx } = esculpir(c, caixa, alcance), N = donos.length, pe = donos.map((g, i) => pesos(c, c.l[g], p[i * 3], p[i * 3 + 1], p[i * 3 + 2]));
  depois?.(p, nor, pe);
  const at = new Float32Array(N * 9);
  for (let i = 0; i < N; i++) at.set([nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], oc[i], pe[i][0], ...pe[i].slice(1)], i * 9);
  const niveis = [];
  let atual = Uint32Array.from(idx);
  for (const [k, quer] of tris.entries()) {
    const [r] = MeshoptSimplifier.simplifyWithAttributes(atual, p, 3, at, 9, [0.35, 0.35, 0.35, 0.06, 0.4, 0.15, 0.15, 0.15, 0.15], null, quer * 3, erro[k], []);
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
  console.log(nome.padEnd(10), 'cheia', idx.length / 3, 'níveis', partes.map((e) => `${e.ni / 3}t/${e.nv}v`).join(' '));
  return partes;
}

/** Tudo num gzip só: tamanho do índice, índice em JSON, dados. feitos = { nome: { partes, extra } } */
export function gravar(saida, feitos) {
  const blocos = [], cab = {};
  let onde = 0;
  const guarda = (n, b, extra) => { const sobra = (4 - (b.length % 4)) % 4; cab[n] = extra ? [onde, b.length, extra] : [onde, b.length]; blocos.push(b, Buffer.alloc(sobra)); onde += b.length + sobra; };
  for (const [n, { partes, extra }] of Object.entries(feitos)) partes.forEach((p, k) => { guarda(`${n}${k}v`, p.v, k ? null : extra); guarda(`${n}${k}i`, p.i); });
  let txt = JSON.stringify(cab);
  while (Buffer.byteLength(txt) % 4) txt += ' ';
  const ini = Buffer.alloc(4);
  ini.writeUInt32LE(Buffer.byteLength(txt));
  const fim = zlib.gzipSync(Buffer.concat([ini, Buffer.from(txt), ...blocos]), { level: 9 });
  fs.writeFileSync(saida, fim);
  console.log(saida, (fim.length / 1024).toFixed(0), 'kB');
}
