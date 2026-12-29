// Trânsito capixaba: anda na faixa, segura no sinal, dá seta (às vezes). Bateu nele, vira física de verdade.
import { faseSemaforo, chaveSinal } from '../mundo/objetos.js';
import { TRANSITO } from '../carros/catalogo.js';
import { aroDe, CORES_RUA, tintaDe } from '../carros/desenhista.js';
import { CHAPAS } from '../carros/chapas.js';
import { embalo } from '../carros/boneco.js';
import { carros as bater } from '../fisica/batida.js';
import { deitar, limitar, misturar, qEixo, qGirar, qMult, qNormalizar, saturar } from '../base/matematica.js';

const FROTA = [['milzinho', 0.27], ['tucano', 0.25], ['sertao', 0.22], ['firma', 0.05], ['mare', 0.06], ['besouro', 0.04], ['itaunas', 0.07], ['busao', 0.04]];
const VMAX = [80, 60, 60, 50, 40, 20, 20], VIRA = [0, 1, 0, 0], S = {}, S2 = {};
/** qto cada tipo de rua recebe de carro */
const PESO = [1.5, 1.4, 1.2, 0.9, 0.35, 0.04, 0];
const HORA = [[0, 0.22], [4, 0.12], [6, 0.6], [7.5, 1], [9.5, 0.75], [12, 0.85], [15, 0.75], [17.5, 1.1], [19.5, 0.85], [22, 0.5], [24, 0.22]];

/** Um carro no piloto automático. Sabe fingir de corpo rígido na hora do teste de batida. */
export class Motorista {
  constructor(jogo, id, v, sentido, s) {
    const cor = CORES_RUA[Math.floor(Math.random() * CORES_RUA.length)], g = jogo.carros.garagem.pega(id);
    Object.assign(this, { jogo, m: id, meta: g.meta, v, sentido, s, n: 0, vel: 0, calma: 0.82 + Math.random() * 0.32, curva: null, prox: null, giro: 0, rodado: 0, est: 0, desvio: 0, puxa: 0, cedeu: 0, recua: 0, freando: 0, pos: [0, 0, 0], q: [0, 0, 0, 1], luz: new Uint8Array(4), mais: Uint8Array.from([0, Math.random() * 90, 1 + Math.floor(Math.random() * (CHAPAS - 3)), 0]), sem: Math.random() * 9, preso: 0, arf: 0 });
    this.tinta = tintaDe(id === 'busao' ? [[232, 232, 226, 0], [28, 92, 168, 40], [226, 176, 30, 0]][Math.floor(Math.random() * 3)] : id === 'firma' ? CORES_RUA[0] : cor, id === 'besouro' ? CORES_RUA[0] : [30, 31, 33, 0], aroDe(id, Math.floor(Math.random() * 5)));
    this.n = Math.floor(Math.random() * jogo.rede.quantas(v));
    this.vel = this.limite() * 0.8;
    this.rodas = g.meta.rodas.map((_, i) => ({ p: [0, 0, 0], q: [0, 0, 0, 1], e: g.meta.raio[i] / g.meta.raio[0], luz: new Uint8Array(4) }));
    this.colocar(0);
  }

  // na chuva todo mundo tira o pé, menos vc
  limite() { const v = this.v; return ((v.vmax || VMAX[v.classe]) / 3.6) * this.calma * (v.piso > 1 && v.piso !== 3 ? 0.6 : 1) * (1 - 0.1 * (this.jogo.amb?.ar.molhado ?? 0) - 0.14 * (this.jogo.amb?.ar.poca ?? 0)); }
  fim() { return (this.sentido > 0 ? this.v.t1 - this.s : this.s - this.v.t0) - (this.prox?.corte ?? 0); }

  /** Ponto no meio da faixa, a `mais` metros daqui pra frente dentro da via. */
  naFaixa(v, sentido, s, n, o) { this.jogo.rede.ponto(v, limitar(s, 0, v.L), o); const f = this.jogo.rede.faixa(v, sentido, n) + this.desvio * sentido; o.x -= o.dz * f; o.z += o.dx * f; o.dx *= sentido; o.dz *= sentido; return o; }

  /** Escolhe pra onde vai e desenha a curva entre as duas faixas. */
  planejar() {
    const { rede } = this.jogo, op = rede.saidas(this.v, this.sentido), a = this.naFaixa(this.v, this.sentido, this.sentido > 0 ? this.v.t1 : this.v.t0, this.n, {});
    let melhor = null, nota = -1;
    for (const o of op) {
      const b = this.naFaixa(o.v, o.sentido, o.sentido > 0 ? o.v.t0 : o.v.t1, 0, {}), reto = a.dx * b.dx + a.dz * b.dz;
      if (reto < -0.75) continue;
      const beco = !rede.saidas(o.v, o.sentido).length;
      if (beco && (o.v.mao || o.v.t1 - o.v.t0 < 26)) continue;
      const k = (PESO[o.v.classe] + 0.05) * (reto > 0.8 ? 2.2 : 1) * (0.35 + Math.random()) * (beco ? 0.12 : 1);
      if (k > nota) { nota = k; melhor = { ...o, reto }; }
    }
    if (!melhor) {
      const { v, sentido: s } = this;
      // mão única fechada não tem volta: para, liga o alerta e faz fila
      this.prox = v.mao || v.t1 - v.t0 < 26 ? 'acabou' : { v, sentido: -s, n: 0, seta: -1, raio: 1.5, corte: (s > 0 ? v.fecha?.b : v.fecha?.a) == null ? 7 : 0, manobra: true };
      this.no = s > 0 ? v.b : v.a;
      return;
    }
    const n = Math.min(melhor.reto > 0.8 ? this.n : 0, rede.quantas(melhor.v) - 1), b = this.naFaixa(melhor.v, melhor.sentido, melhor.sentido > 0 ? melhor.v.t0 : melhor.v.t1, n, {}), d = Math.hypot(b.x - a.x, b.z - a.z), k = d * 0.42, lado = a.dx * b.dz - a.dz * b.dx;
    this.prox = { ...melhor, n, d: d * (1 + 0.12 * (1 - melhor.reto)), P: [a.x, a.z, a.x + a.dx * k, a.z + a.dz * k, b.x - b.dx * k, b.z - b.dz * k, b.x, b.z], raio: melhor.reto > 0.98 ? 1e3 : d / Math.max(0.2, 2 * Math.sin(Math.acos(limitar(melhor.reto, -1, 1)) / 2)), seta: melhor.reto > 0.8 ? 0 : lado > 0 ? -1 : 1 };
    this.no = this.sentido > 0 ? this.v.b : this.v.a;
  }

  /** Rua sem saída: esterça, dá ré, sai pro outro lado. Três arcos do eixo de trás, que carro nenhum gira no próprio umbigo. */
  virar() {
    const { v, sentido: s } = this, a = this.naFaixa(v, s, this.s, this.n, {}), b = this.naFaixa(v, -s, this.s, 0, {}), h = this.meta, tras = -h.rodas[2][2];
    const R = limitar((h.rodas[0][2] + tras) * 1.85, 4.2, 8), lado = (b.x - a.x) * a.dz - (b.z - a.z) * a.dx, abre = limitar(Math.acos(limitar(1 - (lado * 0.5 + v.meia * 0.35) / R, -1, 1)), 0.6, 1.15);
    const volta = Math.acos(limitar(lado / (2 * R) - 1 + Math.cos(abre), -0.95, Math.cos(abre)));
    this.puxa = 0;
    this.curva = { v, sentido: -s, n: 0, seta: -1, raio: 1.5, a, R, tras, giros: [0, abre, volta, Math.PI], k: 0, s: 0, pausa: 0.5, s0: this.s };
    this.prox = null;
  }

  /** Ponto e rumo dentro da manobra: u pra frente da rua, l pra esquerda. */
  noArco(o) {
    const { a, R, tras, giros: g, k, s } = this.curva, sn = Math.sin, cs = Math.cos;
    let u = -tras, l = 0;
    for (let i = 0; i <= k && i < 3; i++) { const t = i < k ? g[i + 1] : g[i] + s / R, q = i === 1 ? -1 : 1; u += q * R * (sn(t) - sn(g[i])); l += q * R * (cs(g[i]) - cs(t)); if (i === k) o.t = t; }
    if (k > 2) o.t = Math.PI;
    const c = cs(o.t), d = sn(o.t);
    u += tras * c; l += tras * d;
    o.x = a.x + a.dx * u + a.dz * l; o.z = a.z + a.dz * u - a.dx * l; o.dx = a.dx * c + a.dz * d; o.dz = a.dz * c - a.dx * d; o.y = NaN; o.u = u;
    return o;
  }

  manobrar(dt, livre) {
    const c = this.curva, d = c.R * (c.giros[c.k + 1] - c.giros[c.k]), re = c.k === 1;
    if ((c.pausa -= dt) > 0 || (!re && livre < 1.2)) { this.vel = 0; this.freando = 1; return !this.v.morta; }
    const vai = Math.min(2.2, Math.sqrt(1.8 * (d - c.s)) + 0.12), v = Math.abs(this.vel) + limitar(vai - Math.abs(this.vel), -5 * dt, 1.5 * dt);
    this.freando = vai < 1.4 && d - c.s < 1 ? 1 : 0;
    this.vel = re ? -v : v;
    c.s += v * dt;
    if (c.s < d) return !this.v.morta;
    c.k++; c.s = 0; c.pausa = 0.55; this.vel = 0;
    if (c.k < 3) return !this.v.morta;
    const o = this.noArco(S2), s = limitar(c.s0 - c.sentido * o.u, c.v.t0, c.v.t1), { x, z } = o, b = this.naFaixa(c.v, c.sentido, s, 0, {});
    Object.assign(this, { sentido: c.sentido, n: 0, s, curva: null, resto: [x - b.x, z - b.z] });
    this.jogo.transito.soltarNo(this);
    return !this.v.morta;
  }

  /** Distância livre à frente e a velocidade de quem tá lá. */
  radar(todos) {
    const F = [Math.sin(this.giro), Math.cos(this.giro)], alc = 7 + this.vel * 2.6;
    let d = 1e3, vf = 0;
    for (const o of todos) {
      if (o === this) continue;
      const p = o.pos ?? o.p, dx = p[0] - this.pos[0], dz = p[2] - this.pos[2];
      if (Math.abs(dx) > alc + 6 || Math.abs(dz) > alc + 6) continue;
      const f = dx * F[0] + dz * F[1], l = Math.abs(dx * F[1] - dz * F[0]), cl = (o.meta.larg + this.meta.larg) / 2 + 0.25 + f * 0.025;
      if (f <= 0 || l > cl || Math.abs(p[1] - this.pos[1]) > 3) continue;
      const g = f - (o.meta.compr + this.meta.compr) / 2, og = o.giro ?? Math.atan2(o.Z[0], o.Z[2]), v = o.vlong ?? o.vel, k = Math.cos(og - this.giro);
      if (k < -0.3 && l > 1.1) continue; // é a contramão passando do lado, segue o jogo
      if (g < d) { d = g; vf = v * k; }
    }
    return [d, vf];
  }

  /** Racha, sirene ou buzinada chegando: quem tem juízo joga pra direita e deixa passar. */
  ceder(dt) {
    const v = this.v, F = [Math.sin(this.giro), Math.cos(this.giro)];
    let vem = false;
    for (const o of this.jogo.transito.pressa) {
      const dx = o.p[0] - this.pos[0], dz = o.p[2] - this.pos[2], f = dx * F[0] + dz * F[1];
      if (Math.abs(dx * F[1] - dz * F[0]) > 9 || Math.abs(f) > 130 || Math.abs(o.p[1] - this.pos[1]) > 4) continue;
      const fecha = (this.vel - o.v[0] * F[0] - o.v[2] * F[1]) * Math.sign(f);
      if (fecha > 3 && Math.abs(f) / fecha < 3.6) { vem = true; break; }
    }
    this.cedeu = vem ? 1.8 : Math.max(0, this.cedeu - dt);
    const sobra = this.n || this.curva ? 0 : Math.max(0, v.meia - Math.abs(this.jogo.rede.faixa(v, this.sentido, 0)) - this.meta.larg / 2 + (v.urbana ? -0.12 : 0.8));
    this.puxa = limitar((this.cedeu > 0 ? sobra : 0) - this.desvio, -0.9, 1.5) * saturar(this.vel / 5);
    this.desvio += this.puxa * dt;
    return this.cedeu > 0;
  }

  andar(dt, todos, tempo) {
    if (this.curva?.giros) return this.manobrar(dt, this.radar(todos)[0]);
    if (!this.curva && !this.prox && this.fim() < 45 + this.vel) this.planejar();
    let alvo = this.limite() * (this.ceder(dt) ? 0.6 : 1), [d, vf] = this.radar(todos);
    // cara a cara com rival numa rua de uma faixa: alguém tem que dar ré, e não vai ser quem tá correndo
    if (this.preso > 1.2 && this.jogo.transito.pressa.length && !this.curva) { this.recua = 2.6; this.preso = 0; }
    if (this.recua > 0) {
      this.recua -= dt;
      this.vel += limitar(-2.8 - this.vel, -2.5 * dt, 2.5 * dt);
      if ((this.sentido > 0 ? this.s - this.v.t0 : this.v.t1 - this.s) < 1) { this.vel = 0; this.recua = 0; }
      this.s += this.vel * dt * this.sentido;
      this.freando = 0;
      if (this.recua <= 0) this.vel = 0;
      return !this.v.morta;
    }
    const para = (x) => { if (x < d) { d = Math.max(x, 0); vf = 0; } };
    if (this.curva) alvo = Math.min(alvo, Math.sqrt(2.6 * this.curva.raio));
    else {
      const f = this.fim();
      for (const l of this.v.lombas ?? []) { const q = (l.s - this.s) * this.sentido; if (q > -2 && q < 45) alvo = Math.min(alvo, Math.sqrt(4.6 ** 2 + Math.max(0, q - 3) * 3)); }
      if (this.prox && this.prox !== 'acabou') {
        alvo = Math.min(alvo, Math.sqrt(2.6 * this.prox.raio + Math.max(0, f) * 3.2));
        const si = this.v.sinais?.find((q) => q.sentido === this.sentido);
        if (si) { const c = faseSemaforo(si.chave, tempo); if ((c === 0 || (c === 1 && f > this.vel * 1.1)) && f > -1) para(f - 1.2); }
        const cruza = this.sentido > 0 ? this.v.cedeB : this.v.cedeA;
        if (!si && cruza && f < 14) this.jogo.transito.vezDe(this, f) || para(f - 0.8);
      } else if (this.prox === 'acabou') { para(f - 1); if (this.vel < 0.3) this.espera = (this.espera ?? 0) + dt; }
    }
    // IDM: o modelo que os engenheiros de tráfego usam de verdade
    const folga = 2.2 + this.vel * 1.25 + Math.max(0, (this.vel * (this.vel - vf)) / 5.4), a = 1.9 * (1 - (this.vel / Math.max(alvo, 0.5)) ** 4 - (folga / Math.max(d, 0.3)) ** 2), ac = limitar(a, -7.5, 1.9);
    this.freando += ((ac < -0.6 || (this.vel < 0.4 && d < 6) ? 1 : 0) - this.freando) * Math.min(1, dt * 12);
    this.vel = Math.max(0, this.vel + ac * dt);
    if (d < 1 && this.vel < 0.3) this.preso += dt; else this.preso = Math.max(0, this.preso - dt);
    let r = this.vel * dt;
    if (this.curva) { this.curva.t += r / Math.max(this.curva.d, 0.5); if (this.curva.t >= 1) { const c = this.curva; r = (c.t - 1) * c.d; this.v = c.v; this.sentido = c.sentido; this.n = c.n; this.s = (c.sentido > 0 ? c.v.t0 : c.v.t1) + r * c.sentido; this.curva = null; this.jogo.transito.soltarNo(this); } } else {
      this.s += r * this.sentido;
      if (this.fim() <= 0) { if (!this.prox) this.planejar(); if (this.prox === 'acabou') return false; if (this.prox.manobra) { this.virar(); return !this.v.morta; } this.curva = { ...this.prox, t: -this.fim() / Math.max(this.prox.d, 0.5) }; this.prox = null; }
    }
    return !this.v.morta;
  }

  colocar(dt) {
    const o = S2, m = this.jogo.mundo, h = this.meta, ant = this.giro;
    const vira = this.curva?.giros;
    if (vira) this.noArco(o);
    else if (this.curva) { const c = this.curva, t = Math.min(c.t, 1), u = 1 - t, P = c.P, b = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; o.x = P[0] * b[0] + P[2] * b[1] + P[4] * b[2] + P[6] * b[3]; o.z = P[1] * b[0] + P[3] * b[1] + P[5] * b[2] + P[7] * b[3]; o.dx = 3 * u * u * (P[2] - P[0]) + 6 * u * t * (P[4] - P[2]) + 3 * t * t * (P[6] - P[4]); o.dz = 3 * u * u * (P[3] - P[1]) + 6 * u * t * (P[5] - P[3]) + 3 * t * t * (P[7] - P[5]); o.y = this.pos[1]; if (Math.hypot(o.dx, o.dz) < 1e-3) { o.dx = Math.sin(ant); o.dz = Math.cos(ant); } } else this.naFaixa(this.v, this.sentido, this.s, this.n, o);
    let g = Math.atan2(o.dx, o.dz) - Math.atan2(this.puxa, Math.max(this.vel, 2.5));
    if (vira) { this.est += (limitar([0.5, -0.5, 0.5, 0][this.curva.k] - this.est, -1.5 * dt, 1.5 * dt)); } else if (dt) { const q = ((g - ant + Math.PI * 3) % (Math.PI * 2)) - Math.PI, k = 1 - Math.exp(-dt * 9); g = ant + q * k; this.est += (limitar((q * k) / Math.max(this.vel * dt, 0.02) * (h.rodas[0][2] - h.rodas[2][2]), -0.55, 0.55) - this.est) * k; }
    this.giro = g;
    if (this.resto) { const [x, z] = this.resto, k = Math.exp(-dt * 1.6); o.x += x; o.z += z; this.resto = Math.abs(x) + Math.abs(z) < 0.02 ? null : [x * k, z * k]; }
    const fx = Math.sin(g), fz = Math.cos(g), za = h.rodas[0][2], zb = h.rodas[2][2], teto = (Number.isFinite(o.y) ? o.y : this.pos[1] || 1e4) + 2.2;
    const a = m.chao(o.x + fx * za, o.z + fz * za, teto, S), ya = S.y, nx = S.nx, nz = S.nz, b = m.chao(o.x + fx * zb, o.z + fz * zb, teto, S), yb = S.y;
    if (!a || !b) return;
    const y = misturar(yb, ya, -zb / (za - zb)), sobe = (ya - yb) / (za - zb), rol = (nx + S.nx) / 2 * fz - ((nz + S.nz) / 2) * fx, l = Math.hypot(sobe, 1);
    // normal do chão montada com a subida entre os eixos + a inclinação de lado
    const N = qNormalizar([-fx * sobe + fz * rol, 1, -fz * sobe - fx * rol, 0]);
    this.arf += (((this.freando > 0.5 ? 0.012 : 0) * saturar(this.vel / 6)) - this.arf) * Math.min(1, dt * 5);
    const Q = qMult(deitar(g, N[0], N[1], N[2]), qEixo([1, 0, 0], this.arf));
    this.pos[0] = o.x; this.pos[1] = dt ? this.pos[1] + (y - this.pos[1]) * (1 - Math.exp(-dt * 24)) : y; this.pos[2] = o.z;
    this.q = Q;
    this.rodado = (this.rodado + (this.vel * dt) / h.raio[0]) % (Math.PI * 2);
    void l;
  }

  vestir(tempo, acesas, chuva) {
    const q = this.q, p = this.pos, h = this.meta, gira = qEixo([1, 0, 0], this.rodado), est = qEixo([0, 1, 0], this.est);
    for (let i = 0; i < 4; i++) { const w = this.rodas[i], l = qGirar(q, h.rodas[i]), k = qMult(q, i < 2 ? qMult(est, gira) : gira); w.p[0] = p[0] + l[0]; w.p[1] = p[1] + l[1]; w.p[2] = p[2] + l[2]; w.q = i % 2 ? qMult(k, VIRA) : k; w.luz[1] = 255 * embalo(Math.abs(this.vel) / h.raio[0]); }
    const pisca = (tempo + this.sem) % 0.72 < 0.4 ? 255 : 0, s = this.curva?.seta ?? (this.prox?.seta && this.fim() < 38 ? this.prox.seta : 0), L = this.luz;
    L[0] = acesas > 0.08 || chuva > 0.3 ? 205 : 0; L[1] = this.freando > 0.4 ? 255 : 0; L[2] = s > 0 || this.espera ? pisca : 0; L[3] = s < 0 || this.espera ? pisca : 0; this.mais[0] = this.curva?.k === 1 && this.curva.giros ? 255 : 0;
    const F = [Math.sin(this.giro), Math.cos(this.giro)], y = p[1], m = this.jogo.mundo;
    if (L[0] && this.olho < 110) this.pista = [4, 10, 19, 32].map((d) => { const z = d + h.compr / 2; return m.chao(p[0] + F[0] * z, p[2] + F[1] * z, y + 2.5, S) ? S.y - y - qGirar(q, [0, 0, h.compr / 2])[1] : 0; });
  }

  /* cara de corpo rígido */
  origem() { return this.pos; }
  get p() { return this.pos; }
  get X() { return qGirar(this.q, [1, 0, 0]); }
  get Y() { return qGirar(this.q, [0, 1, 0]); }
  get Z() { return qGirar(this.q, [0, 0, 1]); }
}

export class Transito {
  constructor(jogo) {
    this.jogo = jogo;
    this.l = [];
    this.nos = new Map();
    this.densidade = 1;
    this.pressa = [];
    this.t = 0;
    jogo.mundo.ouvintes.push(this);
  }

  /** Amarra cada semáforo na rua que ele manda. */
  entrou(b) {
    for (let i = 0; i < b.sinais.length; i += 6) {
      if (b.sinais[i + 4] !== 1) continue;
      const g = b.sinais[i + 3], dx = -Math.sin(g), dz = -Math.cos(g), r = this.jogo.rede.perto(b.sinais[i] + b.ox, b.sinais[i + 2] + b.oz, { raio: 14, dx, dz });
      if (r) (r.v.sinais ??= []).push({ sentido: r.dx * dx + r.dz * dz > 0 ? 1 : -1, chave: chaveSinal(b.sinais[i + 5], g) });
    }
  }

  limpar() { this.l.length = 0; this.nos.clear(); this.visiveis = []; }
  get visiveis() { return this.vis ?? []; }
  set visiveis(v) { this.vis = v; }

  /** Cruzamento sem sinal: um de cada vez, e quem vem na rua maior passa primeiro. */
  vezDe(c, f) {
    const no = c.no, d = this.nos.get(no);
    if (d && d.c !== c && this.t - d.t < 7 && !d.c.morto) return false;
    for (const o of this.l) if (o !== c && !o.curva && o.no === no && o.prox && !(o.sentido > 0 ? o.v.cedeB : o.v.cedeA) && o.fim() < Math.max(26, o.vel * 2.6) && o.vel > 2.5) return false;
    if (f < 5) this.nos.set(no, { c, t: this.t });
    return true;
  }
  soltarNo(c) { for (const [n, d] of this.nos) if (d.c === c) this.nos.delete(n); c.no = null; }

  meta() {
    const h = this.jogo.amb.hora ?? 12;
    let k = 1;
    for (let i = 1; i < HORA.length; i++) if (h <= HORA[i][0]) { k = misturar(HORA[i - 1][1], HORA[i][1], (h - HORA[i - 1][0]) / (HORA[i][0] - HORA[i - 1][0])); break; }
    return Math.round(this.jogo.nivel.transito * k * this.densidade);
  }

  /** Nasce longe do olho: na frente a 160 m ou mais, atrás pode ser mais perto. */
  nascer(primeira) {
    const { rede, mundo, jogador, rend } = this.jogo, a = Math.random() * Math.PI * 2, d = primeira ? 25 + Math.random() * 200 : 130 + Math.random() * 130, P = jogador.p, x = P[0] + Math.sin(a) * d, z = P[2] + Math.cos(a) * d;
    const r = rede.perto(x, z, { raio: 50, filtro: (v) => v.classe < 5 && v.t1 - v.t0 > 16 && (v.piso < 4 || v.classe < 2) });
    if (!r || Math.random() > PESO[r.v.classe] || Math.abs((mundo.em(r.x, r.z)?.min ?? 0) - P[1]) > 300) return;
    const F = rend.cam.frente, dx = r.x - P[0], dz = r.z - P[2], l = Math.hypot(dx, dz);
    if (!primeira && l < 175 && (dx * F[0] + dz * F[2]) / l > 0.35) return;
    if (primeira && l < 34) return;
    // grid de largada é só de quem vai correr
    const m = this.jogo.modo;
    if (m?.percurso && !(m.tempo > 12) && Math.hypot(r.x - m.percurso.x[0], r.z - m.percurso.z[0]) < 330) return;
    for (const o of this.l) if (Math.hypot(o.pos[0] - r.x, o.pos[2] - r.z) < 16) return;
    let q = Math.random(), id = 'milzinho';
    for (const [m, p] of FROTA) { id = m; if ((q -= p) < 0) break; }
    if (id === 'busao' && r.v.classe > 3) id = 'tucano';
    if (!this.jogo.carros.garagem.pega(id)) return;
    this.l.push(new Motorista(this.jogo, id, r.v, r.v.mao || Math.random() < 0.5 ? 1 : -1, limitar(r.s, r.v.t0 + 1, r.v.t1 - 1)));
  }

  passo(dt) {
    const { jogador, outros, carros, amb } = this.jogo, P = jogador.p;
    this.t += dt;
    this.corpos = [jogador, ...outros];
    /* encostou no jogador ou num rival? acorda pra física cheia */
    for (const c of this.l) {
      if (c.morto) continue;
      for (const o of this.corpos) if (Math.abs(o.p[0] - c.pos[0]) < 9 && Math.abs(o.p[2] - c.pos[2]) < 9 && encosta(o, c)) { this.acordar(c, o); break; }
    }
    if ((this.tp = (this.tp ?? 0) - dt) < 0) { // lista curta de parados por perto, 5x por segundo
      this.tp = 0.2;
      this.parados = [];
      for (const g of carros.parados.values()) if (g.l && this.jogo.mundo.distancia(g.b, P) < 40) for (const c of g.l) if (!c.sumiu && c.azar < (carros.lotacao ?? 0.75) && this.corpos.some((o) => Math.abs(o.p[0] - c.pos[0]) < 26 && Math.abs(o.p[2] - c.pos[2]) < 26)) this.parados.push(c);
    }
    for (const c of this.parados ?? []) { if (c.sumiu) continue; c.meta ??= carros.garagem.pega(c.m)?.meta; if (!c.meta) continue; for (const o of this.corpos) if (Math.abs(o.p[0] - c.pos[0]) < 8 && Math.abs(o.p[2] - c.pos[2]) < 8 && encosta(o, c)) { this.acordar(c, o, true); break; } }
    void amb;
  }

  /** Troca o boneco por um carro completo, com a msm velocidade e cor. */
  acordar(c, quem, parado = false) {
    const { outros, carros } = this.jogo, f = TRANSITO[c.m] ? c.m : c.m, n = this.jogo.criar(f, {}, { simples: true, rua: true });
    n.por(c.pos[0], c.pos[1], c.pos[2], c.q, parado ? 0 : c.vel);
    Object.assign(n.boneco, { tinta: c.tinta, alerta: true });
    n.boneco.mais[1] = c.mais[1];
    n.boneco.mais[2] = c.mais[2];
    n.boneco.sujo = c.mais[1] / 255;
    n.cmd.mao = parado ? 1 : 0.35;
    n.cmd.freio = parado ? 0.3 : 0.85;
    n.ajudas.cambio = false;
    n.nasceu = this.t;
    n.boneco.guardar();
    if (parado) { c.sumiu = true; n.parado = c; } else { c.morto = true; this.soltarNo(c); }
    outros.push(n);
    if (quem) bater(quem, n);
    const soltos = outros.filter((o) => o.rua);
    if (soltos.length > 9) { const o = soltos.sort((a, b) => Math.hypot(b.p[0] - quem.p[0], b.p[2] - quem.p[2]) - Math.hypot(a.p[0] - quem.p[0], a.p[2] - quem.p[2]))[0]; outros.splice(outros.indexOf(o), 1); }
    void carros;
  }

  vestir(f, dt, { tempo, acesas, chuva }) {
    const { jogador, outros, mundo } = this.jogo, P = jogador.p;
    if (this.jogo.estado !== 'menu' || this.noMenu) {
      const quer = this.meta();
      if (this.l.length < quer) for (let i = 0, n = this.l.length < quer * 0.4 ? 6 : 1; i < n; i++) this.nascer(this.primeiras > 0);
      this.primeiras = Math.max(0, (this.primeiras ?? 60) - 1);
    }
    const todos = [jogador, ...outros, ...this.l], buzina = this.jogo.comandos?.buzina && this.jogo.estado === 'dirigindo';
    this.pressa = this.jogo.modo?.percurso ? [jogador, ...outros.filter((o) => o.piloto)] : buzina ? [jogador] : [];
    const F = this.jogo.rend.cam.frente;
    this.l = this.l.filter((c) => {
      const dx = c.pos[0] - P[0], dz = c.pos[2] - P[2], d = (c.olho = Math.hypot(dx, dz)), foiEmbora = c.espera > 7 && (d > 150 || (d > 30 && (dx * F[0] + dz * F[2]) / d < 0.3));
      if (c.morto || foiEmbora || d > 340 || c.preso > 25 || !mundo.em(c.pos[0], c.pos[2]) || !c.andar(dt, todos, tempo)) { this.soltarNo(c); c.morto = true; return false; }
      c.colocar(dt);
      c.vestir(tempo, acesas, chuva);
      return true;
    });
    this.visiveis = this.l;
    // carro batido que ficou longe some da memória
    for (let i = outros.length - 1; i >= 0; i--) { const o = outros[i]; if (o.rua && this.t - o.nasceu > 12 && Math.hypot(o.p[0] - P[0], o.p[2] - P[2]) > 190) outros.splice(i, 1); }
    void f;
  }
  reiniciar() { this.limpar(); this.primeiras = 60; }
}

/** Teste rápido dos dois retângulos, com 6 cm de folga pra acordar antes do contato. */
function encosta(a, b) {
  const A = a.origem?.() ?? a.pos, B = b.pos, Z = a.Z, q = b.q, bz = b.Z ?? qGirar(q, [0, 0, 1]);
  if (Math.abs(A[1] - B[1]) > 2.4) return false;
  const la = Math.hypot(Z[0], Z[2]) || 1, lb = Math.hypot(bz[0], bz[2]) || 1, ax = Z[0] / la, az = Z[2] / la, bx = bz[0] / lb, bzz = bz[2] / lb, dx = A[0] - B[0], dz = A[2] - B[2], wa = a.meta.larg / 2 + 0.02, l1 = a.meta.compr / 2 + 0.02, wb = b.meta.larg / 2 + 0.02, l2 = b.meta.compr / 2 + 0.02, k = Math.abs(ax * bx + az * bzz), s = Math.abs(ax * bzz - az * bx);
  return Math.abs(dx * ax + dz * az) < l1 + l2 * k + wb * s && Math.abs(dx * az - dz * ax) < wa + l2 * s + wb * k && Math.abs(dx * bx + dz * bzz) < l2 + l1 * k + wa * s && Math.abs(dx * bzz - dz * bx) < wb + l1 * s + wa * k;
}
// RNCWEB
