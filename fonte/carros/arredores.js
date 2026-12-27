// O que tem em volta do carro, pra lataria refletir: altura do horizonte em 16 lados e as 8 lâmpadas mais perto.
const LADOS = 16, CEL = 8;

export class Arredores {
  constructor(mundo) {
    this.mundo = mundo;
    this.h = new Float32Array(LADOS * 2).fill(0.05);
    this.alvo = new Float32Array(LADOS * 2);
    this.lamp = new Float32Array(32);
    this.k = 0;
    this.tique = 0;
  }

  /** Raio 2D na grade de paredes + amostra do relevo. */
  lado(i, p) {
    const a = (i / LADOS) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a), y = p[1] + 0.8;
    let melhor = 0.015, predio = 0;
    for (let t = 3; t < 92; t += CEL) {
      const x = p[0] + dx * t, z = p[2] + dz * t, b = this.mundo.em(x, z);
      if (!b) continue;
      const g = b.muro, q = Math.min(127, (z - b.oz) >> 3) * 128 + Math.min(127, (x - b.ox) >> 3), ox = p[0] - b.ox, oz = p[2] - b.oz;
      for (let k = g.conta[q]; k < g.conta[q + 1]; k++) {
        const o = g.lista[k] * 6, s = g.segs, ex = s[o + 2] - s[o], ez = s[o + 3] - s[o + 1], d = dx * ez - dz * ex;
        if (Math.abs(d) < 1e-6) continue;
        const wx = s[o] - ox, wz = s[o + 1] - oz, r = (wx * ez - wz * ex) / d, u = (wx * dz - wz * dx) / d;
        if (r < 0.5 || u < 0 || u > 1) continue;
        const e = (s[o + 5] - y) / r;
        if (e > melhor) { melhor = e; predio = 1; }
      }
    }
    for (const t of [50, 140, 330, 700]) {
      const x = p[0] + dx * t, z = p[2] + dz * t, b = this.mundo.em(x, z);
      if (!b) continue;
      const i0 = (x - b.ox) >> 3, j0 = (z - b.oz) >> 3, e = (b.alt[j0 * 129 + i0] + (b.piso[j0 * 128 + i0] === 4 ? 8 : 0) - y) / t;
      if (e > melhor) { melhor = e; predio *= 0.3; }
    }
    this.alvo[i * 2] = Math.min(melhor, 4);
    this.alvo[i * 2 + 1] = predio;
  }

  luzes(p, cam, forca) {
    if (this.tique++ % 5 === 0) {
      const l = [];
      const vistos = new Set();
      for (const [ax, az] of [[0, 0], [40, 0], [-40, 0], [0, 40], [0, -40]]) {
        const b = this.mundo.em(p[0] + ax, p[2] + az);
        if (!b || vistos.has(b)) continue;
        vistos.add(b);
        const P = b.postes, lx = p[0] - b.ox, lz = p[2] - b.oz;
        for (let i = 0; i < P.length; i += 9) {
          if (!P[i + 7]) continue;
          const c = P[i + 4] ? 2.45 : 1.75, x = P[i] + Math.sin(P[i + 3]) * c, z = P[i + 2] + Math.cos(P[i + 3]) * c, d = (x - lx) ** 2 + (z - lz) ** 2;
          if (d < 3600) l.push([d, x + b.ox, P[i + 1] + (P[i + 4] ? 9.2 : 7.2), z + b.oz]);
        }
      }
      this.perto = l.sort((a, b) => a[0] - b[0]).slice(0, 8);
    }
    this.lamp.fill(0);
    this.perto.forEach(([, x, y, z], i) => {
      const d = Math.hypot(x - p[0], z - p[2]);
      this.lamp[i * 4] = x - cam[0]; this.lamp[i * 4 + 1] = y - cam[1]; this.lamp[i * 4 + 2] = z - cam[2];
      this.lamp[i * 4 + 3] = forca * Math.max(0, 1 - d / 58); // some devagar, senão pipoca qdo troca a lista
    });
  }

  quadro(p, cam, dt, forca) {
    for (let i = 0; i < 3; i++) { this.lado(this.k, p); this.k = (this.k + 1) % LADOS; }
    const f = 1 - Math.exp(-dt * 9);
    for (let i = 0; i < this.h.length; i++) this.h[i] += (this.alvo[i] - this.h[i]) * f;
    this.luzes(p, cam, forca);
  }
}
// RNCWEB
