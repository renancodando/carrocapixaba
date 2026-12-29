// Tudo que voa ou suja: fumaça de pneu, poeira, água jogada, faísca e marca de borracha.
import { gl, programa, criarMalha, desenhar } from '../motor/gl.js';
import { limitar, misturar, saturar } from '../base/matematica.js';
import { SOLOS } from '../fisica/pneu.js';

const CABE = 420, SEG = 900, V = 32; // segmento de marca: 4 vértices de 32 B
const TERRA = { terra: [0.42, 0.27, 0.17], areia: [0.72, 0.62, 0.46], grama: [0.3, 0.27, 0.16], mato: [0.3, 0.26, 0.15], brejo: [0.22, 0.17, 0.12], rocha: [0.5, 0.48, 0.45] };

export default class Efeitos {
  constructor(mundo, nivel) {
    this.mundo = mundo;
    this.nivel = nivel;
    this.p = { fumaca: programa('fumaca', { MACIO: true }), marca: programa('marca') };
    this.max = nivel.transito < 10 ? 150 : nivel.transito < 16 ? 260 : CABE;
    this.g = Array.from({ length: this.max }, () => ({ vida: 0 }));
    this.i = 0;
    this.d = new Float32Array(this.max * 15);
    const b = gl.createBuffer();
    this.m = Object.assign(criarMalha([{ buffer: b, passo: 60, campos: [[0, 4, gl.FLOAT, 0, false, 1], [1, 4, gl.FLOAT, 16, false, 1], [2, 4, gl.FLOAT, 32, false, 1], [3, 3, gl.FLOAT, 48, false, 1]] }], null, gl.TRIANGLE_STRIP), { inst: b });
    const mb = (this.mb = gl.createBuffer());
    gl.bindBuffer(gl.ARRAY_BUFFER, mb);
    gl.bufferData(gl.ARRAY_BUFFER, SEG * 4 * V, gl.DYNAMIC_DRAW);
    const idx = new Uint16Array(SEG * 6);
    for (let i = 0; i < SEG; i++) idx.set([0, 1, 2, 2, 1, 3].map((q) => i * 4 + q), i * 6);
    this.marcas = criarMalha([{ buffer: mb, passo: V, campos: [[0, 3, gl.FLOAT, 0], [1, 4, gl.FLOAT, 12]] }], idx);
    this.seg = new Float32Array(8 * 4);
    this.limpar();
  }

  limpar() { this.k = 0; this.cheio = 0; this.ancora = null; for (const g of this.g) g.vida = 0; this.pontas = new WeakMap(); }

  /** tipo: 0 fumaça, 1 faísca, 2 gota, 3 caco */
  soltar(tipo, x, y, z, vx, vy, vz, vida, tam, cresce, alfa, cor) {
    const g = this.g[(this.i = (this.i + 1) % this.max)];
    Object.assign(g, { tipo, x, y, z, vx, vy, vz, vida, total: vida, tam, cresce, alfa, cor, giro: Math.random() * 6.28, rod: (Math.random() - 0.5) * (tipo === 3 ? 30 : 1.6), sem: Math.random(), piso: undefined });
    return g;
  }

  batida(e, c) {
    if (e.f > 2.4 && c?.boneco) this.cacos(e, c);
    const [x, y, z] = e.p, [nx, , nz] = e.n, raspa = e.raspa ?? 0, n = Math.min(26, Math.round(e.f * 2.4 + (raspa > 4 ? raspa * 0.22 : 0)));
    if (e.com === 'tronco' && e.f > 3) for (let i = 0; i < 10; i++) this.soltar(0, x, y + 0.4, z, (Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3, 1.1, 0.2, 1.4, 0.3, [0.4, 0.34, 0.22]);
    else for (let i = 0; i < n; i++) { const t = (Math.random() - 0.5) * 2, v = 1.5 + Math.random() * (3 + raspa * 0.35); this.soltar(1, x, y, z, nx * v * 0.5 - nz * t * v, 0.6 + Math.random() * 3.4, nz * v * 0.5 + nx * t * v, 0.25 + Math.random() * 0.5, 0.012, 0, 1, [1, 0.55 + Math.random() * 0.25, 0.2]).piso = (c?.origem()[1] ?? -1e9) + 0.01; }
    if (e.f > 5) for (let i = 0; i < 5; i++) this.soltar(0, x, y + 0.2, z, nx + (Math.random() - 0.5) * 2, 0.8, nz + (Math.random() - 0.5) * 2, 1.2, 0.3, 1.2, 0.22, [0.55, 0.54, 0.52]);
  }

  /** Lente de farol, plástico de para-choque e lasca da tinta do próprio carro. Quica no chão e fica lá um tempo. */
  cacos(e, c) {
    const o = c.origem(), T = c.boneco.tinta.corpo, frente = (e.p[0] - o[0]) * c.Z[0] + (e.p[2] - o[2]) * c.Z[2], raiz = (v) => (v / 255) ** 2, tinta = [raiz(T[0]), raiz(T[1]), raiz(T[2])];
    const lente = Math.abs(frente) > c.meta.compr * 0.34 ? (frente > 0 ? [[0.75, 0.78, 0.8], [0.7, 0.26, 0.03]] : [[0.5, 0.02, 0.02], [0.7, 0.26, 0.03]]) : [tinta];
    for (let i = 0, n = Math.min(18, Math.round(e.f * 1.5)); i < n; i++) {
      const s = Math.random(), cor = s < 0.4 ? lente[i % lente.length] : s < 0.72 ? tinta : [0.02, 0.02, 0.022], v = 0.6 + Math.random() * Math.min(5, e.f * 0.5);
      this.soltar(3, e.p[0], e.p[1] + Math.random() * 0.2, e.p[2], c.v[0] * 0.5 + (Math.random() - 0.5) * v * 2, 0.8 + Math.random() * v * 0.7, c.v[2] * 0.5 + (Math.random() - 0.5) * v * 2, 5 + Math.random() * 6, 0.012 + Math.random() ** 2 * 0.034, 0, 1, cor).piso = o[1] + 0.012;
    }
  }

  /** Radiador furado: vapor saindo da frente do capô. */
  vapor(c, dt) {
    const b = c.boneco;
    if (!(b?.vapor > 0)) return;
    b.vapor -= dt;
    b.sopro = (b.sopro ?? 0) + dt * 11 * saturar(b.vapor / 4) * (this.max / CABE) ** 0.5;
    while (b.sopro > 1) {
      b.sopro--;
      const o = c.origem(), k = c.meta.compr * 0.4, l = (Math.random() - 0.5) * 0.7, h = c.meta.alt * 0.5;
      this.soltar(0, o[0] + c.Z[0] * k + c.X[0] * l + c.Y[0] * h, o[1] + c.Z[1] * k + c.Y[1] * h, o[2] + c.Z[2] * k + c.X[2] * l + c.Y[2] * h, c.v[0] * 0.8 + (Math.random() - 0.5) * 0.5, 1.1 + Math.random() * 0.8, c.v[2] * 0.8 + (Math.random() - 0.5) * 0.5, 1.1 + Math.random() * 0.9, 0.09, 1.1, 0.15, [0.86, 0.87, 0.88]);
    }
  }

  /** Olha as rodas de um carro e decide o que levanta do chão. */
  rodas(c, dt, molhado, detalhe) {
    let p = this.pontas.get(c);
    if (!p) this.pontas.set(c, (p = c.rodas.map(() => ({ ativo: false, l: 0, soma: 0 }))));
    for (const w of c.rodas) {
      const q = p[w.i], so = SOLOS[w.solo], cor = TERRA[w.solo], carga = saturar(w.N / c.nest[w.i]), v = Math.abs(w.vx), derr = Math.hypot(w.om * c.r[w.i] - w.vx, w.vy);
      let marca = 0;
      if (w.toca && w.N > 0) {
        const lx = (Math.random() - 0.5) * 0.2, bx = w.cx + w.lx * lx, by = w.cy + 0.1, bz = w.cz + w.lz * lx, cv = c.v;
        if (cor) {
          marca = saturar(v / 3) * 0.55 * so[5];
          q.soma += dt * (saturar((v - 4) / 22) * 16 + saturar(derr / 6) * 26) * so[5] * (1 - molhado * 0.85) * detalhe;
          while (q.soma > 1) { q.soma--; this.soltar(0, bx, by, bz, cv[0] * 0.28 + (Math.random() - 0.5) * 1.6, 0.5 + Math.random() * 1.1, cv[2] * 0.28 + (Math.random() - 0.5) * 1.6, 1.3 + Math.random() * 1.6, 0.25 + v * 0.008, 1.5 + v * 0.045, 0.2 + 0.12 * saturar(v / 25), cor); }
        } else {
          const s = saturar((w.esc - 1.15) / 1.6) * saturar(derr / 3) * carga;
          marca = s * (1 - molhado * 0.8);
          q.soma += dt * (molhado > 0.3 ? 0 : s * saturar((derr - 2.2) / 6) * 34 * saturar((w.calor - 40) / 40 + 0.35)) * detalhe;
          while (q.soma > 1) { q.soma--; this.soltar(0, bx, by + 0.06, bz, cv[0] * 0.24 + (Math.random() - 0.5) * 1.3, 0.35 + Math.random() * 0.9, cv[2] * 0.24 + (Math.random() - 0.5) * 1.3, 1.4 + Math.random() * 1.5, 0.22, 1.5 + derr * 0.09, 0.13 + 0.16 * s, [0.8, 0.8, 0.82]); }
          if (molhado > 0.25 && v > 7) {
            q.agua = (q.agua ?? 0) + dt * saturar((v - 7) / 24) * 24 * molhado * (0.45 + 0.55 * w.lam / 3.7) * detalhe;
            while (q.agua > 1) { q.agua--; this.soltar(0, bx, by, bz, cv[0] * 0.5 + (Math.random() - 0.5) * 1.2, 0.9 + v * 0.05, cv[2] * 0.5 + (Math.random() - 0.5) * 1.2, 0.55 + Math.random() * 0.5, 0.18, 2.6, 0.11 + 0.1 * saturar(v / 40), [0.78, 0.82, 0.86]); if (Math.random() < 0.5) this.soltar(2, bx, by, bz, cv[0] * 0.6 + (Math.random() - 0.5) * 4, 1.4 + Math.random() * 2.4, cv[2] * 0.6 + (Math.random() - 0.5) * 4, 0.45, 0.02, 0, 0.8, [1, 1, 1]); }
          }
        }
      }
      if (this.risca) this.riscar(w, q, marca, cor ? 1 : 0, c);
    }
  }

  riscar(w, q, forca, tipo, c) {
    if (forca < 0.05) { q.ativo = false; return; }
    this.ancora ??= [Math.round(w.cx / 512) * 512, Math.round(w.cz / 512) * 512];
    const [ox, oz] = this.ancora, larg = (c.meta.largRoda ?? 0.2) * 0.46, x = w.cx - ox, z = w.cz - oz, y = w.cy + 0.012;
    if (Math.abs(x) > 6000 || Math.abs(z) > 6000) { this.k = this.cheio = 0; this.ancora = null; q.ativo = false; return; }
    const a = [x + w.lx * larg, y + w.ly * larg, z + w.lz * larg], b = [x - w.lx * larg, y - w.ly * larg, z - w.lz * larg];
    if (!q.ativo) { Object.assign(q, { ativo: true, a, b, x, z, f: 0 }); return; }
    const d = Math.hypot(x - q.x, z - q.z);
    if (d < 0.3) return;
    if (d > 4) { q.ativo = false; return; }
    const s = this.seg, l1 = q.l + d;
    s.set([...q.a, 1, q.l, q.f, tipo, 0, ...q.b, -1, q.l, q.f, tipo, 0, ...a, 1, l1, forca, tipo, 0, ...b, -1, l1, forca, tipo, 0]);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.mb);
    gl.bufferSubData(gl.ARRAY_BUFFER, this.k * 4 * V, s);
    this.k = (this.k + 1) % SEG;
    this.cheio = Math.min(SEG, this.cheio + 1);
    Object.assign(q, { a, b, x, z, l: l1, f: forca });
  }

  quadro(cam, dt, est) {
    const P = cam.pos, v = est.clima ?? { chuva: 0, vento: 0 }, d = this.d;
    this.molhado = this.agua ?? 0;
    this.risca = true;
    for (const c of this.carros ?? []) { const l = Math.hypot(c.p[0] - P[0], c.p[2] - P[2]); if (l < 130) this.vapor(c, dt), this.rodas(c, dt, this.molhado, (l < 40 ? 1 : 0.45) * (this.max / CABE) ** 0.6); }
    const wx = this.vento?.[0] ?? 0, wz = this.vento?.[1] ?? 0;
    this.n = 0;
    const vivos = [];
    for (const g of this.g) {
      if (g.vida <= 0) continue;
      g.vida -= dt;
      if (g.vida <= 0) continue;
      const k = Math.exp(-dt * (g.tipo ? 0.5 : 2.1));
      if (g.tipo) g.vy -= 9.8 * dt; else { g.vx = misturar(wx, g.vx, k); g.vz = misturar(wz, g.vz, k); g.vy *= Math.exp(-dt * 1.3); }
      g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
      if (g.tipo && this.cabine && this.cabine(g)) { g.vida = 0; continue; }
      if (g.tipo === 1 && g.y < g.piso) { g.y = g.piso; g.vy *= -0.42; g.vx *= 0.8; g.vz *= 0.8; } // faísca é bolinha de aço quente, sai pulando no asfalto
      if (g.tipo === 3 && g.y < g.piso) { // caiu, quicou, sossegou
        g.y = g.piso; g.vx *= 0.5; g.vz *= 0.5; g.rod *= 0.4;
        g.vy = g.vy < -0.7 ? g.vy * -0.36 : 0;
        if (!g.vy) g.vx = g.vz = g.rod = 0, g.alfa = 0.45;
      }
      g.tam += g.cresce * dt * (g.vida / g.total);
      g.giro += g.rod * dt;
      vivos.push([(g.x - P[0]) ** 2 + (g.z - P[2]) ** 2, g]);
    }
    vivos.sort((a, b) => b[0] - a[0]);
    for (const [, g] of vivos) {
      const t = g.vida / g.total, a = g.tipo === 3 ? g.alfa * (g.vida > 0.05 ? 1 : 0) : g.tipo ? g.alfa * Math.min(1, t * 2) : g.alfa * Math.min(1, (1 - t) * 9) * t ** 1.4, o = this.n++ * 15, vel = Math.hypot(g.vx, g.vy, g.vz);
      d[o] = g.x - P[0]; d[o + 1] = g.y - P[1]; d[o + 2] = g.z - P[2]; d[o + 3] = g.tam;
      d[o + 4] = g.cor[0]; d[o + 5] = g.cor[1]; d[o + 6] = g.cor[2]; d[o + 7] = a;
      d[o + 8] = g.giro; d[o + 9] = g.tipo; d[o + 10] = limitar(vel * 0.7, 1, 12); d[o + 11] = g.sem;
      d[o + 12] = g.vx; d[o + 13] = g.vy; d[o + 14] = g.vz;
    }
    if (this.n) { gl.bindBuffer(gl.ARRAY_BUFFER, this.m.inst); gl.bufferData(gl.ARRAY_BUFFER, d.subarray(0, this.n * 15), gl.DYNAMIC_DRAW); }
  }

  transparente(cam) {
    const P = cam.pos;
    gl.disable(gl.CULL_FACE);
    if (this.cheio) { this.p.marca.usar().v3('uBloco', this.ancora[0] - P[0], -P[1], this.ancora[1] - P[2]); desenhar(this.marcas, 0, this.cheio * 6); }
    if (this.n) { this.p.fumaca.usar(); desenhar(this.m, 0, 4, this.n); }
    gl.enable(gl.CULL_FACE);
  }
}
// RNCWEB
