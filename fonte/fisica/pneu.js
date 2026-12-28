// Borracha no chão. Curva mágica do Pacejka normalizada: s = 1 é o pico de aderência, passou disso o pneu canta.
import { sorteador } from '../base/matematica.js';

const B = 1.69, C = 1.45, E = -0.3;
/** 0..1 em função do escorregamento normalizado. Travou tudo (s ~10)? sobra uns 80%, e é por isso que existe ABS. */
export const curva = (s) => Math.sin(C * Math.atan(B * s - E * (B * s - Math.atan(B * s))));

/** [aderência seco, aderência molhado, resistência ao rolar, altura do ondulado (m), tamanho do ondulado (m), solto] */
export const SOLOS = {
  asfalto: [1, 0.74, 0.011, 0.0016, 1.1, 0],
  bloquete: [0.94, 0.66, 0.014, 0.0056, 0.42, 0],
  paralelepipedo: [0.86, 0.52, 0.018, 0.0135, 0.3, 0],
  concreto: [0.98, 0.76, 0.012, 0.0012, 2.4, 0],
  tinta: [0.93, 0.5, 0.011, 0.0012, 1.1, 0],
  calcada: [0.9, 0.62, 0.016, 0.003, 0.9, 0],
  terra: [0.7, 0.5, 0.032, 0.019, 1.7, 0.6],
  areia: [0.52, 0.6, 0.15, 0.024, 2.2, 1],
  grama: [0.62, 0.4, 0.06, 0.021, 1.9, 0.5],
  mato: [0.52, 0.36, 0.13, 0.05, 1.4, 0.7],
  rocha: [0.88, 0.55, 0.03, 0.05, 1.2, 0.1],
  brejo: [0.34, 0.26, 0.26, 0.03, 2, 1],
  agua: [0.45, 0.45, 0.2, 0.01, 2, 1],
};
const POR_PISO = ['asfalto', 'bloquete', 'paralelepipedo', 'asfalto', 'terra', 'areia'];
const FORA = ['agua', 'areia', 'grama', 'grama', 'mato', 'terra', 'rocha', 'calcada', 'terra', 'brejo', 'concreto'];
/** Superfície pelo que o mundo respondeu: tipo da malha da rua + piso, ou o uso do solo qdo tá fora dela. */
export function soloDe(tipo, piso) {
  if (tipo === 255) return FORA[piso] ?? 'terra';
  if (tipo === 2 || tipo === 3 || tipo === 6) return 'calcada';
  if (tipo === 5) return 'grama';
  if (tipo === 4) return 'terra';
  if (tipo === 7) return 'concreto';
  if (tipo === 8 && piso < 3) return 'tinta';
  return POR_PISO[piso] ?? 'asfalto';
}

/* ondulado do piso: 3 ondas somadas de um ruído 1D pré-sorteado. Barato e sem repetir na cara */
const RUIDO = Float32Array.from({ length: 1024 }, sorteador(2828));
export const onda = (v) => { const i = Math.floor(v), f = v - i, a = RUIDO[i & 1023]; return a + (RUIDO[(i + 1) & 1023] - a) * f * f * (3 - 2 * f) - 0.5; };
export const ondulado = (solo, x, z) => { const s = SOLOS[solo], k = 1 / s[4]; return s[3] * (onda(x * k + z * k * 0.37) + onda(z * k - x * k * 0.41 + 311) + 0.5 * onda((x + z) * k * 2.7)); };

/** Solo solto não tem pico: qto mais o pneu atravessa, mais terra ele empurra. É por isso que dá pra andar de lado na areia o dia inteiro. */
export const curvaSolta = (s) => 1.08 * Math.tanh(1.35 * s);

/** Borracha gosta de calor, mas nem tanto. Pneu de pista (frio) sofre gelado; o de rua só reclama qdo ferve. */
export function pega(pele, miolo, frio) {
  const t = pele * 0.6 + miolo * 0.4, k = (a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  return frio ? 1 - 0.12 * (1 - k(30, 72)) - 0.16 * k(116, 175) : 1 - 0.035 * (1 - k(18, 48)) - 0.15 * k(108, 180);
}

/** Água na pista pra quem não sente poça por poça: rival, trânsito e a conta de velocidade deles. */
export const laminaMedia = (molhado, poca = 0) => molhado * (0.45 + poca * 0.8);

/** Lâmina d'água (mm) → qto o pneu perde. Acima de ~85 km/h com poça de verdade ele esquia. */
export function aquaplana(lamina, v, desenho = 1) {
  if (lamina < 0.6 || v < 8) return 1;
  const k = Math.min(lamina, 8) / 2.5, critica = (27 * desenho) / (k > 1 ? k ** 0.25 : Math.sqrt(k)), x = (v - critica * 0.72) / (critica * 0.5);
  return x <= 0 ? 1 : x >= 1 ? 0.18 : 1 - 0.82 * x * x * (3 - 2 * x);
}
// RNCWEB
