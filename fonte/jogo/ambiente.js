// Que horas são, onde tá o sol, se tá chovendo e qto a maré subiu. Em tempo real de verdade, ou no horário que vc quiser.
import { astros, nascerPor } from '../ceu/astros.js';
import { Clima, CLIMAS } from '../ceu/clima.js';
import { paraGeo } from '../base/geo.js';
import { RAD, aproximar, limitar, misturar, saturar, suavizar } from '../base/matematica.js';

const CASA = [[0, 0.2], [2, 0.09], [4.5, 0.07], [6, 0.24], [7.5, 0.2], [17, 0.2], [18.5, 0.42], [20, 0.56], [22, 0.46], [24, 0.2]], LOJA = [[0, 0.22], [7, 0.3], [8.5, 0.92], [18.5, 0.95], [20, 0.62], [23, 0.34], [24, 0.22]];
const em = (t, h) => { for (let i = 1; i < t.length; i++) if (h <= t[i][0]) return misturar(t[i - 1][1], t[i][1], (h - t[i - 1][0]) / (t[i][0] - t[i - 1][0])); return t[0][1]; };
/** Espírito Santo é UTC-3 o ano todo desde que acabou o horário de verão */
export const horaLocal = (ms) => ((ms / 3600000 - 3) % 24 + 24) % 24;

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
    if (clima) { const c = CLIMAS[clima]; this.clima.molhado = saturar(c.chuva * 2); this.clima.poca = saturar(c.chuva / 7); Object.assign(this.clima.v, c); } else if (this.eraManual) { Object.assign(this.clima.v, this.clima.alvo, { mare: this.clima.alvo.mare ?? 0 }); this.clima.molhado = saturar((this.clima.alvo.chuvaAntes + this.clima.alvo.chuva) / 0.8); }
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
    this.poste = aproximar(this.poste, mundo.posteEm(pos[0], pos[2]), 1.2, dt);
    const b = mundo.em(pos[0], pos[2]);
    this.cidade = aproximar(this.cidade, b ? saturar(b.postes.length / 9 / 260) : 0, 0.25, dt);
    mundo.janela = [em(CASA, h) * acesas, em(LOJA, h), Math.floor(ms / 3600000) % 97];
    this.acesas = acesas;
    this.hora = h;
    const s = Math.sin(v.direcao * RAD), c = Math.cos(v.direcao * RAD), t = ms / 1000, raj = 1 + (saturar((v.rajada - v.vento) / 12) * (Math.sin(t * 0.31) + Math.sin(t * 0.83 + 2) * 0.6 + Math.sin(t * 2.1)) * 0.35);
    Object.assign(this.ar, { molhado: this.clima.molhado, poca: this.clima.poca, rho: (v.pressao * 100) / (287.05 * (v.temp + 273.15)), vento: [-s * v.vento * 0.6 * raj, c * v.vento * 0.6 * raj], mar: this.clima.nivelMar(ms), temp: v.temp });
    this.ventoDir = [-s, c];
    this.v = v;
    return Object.assign(this.est, { astros: A, clima: v, cam: pos, cidade: this.cidade, poste: this.poste, acesas, noite, tempo: t % 3600, clarao: this.clima.raio, frente });
  }

  /** Preenche a parte do bloco uniforme que é clima, luz de poste e farol. */
  uniformes(u, ceu, cam, mundo, farol) {
    const v = this.v, e = ceu.expo, P = (2.5e-3 / Math.PI) * e * this.acesas, w = this.ventoDir;
    u.por('Clima', this.clima.molhado, limitar(v.chuva / 8, 0, 1.6), this.clima.poca, e * 1e-4);
    u.por('Poste', P, P * 0.86, P * 0.68, 0);
    u.por('Vento', w[0], w[1], v.vento, cam.pos[1]);
    u.por('Mar', v.onda, v.ondaT, v.ondaDir, 0);
    if (farol?.forca > 0) { u.por('FarolP', farol.p[0] - cam.pos[0], farol.p[1] - cam.pos[1], farol.p[2] - cam.pos[2], farol.forca * e); u.por('FarolD', farol.d[0], farol.d[1], farol.d[2], farol.alto); } else u.por('FarolP', 0, 0, 0, 0);
    mundo.uniformes(u, cam, this.ar.mar);
  }

  sol() { return nascerPor(this.ms, ...this.geo); }
}
// RNCWEB
