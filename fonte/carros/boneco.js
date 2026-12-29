// Liga o corpo da física no modelo 3D: posição entre dois passos, roda girando, luz de freio, sujeira e amassado.
import { qEixo, qGirar, qMult, qNormalizar, qConj, limitar, misturar, saturar } from '../base/matematica.js';
import { SOLOS } from '../fisica/pneu.js';
import { estrago } from '../fisica/mossa.js';
import { aroDe, tintaDe } from './desenhista.js';

const VIRA = [0, 1, 0, 0], NADA = [], RETO = [[0, 0], [0, 0], [0, 0], [0, 0]];
/** De 15 a 50 km/h os raios vão virando borrão. */
export const embalo = (om) => saturar((Math.abs(om) - 14) / 32);

export class Boneco {
  constructor(carro, id, { cor, cor2, aro, chapa = 0, taa = 0 } = {}) {
    Object.assign(this, { carro, m: id, tinta: tintaDe(cor ?? [180, 20, 22, 160], cor2 ?? [30, 31, 33, 0], aro ?? aroDe(id)), pos: [0, 0, 0], q: [0, 0, 0, 1], luz: new Uint8Array(4), mais: Uint8Array.from([0, 0, chapa, taa]), sujo: 0, farol: 0, seta: 0, caolho: [0, 0], recuo: RETO });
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
    this.quebrar(c);
    for (const w of c.rodas) {
      const i = w.i, r = this.rodas[i], l = qGirar(this.q, [c.px[i] + this.recuo[i][0], -(c.h - c.r[i] + c.sag[i] - w.comp), c.pz[i] + this.recuo[i][1]]), g = qMult(this.q, qMult(qEixo([0, 1, 0], w.est), qEixo([1, 0, 0], w.giro)));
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

  /** O que a pancada levou junto: farol caolho e roda empurrada pro fundo da caixa. */
  quebrar(c) {
    const soma = c.mossas.reduce((s, a) => s + a.fundo, 0);
    if (soma === this.somaMossa) return;
    this.somaMossa = soma;
    const { farol: F, compr, larg } = c.meta, x = F?.[0] ?? larg * 0.36, y = F?.[1] ?? 0.65, z = F?.[2] ?? compr / 2 - 0.12;
    this.caolho = [1, -1].map((s) => (estrago(c, [x * s, y, z]) > 0.13 ? 1 : 0));
    this.recuo = c.px.map((x, i) => {
      const r = [0, 0];
      for (const a of c.mossas) { const f = estrago({ mossas: [a] }, [x, a.p[1], c.pz[i] + c.zcg + (i < 2 ? 0.34 : -0.34)]) * 0.55; r[0] += a.n[0] * f; r[1] += a.n[2] * f; }
      return r.map((v) => limitar(v, -0.13, 0.13));
    });
  }

  /** Pancada forte no bico fura o radiador. A lata quem dobra é a física, aqui só se desenha. */
  bater(e) {
    const c = this.carro, o = c.origem();
    if (e.f > 7 && (e.p[0] - o[0]) * c.Z[0] + (e.p[1] - o[1]) * c.Z[1] + (e.p[2] - o[2]) * c.Z[2] > c.meta.compr * 0.3) this.vapor = Math.min(16, (this.vapor ?? 0) + e.f);
  }
  get mossas() { return this.carro?.mossas ?? NADA; }
  consertar() { this.sujo = this.vapor = 0; if (this.carro) this.carro.mossas = []; }
}
// RNCWEB
