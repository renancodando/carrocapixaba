// Relevo contínuo em volta do bloco, já com um pedaço dos vizinhos: rua que atravessa a divisa não pode dar degrau. RNCWEB
const L = 129, FOLGA = 48;
export const LADO = L + FOLGA * 2;

export class Grade {
  /** vizinhos: função (dx, dNorte) → Float32Array 129² ou null */
  constructor(vizinho) {
    const g = new Float32Array(LADO * LADO).fill(NaN);
    for (let vy = -1; vy <= 1; vy++) for (let vx = -1; vx <= 1; vx++) {
      const a = vizinho(vx, vy);
      if (!a) continue;
      const ox = FOLGA + vx * 128, oz = FOLGA - vy * 128;
      const i0 = Math.max(0, -ox), i1 = Math.min(L, LADO - ox), j0 = Math.max(0, -oz), j1 = Math.min(L, LADO - oz);
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) g[(j + oz) * LADO + i + ox] = a[j * L + i];
    }
    // onde não tem dado (mar aberto, divisa do estado) estica o que tem pra não abrir buraco
    for (let j = 0; j < LADO; j++) {
      let u = NaN;
      for (let i = 0; i < LADO; i++) { const k = j * LADO + i; if (g[k] === g[k]) u = g[k]; else g[k] = u; }
      for (let i = LADO - 1; i >= 0; i--) { const k = j * LADO + i; if (g[k] === g[k]) u = g[k]; else g[k] = u; }
    }
    for (let j = 1; j < LADO; j++) for (let i = 0; i < LADO; i++) { const k = j * LADO + i; if (g[k] !== g[k]) g[k] = g[k - LADO]; }
    for (let j = LADO - 2; j >= 0; j--) for (let i = 0; i < LADO; i++) { const k = j * LADO + i; if (g[k] !== g[k]) g[k] = g[k + LADO]; }
    this.g = g;
  }

  no(i, j) { return this.g[(j + FOLGA) * LADO + i + FOLGA]; }

  /** Catmull-Rom nos dois eixos: C1, passa pelos nós, sem quina no asfalto. */
  em(x, z) {
    const u = Math.min(Math.max(x / 8 + FOLGA, 1), LADO - 2.001), v = Math.min(Math.max(z / 8 + FOLGA, 1), LADO - 2.001), i = Math.floor(u), j = Math.floor(v), f = u - i, h = v - j, g = this.g;
    const a0 = f * (-0.5 + f * (1 - 0.5 * f)), a1 = 1 + f * f * (-2.5 + 1.5 * f), a2 = f * (0.5 + f * (2 - 1.5 * f)), a3 = f * f * (-0.5 + 0.5 * f);
    const b = [h * (-0.5 + h * (1 - 0.5 * h)), 1 + h * h * (-2.5 + 1.5 * h), h * (0.5 + h * (2 - 1.5 * h)), h * h * (-0.5 + 0.5 * h)];
    let r = 0;
    for (let k = 0; k < 4; k++) {
      const o = (j - 1 + k) * LADO + i;
      r += b[k] * (a0 * g[o - 1] + a1 * g[o] + a2 * g[o + 1] + a3 * g[o + 2]);
    }
    return r;
  }

  normal(x, z, e = 2) {
    const dx = (this.em(x + e, z) - this.em(x - e, z)) / (2 * e), dz = (this.em(x, z + e) - this.em(x, z - e)) / (2 * e), l = Math.hypot(dx, 1, dz);
    return [-dx / l, 1 / l, -dz / l];
  }
}
