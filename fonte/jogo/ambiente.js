// Que horas são, onde tá o sol, se tá chovendo e qto a maré subiu. Em tempo real de verdade, ou no horário que vc quiser.
import { astros, nascerPor } from '../ceu/astros.js';
import { Clima, CLIMAS } from '../ceu/clima.js';
import { paraGeo } from '../base/geo.js';
import { soloDe } from '../fisica/pneu.js';
import { RAD, aproximar, limitar, misturar, saturar, suavizar } from '../base/matematica.js';

const CASA = [[0, 0.2], [2, 0.09], [4.5, 0.07], [6, 0.24], [7.5, 0.2], [17, 0.2], [18.5, 0.42], [20, 0.56], [22, 0.46], [24, 0.2]], LOJA = [[0, 0.22], [7, 0.3], [8.5, 0.92], [18.5, 0.95], [20, 0.62], [23, 0.34], [24, 0.22]];
const em = (t, h) => { for (let i = 1; i < t.length; i++) if (h <= t[i][0]) return misturar(t[i - 1][1], t[i][1], (h - t[i - 1][0]) / (t[i][0] - t[i - 1][0])); return t[0][1]; };
const CHAO = {};
/** Espírito Santo é UTC-3 o ano todo desde que acabou o horário de verão */
export const horaLocal = (ms) => ((ms / 3600000 - 3) % 24 + 24) % 24;

// quanto de cada cor o chão devolve. areia branca clareia a barriga do carro, asfalto engole quase tudo
const TOM = {
  asfalto: [0.095, 0.093, 0.09], bloquete: [0.2, 0.19, 0.172], paralelepipedo: [0.15, 0.145, 0.135], concreto: [0.23, 0.22, 0.2], tinta: [0.3, 0.29, 0.27], calcada: [0.23, 0.215, 0.19], terra: [0.23, 0.145, 0.085],
  areia: [0.4, 0.35, 0.26], grama: [0.085, 0.105, 0.042], mato: [0.06, 0.075, 0.032], rocha: [0.2, 0.19, 0.172], brejo: [0.07, 0.08, 0.035], agua: [0.03, 0.045, 0.05],
};

/** Temperatura do asfalto (°C). Piche preto no sol de janeiro passa de 60 e só devolve o calor lá pelas dez da noite; chuva apaga tudo. */
export function asfalto(v, el, h, molhado) {
  const sol = Math.max(0, Math.sin(el * RAD)) ** 0.85 * (1 - 0.75 * v.baixa) * (1 - 0.35 * v.media) * misturar(0.78, 1.06, suavizar(8, 14.5, h));
  return v.temp + (((32 * sol) / (1 + 0.05 * v.vento)) + 5 * suavizar(16, 18.5, h) * suavizar(23, 19, h) * (1 - 0.6 * v.baixa)) * (1 - 0.85 * molhado);
}

export class Ambiente {
  constructor(x, z) {
    this.geo = paraGeo(x, z);
    this.desvio = 0;      // ms somado no relógio de verdade
    this.fator = 1;
    this.correu = 0;
    this.clima = new Clima(Date.now(), ...this.geo);
    this.tAstro = 0;
    this.poste = 0;
    this.cidade = 0.5;
    this.ultimo = [1e9, 0];
    this.chao = [0.15, 0.14, 0.12];
    this.est = {};
    this.ar = { molhado: 0, rho: 1.18, vento: [0, 0], mar: 0 };
  }

  get ms() { return Date.now() + this.desvio + this.correu; }
  get real() { return !this.desvio && this.fator === 1 && !this.clima.manual; }

  /** hora: null = agora de verdade; número = hora local. clima: nome em CLIMAS ou null. fator acelera o relógio. */
  escolher({ hora = null, clima = null, fator = 1 } = {}) {
    this.correu = 0;
    this.fator = fator;
    this.desvio = 0;
    if (hora != null) { let d = hora - horaLocal(Date.now()); if (d < -12) d += 24; if (d > 12) d -= 24; this.desvio = d * 3600000; }
    this.clima.manual = clima ? CLIMAS[clima] : null;
    if (clima) { const c = CLIMAS[clima]; this.clima.oleo = c.chuva ? 0 : 1; this.clima.molhado = saturar(c.chuva * 2); this.clima.poca = saturar(c.chuva / 7); Object.assign(this.clima.v, c); } else if (this.eraManual) { Object.assign(this.clima.v, this.clima.alvo, { mare: this.clima.alvo.mare ?? 0 }); this.clima.molhado = saturar((this.clima.alvo.chuvaAntes + this.clima.alvo.chuva) / 0.8); }
    this.clima.v.pulo = true;
    this.eraManual = !!clima;
    this.tAstro = 0;
  }

  quadro(dt, pos, mundo, frente) {
    this.correu += dt * 1000 * (this.fator - 1);
    const ms = this.ms;
    this.tAstro -= dt * Math.max(1, this.fator);
    if (this.tAstro <= 0 || !this.A) { this.geo = paraGeo(pos[0], pos[2]); this.A = astros(ms, ...this.geo); this.tAstro = 0.25; }
    const A = this.A, el = A.sol.el, v = this.clima.quadro(dt, ms, ...this.geo, el), h = horaLocal(ms), escuroChuva = 0.35 * saturar(v.chuva / 12) * saturar(v.baixa);
    const acesas = saturar(suavizar(1.2, -2.2, el) + suavizar(9, 3, el) * escuroChuva * 2), noite = suavizar(2, -8, el);
    const b = mundo.em(pos[0], pos[2]), pulou = Math.hypot(pos[0] - this.ultimo[0], pos[2] - this.ultimo[1]) > 300 || !this.viu;
    this.poste = aproximar(this.poste, mundo.posteEm(pos[0], pos[2]), pulou ? 1e3 : 1.2, dt);
    this.cidade = aproximar(this.cidade, b ? saturar(b.postes.length / 9 / 260) : 0, pulou ? 1e3 : 0.25, dt);
    this.rebater(pos, mundo, pulou, dt);
    this.ultimo = [pos[0], pos[2]];
    this.viu = !!b;
    mundo.janela = [em(CASA, h) * acesas, em(LOJA, h), Math.floor(ms / 3600000) % 97];
    this.acesas = acesas;
    this.hora = h;
    const s = Math.sin(v.direcao * RAD), c = Math.cos(v.direcao * RAD), t = ms / 1000, raj = 1 + (saturar((v.rajada - v.vento) / 12) * (Math.sin(t * 0.31) + Math.sin(t * 0.83 + 2) * 0.6 + Math.sin(t * 2.1)) * 0.35);
    Object.assign(this.ar, { molhado: this.clima.molhado, poca: this.clima.poca, chuva: v.chuva / 8, rho: (v.pressao * 100) / (287.05 * (v.temp + 273.15)), vento: [-s * v.vento * 0.6 * raj, c * v.vento * 0.6 * raj], mar: this.clima.nivelMar(ms), temp: v.temp, pista: asfalto(v, el, h, this.clima.molhado), sabao: this.clima.sabao });
    this.ventoDir = [-s, c];
    this.v = v;
    return Object.assign(this.est, { astros: A, clima: v, cam: pos, cidade: this.cidade, poste: this.poste, acesas, noite, tempo: t % 3600, clarao: this.clima.raio, relampago: this.clima.relampago, frente, chao: this.chao });
  }

  /** Cor média do chão em volta, que é a luz que volta de baixo pra tudo: lataria, laje de viaduto, sombra da mata. */
  rebater(pos, mundo, ja, dt) {
    this.tChao = (this.tChao ?? 0) - dt;
    if (this.tChao <= 0 || ja) {
      this.tChao = 0.4;
      const m = [0, 0, 0];
      let n = 0;
      for (let i = 0; i < 13; i++) {
        const r = i ? (i < 7 ? 7 : 22) : 0, a = i * 1.047 + (i > 6 ? 0.52 : 0);
        if (!mundo.chao(pos[0] + Math.cos(a) * r, pos[2] + Math.sin(a) * r, pos[1] + 1, CHAO)) continue;
        const c = TOM[soloDe(CHAO.tipo, CHAO.piso)] ?? TOM.calcada;
        for (let q = 0; q < 3; q++) m[q] += c[q];
        n++;
      }
      if (n) this.alvoChao = m.map((q) => (q / n) * (1 - 0.4 * this.clima.molhado));
    }
    if (this.alvoChao) this.chao = this.chao.map((q, i) => aproximar(q, this.alvoChao[i], ja ? 1e3 : 1.2, dt));
  }

  /** Preenche a parte do bloco uniforme que é clima, luz de poste e farol. */
  uniformes(u, ceu, cam, mundo, farol) {
    const v = this.v, e = ceu.expo, P = (4.6e-3 / Math.PI) * e * this.acesas, w = this.ventoDir;
    u.por('Clima', this.clima.molhado, limitar(v.chuva / 8, 0, 1.6), this.clima.poca, e * 1e-4);
    u.por('Poste', P, P * 0.86, P * 0.68, farol?.compr ?? 4.2);
    u.por('Vento', w[0], w[1], v.vento, cam.pos[1]);
    u.por('Mar', v.onda, v.ondaT, v.ondaDir, saturar((this.ar.pista - v.temp - 9) / 20));
    if (farol?.forca > 0) { u.por('FarolP', farol.p[0] - cam.pos[0], farol.p[1] - cam.pos[1], farol.p[2] - cam.pos[2], farol.forca * e); u.por('FarolD', farol.d[0], farol.d[1], farol.d[2], farol.alto); } else u.por('FarolP', 0, 0, 0, 0);
    mundo.uniformes(u, cam, this.ar.mar);
    mundo.luzesPista.quadro(mundo, cam, 3400 * this.acesas * e * 1e-4);
  }

  /** A chuva do ponto de vista da câmera: rumo do risco, quanto já caiu e cor do pingo. Embaixo de viaduto não pinga, óbvio. */
  chover(rend, ceu, mundo, dt) {
    const c = rend.chuva, v = this.v, P = rend.cam.pos, s = ceu.shBruto, a = (this.antes ??= [...P]), w = this.ar.vento, e = ceu.expo;
    const pulo = Math.hypot(P[0] - a[0], P[1] - a[1], P[2] - a[2]) > 30, f = Math.min(1, dt * 10);
    this.anda = (this.anda ?? [0, 0, 0]).map((q, i) => q + ((pulo || !dt ? 0 : (P[i] - a[i]) / dt) - q) * f);
    this.antes = [...P];
    const luz = [0, 1, 2].map((q) => (s ? Math.max(s[q] + s[4 + q] - s[24 + q] - s[32 + q], 0) : 0)), d = ceu.astro.direta, alto = Math.max(ceu.astro.dir[1], 0) * (1 - 0.72 * v.baixa);
    // câmera de celular corrige boa parte da cor da sombra. o sol baixo segue dourado porque ele é bem mais laranja que ela
    const E = luz.map((q, i) => Math.PI * q + d[i] * alto + 1e-9), k = 0.62 * suavizar(-7, 1, ceu.solEl), b = [(E[1] / E[0]) ** k, 1, (E[1] / E[2]) ** k], L = b[0] * 0.2126 + 0.7152 + b[2] * 0.0722;
    rend.branco = rend.branco.map((q, i) => q + (b[i] / L - q) * (this.temBranco ? Math.min(1, dt * 1.5) : 1));
    this.temBranco = Boolean(s);
    if (v.chuva < 0.08) { c.qtd = 0; return; }
    if ((this.conta = (this.conta ?? 0) + 1) % 10 === 1) this.coberto = mundo.chao(P[0], P[2], 1e4, CHAO) && CHAO.y > P[1] + 1.2;
    this.ceuAberto = aproximar(this.ceuAberto ?? 1, this.coberto ? 0 : 1, 6, dt);
    const q = [w[0] - this.anda[0], -7.6 - this.anda[1], w[1] - this.anda[2]], vel = Math.hypot(...q), n = q.map((x) => x / vel), o = c.eixo, r = n[0] * o[0] + n[1] * o[1] + n[2] * o[2];
    let l = [o[0] - n[0] * r, o[1] - n[1] * r, o[2] - n[2] * r];
    const m = Math.hypot(...l);
    l = m > 1e-3 ? l.map((x) => x / m) : [1, 0, 0];
    c.eixo = [...l, n[1] * l[2] - n[2] * l[1], n[2] * l[0] - n[0] * l[2], n[0] * l[1] - n[1] * l[0], ...n];
    c.andou = (c.andou + vel * dt) % 4096;
    c.risco = limitar(vel / 42, 0.14, 0.9);
    c.qtd = saturar(0.12 + v.chuva / 15) * this.ceuAberto;
    const p = (4.6e-3 / Math.PI) * e * this.acesas * this.poste * 0.35;
    c.cor = luz.map((x, i) => x * e * 0.92 + p * [1, 0.86, 0.68][i]);
    rend.lente *= this.ceuAberto;
  }

  sol() { return nascerPor(this.ms, ...this.geo); }
}
// RNCWEB
