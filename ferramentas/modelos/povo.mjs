// Pega o povo cru do povo.py, reduz em três níveis e empacota.
// uso: node povo.mjs cru/ ../../publico/modelos/gente.bin [pasta pra conferir os níveis]
import fs from 'node:fs';
import path from 'node:path';
import { MeshoptSimplifier as redutor, MeshoptEncoder as arrumador } from 'meshoptimizer';
import { gravar } from './implicito.mjs';

const [cru, saida, confere] = process.argv.slice(2), F = 14, PASSO = 20;
const POVO = { rapaz: { corre: 1 }, senhor: { esc: 0.985 }, banhista: { praia: 1 }, moca: { esc: 0.95 }, jeans: { esc: 0.95, corre: 1 }, verao: { esc: 0.95, praia: 1 }, gordo: { esc: 0.98 } };
/** Triângulos por material em cada nível: pele, cima, baixo, cabelo, pé, olho. Quem olha pra gente olha pra cara. */
const COTA = [[1900, 760, 460, 760, 320, 44], [760, 290, 210, 330, 120, 0], [430, 160, 120, 140, 44, 0]];
/** Pele à mostra (já com cabeça e mão ampliadas) de quem veste camiseta e bermuda. Sem camisa ganha mais triângulo. */
const PELE_BASE = 2.6;
/** Pedacinho menor que isso some no nível: botão de polo a 40 metros é ruído. */
const MIUDO = [0, 2e-3, 8e-3];
/** Tamanho de cada campo do vértice, na ordem: posição, material, oclusão, normal, sobra, pesos, uv. */
const CAMPOS = [2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2];
const suave = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

await Promise.all([redutor.ready, arrumador.ready]);

function abrir(n) {
  const b = fs.readFileSync(path.join(cru, `${n}.cru`)), k = b.readUInt32LE(0), c = JSON.parse(b.subarray(4, 4 + k));
  let o = 4 + k;
  const copia = (T, q) => { const v = new T(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + q * 4)); o += q * 4; return v; };
  for (const p of c.partes) { p.v = copia(Float32Array, p.nv * F); p.i = copia(Uint32Array, p.ni); p.mat = new Uint8Array(p.nv).fill(p.t); if (p.gemeo) p.gemeo = copia(Int32Array, p.nv); }
  return c;
}

/** Espaço de mentira onde cabeça e mão são maiores: o redutor mede erro em metro e assim respeita nariz e dedo. */
function importancia(c, p, nivel) {
  const s = new Float32Array(p.nv * 3), at = new Float32Array(p.nv * 9);
  for (let k = 0; k < p.nv; k++) {
    const v = p.v.subarray(k * F, k * F + F), cara = 1 + (p.t === 3 ? 0.35 : 1.5) * suave(1.44, 1.56, v[1]), mao = v[13] && v[11] > 0.9 ? suave(c.pulso[1] + 0.02, c.pulso[1] - 0.05, v[1]) * 0.9 : 0, lado = Math.sign(v[0]) || 1;
    let [x, y, z] = v;
    if (cara > 1) { x *= cara; y = 1.44 + (y - 1.44) * cara; z = c.nuca[2] + (z - c.nuca[2]) * cara * (z > 0.03 ? 1.15 : 1); }
    if (mao) { x = lado * c.pulso[0] + (x - lado * c.pulso[0]) * (1 + mao); y = c.pulso[1] + (y - c.pulso[1]) * (1 + mao); z = c.pulso[2] + (z - c.pulso[2]) * (1 + mao); }
    // braço é fino: sem engordar aqui, de longe a pessoa ficava só com o tronco
    if (p.t === 0 && v[13] && v[10] > 0) { const g = 1 + 0.8 * v[10], ax = lado * c.ombro[0]; x = ax + (x - ax) * g; z = c.ombro[2] + (z - c.ombro[2]) * g; }
    // dedo do pé tem mais vértice que a perna toda: encolhe a importância dele, senão a canela vira fita
    if (!v[13] && p.t === 0 && v[2] > 0.06 && v[1] < 0.09) { const q = suave(0.06, 0.13, v[2]), cx = lado * 0.125; x = cx + (x - cx) * (1 - 0.55 * q); y *= 1 - 0.6 * q; z = 0.06 + (z - 0.06) * (1 - 0.3 * q); }
    s.set([x, y, z], k * 3);
    // no rosto o desenho vale mais que o volume: sem isso a boca escorria pela bochecha
    const uv = p.t === 0 ? 1 + [0.4, 2.4, 2][nivel] * suave(1.5, 1.56, v[1]) : 1;
    at.set([v[3], v[4], v[5], v[6] * uv, v[7] * uv, v[9], v[10], v[11], v[12]], k * 9);
  }
  return { s, at };
}

/** Duas partes que dividem a mesma beirada (pele e olho raso) viram uma, senão abre fresta entre elas. */
function costurar(a, b) {
  const v = new Float32Array(a.v.length + b.v.length), i = new Uint32Array(a.i.length + b.i.length), gemeo = new Int32Array(a.nv + b.nv), mat = new Uint8Array(a.nv + b.nv);
  v.set(a.v); v.set(b.v, a.v.length); i.set(a.i); i.set(b.i.map((k) => k + a.nv), a.i.length); gemeo.set(a.gemeo); gemeo.set(b.gemeo.map((k) => (k < 0 ? k : k + a.nv)), a.nv); mat.set(a.mat); mat.set(b.mat, a.nv);
  return { ...a, v, i, gemeo, mat, nv: a.nv + b.nv, ni: i.length };
}

/** Separa a malha em pedaços soltos. Cabeça, braço e perna ganham cota própria, senão o redutor come a canela pra salvar a orelha. */
function pedacos(p, idx, s) {
  const acha = new Map(), id = new Int32Array(p.nv).fill(-1), pai = [];
  const raiz = (k) => { while (pai[k] !== k) k = pai[k] = pai[pai[k]]; return k; };
  for (const k of idx) if (id[k] < 0) { const n = `${p.v[k * F].toFixed(5)},${p.v[k * F + 1].toFixed(5)},${p.v[k * F + 2].toFixed(5)}`; let j = acha.get(n); if (j === undefined) { j = pai.length; acha.set(n, j); pai.push(j); } id[k] = j; }
  for (let t = 0; t < idx.length; t += 3) { const a = raiz(id[idx[t]]); pai[raiz(id[idx[t + 1]])] = a; pai[raiz(id[idx[t + 2]])] = raiz(a); }
  const l = new Map();
  for (let t = 0; t < idx.length; t += 3) {
    const r = raiz(id[idx[t]]), o = l.get(r) ?? { i: [], area: 0 }, [a, b, c] = [0, 1, 2].map((e) => s.subarray(idx[t + e] * 3, idx[t + e] * 3 + 3)), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    o.i.push(idx[t], idx[t + 1], idx[t + 2]); o.area += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
    l.set(r, o);
  }
  return { l: [...l.values()], id };
}

/** Onde a linha do meio encontra a gola ninguém mexe: se esse canto anda, abre uma fresta na testa. */
function cantos(p, idx, id) {
  const lados = new Map(), trava = new Uint8Array(p.nv), presos = new Set(), meio = (k) => Math.abs(p.v[k * F]) < 1e-4;
  for (let k = 0; k < idx.length; k++) { const a = idx[k], b = idx[k % 3 === 2 ? k - 2 : k + 1], n = id[a] < id[b] ? id[a] * 1e6 + id[b] : id[b] * 1e6 + id[a], o = lados.get(n); if (o) o.n++; else lados.set(n, { n: 1, a, b }); }
  for (const { n, a, b } of lados.values()) if (n === 1 && meio(a) !== meio(b)) presos.add(id[meio(a) ? a : b]);
  for (const k of idx) if (presos.has(id[k])) trava[k] = 1;
  return trava;
}

function reduzir(c, p, cota, nivel) {
  if (!cota) return new Uint32Array(0);
  const { s, at } = importancia(c, p, nivel), cabelo = p.t === 3;
  // o redutor mede posição em fração do tamanho da peça: na canela a normal pesava mais que o formato e ela virava fita. longe só o contorno importa
  const fino = cabelo ? [0.12, 0.8, 0.25] : [[0.16, 0.5, 0.15], [0.05, 0.16, 0.05], [0.02, 0.05, 0.02]][nivel], pesos = [0, 0, 0, 1, 1, 2, 2, 2, 2].map((k) => fino[k]);
  // gente é simétrica: reduz meia pessoa e espelha. inteira, um lado da boca subia e o outro não
  const x = (k) => p.v[k * F], idx = p.gemeo ? p.i.filter((_, k) => { const t = (k / 3 | 0) * 3, q = [p.i[t], p.i[t + 1], p.i[t + 2]]; return q.every((e) => p.gemeo[e] >= 0 && x(e) > -1e-4) && q.some((e) => x(e) > 1e-4); }) : p.i, base = (nivel > 1 && p.t !== 3 && c.antes?.[p.n]) || idx;
  const { l, id } = pedacos(p, base, s), total = l.reduce((q, o) => q + o.area, 0), quer = (p.t === 0 ? cota * Math.min(Math.max((total * 2) / PELE_BASE, 0.75), 1.4) : cota) / (p.gemeo ? 2 : 1), r = [];
  if (nivel === 0 && p.t === 0) c.area = total * 2;
  const aperta = (i, alvo, trava) => {
    let [q] = i.length > alvo * 3 ? redutor.simplifyWithAttributes(i, s, 3, at, 9, pesos, trava, alvo * 3, 1, cabelo ? ['Prune'] : nivel ? ['RegularizeLight'] : []) : [i];
    // quando não dá mais pra juntar sem comer pedaço, deixa passar por cima da costura
    if (q.length > alvo * 3 * 1.15) [q] = redutor.simplifyWithAttributes(q, s, 3, at, 9, pesos.map((k) => k * 0.2), trava, alvo * 3, 1, cabelo ? ['Prune', 'Permissive'] : ['Permissive', 'RegularizeLight']);
    return q;
  };
  if (cabelo) r.push(...aperta(idx, Math.round(quer), null));
  else {
    const ficam = l.filter((o) => o.area > MIUDO[nivel]), peso = ficam.map((o) => o.area ** 0.8), soma = peso.reduce((q, w) => q + w, 0);
    ficam.forEach((o, k) => { const i = Uint32Array.from(o.i); r.push(...aperta(i, Math.max(Math.round((quer * peso[k]) / soma), o.area > 0.03 ? [40, 26, 30][nivel] : 8), p.gemeo ? cantos(p, i, id) : null)); });
  }
  let f = r;
  // mecha que sobrou esticada feito antena não ajuda ninguém: o couro cabeludo pintado cobre o vão
  if (cabelo && nivel) f = r.filter((_, k) => { const t = (k / 3 | 0) * 3, [a, b, q] = [0, 1, 2].map((e) => p.v.subarray(r[t + e] * F, r[t + e] * F + 3)), d = (u, w) => Math.hypot(u[0] - w[0], u[1] - w[1], u[2] - w[2]), [e, g, h] = [d(a, b), d(b, q), d(q, a)], m = (e + g + h) / 2, area = Math.sqrt(Math.max(m * (m - e) * (m - g) * (m - h), 0)); return Math.max(e, g, h) ** 2 < area * (nivel > 1 ? 16 : 34); });
  (c.antes ??= {})[p.n] = Uint32Array.from(f);
  if (!p.gemeo) return c.antes[p.n];
  const fim = [...f];
  for (let k = 0; k < f.length; k += 3) fim.push(p.gemeo[f[k]], p.gemeo[f[k + 2]], p.gemeo[f[k + 1]]);
  return Uint32Array.from(fim);
}

/** De longe nariz e pálpebra viram meia dúzia de triângulos: a normal amansa pro formato da cabeça e o fundo da boca clareia, senão a cara fica cheia de caco preto. */
function rosto(c, v, t, nivel) {
  let n = [v[3], v[4], v[5]], oc = v[8];
  if (nivel && (t === 0 || t === 5) && v[1] > 1.5) {
    const m = [0, 0.34, 0.62][nivel], d = [v[0] * 1.25, (v[1] - 1.6) * 0.8, v[2] - c.nuca[2] - 0.01], k = Math.hypot(...d) || 1;
    n = n.map((q, e) => q * (1 - m) + (d[e] / k) * m); const g = Math.hypot(...n) || 1; n = n.map((q) => q / g);
    if (v[2] > 0.02) oc = Math.max(oc, [0, 0.5, 0.74][nivel]);
  }
  return [n, oc];
}

/** Cada campo vira diferença pro vértice anterior, com o byte alto longe do baixo. Sem isso o gzip não acha nada pra apertar. */
function fatiar(b, n) {
  const s = Buffer.alloc(b.length);
  let o = 0, dentro = 0;
  for (const t of CAMPOS) {
    let antes = 0;
    for (let k = 0; k < n; k++) {
      const v = t === 2 ? b.readUInt16LE(k * PASSO + dentro) : b[k * PASSO + dentro], d = v - antes;
      antes = v;
      if (t === 2) { s[o + k] = d & 255; s[o + n + k] = (d >> 8) & 255; } else s[o + k] = d & 255;
    }
    o += n * t; dentro += t;
  }
  return s;
}
/** Índice vira "quantos vértices atrás do mais novo": quase tudo cabe em número pequeno. */
function recuar(idx) {
  const n = idx.length, s = Buffer.alloc(n * 2);
  let novo = 0;
  idx.forEach((v, k) => { const d = novo - v; if (!d) novo++; s[k] = d & 255; s[n + k] = d >> 8; });
  return s;
}

function montar(c, nivel) {
  const raso = c.partes.find((p) => p.n === 'olhoraso'), lista = nivel ? c.partes.filter((p) => p.t !== 5).map((p) => (p.t === 0 && raso ? costurar(p, raso) : p)) : c.partes.filter((p) => p !== raso);
  const partes = lista.map((p) => [p, reduzir(c, p, COTA[nivel][p.t], nivel)]);
  // cabelo por último: a cara já tá na profundidade qdo o recorte do fio começa a gastar pixel
  partes.sort((a, b) => (a[0].t === 3) - (b[0].t === 3));
  const idx = [], onde = [];
  for (const cabelo of [false, true]) {
    const cru = [], acha = new Map(), dono = [];
    for (const [p, r] of partes) if ((p.t === 3) === cabelo) for (const k of r) { const n = `${p.n}:${k}`; let j = acha.get(n); if (j === undefined) { j = dono.length; acha.set(n, j); dono.push([p, k]); } cru.push(j); }
    if (!cru.length) continue;
    const f = Uint32Array.from(cru), [novo, n] = arrumador.reorderMesh(f, true, true), base = onde.length, fila = Array(n);
    dono.forEach((d, k) => { if (novo[k] !== 0xffffffff) fila[novo[k]] = d; });
    onde.push(...fila); for (const v of f) idx.push(v + base);
  }
  const b = Buffer.alloc(onde.length * PASSO), q = (v) => Math.max(-32768, Math.min(32767, Math.round(v))), u = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  onde.forEach(([p, k], j) => {
    const v = p.v.subarray(k * F, k * F + F), o = j * PASSO, [n, oc] = rosto(c, v, p.mat[k], nivel);
    for (let e = 0; e < 3; e++) { b.writeInt16LE(q(v[e] * 1e4), o + e * 2); b.writeInt8(Math.max(-127, Math.min(127, Math.round(n[e] * 127))), o + 8 + e); }
    b[o + 6] = p.mat[k] + (v[13] ? 8 : 0); b[o + 7] = u(oc);
    for (let e = 0; e < 4; e++) b[o + 12 + e] = u(v[9 + e]);
    b.writeUInt16LE(Math.round(Math.min(Math.max(v[6], 0), 1) * 65535), o + 16); b.writeUInt16LE(Math.round(Math.min(Math.max(v[7], 0), 1) * 65535), o + 18);
  });
  if (confere) {
    const cab = { partes: [] }, dados = [];
    for (const [p, r] of partes) for (const t of new Set(p.mat)) { const q = r.filter((_, k) => p.mat[r[(k / 3 | 0) * 3]] === t); if (!q.length) continue; cab.partes.push({ n: p.n, t, nv: p.nv, ni: q.length }); const w = Float32Array.from(p.v); for (let k = 0; k < p.nv; k++) { const [n, oc] = rosto(c, p.v.subarray(k * F, k * F + F), p.mat[k], nivel); w.set(n, k * F + 3); w[k * F + 8] = oc; } dados.push(Buffer.from(w.buffer), Buffer.from(Uint32Array.from(q).buffer)); }
    const j = Buffer.from(JSON.stringify(cab)), t = Buffer.alloc(4); t.writeUInt32LE(j.length);
    fs.writeFileSync(path.join(confere, `${c.nome}_${nivel}.cru`), Buffer.concat([t, j, ...dados]));
    fs.copyFileSync(path.join(cru, `${c.nome}.png`), path.join(confere, `${c.nome}_${nivel}.png`));
  }
  return { v: fatiar(b, onde.length), i: recuar(idx), tris: idx.length / 3, verts: onde.length };
}

const feitos = {}, r4 = (l) => l.map((v) => +v.toFixed(4));
for (const [n, q] of Object.entries(POVO)) {
  if (!fs.existsSync(path.join(cru, `${n}.cru`))) continue;
  const c = abrir(n), partes = [0, 1, 2].map((k) => montar(c, k)), relevo = (c.relevo.some((x) => /camiseta|polo|regata|vestido/.test(x)) ? 1 : 0) + (c.relevo.some((x) => /calca|bermuda|short/.test(x)) ? 2 : 0);
  feitos[n] = { partes, extra: { nome: n, esc: 1, praia: 0, corre: 0, ...q, abre: c.abre, relevo, eixos: { ombro: r4(c.ombro), cotovelo: r4(c.cotovelo), pulso: r4(c.pulso), nuca: r4(c.nuca) } } };
  console.log(n, 'pele', c.area.toFixed(2), partes.map((p) => `${p.tris} tri ${p.verts} vért`).join(' | '));
}
gravar(saida, feitos);
// RNCWEB
