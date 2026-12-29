// Roda de ferro de carro popular: disco estampado com oito furos, quatro parafusos e tampinha preta. O modelo vinha com um pires cromado no lugar.
const soma = (a, b) => a.map((v, i) => v + b[i]);

// [pra dentro da face do pneu em mm, raio sobre o do aro, luz que chega]
const PERFIL = [[2, 1.006, 0.9], [0, 0.985, 1], [4, 0.952, 0.95], [20, 0.932, 0.7], [48, 0.905, 0.5], [59, 0.862, 0.45], [53, 0.822, 0.6], [35, 0.7, 0.92], [28, 0.6, 1], [32, 0.5, 0.95], [45, 0.4, 0.8], [47, 0.285, 0.75], [30, 0.238, 0.8], [24, 0.16, 1], [22, 0.001, 1]];
// a do ônibus é funda, com o cubo saindo lá de dentro e dez porcas em volta
const PESADA = [[0, 1.006, 0.9], [-3, 0.985, 1], [2, 0.955, 0.95], [26, 0.935, 0.7], [74, 0.9, 0.45], [112, 0.84, 0.4], [118, 0.78, 0.45], [104, 0.66, 0.7], [98, 0.58, 0.8], [98, 0.4, 0.75], [92, 0.335, 0.7], [44, 0.31, 0.9], [26, 0.25, 1], [20, 0.13, 1], [18, 0.001, 1]];
const USA = [PERFIL.map((_, k) => k), [0, 1, 2, 4, 5, 7, 8, 10, 11, 12, 14], [1, 4, 5, 8, 11, 14]];
const USA_PESADA = [USA[0], [0, 1, 2, 4, 6, 7, 8, 10, 11, 12, 14], [1, 4, 6, 7, 11, 14]];

/** o = Malha (centro no eixo, +x pra fora). Devolve a luz de cada vértice. RNCWEB */
export function rodaDeFerro(o, C, { xf, aro, pesada }, grau) {
  const n = [44, 22, 10][grau], perfil = pesada ? PESADA : PERFIL, P = (pesada ? USA_PESADA : USA)[grau].map((k) => [xf - perfil[k][0] / 1000, perfil[k][1] * aro, perfil[k][2]]), ao = [], tampa = pesada ? -1 : 0.24 * aro;
  const por = (p, N, cl, cor, rug, luz) => { const j = o.vert(p, N, cl, cor, rug, 0); ao[j] = luz; return j; };
  const nor = P.map((_, k) => { const a = P[Math.max(k - 1, 0)], b = P[Math.min(k + 1, P.length - 1)], dx = b[0] - a[0], dr = b[1] - a[1], l = Math.hypot(dx, dr) || 1; return [-dr / l, dx / l]; });
  const pinta = (k) => (P[k][1] <= tampa && P[k + 1][1] < tampa ? [C.preto, [0.028, 0.028, 0.03], 0.5] : [C.roda, [0.4, 0.4, 0.4], 0.4]);
  for (let k = 0; k + 1 < P.length; k++) {
    const t = pinta(k), fila = [k, k + 1].map((q) => Array.from({ length: n }, (_, g) => { const w = (g / n) * 2 * Math.PI, c = Math.cos(w), s = Math.sin(w); return por([P[q][0], P[q][1] * c, P[q][1] * s], [nor[q][0], nor[q][1] * c, nor[q][1] * s], ...t, P[q][2]); }));
    for (let g = 0; g < n; g++) { const h = (g + 1) % n, [a, b, c, d] = [fila[0][g], fila[0][h], fila[1][g], fila[1][h]]; o.idx.push(a, c, b); if (k + 2 < P.length) o.idx.push(b, c, d); }
  }
  // furo: oval preto deitado na rampa do disco, com um fio de lata clareando a beirada de dentro
  const F = 8, lados = [12, 7, 4][grau], xc = xf - (pesada ? 0.1115 : 0.0435), rc = (pesada ? 0.722 : 0.762) * aro, inc = pesada ? [0.93, 0.37] : [0.83, 0.56], breu = [C.preto, [0.004, 0.004, 0.004], 0.95];
  for (let f = 0; f < F; f++) {
    const w = ((f + 0.5) / F) * 2 * Math.PI, R = [0, Math.cos(w), Math.sin(w)], T = [0, -R[2], R[1]], N = [inc[0], inc[1] * R[1], inc[1] * R[2]], U = [-inc[1], inc[0] * R[1], inc[0] * R[2]];
    const oval = (esc, alt, cor) => { const v = Array.from({ length: lados }, (_, g) => { const q = (g / lados) * 2 * Math.PI, a = Math.cos(q) * 0.105 * aro * esc, b = Math.sin(q) * 0.056 * aro * esc; return por(soma([xc, rc * R[1], rc * R[2]], [0, 1, 2].map((e) => T[e] * a + U[e] * b + N[e] * alt)), N, ...cor, 0.9); }); for (let g = 1; g + 1 < lados; g++) o.idx.push(v[0], v[g + 1], v[g]); };
    if (!grau) oval(1.17, 0.0024, [C.roda, [0.4, 0.4, 0.4], 0.4]);
    oval(1, grau ? 0.003 : 0.0034, breu);
  }
  const Q = pesada ? 10 : 4, [fundo, longe, r, h] = pesada ? [0.098, 0.485, 0.016, 0.03] : [0.047, 0.345, 0.0105, 0.015];
  if (grau < 2) for (let f = 0; f < Q; f++) {
    const w = (f / Q) * 2 * Math.PI + 0.4, c = [xf - fundo, longe * aro * Math.cos(w), longe * aro * Math.sin(w)], cor = [C.metal, [0.3, 0.29, 0.27], 0.45], pt = (g, x) => { const q = (g / 6) * 2 * Math.PI; return [c[0] + x, c[1] + Math.cos(q) * r, c[2] + Math.sin(q) * r]; };
    for (let g = 0; g < 6; g++) { const q = ((g + 0.5) / 6) * 2 * Math.PI, N = [0, Math.cos(q), Math.sin(q)], v = [pt(g, 0), pt(g + 1, 0), pt(g + 1, h), pt(g, h)].map((p) => por(p, N, ...cor, 0.7)); o.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); }
    const v = Array.from({ length: 6 }, (_, g) => por(pt(g, h), [1, 0, 0], ...cor, 1)); for (let g = 1; g < 5; g++) o.idx.push(v[0], v[g], v[g + 1]);
  }
  return ao;
}
