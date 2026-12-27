// Montador de miudeza: caixa, tubo e chapa viram um buffer só. Milímetro inteiro, 20 bytes por vértice.
import { gl, criarMalha } from '../motor/gl.js';

export class Peca {
  constructor() { this.v = []; this.i = []; }

  por(p, n, mat, cor, uv = [0, 0], peso = 0) { this.v.push([p, n, mat, cor, uv, peso]); return this.v.length - 1; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }

  caixa([x, y, z], [l, a, c], mat, cor, peso = 0) {
    for (const [e, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
      const n = [0, 0, 0], u = (e + 1) % 3, w = (e + 2) % 3, m = [l / 2, a / 2, c / 2];
      n[e] = s;
      this.quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => { const o = [x, y, z]; o[e] += s * m[e]; o[u] += p * m[u] * s; o[w] += q * m[w]; return this.por(o, n, mat, cor, [p * 0.5 + 0.5, q * 0.5 + 0.5], peso); }));
    }
    return this;
  }

  tubo(pts, raios, lados, mat, cor, peso = 0) {
    let ant = null;
    pts.forEach((p, k) => {
      const a = pts[Math.max(k - 1, 0)], b = pts[Math.min(k + 1, pts.length - 1)], d = [0, 1, 2].map((e) => b[e] - a[e]), L = Math.hypot(...d), w = d.map((x) => x / L), ap = Math.abs(w[1]) > 0.7 ? [0, 0, 1] : [0, 1, 0];
      const u = [w[1] * ap[2] - w[2] * ap[1], w[2] * ap[0] - w[0] * ap[2], w[0] * ap[1] - w[1] * ap[0]], lu = Math.hypot(...u), U = u.map((x) => x / lu), V = [w[1] * U[2] - w[2] * U[1], w[2] * U[0] - w[0] * U[2], w[0] * U[1] - w[1] * U[0]], r = raios[k] ?? raios[0], l = [];
      for (let q = 0; q <= lados; q++) { const t = (q / lados) * 6.28318, n = [0, 1, 2].map((e) => U[e] * Math.cos(t) + V[e] * Math.sin(t)); l.push(this.por(p.map((x, e) => x + n[e] * r), n, mat, cor, [q / lados, k], peso * (k / (pts.length - 1)))); }
      if (ant) for (let q = 0; q < lados; q++) this.quad(ant[q], ant[q + 1], l[q + 1], l[q]);
      ant = l;
    });
    return this;
  }

  /** chapa de pé virada pra +z */
  chapa([x, y, z], l, a, mat, cor, peso = 0) { this.quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => this.por([x + (p * l) / 2, y + (q * a) / 2, z], [0, 0, 1], mat, cor, [p * 0.5 + 0.5, 0.5 - q * 0.5], peso))); return this; }

  buffers() {
    const b = new ArrayBuffer(this.v.length * 20), h = new Int16Array(b), u = new Uint8Array(b), s = new Int8Array(b), w = new Uint16Array(b);
    this.v.forEach(([p, n, mat, cor, uv, peso], k) => {
      const o = k * 20, l = Math.hypot(...n) || 1;
      for (let e = 0; e < 3; e++) { h[o / 2 + e] = Math.round(p[e] * 1000); s[o + 8 + e] = Math.round((n[e] / l) * 127); u[o + 12 + e] = Math.round(Math.sqrt(cor[e]) * 255); }
      u[o + 6] = mat;
      u[o + 7] = Math.min(255, peso * 255);
      w[o / 2 + 8] = Math.round(uv[0] * 1000 + 8000);
      w[o / 2 + 9] = Math.round(uv[1] * 1000 + 8000);
    });
    return { v: b, i: new Uint16Array(this.i) };
  }

  /** malha instanciada: posição+giro, mais 4 extras */
  malha() {
    const { v, i } = this.buffers(), inst = gl.createBuffer();
    const m = criarMalha([{ dados: v, passo: 20, campos: [[0, 3, gl.SHORT, 0], [1, 2, gl.UNSIGNED_BYTE, 6], [2, 4, gl.BYTE, 8, true], [3, 4, gl.UNSIGNED_BYTE, 12, true], [4, 2, gl.UNSIGNED_SHORT, 16]] }, { buffer: inst, passo: 32, campos: [[5, 4, gl.FLOAT, 0, false, 1], [6, 4, gl.FLOAT, 16, false, 1]] }], i);
    return Object.assign(m, { inst, qtd: 0 });
  }
}
// RNCWEB
