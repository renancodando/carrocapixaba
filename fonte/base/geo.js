// Metro do jogo ↔ latitude/longitude (UTM 24S, série de Krüger). Erro menor que a largura de um pneu.
import { RAD } from './matematica.js';

const A = 6378137, F = 1 / 298.257222101, K0 = 0.9996, LON0 = -39 * RAD, E0 = 500000, N0 = 1e7;
const n = F / (2 - F), R = (A / (1 + n)) * (1 + n ** 2 / 4 + n ** 4 / 64);
const ALFA = [n / 2 - (2 / 3) * n ** 2 + (5 / 16) * n ** 3, (13 / 48) * n ** 2 - (3 / 5) * n ** 3, (61 / 240) * n ** 3];
const BETA = [n / 2 - (2 / 3) * n ** 2 + (37 / 96) * n ** 3, n ** 2 / 48 + n ** 3 / 15, (17 / 480) * n ** 3];
const DELTA = [2 * n - (2 / 3) * n ** 2 - 2 * n ** 3, (7 / 3) * n ** 2 - (8 / 5) * n ** 3, (56 / 15) * n ** 3];

/** [lat, lon] em graus */
export function paraGeo(x, z) {
  const xi = (7750000 - z - N0) / (K0 * R), eta = (x + 360000 - E0) / (K0 * R);
  let a = xi, b = eta;
  BETA.forEach((v, i) => { const k = 2 * (i + 1); a -= v * Math.sin(k * xi) * Math.cosh(k * eta); b -= v * Math.cos(k * xi) * Math.sinh(k * eta); });
  const chi = Math.asin(Math.sin(a) / Math.cosh(b));
  let lat = chi;
  DELTA.forEach((v, i) => { lat += v * Math.sin(2 * (i + 1) * chi); });
  return [lat / RAD, (LON0 + Math.atan2(Math.sinh(b), Math.cos(a))) / RAD];
}

/** [x, z] do jogo */
export function deGeo(lat, lon) {
  const p = lat * RAD, l = lon * RAD - LON0, c = (2 * Math.sqrt(n)) / (1 + n), t = Math.sinh(Math.atanh(Math.sin(p)) - c * Math.atanh(c * Math.sin(p)));
  const xi = Math.atan2(t, Math.cos(l)), eta = Math.atanh(Math.sin(l) / Math.hypot(1, t));
  let a = xi, b = eta;
  ALFA.forEach((v, i) => { const k = 2 * (i + 1); a += v * Math.sin(k * xi) * Math.cosh(k * eta); b += v * Math.cos(k * xi) * Math.sinh(k * eta); });
  return [E0 + K0 * R * b - 360000, 7750000 - (N0 + K0 * R * a)];
}
export const paraUtm = (x, z) => [x + 360000, 7750000 - z];
export const deUtm = (e, nn) => [e - 360000, 7750000 - nn];
// RNCWEB
