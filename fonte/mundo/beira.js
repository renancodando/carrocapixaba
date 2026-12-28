// Distância até a rua e altura do capim, de 4 em 4 m. Antes o quadrado de 8 m que encostava numa rua virava gramado aparado inteiro: a roça do norte era um campo de golfe.
import { limitar } from '../base/matematica.js';

const LADO = 256, PASSO = 4, LONGE = 9;
/** Altura do capim (m) por piso: grama, capoeira, mata, pasto e brejo. */
const ALTURA = [0, 0, 0.085, 0.34, 0.3, 0, 0, 0, 0.42, 0.62, 0];

/**
 * Preenche os canais 2 e 3 da `pele` do bloco. Canal 2: metros da beira da rua pra fora, de -4 a 9. Canal 3: altura do capim, até 1,2 m.
 * `vizinhos`: [{ ox, oz, vias, cruz, guias }], com o canto de cada bloco em relação ao daqui. `classe(i, j)`: piso da célula de 8 m, que pode passar da borda.
 */
export function mapaBeira(pele, vizinhos, classe) {
  const m = new Float32Array(LADO * LADO).fill(LONGE);
  const trecho = (ax, az, bx, bz, ra, rb) => {
    const R = LONGE + Math.max(ra, rb), dx = bx - ax, dz = bz - az, q = 1 / (dx * dx + dz * dz || 1), dr = rb - ra;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - R) / PASSO)), i1 = Math.min(LADO - 1, Math.ceil((Math.max(ax, bx) + R) / PASSO)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - R) / PASSO)), j1 = Math.min(LADO - 1, Math.ceil((Math.max(az, bz) + R) / PASSO));
    for (let j = j0; j <= j1; j++) for (let i = i0, pz = (j + 0.5) * PASSO - az, k = j * LADO + i0; i <= i1; i++, k++) {
      const px = (i + 0.5) * PASSO - ax;
      let t = (px * dx + pz * dz) * q;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const x = px - dx * t, z = pz - dz * t, r = ra + dr * t, a = m[k] + r, d = x * x + z * z;
      if (a > 0 && d < a * a) m[k] = Math.sqrt(d) - r; // raiz só pra quem ganhou
    }
  };
  for (const { ox, oz, vias, cruz, guias } of vizinhos) {
    const perto = (p, a, b) => {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let k = a; k < b; k++) { const x = p[k * 2] + ox, z = p[k * 2 + 1] + oz; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      return x1 > -24 && z1 > -24 && x0 < 1048 && z0 < 1048 ? [x0, z0, x1, z1] : null;
    };
    for (const v of vias) {
      const P = v.p, n = P.length / 2;
      if (!v.ponte && perto(P, 0, n)) for (let k = 1; k < n; k++) trecho(P[k * 2 - 2] + ox, P[k * 2 - 1] + oz, P[k * 2] + ox, P[k * 2 + 1] + oz, v.meia, v.meia);
    }
    for (let q = 0; q < guias.tipo.length; q++) {
      const a = guias.ini[q], b = guias.ini[q + 1], P = guias.p, r = (k) => (guias.tipo[q] === 1 ? guias.larg[k] / 20 : 0);
      if (guias.tipo[q] === 1 && perto(P, a, b)) for (let k = a + 1; k < b; k++) trecho(P[k * 2 - 2] + ox, P[k * 2 - 1] + oz, P[k * 2] + ox, P[k * 2 + 1] + oz, r(k - 1), r(k));
    }
    // o miolo do cruzamento fica longe de qualquer eixo de rua, então aqui vale o contorno, com sinal
    for (let q = 0; q < cruz.tipo.length; q++) {
      const a = cruz.ini[q], b = cruz.ini[q + 1], P = cruz.p, c = perto(P, a, b);
      if (!c) continue;
      const [i0, j0, i1, j1] = c.map((v, k) => limitar(Math.round((v + (k < 2 ? -5 : 5)) / PASSO), 0, LADO - 1));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5) * PASSO - ox, z = (j + 0.5) * PASSO - oz;
        let d = 1e9, dentro = false;
        for (let k = a, u = b - 1; k < b; u = k++) {
          const ax = P[u * 2], az = P[u * 2 + 1], dx = P[k * 2] - ax, dz = P[k * 2 + 1] - az, t = limitar(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
          d = Math.min(d, (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2);
          if (az > z !== az + dz > z && x < ax + (dx * (z - az)) / dz) dentro = !dentro;
        }
        const k = j * LADO + i, e = Math.sqrt(d);
        m[k] = Math.min(m[k], dentro ? -e : e);
      }
    }
  }
  const A = new Float32Array(130 * 130);
  for (let j = 0; j < 130; j++) for (let i = 0; i < 130; i++) {
    const c = classe(i - 1, j - 1);
    let h = ALTURA[c] ?? 0;
    if (c === 2) {
      // gramado de praça tem jardineiro. na beira da rodovia a roçadeira passa uma vez por semestre, se tanto
      let casas = 0;
      for (let b = -4; b <= 4; b += 2) for (let a = -4; a <= 4; a += 2) casas += classe(i - 1 + a, j - 1 + b) === 7;
      h = casas > 5 ? h : 0.27 - casas * 0.03;
    }
    A[j * 130 + i] = h;
  }
  for (let j = 0, k = 0; j < LADO; j++) for (let i = 0; i < LADO; i++, k++) {
    // média com os três quadrados vizinhos: o pasto vai baixando até virar quintal, sem degrau de 8 m
    const o = ((j >> 1) + 1) * 130 + (i >> 1) + 1, a = i & 1 ? 1 : -1, b = j & 1 ? 130 : -130;
    pele[k * 4 + 2] = limitar(Math.round((m[k] + 4) * 15.9375), 0, 255);
    pele[k * 4 + 3] = limitar(Math.round((A[o] * 0.5625 + (A[o + a] + A[o + b]) * 0.1875 + A[o + a + b] * 0.0625) * 212.5), 0, 255);
  }
}
// RNCWEB
