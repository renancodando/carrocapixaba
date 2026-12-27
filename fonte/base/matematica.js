// Matemática do jogo. Matriz em coluna (padrão do GL), vetor em array comum. RNCWEB
export const PI = Math.PI;
export const DOIS_PI = Math.PI * 2;
export const RAD = Math.PI / 180;

export const limitar = (v, a, b) => (v < a ? a : v > b ? b : v);
export const saturar = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const misturar = (a, b, t) => a + (b - a) * t;
export const suavizar = (a, b, x) => {
  const t = saturar((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
// aproxima sem depender do fps. lerp cru com fator fixo muda o jogo de 30 pra 120 Hz, nem pensar
export const aproximar = (atual, alvo, taxa, dt) => alvo + (atual - alvo) * Math.exp(-taxa * dt);
export const aproximarAngulo = (atual, alvo, taxa, dt) => atual + anguloCurto(alvo - atual) * (1 - Math.exp(-taxa * dt));
export const anguloCurto = (a) => {
  a = (a + PI) % DOIS_PI;
  return (a < 0 ? a + DOIS_PI : a) - PI;
};

/* ---------- vetor 3 ---------- */
export const v3 = (x = 0, y = 0, z = 0) => [x, y, z];
export const somar = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const subtrair = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const escalar = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const somarEscalado = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const ponto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const tamanho = (a) => Math.hypot(a[0], a[1], a[2]);
export const normalizar = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const misturar3 = (a, b, t) => [misturar(a[0], b[0], t), misturar(a[1], b[1], t), misturar(a[2], b[2], t)];

/* ---------- matriz 4x4 ---------- */
export const m4 = () => {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
};

export function multiplicar(a, b, r = new Float32Array(16)) {
  const s = r === a || r === b ? new Float32Array(16) : r;
  for (let c = 0; c < 4; c++) {
    const x = b[c * 4], y = b[c * 4 + 1], z = b[c * 4 + 2], w = b[c * 4 + 3];
    s[c * 4] = a[0] * x + a[4] * y + a[8] * z + a[12] * w;
    s[c * 4 + 1] = a[1] * x + a[5] * y + a[9] * z + a[13] * w;
    s[c * 4 + 2] = a[2] * x + a[6] * y + a[10] * z + a[14] * w;
    s[c * 4 + 3] = a[3] * x + a[7] * y + a[11] * z + a[15] * w;
  }
  if (s !== r) r.set(s);
  return r;
}

export function perspectiva(fovY, aspecto, perto, longe, r = new Float32Array(16)) {
  const f = 1 / Math.tan(fovY / 2);
  r.fill(0);
  r[0] = f / aspecto;
  r[5] = f;
  r[10] = (longe + perto) / (perto - longe);
  r[11] = -1;
  r[14] = (2 * longe * perto) / (perto - longe);
  return r;
}

export function ortografica(e, d, b, t, n, f, r = new Float32Array(16)) {
  r.fill(0);
  r[0] = 2 / (d - e);
  r[5] = 2 / (t - b);
  r[10] = 2 / (n - f);
  r[12] = (d + e) / (e - d);
  r[13] = (t + b) / (b - t);
  r[14] = (n + f) / (n - f);
  r[15] = 1;
  return r;
}

/** Só rotação: o mundo inteiro é desenhado relativo à câmera, senão a 300 km da origem o float32 treme tudo. */
export function visaoRotacao(frente, cima, r = new Float32Array(16)) {
  const z = normalizar(escalar(frente, -1));
  const x = normalizar(cruz(cima, z));
  const y = cruz(z, x);
  r[0] = x[0]; r[4] = x[1]; r[8] = x[2]; r[12] = 0;
  r[1] = y[0]; r[5] = y[1]; r[9] = y[2]; r[13] = 0;
  r[2] = z[0]; r[6] = z[1]; r[10] = z[2]; r[14] = 0;
  r[3] = r[7] = r[11] = 0; r[15] = 1;
  return r;
}

export function inverter(m, r = new Float32Array(16)) {
  const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
  r[0] = (a11 * b11 - a12 * b10 + a13 * b09) * d;
  r[1] = (a02 * b10 - a01 * b11 - a03 * b09) * d;
  r[2] = (a31 * b05 - a32 * b04 + a33 * b03) * d;
  r[3] = (a22 * b04 - a21 * b05 - a23 * b03) * d;
  r[4] = (a12 * b08 - a10 * b11 - a13 * b07) * d;
  r[5] = (a00 * b11 - a02 * b08 + a03 * b07) * d;
  r[6] = (a32 * b02 - a30 * b05 - a33 * b01) * d;
  r[7] = (a20 * b05 - a22 * b02 + a23 * b01) * d;
  r[8] = (a10 * b10 - a11 * b08 + a13 * b06) * d;
  r[9] = (a01 * b08 - a00 * b10 - a03 * b06) * d;
  r[10] = (a30 * b04 - a31 * b02 + a33 * b00) * d;
  r[11] = (a21 * b02 - a20 * b04 - a23 * b00) * d;
  r[12] = (a11 * b07 - a10 * b09 - a12 * b06) * d;
  r[13] = (a00 * b09 - a01 * b07 + a02 * b06) * d;
  r[14] = (a31 * b01 - a30 * b03 - a32 * b00) * d;
  r[15] = (a20 * b03 - a21 * b01 + a22 * b00) * d;
  return r;
}

export const aplicar = (m, p) => {
  const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
  return [
    (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w,
    (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w,
    (m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]) / w,
    w,
  ];
};

/** Planos do frustum a partir da VP (Gribb/Hartmann). Cada plano: nx, ny, nz, d. */
export function planosFrustum(m, r = new Float32Array(24)) {
  for (let i = 0; i < 6; i++) {
    const e = i >> 1, s = i & 1 ? -1 : 1;
    const a = m[3] + s * m[e], b = m[7] + s * m[4 + e], c = m[11] + s * m[8 + e], d = m[15] + s * m[12 + e];
    const l = Math.hypot(a, b, c) || 1;
    r[i * 4] = a / l; r[i * 4 + 1] = b / l; r[i * 4 + 2] = c / l; r[i * 4 + 3] = d / l;
  }
  return r;
}

export function caixaVisivel(pl, cx, cy, cz, ex, ey, ez) {
  for (let i = 0; i < 24; i += 4) {
    if (pl[i] * cx + pl[i + 1] * cy + pl[i + 2] * cz + pl[i + 3] < -(Math.abs(pl[i]) * ex + Math.abs(pl[i + 1]) * ey + Math.abs(pl[i + 2]) * ez)) return false;
  }
  return true;
}

/* ---------- quatérnio (x, y, z, w) ---------- */
export const qEixo = (e, ang) => {
  const s = Math.sin(ang / 2);
  return [e[0] * s, e[1] * s, e[2] * s, Math.cos(ang / 2)];
};
export const qMult = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const qNormalizar = (q) => {
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
};
export const qGirar = (q, v) => {
  const [x, y, z, w] = q;
  const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
};
export const qConj = (q) => [-q[0], -q[1], -q[2], q[3]];
export function matrizDeQP(q, p, r = new Float32Array(16)) {
  const [x, y, z, w] = q;
  r[0] = 1 - 2 * (y * y + z * z); r[1] = 2 * (x * y + z * w); r[2] = 2 * (x * z - y * w); r[3] = 0;
  r[4] = 2 * (x * y - z * w); r[5] = 1 - 2 * (x * x + z * z); r[6] = 2 * (y * z + x * w); r[7] = 0;
  r[8] = 2 * (x * z + y * w); r[9] = 2 * (y * z - x * w); r[10] = 1 - 2 * (x * x + y * y); r[11] = 0;
  r[12] = p[0]; r[13] = p[1]; r[14] = p[2]; r[15] = 1;
  return r;
}

/* ---------- sorteio com semente: msm árvore no msm lugar sempre ---------- */
export function sorteador(semente) {
  let s = semente >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const semente2 = (a, b) => (Math.imul(a, 73856093) ^ Math.imul(b, 19349663)) >>> 0;

/** Giro + inclinação do chão viram quatérnio. */
export function deitar(giro, nx, ny, nz) {
  const g = [0, Math.sin(giro / 2), 0, Math.cos(giro / 2)], w = 1 + ny, l = Math.hypot(nz, nx, w) || 1; // menor rotação de (0,1,0) até a normal
  return qMult([nz / l, 0, -nx / l, w / l], g);
}
