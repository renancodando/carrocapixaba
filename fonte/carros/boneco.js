// Liga o corpo da física no modelo 3D: posição entre dois passos, roda girando, luz de freio, sujeira e amassado.
import { qEixo, qGirar, qMult, qNormalizar, qConj, limitar, misturar, saturar } from '../base/matematica.js';
import { SOLOS } from '../fisica/pneu.js';
import { tintaDe } from './desenhista.js';

const VIRA = [0, 1, 0, 0];
/** De 15 a 50 km/h os raios vão virando borrão. */
export const embalo = (om) => saturar((Math.abs(om) - 14) / 32);

export class Boneco {
  constructor(carro, id, { cor, cor2, aro, chapa = 0, taa = 0 } = {}) {
    Object.assign(this, { carro, m: id, tinta: tintaDe(cor ?? [180, 20, 22, 160], cor2 ?? [30, 31, 33, 0], aro), pos: [0, 0, 0], q: [0, 0, 0, 1], luz: new Uint8Array(4), mais: Uint8Array.from([0, 0, chapa, taa]), sujo: 0, farol: 0, seta: 0, amassos: [] });
    this.rodas = carro.rodas.map((_, i) => ({ p: [0, 0, 0], q: [0, 0, 0, 1], e: carro.meta.raio[i] / carro.meta.raio[0], luz: Uint8Array.from([0, 0, (carro.f.pneu.letra ?? 0) * 85, 0]) }));
    this.guardar();
  }

  /** Foto antes do passo de física, pra misturar depois. Sem isso 240 Hz treme em tela de 90. */
  guardar() { const c = this.carro; this.ant = { p: c.p.slice(), q: c.q.slice() }; }

  atualizar(f, dt, { acesas = 0, tempo = 0, chuva = 0 } = {}) {
    const c = this.carro, a = this.ant, q = c.q, s = a.q[0] * q[0] + a.q[1] * q[1] + a.q[2] * q[2] + a.q[3] * q[3] < 0 ? -1 : 1;
    this.q = qNormalizar([0, 1, 2, 3].map((i) => misturar(a.q[i], q[i] * s, f)));
    const p = [0, 1, 2].map((i) => misturar(a.p[i], c.p[i], f)), o = qGirar(this.q, [0, -c.h, -c.zcg]);
    this.pos = [p[0] + o[0], p[1] + o[1], p[2] + o[2]];
    for (const w of c.rodas) {
      const i = w.i, r = this.rodas[i], l = qGirar(this.q, [c.px[i], -(c.h - c.r[i] + c.sag[i] - w.comp), c.pz[i]]), g = qMult(this.q, qMult(qEixo([0, 1, 0], w.est), qEixo([1, 0, 0], w.giro)));
      r.p = [p[0] + l[0], p[1] + l[1], p[2] + l[2]];
      r.q = i % 2 ? qMult(g, VIRA) : g;
      r.luz[0] = 255 * saturar((w.disco - 430) / 380);
      r.luz[1] = 255 * embalo(w.om);
      r.luz[3] = 255 * saturar(w.aperto / 0.05);
      this.sujo += (SOLOS[w.solo][5] > 0.3 && c.vel > 3 && w.toca ? 0.012 * SOLOS[w.solo][5] : 0) * dt;
    }
    this.sujo = limitar(this.sujo - chuva * 0.01 * dt, 0, 1);
    this.chuva = chuva;
    const L = this.luz, pisca = tempo % 0.72 < 0.4 ? 255 : 0, quer = Math.max(acesas > 0.08 ? 1 : 0, chuva > 0.25 ? 1 : 0, this.farolLigado ? 1 : 0) * (c.ligado ? 1 : 0);
    this.farol += (quer - this.farol) * Math.min(1, dt * 9);
    L[0] = 255 * this.farol * (this.alto ? 1 : 0.8);
    L[1] = c.freando > 0.04 && c.ligado ? 255 : 0;
    L[2] = this.seta > 0 || this.alerta ? pisca : 0;
    L[3] = this.seta < 0 || this.alerta ? pisca : 0;
    this.mais[0] = c.marcha < 0 && c.ligado ? 255 : 0;
    this.mais[1] = 255 * this.sujo;
    this.ar = c.rodas.some((w) => w.toca) ? 0 : 0.5;
  }

  /** Batida vira amassado: ponto e direção no espaço do carro. */
  amassar(e) {
    if (e.f < 1.6) return;
    const c = this.carro, q = qConj(c.q), o = c.origem(), l = qGirar(q, [e.p[0] - o[0], e.p[1] - o[1], e.p[2] - o[2]]), n = qGirar(q, e.n), fundo = Math.min(0.2, 0.018 * e.f);
    if (l[2] > c.meta.compr * 0.3 && e.f > 7) this.vapor = Math.min(16, (this.vapor ?? 0) + e.f);
    const perto = this.amassos.find((a) => Math.hypot(a.p[0] - l[0], a.p[2] - l[2]) < 0.45);
    if (perto) { perto.fundo = Math.min(0.24, perto.fundo + fundo * 0.6); return; }
    if (this.amassos.length > 5) this.amassos.sort((a, b) => a.fundo - b.fundo).shift();
    this.amassos.push({ p: l, n, fundo });
  }
  consertar() { this.amassos = []; this.sujo = this.vapor = 0; }
}
// RNCWEB
