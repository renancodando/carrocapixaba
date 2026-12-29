// Mobiliário de rua: poste, fio, semáforo, placa, ponto de ônibus, radar e guarda-sol.
import { gl, programa, criarMalha, desenhar, apagarMalha } from '../motor/gl.js';
import { caixaVisivel } from '../base/matematica.js';
import { Peca } from './peca.js';
import { MOLDES, Solto, derrubar } from '../fisica/solto.js';
import { FECHO } from './interdicao.js';

const ZINCO = [0.42, 0.43, 0.44], CONCRETO = [0.36, 0.345, 0.32], PRETO = [0.02, 0.02, 0.022], BRANCO = [0.7, 0.7, 0.68];
export const CICLO = 45;

/** 2 = verde, 1 = amarelo, 0 = vermelho. Gêmea da conta que tá no objeto.glsl. */
export function faseSemaforo(k, tempo) {
  const m = (a) => ((a % CICLO) + CICLO) % CICLO, t = m(m((tempo % 3600) + k * 7) - (k % 2 ? CICLO / 2 : 0));
  return t < 18 ? 2 : t < 21 ? 1 : 0;
}
/** nó + eixo da aproximação viram a chave do sinal: quem cruza tá sempre no contrário */
export const chaveSinal = (no, giro) => (no % 500) * 2 + (Math.abs(Math.round(giro / (Math.PI / 2))) % 2);

function modelos() {
  const metal = new Peca().tubo([[0, -0.3, 0], [0, 0.35, 0], [0, 0.36, 0], [0, 8, 0], [0, 8.9, 0.35], [0, 9.2, 1.1], [0, 9.3, 2.1]], [0.13, 0.13, 0.085, 0.06, 0.05, 0.042, 0.036], 7, 1, ZINCO).caixa([0, 9.31, 2.45], [0.28, 0.09, 0.72], 1, [0.3, 0.31, 0.33]);
  metal.quad(...[[-0.11, 2.15], [-0.11, 2.75], [0.11, 2.75], [0.11, 2.15]].map(([x, z]) => metal.por([x, 9.255, z], [0, -1, 0], 2, BRANCO)));
  const concreto = new Peca().tubo([[0, -0.3, 0], [0, 8.4, 0]], [0.17, 0.095], 8, 10, CONCRETO).caixa([0, 8.05, 0], [1.9, 0.1, 0.09], 9, [0.12, 0.09, 0.065]);
  for (const x of [-0.85, 0, 0.85]) concreto.tubo([[x, 8.08, 0], [x, 8.28, 0]], [0.05, 0.03], 5, 0, [0.16, 0.08, 0.05]);
  concreto.tubo([[0, 6.75, 0.08], [0, 7.25, 0.8], [0, 7.38, 1.5]], [0.03, 0.028, 0.026], 5, 1, ZINCO).caixa([0, 7.36, 1.75], [0.24, 0.1, 0.55], 1, [0.35, 0.36, 0.37]);
  concreto.quad(...[[-0.09, 1.52], [-0.09, 1.98], [0.09, 1.98], [0.09, 1.52]].map(([x, z]) => concreto.por([x, 7.3, z], [0, -1, 0], 2, BRANCO)));
  const trafo = new Peca().tubo([[0.42, 6.1, 0], [0.42, 6.15, 0], [0.42, 7.1, 0], [0.42, 7.18, 0]], [0.1, 0.3, 0.3, 0.12], 10, 0, [0.24, 0.27, 0.28]).caixa([0.16, 6.6, 0], [0.24, 0.12, 0.3], 1, ZINCO);
  for (const z of [-0.14, 0, 0.14]) trafo.tubo([[0.42, 7.15, z], [0.42, 7.42, z]], [0.035, 0.022], 5, 0, [0.2, 0.09, 0.05]);
  const longe = new Peca().tubo([[0, -0.3, 0], [0, 8.8, 0]], [0.12, 0.07], 4, 10, CONCRETO).tubo([[0, 7.6, 0], [0, 8.2, 2.2]], [0.04, 0.04], 3, 1, ZINCO).caixa([0, 8.22, 2.2], [0.24, 0.1, 0.6], 2, BRANCO);
  const sinal = new Peca().tubo([[0, -0.2, 0], [0, 5.9, 0], [-0.5, 6.15, 0], [-4.1, 6.3, 0]], [0.1, 0.08, 0.075, 0.05], 7, 1, ZINCO);
  for (const [x, y] of [[-3.7, 5.75], [0, 3.2]]) {
    sinal.caixa([x, y, 0.06], [0.36, 1.06, 0.2], 0, PRETO).caixa([x, y, 0], [0.62, 1.32, 0.02], 0, PRETO);
    [6, 7, 8].forEach((m, k) => sinal.chapa([x, y + 0.33 - k * 0.33, 0.17], 0.25, 0.25, m, BRANCO));
    for (let k = 0; k < 3; k++) sinal.caixa([x, y + 0.47 - k * 0.33, 0.25], [0.28, 0.02, 0.18], 0, PRETO);
  }
  const onibus = new Peca();
  for (const z of [-1.35, 1.35]) onibus.tubo([[1.15, -0.1, z], [1.15, 2.45, z]], [0.045], 6, 1, [0.2, 0.32, 0.42]);
  onibus.caixa([0.55, 2.5, 0], [1.6, 0.08, 3.3], 1, [0.14, 0.3, 0.45]).caixa([1.17, 1.35, 0], [0.02, 1.7, 2.6], 5, PRETO).caixa([0.85, 0.46, 0], [0.38, 0.05, 2.1], 9, [0.2, 0.13, 0.08]);
  for (const z of [-0.8, 0.8]) onibus.caixa([0.85, 0.22, z], [0.3, 0.44, 0.05], 1, ZINCO);
  onibus.tubo([[-0.05, -0.1, 1.9], [-0.05, 2.7, 1.9]], [0.03], 5, 1, ZINCO).chapa([-0.05, 2.4, 1.94], 0.55, 0.55, 3, BRANCO);
  const radar = new Peca().tubo([[0, -0.2, 0], [0, 4.6, 0]], [0.09, 0.075], 7, 1, ZINCO).caixa([0, 4.4, 0.05], [0.5, 0.42, 0.55], 0, [0.62, 0.62, 0.6]).chapa([-0.1, 4.42, 0.335], 0.2, 0.2, 5, PRETO).caixa([0, 3.4, 0], [0.34, 0.5, 0.25], 0, [0.5, 0.5, 0.48]).tubo([[0.6, -0.1, 4], [0.6, 2.9, 4]], [0.03], 5, 1, ZINCO).chapa([0.6, 2.6, 4.04], 0.75, 0.75, 3, BRANCO);
  const placa = new Peca().tubo([[0, -0.1, 0], [0, 2.75, 0]], [0.03], 5, 1, ZINCO).chapa([0, 2.45, 0.035], 0.72, 0.72, 3, BRANCO, 0.1);
  // guarda-sol: oito gomos com barriga entre as varetas. em cone liso parecia pião de plástico
  const ALUMINIO = [0.58, 0.59, 0.6], sol = new Peca().tubo([[0, -0.1, 0], [0.06, 2.36, 0], [0.063, 2.47, 0]], [0.019, 0.017, 0.007], 6, 1, ALUMINIO), copa = [[0.02, 2.41, 0.12, 0], [0.42, 2.31, 0.3, 0.02], [0.8, 2.15, 0.5, 0.06], [1.12, 1.94, 0.72, 0.1], [1.135, 1.8, 6, 0.3]];
  for (let k = 0; k < 8; k++) {
    const l = copa.map(([r, y, s, peso], n) => [0, 0.5, 1].map((u) => { const t = ((k + u) / 8) * 6.28318, m = u === 0.5, q = r * (m ? 0.935 : 1); return sol.por([0.06 + Math.cos(t) * q, y - (m ? 0.035 * r + (n === 4 ? 0.025 : 0) : 0), Math.sin(t) * q], [Math.cos(t) * s, 1, Math.sin(t) * s], 4, [k % 2, 0, 0], [u, n / 3], peso); }));
    for (let n = 0; n < 4; n++) for (let u = 0; u < 2; u++) sol.quad(l[n][u], l[n][u + 1], l[n + 1][u + 1], l[n + 1][u]);
  }
  // cadeira de praia de verdade: lona esticada em cano de alumínio, encosto caído pra trás e braço de plástico
  const cadeira = new Peca(), lona = [[0.29, 0.31], [0.1, 0.295], [-0.12, 0.285], [-0.24, 0.305], [-0.285, 0.44], [-0.335, 0.68], [-0.4, 0.94]], fila = lona.map(([z, y], n) => {
    const [z0, y0] = lona[Math.max(n - 1, 0)], [z1, y1] = lona[Math.min(n + 1, lona.length - 1)], N = [0, z0 - z1, y1 - y0], L = Math.hypot(...N), funda = n && n < 6 ? 0.018 : 0;
    return [-1, 0, 1].map((x) => cadeira.por([x * 0.25, y - (x ? 0 : (N[1] / L) * funda), z - (x ? 0 : (N[2] / L) * funda)], N, 4, [1, 1, 0], [x * 0.5 + 0.5, n * 0.2]));
  });
  for (let n = 0; n < 6; n++) for (let u = 0; u < 2; u++) cadeira.quad(fila[n][u], fila[n][u + 1], fila[n + 1][u + 1], fila[n + 1][u]);
  const cano = (...pts) => cadeira.tubo(pts, [0.011], 4, 1, ALUMINIO);
  for (const x of [-0.262, 0.262]) {
    cano([x, 0.31, 0.29], [x, 0.3, -0.25], [x, 0.94, -0.4]);
    cano([x, 0.53, 0.16], [x, 0, 0.27]); cano([x, 0.53, -0.2], [x, 0, -0.36]);
    cadeira.caixa([x * 1.03, 0.545, -0.06], [0.05, 0.02, 0.46], 0, [0.6, 0.6, 0.58]);
  }
  cano([-0.262, 0.94, -0.4], [0.262, 0.94, -0.4]); cano([-0.262, 0.31, 0.29], [0.262, 0.31, 0.29]); cano([-0.262, 0.02, -0.35], [0.262, 0.02, -0.35]);
  /* roça: mourão de eucalipto, esticador com a mão francesa e cupinzeiro */
  const MADEIRA = [0.3, 0.26, 0.2], mourao = new Peca().tubo([[0, -0.4, 0], [0, 0.6, 0.01], [0, 1.36, 0], [0, 1.4, 0]], [0.072, 0.066, 0.058, 0.03], 6, 12, MADEIRA), esticador = new Peca().tubo([[0, -0.5, 0], [0, 1.48, 0], [0, 1.53, 0]], [0.115, 0.1, 0.06], 7, 12, MADEIRA).tubo([[0, 0.05, 1.05], [0, 1.05, 0.06]], [0.05, 0.045], 5, 12, MADEIRA);
  const cupim = new Peca(), TERRA = [0.19, 0.118, 0.07], anel = [[0, 0.52], [0.17, 0.49], [0.37, 0.43], [0.55, 0.34], [0.69, 0.21], [0.76, 0.03]];
  anel.forEach(([y, r], k) => { for (let a = 0; a < 9; a++) { const t = (a / 9) * 6.28318, s = 1 + 0.14 * Math.sin(t * 2 + k * 0.9) + 0.1 * Math.sin(t * 5 + k * 2.1); cupim.por([Math.cos(t) * r * s, (y - (k ? 0 : 0.12)) * (1 + 0.1 * Math.sin(t * 3 + 1)), Math.sin(t) * r * s], [Math.cos(t), 0.15 + k * k * 0.12, Math.sin(t)], 13, TERRA); if (k) { const p = (k - 1) * 9 + a, q = (k - 1) * 9 + ((a + 1) % 9); cupim.quad(p, p + 9, q + 9, q); } } });
  /* pista fechada: barreira de plástico cheia d'água, cavalete zebrado, placa de obra e, na roça, porteira de tábua */
  const LARANJA = [0.9, 0.2, 0.015], jersey = new Peca(), corte = [[0.3, 0], [0.3, 0.1], [0.15, 0.36], [0.1, 0.84], [-0.1, 0.84], [-0.15, 0.36], [-0.3, 0.1], [-0.3, 0]];
  for (let k = 0; k < corte.length - 1; k++) {
    const [z0, y0] = corte[k], [z1, y1] = corte[k + 1], n = [0, z0 - z1, y1 - y0];
    jersey.quad(...[[0.98, y0, z0], [0.98, y1, z1], [-0.98, y1, z1], [-0.98, y0, z0]].map((p) => jersey.por(p, n, 14, BRANCO)));
  }
  for (const s of [1, -1]) { const q = corte.map(([z, y]) => jersey.por([0.98 * s, y, z], [s, 0, 0], 14, BRANCO)); for (let k = 0; k < 3; k++) jersey.quad(q[k], q[k + 1], q[6 - k], q[7 - k]); }
  for (const x of [-0.5, 0.5]) jersey.caixa([x, 0.05, 0], [0.34, 0.1, 0.62], 14, [0.02, 0.02, 0.02]);
  const cavalete = new Peca();
  for (const y of [0.34, 0.7, 1.06]) cavalete.caixa([0, y, 0.05], [1.5, 0.2, 0.025], 15, BRANCO);
  for (const x of [-0.62, 0.62]) cavalete.tubo([[x, 0, 0.27], [x, 1.2, 0.03]], [0.022], 4, 1, ZINCO).tubo([[x, 0, -0.33], [x, 1.2, 0.01]], [0.022], 4, 1, ZINCO);
  cavalete.caixa([0, 0.2, -0.02], [1.24, 0.03, 0.03], 1, ZINCO);
  const aviso = new Peca().chapa([0, 1.86, 0.03], 0.95, 0.95, 3, BRANCO, 0.04).tubo([[0, -0.2, 0], [0, 2.3, 0]], [0.032], 5, 1, ZINCO), TABUA = [0.21, 0.165, 0.12], porteira = new Peca();
  for (const y of [0.3, 0.55, 0.8, 1.05, 1.3]) porteira.caixa([0, y, 0], [2.92, 0.13, 0.028], 16, TABUA);
  for (const x of [-1.4, 0, 1.4]) porteira.caixa([x, 0.8, 0.03], [0.11, 1.2, 0.034], 16, TABUA);
  { const q = Math.atan2(0.98, 1.34), c = Math.cos(q) * 0.83, s = Math.sin(q) * 0.83, l = 0.055; for (const m of [-1, 1]) porteira.quad(...[[-c - s * l, -s + c * l], [c - s * l, s + c * l], [c + s * l, s - c * l], [-c + s * l, -s - c * l]].map(([x, y]) => porteira.por([m * 0.7 + x * m, 0.8 + y, 0.05], [0, 0, 1], 16, TABUA))); }
  return { metal, concreto, trafo, longe, sinal, onibus, radar, placa, sol, cadeira, mourao, esticador, cupim, jersey, cavalete, aviso, porteira };
}
/** O que o carro derruba, e onde a cadeirinha fica em volta do guarda-sol. */
const DA_PRAIA = ['sol', 'cadeira'], CAI = ['placa', ...DA_PRAIA, 'mourao', 'esticador', 'cavalete'];
const casa = (x, z) => (x >> 4) * 256 + (z >> 4);
function* perto(grade, x, z, r = 4) { for (let i = (x - r) >> 4; i <= (x + r) >> 4; i++) for (let j = (z - r) >> 4; j <= (z + r) >> 4; j++) { const l = grade.get(i * 256 + j); if (l) yield* l; } }
/** O arame de A até B passa por dentro da planta do carro? */
function cruza(c, A, B) {
  if (Math.abs(c.p[1] - A[1]) > 1.8) return false;
  const loc = (d, e) => (d[0] - c.p[0]) * e[0] + (d[2] - c.p[2]) * e[2];
  let t0 = 0, t1 = 1;
  for (const [e, m] of [[c.X, c.meta.larg / 2], [c.Z, c.meta.compr / 2]]) {
    const a = loc(A, e), d = loc(B, e) - a;
    if (Math.abs(d) < 1e-6) { if (Math.abs(a) > m) return false; continue; }
    t0 = Math.max(t0, Math.min((-m - a) / d, (m - a) / d)); t1 = Math.min(t1, Math.max((-m - a) / d, (m - a) / d));
  }
  return t0 <= t1;
}
export const CADEIRAS = [[-0.75, 0.55], [0.8, 0.6]];

export default class Objetos {
  constructor(mundo, nivel) {
    this.mundo = mundo;
    this.raio = { 420: 260, 700: 380, 1100: 520, 1600: 700 }[nivel.alcanceArv] ?? 380;
    this.p = { objeto: programa('objeto', { SOMBRA_LEVE: true }), sombra: programa('objeto', { PASSE_SOMBRA: true }), solto: programa('objeto', { SOLTO: true, SOMBRA_LEVE: true }), soltoSombra: programa('objeto', { SOLTO: true, PASSE_SOMBRA: true }), fio: programa('fio'), arame: programa('arame'), lume: programa('lume') };
    this.roca = { 420: 170, 700: 240, 1100: 320, 1600: 440 }[nivel.alcanceArv] ?? 240; // até onde mourão e cupinzeiro valem o triângulo
    this.arames = criarMalha([{ buffer: (this.vaos = gl.createBuffer()), passo: 24, campos: [[0, 3, gl.FLOAT, 0, false, 1], [1, 3, gl.FLOAT, 12, false, 1]] }], null);
    this.arames.qtd = 0;
    const pecas = modelos();
    this.m = Object.fromEntries(Object.entries(pecas).map(([k, p]) => [k, p.malha()]));
    this.caidas = Object.fromEntries(CAI.map((k) => [k, pecas[k].malha()]));
    this.soltos = [];
    this.blocos = new Map();
    this.base = null;
    this.acesas = 0;
    this.praia = 1;
    this.lona = new Float32Array([0.62, 0.05, 0.04, 0.72, 0.72, 0.7, 0.05, 0.18, 0.5, 0.75, 0.5, 0.03, 0.04, 0.32, 0.16, 0.72, 0.24, 0.03, 0.5, 0.06, 0.2, 0.05, 0.4, 0.45]);
  }

  entrou(b) {
    const l = [], P = b.postes, r = b.rede;
    for (let i = 0; i < P.length; i += 9) {
      const base = [P[i] + b.ox, P[i + 1], P[i + 2] + b.oz, P[i + 3], 0, 0, 0, 125];
      l.push([P[i + 4] ? 'metal' : 'concreto', base], ['longe', base]);
      if (P[i + 8]) l.push(['trafo', base]);
    }
    for (let i = 0; i < b.sinais.length; i += 6) {
      const s = b.sinais, t = s[i + 4];
      l.push([t === 1 ? 'sinal' : t === 3 ? 'onibus' : 'radar', [s[i] + b.ox, s[i + 1], s[i + 2] + b.oz, s[i + 3], 0, t === 1 ? chaveSinal(s[i + 5], s[i + 3]) : 0, t === 3 ? 8 : 2, t === 1 ? 320 : 200]]);
    }
    for (let i = 0; i < b.sois.length; i += 5) {
      const s = b.sois, x = s[i] + b.ox, z = s[i + 2] + b.oz, g = s[i + 3], c = Math.cos(g), q = Math.sin(g), tom = Math.min(s[i + 4], 0.99);
      l.push(['sol', [x, s[i + 1], z, g, tom, 0, 0, 240]]);
      for (const [a, k] of CADEIRAS) l.push(['cadeira', [x + c * a + q * k, s[i + 1], z - q * a + c * k, g, tom, 0, 0, 150]]);
    }
    const vaos = [], C = b.cercas ?? [], K = b.cupins ?? [];
    for (let i = 0, ant = null; i < C.length; i += 6) {
      const tom = Math.abs(Math.sin(C[i] * 3.7 + C[i + 2] * 9.1)), e = [C[i + 4] ? 'esticador' : 'mourao', [C[i] + b.ox, C[i + 1], C[i + 2] + b.oz, C[i + 3], tom * 0.99, 0.92 + tom * 0.14, 0, this.roca]];
      l.push(e);
      if (ant) vaos.push([ant, e]);
      ant = C[i + 5] ? e : null;
    }
    for (let i = 0, F = b.fecho ?? []; i < F.length; i += 6) {
      const t = FECHO[F[i]], aviso = t === 'aviso', roca = t === 'esticador' || t === 'mourao', e = [t, [F[i + 1] + b.ox, F[i + 2], F[i + 3] + b.oz, F[i + 4], aviso ? 0 : F[i + 5], 1, aviso ? F[i + 5] : 0, roca ? this.roca : 260]];
      l.push(e);
      if (t === 'mourao') vaos.push([l.at(-2), e]);
    }
    for (let i = 0; i < K.length; i += 5) l.push(['cupim', [K[i] + b.ox, K[i + 1], K[i + 2] + b.oz, K[i + 3], (K[i + 3] * 5.3) % 1, K[i + 4], 0, this.roca]]);
    // placa sai da própria rua: velocidade da via, PARE de quem não tem preferência, lombada e praia
    const poe = (v, s, sentido, placa, folga = 0.7) => {
      let k = v.i0;
      while (k < v.i1 - 2 && r.pts[(k + 1) * 4 + 2] < s) k++;
      const o = k * 4, dx = r.pts[o + 4] - r.pts[o], dz = r.pts[o + 5] - r.pts[o + 1], L = Math.hypot(dx, dz) || 1, f = (s - r.pts[o + 2]) / L, tx = (dx / L) * sentido, tz = (dz / L) * sentido;
      const x = r.pts[o] + dx * f - tz * (v.meia + folga), z = r.pts[o + 1] + dz * f + tx * (v.meia + folga);
      if (!(x > 1 && z > 1 && x < 1023 && z < 1023)) return; // escrito assim de propósito: rua de um ponto só dá NaN e cai fora aqui
      l.push(['placa', [x + b.ox, null, z + b.oz, Math.atan2(-tx, -tz), 0, 0, placa, 150]]);
    };
    r.vias.forEach((v, i) => {
      if (v.ponte || v.alca || v.rotatoria || v.classe > 5) return;
      const f = v.urbana ? 0.7 : 1.9, sent = v.mao ? [1] : [1, -1];
      if (v.classe <= 2 && v.L > 160 && i % 2 === 0) for (const q of sent) poe(v, v.L * (q > 0 ? 0.3 : 0.7), q, v.vmax >= 100 ? 4 : v.vmax >= 80 ? 3 : v.vmax >= 60 ? 2 : 1, f);
      if (v.classe > 2 && v.classe < 5 && v.L > 45) { if (v.cedeB) poe(v, v.t1 - 2.2, 1, 0, f); if (v.cedeA && !v.mao) poe(v, v.t0 + 2.2, -1, 0, f); }
      for (const s of v.lombas ?? []) for (const q of sent) poe(v, Math.max(1, Math.min(v.L - 1, s - q * 28)), q, 5, f);
    });
    const s = {};
    for (const [, d] of l) if (d[1] === null) { this.mundo.chao(d[0], d[2], 1e4, s); d[1] = s.y ?? 0; }
    const g = { b, l, vaos, folga: b.fecho?.length ? 90 : 5, telas: new Map(), cai: l.filter(([t]) => CAI.includes(t)), grade: new Map() };
    // fazenda tem milhar de mourão por bloco: cada carro só pergunta pros da casinha dele
    const guarda = (m, x, z, i) => { const q = casa(x - b.ox, z - b.oz), c = m.get(q); if (c) c.push(i); else m.set(q, [i]); };
    for (const i of g.cai) guarda(g.grade, i[1][0], i[1][2], i);
    for (const v of vaos) guarda(g.telas, (v[0][1][0] + v[1][1][0]) / 2, (v[0][1][2] + v[1][1][2]) / 2, v);
    if (b.fios.length) g.fios = criarMalha([{ dados: b.fios, passo: 24, campos: [[0, 3, gl.FLOAT, 0, false, 4], [1, 3, gl.FLOAT, 12, false, 4]] }], null, gl.TRIANGLE_STRIP);
    const luz = [];
    for (let i = 0; i < P.length; i += 9) if (P[i + 7]) { const c = P[i + 4] ? 2.45 : 1.75; luz.push(P[i] + Math.sin(P[i + 3]) * c, P[i + 1] + (P[i + 4] ? 9.25 : 7.3), P[i + 2] + Math.cos(P[i + 3]) * c); }
    if (luz.length) { g.lumes = criarMalha([{ dados: new Float32Array(luz), passo: 12, campos: [[0, 3, gl.FLOAT, 0]] }], null, gl.POINTS); g.nl = luz.length / 3; }
    this.blocos.set(b.k, g);
    this.base = null;
  }

  saiu(b) {
    const g = this.blocos.get(b.k);
    if (g?.fios) apagarMalha(g.fios);
    if (g?.lumes) apagarMalha(g.lumes);
    this.blocos.delete(b.k);
    this.soltos = this.soltos.filter((o) => o.bloco !== b.k);
  }

  /** Placa, guarda-sol e cadeira no caminho: encostou, vai junto. */
  derrubar(corpos, dt, aviso) {
    for (const g of this.blocos.values()) {
      for (const c of corpos) {
        const x = c.p[0], z = c.p[2], b = g.b;
        if (c.dormindo || c.vel < 0.4 || x < b.ox - g.folga || z < b.oz - g.folga || x > b.ox + 1024 + g.folga || z > b.oz + 1024 + g.folga) continue;
        for (const i of perto(g.grade, x - b.ox, z - b.oz)) {
          const d = i[1];
          if (i.caiu || !(Math.abs(d[0] - x) < 4 && Math.abs(d[2] - z) < 4) || (DA_PRAIA.includes(i[0]) && !this.praia)) continue;
          const o = new Solto(i[0], d[0], d[1], d[2], d[3], { bloco: b.k, cor: d[6] + d[4] }), f = o.bater(c, dt);
          if (!f) continue;
          i.caiu = true;
          this.base = null;
          this.soltos.push(o);
          if (this.soltos.length > 40) this.soltos.shift();
          aviso?.(o, c, f);
        }
        for (const v of perto(g.telas, x - b.ox, z - b.oz)) if (!v[0].caiu && !v[1].caiu && cruza(c, v[0][1], v[1][1])) this.arrastar(v, c, b.k, aviso);
      }
    }
    derrubar(this.soltos, corpos, dt, this.mundo, aviso);
  }

  /** Arame não deixa ninguém passar no meio: estica, arranca os dois mourões e vem todo mundo junto. */
  arrastar(vao, c, bloco, aviso) {
    const v = c.vel, dx = c.v[0] / v, dz = c.v[2] / v, J = Math.min(vao.reduce((s, [t]) => s + MOLDES[t].prende * 0.55, 120), c.f.massa * v * 0.6), meio = vao[0][1].map((q, k) => (q + vao[1][1][k]) / 2);
    c.impulso(-dx * J, 0, -dz * J, c.Z[0] * c.meta.compr * 0.4, 0.1, c.Z[2] * c.meta.compr * 0.4);
    for (const e of vao) {
      const d = e[1], o = new Solto(e[0], d[0], d[1], d[2], d[3], { bloco, cor: d[6] + d[4] }), k = 0.42 + Math.random() * 0.2;
      e.caiu = true;
      o.soltar();
      o.v = [dx * v * k, 0.8 + v * 0.05, dz * v * k]; o.w = [dz * v * 0.5, (Math.random() - 0.5) * 3, -dx * v * 0.5];
      this.soltos.push(o);
      if (this.soltos.length > 40) this.soltos.shift();
    }
    this.base = null;
    aviso?.({ tipo: 'arame', f: { prende: 260 }, x: meio[0], y: meio[1] + 0.7, z: meio[2] }, c, Math.min(v, 14));
  }

  /** Prefeitura passou de madrugada e botou tudo de pé. */
  arrumar() { for (const g of this.blocos.values()) for (const i of g.cai) i.caiu = false; this.soltos = []; this.base = null; }

  quadro(cam, dt, est) {
    this.acesas = est.acesas;
    const praia = est.astros.sol.el > 8 && est.clima.chuva < 0.3 ? 1 : 0, p = cam.pos;
    for (const [k, m] of Object.entries(this.caidas)) {
      const q = this.soltos.filter((o) => o.tipo === k && Math.hypot(o.x - p[0], o.z - p[2]) < 160).flatMap((o) => [o.x - p[0], o.y - p[1], o.z - p[2], o.cor, ...o.q]);
      m.qtd = q.length / 8;
      if (!m.qtd) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, m.inst);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(q), gl.DYNAMIC_DRAW);
    }
    if (this.base && praia === this.praia && Math.hypot(p[0] - this.base[0], p[2] - this.base[2]) < 12) return;
    this.praia = praia;
    this.base = [...p];
    const l = Object.fromEntries(Object.keys(this.m).map((k) => [k, []]));
    for (const g of this.blocos.values()) {
      if (this.mundo.distancia(g.b, p) > this.raio) continue;
      for (const i of g.l) {
        const [t, d] = i;
        if (i.caiu) continue;
        const x = d[0] - p[0], z = d[2] - p[2], r = Math.hypot(x, z);
        if (t === 'longe' ? r < 118 || r > this.raio : r > d[7] + 14) continue;
        if ((t === 'sol' || t === 'cadeira') && !praia) continue;
        l[t].push(x, d[1] - p[1], z, d[3], d[4], d[5], d[6], t === 'longe' ? this.raio : d[7]);
      }
    }
    /* arame só entre dois mourões de pé */
    const fio = [];
    for (const g of this.blocos.values()) if (g.vaos.length && this.mundo.distancia(g.b, p) < 132) for (const [a, c] of g.vaos) {
      const A = a[1], B = c[1], x = A[0] - p[0], z = A[2] - p[2];
      if (x * x + z * z < 17500 && !a.caiu && !c.caiu) fio.push(x, A[1] - p[1], z, B[0] - p[0], B[1] - p[1], B[2] - p[2]);
    }
    this.arames.qtd = fio.length / 6;
    if (fio.length) { gl.bindBuffer(gl.ARRAY_BUFFER, this.vaos); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(fio), gl.DYNAMIC_DRAW); }
    for (const [k, q] of Object.entries(l)) {
      const m = this.m[k];
      m.qtd = q.length / 8;
      if (!m.qtd) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, m.inst);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(q), gl.DYNAMIC_DRAW);
    }
  }

  todos(p, cam, sombra) {
    p.v3('uBase', this.base[0] - cam.pos[0], this.base[1] - cam.pos[1], this.base[2] - cam.pos[2]);
    for (const [k, m] of Object.entries(this.m)) if (m.qtd && !(sombra && k === 'longe')) desenhar(m, 0, m.n, m.qtd);
  }

  sombra(cam, c) {
    if (!this.base || c > 1) return;
    gl.disable(gl.CULL_FACE);
    this.todos(this.p.sombra.usar(), cam, true);
    this.tombados(this.p.soltoSombra);
    gl.enable(gl.CULL_FACE);
  }

  opaco(cam) {
    if (!this.base) return;
    gl.disable(gl.CULL_FACE);
    this.todos(this.p.objeto.usar().f('uAcesas', this.acesas).vs('uLona', this.lona, 3).tex('tPlacas', this.mundo.mat.placas), cam);
    if (this.soltos.length) this.tombados(this.p.solto, (p) => p.f('uAcesas', 0).vs('uLona', this.lona, 3).tex('tPlacas', this.mundo.mat.placas));
    gl.enable(gl.CULL_FACE);
  }

  tombados(p, amarra) {
    if (!this.soltos.length) return;
    p.usar();
    amarra?.(p);
    for (const m of Object.values(this.caidas)) if (m.qtd) desenhar(m, 0, m.n, m.qtd);
  }

  transparente(cam) {
    const pixel = (2 * Math.tan(cam.fov / 2)) / cam.altPx;
    let p = this.p.fio.usar().f('uPixel', pixel);
    gl.disable(gl.CULL_FACE);
    const ve = (b) => caixaVisivel(cam.planos, b.ox + 512 - cam.pos[0], (b.min + b.max) / 2 + 6 - cam.pos[1], b.oz + 512 - cam.pos[2], 530, (b.max - b.min) / 2 + 12, 530);
    for (const { b, fios } of this.blocos.values()) {
      if (!fios || this.mundo.distancia(b, cam.pos) > 420 || !ve(b)) continue;
      p.v3('uBloco', b.ox - cam.pos[0], -cam.pos[1], b.oz - cam.pos[2]);
      desenhar(fios, 0, 22, (b.fios.length / 6) * 4);
    }
    if (this.arames.qtd && this.base) {
      p = this.p.arame.usar().f('uPixel', pixel).v3('uBase', this.base[0] - cam.pos[0], this.base[1] - cam.pos[1], this.base[2] - cam.pos[2]);
      desenhar(this.arames, 0, 24, this.arames.qtd);
    }
    if (this.acesas > 0.01) {
      p = this.p.lume.usar().v4('uForca', 2600 * this.acesas, 1 / pixel, 9, 5000);
      gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
      for (const g of this.blocos.values()) if (g.lumes && ve(g.b)) { p.v3('uBloco', g.b.ox - cam.pos[0], -cam.pos[1], g.b.oz - cam.pos[2]); desenhar(g.lumes, 0, g.nl); }
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    }
    gl.enable(gl.CULL_FACE);
  }
}
// RNCWEB
