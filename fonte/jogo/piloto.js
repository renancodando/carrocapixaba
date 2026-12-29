// Quem dirige os outros carros. Rival segue a linha e ultrapassa; viatura segue a linha até te ver e aí vai na placa.
import { fichaDe } from '../carros/catalogo.js';
import { deitar, limitar, saturar, misturar } from '../base/matematica.js';

const O = {}, A = {};

export class Piloto {
  constructor(jogo, percurso, carro, { ritmo = 0.94, nome = '', s = 0, lado = 0, alvo = null, ficha = null } = {}) {
    Object.assign(this, { jogo, percurso, carro, ritmo, nome, s, lado, volta: 0, alvo, t: Math.random() * 0.03, desvio: null, preso: 0, re: 0, fuga: null, mania: Math.random() - 0.5, longe: false, erro: 0 });
    this.f = ficha ?? fichaDe(carro.boneco.m);
    this.tempo();
    carro.piloto = (dt) => this.passo(dt);
    carro.simples = true;
  }

  get total() { return this.volta * this.percurso.L + this.s; }

  /** Virou o tempo no meio da corrida? Refaz a conta, senão ele chega na curva achando que tá seco. */
  tempo() {
    const { molhado, poca = 0, sabao = 0 } = this.jogo.amb.clima, agua = molhado + poca + sabao;
    if (this.perfil && Math.abs(agua - this.agua) < 0.15) return;
    this.agua = agua;
    this.perfil = this.percurso.perfil(this.f, { molhado, poca, sabao, ritmo: this.ritmo });
  }

  /** Longe do jogador não tem chão carregado: anda na planilha e volta pra física qdo chegar perto. */
  distancia(dt, vista) {
    this.tempo();
    const c = this.carro, P = this.jogo.jogador.p, d = Math.hypot(c.p[0] - P[0], c.p[2] - P[2]), tem = this.jogo.mundo.em(c.p[0], c.p[2]), some = d > vista || !tem;
    if (some && !this.longe) { this.longe = true; this.vf = Math.max(c.vlong, 5); c.dormindo = true; }
    if (!this.longe) return;
    const v = this.percurso.veloc(this.perfil, this.s) * this.embalo() * 0.97;
    this.vf += limitar(v - this.vf, -9 * dt, 5 * dt);
    if (this.jogo.modo?.correndo !== false) this.andar(this.vf * dt);
    this.percurso.em(this.s, null, O);
    c.p[0] = O.x; c.p[1] = O.y + c.h; c.p[2] = O.z;
    c.q = deitar(Math.atan2(O.dx, O.dz), 0, 1, 0);
    c.eixos();
    c.boneco.guardar();
    if (d < vista - 60 && this.jogo.mundo.chao(O.x, O.z, O.y + 3, A)) {
      this.longe = false;
      c.dormindo = false;
      c.por(O.x, A.y + 0.02, O.z, deitar(Math.atan2(O.dx, O.dz), A.nx, A.ny, A.nz), this.vf);
      c.boneco.guardar();
      c.boneco.antes = null;
    }
  }
  andar(m) { this.s += m; if (this.s >= this.percurso.L) { if (this.percurso.fechado) { this.s -= this.percurso.L; this.volta++; } else this.s = this.percurso.L; } }

  /** Elástico leve: ninguém quer corrida de um carro só. */
  embalo() { const m = this.jogo.modo, d = (m?.totalJogador ?? this.total) - this.total; return 1 + limitar(d / 900, -0.055, 0.075) + (this.alvo ? 0.06 : 0); }

  passo(dt) {
    const c = this.carro;
    this.t -= dt;
    if (this.t > 0) return;
    this.t += 1 / 40;
    const v = c.vlong, P = this.percurso, q = P.achar(c.p[0], c.p[2], this.s, 30, 45);
    if (q) { const d = q.s - this.s; if (P.fechado && d < -P.L / 2) this.volta++; else if (P.fechado && d > P.L / 2) this.volta--; this.s = q.s; this.fora = q.d; this.lado = q.lado; }
    const cmd = c.cmd, modo = this.jogo.modo;
    if (modo?.correndo === false || this.parado || (!P.fechado && this.s > P.L - 9)) { Object.assign(cmd, { acel: modo?.aquecer && v < 0.5 ? this.acelerada() : 0, freio: v > 0.5 ? 0.6 : 0, mao: 1, re: false, angulo: 0 }); return; }
    cmd.mao = 0;
    const J = this.jogo.jogador, mu = this.f.pneu.mu, larg = c.meta.larg / 2 + 0.4, lim = (c.f.direcao.max * Math.PI) / 180, caca = this.alvo && Math.hypot(J.p[0] - c.p[0], J.p[2] - c.p[2]);
    let ang, freia = 0, alvoV = P.veloc(this.perfil, this.s + v * 0.1) * this.embalo();
    if (this.alvo && caca < 45) {
      // viatura: mira onde vc vai estar, não onde vc tá
      const t = limitar(caca / Math.max(v, 8), 0.1, 0.9), lado = this.vaga ?? 0, dx = J.p[0] + J.v[0] * t + J.X[0] * lado - c.p[0], dz = J.p[2] + J.v[2] * t + J.X[2] * lado - c.p[2], a = Math.atan2(dx * c.X[0] + dz * c.X[2], dx * c.Z[0] + dz * c.Z[2]);
      alvoV = Math.min(Math.max(J.vel + limitar((caca - 6) * 0.55, -3, 12), 4), alvoV * 1.25 + 4);
      if (Math.abs(a) > 1.2) alvoV = Math.min(alvoV, 5);
      ang = Math.atan((2 * Math.sin(a) * c.L) / Math.max(caca, 5)) - limitar(c.wy - (v * 2 * Math.sin(a)) / Math.max(caca, 5), -1, 1) * 0.05;
    } else {
      // segue a linha pelo eixo da frente: rumo dela logo adiante + o tanto que ele tá torto
      // rua que afina: olha dois segundos na frente e já entra na largura dela. e quanto mais corre, mais longe da guia
      const s0 = this.s + c.L * 0.55, corre = Math.max(v, 0), afina = Math.min(P.meia[P.indice(s0 + corre * 0.6)], P.meia[P.indice(s0 + corre * 1.2)], P.meia[P.indice(s0 + corre * 1.9)]) - larg - corre * 0.007;
      const folga = (s, o) => { P.em(s, null, o); const m = Math.max(Math.min(o.meia - larg, afina), 0.15); return P.em(s, limitar(o.e + this.fuga, -m, m), o); };
      P.em(s0, null, O);
      const m = Math.max(Math.min(O.meia - larg, afina), 0.15), aperta = Math.min(P.veloc(this.perfil, this.s + 6), P.veloc(this.perfil, this.s + 18), P.veloc(this.perfil, this.s + 8 + v * 1.3)) < 9.5, tr = this.radar(v, limitar(O.e + this.mania * Math.min(1.1, m * 0.35), -m, m), m, aperta);
      if (tr.desvio != null) { this.desvio = tr.desvio; this.td = 0.8; }
      const quer = (this.td = (this.td ?? 0) - 1 / 40) > 0 && this.desvio != null ? limitar(this.desvio, -m, m) - O.e : this.mania * Math.min(1.1, m * 0.35);
      // trocar de faixa a 200 leva tempo. no passo de 60 por hora ele passava do ponto e abraçava o poste
      const passo = misturar(0.09, 0.03, saturar((v - 14) / 40));
      this.fuga = (this.fuga ?? this.lado - O.e) + limitar(quer - (this.fuga ?? 0), -passo, passo);
      if (tr.v != null) alvoV = Math.min(alvoV, tr.v);
      const fx = c.p[0] + c.Z[0] * c.L * 0.45, fz = c.p[2] + c.Z[2] * c.L * 0.45, ve = folga(s0, A), torto = (fx - ve.x) * -ve.dz + (fz - ve.z) * ve.dx, sp = s0 + 1.2 + Math.max(v, 0) * 0.2;
      folga(sp - 2.2, A); const ax = A.x, az = A.z;
      folga(sp + 2.2, A);
      const rumo = Math.atan2(A.x - ax, A.z - az), meu = Math.atan2(c.Z[0], c.Z[2]), dif = ((((rumo - meu + Math.PI) % 6.28318531) + 6.28318531) % 6.28318531) - Math.PI;
      ang = dif + Math.atan((1.5 * torto) / (2.2 + Math.max(v, 0))) - limitar(c.wy - (v * dif) / (2.5 + v * 0.35), -1.5, 1.5) * 0.045;
      if (Math.abs(dif) > 1) alvoV = Math.min(alvoV, 5);
      if (Math.abs(torto) > 1.1) alvoV = Math.min(alvoV, Math.max(6, alvoV * (1 - 0.12 * (Math.abs(torto) - 1.1))));
      // freada calculada, não no susto: qto precisa tirar até ali na frente
      const D = Math.max(5, v * 0.45), vt = Math.min(P.veloc(this.perfil, this.s + D) * this.embalo(), alvoV + 3), a = (vt * vt - v * v) / (2 * D);
      if (a < -0.8) freia = limitar(-a / (mu * 9), 0, 1);
    }
    // volante no talo e a frente escapando: tira o pé. acelerar só abre mais a curva, e na chuva o muro tá logo ali
    if (Math.abs(ang) > lim * 0.8 && v > 3.4 && Math.max(c.rodas[0].esc, c.rodas[1].esc) > 1.15) alvoV = Math.min(alvoV, 3.4);
    if (this.vezes > 2 || this.fora > 26 || c.tombado > 2.5 || c.afogado > 1.5) this.guincho();
    // entalou: ré virando pro outro lado, igual todo mundo faz
    if (Math.abs(v) < 0.8 && alvoV > 3) this.preso += 1 / 40; else this.preso = Math.max(0, this.preso - 0.05);
    if (this.preso > 1.1 && this.re <= 0) { this.re = 1.1 + Math.random() * 0.9; this.preso = 0; this.vezes = (this.vezes ?? 0) + 1; }
    if (this.re > 0) { this.re -= 1 / 40; Object.assign(cmd, { re: true, acel: v < -3.2 ? 0 : 0.7, freio: 0, angulo: -limitar(ang * 1.6, -lim, lim) }); return; }
    cmd.re = false;
    cmd.angulo = limitar(ang, -lim, lim);
    const e = alvoV - v, vira = saturar((Math.abs(ang) - 0.1) / 0.35);
    cmd.freio = Math.max(freia * (1 - 0.5 * vira), e < -0.7 ? limitar(-e * 0.16, 0, 1) : 0);
    cmd.acel = cmd.freio > 0.02 ? 0 : limitar(e > 0 ? 0.25 + e * 0.35 : 0, 0, 1) * (1 - 0.55 * vira * saturar(v / 12));
    if (Math.abs(v) > 6 && this.preso <= 0 && (this.vezes ?? 0) > 0 && (this.limpo = (this.limpo ?? 0) + 1 / 40) > 5) { this.vezes = 0; this.limpo = 0; }
  }

  /** Aceleradinha na largada, cada um na sua mania. */
  acelerada() { const t = performance.now() / 1000 + this.mania * 9; return Math.max(0, Math.sin(t * 5.1) * Math.sin(t * 1.3)) * 0.7; }

  /** aperta: esquina fechada chegando. Ali é fila indiana, dois lado a lado viram entalo. */
  radar(v, l, lim, aperta) {
    const c = this.carro, F = [c.Z[0], c.Z[2]], alc = 9 + v * 1.15, r = {};
    let menor = alc;
    for (const o of this.jogo.todos()) {
      if (o === c) continue;
      const p = o.pos ?? o.p, dx = p[0] - c.p[0], dz = p[2] - c.p[2], f = dx * F[0] + dz * F[1];
      if (f < 1 || f > menor) continue;
      const lat = -dx * F[1] + dz * F[0], cabe = (o.meta.larg + c.meta.larg) / 2 + 0.35;
      if (Math.abs(lat) > cabe + 0.9 || Math.abs(p[1] - c.p[1]) > 3) continue;
      const og = o.Z ? [o.Z[0], o.Z[2]] : [Math.sin(o.giro), Math.cos(o.giro)], vo = (o.vlong ?? o.vel) * (og[0] * F[0] + og[1] * F[1]), fecha = v - vo;
      if (fecha < 0.3 && f > 7) continue;
      menor = f;
      const outro = this.lado + lat, dir = outro + cabe + 0.55, esq = outro - cabe - 0.55, cd = dir <= lim + 0.15, ce = esq >= -lim - 0.15;
      if (aperta) r.desvio = null;
      else if (cd && (!ce || Math.abs(dir - this.lado) < Math.abs(esq - this.lado))) r.desvio = dir; else if (ce) r.desvio = esq;
      const folga = f - (o.meta.compr + c.meta.compr) / 2, t = folga / Math.max(fecha, 0.1);
      if (r.desvio == null || (Math.abs(lat) < cabe * 0.92 && t < 0.75)) r.v = Math.max(vo + (folga - 2) * 0.7, 0);
    }
    return r;
  }

  /** Volta pra pista longe do olho de quem joga. */
  guincho() {
    const P = this.jogo.jogador.p, c = this.carro;
    if (Math.hypot(P[0] - c.p[0], P[2] - c.p[2]) < 55 && (this.vezes ?? 0) < 6) return;
    // vaga livre mais perto, sem cair em cima de ninguém
    let livre = 0;
    for (let k = 0; k < 9 && !livre; k++) { this.percurso.em(this.s + 4 + k * 7, null, O); if (this.jogo.todos().every((o) => o === c || Math.hypot(o.p[0] - O.x, o.p[2] - O.z) > 6)) livre = 1; }
    if (!livre) return;
    if (!this.jogo.mundo.chao(O.x, O.z, O.y + 3, A)) return;
    c.por(O.x, A.y + 0.02, O.z, deitar(Math.atan2(O.dx, O.dz), A.nx, A.ny, A.nz), 4);
    c.boneco.guardar();
    c.boneco.antes = null;
    Object.assign(this, { vezes: 0, fora: 0, preso: 0, re: 0, fuga: 0 });
  }
}
export const ritmoDe = (base, nivel) => misturar(base * 0.94, base, nivel);
// RNCWEB
