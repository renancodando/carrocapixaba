// Corrida de rua: grid, sinal, posição, volta, bandeirada e o dinheiro no fim. A fuga usa o msm esqueleto, só troca rival por sirene.
import { Percurso } from './percurso.js';
import { Piloto } from './piloto.js';
import { DIFICULDADES } from './progresso.js';
import { CARROS, fichaDe } from '../carros/catalogo.js';
import { CHAPA_SIRENE, CHAPAS } from '../carros/chapas.js';
import { deitar, limitar, saturar } from '../base/matematica.js';

const GENTE = ['Zé do Moreno', 'Duda Itaparica', 'Careca da Glória', 'Bia Jacaraípe', 'Neném de Iriri', 'Tonho Aghá', 'Lelê Guriri', 'Manel da Barra', 'Rafa Camburi', 'Nanda Setiba', 'Gugu Meaípe', 'Tchê de Ubu', 'Dona Neusa', 'Cabeça', 'Pri de Regência', 'Marcão da Ilha'];
const PREMIO = [1, 0.55, 0.32, 0.12, 0.08, 0.05], ESTRELAS = [3, 2, 1];
const O = {}, A = {};
const cache = new Map();

export async function abrirPercurso(id) {
  if (!cache.has(id)) { const r = await fetch(`mapa/corridas/${id}.json`); if (!r.ok) throw new Error(`percurso ${id}: ${r.status}`); cache.set(id, new Percurso(await r.json())); }
  return cache.get(id);
}

const forcaPeso = (f) => f.cv / f.massa;

export class Corrida {
  constructor(jogo, info) { Object.assign(this, { jogo, info, tipo: info.fuga ? 'fuga' : 'corrida', correndo: false, sinal: 0, tempo: 0, volta: 0, voltas: info.voltas ?? 1, parciais: [], fila: [], s: 0, acabou: false }); }

  /** Carrega a pista, leva todo mundo pro lugar e arruma o grid. */
  async preparar(andar = () => {}) {
    const { jogo, info } = this, P = (this.percurso = await abrirPercurso(info.id));
    const nivel = DIFICULDADES[jogo.progresso.ajustes.dificuldade] ?? DIFICULDADES.normal, qtd = info.fuga ? 0 : info.rivais ?? 5;
    this.nivel = nivel;
    // grid de dois em dois, quem joga larga atrás: ultrapassar é metade da graça
    const linhas = Math.ceil((qtd + 1) / 2);
    this.largada = P.fechado ? 0 : 14 + linhas * 8;
    this.chegada = P.fechado ? 0 : P.L - Math.min(230, P.L * 0.06); // sobra rua pra frear dps da faixa
    const vaga = (k) => { const s = this.largada - 5 - k * 5.2; P.em(s, 0, O); const l = Math.min(O.meia * 0.45, 2.1) * (k % 2 ? -1 : 1); P.em(s, l, O); return { s, lado: l, x: O.x, y: O.y, z: O.z, giro: Math.atan2(O.dx, O.dz) }; };
    const eu = vaga(qtd), escolhidos = this.elenco(qtd);
    jogo.transito.densidade = 0;
    await jogo.levar(eu.x, eu.z, eu.giro, (f) => andar(f * 0.85));
    await Promise.all([...new Set(escolhidos)].map((id) => jogo.carros.garagem.rua(id)));
    this.por(jogo.jogador, eu);
    // no circuito o grid fica antes da linha, então todo mundo começa devendo uma volta
    this.volta = P.fechado ? -1 : 0;
    this.s = P.fechado ? P.L + eu.s : eu.s;
    const nomes = [...GENTE].sort(() => Math.random() - 0.5);
    // cada um com sua cor, e ninguém com a minha: três besouros azuis no grid e eu não sabia qual era o meu
    const usadas = new Set([`${jogo.id}/${jogo.progresso.garagem(jogo.id).cor}`]);
    this.rivais = escolhidos.map((id, k) => {
      const v = vaga(k), cores = CARROS[id].cores, livres = cores.map((_, i) => i).filter((i) => !usadas.has(`${id}/${i}`)), qual = livres.length ? livres[Math.floor(Math.random() * livres.length)] : k % cores.length, cor = cores[qual];
      usadas.add(`${id}/${qual}`);
      const c = jogo.criar(id, { cor: cor[1], cor2: cor[2], chapa: 1 + Math.floor(Math.random() * (CHAPAS - 1)) }, { simples: true, rival: true });
      this.por(c, v);
      const p = new Piloto(jogo, P, c, { ritmo: nivel.ritmo * (1.02 - k * 0.012) * (0.985 + Math.random() * 0.03), nome: nomes[k], s: P.fechado ? P.L + v.s : v.s, lado: v.lado });
      p.volta = P.fechado ? -1 : 0;
      jogo.outros.push(c);
      return p;
    });
    jogo.pista.montar(this.enfeites());
    jogo.pista.tracar(P);
    this.linha();
    jogo.pista.ligada = jogo.progresso.ajustes.tracado !== false;
    jogo.transito.densidade = (info.transito ?? 0) * jogo.progresso.ajustes.transito;
    jogo.transito.reiniciar();
    jogo.carros.livrar(P);
    andar(1);
    return this;
  }

  /** Seta azul ou vermelha no chão depende de quanto o SEU carro segura, com a água que tem agora. */
  linha() {
    const { pista, jogador, amb } = this.jogo, { molhado, poca = 0, sabao = 0 } = amb.clima, agua = molhado + poca + sabao;
    if (Math.abs(agua - (this.agua ?? 9)) < 0.15) return;
    this.agua = agua;
    pista.perfil = this.percurso.perfil(jogador.f, { molhado, poca, sabao, ritmo: 0.97 });
  }

  por(c, v) { const { mundo } = this.jogo; mundo.chao(v.x, v.z, v.y + 3, A); c.por(v.x, (A.y ?? v.y) + 0.02, v.z, deitar(v.giro, A.nx ?? 0, A.ny ?? 1, A.nz ?? 0), 0); c.boneco.guardar(); c.boneco.antes = null; c.boneco.consertar(); }

  /** Rival à altura: mesmo peso/potência de quem tá jogando. Na terra aparece 4x4. */
  elenco(n) {
    const eu = forcaPeso(fichaDe(this.jogo.id)), terra = this.info.chao > 0.2;
    const l = Object.keys(CARROS).map((id) => [id, Math.abs(Math.log(forcaPeso(CARROS[id]) / eu)) - (terra && CARROS[id].tracao.eixo === '4' ? 0.5 : 0) + (terra && CARROS[id].pneu.terra < 1 ? 0.4 : 0) + (id === this.jogo.id ? 0.3 : 0)]).sort((a, b) => a[1] - b[1]).slice(0, 4).filter((q, i, t) => i < 2 || q[1] < t[0][1] + 0.55).map((q) => q[0]);
    return Array.from({ length: n }, (_, i) => l[i % l.length]).sort(() => Math.random() - 0.5);
  }

  enfeites() {
    const P = this.percurso, l = P.placas.map(([x, y, z, giro, lado]) => ({ t: 'seta', x, y, z, giro, lado }));
    for (let i = 0; i < P.cones.length; i += 3) l.push({ t: 'cone', x: P.cones[i], y: P.cones[i + 1], z: P.cones[i + 2] });
    P.em(this.largada, 0, O);
    l.push({ t: 'arco', x: O.x, y: O.y, z: O.z, giro: Math.atan2(O.dx, O.dz), larg: O.meia + 1, texto: P.fechado ? 'Largada e chegada' : 'Largada' });
    if (!P.fechado) { P.em(this.chegada, 0, O); l.push({ t: 'arco', x: O.x, y: O.y, z: O.z, giro: Math.atan2(O.dx, O.dz), larg: O.meia + 1, texto: 'Chegada', fim: true }); }
    return l;
  }

  comecar() {
    const c = this.jogo.jogador;
    c.boneco.farolLigado = this.jogo.amb.acesas > 0.05;
    this.espera = 4.2;
    this.sinal = 0;
    this.jogo.avisar('sinal', 0);
  }

  get total() { return this.volta * this.percurso.L + this.s; }
  get totalJogador() { return this.total; }
  get aquecer() { return this.espera > 0; }

  antes(dt) {
    if (this.espera > 0) { // vermelho, amarelo, verde. queimar a largada não rola: o carro fica preso no freio
      this.espera -= dt;
      const s = this.espera > 1.3 ? 0 : this.espera > 0 ? 1 : 2;
      if (s !== this.sinal) { this.sinal = s; this.jogo.avisar('sinal', s); }
      const c = this.jogo.jogador.cmd;
      c.mao = 1; c.freio = 1; c.re = false;
      if (this.espera <= 0) { this.correndo = true; this.jogo.avisar('largou'); }
    }
  }

  quadro(dt) {
    const { jogo, percurso: P } = this, c = jogo.jogador, o = c.origem();
    const q = P.achar(o[0], o[2], this.s);
    if (q) {
      const d = q.s - this.s;
      if (P.fechado && d < -P.L / 2) { this.volta++; this.passouLinha(); } else if (P.fechado && d > P.L / 2) this.volta--;
      this.s = q.s;
      this.longe = q.d;
      this.contra = c.vel > 4 && (c.v[0] * q.dx + c.v[2] * q.dz) / Math.max(c.vel, 1) < -0.4;
      this.meia = P.meia[q.i];
    }
    this.tContra = this.contra ? (this.tContra ?? 0) + dt : 0;
    this.tLonge = (this.longe ?? 0) > (this.meia ?? 5) + 26 ? (this.tLonge ?? 0) + dt : 0;
    if (this.tLonge > 6 && !this.acabou) { jogo.voltar(); this.tLonge = 0; }
    if (this.correndo && !this.acabou) this.tempo += dt;
    this.linha();
    for (const p of this.rivais) p.distancia(dt, 420);
    this.classificar(dt);
    if (!this.acabou && !P.fechado && this.s >= this.chegada) this.terminar();
    jogo.pista.guiar(this.s, c.vlong);
    this.extra?.(dt);
  }

  passouLinha() {
    if (this.volta <= 0) return;
    const t = this.tempo - (this.parciais.at(-1)?.fim ?? 0);
    this.parciais.push({ t, fim: this.tempo });
    if (this.volta >= this.voltas) this.terminar(); else this.jogo.avisar('volta', { n: this.volta + 1, t, melhor: t <= Math.min(...this.parciais.map((p) => p.t)) });
  }

  classificar(dt) {
    if ((this.tc = (this.tc ?? 0) - dt) > 0) return;
    this.tc = 0.2;
    const fim = P_FIM(this);
    for (const p of this.rivais) if (!p.chegou && p.total >= fim) { p.chegou = this.tempo; this.chegaram = (this.chegaram ?? 0) + 1; }
    const l = [{ eu: true, total: this.acabou ? 1e9 - this.pos : this.total, nome: 'Você', carro: this.jogo.id, chegou: this.acabou ? this.tempoFinal : 0 }, ...this.rivais.map((p) => ({ p, total: p.chegou ? 1e8 - p.chegou : p.total, nome: p.nome, carro: p.carro.boneco.m, chegou: p.chegou }))];
    l.sort((a, b) => (a.chegou && b.chegou ? a.chegou - b.chegou : b.total - a.total));
    this.fila = l;
    if (!this.acabou) this.pos = l.findIndex((q) => q.eu) + 1;
  }

  terminar() {
    this.tc = 0;
    this.classificar(0);
    this.acabou = true;
    this.tempoFinal = this.tempo;
    const { jogo, info, nivel } = this, prog = jogo.progresso, fim = P_FIM(this), meu = fim / this.tempo;
    this.pos = this.rivais.filter((p) => p.chegou).length + 1;
    const estrelas = ESTRELAS[this.pos - 1] ?? 0, antes = prog.d.vencidas[info.id], premio = Math.round((info.premio * (PREMIO[this.pos - 1] ?? 0.04) * nivel.premio * (antes ? 0.5 : 1)) / 10) * 10;
    prog.ganhar(premio);
    if (estrelas) prog.vencer(info.id, this.pos);
    const lista = [{ nome: 'Você', carro: jogo.id, t: this.tempo, eu: true }, ...this.rivais.map((p) => ({ nome: p.nome, carro: p.carro.boneco.m, t: p.chegou || this.tempo + Math.max(0.4, (fim - p.total) / Math.max(meu * p.ritmo, 5)) }))].sort((a, b) => a.t - b.t);
    this.resultado = { info, pos: this.pos, tempo: this.tempo, premio, estrelas, novas: Math.max(0, estrelas - (ESTRELAS[(antes ?? 9) - 1] ?? 0)), recorde: prog.recorde(info.id, this.tempo, jogo.id), melhorVolta: this.parciais.length > 1 ? Math.min(...this.parciais.map((p) => p.t)) : null, lista };
    this.passeio();
    jogo.avisar('terminou', this.resultado);
  }

  /** Dps da bandeirada o piloto automático leva o carro embora enquanto a tabela aparece. */
  passeio() {
    const { jogo } = this, c = jogo.jogador;
    jogo.comandos.ativo = false;
    this.meuPiloto = new Piloto(jogo, this.percurso, c, { ritmo: 0.6, s: this.s });
    c.simples = false;
    c.piloto = null;
    this.antes = (dt) => { this.meuPiloto.s = this.s; if (!this.percurso.fechado && this.s > this.percurso.L - 30) { Object.assign(c.cmd, { acel: 0, freio: 0.5, angulo: 0, re: false }); return; } this.meuPiloto.t = 0; this.meuPiloto.passo(dt); };
  }

  renascer() { const P = this.percurso; P.em(this.s, null, O); return { x: O.x, y: O.y, z: O.z, giro: Math.atan2(O.dx, O.dz), v0: this.correndo && !this.acabou ? 6 : 0 }; }

  fim() {
    const { jogo } = this;
    for (const p of this.rivais ?? []) p.carro.piloto = null;
    jogo.outros.length = 0;
    jogo.jogador.cmd.angulo = null;
    jogo.transito.densidade = jogo.progresso.ajustes.transito;
    jogo.transito.reiniciar();
    jogo.carros.livrar(null);
    jogo.pista.montar([]);
    jogo.pista.tracar(null);
  }
}

const P_FIM = (c) => (c.percurso.fechado ? c.voltas * c.percurso.L : c.chegada);

/** Fuga: chegar no fim do percurso sem ficar cercado. */
export class Fuga extends Corrida {
  async preparar(andar) {
    await this.jogo.carros.garagem.rua('viatura');
    await super.preparar(andar);
    this.cerco = 0;
    this.proxima = 6;
    this.chamar(this.largada - 46);
    return this;
  }

  enfeites() { return super.enfeites().filter((q) => q.t !== 'arco' || q.fim); }

  chamar(s, v = 0) {
    const { jogo, percurso: P } = this;
    s = limitar(s, 2, P.L - 60);
    P.em(s, 0, O);
    if (!jogo.mundo.chao(O.x, O.z, O.y + 3, A)) return null;
    const eu = jogo.jogador.f, c = jogo.criar('viatura', { cor: [236, 238, 238, 0], cor2: [14, 48, 112, 0], aro: [150, 152, 155, 255], chapa: CHAPA_SIRENE }, { simples: true, policia: true });
    // a viatura acompanha o carro de quem foge, senão a perseguição acaba no primeiro reto
    const f = (c.f = structuredClone(fichaDe('viatura'))), k = limitar((forcaPeso(eu) * f.massa * 0.96) / f.cv, 0.42, 2.6);
    f.cv *= k; f.motor.forca *= k; f.motor.curva = f.motor.curva.map(([r, t]) => [r, t * k]);
    this.por(c, { x: O.x, y: O.y, z: O.z, giro: Math.atan2(O.dx, O.dz) });
    if (v) { c.v[0] = O.dx * v; c.v[2] = O.dz * v; for (const w of c.rodas) w.om = v / c.r[w.i]; }
    const p = new Piloto(jogo, P, c, { ritmo: this.nivel.ritmo * 1.02, nome: 'Viatura', s, alvo: jogo.jogador, ficha: f });
    p.vaga = [0, 1.9, -1.9, 0, 2.1, -2.1][this.rivais.length % 6];
    this.rivais.push(p);
    jogo.outros.push(c);
    return p;
  }

  classificar() { this.pos = 1; }

  extra(dt) {
    const { jogo, info } = this, c = jogo.jogador, P = c.p;
    if (!this.correndo || this.acabou) return;
    let perto = 1e9, juntas = 0;
    for (const p of [...this.rivais]) {
      const d = Math.hypot(p.carro.p[0] - P[0], p.carro.p[2] - P[2]);
      perto = Math.min(perto, d);
      if (d < 11) juntas++;
      if (p.solta && (this.tempo > p.solta || d < 30)) { p.parado = false; p.solta = 0; }
      // perdeu contato ou capotou: sai de cena e chama outra
      if ((d > 460 || p.carro.tombado > 4) && this.rivais.length > 1) { this.rivais.splice(this.rivais.indexOf(p), 1); jogo.outros.splice(jogo.outros.indexOf(p.carro), 1); this.proxima = Math.min(this.proxima, 7); }
    }
    this.perto = perto;
    this.proxima -= dt;
    if (this.proxima <= 0 && this.rivais.length < info.fuga) {
      const atras = Math.random() < 0.6 || this.s > this.percurso.L - 900, s = atras ? this.s - 130 : this.s + 330;
      const p = this.chamar(s, atras ? Math.min(c.vel + 4, 45) : 0);
      if (p && !atras) { p.parado = true; p.solta = this.tempo + 9; jogo.avisar('aviso', { texto: 'Viatura na frente', tipo: 'policia' }); }
      this.proxima = 16 + Math.random() * 16 - Math.min(8, this.tempo / 40);
    }
    const preso = c.vel < 4.5 && juntas > 0;
    this.cerco = saturar(this.cerco + (preso ? dt / (juntas > 1 ? 2.2 : 3.4) : -dt / 1.6));
    if (this.cerco >= 1) this.rodou();
  }

  rodou() {
    this.acabou = true;
    const { jogo, info } = this;
    this.resultado = { info, preso: true, tempo: this.tempo, premio: 0, estrelas: 0, falta: Math.max(0, this.chegada - this.s) };
    jogo.comandos.ativo = false;
    this.antes = () => Object.assign(jogo.jogador.cmd, { acel: 0, freio: 1, mao: 1 });
    jogo.avisar('terminou', this.resultado);
  }

  terminar() {
    this.acabou = true;
    const { jogo, info, nivel } = this, prog = jogo.progresso, antes = prog.d.vencidas[info.id], premio = Math.round((info.premio * nivel.premio * (antes ? 0.5 : 1)) / 10) * 10;
    prog.ganhar(premio);
    prog.vencer(info.id, 1);
    this.tempoFinal = this.tempo;
    this.resultado = { info, escapou: true, pos: 1, tempo: this.tempo, premio, estrelas: 3, novas: antes ? 0 : 3, recorde: prog.recorde(info.id, this.tempo, jogo.id) };
    for (const p of this.rivais) p.parado = true;
    this.passeio();
    jogo.avisar('terminou', this.resultado);
  }
}

/** Estrela de cada prova, pra liberar as próximas. */
export const estrelasDe = (prog) => Object.values(prog.d.vencidas).reduce((a, p) => a + (ESTRELAS[p - 1] ?? 0), 0);
export const novaProva = (jogo, info) => new (info.fuga ? Fuga : Corrida)(jogo, info);
// RNCWEB
