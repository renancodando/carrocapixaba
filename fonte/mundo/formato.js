// Abre o bloco binário (.bin) gerado pelo ferramentas/mapa/gerar.py e devolve tudo em metro, no eixo do jogo (z cresce pro sul).
import { baixar } from '../base/baixar.js';

export const BLOCO = 1024;
export const ORIGEM = [360000, 7750000];

const TIPOS = { u1: Uint8Array, i1: Int8Array, u2: Uint16Array, i2: Int16Array, u4: Uint32Array, i4: Int32Array, f4: Float32Array };

export async function baixarBloco(base, bx, by) {
  const b = new Uint8Array(await (await baixar(`${base}mapa/b/${bx}_${by}.bin`)).arrayBuffer());
  // servidor esperto demais às vezes já entrega descompactado. confere o número mágico do gzip antes
  if (b[0] !== 0x1f || b[1] !== 0x8b) return abrir(b.buffer);
  return abrir(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

export function abrir(buf) {
  const n = new DataView(buf).getUint32(0, true), cab = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n;
  const s = {};
  for (const [nome, [t, off, q]] of Object.entries(cab.s)) {
    const T = TIPOS[t];
    s[nome] = (base + off) % T.BYTES_PER_ELEMENT ? new T(buf.slice(base + off, base + off + q * T.BYTES_PER_ELEMENT)) : new T(buf, base + off, q);
  }
  return { bx: cab.x, by: cab.y, nomes: cab.nomes, s };
}

/** bytes2: primeiro todos os bytes baixos, dps os altos. Comprime muito melhor que int16 cru. */
export function juntar16(b) {
  const n = b.length >> 1, r = new Int16Array(n);
  for (let i = 0; i < n; i++) r[i] = b[i] | (b[n + i] << 8);
  return r;
}

export function alturas(s) {
  const d = juntar16(s.alt), L = 129, a = new Float32Array(L * L), q = new Int32Array(L * L);
  for (let j = 0; j < L; j++) {
    let l = 0;
    for (let i = 0; i < L; i++) {
      l += d[j * L + i];
      q[j * L + i] = l + (j ? q[(j - 1) * L + i] : 0);
      a[j * L + i] = q[j * L + i] / 32;
    }
  }
  return a;
}

/** Relevo de longe: grade de alturas (diferença do vizinho da esquerda; a 1ª coluna, do de cima) e classe do chão de 4 em 4 bits. */
export function relevoLonge(u) {
  const v = new DataView(u.buffer, u.byteOffset), col = v.getUint16(0, true), lin = v.getUint16(2, true), esc = v.getUint16(4, true) / 100, n = col * lin, z = new Float32Array(n), c = new Uint8Array(n);
  for (let j = 0, k = 0, ini = 0, q = 0; j < lin; j++) for (let i = 0; i < col; i++, k++) {
    const d = ((u[8 + k] | (u[8 + n + k] << 8)) << 16) >> 16;
    q = i ? q + d : (ini += d);
    z[k] = q * esc;
    c[k] = (u[8 + n * 2 + (k >> 1)] >> ((k & 1) * 4)) & 15;
  }
  return { col, lin, z, c };
}

export async function baixarGz(url) {
  const b = new Uint8Array(await (await baixar(url)).arrayBuffer());
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b;
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

/** Polilinhas com delta por elemento → Float32Array [x, z, x, z...] local do bloco (z=0 no norte). */
function trilhas(bytes, contas, esc) {
  const d = juntar16(bytes), r = new Float32Array(d.length), ini = new Uint32Array(contas.length + 1);
  let k = 0;
  for (let e = 0; e < contas.length; e++) {
    ini[e] = k;
    let x = 0, y = 0;
    for (let i = 0; i < contas[e]; i++, k++) {
      x += d[k * 2];
      y += d[k * 2 + 1];
      r[k * 2] = x / esc;
      r[k * 2 + 1] = BLOCO - y / esc;
    }
  }
  ini[contas.length] = k;
  return { p: r, ini };
}

export function vias(b) {
  const s = b.s, t = trilhas(s.vxy, s.vc, 16), z = juntar16(s.vz), l = [];
  let kz = 0;
  for (let i = 0; i < s.vf.length; i++) {
    const f = s.vf[i], n = s.vc[i], p = t.p.subarray(t.ini[i] * 2, t.ini[i + 1] * 2), ponte = !!(f & 1024);
    const c = new Float32Array(n);
    for (let k = 1; k < n; k++) c[k] = c[k - 1] + Math.hypot(p[k * 2] - p[k * 2 - 2], p[k * 2 + 1] - p[k * 2 - 1]);
    const L = c[n - 1], fim = s.vt[i * 2 + 1] / 10;
    l.push({
      a: s.va[i], b: s.vb[i], classe: f & 7, piso: (f >> 3) & 7, faixas: (f >> 6) & 7, mao: !!(f & 512), ponte, urbana: !!(f & 2048), alca: !!(f & 4096), rotatoria: !!(f & 8192), cruzA: !!(f & 16384), cruzB: !!(f & 32768), cedeA: !!((s.vy?.[i] ?? f >> 14) & 1), cedeB: !!((s.vy?.[i] ?? f >> 14) & 2),
      meia: s.vm[i] / 10, vmax: s.vv[i], nome: b.nomes[s.vn[i]], t0: s.vt[i * 2] / 10, t1: Math.min(fim > L - 0.08 ? L : fim, L), p, c, L, z: ponte ? Float32Array.from(z.subarray(kz, kz + n), (v) => v / 32) : null,
    });
    if (ponte) kz += n;
  }
  return l;
}

export const cruzamentos = (s) => ({ tipo: s.jt, ...trilhas(s.jxy, s.jn, 16) });
export function guias(s) {
  const t = trilhas(s.gxy, s.gn, 16), n = t.p.length / 2;
  let larg = s.gl;
  // bloco sem rua própria veio com uma largura por calçada, e não por ponto. a calçada saía com largura NaN e sumia do mapa, bem na divisa
  if (larg.length !== n) { larg = new Uint8Array(n); for (let k = 0; k < s.gn.length; k++) larg.fill(s.gl[k], t.ini[k], t.ini[k + 1]); }
  return { tipo: s.gt, larg, ...t };
}
export const predios = (s) => ({ tipo: s.pt, alt: s.ph, cor: s.pc, n: s.pn, ...trilhas(s.pxy, s.pn, 8) });

export function arvores(s) {
  const d = juntar16(s.arv), n = s.arvt.length, r = new Float32Array(n * 3);
  let x = 0, y = 0;
  for (let i = 0; i < n; i++) {
    x += d[i];
    y += d[n + i];
    r[i * 3] = x;
    r[i * 3 + 1] = BLOCO - y;
    r[i * 3 + 2] = s.arvt[i] / 15;
  }
  return r;
}
// RNCWEB
