// Canteiro dos marcos: polígono, telhado, torno, treliça e casco de barco, tudo em metro. 24 bytes por vértice.
import { gl, criarMalha } from '../motor/gl.js';

export const MAT = { cal: 0, telha: 1, concreto: 2, pedra: 3, metal: 4, vidro: 5, madeira: 6, luz: 7, casco: 8, zinco: 9 };
const v = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const uni = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, pt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mix = (a, b, t) => a + (b - a) * t, lisa = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export class Obra {
  constructor() { this.l = []; this.i = []; this.q = { x: 0, y: 0, z: 0, c: 1, s: 0 }; }

  /** Desenha `fn` com a origem em (x, y, z), girado. Dá pra aninhar. */
  em(x, y, z, giro, fn) {
    const a = this.q, c = Math.cos(giro), s = Math.sin(giro);
    this.q = { x: a.x + a.c * x + a.s * z, y: a.y + y, z: a.z - a.s * x + a.c * z, c: a.c * c - a.s * s, s: a.s * c + a.c * s };
    fn(this);
    this.q = a;
    return this;
  }

  /** qual: 0 usa a própria cor, 1 e 2 pegam as cores da vez (casco azul, igreja amarela...) */
  ponto(p, n, mat, cor, u, w, qual = 0) {
    const q = this.q;
    this.l.push([q.x + q.c * p[0] + q.s * p[2], q.y + p[1], q.z - q.s * p[0] + q.c * p[2], q.c * n[0] + q.s * n[2], n[1], -q.s * n[0] + q.c * n[2], mat, cor, u, w, qual]);
    return this.l.length - 1;
  }

  /** Polígono plano e convexo, anti-horário pra quem olha de fora. UV em metro no próprio plano. */
  poli(pts, mat, cor, qual = 0) {
    let n = [0, 0, 0];
    for (let k = 0; k < pts.length; k++) { const a = pts[k], b = pts[(k + 1) % pts.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); }
    n = uni(n);
    const U = Math.abs(n[1]) > 0.995 ? [1, 0, 0] : uni([n[2], 0, -n[0]]), V = cruz(n, U), k = pts.map((p) => this.ponto(p, n, mat, cor, pt(p, U), pt(p, V), qual));
    for (let e = 2; e < k.length; e++) this.i.push(k[0], k[e - 1], k[e]);
    return this;
  }

  /** faces: minúscula é o lado menor do eixo, maiúscula o maior */
  caixa(x0, y0, z0, x1, y1, z1, mat, cor, faces = 'xXyYzZ', qual = 0) {
    const F = { X: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], x: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], Y: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], y: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], Z: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], z: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]] };
    for (const f of faces) this.poli(F[f], mat, cor, qual);
    return this;
  }

  /** Parede em volta de um anel [x, z] qualquer. */
  prisma(anel, y0, y1, mat, cor, tampa = mat, qual = 0) {
    let a = 0;
    anel.forEach((p, k) => { const q = anel[(k + 1) % anel.length]; a += p[0] * q[1] - q[0] * p[1]; });
    const r = a > 0 ? [...anel].reverse() : anel;
    r.forEach((p, k) => { const q = r[(k + 1) % r.length]; this.poli([[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]], mat, cor, qual); });
    if (tampa !== null) this.poli(r.map((p) => [p[0], y1, p[1]]), tampa, cor, qual);
    return this;
  }

  /** Telhado com beiral, forro e testeira. aguas 2 tem empena nas pontas do eixo z; 4 cai pros quatro lados. */
  telhado(x0, z0, x1, z1, y, alt, { aguas = 2, beiral = 0.5, cor = [172, 98, 68], parede = [236, 233, 226], qual = 0, mat = MAT.telha } = {}) {
    const m = (x0 + x1) / 2, l = (x1 - x0) / 2, cai = alt / l, X0 = x0 - beiral, X1 = x1 + beiral, Z0 = z0 - (aguas === 2 ? 0.25 : beiral), Z1 = z1 + (aguas === 2 ? 0.25 : beiral), y0 = y - beiral * cai + 0.08, y1 = y + alt + 0.08, r = aguas === 4 ? Math.min(l + beiral, (Z1 - Z0) / 2 - 0.05) : 0, e = 0.16, telha = [cor[0] * 0.72, cor[1] * 0.72, cor[2] * 0.72];
    this.poli([[X1, y0, Z1], [X1, y0, Z0], [m, y1, Z0 + r], [m, y1, Z1 - r]], mat, cor).poli([[X0, y0, Z0], [X0, y0, Z1], [m, y1, Z1 - r], [m, y1, Z0 + r]], mat, cor);
    if (aguas === 4) this.poli([[X0, y0, Z1], [X1, y0, Z1], [m, y1, Z1 - r]], mat, cor).poli([[X1, y0, Z0], [X0, y0, Z0], [m, y1, Z0 + r]], mat, cor);
    else {
      this.poli([[x0, y, z1], [x1, y, z1], [m, y + alt, z1]], MAT.cal, parede, qual).poli([[x1, y, z0], [x0, y, z0], [m, y + alt, z0]], MAT.cal, parede, qual);
      for (const [z, s] of [[Z1, 1], [Z0, -1]]) for (const [a, b] of s > 0 ? [[X0, m], [m, X1]] : [[X1, m], [m, X0]]) { const ya = a === m ? y1 : y0, yb = b === m ? y1 : y0; this.poli([[a, ya - e, z], [b, yb - e, z], [b, yb, z], [a, ya, z]], mat, telha); }
    }
    this.poli([[X0, y0 - e, Z0], [X0, y0 - e, Z1], [X0, y0, Z1], [X0, y0, Z0]], mat, telha).poli([[X1, y0 - e, Z1], [X1, y0 - e, Z0], [X1, y0, Z0], [X1, y0, Z1]], mat, telha);
    this.poli([[X0, y0 - e, Z0], [X1, y0 - e, Z0], [X1, y0 - e, Z1], [X0, y0 - e, Z1]], MAT.madeira, [120, 96, 74]);
    return this;
  }

  /** Perfil [[raio, y]...] girado em volta de (x, z). cor pode mudar por trecho; `duro` deixa os lados chapados (torre oitavada). */
  torno(x, z, perfil, lados, mat, cor, { duro = false, qual = 0, giro = 0 } = {}) {
    for (let k = 0; k + 1 < perfil.length; k++) {
      const [r0, y0] = perfil[k], [r1, y1] = perfil[k + 1], c = typeof cor === 'function' ? cor(k) : cor, q = typeof qual === 'function' ? qual(k) : qual, l = Math.hypot(y1 - y0, r0 - r1) || 1, ny = (r0 - r1) / l, nr = (y1 - y0) / l;
      let ant = null;
      for (let e = 0; e <= lados; e++) {
        const a = giro + (e / lados) * 6.283185, s = Math.sin(a), co = Math.cos(a);
        if (duro) {
          if (e < lados) { const b = giro + ((e + 1) / lados) * 6.283185, f = [[x + Math.sin(a) * r0, y0, z + Math.cos(a) * r0], [x + Math.sin(b) * r0, y0, z + Math.cos(b) * r0], [x + Math.sin(b) * r1, y1, z + Math.cos(b) * r1], [x + Math.sin(a) * r1, y1, z + Math.cos(a) * r1]]; this.poli(r1 < 1e-3 ? f.slice(0, 3) : r0 < 1e-3 ? [f[0], f[2], f[3]] : f, mat, c, q); }
          continue;
        }
        const n = [s * nr, ny, co * nr], u = (e / lados) * 6.283185 * Math.max(r0, r1), p = [this.ponto([x + s * r0, y0, z + co * r0], n, mat, c, u, y0, q), this.ponto([x + s * r1, y1, z + co * r1], n, mat, c, u, y1, q)];
        if (ant) this.i.push(ant[0], p[0], p[1], ant[0], p[1], ant[1]);
        ant = p;
      }
    }
    return this;
  }

  /** Barra de seção quadrada entre dois pontos. */
  barra(a, b, e, mat, cor, qual = 0) {
    const d = uni(v(b, a)), U = uni(cruz(Math.abs(d[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0], d)), V = cruz(d, U), c = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([p, q]) => [0, 1, 2].map((k) => (U[k] * p + V[k] * q) * e * 0.5));
    for (let k = 0; k < 4; k++) { const p = c[k], q = c[(k + 1) % 4]; this.poli([[a[0] + p[0], a[1] + p[1], a[2] + p[2]], [a[0] + q[0], a[1] + q[1], a[2] + q[2]], [b[0] + q[0], b[1] + q[1], b[2] + q[2]], [b[0] + p[0], b[1] + p[1], b[2] + p[2]]], mat, cor, qual); }
    return this;
  }

  /** Torre quadrada de treliça que afina. cor(k) por módulo. */
  trelica(x, z, l0, l1, y0, y1, mod, e, cor, qual = () => 0) {
    const canto = (k, y) => { const l = mix(l0, l1, (y - y0) / (y1 - y0)); return [x + (k === 0 || k === 3 ? -l : l), y, z + (k < 2 ? l : -l)]; };
    for (let m = 0; m < mod; m++) {
      const a = mix(y0, y1, 1 - (1 - m / mod) ** 1.25), b = mix(y0, y1, 1 - (1 - (m + 1) / mod) ** 1.25), c = cor(m, mod), q = qual(m, mod);
      for (let k = 0; k < 4; k++) {
        const j = (k + 1) % 4;
        this.barra(canto(k, a), canto(k, b), e, MAT.metal, c, q).barra(canto(k, b), canto(j, b), e * 0.6, MAT.metal, c, q).barra(m & 1 ? canto(k, a) : canto(j, a), m & 1 ? canto(j, b) : canto(k, b), e * 0.5, MAT.metal, c, q);
      }
    }
    return this;
  }

  /** Lança de guindaste: quatro longarinas e o ziguezague. */
  lanca(a, b, larg, alt, mod, e, cor, qual = 0) {
    const d = uni(v(b, a)), U = uni(cruz([0, 1, 0], d)), W = cruz(d, U), L = Math.hypot(...v(b, a)), em = (t, p, q) => [0, 1, 2].map((k) => a[k] + d[k] * L * t + U[k] * p * larg * 0.5 + W[k] * q * alt * 0.5);
    for (const [p, q] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) this.barra(em(0, p, q), em(1, p, q), e, MAT.metal, cor, qual);
    for (let m = 0; m < mod; m++) for (const p of [1, -1]) { const t = m / mod, s = (m + 1) / mod; this.barra(em(t, p, m & 1 ? 1 : -1), em(s, p, m & 1 ? -1 : 1), e * 0.6, MAT.metal, cor, qual); if (!(m & 1)) this.barra(em(t, 1, p), em(s, -1, p), e * 0.5, MAT.metal, cor, qual); }
    return this;
  }

  /** Vão na parede: moldura, folha e verga em arco se pedir. (nx, nz) é pra onde a parede olha. */
  vao(x, y, z, nx, nz, l, a, { arco = false, mat = MAT.vidro, cor = [28, 32, 36], moldura = [196, 192, 182], borda = 0.14, div = 1, fora = 0.05 } = {}) {
    const P = (u, h, f) => [x + nz * u + nx * f, y + h, z - nx * u + nz * f], m = l / 2, reto = arco ? a - m : a, n = arco ? 7 : 0, topo = [];
    for (let k = 0; k <= n; k++) if (n) { const t = (k / n) * Math.PI; topo.push([Math.cos(t), Math.sin(t)]); }
    const anel = (e, f) => [P(-m - e, -e * 0.4, f), P(m + e, -e * 0.4, f), ...(n ? topo.map(([c, s]) => P(c * (m + e), reto + s * (m + e), f)) : [P(m + e, reto + e, f), P(-m - e, reto + e, f)])];
    if (borda) this.poli(anel(borda, fora * 0.5), MAT.cal, moldura);
    this.poli(anel(0, fora), mat, cor);
    for (let k = 1; k < div; k++) { const u = -m + (l * k) / div; this.poli([P(u - 0.035, 0, fora + 0.02), P(u + 0.035, 0, fora + 0.02), P(u + 0.035, reto, fora + 0.02), P(u - 0.035, reto, fora + 0.02)], MAT.cal, moldura); }
    return this;
  }

  cruzeiro(x, y, z, a, e, mat = MAT.metal, cor = [226, 222, 210]) { return this.caixa(x - e, y, z - e, x + e, y + a, z + e, mat, cor, 'xXYzZ').caixa(x - a * 0.3, y + a * 0.6, z - e, x + a * 0.3, y + a * 0.6 + e * 2, z + e, mat, cor); }

  /**
   * Casco. Popa em -z, proa em +z, linha d'água em y 0. Devolve quem sabe a boca e a altura do convés em cada ponto.
   * L comprimento, B boca, D borda acima d'água, C calado, espelho largura da popa, sobe tosamento da proa, faixa altura da tinta do fundo
   */
  casco({ L, B, D, C, proa = 0.2, popa = 0.14, espelho = 0.86, sobe = 0, sobeRe = 0, lanca = 0.05, faixa = 0.3, borda = 0, n = 16, fundo = [116, 34, 26], lado = [240, 240, 236], conves = [150, 120, 86], qLado = 0, qFaixa = 0, friso = null }) {
    const quina = (t) => { const p = Math.max(0, (t - 1 + proa) / proa), r = Math.max(0, 1 - t / popa); return { p, r, bd: (B / 2) * (1 - p ** 2.3) ** 0.72 * mix(1, espelho, r * r), bw: (B / 2) * 0.97 * (1 - Math.min(1, p * 1.08) ** 1.7) * mix(1, espelho * 0.55, lisa(r)), yd: D + sobe * p ** 1.8 + sobeRe * r * r }; };
    const niveis = [-C, -C * 0.4, 0, faixa, ...(friso ? [D - friso, D] : [D * 0.55, D])], grade = [];
    for (let e = 0; e <= n; e++) {
      const t = 1 - (1 - e / n) ** (1 + proa * 0.8), g = quina(t), z = (t - 0.5) * L;
      grade.push(niveis.map((y, k) => { const h = k < 3 ? 0 : k === 3 ? faixa / D : friso ? (k === 4 ? (D - friso) / D : 1) : k === 4 ? 0.55 : 1, Y = k < 4 ? y : mix(faixa, g.yd, (h - faixa / D) / (1 - faixa / D)), b = k === 0 ? g.bw * 0.62 : k === 1 ? g.bw * 0.96 : mix(g.bw, g.bd, h ** 0.7); return [Math.max(b, 0.015), Y, z + lanca * L * g.p * g.p * (h - (k < 2 ? 0.35 : 0))]; }));
    }
    const cor = (k) => (k < 3 ? [fundo, 0] : friso && k === 4 ? [lado, qFaixa] : [lado, qLado]);
    for (const s of [1, -1]) for (let k = 0; k + 1 < niveis.length; k++) {
      const [c, q] = cor(k);
      let ant = null;
      for (let e = 0; e <= n; e++) {
        const g0 = grade[Math.max(e - 1, 0)], g1 = grade[Math.min(e + 1, n)], par = [k, k + 1].map((w) => { const p = grade[e][w], T = v(g1[w], g0[w]), H = v(grade[e][k + 1], grade[e][k]), N = uni(cruz(H, T)); return this.ponto([p[0] * s, p[1], p[2]], [Math.abs(N[0]) * s, N[1] * Math.sign(N[0] || 1), N[2] * Math.sign(N[0] || 1)], MAT.casco, c, p[2], p[1], q); });
        if (ant) { const [a, b] = ant, [d, f] = par; if (s > 0) this.i.push(d, a, b, d, b, f); else this.i.push(a, d, f, a, f, b); }
        ant = par;
      }
    }
    const re = grade[0], m = niveis.length - 1;
    for (let k = 0; k < m; k++) { const a = re[k], b = re[k + 1], [c, q] = cor(k); this.poli([[a[0], a[1], a[2]], [-a[0], a[1], a[2]], [-b[0], b[1], b[2]], [b[0], b[1], b[2]]], MAT.casco, c, q); }
    for (let e = 0; e < n; e++) {
      const a = grade[e][m], b = grade[e + 1][m], ya = a[1] - borda, yb = b[1] - borda;
      this.poli([[-b[0], yb, b[2]], [b[0], yb, b[2]], [a[0], ya, a[2]], [-a[0], ya, a[2]]], MAT.madeira, conves);
      if (borda) for (const s of [1, -1]) { const f = [[a[0] * s, ya, a[2]], [b[0] * s, yb, b[2]], [b[0] * s, b[1], b[2]], [a[0] * s, a[1], a[2]]]; this.poli(s > 0 ? f : f.reverse(), MAT.casco, lado); }
    }
    return { em: (t) => { const g = quina(t); return { b: g.bd, y: g.yd - borda, z: (t - 0.5) * L }; } };
  }

  /** Vira malha instanciada: 40 bytes por cópia (posição, giro, escala, fase e as duas cores). */
  malha() {
    const n = this.l.length, b = new ArrayBuffer(n * 24), f = new Float32Array(b), i8 = new Int8Array(b), u8 = new Uint8Array(b), h = new Int16Array(b);
    let raio = 0, topo = 0;
    this.l.forEach((p, k) => {
      const o = k * 24;
      f.set([p[0], p[1], p[2]], k * 6);
      i8[o + 12] = p[3] * 127; i8[o + 13] = p[4] * 127; i8[o + 14] = p[5] * 127; u8[o + 15] = p[6];
      u8.set(p[7], o + 16); u8[o + 19] = p[10];
      h[o / 2 + 10] = Math.max(-32767, Math.min(32767, p[8] * 100)); h[o / 2 + 11] = Math.max(-32767, Math.min(32767, p[9] * 100));
      raio = Math.max(raio, Math.hypot(p[0], p[2])); topo = Math.max(topo, p[1]);
    });
    const inst = gl.createBuffer(), F = gl.FLOAT, U = gl.UNSIGNED_BYTE;
    return Object.assign(criarMalha([{ dados: b, passo: 24, campos: [[0, 3, F, 0], [1, 3, gl.BYTE, 12, true], [2, 1, U, 15], [3, 3, U, 16, true], [4, 1, U, 19], [5, 2, gl.SHORT, 20]] },
      { buffer: inst, passo: 40, campos: [[6, 4, F, 0, false, 1], [7, 4, F, 16, false, 1], [8, 4, U, 32, true, 1], [9, 4, U, 36, true, 1]] }], n > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i)), { inst, qtd: 0, raio, topo });
  }
}
// RNCWEB
