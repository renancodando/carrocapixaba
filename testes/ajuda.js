// Pista de mentira pros testes de física: plana, com guia, ladeira ou parede. RNCWEB
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

export function metaDe(id) {
  const b = gunzipSync(readFileSync(new URL(`../publico/modelos/carros/${id}_rua.bin`, import.meta.url))), n = b.readUInt32LE(0), cab = JSON.parse(b.subarray(4, 4 + n)), [p, t] = cab.meta;
  return JSON.parse(b.subarray(4 + n + p, 4 + n + p + t));
}

export const pista = ({ altura = () => 0, tipo = 0, piso = 0, segs = [] } = {}) => ({
  chao(x, z, teto, s) {
    const e = 0.02, y = altura(x, z), dx = (altura(x + e, z) - altura(x - e, z)) / (2 * e), dz = (altura(x, z + e) - altura(x, z - e)) / (2 * e), l = Math.hypot(dx, 1, dz), liso = Math.hypot(dx, dz) < 1;
    Object.assign(s, { y, nx: liso ? -dx / l : 0, ny: liso ? 1 / l : 1, nz: liso ? -dz / l : 0, tipo, piso });
    return true;
  },
  paredes(x, z, r, fn) { for (const q of segs) fn(...q); },
});
