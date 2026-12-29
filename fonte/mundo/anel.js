// O mapa de verdade acaba a 1,5 km da praia. Sem isto a estrada virava passarela em cima do mar e a serra boiava atrás.
// Aqui nasce mais 1 km de morro, mata e pasto, tirado do relevo de longe e costurado nos dois lados sem degrau.
import { semente2 } from '../base/matematica.js';
import { erros, alturaNoTriangulo, NOS } from './malha_terreno.js';

export const REGIAO = 16384, AGUA = -8, VOLTA = [[-1, 0], [1, 0], [0, 1], [0, -1], [-1, 1], [1, 1], [-1, -1], [1, -1]];
const N = 129, POR = REGIAO / 1024, ALCANCE = 480, UM = new Float32Array(NOS).fill(1);
// classe do relevo de longe → piso do jogo, e a cor média que a foto aérea tem em cada piso (linear, medida em 60 blocos)
const PISO = [0, 4, 8, 8, 6, 9], TINTA = [[0.03, 0.05, 0.05], [0.23, 0.22, 0.157], [0.089, 0.086, 0.063], [0.07, 0.078, 0.056], [0.023, 0.033, 0.025], [0.164, 0.118, 0.097], [0.05, 0.052, 0.042], [0.1, 0.1, 0.08], [0.06, 0.057, 0.043], [0.038, 0.044, 0.033], [0.1, 0.1, 0.08]];
const macio = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const acaso = (i, j) => { let h = semente2(i, j); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function ruido(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (acaso(i, j) * (1 - u) + acaso(i + 1, j) * u) * (1 - v) + (acaso(i, j + 1) * (1 - u) + acaso(i + 1, j + 1) * u) * v;
}

/** Altura e erro de cada nó do relevo de longe. A malha dele e o anel saem daqui, senão um não encosta no outro. */
export function esculpir(z, c) {
  const h = new Float32Array(NOS), fundo = new Float32Array(NOS);
  // pra conta do erro a água tem 60 m. com a fundura certa, Vila Velha (4 m de altura) cabia no erro do triângulo e a cidade afundava inteira
  for (let k = 0; k < NOS; k++) { h[k] = c(k) || z(k) > 3 ? z(k) : AGUA; fundo[k] = h[k] > 0 ? h[k] : -60; }
  const e = erros(fundo, UM);
  // obriga o triângulo a caber na fatia, senão não dá pra pular fatia sem abrir buraco
  for (let j = 0; j < N; j += 32) for (let i = 0; i < N; i += 32) e[j * N + i] = 1e9;
  return { h, e };
}

/** Quanto o vizinho de verdade tá acima do relevo de longe ao longo da divisa, cru e em duas versões alisadas: morrinho de 8 m não pode virar sulco de meio quilômetro. */
function degraus(alt, dx, longe) {
  const cru = new Float32Array(N), de = (r) => cru.map((_, k) => { const q = Math.min(r, k, N - 1 - k); let s = 0; for (let i = k - q; i <= k + q; i++) s += cru[i]; return s / (q * 2 + 1); });
  for (let k = 0; k < N; k++) cru[k] = dx.no(alt, k) - longe(...dx.lugar(k));
  return [cru, de(5), de(22)];
}

/**
 * Bloco de mentira, no msm formato do .bin aberto. `r` é a região do relevo (com h e e do esculpir), `limite` o erro que a placa usa nela
 * e `viz[k]` o bloco de verdade na direção VOLTA[k], ou nada. Devolve null no mar aberto.
 */
export function inventar(bx, by, r, limite, viz) {
  const i0 = (bx - Math.floor(bx / POR) * POR) * 8, j0 = ((Math.floor(by / POR) + 1) * POR - by - 1) * 8, E0 = bx * 1024, N0 = (by + 1) * 1024;
  let terra = false;
  for (let j = j0; j <= j0 + 8 && !terra; j++) for (let i = i0; i <= i0 + 8; i++) if (r.c[j * N + i] || r.h[j * N + i] > 0) { terra = true; break; }
  if (!terra) return null;
  // cada região simplifica do seu jeito. na troca de região vale o nó cru, que as duas têm igual, senão abre um degrau de até 8 m
  const longe = (x, z) => {
    const u = (i0 * 128 + x) / 128, v = (j0 * 128 + z) / 128, y = alturaNoTriangulo(r.h, r.e, limite, u * 8, v * 8), b = Math.min(u, v, N - 1 - u, N - 1 - v);
    if (b >= 1.5) return y;
    const i = Math.min(Math.floor(u), N - 2), j = Math.min(Math.floor(v), N - 2), f = u - i, g = v - j, k = j * N + i, h = r.h;
    return y + ((h[k] * (1 - f) + h[k + 1] * f) * (1 - g) + (h[k + N] * (1 - f) + h[k + N + 1] * f) * g - y) * (1 - macio(0, 1.5, b));
  };

  const lados = [];
  VOLTA.forEach(([dx, dy], q) => {
    const v = viz[q];
    if (!v) return;
    const x0 = dx < 0 ? 0 : 1024, z0 = dy > 0 ? 0 : 1024, i = dx < 0 ? N - 1 : 0, j = dy > 0 ? N - 1 : 0;
    if (dx && dy) { const d = v.alt[j * N + i] - longe(x0, z0); lados.push({ v, dx, dy, x0, z0, d: [[d], [d], [d]], quina: true }); return; }
    lados.push({ v, dx, dy, x0, z0, d: degraus(v.alt, dx ? { no: (a, k) => a[k * N + i], lugar: (k) => [x0, k * 8] } : { no: (a, k) => a[j * N + k], lugar: (k) => [k * 8, z0] }, longe) });
  });
  const longeDe = (l, x, z) => (l.quina ? Math.hypot(x - l.x0, z - l.z0) : l.dx ? Math.abs(x - l.x0) : Math.abs(z - l.z0));

  const alt = new Float32Array(NOS), beira = new Float32Array(NOS);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * 8, z = j * 8;
    let soma = 0, peso = 0, perto = 1e9;
    for (const l of lados) {
      const d = longeDe(l, x, z);
      if (d >= ALCANCE) continue;
      const k = l.quina ? 0 : l.dx ? j : i, [a, b, c] = l.d, w = 1 / (d * d + 0.01), m = d < 44 ? a[k] + (b[k] - a[k]) * (d / 44) : b[k] + (c[k] - b[k]) * Math.min((d - 44) / 130, 1);
      soma += m * w; peso += w; perto = Math.min(perto, d);
    }
    const base = longe(x, z), sobe = peso ? (soma / peso) * (1 - macio(0, ALCANCE, perto)) : 0, lomba = Math.min(Math.max(base * 0.11, 0), 1.5) * macio(0, 90, perto) * (1 - macio(330, ALCANCE, perto));
    alt[j * N + i] = base + sobe + (ruido((E0 + x) / 61, (N0 - z) / 61) + ruido((E0 + x) / 23, (N0 - z) / 23) * 0.4 - 0.7) * lomba * 2;
    beira[j * N + i] = perto;
  }

  const piso = new Uint8Array(16384), mata = new Uint8Array(4096), cor = new Uint8Array(262144);
  for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) {
    const x = i * 8 + 4, z = j * 8 + 4, E = E0 + x, S = N0 - z, k = j * N + i, u = ruido(E / 90, S / 90), w = ruido(E / 90 + 40, S / 90 + 9);
    let p = -1;
    if (beira[k] < 12 + u * 70) {
      // colado na divisa quem manda é o vizinho. a cidade dele não passa, só o mato
      const l = lados.reduce((m, q) => (longeDe(q, x, z) < longeDe(m, x, z) ? q : m), lados[0]);
      p = l.v.s.piso[(l.dy > 0 ? 127 : l.dy < 0 ? 0 : j) * 128 + (l.dx < 0 ? 127 : l.dx > 0 ? 0 : i)];
      if (p === 7 || p === 10) p = 8;
    } else {
      const a = Math.min(N - 1, Math.max(0, Math.round(i0 + (x + (u - 0.5) * 190) / 128))), b = Math.min(N - 1, Math.max(0, Math.round(j0 + (z + (w - 0.5) * 190) / 128)));
      p = PISO[r.c[b * N + a]];
    }
    if (p === 0 && alt[k] > 0.5) p = 9;
    if (p === 6 && alt[k] < 7) p = 1;
    piso[j * 128 + i] = p;
    const t = TINTA[p];
    for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
      const o = ((j * 2 + b) * 256 + i * 2 + a) * 4, g = 0.62 + 0.76 * (ruido(E / 47 + a * 0.08, S / 47 + b * 0.08) * 0.55 + acaso(i * 2 + a + E0, j * 2 + b - N0) * 0.45);
      for (let c = 0; c < 3; c++) cor[o + c] = 255 * Math.min(1, t[c] * g) ** (1 / 2.2);
      cor[o + 3] = 255;
    }
  }
  for (let k = 0; k < 4096; k++) {
    const i = (k & 63) * 2 + 1, j = (k >> 6) * 2 + 1, p = piso[j * 128 + i], q = ruido((E0 + i * 8) / 70, (N0 - j * 8) / 70 + 90);
    mata[k] = p === 4 ? 10 + q * 5 : p === 3 || p === 9 ? 5 + q * 6 : p === 8 ? (q > 0.7 ? 4 : q > 0.5 ? 1 : 0) : 0;
  }

  const u1 = () => new Uint8Array(0), u2 = () => new Uint16Array(0), u4 = () => new Uint32Array(0);
  return {
    bx, by, nomes: [], alt, inventado: true, emenda: lados.filter((l) => !l.quina).map(({ dx, dy, v }) => ({ dx, dy, cor: v.s.cor })),
    s: { piso, mata, cor, arv: u1(), arvt: u1(), va: u4(), vb: u4(), vf: u2(), vm: u1(), vv: u1(), vn: u2(), vt: u2(), vc: u2(), vxy: u1(), vz: u1(), vy: u1(), jt: u1(), jn: u1(), jxy: u1(), gt: u1(), gl: u1(), gn: u2(), gxy: u1(), pt: u1(), ph: u1(), pc: u2(), pn: u1(), pxy: u1(), ot: u1(), oxy: new Int16Array(0) },
  };
}
// RNCWEB
