// A pista desenhada em cima da rua: meio, largura, linha ideal e o quanto cada carro aguenta em cada curva.
import { saturar, limitar, misturar } from '../base/matematica.js';
import { aquaplana, laminaMedia } from '../fisica/pneu.js';

const G = 9.81, GRUDE = { 0: 1, 1: 0.9, 2: 0.86, 3: 1, 4: 0.6, 5: 0.5 }, CHUVA = { 0: 0.74, 1: 0.7, 2: 0.6, 3: 0.74, 4: 0.85, 5: 0.95 };

export class Percurso {
  /** d: { id, fechado, x, z, y, m, e, p } em decímetro, guardado como diferença; c = placas de curva, k = cones, l = lombadas [s, meio comprimento] */
  constructor(d) {
    const soma = (l, k) => { const r = new Float32Array(l.length); let a = 0; for (let i = 0; i < l.length; i++) { a += l[i]; r[i] = a / k; } return r; };
    Object.assign(this, { id: d.id, fechado: !!d.fechado, x: soma(d.x, 10), z: soma(d.z, 10), y: soma(d.y, 10), meia: soma(d.m, 10), e: soma(d.e, 100), piso: Uint8Array.from(d.p), placas: d.c ?? [], cones: d.k ?? [], lombas: (d.l ?? []).map(([s, m]) => ({ s: s / 10, meio: m / 10 })) });
    const n = (this.n = this.x.length), s = (this.s = new Float32Array(n));
    for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(this.x[i] - this.x[i - 1], this.z[i] - this.z[i - 1]);
    this.L = s[n - 1] + (this.fechado ? Math.hypot(this.x[0] - this.x[n - 1], this.z[0] - this.z[n - 1]) : 0);
    this.lx = new Float32Array(n); this.lz = new Float32Array(n);
    for (let i = 0; i < n; i++) { const [nx, nz] = this.normal(i); this.lx[i] = this.x[i] + nx * this.e[i]; this.lz[i] = this.z[i] + nz * this.e[i]; }
    // curvatura da linha ideal medida em ~2 pontos pra cada lado: um ponto torto sozinho não pode mandar frear
    const k = (this.k = new Float32Array(n));
    for (let i = 0; i < n; i++) {
      const a = this.v(i - 2), b = this.v(i + 2), ax = this.lx[i] - this.lx[a], az = this.lz[i] - this.lz[a], bx = this.lx[b] - this.lx[i], bz = this.lz[b] - this.lz[i], cx = this.lx[b] - this.lx[a], cz = this.lz[b] - this.lz[a];
      const p = Math.hypot(ax, az) * Math.hypot(bx, bz) * Math.hypot(cx, cz);
      k[i] = p > 1e-3 ? (2 * (ax * bz - az * bx)) / p : 0;
    }
    // crista de morro: quanto o chão foge por baixo do carro (1/m). medida em ~20 m pra cada lado, que a altura vem em decímetro
    const crista = (this.crista = new Float32Array(n)), anda = (a, b) => (((s[b] - s[a]) % this.L) + this.L) % this.L;
    for (let i = 0; i < n; i++) { const a = this.v(i - 4), b = this.v(i + 4), d1 = anda(a, i), d2 = anda(i, b); if (d1 > 1 && d2 > 1) crista[i] = Math.max(0, ((this.y[i] - this.y[a]) / d1 - (this.y[b] - this.y[i]) / d2) / ((d1 + d2) / 2)); }
  }

  /** Rota do GPS: só os pontos [x, z, y] crus, sem linha ideal. */
  static solto(pts, meia = 3) {
    const k = (i, m) => { let a = 0; return pts.map((p) => { const v = Math.round(p[i] * m), d = v - a; a = v; return d; }); }, zero = pts.map(() => 0);
    return new Percurso({ id: 'gps', fechado: false, x: k(0, 10), z: k(1, 10), y: k(2, 10), m: pts.map((_, i) => (i ? 0 : meia * 10)), e: zero, p: zero });
  }

  /** (x, z) tá em cima da pista, com `folga` metros de sobra pra fora? */
  dentro(x, z, folga = 0) {
    const C = 32;
    if (!this.grade) { this.grade = new Map(); for (let i = 0; i < this.n; i++) { const k = Math.floor(this.x[i] / C) * 65536 + Math.floor(this.z[i] / C), l = this.grade.get(k); if (l) l.push(i); else this.grade.set(k, [i]); } }
    const a = Math.floor(x / C), b = Math.floor(z / C);
    for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) for (const q of this.grade.get(i * 65536 + j) ?? []) {
      const w = this.v(q + 1), sx = this.x[w] - this.x[q], sz = this.z[w] - this.z[q], t = limitar(((x - this.x[q]) * sx + (z - this.z[q]) * sz) / (sx * sx + sz * sz || 1), 0, 1);
      if (Math.hypot(this.x[q] + sx * t - x, this.z[q] + sz * t - z) < this.meia[q] + folga) return true;
    }
    return false;
  }

  v(i) { const n = this.n; return this.fechado ? ((i % n) + n) % n : limitar(i, 0, n - 1); }
  /** Normal pra direita de quem anda no percurso. */
  normal(i) { const a = this.v(i - 1), b = this.v(i + 1), dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; }

  indice(s) {
    if (this.fechado) s = ((s % this.L) + this.L) % this.L;
    let lo = 0, hi = this.n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.s[m] <= s) lo = m; else hi = m; }
    return lo;
  }

  /** o: { x, z, y, dx, dz, meia, e, piso } em s metros, `lado` metros à direita do meio (ou na linha ideal se for null) */
  em(s, lado, o = {}) {
    if (this.fechado) s = ((s % this.L) + this.L) % this.L;
    const i = s >= this.s[this.n - 1] && this.fechado ? this.n - 1 : this.indice(s), j = this.v(i + 1), L = (j ? this.s[j] : this.L) - this.s[i] || 1, f = limitar((s - this.s[i]) / L, 0, 1);
    const dx = this.x[j] - this.x[i], dz = this.z[j] - this.z[i], l = Math.hypot(dx, dz) || 1, [ax, az] = this.normal(i), [bx, bz] = this.normal(j);
    o.dx = dx / l; o.dz = dz / l; o.i = i;
    o.meia = misturar(this.meia[i], this.meia[j], f);
    o.e = misturar(this.e[i], this.e[j], f);
    o.y = misturar(this.y[i], this.y[j], f);
    o.piso = this.piso[i];
    const q = lado ?? o.e;
    o.x = misturar(this.x[i], this.x[j], f) + misturar(ax, bx, f) * q;
    o.z = misturar(this.z[i], this.z[j], f) + misturar(az, bz, f) * q;
    return o;
  }

  /** Onde o carro tá no percurso, procurando só perto de onde ele tava (atalho por dentro do quarteirão não conta). */
  achar(x, z, s0, tras = 50, frente = 110) {
    let m = 1e9, r = null, i = this.indice(s0 - tras), anda = 0;
    if (!this.fechado && s0 - tras < 0) i = 0;
    while (anda < tras + frente) {
      const j = i + 1;
      if (j >= this.n && !this.fechado) break;
      const a = this.v(i), b = this.v(j), sx = this.x[b] - this.x[a], sz = this.z[b] - this.z[a], L2 = sx * sx + sz * sz || 1e-6, L = Math.sqrt(L2), t = limitar(((x - this.x[a]) * sx + (z - this.z[a]) * sz) / L2, 0, 1), qx = this.x[a] + sx * t - x, qz = this.z[a] + sz * t - z, d = Math.hypot(qx, qz);
      if (d < m) { m = d; r = { s: this.s[a] + t * L, d, lado: ((x - this.x[a]) * -sz + (z - this.z[a]) * sx) / L, dx: sx / L, dz: sz / L, i: a }; }
      anda += L;
      i = j;
    }
    return r;
  }

  /** Velocidade que esse carro segura em cada ponto (m/s): curva, dps freada, dps arrancada. Com água, ninguém passa do ponto em que o pneu começa a boiar. */
  perfil(f, { molhado = 0, poca = 0, sabao = 0, ritmo = 1 } = {}) {
    const n = this.n, v = new Float32Array(n), mu0 = f.pneu.mu * ritmo, asa = (f.aero.asa[0] + f.aero.asa[1]) * 0.6 / f.massa, pot = f.cv * 735 * 0.8;
    const boia = (V) => aquaplana(laminaMedia(molhado, poca), V, f.pneu.desenho), mu = (i) => { const p = this.piso[i], terra = p > 3; return mu0 * (GRUDE[p] ?? 1) * misturar(1, (CHUVA[p] ?? 0.74) * (terra ? 1 : f.pneu.chuva ?? 1), molhado) * (terra ? f.pneu.terra ?? 1 : 1 - 0.13 * sabao); };
    let reta = Math.min(105, Math.cbrt((f.cv * 735 * 0.82) / (0.6 * f.aero.cxa)) * 0.98);
    while (boia(reta) < 0.86) reta -= 0.5;
    // morro tira peso do carro: em cima da crista sobra pouco pneu pra curva, e na descida freia menos. sem essa conta o Aghá decolava no muro da Ilha
    // rua apertada ninguém encara no talo, e esquina de quarteirão não tem raio pra acertar a linha perfeita: sobra um muro na saída
    for (let i = 0; i < n; i++) { const k = Math.abs(this.k[i]), m = mu(i) * 0.9, topo = Math.min(reta, 27 + Math.max(0, this.meia[i] - 1.8) * 30), c = this.crista[i], d = k + m * (c - Math.max(asa, 0)); v[i] = Math.min(topo, d <= 1e-5 ? topo : Math.sqrt((m * G) / d), c > 1e-4 ? Math.sqrt((0.7 * G) / c) : topo) * misturar(0.6, 1, saturar((this.meia[i] - 1.7) / 1.3)) * misturar(0.8, 1, saturar((1 / Math.max(k, 1e-3) - 5) / 19)); }
    // lombada grande passa a uns 85, a curtinha a 55. mais que isso o carro decola e só o seguro sabe onde para
    for (const l of this.lombas) for (const s of [l.s - l.meio, l.s + l.meio]) { const i = this.indice(s), j = this.v(i + 1), q = l.meio > 1.4 ? 23.5 : 15.5; v[i] = Math.min(v[i], q); v[j] = Math.min(v[j], q); }
    if (!this.fechado) v[n - 1] = 2;
    const volta = this.fechado ? 2 : 1;
    for (let q = n * volta - 1; q >= 0; q--) { const i = q % n, j = this.v(i + 1); if (j === i) continue; const d = Math.hypot(this.x[j] - this.x[i], this.z[j] - this.z[i]) || 1, freia = Math.max(1.5, G * (mu(i) * 0.72 + limitar((this.y[j] - this.y[i]) / d, -0.3, 0.3))); v[i] = Math.min(v[i], Math.sqrt(v[j] ** 2 + 2 * freia * d)); }
    for (let q = 0; q < n * volta; q++) { const i = q % n, j = this.v(i + 1); if (j === i) continue; const d = Math.hypot(this.x[j] - this.x[i], this.z[j] - this.z[i]), a = Math.min(mu(i) * G * 0.55, pot / (f.massa * Math.max(v[i], 4))); v[j] = Math.min(v[j], Math.sqrt(v[i] ** 2 + 2 * a * d + 1)); }
    return v;
  }
  veloc(v, s) { const i = this.indice(s), j = this.v(i + 1), L = (j ? this.s[j] : this.L) - this.s[i] || 1, t = this.fechado ? ((s % this.L) + this.L) % this.L : s; return misturar(v[i], v[j], limitar((t - this.s[i]) / L, 0, 1)); }
}
// RNCWEB
