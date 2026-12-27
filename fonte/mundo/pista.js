// Tudo que a corrida põe na rua: linha no asfalto, placa de curva, cone e pórtico. Encostou no cone, o cone voa.
import { gl, programa, criarMalha, desenhar, apagarMalha, criarTextura, preencher, gerarMips } from '../motor/gl.js';
import { qEixo, qGirar, qMult, qNormalizar, saturar } from '../base/matematica.js';
import { Peca } from './peca.js';

const PASSO = 2.5, V = 36, ALCANCE = 150, S = {}, O = {};
const AMARELO = [0.86, 0.5, 0.01], PRETO = [0.012, 0.012, 0.014], LARANJA = [0.9, 0.16, 0.02], BRANCO = [0.8, 0.8, 0.78], ZINCO = [0.42, 0.43, 0.44];

/** Marcador de alinhamento de verdade: chapa amarela, seta preta, retrorrefletivo. lado: 1 curva pra esquerda de quem vem. */
function seta(lado) {
  const p = new Peca(), l = 0.31, a = 0.38, y = 1.28, z = 0.026;
  for (const x of [-0.2, 0.2]) p.tubo([[x, 0, -0.02], [x, 1.6, -0.02]], [0.022], 5, 1, ZINCO);
  p.caixa([0, y, 0], [l * 2, a * 2, 0.018], 0, [0.3, 0.3, 0.3]);
  p.chapa([0, y, 0.012], l * 2, a * 2, 11, AMARELO);
  const k = -lado, v = (x, q) => p.por([x * k, y + q, z], [0, 0, 1], 11, PRETO); // a placa olha pra vc: esquerda sua é direita dela
  for (const q of [1, -1]) { const i = [v(-0.2, q * 0.3), v(0.02, q * 0.3), v(0.24, 0), v(0.02, 0)]; if (k * q > 0) i.reverse(); p.quad(...i); }
  return p;
}
function cone() {
  const p = new Peca().caixa([0, 0.02, 0], [0.38, 0.04, 0.38], 0, [0.05, 0.05, 0.05]);
  const f = [[0.035, 0.155], [0.24, 0.115], [0.241, 0.115], [0.38, 0.088], [0.381, 0.088], [0.5, 0.064], [0.501, 0.064], [0.6, 0.045], [0.601, 0.045], [0.74, 0.024]], cor = [LARANJA, null, BRANCO, null, LARANJA, null, BRANCO, null, LARANJA];
  for (let i = 0; i < f.length - 1; i++) if (cor[i]) p.tubo([[0, f[i][0], 0], [0, f[i + 1][0], 0]], [f[i][1], f[i + 1][1]], 12, 11, cor[i]);
  return p;
}
/** Concha de leque pros curiosos. Piúma não é a Cidade das Conchas à toa. */
function concha() {
  const p = new Peca(), N = 26, R = 5, ROSA = [0.86, 0.2, 0.34], CLARO = [0.86, 0.72, 0.68];
  for (const lado of [1, -1]) {
    let ant = null;
    for (let i = 0; i <= N; i++) {
      const t = i / N, g = (t - 0.5) * 2.55, nerv = Math.abs(Math.sin(t * Math.PI * 9)), l = [];
      for (let k = 0; k <= R; k++) { const r = k / R, d = 0.07 + r * (0.43 + nerv * 0.03), z = lado * (Math.sin(Math.min(r * 1.25, 1) * Math.PI) * 0.13 + nerv * 0.018 * r + 0.004) * (1 - (t - 0.5) ** 2 * 1.6), c = nerv > 0.5 ? ROSA : CLARO; l.push(p.por([Math.sin(g) * d, Math.cos(g) * d + 0.62, z], [Math.sin(g) * (r - 0.4), Math.cos(g) * (r - 0.4), lado], 11, c.map((q) => q * (0.75 + 0.25 * r)))); }
      if (ant) for (let k = 0; k < R; k++) p.quad(ant[k], ant[k + 1], l[k + 1], l[k]);
      ant = l;
    }
  }
  return p.caixa([0, 0.6, 0], [0.26, 0.09, 0.07], 11, CLARO);
}
/** Pórtico de treliça, igual palco de festa de verão. */
function portico(larg) {
  const p = new Peca(), alt = 5.6, m = larg + 0.9, q = 0.16;
  const torre = (x) => {
    for (const a of [-q, q]) for (const b of [-q, q]) p.tubo([[x + a, 0, b], [x + a, alt + 0.9, b]], [0.026], 6, 1, [0.6, 0.61, 0.62]);
    for (let k = 0; k < 14; k++) { const y = k * 0.46, s = k % 2 ? 1 : -1; for (const [a, b, c, d] of [[-q, -q, q, -q], [q, -q, q, q], [q, q, -q, q], [-q, q, -q, -q]]) p.tubo([[x + (s > 0 ? a : c), y, s > 0 ? b : d], [x + (s > 0 ? c : a), y + 0.46, s > 0 ? d : b]], [0.012], 4, 1, [0.6, 0.61, 0.62]); }
    p.caixa([x, 0.05, 0], [0.9, 0.1, 0.9], 0, [0.12, 0.12, 0.13]);
  };
  torre(-m); torre(m);
  for (const y of [alt, alt + 0.85]) for (const b of [-q, q]) p.tubo([[-m, y, b], [m, y, b]], [0.026], 6, 1, [0.6, 0.61, 0.62]);
  const n = Math.round((m * 2) / 0.7);
  for (let k = 0; k < n; k++) for (const b of [-q, q]) { const a = -m + (k / n) * m * 2, c = -m + ((k + 1) / n) * m * 2, s = k % 2; p.tubo([[a, alt + (s ? 0.85 : 0), b], [c, alt + (s ? 0 : 0.85), b]], [0.012], 4, 1, [0.6, 0.61, 0.62]); }
  // lona da frente e de trás
  for (const s of [1, -1]) p.quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => p.por([a * s * (m - 0.35), alt + 0.42 + b * 0.62, s * (q + 0.05)], [0, 0, s], 3, BRANCO, [a * 0.5 + 0.5, 0.5 - b * 0.5])));
  return p;
}

export default class Pista {
  constructor(mundo) {
    this.mundo = mundo;
    this.p = { tinta: programa('pista'), solto: programa('objeto', { SOMBRA_LEVE: true, SOLTO: true, FAIXA: true }), sombra: programa('objeto', { PASSE_SOMBRA: true, SOLTO: true }) };
    this.buf = gl.createBuffer();
    this.max = Math.ceil(ALCANCE / PASSO) + 24;
    const i = new Uint16Array(this.max * 6);
    for (let k = 0; k < this.max; k++) i.set([0, 1, 2, 2, 1, 3].map((q) => k * 4 + q), k * 6);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.max * 4 * V, gl.DYNAMIC_DRAW);
    this.fita = criarMalha([{ buffer: this.buf, passo: V, campos: [[0, 3, gl.FLOAT, 0], [1, 4, gl.FLOAT, 12], [2, 1, gl.FLOAT, 28]] }], i);
    this.d = new Float32Array((this.max * 4 * V) / 4);
    this.m = { setaE: this.malha(seta(1)), setaD: this.malha(seta(-1)), cone: this.malha(cone()), concha: this.malha(concha()) };
    this.soltos = [];
    this.conchas = [];
    this.arcos = [];
    this.xadrez = [];
    this.am = new Map();
  }

  /** Igual a malha do mobiliário, só que com quatérnio: aqui as coisas tombam. */
  malha(p) {
    const { v, i } = p.buffers(), inst = gl.createBuffer();
    const m = criarMalha([{ dados: v, passo: 20, campos: [[0, 3, gl.SHORT, 0], [1, 2, gl.UNSIGNED_BYTE, 6], [2, 4, gl.BYTE, 8, true], [3, 4, gl.UNSIGNED_BYTE, 12, true], [4, 2, gl.UNSIGNED_SHORT, 16]] }, { buffer: inst, passo: 32, campos: [[5, 4, gl.FLOAT, 0, false, 1], [6, 4, gl.FLOAT, 16, false, 1]] }], i);
    return Object.assign(m, { inst, d: [] });
  }

  /* ---------- linha no chão ---------- */
  tracar(percurso, perfil = null, tipo = 0) { Object.assign(this, { percurso, perfil, tipo, s: 0, v: 0 }); this.am.clear(); }
  guiar(s, v) { this.s = s; this.v = v; }

  /** Altura do chão na beirada da fita. Calculada uma vez por pedaço, dps é só reaproveitar. */
  amostra(k) {
    let a = this.am.get(k);
    if (a) return a;
    const P = this.percurso, s = k * PASSO;
    if (!P.fechado && (s < 0 || s > P.L)) return null;
    P.em(s, null, O);
    const w = this.tipo ? 0.42 : 0.36, nx = -O.dz * w, nz = O.dx * w, y0 = O.y + 2.2;
    const y = (x, z) => (this.mundo.chao(x, z, y0, S) ? S.y : NaN), ya = y(O.x - nx, O.z - nz), yb = y(O.x + nx, O.z + nz);
    if (Number.isNaN(ya) || Number.isNaN(yb)) return null;
    a = [O.x - nx, ya + 0.02, O.z - nz, O.x + nx, yb + 0.02, O.z + nz, this.perfil ? P.veloc(this.perfil, s) : 0];
    if (this.am.size > 160) for (const q of this.am.keys()) if (Math.abs(q - k) > 90) this.am.delete(q);
    this.am.set(k, a);
    return a;
  }

  /* ---------- enfeites ---------- */
  montar(lista) {
    for (const a of this.arcos) { apagarMalha(a.m); }
    this.arcos = [];
    this.xadrez = [];
    this.soltos = [];
    this.conchas = lista.filter((e) => e.t === 'concha').map((e) => ({ ...e }));
    this.mundo.avulsos = [];
    for (const e of lista) {
      if (e.t === 'arco') {
        const m = this.malha(portico(e.larg)), dx = Math.sin(e.giro), dz = Math.cos(e.giro);
        this.arcos.push({ ...e, m });
        for (const s of [1, -1]) this.mundo.avulsos.push([e.x + dz * s * (e.larg + 0.9), e.z - dx * s * (e.larg + 0.9), 0.3]);
        this.xadrez.push(e);
      } else if (e.t !== 'concha') this.soltos.push({ m: e.t === 'cone' ? 'cone' : e.lado > 0 ? 'setaE' : 'setaD', x: e.x, y: e.y, z: e.z, q: qEixo([0, 1, 0], e.giro ?? 0), r: e.t === 'cone' ? 0.17 : 0.3, alt: e.t === 'cone' ? 0.74 : 1.6, v: null });
    }
    if (this.arcos.length) this.escrever();
    this.assentado = false;
  }

  escrever() {
    const c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = 2048; c.height = 256;
    this.arcos.forEach((a, i) => {
      a.linha = i;
      const y = i * 128;
      x.fillStyle = '#00613d';
      x.fillRect(0, y, 2048, 128);
      for (let k = 0; k < 12; k++) for (let j = 0; j < 4; j++) { x.fillStyle = (k + j) % 2 ? '#101213' : '#f2f3f0'; x.fillRect(k * 32, y + j * 32, 32, 32); x.fillRect(2048 - 32 * (k + 1), y + j * 32, 32, 32); }
      x.fillStyle = '#f7f8f5';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.font = '900 104px Overpass, "Arial Narrow", Arial, sans-serif';
      x.fillText(a.texto, 1024, y + 70, 1240);
    });
    this.tex ??= criarTextura({ formato: 'SRGB8_ALPHA8', larg: 2048, alt: 256, niveis: 'todos', aniso: 8 });
    preencher(this.tex, c);
    gerarMips(this.tex);
  }

  /** Cone e placa são leves: o carro nem sente, eles que se virem. */
  derrubar(corpos, dt, aviso) {
    const { mundo } = this;
    for (const o of this.soltos) {
      if (!o.v) {
        for (const c of corpos) {
          if (c.dormindo) continue;
          const dx = o.x - c.p[0], dz = o.z - c.p[2];
          if (dx * dx + dz * dz > 30 || Math.abs(o.y - c.p[1]) > 2) continue;
          const lat = dx * c.X[0] + dz * c.X[2], fr = dx * c.Z[0] + dz * c.Z[2] + c.zcg;
          if (Math.abs(lat) > c.meta.larg / 2 + o.r * 0.6 || Math.abs(fr) > c.meta.compr / 2 + o.r * 0.6) continue;
          const k = 0.75 + Math.random() * 0.5, foge = Math.sign(lat || 1) * (0.6 + Math.random() * 2);
          o.v = [c.v[0] * k + c.X[0] * foge, 1.2 + c.vel * 0.12 * Math.random(), c.v[2] * k + c.X[2] * foge];
          o.w = [(Math.random() - 0.5) * c.vel * 0.9 + c.X[0] * c.vel * 0.4, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * c.vel * 0.9 + c.X[2] * c.vel * 0.4];
          o.t = 0;
          aviso?.(o, c);
          break;
        }
        continue;
      }
      if (o.parou) continue;
      o.t += dt;
      o.v[1] -= 9.81 * dt;
      o.x += o.v[0] * dt; o.y += o.v[1] * dt; o.z += o.v[2] * dt;
      const W = Math.hypot(...o.w);
      if (W > 1e-3) o.q = qNormalizar(qMult(qEixo(o.w.map((q) => q / W), W * dt), o.q));
      const eixo = qGirar(o.q, [0, 1, 0]), raio = o.r * Math.sqrt(Math.max(0, 1 - eixo[1] * eixo[1])) * 0.8, baixo = Math.min(0, eixo[1] * o.alt) - raio;
      if (!mundo.chao(o.x, o.z, o.y + 1.5, S)) { o.parou = true; continue; }
      if (o.y + baixo < S.y) {
        o.y = S.y - baixo;
        const cai = o.v[1];
        o.v[1] = cai < -1.2 ? -cai * 0.32 : 0;
        const at = Math.exp(-dt * 3.4);
        o.v[0] *= at; o.v[2] *= at;
        // deita: o eixo vai pro plano do chão e a rolagem morre junto
        const ex = [eixo[2] * eixo[1], 0, -eixo[0] * eixo[1]], l = Math.hypot(ex[0], ex[2]);
        o.w = o.w.map((q, i) => q * Math.exp(-dt * 5) + (l > 1e-4 ? ex[i] * 14 * dt * 6 : 0));
        if (o.t > 1.2 && Math.hypot(...o.v) < 0.25) o.parou = true;
      }
      if (o.t > 9) o.parou = true;
    }
  }

  quadro(cam, dt, est) {
    const d = this.d, P = this.percurso;
    let n = 0;
    this.ancora ??= [cam.pos[0], 0, cam.pos[2]];
    if (Math.hypot(cam.pos[0] - this.ancora[0], cam.pos[2] - this.ancora[2]) > 900) this.ancora = [cam.pos[0], 0, cam.pos[2]];
    const [ax, , az] = this.ancora, poe = (x, y, z, l, s, q, a, t) => { d.set([x - ax, y, z - az, l, s, q, a, t, 0], n); n += 9; };
    if (P && this.ligada !== false) {
      const k0 = Math.floor((this.s + 5) / PASSO), k1 = Math.floor((this.s + ALCANCE) / PASSO);
      let ant = null;
      for (let k = k0; k <= k1; k++) {
        const a = this.amostra(k), s = k * PASSO, alfa = 0.78 * saturar((s - this.s - 5) / 7) * saturar((this.s + ALCANCE - s) / 60);
        if (ant && a) {
          const q0 = this.v - ant[6], q1 = this.v - a[6], b = ant.alfa;
          poe(ant[0], ant[1], ant[2], -1, s - PASSO, q0, b, this.tipo); poe(ant[3], ant[4], ant[5], 1, s - PASSO, q0, b, this.tipo);
          poe(a[0], a[1], a[2], -1, s, q1, alfa, this.tipo); poe(a[3], a[4], a[5], 1, s, q1, alfa, this.tipo);
        }
        ant = a;
        if (a) a.alfa = alfa;
      }
    }
    for (const e of this.xadrez) {
      if (Math.hypot(e.x - cam.pos[0], e.z - cam.pos[2]) > 170 || n / 9 / 4 > this.max - 14) continue;
      const dx = Math.sin(e.giro), dz = Math.cos(e.giro), larg = e.larg - 1.1, N = 12;
      e.h ??= Array.from({ length: (N + 1) * 2 }, (_, i) => { const l = -larg + ((i >> 1) / N) * larg * 2, f = i % 2 ? 1.5 : 0, x = e.x - dz * l + dx * f, z = e.z + dx * l + dz * f; return this.mundo.chao(x, z, e.y + 2.5, S) ? [x, S.y + 0.018, z, l + 50, f] : null; });
      if (e.h.some((q) => !q)) { e.h = null; continue; }
      for (let i = 0; i < N; i++) for (const q of [e.h[i * 2], e.h[i * 2 + 2], e.h[i * 2 + 1], e.h[i * 2 + 3]]) poe(q[0], q[1], q[2], q[3], q[4], 0, 0.9, 2);
    }
    this.nf = n / 9 / 4;
    if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, n); }
    for (const m of Object.values(this.m)) m.d.length = 0;
    const C = cam.pos;
    for (const o of this.soltos) {
      const x = o.x - C[0], z = o.z - C[2], l = Math.hypot(x, z);
      if (l > (o.m === 'cone' ? 160 : 320)) continue;
      if (!o.assente && !o.v) { if (!this.mundo.chao(o.x, o.z, o.y + 3, S)) continue; o.y = S.y; o.assente = true; }
      this.m[o.m].d.push(x, o.y - C[1], z, 0, ...o.q);
    }
    for (const o of this.conchas) {
      const x = o.x - C[0], z = o.z - C[2];
      if (x * x + z * z > 90000 || (!o.assente && !(this.mundo.chao(o.x, o.z, 1e4, S) && (o.y = S.y, o.assente = true)))) continue;
      this.m.concha.d.push(x, o.y + 0.25 + Math.sin(est.tempo * 1.7) * 0.08 - C[1], z, 0, ...qEixo([0, 1, 0], est.tempo * 1.4));
    }
    for (const a of this.arcos) { a.m.d.length = 0; if (!a.assente && this.mundo.chao(a.x, a.z, a.y + 3, S)) { a.y = S.y; a.assente = true; } if (Math.hypot(a.x - C[0], a.z - C[2]) < 900) a.m.d.push(a.x - C[0], a.y - 0.05 - C[1], a.z - C[2], (a.linha + 1) * 100, ...qEixo([0, 1, 0], a.giro + Math.PI)); }
    for (const m of [...Object.values(this.m), ...this.arcos.map((a) => a.m)]) { m.qtd = m.d.length / 8; if (m.qtd) { gl.bindBuffer(gl.ARRAY_BUFFER, m.inst); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.d), gl.DYNAMIC_DRAW); } }
  }

  soltosEm(p) { for (const m of Object.values(this.m)) if (m.qtd) desenhar(m, 0, m.n, m.qtd); if (this.arcos.length) { if (this.tex && p.nome !== 'sombra') p.tex?.('tPlacas', this.tex); for (const a of this.arcos) if (a.m.qtd) desenhar(a.m, 0, a.m.n, a.m.qtd); } }

  sombra(cam, c) {
    if (c > 1 || !(this.soltos.length + this.arcos.length + this.conchas.length)) return;
    gl.disable(gl.CULL_FACE);
    this.p.sombra.usar();
    for (const m of [...Object.values(this.m), ...this.arcos.map((a) => a.m)]) if (m.qtd) desenhar(m, 0, m.n, m.qtd);
    gl.enable(gl.CULL_FACE);
  }

  opaco() {
    if (!(this.soltos.length + this.arcos.length + this.conchas.length)) return;
    gl.disable(gl.CULL_FACE);
    this.soltosEm(this.p.solto.usar().f('uAcesas', 0));
    gl.enable(gl.CULL_FACE);
  }

  transparente(cam) {
    if (!this.nf) return;
    this.p.tinta.usar().v3('uBloco', this.ancora[0] - cam.pos[0], -cam.pos[1], this.ancora[2] - cam.pos[2]);
    desenhar(this.fita, 0, this.nf * 6);
  }
}
// RNCWEB
