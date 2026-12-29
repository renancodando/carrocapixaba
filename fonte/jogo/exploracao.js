// Passeio livre: rodar sem pressa, achar lugar, catar concha, levar multa. O GPS só dá palpite, quem dirige é vc.
import { Percurso } from './percurso.js';
import { LUGARES } from './lugares.js';
import { rotaLocal } from '../interface/mapa.js';
import { deGeo, deUtm } from '../base/geo.js';
import { baixarJson } from '../base/baixar.js';

const O = {}, PREMIO_LUGAR = 500, PREMIO_CONCHA = 1000, PREMIO_TUDO = 100000;
let conchas = null;
export const pontoDe = (l) => (l.utm ? deUtm(...l.utm) : deGeo(...l.geo));
export async function abrirConchas() { return (conchas ??= await baixarJson('mapa/conchas.json').catch(() => [])); }

/** Valores do CTB de verdade: até 20% é média, até 50% é grave, dali pra cima é gravíssima vezes três. */
export function multaDe(medida, limite) {
  const v = medida > 107 ? medida * 0.93 : medida - 7;
  if (v <= limite) return null;
  const p = v / limite - 1;
  return p <= 0.2 ? { tipo: 'média', valor: 130.16, v } : p <= 0.5 ? { tipo: 'grave', valor: 195.23, v } : { tipo: 'gravíssima', valor: 880.41, v };
}

export class Exploracao {
  constructor(jogo, atlas) { Object.assign(this, { jogo, atlas, tipo: 'passeio', destino: null, pertinho: [], tLento: 0, limpo: 0, km0: 0, lugares: LUGARES.map((l) => { const [x, z] = pontoDe(l); return { ...l, x, z }; }) }); }

  /** lugar: { x, z, giro } ou nada pra sair de onde o carro tá. */
  async preparar(lugar, andar = () => {}) {
    const { jogo } = this;
    this.conchas = await abrirConchas();
    jogo.transito.densidade = jogo.progresso.ajustes.transito;
    if (lugar && !(await jogo.levar(lugar.x, lugar.z, lugar.giro ?? 0, andar))) {
      // tocaram no mar ou no meio da mata: vai pra estrada mais perto do mapa
      const e = this.atlas.encostar(lugar.x, lugar.z);
      if (e) await jogo.levar(e.x, e.z, 0, andar);
    }
    jogo.transito.reiniciar();
    this.enfeitar();
    andar(1);
    return this;
  }

  comecar() {
    const c = this.jogo.jogador;
    c.boneco.farolLigado = this.jogo.amb.acesas > 0.05;
    this.km0 = c.km;
    this.limpo = c.km;
  }

  enfeitar() {
    const pegas = this.jogo.progresso.d.moedas;
    this.jogo.pista.montar((this.conchas ?? []).filter((q) => !pegas.includes(q.id)).map((q) => ({ t: 'concha', id: q.id, x: q.x, y: q.y, z: q.z })));
  }

  quadro(dt) {
    const { jogo } = this, c = jogo.jogador, p = c.p;
    this.radares();
    for (const q of jogo.pista.conchas) if (Math.abs(q.x - p[0]) < 3 && Math.abs(q.z - p[2]) < 3 && Math.abs(q.y - p[1]) < 4) { this.pegar(q); break; }
    if (this.percurso2) { const r = this.percurso2.achar(p[0], p[2], this.sGps ?? 0, 60, 160); if (r) { this.sGps = r.s; this.fora = r.d > 22 ? (this.fora ?? 0) + dt : 0; } jogo.pista.guiar(this.sGps ?? 0, c.vlong); }
    if ((this.tLento -= dt) > 0) return;
    this.tLento = 0.4;
    this.descobrir(p);
    this.guiar(p);
    this.mao(c);
    this.divisa(p);
    this.pertinho = jogo.pista.conchas.filter((q) => Math.hypot(q.x - p[0], q.z - p[2]) < 320).map((q) => ({ x: q.x, z: q.z, cor: '#ffd9e6', raio: 4.5 }));
    if (c.km - this.limpo > 5) { this.limpo += 5; jogo.progresso.ganhar(150); jogo.avisar('ganhou', { v: 150, motivo: '5 km sem encostar em ninguém' }); }
    const d = jogo.progresso.d;
    d.maior = Math.max(d.maior, c.vel * 3.6);
  }

  /** Cortou caminho pelo pasto e saiu do mapa: avisa, deixa ver a vista e busca de volta. */
  divisa(p) {
    const { jogo } = this, d = jogo.mundo.alem(p[0], p[2]);
    if (d < 25) { if (!d) this.saiu = false; return; }
    if (!this.saiu) { this.saiu = true; jogo.avisar('divisa'); }
    if (d > 380) { this.saiu = false; jogo.voltar(); }
  }

  descobrir(p) {
    const { jogo } = this, d = jogo.progresso.d;
    for (const l of this.lugares) {
      if (d.lugares.includes(l.id) || Math.hypot(l.x - p[0], l.z - p[2]) > 170) continue;
      d.lugares.push(l.id);
      jogo.progresso.ganhar(PREMIO_LUGAR);
      jogo.avisar('lugar', { lugar: l, premio: PREMIO_LUGAR, achados: d.lugares.length, total: this.lugares.length });
    }
  }

  pegar(q) {
    const { jogo } = this, d = jogo.progresso.d;
    jogo.pista.conchas.splice(jogo.pista.conchas.indexOf(q), 1);
    if (d.moedas.includes(q.id)) return;
    d.moedas.push(q.id);
    const tudo = d.moedas.length >= this.conchas.length, premio = PREMIO_CONCHA + (tudo ? PREMIO_TUDO : 0);
    jogo.progresso.ganhar(premio);
    jogo.avisar('concha', { achadas: d.moedas.length, total: this.conchas.length, premio, tudo });
  }

  /** Radar de verdade, no lugar de verdade. Passou acima: clarão e boleto. */
  radares() {
    const { jogo } = this, c = jogo.jogador, b = jogo.mundo.em(c.p[0], c.p[2]);
    if (!b?.sinais || c.vel < 6) { this.antesRadar = null; return; }
    const S = b.sinais, x = c.p[0] - b.ox, z = c.p[2] - b.oz, agora = new Map();
    for (let i = 0; i < S.length; i += 6) {
      if (S[i + 4] !== 5) continue;
      const dx = x - S[i], dz = z - S[i + 2];
      if (dx * dx + dz * dz > 1600) continue;
      const sx = Math.sin(S[i + 3]), sz = Math.cos(S[i + 3]), f = dx * sx + dz * sz, lat = Math.abs(dx * sz - dz * sx), chave = b.k * 100000 + i, ant = this.antesRadar?.get(chave);
      agora.set(chave, f);
      if (!(ant > 0 && f <= 0 && lat < 14 && c.v[0] * sx + c.v[2] * sz < -4)) continue;
      const lim = jogo.rede.perto(c.p[0], c.p[2], { raio: 14, dentro: true })?.v.vmax || 60, kmh = c.vel * 3.6, m = multaDe(kmh, lim);
      if (!m) { jogo.avisar('radar', { kmh, limite: lim }); continue; }
      const d = jogo.progresso.d, valor = Math.min(d.dinheiro, Math.round(m.valor));
      d.multas = (d.multas ?? 0) + 1;
      jogo.progresso.ganhar(-valor);
      jogo.avisar('radar', { kmh, limite: lim, multa: m, valor });
    }
    this.antesRadar = agora;
  }

  mao(c) {
    const o = c.boneco.pos, r = c.vel > 5 ? this.jogo.rede.perto(o[0], o[2], { raio: 8, filtro: (v) => v.classe < 6, dx: c.Z[0], dz: c.Z[2] }) : null;
    this.errado = r && r.v.mao && r.dx * c.v[0] + r.dz * c.v[2] < -3 ? (this.errado ?? 0) + 1 : 0;
    this.contramao = this.errado > 2;
  }

  /* ---------- GPS ---------- */
  irPara(d) {
    const { jogo, atlas } = this, p = jogo.jogador.p;
    this.destino = d;
    this.grossa = d ? atlas.rota(p[0], p[2], d.x, d.z) : null;
    this.iG = 0;
    this.percurso2 = null;
    this.fora = 0;
    this.faltaRota = null;
    jogo.pista.tracar(null);
    if (this.grossa) { this.resto = new Float64Array(this.grossa.length); for (let i = this.grossa.length - 2; i >= 0; i--) this.resto[i] = this.resto[i + 1] + Math.hypot(this.grossa[i][0] - this.grossa[i + 1][0], this.grossa[i][1] - this.grossa[i + 1][1]); }
    this.tentar = 0;
    this.guiar(p);
    jogo.avisar('rota', this.grossa);
  }

  guiar(p) {
    const { jogo, destino: d, grossa: G } = this;
    if (!d) return;
    const reta = Math.hypot(d.x - p[0], d.z - p[2]);
    if (reta < 45) { jogo.avisar('chegou', d); this.irPara(null); return; }
    if (G) {
      let m = 1e12;
      for (let i = this.iG; i < Math.min(G.length, this.iG + 60); i++) { const q = Math.hypot(G[i][0] - p[0], G[i][1] - p[2]); if (q < m) { m = q; this.iG = i; } }
      this.faltaRota = this.resto[this.iG] + Math.min(m, 400) + Math.hypot(G.at(-1)[0] - d.x, G.at(-1)[1] - d.z);
      // saiu muito do caminho grosso: pensa tudo de novo
      if (m > 1500 && (this.tentar = (this.tentar ?? 0) + 1) > 12) { this.irPara(d); return; }
    }
    if (this.espera > 0) { this.espera--; return; }
    if (this.percurso2 && !(this.fora > 1.6) && this.percurso2.L - this.sGps > (this.termina ? -1 : 420)) return;
    let alvo = [d.x, d.z];
    this.termina = reta < 1100;
    if (!this.termina && G) { let i = this.iG, s = 0; while (i < G.length - 1 && s < 1050) { s += Math.hypot(G[i + 1][0] - G[i][0], G[i + 1][1] - G[i][1]); i++; } alvo = G[i]; if (!jogo.mundo.em(alvo[0], alvo[1])) alvo = G[Math.max(this.iG, i - 1)]; }
    const c = jogo.jogador, pts = jogo.mundo.em(alvo[0], alvo[1])?.rede ? rotaLocal(jogo.rede, p[0], p[2], alvo[0], alvo[1], { dx: c.Z[0], dz: c.Z[2] }) : null;
    this.espera = 3;
    this.fora = 0;
    if (!pts || pts.length < 3) { this.percurso2 = null; jogo.pista.tracar(null); return; }
    // rua não guarda altura, só ponte: o resto a gente pergunta pro chão
    let y = p[1];
    for (const q of pts) { if (Number.isNaN(q[2] ?? NaN)) q[2] = jogo.mundo.chao(q[0], q[1], 1e4, O) ? O.y : y; y = q[2]; }
    this.percurso2 = Percurso.solto(pts);
    this.sGps = 0;
    jogo.pista.tracar(this.percurso2, null, 1);
    jogo.pista.ligada = true;
  }

  evento(e) { if (e.t === 'batida' && e.f > 1.2) this.limpo = this.jogo.jogador.km; }

  fim() {
    const { jogo } = this, c = jogo.jogador, o = c.origem();
    jogo.progresso.d.km += Math.max(0, c.km - this.km0);
    jogo.progresso.d.onde = [Math.round(o[0]), Math.round(o[2]), +Math.atan2(c.Z[0], c.Z[2]).toFixed(2)];
    jogo.progresso.salvar();
    jogo.pista.tracar(null);
    jogo.pista.montar([]);
  }
}
// RNCWEB
