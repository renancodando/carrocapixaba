// A vista do banco: volante que gira, palheta que limpa, retrovisor que mostra quem tá colado e vidro que molha.
import { gl, programa, desenhar } from '../motor/gl.js';
import { aproximar, limitar, qGirar, saturar } from '../base/matematica.js';
import { Mostrador } from './mostrador.js';

/** quanto o volante roda pra cada grau de roda. carro velho é ônibus, carro de corrida é kart */
const RELACAO = { besouro: 14, mare: 15, itaunas: 16, firma: 14, canela: 14, moreno: 12, agha: 9, colibri: 10 };

export class Cabine {
  constructor(nivel, defs, info) {
    Object.assign(this, { nivel, t: 0, passada: 1, ciclo: 0, molho: 0, faz: 0, angulo: 0 });
    this.p = { carro: programa('carro', { ...defs, HEROI: true, DENTRO: true }), vulto: programa('carro', { PASSE_SOMBRA: true, HEROI: true, DENTRO: true }), vidro: programa('parabrisa', { SOMBRA_LEVE: nivel.sombraLeve }), gota: programa('parabrisa', { GOTA: true }) };
    this.mostra = new Mostrador(nivel, info);
  }

  /** Limpador no automático: garoa passa de vez em quando, temporal não para. Sempre termina a passada, palheta não desmaia no meio do vidro. */
  quadro(dt, boneco, meta, { chuva = 0, noite = 0 } = {}) {
    const c = boneco.carro;
    this.molho = aproximar(this.molho, saturar(chuva / 22) ** 0.6 * 3, chuva > 0.1 ? 1.2 : 0.09, dt);
    this.faz = this.molho > 0.03 ? this.faz + dt : 0;
    if (this.ciclo > 0) { this.t += dt; if (this.t >= this.ciclo) { this.t = 0; this.ciclo = 0; } }
    if (!this.ciclo && chuva > 0.15 && this.faz > 0.8) { this.t = 0; this.passada = chuva > 14 ? 0.95 : 1.35; this.ciclo = chuva > 4 ? this.passada : this.passada + 4 - chuva * 0.6; }
    const L = meta.limpa;
    this.angulo = this.ciclo && this.t < this.passada ? L.giro * Math.sin((Math.PI * this.t) / this.passada) ** 2 : 0;
    this.volante = ((c.rodas[0].est - c.rodas[0].torto + c.rodas[1].est - c.rodas[1].torto) / 2) * (RELACAO[boneco.m] ?? 14);
    // vento no vidro: parado a gota desce, na estrada ela sobe correndo
    this.vento = limitar((c.vel - 15) * 0.05, -0.32, 2.4);
    this.sujo = boneco.sujo;
    this.noite = noite;
    this.mostra.quadro(dt, boneco, meta);
  }

  mexer(p, m, meta) {
    const V = meta.volante, L = meta.limpa, o = meta.vidro.o, s = meta.vidro.y;
    p.v4('uVolante', ...V.c, this.volante).v3('uVolanteE', ...V.e).v3('uLimpaE', ...L.eixo).f('uEsc', m.esc);
    return p.vs('uLimpaP', L.p.flatMap(([x, k]) => [x, o[1] + s[1] * k, o[2] + s[2] * k, -this.angulo]).concat(0, 0, 0, 0).slice(0, 8));
  }

  /**
   * Só a profundidade. Antes do mundo ela guarda lugar, pq pintar asfalto embaixo do painel é jogar bateria fora.
   * Depois do mundo ela zera tudo que tem por baixo: guia alinhada com o olho vira lâmina e a conta da placa furava o painel com um risco.
   */
  vulto(p, m, meta, limpar) {
    gl.colorMask(false, false, false, false);
    if (limpar) { gl.depthFunc(gl.ALWAYS); gl.depthRange(1, 1); }
    this.mexer(p, m, meta);
    desenhar(m, 0, m.opaco, 1);
    if (limpar) { gl.depthFunc(gl.LEQUAL); gl.depthRange(0, 1); }
    gl.colorMask(true, true, true, true);
  }

  opaco(p, m, meta, retro) {
    const { eixo: E } = meta.limpa, o = meta.vidro.o;
    this.mexer(p, m, meta).v4('uAbrigo', ...E, E[0] * o[0] + E[1] * o[1] + E[2] * o[2]).v4('uOlho', ...meta.olho, o[1] - 0.02);
    p.vs('uRetroN', [0, 1, 2].flatMap((k) => meta.retro[k]?.n ?? [0, 0, -1]), 3).v4('uRetroL', ...retro.lente).tex('tRetro', retro.tex);
    this.mostra.usar(p, meta, this.noite);
    desenhar(m, 0, m.opaco, 1);
  }

  vidro(m, meta, sol, faixa, mossas = []) {
    if (m.n === m.opaco) return;
    const L = meta.limpa, o = meta.vidro.o, forte = mossas.reduce((a, b) => (b.n[2] < -0.5 && b.fundo > (a?.fundo ?? 0.24) ? b : a), null), passa = (p) => {
      p.v3('uTrinca', (forte?.p[0] ?? 0) * 0.55, 0.12, forte ? 0.15 + 0.85 * saturar((forte.fundo - 0.24) / 0.26) : 0);
      p.v4('uBase', o[1], o[2], meta.vidro.alt, this.vento).v3('uSobe', ...meta.vidro.y).v4('uAgua', this.molho, this.faz, this.sujo, sol).v4('uCiclo', this.t, this.passada, this.ciclo, L.giro);
      p.vs('uBraco', L.p.flatMap(([x, k]) => [x, k, L.r0, L.r1]).concat(9, 9, 1, 0).slice(0, 8)).f('uEsc', m.esc);
      desenhar(m, m.opaco, m.n - m.opaco, 1);
    };
    passa(this.p.vidro.usar());
    if (this.molho < 0.03) return;
    gl.disable(gl.BLEND); // gota é opaca e leva o número do carro no alpha: sem isso o TAA achava que ela era da rua e arrastava
    passa(this.p.gota.usar().v2('uFaixa', ...faixa));
    gl.enable(gl.BLEND);
  }

  /** Cabeça de gente: vai pro lado na curva, pra frente na freada e olha pra onde a curva vai. */
  cabeca(dt, pose, c, olho) {
    const h = (this.pesco ??= [0, 0, 0, 0]);
    h[0] = aproximar(h[0], limitar(-c.gx * 0.028, -0.05, 0.05), 6, dt);
    h[2] = aproximar(h[2], limitar(-c.gz * 0.04, -0.05, 0.075), 6, dt);
    h[3] = aproximar(h[3], limitar((c.rodas[0].est + c.rodas[1].est) * 0.3, -0.2, 0.2) * saturar(c.vel / 9), 3.2, dt);
    const p = qGirar(pose.q, [olho[0] + h[0], olho[1] - Math.abs(h[0]) * 0.25, olho[2] + h[2]]);
    return { pos: [pose.pos[0] + p[0], pose.pos[1] + p[1], pose.pos[2] + p[2]], vira: h[3], tomba: h[0] };
  }
}
// RNCWEB
