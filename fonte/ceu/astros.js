// Sol, lua, planetas e estrelas no lugar certo do céu capixaba, a partir da hora UTC.
import { RAD, limitar } from '../base/matematica.js';

const GRAU = 180 / Math.PI;
const sen = (g) => Math.sin(g * RAD), cos = (g) => Math.cos(g * RAD);
const volta = (g) => ((g % 360) + 360) % 360;

/** Dias desde J2000. */
export const diasJ2000 = (ms) => ms / 86400000 + 2440587.5 - 2451545;
/** Tempo sideral local em graus. */
export const sideral = (d, lon) => volta(280.46061837 + 360.98564736629 * d + lon);

function equatorial(lon, lat, d) {
  const e = 23.439 - 0.0000004 * d;
  const x = cos(lat) * cos(lon), y = cos(e) * cos(lat) * sen(lon) - sen(e) * sen(lat), z = sen(e) * cos(lat) * sen(lon) + cos(e) * sen(lat);
  return { ar: Math.atan2(y, x) * GRAU, dec: Math.asin(limitar(z, -1, 1)) * GRAU };
}

function solEcliptica(d) {
  const g = 357.528 + 0.9856003 * d;
  return { lon: volta(280.46 + 0.9856474 * d + 1.915 * sen(g) + 0.02 * sen(2 * g)), dist: 1.00014 - 0.01671 * cos(g) - 0.00014 * cos(2 * g) };
}

// termos do Meeus (47.A/47.B) que valem a pena. o resto é menor que a grossura de um fio de cabelo no céu
const LUA_LON = [
  [0, 0, 1, 0, 6.288774, -20905.355], [2, 0, -1, 0, 1.274027, -3699.111], [2, 0, 0, 0, 0.658314, -2955.968], [0, 0, 2, 0, 0.213618, -569.925],
  [0, 1, 0, 0, -0.185116, 48.888], [0, 0, 0, 2, -0.114332, -3.149], [2, 0, -2, 0, 0.058793, 246.158], [2, -1, -1, 0, 0.057066, -152.138],
  [2, 0, 1, 0, 0.053322, -170.733], [2, -1, 0, 0, 0.045758, -204.586], [0, 1, -1, 0, -0.040923, -129.62], [1, 0, 0, 0, -0.03472, 108.743],
  [0, 1, 1, 0, -0.030383, 104.755], [2, 0, 0, -2, 0.015327, 10.321], [0, 0, 1, 2, -0.012528, 0], [0, 0, 1, -2, 0.01098, 79.661],
  [4, 0, -1, 0, 0.010675, -34.782], [0, 0, 3, 0, 0.010034, -23.21], [4, 0, -2, 0, 0.008548, -21.636], [2, 1, -1, 0, -0.007888, 24.208],
];
const LUA_LAT = [
  [0, 0, 0, 1, 5.128122], [0, 0, 1, 1, 0.280602], [0, 0, 1, -1, 0.277693], [2, 0, 0, -1, 0.173237], [2, 0, -1, 1, 0.055413], [2, 0, -1, -1, 0.046271],
  [2, 0, 0, 1, 0.032573], [0, 0, 2, 1, 0.017198], [2, 0, 1, -1, 0.009266], [0, 0, 2, -1, 0.008822], [2, -1, 0, -1, 0.008216], [2, 0, -2, -1, 0.004324],
];
function luaEcliptica(d) {
  const t = d / 36525;
  const L = 218.3164477 + 481267.88123421 * t, D = 297.8501921 + 445267.1114034 * t, M = 357.5291092 + 35999.0502909 * t;
  const Ml = 134.9633964 + 477198.8675055 * t, F = 93.272095 + 483202.0175233 * t;
  let lon = 0, r = 0, lat = 0;
  for (const [a, b, c, e, l, q] of LUA_LON) {
    const x = a * D + b * M + c * Ml + e * F;
    lon += l * sen(x);
    r += q * cos(x);
  }
  for (const [a, b, c, e, l] of LUA_LAT) lat += l * sen(a * D + b * M + c * Ml + e * F);
  return { lon: volta(L + lon), lat, dist: 385000.56 + r };
}

/** Equatorial → vetor do jogo (x leste, y cima, z sul), já com a convergência do UTM. */
export function paraCeu(ar, dec, tsl, lat, conv) {
  const h = tsl - ar;
  const el = Math.asin(limitar(sen(lat) * sen(dec) + cos(lat) * cos(dec) * cos(h), -1, 1)) * GRAU;
  const az = Math.atan2(-cos(dec) * sen(h), sen(dec) * cos(lat) - cos(dec) * cos(h) * sen(lat)) * GRAU;
  return { az: volta(az), el, dir: vetor(az - conv, el) };
}
export const vetor = (az, el) => [sen(az) * cos(el), sen(el), -cos(az) * cos(el)];
const refracao = (el) => (el < -1.2 ? 0 : 1.02 / Math.tan((el + 10.3 / (el + 5.11)) * RAD) / 60);

export const convergencia = (lon, lat) => Math.atan(Math.tan((lon + 39) * RAD) * sen(lat)) * GRAU;

/** Matriz 3x3 (coluna) que leva o céu equatorial pro referencial do jogo. As estrelas todas giram com ela. */
export function matrizEstrelas(tsl, lat, conv) {
  const m = new Float32Array(9);
  [[0, 0], [90, 0], [0, 90]].forEach(([ar, dec], i) => m.set(paraCeu(ar, dec, tsl, lat, conv).dir, i * 3));
  return m;
}

// elementos médios do JPL (1800–2050). precisão de sobra pra apontar o dedo e falar "ó lá Vênus"
const PLANETAS = [
  ['Vênus', 0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255, 58517.81538729, 0.00268329, -0.27769418, -4.4, [1, .97, .88]],
  ['Marte', 1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 19140.30268499, 0.44441088, -0.29257343, 0.4, [1, .62, .38]],
  ['Júpiter', 5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, 3034.74612775, 0.21252668, 0.20469106, -2.4, [1, .93, .82]],
  ['Saturno', 9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, 1222.49362201, -0.41897216, -0.28867794, 0.6, [1, .9, .7]],
];
const TERRA = [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0, 35999.37244981, 0.32327364, 0];
function helio([a, e, i, L, w, no, dL, dw, dn], t) {
  L += dL * t; w += dw * t; no += dn * t;
  const M = volta(L - w);
  let E = M + e * GRAU * sen(M);
  for (let k = 0; k < 5; k++) E += (M - (E - e * GRAU * sen(E))) / (1 - e * cos(E));
  const x = a * (cos(E) - e), y = a * Math.sqrt(1 - e * e) * sen(E), p = w - no;
  const cp = cos(p), sp = sen(p), cn = cos(no), sn = sen(no), ci = cos(i), si = sen(i);
  return [(cp * cn - sp * sn * ci) * x + (-sp * cn - cp * sn * ci) * y, (cp * sn + sp * cn * ci) * x + (-sp * sn + cp * cn * ci) * y, sp * si * x + cp * si * y];
}

/** Estado completo do céu pra um instante e lugar. */
export function astros(ms, lat, lon) {
  const d = diasJ2000(ms), tsl = sideral(d, lon), conv = convergencia(lon, lat);
  const se = solEcliptica(d), le = luaEcliptica(d);
  const seq = equatorial(se.lon, 0, d), leq = equatorial(le.lon, le.lat, d);
  const sol = paraCeu(seq.ar, seq.dec, tsl, lat, conv);
  const lua = paraCeu(leq.ar, leq.dec, tsl, lat, conv);
  // a lua tá perto: vista daqui de baixo ela aparece até 1° mais baixa
  lua.el -= Math.asin((6378.14 / le.dist) * cos(lua.el)) * GRAU;
  for (const a of [sol, lua]) {
    a.elReal = a.el;
    a.el += refracao(a.el);
    a.dir = vetor(a.az - conv, a.el);
  }
  const elong = Math.acos(limitar(cos(le.lat) * cos(le.lon - se.lon), -1, 1)) * GRAU;
  const fase = 180 - elong - 0.1468 * ((1 - 0.0549 * sen(134.96 + 13.064993 * d)) / (1 - 0.0167 * sen(357.5 + 0.985600 * d))) * sen(elong);
  const nome = nomeFase(volta(le.lon - se.lon));
  // norte do céu projetado: serve pra girar o desenho da lua do jeito que se vê do hemisfério sul
  const polo = paraCeu(0, 90, tsl, lat, conv).dir;
  return {
    d, tsl, conv, lat, lon, polo,
    sol: { ...sol, dist: se.dist, raio: 0.26656 / se.dist },
    lua: { ...lua, dist: le.dist, raio: (0.2725 * 6378.14 / le.dist) * GRAU, fase, iluminada: (1 + cos(fase)) / 2, nome },
    estrelas: matrizEstrelas(tsl, lat, conv),
    planetas: planetas(d, tsl, lat, conv),
  };
}

function planetas(d, tsl, lat, conv) {
  const t = d / 36525, te = helio(TERRA, t);
  return PLANETAS.map(([nome, ...r]) => {
    const p = helio(r, t).map((v, i) => v - te[i]);
    const lon = Math.atan2(p[1], p[0]) * GRAU + 1.3972 * t, la = Math.atan2(p[2], Math.hypot(p[0], p[1])) * GRAU;
    const q = equatorial(lon, la, d);
    return { nome, mag: r[9], cor: r[10], ...paraCeu(q.ar, q.dec, tsl, lat, conv) };
  });
}

function nomeFase(a) {
  if (a < 12 || a > 348) return 'nova';
  if (a < 78) return 'crescente';
  if (a <= 102) return 'quarto crescente';
  if (a < 168) return 'gibosa crescente';
  if (a <= 192) return 'cheia';
  if (a < 258) return 'gibosa minguante';
  return a <= 282 ? 'quarto minguante' : 'minguante';
}

/** Nascer e pôr do sol do dia (busca simples, 1 min de precisão tá ótimo pro HUD). */
export function nascerPor(ms, lat, lon) {
  const ini = Math.floor((ms - 3 * 3600000) / 86400000) * 86400000 + 3 * 3600000;
  const r = { nasce: null, poe: null };
  let ant = null;
  for (let m = 0; m <= 1440; m += 4) {
    const t = ini + m * 60000, d = diasJ2000(t), e = equatorial(solEcliptica(d).lon, 0, d);
    const el = paraCeu(e.ar, e.dec, sideral(d, lon), lat, 0).el + 0.833;
    if (ant !== null && ant < 0 !== el < 0) r[el > 0 ? 'nasce' : 'poe'] = t - (240000 * Math.abs(el)) / (Math.abs(el) + Math.abs(ant));
    ant = el;
  }
  return r;
}
// RNCWEB
