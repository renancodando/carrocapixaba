// O carro de verdade: corpo rígido solto no espaço, quatro pneus e um motor tentando convencer os quatro. Nada de trilho invisível.
import { curva, SOLOS, soloDe, ondulado, aquaplana } from './pneu.js';
import { limitar, misturar, saturar } from '../base/matematica.js';

export const HZ = 240, PASSO = 1 / HZ;
const G = 9.81, SUB = 4, AMOSTRAS = [0, 0.38, -0.38, 0.72, -0.72], FUNDO = AMOSTRAS.map((u) => Math.sqrt(1 - u * u));
const IDX = [0, 1, 2, 3];
const S = {}; // resposta do chão, reaproveitada: 5 mil objetos por segundo o coletor de lixo cobra depois

class Roda {
  constructor(i) {
    this.i = i;
    Object.assign(this, { comp: 0, velc: 0, chao: 0, om: 0, giro: 0, est: 0, k: 0, t: 0, N: 0, fx: 0, fy: 0, esc: 0, escx: 0, escy: 0, calor: 40, disco: 60, abs: 1, solo: 'asfalto', toca: false, nx: 0, ny: 1, nz: 0, cx: 0, cy: 0, cz: 0, vx: 0, vy: 0, tranco: 0, lam: 0, tb: 0 });
  }
}

/** Valor da tabela [[x, y], ...] em x, com interpolação reta. */
export function tabela(t, x) {
  if (x <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) if (x < t[i][0]) { const [a, b] = [t[i - 1], t[i]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); }
  return t[t.length - 1][1];
}

export class Carro {
  /** f = ficha técnica do catálogo; meta = medidas do modelo (rodas, raio, tamanho). */
  constructor(f, meta) {
    this.f = f;
    this.meta = meta;
    const m = (this.m = f.massa), L = meta.compr, W = meta.larg, H = meta.alt;
    this.zf = (meta.rodas[0][2] + meta.rodas[1][2]) / 2;
    this.zt = (meta.rodas[2][2] + meta.rodas[3][2]) / 2;
    this.L = this.zf - this.zt;
    this.zcg = this.zt + this.L * f.frente;
    this.h = f.cg;
    this.ix = (m * (L * L * 0.86 + H * H)) / 12;
    this.iy = (m * (L * L * 0.9 + W * W)) / 12;
    this.iz = (m * (W * W * 0.8 + H * H)) / 12;
    this.r = meta.raio.slice();
    this.px = meta.rodas.map((w) => w[0]);
    this.pz = meta.rodas.map((w) => w[2] - this.zcg);
    const bit = (this.bitola = [this.px[0] - this.px[1], this.px[2] - this.px[3]]);
    this.nest = IDX.map((i) => (m * G * (i < 2 ? f.frente : 1 - f.frente)) / 2);
    this.mola = IDX.map((i) => (this.nest[i] / G) * (2 * Math.PI * f.susp.freq[i >> 1]) ** 2);
    this.sag = IDX.map((i) => this.nest[i] / this.mola[i]);
    this.amort = IDX.map((i) => 2 * Math.sqrt((this.mola[i] * this.nest[i]) / G));
    this.barra = f.susp.barra.map((k, e) => (k * m * G * 0.5) / bit[e]); // N por metro de diferença entre os lados
    this.iw = IDX.map((i) => f.pneu.massa * this.r[i] ** 2 * 0.72);
    this.motriz = IDX.map((i) => (f.tracao.eixo === 'D' ? i < 2 : f.tracao.eixo === 'T' ? i > 1 : true));
    this.rodas = IDX.map((i) => new Roda(i));
    this.ajudas = { abs: true, tcs: true, esc: true, cambio: true, direcao: 1 };
    this.cmd = { acel: 0, freio: 0, est: 0, mao: 0, sobe: false, desce: false, re: false, nitro: 0 };
    this.p = [0, 0, 0];
    this.q = [0, 0, 0, 1];
    this.v = [0, 0, 0];
    this.w = [0, 0, 0];
    this.eventos = [];
    this.cantos = this.#cantos(W / 2 - 0.05, L / 2 - 0.06, H);
    this.zerar();
  }

  #cantos(w, l, H) {
    const y0 = 0.2 - this.h, y1 = H * 0.62 - this.h, y2 = H - this.h, c = [];
    for (const [x, y, z] of [[w, y0, l], [w, y0, -l], [w, y1, l], [w, y1, -l], [w * 0.72, y2, l * 0.12], [w * 0.72, y2, -l * 0.55], [w, y0, 0]]) c.push([x, y, z - this.zcg], [-x, y, z - this.zcg]);
    return c;
  }

  zerar() {
    Object.assign(this, { rpm: this.f.motor.lenta, wy: 0, marcha: 1, pedido: 1, trocando: 0, embreagem: 0, sopro: 0, gas: 0, freando: 0, dir: 0, cortado: 0, escAtivo: 0, tcsCorte: 1, vel: 0, vlong: 0, vlat: 0, gx: 0, gy: 0, gz: 0, tombado: 0, afogado: 0, km: 0, nitro: 1, soltando: 0, ligado: true, parado: 0, amasso: 0 });
    for (const w of this.rodas) { const i = w.i; Object.assign(w, new Roda(i)); w.comp = this.sag[i]; w.primeira = true; }
  }

  /** Põe o carro no lugar. (x, y, z) é o ponto do chão embaixo do meio do modelo. */
  por(x, y, z, q, v = 0) {
    this.zerar();
    this.q = q.slice();
    this.eixos();
    const { X, Y, Z } = this;
    this.p = [x + Y[0] * this.h + Z[0] * this.zcg, y + Y[1] * this.h + Z[1] * this.zcg, z + Y[2] * this.h + Z[2] * this.zcg];
    this.v = [Z[0] * v, Z[1] * v, Z[2] * v];
    this.w = [0, 0, 0];
    for (const w of this.rodas) w.om = v / this.r[w.i];
    if (v > 3) { this.marcha = 1; for (let m = 1; m <= this.f.cambio.marchas.length; m++) if (this.rpmEm(m, v) > this.f.motor.corte * 0.45) this.marcha = m; this.pedido = this.marcha; this.rpm = Math.max(this.f.motor.lenta, this.rpmEm(this.marcha, v)); this.embreagem = 1; }
    this.eixos();
    void X;
  }

  eixos() {
    const [x, y, z, w] = this.q;
    this.X = [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)];
    this.Y = [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)];
    this.Z = [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)];
  }

  /** Origem do modelo (chão, meio do carro) no mundo. */
  origem() { const { p, Y, Z, h, zcg } = this; return [p[0] - Y[0] * h - Z[0] * zcg, p[1] - Y[1] * h - Z[1] * zcg, p[2] - Y[2] * h - Z[2] * zcg]; }
  noMundo(a) { const { p, X, Y, Z } = this; return [p[0] + X[0] * a[0] + Y[0] * a[1] + Z[0] * a[2], p[1] + X[1] * a[0] + Y[1] * a[1] + Z[1] * a[2], p[2] + X[2] * a[0] + Y[2] * a[1] + Z[2] * a[2]]; }
  razao(m = this.marcha) { const c = this.f.cambio; return m === 0 ? 0 : (m < 0 ? -c.re : c.marchas[m - 1]) * c.final; }
  rpmEm(m, v) { return (Math.abs(this.razao(m)) * v * 9.5493) / this.r[this.motriz[2] ? 2 : 0]; }

  impulso(jx, jy, jz, rx, ry, rz) {
    const { v, w, X, Y, Z, m } = this, tx = ry * jz - rz * jy, ty = rz * jx - rx * jz, tz = rx * jy - ry * jx;
    v[0] += jx / m; v[1] += jy / m; v[2] += jz / m;
    const a = (tx * X[0] + ty * X[1] + tz * X[2]) / this.ix, b = (tx * Y[0] + ty * Y[1] + tz * Y[2]) / this.iy, c = (tx * Z[0] + ty * Z[1] + tz * Z[2]) / this.iz;
    w[0] += X[0] * a + Y[0] * b + Z[0] * c; w[1] += X[1] * a + Y[1] * b + Z[1] * c; w[2] += X[2] * a + Y[2] * b + Z[2] * c;
  }

  /** Quanto o corpo "cede" num ponto empurrado na direção n: 1/massa efetiva. */
  cede(rx, ry, rz, nx, ny, nz) {
    const { X, Y, Z } = this, tx = ry * nz - rz * ny, ty = rz * nx - rx * nz, tz = rx * ny - ry * nx;
    return 1 / this.m + (tx * X[0] + ty * X[1] + tz * X[2]) ** 2 / this.ix + (tx * Y[0] + ty * Y[1] + tz * Y[2]) ** 2 / this.iy + (tx * Z[0] + ty * Z[1] + tz * Z[2]) ** 2 / this.iz;
  }

  /* ---------- motorista eletrônico: direção, câmbio e as três letrinhas ---------- */
  dirigir(dt) {
    const { f, cmd, ajudas, rodas } = this, v = Math.abs(this.vlong), max = (f.direcao.max * Math.PI) / 180;
    // ponta do volante: em alta, virar mais que o pico do pneu só gasta borracha
    const mu = this.aderencia ?? 1, pico = (f.pneu.deriva[0] * Math.PI) / 180, giroMax = Math.atan((this.L * mu * 11.5) / Math.max(v * v, 1)) + pico * 1.15;
    const lim = Math.min(max, misturar(max, giroMax, ajudas.direcao * saturar((v - 4) / 7)));
    let alvo = cmd.angulo ?? cmd.est * lim; // rival manda o ângulo da roda direto
    if (v > 5 && this.vlong > 0) alvo += ajudas.direcao * 0.72 * Math.atan2(this.vlat + this.wy * this.zf * 0.35, v) * saturar((v - 5) / 8); // contraesterço sozinho, na medida
    alvo = limitar(alvo, -max, max);
    const vel = (f.direcao.vel ?? 3.4) * (Math.abs(alvo) < Math.abs(this.dir) || alvo * this.dir < 0 ? 1.7 : 1) * dt * (1 - 0.45 * saturar(v / 60));
    this.dir += limitar(alvo - this.dir, -vel, vel);
    const t = Math.tan(this.dir), b = this.bitola[0] / 2; // Ackermann: a roda de dentro vira mais
    rodas[0].est = Math.atan(t / (1 - (t * b) / this.L));
    rodas[1].est = Math.atan(t / (1 + (t * b) / this.L));
    this.#cambio(dt, v);
    let g = cmd.acel, fr = cmd.freio;
    if (cmd.re !== this.marcha < 0 && this.ajudas.cambio && v < 1.2 && !this.trocando) this.engatar(cmd.re ? -1 : 1);
    // pediu frente andando de costas (ou o contrário): primeiro para, dps engata. Acelerar com a marcha errada é piada pronta
    if (this.ajudas.cambio && cmd.re !== this.marcha < 0 && v >= 1.2 && g > 0) { fr = Math.max(fr, 0.85); g = 0; }
    if (this.trocando > 0) g *= f.cambio.casada ? 0.35 : 0;
    // TCS: olha a roda que mais patina e segura o acelerador
    let pat = 0;
    for (const w of rodas) if (this.motriz[w.i] && w.toca) pat = Math.max(pat, Math.abs(w.escx) * Math.sign(w.k * (this.marcha < 0 ? -1 : 1)));
    const quer = ajudas.tcs && v > 0.5 ? saturar(1.75 - pat * 0.62) : 1;
    this.tcsCorte += limitar(quer - this.tcsCorte, -dt * 14, dt * 5);
    this.tcsAtivo = this.tcsCorte < 0.93 && g > 0.2;
    g *= this.tcsCorte;
    this.gas += (g - this.gas) * Math.min(1, dt * 16);
    this.freando += (fr - this.freando) * Math.min(1, dt * 22);
    // ESC: compara o giro que o volante pediu com o que o carro tá fazendo
    this.escAtivo = 0;
    this.escF = 0;
    if (ajudas.esc && v > 7) {
      const wq = limitar((this.vlong * Math.tan(this.dir)) / (this.L + 0.0026 * v * v), -(mu * 9.6) / v, (mu * 9.6) / v), er = this.wy - wq, folga = 0.09 + 0.5 / v;
      if (Math.abs(er) > folga) { this.escF = limitar((Math.abs(er) - folga) * 2.6, 0, 1) * Math.sign(er) * (Math.abs(this.wy) > Math.abs(wq) || this.wy * wq < 0 ? 1 : 0.45); this.escAtivo = Math.abs(this.escF); this.gas *= 1 - 0.75 * this.escAtivo; }
    }
  }

  engatar(m) {
    const c = this.f.cambio;
    if (m === this.marcha || this.trocando > 0 || m > c.marchas.length || m < -1) return false;
    // reduzida criminosa o câmbio recusa: ia passar do corte
    if (m > 0 && m < this.marcha && this.rpmEm(m, Math.abs(this.vlong)) > this.f.motor.corte * 1.04) { this.eventos.push({ t: 'recusa' }); return false; }
    this.pedido = m;
    this.trocando = this.duracao = c.troca;
    this.eventos.push({ t: 'troca', m, sobe: m > this.marcha });
    return true;
  }

  #cambio(dt, v) {
    const { f, cmd } = this, M = f.motor, n = f.cambio.marchas.length;
    if (cmd.sobe) { cmd.sobe = false; if (this.marcha < 0) this.engatar(1); else this.engatar(this.marcha + 1); this.manualAte = 2.5; }
    if (cmd.desce) { cmd.desce = false; if (this.marcha > 1) this.engatar(this.marcha - 1); else if (!this.ajudas.cambio && v < 1.5) this.engatar(-1); this.manualAte = 2.5; }
    if (this.trocando > 0) {
      this.trocando -= dt;
      if (this.trocando < this.duracao * 0.5) this.marcha = this.pedido;
      if (this.trocando <= 0) this.trocando = 0;
      return;
    }
    this.manualAte = Math.max(0, (this.manualAte ?? 0) - dt);
    if (!this.ajudas.cambio || this.manualAte > 0 || this.marcha < 1) return;
    const noAr = !this.rodas.some((w, i) => this.motriz[i] && w.toca), r = this.rpmEm(this.marcha, v), sobe = M.corte * misturar(0.56, f.cambio.sobe ?? 0.965, Math.max(cmd.acel, this.freando * 0.8) ** 1.4);
    if (noAr) return;
    this.espera = Math.max(0, (this.espera ?? 0) - dt);
    if (this.marcha < n && (r > sobe || (this.rpm > M.corte * 0.985 && r > M.corte * 0.8)) && this.freando < 0.3 && !this.espera && Math.abs(this.vlat) < 6) { if (this.engatar(this.marcha + 1)) this.espera = 0.55; return; }
    if (this.marcha > 1) {
      const rm = this.rpmEm(this.marcha - 1, v), desce = M.corte * misturar(0.3, 0.62, Math.max(cmd.acel ** 2, this.freando));
      if (r < desce && rm < M.corte * 0.9 && !this.espera && this.engatar(this.marcha - 1)) this.espera = 0.3;
    }
  }

  /* ---------- um passo de física ---------- */
  passo(dt, mundo, ar) {
    this.eixos();
    const { f, X, Y, Z, p, v, w, rodas, m } = this, molhado = ar?.molhado ?? 0;
    this.vlong = v[0] * Z[0] + v[1] * Z[1] + v[2] * Z[2];
    this.vlat = v[0] * X[0] + v[1] * X[1] + v[2] * X[2];
    this.wy = w[0] * Y[0] + w[1] * Y[1] + w[2] * Y[2];
    this.vel = Math.hypot(v[0], v[1], v[2]);
    this.dirigir(dt);
    let Fx = 0, Fy = -m * G, Fz = 0, Tx = 0, Ty = 0, Tz = 0;
    const forca = (x, y, z, rx, ry, rz) => { Fx += x; Fy += y; Fz += z; Tx += ry * z - rz * y; Ty += rz * x - rx * z; Tz += rx * y - ry * x; };
    this.#ar(ar, forca);
    /* suspensão: onde cada roda encosta */
    for (const o of rodas) this.#apoio(o, dt, mundo, molhado);
    let mus = 0, nt = 0;
    for (const o of rodas) {
      const i = o.i, par = rodas[i ^ 1], k = this.mola[i], lim = this.sag[i] + f.susp.curso;
      let N = 0;
      if (o.comp > 0 && o.toca) {
        const a = o.velc > 0 ? f.susp.amort[0] : f.susp.amort[1], vb = Math.abs(o.velc), va = vb > 0.35 && o.velc > 0 ? 0.35 + (vb - 0.35) * 0.4 : vb; // amortecedor abre em pancada, senão calombo vira trampolim
        N = k * o.comp + a * this.amort[i] * va * Math.sign(o.velc) + this.barra[i >> 1] * (o.comp - par.comp);
        if (o.comp > lim) { const e = o.comp - lim; N += k * e * (o.velc > 0 ? 6 : 1.4) + this.amort[i] * 0.8 * Math.max(o.velc, 0); if (o.velc > 1.4 && !o.bateu) { o.bateu = 0.3; this.eventos.push({ t: 'fundo', f: o.velc, i }); } }
      }
      o.bateu = Math.max(0, (o.bateu ?? 0) - dt);
      o.N = limitar(N, 0, m * G * 5);
      if (!o.toca || !o.N) { o.N = 0; o.fx = o.fy = 0; continue; }
      // direção da roda deitada no plano do chão
      const s = Math.sin(o.est), c = Math.cos(o.est), nx = o.nx, ny = o.ny, nz = o.nz;
      let ax = X[0] * s + Z[0] * c, ay = X[1] * s + Z[1] * c, az = X[2] * s + Z[2] * c;
      const d = ax * nx + ay * ny + az * nz;
      ax -= nx * d; ay -= ny * d; az -= nz * d;
      const l = Math.hypot(ax, ay, az) || 1;
      o.ax = ax /= l; o.ay = ay /= l; o.az = az /= l;
      o.lx = ny * az - nz * ay; o.ly = nz * ax - nx * az; o.lz = nx * ay - ny * ax;
      const rx = (o.rx = o.cx - p[0]), ry = (o.ry = o.cy - p[1]), rz = (o.rz = o.cz - p[2]);
      const vx = v[0] + w[1] * rz - w[2] * ry, vy = v[1] + w[2] * rx - w[0] * rz, vz = v[2] + w[0] * ry - w[1] * rx;
      o.vx = vx * ax + vy * ay + vz * az;
      o.vy = vx * o.lx + vy * o.ly + vz * o.lz;
      const so = SOLOS[o.solo], carga = o.N / this.nest[i], aqua = so[5] ? 1 : aquaplana(o.lam, Math.abs(o.vx), f.pneu.desenho ?? 1);
      const temp = f.pneu.frio ? 1 - 0.1 * saturar((62 - o.calor) / 45) - 0.14 * saturar((o.calor - 112) / 60) : 1 - 0.12 * saturar((o.calor - 118) / 60);
      const solo = so[5] > 0.3 ? so[0] * misturar(1, f.pneu.terra ?? 1, so[5]) : misturar(so[0], so[1] * (f.pneu.chuva ?? 1), molhado);
      o.mu = f.pneu.mu * solo * aqua * temp * (1 - f.pneu.carga * (carga - 1)) * (i < 2 ? 1 : f.pneu.tras ?? 1);
      o.pk = ((f.pneu.patina ?? 0.1) * (1 + so[5] * 1.2)) * (0.9 + 0.1 * carga);
      o.pt = Math.tan((f.pneu.deriva[i >> 1] * Math.PI) / 180) * (0.88 + 0.12 * carga) * (1 + so[5] * 0.9);
      mus += o.mu * o.N; nt += o.N;
    }
    this.aderencia = nt > 0 ? mus / nt : 1;
    this.#tracao(dt);
    let slip = 0;
    for (const o of rodas) {
      if (!o.N) continue;
      forca(o.nx * o.N + o.ax * o.fx + o.lx * o.fy, o.ny * o.N + o.ay * o.fx + o.ly * o.fy, o.nz * o.N + o.az * o.fx + o.lz * o.fy, o.rx, o.ry, o.rz);
      slip = Math.max(slip, o.esc * saturar(o.N / this.nest[o.i]));
    }
    this.canto = slip;
    this.#agua(mundo, ar, forca);
    /* integra: primeiro velocidade, dps posição. Euler puro explode, esse aqui não */
    v[0] += (Fx / m) * dt; v[1] += (Fy / m) * dt; v[2] += (Fz / m) * dt;
    const wa = w[0] * X[0] + w[1] * X[1] + w[2] * X[2], wb = w[0] * Y[0] + w[1] * Y[1] + w[2] * Y[2], wc = w[0] * Z[0] + w[1] * Z[1] + w[2] * Z[2];
    const ta = Tx * X[0] + Ty * X[1] + Tz * X[2] - (this.iz - this.iy) * wb * wc, tb = Tx * Y[0] + Ty * Y[1] + Tz * Y[2] - (this.ix - this.iz) * wc * wa, tc = Tx * Z[0] + Ty * Z[1] + Tz * Z[2] - (this.iy - this.ix) * wa * wb;
    const a = wa + (ta / this.ix) * dt, b = wb + (tb / this.iy) * dt, c = wc + (tc / this.iz) * dt;
    w[0] = X[0] * a + Y[0] * b + Z[0] * c; w[1] = X[1] * a + Y[1] * b + Z[1] * c; w[2] = X[2] * a + Y[2] * b + Z[2] * c;
    p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
    const q = this.q, [qx, qy, qz, qw] = q, e = dt / 2;
    q[0] += (w[0] * qw + w[1] * qz - w[2] * qy) * e; q[1] += (w[1] * qw + w[2] * qx - w[0] * qz) * e; q[2] += (w[2] * qw + w[0] * qy - w[1] * qx) * e; q[3] -= (w[0] * qx + w[1] * qy + w[2] * qz) * e;
    const n = Math.hypot(q[0], q[1], q[2], q[3]);
    q[0] /= n; q[1] /= n; q[2] /= n; q[3] /= n;
    const g = Math.min(1, dt * 9);
    this.gx += ((Fx * X[0] + Fy * X[1] + Fz * X[2]) / m / G - this.gx) * g;
    this.gy += (((Fy + m * G) * Y[1]) / m / G - this.gy) * g;
    this.gz += ((Fx * Z[0] + Fy * Z[1] + Fz * Z[2]) / m / G - this.gz) * g;
    this.km += (this.vel * dt) / 1000;
    this.tombado = Y[1] < 0.35 && this.vel < 4 ? this.tombado + dt : 0;
    // conta que virou NaN não volta nunca: guarda o último lugar bom e recomeça dali
    if (!Number.isFinite(p[0] + p[1] + p[2] + v[0] + v[1] + v[2] + w[0] + w[1] + w[2] + q[0] + q[3] + this.rpm)) { const [o, r] = this.salvo; this.por(...o, r); this.quebrou = (this.quebrou ?? 0) + 1; return; }
    this.guarda = (this.guarda ?? 0) - dt;
    if (this.guarda < 0 || !this.salvo) { this.guarda = 0.5; this.salvo = [this.origem(), q.slice()]; }
  }

  #ar(ar, forca) {
    const { v, X, Y, Z, f } = this, rho = ar?.rho ?? 1.18, ux = v[0] - (ar?.vento?.[0] ?? 0), uy = v[1], uz = v[2] - (ar?.vento?.[1] ?? 0);
    const a = ux * Z[0] + uy * Z[1] + uz * Z[2], b = ux * X[0] + uy * X[1] + uz * X[2], c = ux * Y[0] + uy * Y[1] + uz * Y[2], q = 0.5 * rho, A = f.aero;
    const arr = -q * A.cxa * a * Math.abs(a) * (this.vacuo ?? 1), lat = -q * A.cxa * 2.6 * b * Math.abs(b), ver = -q * 3 * c * Math.abs(c), y = 0.06;
    forca(Z[0] * arr + X[0] * lat + Y[0] * ver, Z[1] * arr + X[1] * lat + Y[1] * ver, Z[2] * arr + X[2] * lat + Y[2] * ver, Y[0] * y - Z[0] * 0.12, Y[1] * y - Z[1] * 0.12, Y[2] * y - Z[2] * 0.12);
    const raso = Y[1] > 0.6 ? q * a * a : 0;
    for (const [k, z] of [[A.asa[0], this.zf - this.zcg], [A.asa[1], this.zt - this.zcg]]) forca(-Y[0] * k * raso, -Y[1] * k * raso, -Y[2] * k * raso, Z[0] * z, Z[1] * z, Z[2] * z);
  }

  /** O pneu é redondo: 5 amostras embaixo dele fazem o carro subir a guia em vez de teleportar. */
  #apoio(o, dt, mundo, molhado) {
    const { X, Y, Z, p, v, w, h } = this, i = o.i, r = this.r[i], lx = this.px[i], lz = this.pz[i];
    const ax = p[0] + X[0] * lx + Z[0] * lz, ay = p[1] + X[1] * lx + Z[1] * lz, az = p[2] + X[2] * lx + Z[2] * lz;
    const desce = h - r + this.sag[i] - o.comp, bx = ax - Y[0] * desce, by = ay - Y[1] * desce, bz = az - Y[2] * desce;
    const s = Math.sin(o.est), c = Math.cos(o.est);
    let fx = X[0] * s + Z[0] * c, fz = X[2] * s + Z[2] * c;
    const lf = Math.hypot(fx, fz) || 1;
    fx /= lf; fz /= lf;
    let alto = -1e9, qual = 0, solo = 255, piso = 0, n0 = 0, n1 = 1, n2 = 0;
    const qtd = this.simples ? 1 : 5, teto = ay + 0.45;
    for (let k = 0; k < qtd; k++) {
      const u = AMOSTRAS[k] * r;
      if (!mundo.chao(bx + fx * u, bz + fz * u, teto, S)) continue;
      const y = S.y + (FUNDO[k] - 1) * r;
      if (k === 0) { solo = S.tipo; piso = S.piso; n0 = S.nx; n1 = S.ny; n2 = S.nz; }
      if (y > alto + (k ? 0.004 : 0)) { alto = y; qual = k; }
    }
    if (alto < -1e8) { o.toca = false; o.comp = 0; o.velc = 0; return; }
    o.solo = soloDe(solo, piso);
    alto += ondulado(o.solo, bx, bz);
    const passo = Math.max(1.5, this.vel * 0.5) * dt;
    o.tranco = alto - o.chao;
    o.chao = o.primeira ? alto : o.chao + limitar(alto - o.chao, -passo * 3, passo);
    o.primeira = false;
    if (qual) { const u = AMOSTRAS[qual], k = FUNDO[qual]; n0 = -fx * u; n1 = k; n2 = -fz * u; }
    // distância do CG até o chão, no eixo do carro
    const den = Y[0] * n0 + Y[1] * n1 + Y[2] * n2;
    if (den < 0.25) { o.toca = false; o.comp = 0; o.velc = 0; return; }
    const d = Y[1] > 0.2 ? (qual ? (ay - o.chao) / Y[1] : ((ay - o.chao) * n1 + (ax - bx) * n0 + (az - bz) * n2) / den) : 9;
    const antes = o.comp, comp = this.sag[i] + h - d;
    o.comp = limitar(comp, 0, this.sag[i] + this.f.susp.curso + 0.12);
    o.velc = antes > 0 || comp > 0 ? limitar((o.comp - antes) / dt, -6, 6) : 0;
    o.toca = comp > 0;
    o.nx = n0; o.ny = n1; o.nz = n2;
    const e = h + this.sag[i] - o.comp;
    o.cx = ax - Y[0] * e; o.cy = ay - Y[1] * e; o.cz = az - Y[2] * e;
    o.lam = molhado * (o.solo === 'asfalto' || o.solo === 'bloquete' || o.solo === 'concreto' ? mundo.lamina?.(bx, bz) ?? 1 : 0.3);
    void v; void w;
  }

  /** Motor → embreagem → câmbio → diferencial → roda → pneu, 4 sub-passos por passo pq roda leve + pneu duro é um sistema nervoso. */
  #tracao(DT) {
    const { f, rodas } = this, M = f.motor, dt = DT / SUB, R = this.razao(), T = f.tracao, D = f.tracao.lsd ?? [0, 0, 0];
    const corte = this.cortado > 0;
    if (this.rpm > M.corte) this.cortado = 0.045; else this.cortado = Math.max(0, this.cortado - DT);
    const pedal = this.ligado ? this.gas : 0, nit = this.cmd.nitro && this.nitro > 0 && f.nitro ? 1 : 0;
    if (nit) this.nitro = Math.max(0, this.nitro - DT / f.nitro.dura); else if (f.nitro) this.nitro = Math.min(1, this.nitro + DT / 45);
    this.nitroOn = nit;
    // turbina: enche com giro e gás, esvazia na hora que tira o pé
    const tu = M.turbo;
    if (tu) {
      const quer = pedal * saturar((this.rpm - tu.ini) / tu.faixa), antes = this.sopro;
      this.sopro += (quer - this.sopro) * Math.min(1, DT / (quer > this.sopro ? tu.atraso : 0.12));
      if (antes > 0.55 && pedal < 0.15 && this.soltando <= 0) { this.soltando = 0.8; this.eventos.push({ t: 'espirro', f: antes }); }
      this.soltando -= DT;
    }
    // embreagem: arranca patinando, fecha dps. Troca de marcha abre
    const g0 = Math.abs(R) * 9.5493, media = this.motriz.reduce((s, q, i) => s + (q ? rodas[i].om : 0), 0) / (T.eixo === '4' ? 4 : 2);
    let fecha;
    if (this.trocando > 0 || !R) fecha = 0;
    else { const rr = Math.abs(media) * g0; fecha = rr > M.lenta * 1.15 ? 1 : saturar((this.rpm - M.lenta * 0.92) / (M.lenta * misturar(0.9, 2.1, pedal))) * (pedal > 0.02 ? 1 : 0); if (pedal > 0.02 && fecha < 0.15) fecha = 0.15 * saturar(pedal * 4); }
    this.embreagem += limitar(fecha - this.embreagem, -DT * 18, DT * (this.f.cambio.casada ? 9 : 6));
    if (fecha === 0 && this.trocando > 0) this.embreagem = 0;
    const cap = this.embreagem ** 1.3 * M.forca * 1.9 * (tu ? 1 + tu.ganho : 1);
    let om = this.rpm / 9.5493;
    const ie = M.inercia, sn = Math.sign(R) || 1, fbt = f.freio.forca, eb = this.freando;
    for (const o of rodas) { o.sx = 0; o.sy = 0; }
    for (let s = 0; s < SUB; s++) {
      const rpm = om * 9.5493;
      let te = 0;
      if (this.ligado) {
        te = tabela(M.curva, rpm) * (tu ? 1 + tu.ganho * this.sopro : 1) * (corte ? 0 : pedal);
        if (M.eletrico) te += M.eletrico[0] * pedal * Math.min(1, M.eletrico[1] / Math.max(rpm, 1));
        if (nit) te *= f.nitro.ganho;
        if (rpm < M.lenta) te += (M.lenta - rpm) * M.forca * 0.0035;
      }
      const atr = (M.atrito[0] + M.atrito[1] * rpm) * (1 - pedal * 0.75) * (rpm > 60 ? 1 : 0);
      let roda = 0;
      for (const i of IDX) if (this.motriz[i]) roda += rodas[i].om;
      roda /= T.eixo === '4' ? 4 : 2;
      const alvo = roda * R, iv = T.eixo === '4' ? this.iw[0] + this.iw[1] + this.iw[2] + this.iw[3] : T.eixo === 'D' ? this.iw[0] + this.iw[1] : this.iw[2] + this.iw[3];
      let tc = 0;
      if (R) tc = limitar((om - alvo) / (dt * (1 / ie + (R * R) / iv)), -cap, cap);
      om = Math.max(om + ((te - atr - tc) / ie) * dt, 0);
      const tt = tc * R * f.cambio.efic;
      for (const o of rodas) {
        const i = o.i, iw = this.iw[i], r = this.r[i];
        let td = 0;
        if (this.motriz[i]) {
          const eixo = i >> 1, quota = T.eixo === '4' ? (eixo ? 1 - T.divisao : T.divisao) : 1, te2 = tt * quota, out = rodas[i ^ 1];
          td = te2 / 2 + limitar(((out.om - o.om) * iw) / (2 * dt), -(D[0] + Math.abs(te2) * (te2 * sn > 0 ? D[1] : D[2])), D[0] + Math.abs(te2) * (te2 * sn > 0 ? D[1] : D[2])) * 0.5;
          if (T.eixo === '4') { const me = (rodas[0].om + rodas[1].om) / 2, mt = (rodas[2].om + rodas[3].om) / 2, tr = limitar(((eixo ? me - mt : mt - me) * iw) / (2 * dt), -(T.centro ?? 60), T.centro ?? 60); td += tr / 2; }
        }
        /* pneu */
        let fx = 0;
        if (o.N) {
          const av = Math.abs(o.vx), so = SOLOS[o.solo], Lx = 0.18, Ly = 0.42, baixo = saturar(1 - av / 4);
          const vs = o.om * r - o.vx;
          o.k = (o.k + (dt * vs) / Lx) / (1 + (dt * av) / Lx);
          o.t = (o.t - (dt * o.vy) / Ly) / (1 + (dt * av) / Ly);
          const teto = 1.15 + av * 6;
          o.k = limitar(o.k, -o.pk * teto, o.pk * teto);
          o.t = limitar(o.t, -o.pt * teto, o.pt * teto);
          const sx = (o.k + 0.045 * baixo * vs) / o.pk, sy = (o.t - 0.07 * baixo * o.vy) / o.pt, l = Math.hypot(sx, sy);
          if (l > 1e-6) { const c = (o.mu * o.N * curva(l)) / l; fx = c * sx * (f.pneu.puxa ?? 1.04); o.sy += c * sy; }
          o.sx += fx; o.esc = l; o.escx = sx; o.escy = sy;
          void so;
        }
        const crr = o.N ? (SOLOS[o.solo][2] + Math.abs(o.vx) * SOLOS[o.solo][5] * 0.0035) * o.N * r : 0.4;
        /* freio: ABS por roda, mais o ESC puxando a orelha de uma só */
        let tb = eb * fbt * (i < 2 ? f.freio.divisao : 1 - f.freio.divisao) * 0.5;
        if (this.ajudas.abs && av4(o.vx) && s === 0) { if (o.k < -o.pk * 1.18) o.abs = Math.max(0.08, o.abs - DT * 32); else o.abs = Math.min(1, o.abs + DT * 13); }
        tb *= this.ajudas.abs && av4(o.vx) ? o.abs : 1;
        if (this.escF && (this.escF > 0 ? i & 1 : !(i & 1))) tb += Math.abs(this.escF) * fbt * (i < 2 ? 0.17 : 0.09);
        if (i > 1) tb += this.cmd.mao * f.freio.mao;
        o.tb = tb;
        const livre = o.om + ((td - fx * r) / iw) * dt, segura = ((tb + crr) / iw) * dt;
        o.om = Math.abs(livre) <= segura ? 0 : livre - Math.sign(livre) * segura;
      }
    }
    this.rpm = om * 9.5493;
    this.torque = 0;
    for (const o of rodas) {
      o.fx = o.sx / SUB; o.fy = o.sy / SUB;
      o.giro = (o.giro + o.om * DT) % (Math.PI * 2);
      const derr = Math.hypot(o.om * this.r[o.i] - o.vx, o.vy) * (o.N > 0 ? 1 : 0), at = Math.hypot(o.fx, o.fy);
      o.calor += ((at * derr) / (f.pneu.massa * 1500) - (o.calor - 32) * (0.012 + 0.0009 * Math.abs(o.vx))) * DT;
      o.disco += ((o.tb * Math.abs(o.om)) / (f.freio.disco ?? 4200) - (o.disco - 35) * (0.02 + 0.0016 * Math.abs(o.vx))) * DT;
    }
  }

  /** Entrou no mar: boia um pouco, arrasta muito e o motor apaga. */
  #agua(mundo, ar, forca) {
    const nivel = ar?.mar;
    if (nivel === undefined || this.p[1] > nivel + 1.4) { this.fundo = 0; return; }
    const { p, v, Y, m } = this, fundo = (this.fundo = saturar((nivel - (p[1] - this.h)) / 1.25));
    if (fundo <= 0.12) return;
    const k = m * 1.9 * fundo * (0.6 + this.vel * 0.35);
    forca(-v[0] * k, m * G * 0.96 * fundo * (this.afogado > 6 ? 0.8 : 1) - v[1] * k * 1.6, -v[2] * k, Y[0] * 0.25, Y[1] * 0.25, Y[2] * 0.25);
    for (let i = 0; i < 3; i++) this.w[i] *= 1 - 0.012 * fundo;
    if (fundo > 0.55) { this.afogado += PASSO; if (this.afogado > 0.8) this.ligado = false; }
  }
}
const av4 = (v) => Math.abs(v) > 2.2;
// RNCWEB
