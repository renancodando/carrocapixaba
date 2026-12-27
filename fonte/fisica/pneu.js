// Borracha no chão. Curva mágica do Pacejka normalizada: s = 1 é o pico de aderência, passou disso o pneu canta.
import { sorteador } from '../base/matematica.js';

const B = 1.69, C = 1.45, E = -0.3;
/** 0..1 em função do escorregamento normalizado. Travou tudo (s ~10)? sobra uns 80%, e é por isso que existe ABS. */
export const curva = (s) => Math.sin(C * Math.atan(B * s - E * (B * s - Math.atan(B * s))));

/** [aderência seco, aderência molhado, resistência ao rolar, altura do ondulado (m), tamanho do ondulado (m), solto] */
export const SOLOS = {
  asfalto: [1, 0.74, 0.011, 0.0016, 1.1, 0],
  bloquete: [0.94, 0.66, 0.014, 0.0045, 0.42, 0],
  paralelepipedo: [0.86, 0.52, 0.018, 0.0105, 0.3, 0],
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
const onda = (v) => { const i = Math.floor(v), f = v - i, a = RUIDO[i & 1023]; return a + (RUIDO[(i + 1) & 1023] - a) * f * f * (3 - 2 * f) - 0.5; };
export const ondulado = (solo, x, z) => { const s = SOLOS[solo], k = 1 / s[4]; return s[3] * (onda(x * k + z * k * 0.37) + onda(z * k - x * k * 0.41 + 311) + 0.5 * onda((x + z) * k * 2.7)); };

/** Lâmina d'água (mm) → qto o pneu perde. Acima de ~85 km/h com poça de verdade ele esquia. */
export function aquaplana(lamina, v, desenho = 1) {
  if (lamina < 0.6 || v < 8) return 1;
  const critica = (27 * desenho) / Math.sqrt(Math.min(lamina, 8) / 2.5), x = (v - critica * 0.72) / (critica * 0.5);
  return x <= 0 ? 1 : x >= 1 ? 0.18 : 1 - 0.82 * x * x * (3 - 2 * x);
}
// RNCWEB
