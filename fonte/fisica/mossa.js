// Lata cede. A frente do carro é uma sanfona com prazo de validade: dobra meio metro e estica a pancada por um décimo de segundo. Sem isso muro vira tecla de pausa.

/** [até onde dobra (m), quanto segura de saída (m/s² por quilo do carro), quanto endurece por metro e o paredão do fim, qdo o motor encosta no painel] */
const FRENTE = [0.6, 110, 700, 6000], TRAS = [0.48, 90, 700, 9000], LADO = [0.27, 75, 1000, 22000];

/** Do mundo pro espaço do carro, só a rotação. */
export const dentro = ({ X, Y, Z }, x, y, z) => [x * X[0] + y * X[1] + z * X[2], x * Y[0] + y * Y[1] + z * Y[2], x * Z[0] + y * Z[1] + z * Z[2]];

/** Força por quilo que a chapa aguenta antes de ceder mais um dedo. Acabou a sanfona, quem recebe é o bloco do motor, e esse não negocia. n empurra o carro, então pancada de frente tem n[2] negativo. */
export function aguenta(n, fundo) {
  const k = n[2] * n[2], P = n[2] < 0 ? FRENTE : TRAS, [lim, a, b, c] = P.map((v, i) => LADO[i] + (v - LADO[i]) * k);
  return fundo >= lim ? Infinity : a + b * fundo + c * fundo ** 3;
}

/** Quanto a lata já tá pra dentro naquele ponto e naquele rumo. É a mesma conta do amassado.glsl: o que bate é o que aparece. */
export function cedido(c, l, n) {
  let s = 0;
  for (const { p, n: m, fundo, larg } of c.mossas) {
    const k = m[0] * n[0] + m[1] * n[1] + m[2] * n[2];
    if (k <= 0) continue;
    const dx = l[0] - p[0], dz = l[2] - p[2], h = Math.hypot(m[0], m[2]) || 1, t = Math.max(0, Math.abs(dx * m[2] - dz * m[0]) / h - larg), f = Math.max(0, dx * m[0] + dz * m[2]);
    s += fundo * k * Math.exp(-6 * t * t - Math.min(6, 1.1 / (fundo * fundo)) * f * f);
  }
  return s;
}

/** Tamanho do estrago naquele ponto, venha de onde vier. Lente acima de 13 cm não acende mais. */
export const estrago = (c, l) => c.mossas.reduce((s, a) => s + cedido({ mossas: [a] }, l, a.n), 0);

/** Empurra a chapa mais um pouco: engorda a mossa que já tá ali ou abre outra. larg e altu são meias medidas da parte reta. */
export function afundar(c, p, n, quanto, larg = 0.12, altu = 0) {
  const M = c.mossas, h = Math.hypot(n[0], n[2]) || 1;
  let a = M.find((a) => a.n[0] * n[0] + a.n[1] * n[1] + a.n[2] * n[2] > 0.9 && Math.abs(a.larg - larg) < 0.35 && Math.abs((a.p[0] - p[0]) * n[2] - (a.p[2] - p[2]) * n[0]) / h < 0.35 && Math.abs(a.p[1] - p[1]) < 0.35);
  if (!a) {
    if (M.length > 5) M.sort((a, b) => a.fundo - b.fundo).shift();
    M.push((a = { p, n, fundo: 0, larg, altu }));
  }
  a.fundo = Math.min(0.62, a.fundo + quanto);
}
// RNCWEB
