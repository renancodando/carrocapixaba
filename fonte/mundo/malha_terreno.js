// Terreno em TIN adaptativo (RTIN): plano gasta dois triângulos, morro gasta o que precisar.
const N = 129, F = N - 1;
export const NOS = N * N;

const CARECA = new Float32Array(NOS), TRIS = F * F * 2 - 2, PAIS = TRIS - F * F;
let coords = null;
function preparar() {
  coords = new Uint8Array(TRIS * 4);
  for (let i = 0; i < TRIS; i++) {
    let id = i + 2, ax = 0, ay = 0, bx = 0, by = 0, cx = 0, cy = 0;
    if (id & 1) bx = by = cx = F; else ax = ay = cy = F;
    while ((id >>= 1) > 1) {
      const mx = (ax + bx) >> 1, my = (ay + by) >> 1;
      if (id & 1) { bx = ax; by = ay; ax = cx; ay = cy; } else { ax = bx; ay = by; bx = cx; by = cy; }
      cx = mx; cy = my;
    }
    coords[i * 4] = ax; coords[i * 4 + 1] = ay; coords[i * 4 + 2] = bx; coords[i * 4 + 3] = by;
  }
}

/** Erro acumulado em cada nó. peso > 1 perto de rua força triângulo fino ali; a beirada da mata também, senão o dossel escorre pro pasto. */
export function erros(z, peso, copa = CARECA) {
  if (!coords) preparar();
  const e = new Float32Array(NOS);
  for (let i = TRIS - 1; i >= 0; i--) {
    const ax = coords[i * 4], ay = coords[i * 4 + 1], bx = coords[i * 4 + 2], by = coords[i * 4 + 3], mx = (ax + bx) >> 1, my = (ay + by) >> 1, cx = mx + my - ay, cy = my + ax - mx, m = my * N + mx;
    const a = ay * N + ax, b = by * N + bx;
    let v = Math.max(e[m], Math.abs((z[a] + z[b]) / 2 - z[m]) * peso[m], Math.abs((copa[a] + copa[b]) / 2 - copa[m]) * 0.4);
    if (i < PAIS) v = Math.max(v, e[((ay + cy) >> 1) * N + ((ax + cx) >> 1)], e[((by + cy) >> 1) * N + ((bx + cx) >> 1)]);
    e[m] = v;
  }
  return e;
}

/** Índices pra um limite de erro. Triângulo todo debaixo d'água funda nem entra na lista. */
export function indices(z, e, limite, fundo) {
  const r = [], s = NOS;
  const desce = (ax, ay, bx, by, cx, cy) => {
    const mx = (ax + bx) >> 1, my = (ay + by) >> 1;
    if (Math.abs(ax - cx) + Math.abs(ay - cy) > 1 && e[my * N + mx] > limite) {
      desce(cx, cy, ax, ay, mx, my);
      desce(bx, by, cx, cy, mx, my);
      return;
    }
    const a = ay * N + ax, b = by * N + bx, c = cy * N + cx;
    if (z[a] < fundo && z[b] < fundo && z[c] < fundo) return;
    r.push(a, b, c);
    // saia nas bordas: esconde a fresta entre níveis de detalhe diferentes
    const borda = (px, py, qx, qy, p, q) => {
      if (py === 0 && qy === 0) saia(p, q, px, qx, 0);
      else if (py === F && qy === F) saia(p, q, px, qx, 1);
      else if (px === 0 && qx === 0) saia(p, q, py, qy, 2);
      else if (px === F && qx === F) saia(p, q, py, qy, 3);
    };
    borda(ax, ay, bx, by, a, b);
    borda(bx, by, cx, cy, b, c);
    borda(cx, cy, ax, ay, c, a);
  };
  const saia = (p, q, i, j, lado) => {
    const p2 = s + lado * N + i, q2 = s + lado * N + j;
    r.push(p, p2, q, q, p2, q2);
  };
  desce(0, 0, F, F, F, 0);
  desce(F, F, 0, 0, 0, F);
  return new Uint16Array(r);
}

/** Altura exata do triângulo desenhado naquele ponto (a roda encosta no msm lugar que a tela mostra). */
export function alturaNoTriangulo(z, e, limite, x, zz, saida) {
  const u = Math.min(Math.max(x / 8, 0), F - 1e-4), v = Math.min(Math.max(zz / 8, 0), F - 1e-4);
  let ax, ay, bx, by, cx, cy;
  if (u >= v) { ax = 0; ay = 0; bx = F; by = F; cx = F; cy = 0; } else { ax = F; ay = F; bx = 0; by = 0; cx = 0; cy = F; }
  while (Math.abs(ax - cx) + Math.abs(ay - cy) > 1) {
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    if (!(e[my * N + mx] > limite)) break;
    // de que lado da altura c–m o ponto caiu?
    const lado = (mx - cx) * (v - cy) - (my - cy) * (u - cx), la = (mx - cx) * (ay - cy) - (my - cy) * (ax - cx);
    if (lado * la >= 0) { bx = ax; by = ay; ax = cx; ay = cy; } else { ax = bx; ay = by; bx = cx; by = cy; }
    cx = mx; cy = my;
  }
  const za = z[ay * N + ax], zb = z[by * N + bx], zc = z[cy * N + cx], d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
  const wb = ((u - ax) * (cy - ay) - (cx - ax) * (v - ay)) / d, wc = ((bx - ax) * (v - ay) - (u - ax) * (by - ay)) / d;
  if (saida) {
    const gx = ((zb - za) * (cy - ay) - (zc - za) * (by - ay)) / d / 8, gz = ((zc - za) * (bx - ax) - (zb - za) * (cx - ax)) / d / 8, l = Math.hypot(gx, 1, gz);
    saida[0] = -gx / l; saida[1] = 1 / l; saida[2] = -gz / l;
  }
  return za + (zb - za) * wb + (zc - za) * wc;
}

/** x,z de cada vértice em passos de 8 m, igual pra todo bloco: um buffer só pro mapa inteiro. */
export function gradeFixa() {
  const g = new Uint8Array((NOS + 4 * N) * 2);
  let k = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { g[k++] = i; g[k++] = j; }
  for (let l = 0; l < 4; l++) for (let i = 0; i < N; i++) { g[k++] = l < 2 ? i : l === 2 ? 0 : F; g[k++] = l < 2 ? (l ? F : 0) : i; }
  return g;
}

/** Altura (1/32 m) + normal por vértice, 4 bytes. */
export function verticesTerreno(z, grade) {
  const b = new ArrayBuffer((NOS + 4 * N) * 4), h = new Int16Array(b), n = new Int8Array(b);
  const por = (k, i, j, desce) => {
    const dx = (grade.no(i + 1, j) - grade.no(i - 1, j)) / 16, dz = (grade.no(i, j + 1) - grade.no(i, j - 1)) / 16, l = Math.hypot(dx, 1, dz);
    h[k * 2] = Math.round((z[j * N + i] - desce) * 32);
    n[k * 4 + 2] = Math.round((-dx / l) * 127);
    n[k * 4 + 3] = Math.round((-dz / l) * 127);
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) por(j * N + i, i, j, 0);
  for (let l = 0; l < 4; l++) for (let i = 0; i < N; i++) por(NOS + l * N + i, l < 2 ? i : l === 2 ? 0 : F, l < 2 ? (l ? F : 0) : i, 9);
  return b;
}

/** Quanto cada vértice sobe pra virar copa vista de longe, em 1/20 m. A saia sobe junto. */
export function verticesCopa(copa) {
  const m = new Uint8Array(NOS + 4 * N);
  for (let k = 0; k < NOS; k++) m[k] = copa[k] * 20;
  for (let l = 0; l < 4; l++) for (let i = 0; i < N; i++) m[NOS + l * N + i] = m[(l < 2 ? (l ? F : 0) : i) * N + (l < 2 ? i : l === 2 ? 0 : F)];
  return m;
}
// RNCWEB
