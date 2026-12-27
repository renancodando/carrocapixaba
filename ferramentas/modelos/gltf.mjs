// Leitor de glTF/GLB enxuto: devolve malha já no espaço do mundo, separada por nó e material. RNCWEB
import fs from 'node:fs';
import path from 'node:path';

const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const QTD = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const MAX = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535, 5125: 4294967295, 5126: 1 };

export const mult = (a, b) => {
  const r = new Float64Array(16);
  for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) for (let k = 0; k < 4; k++) r[c * 4 + l] += a[k * 4 + l] * b[c * 4 + k];
  return r;
};
const deTRS = ({ translation: t = [0, 0, 0], rotation: q = [0, 0, 0, 1], scale: s = [1, 1, 1] }) => {
  const [x, y, z, w] = q;
  return Float64Array.from([(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0, 2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0, 2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, ...t, 1]);
};

export function lerGltf(arq) {
  const b = fs.readFileSync(arq), pasta = path.dirname(arq);
  let j, bin = null;
  if (b.readUInt32LE(0) === 0x46546c67) {
    const n = b.readUInt32LE(12);
    j = JSON.parse(b.subarray(20, 20 + n).toString());
    if (b.length > 28 + n) bin = b.subarray(28 + n, 28 + n + b.readUInt32LE(20 + n));
  } else j = JSON.parse(b.toString());
  const bufs = (j.buffers ?? []).map((q) => (q.uri ? (q.uri.startsWith('data:') ? Buffer.from(q.uri.split(',')[1], 'base64') : fs.readFileSync(path.join(pasta, decodeURIComponent(q.uri)))) : bin));
  const vista = (i) => { const v = j.bufferViews[i]; return bufs[v.buffer].subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); };
  const acessor = (i) => {
    const a = j.accessors[i], T = COMP[a.componentType], n = QTD[a.type], r = new (a.type === 'SCALAR' && a.componentType !== 5126 ? Uint32Array : Float32Array)(a.count * n);
    if (a.bufferView === undefined) return r;
    const v = j.bufferViews[a.bufferView], q = vista(a.bufferView), passo = v.byteStride || n * T.BYTES_PER_ELEMENT, dv = new DataView(q.buffer, q.byteOffset, q.byteLength), le = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType], k = a.normalized ? 1 / MAX[a.componentType] : 1;
    for (let e = 0; e < a.count; e++) for (let c = 0; c < n; c++) r[e * n + c] = dv[le]((a.byteOffset ?? 0) + e * passo + c * T.BYTES_PER_ELEMENT, true) * k;
    return r;
  };
  const imagens = (j.images ?? []).map((im) => ({ nome: im.name ?? im.uri, mime: im.mimeType, bytes: im.bufferView !== undefined ? vista(im.bufferView) : im.uri.startsWith('data:') ? Buffer.from(im.uri.split(',')[1], 'base64') : fs.readFileSync(path.join(pasta, decodeURIComponent(im.uri))) }));
  const partes = [];
  const desce = (i, pai, trilha) => {
    const n = j.nodes[i], m = mult(pai, n.matrix ? Float64Array.from(n.matrix) : deTRS(n)), nome = [...trilha, n.name ?? `n${i}`];
    if (n.mesh !== undefined) for (const p of j.meshes[n.mesh].primitives) {
      if ((p.mode ?? 4) !== 4) continue;
      const pos = acessor(p.attributes.POSITION), nor = p.attributes.NORMAL !== undefined ? acessor(p.attributes.NORMAL) : null, uv = p.attributes.TEXCOORD_0 !== undefined ? acessor(p.attributes.TEXCOORD_0) : null, q = pos.length / 3;
      const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
      const c = [m[5] * m[10] - m[6] * m[9], m[2] * m[9] - m[1] * m[10], m[1] * m[6] - m[2] * m[5], m[6] * m[8] - m[4] * m[10], m[0] * m[10] - m[2] * m[8], m[2] * m[4] - m[0] * m[6], m[4] * m[9] - m[5] * m[8], m[1] * m[8] - m[0] * m[9], m[0] * m[5] - m[1] * m[4]];
      const P = new Float32Array(q * 3), N = new Float32Array(q * 3), sg = Math.sign(det) || 1;
      for (let k = 0; k < q; k++) {
        const x = pos[k * 3], y = pos[k * 3 + 1], z = pos[k * 3 + 2];
        for (let e = 0; e < 3; e++) P[k * 3 + e] = m[e] * x + m[4 + e] * y + m[8 + e] * z + m[12 + e];
        if (nor) {
          const a = nor[k * 3], b2 = nor[k * 3 + 1], d = nor[k * 3 + 2], v = [0, 1, 2].map((e) => sg * (c[e] * a + c[3 + e] * b2 + c[6 + e] * d)), l = Math.hypot(...v) || 1;
          for (let e = 0; e < 3; e++) N[k * 3 + e] = v[e] / l;
        }
      }
      let idx = p.indices !== undefined ? acessor(p.indices) : Uint32Array.from({ length: q }, (_, k) => k);
      if (det < 0) { idx = idx.slice(); for (let k = 0; k < idx.length; k += 3) { const t = idx[k]; idx[k] = idx[k + 1]; idx[k + 1] = t; } }
      if (!nor) normais(P, idx, N);
      partes.push({ nome: nome.join('/'), no: n.name ?? '', malha: j.meshes[n.mesh].name ?? '', material: p.material ?? -1, pos: P, nor: N, uv: uv ?? new Float32Array(q * 2), idx });
    }
    for (const f of n.children ?? []) desce(f, m, nome);
  };
  const I = Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  for (const r of j.scenes[j.scene ?? 0].nodes) desce(r, I, []);
  return { json: j, imagens, partes, materiais: j.materials ?? [], imagemDe: (t) => (t === undefined ? -1 : (j.textures[t].source ?? j.textures[t].extensions?.EXT_texture_webp?.source ?? -1)) };
}

export function normais(P, idx, N) {
  for (let k = 0; k < idx.length; k += 3) {
    const [a, b, c] = [idx[k] * 3, idx[k + 1] * 3, idx[k + 2] * 3], u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const q of [a, b, c]) for (let e = 0; e < 3; e++) N[q + e] += n[e];
  }
  for (let k = 0; k < N.length; k += 3) { const l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1; N[k] /= l; N[k + 1] /= l; N[k + 2] /= l; }
}

export const caixa = (partes) => {
  const r = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (const p of partes) for (let k = 0; k < p.pos.length; k++) { const e = k % 3; r[e] = Math.min(r[e], p.pos[k]); r[3 + e] = Math.max(r[3 + e], p.pos[k]); }
  return r;
};
