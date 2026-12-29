// O que aparece dirigindo. Regra da casa: se não ajuda a decidir na próxima curva, não fica na tela.
import { el, por, ver, marcar, reais, cronometro, distancia, relogio, decimal } from './dom.js';
import { ICONES } from './icones.js';
import { Led } from './led.js';
import { Minimapa } from './mapa.js';
import { Toque } from './toque.js';
import { LUGARES } from '../jogo/lugares.js';
import { deUtm, deGeo } from '../base/geo.js';
import { limitar, saturar } from '../base/matematica.js';

const CURTO = [[/^Avenida /, 'Av. '], [/^Rodovia /, 'Rod. '], [/^Travessa /, 'Trav. '], [/^Alameda /, 'Al. '], [/ (Governador|Doutor|Engenheiro|Professor|Deputado|Presidente|Estudante|Desembargador|Almirante) /, (_, t) => ` ${{ Governador: 'Gov.', Doutor: 'Dr.', Engenheiro: 'Eng.', Professor: 'Prof.', Deputado: 'Dep.', Presidente: 'Pres.', Estudante: 'Est.', Desembargador: 'Des.', Almirante: 'Alm.' }[t]} `]];
export const encurtar = (n) => CURTO.reduce((t, [a, b]) => t.replace(a, b), n);

export class Painel {
  constructor(jogo, atlas) {
    Object.assign(this, { jogo, atlas, t: 0, fila: [], tRua: 0, tOnde: 0, tMini: 0, tLento: 0 });
    this.mini = el('canvas.mini', { 'aria-label': 'Mapa em volta' });
    this.rua = el('b'); this.bairro = el('span');
    this.placaRua = el('div.placa.azul.rua', {}, this.rua, this.bairro);
    this.destino = el('div.destino', { hidden: true }, el('i', { svg: ICONES.alvo }), (this.txDestino = el('span')));
    this.pos = el('b'); this.de = el('small'); this.linha1 = el('span'); this.linha2 = el('span.tempo');
    this.prova = el('div.prova', { hidden: true }, el('div.pos', {}, this.pos, this.de), el('div.linhas', {}, this.linha2, this.linha1));
    this.lista = el('ol.fila', { hidden: true });
    this.cerco = el('div.cerco', { hidden: true }, el('span', { texto: 'Cercado' }), el('i', {}, (this.nivelCerco = el('b'))));
    this.rele = el('canvas.rele', { 'aria-hidden': 'true' });
    this.botoes = el('div.botoes', {},
      el('button.redondo', { type: 'button', 'aria-label': 'Pausar', svg: ICONES.pausa, onclick: () => jogo.avisar('pedirPausa') }),
      el('button.redondo.so-toque', { type: 'button', 'aria-label': 'Trocar câmera', svg: ICONES.camera, onclick: () => jogo.trocarCamera() }),
      (this.btMapa = el('button.redondo', { type: 'button', 'aria-label': 'Abrir mapa', svg: ICONES.mapa, onclick: () => jogo.avisar('mapa') })),
      (this.btVolta = el('button.redondo.so-toque', { type: 'button', 'aria-label': 'Voltar pra pista', svg: ICONES.volta, onclick: () => jogo.voltar(), hidden: true })));
    this.led = el('canvas.led', { 'aria-hidden': 'true' });
    this.limite = el('div.limite', { 'aria-label': 'Limite de velocidade' });
    this.marcha = el('div.marcha', { 'aria-label': 'Marcha' });
    this.velo = el('div.velo', {}, this.limite, el('div.lombada', {}, this.led, el('small', { texto: 'km/h' })), this.marcha);
    this.sinal = el('div.sinal', { hidden: true }, el('i.v'), el('i.a'), el('i.g'));
    this.contra = el('div.contramao', { hidden: true, svg: `${ICONES.proibido}<b>Contramão</b>` });
    this.avisos = el('div.avisos', { role: 'status', 'aria-live': 'polite' });
    this.toque = new Toque(jogo);
    this.clarao = el('div.clarao');
    this.raiz = el('div.hud', { hidden: true }, this.clarao, this.toque.raiz, el('div.cima', {}, el('div.esq', {}, this.mini, el('div.placas', {}, this.placaRua, this.destino)), el('div.topo', {}, this.prova, this.cerco), el('div.dir', {}, this.rele, this.botoes)), this.lista, this.velo, this.sinal, this.contra);
    this.lugares = LUGARES.map((l) => { const [x, z] = l.utm ? deUtm(...l.utm) : deGeo(...l.geo); return { ...l, x, z }; });
    addEventListener('resize', () => this.medir());
  }

  medir() {
    if (this.raiz.hidden) return;
    this.visor?.medir(); this.mm?.medir(); this.hora?.medir(); this.toque.ajustar(this.jogo.progresso.ajustes); this.tMini = 0;
    // o velocímetro tapava o para-choque no celular: a câmera abaixa o queixo e o carro sobe na tela
    this.jogo.camera.desce = limitar((innerWidth > innerHeight ? 0.89 : 0.71) - this.velo.getBoundingClientRect().top / innerHeight, 0, 0.09) * 1.1;
  }

  entrar(modo) {
    ver(this.raiz, true);
    this.visor ??= new Led(this.led, { colunas: 19, linhas: 9 });
    this.hora ??= new Led(this.rele, { colunas: 31, linhas: 9, cor: '#ff4a2a', apagada: '#260b06' });
    this.mm ??= new Minimapa(this.mini, this.jogo);
    this.medir();
    const corrida = !!modo?.percurso;
    ver(this.prova, corrida);
    ver(this.cerco, false);
    ver(this.btMapa, !corrida);
    ver(this.destino, false);
    ver(this.contra, false);
    marcar(this.raiz, 'corrida', corrida);
    this.avisos.replaceChildren();
    this.mm.tracar(modo?.percurso ?? null);
    this.fonte(this.jogo.comandos.fonte);
    if (modo?.tipo === 'corrida') por(this.de, `/${modo.rivais.length + 1}`); else por(this.de, '');
  }
  mostrar(sim) { ver(this.raiz, sim); if (sim) this.medir(); else this.toque.soltar(); }
  sair() { this.mostrar(false); }
  fonte(f) { ver(this.toque.raiz, f === 'toque'); marcar(this.raiz, 'com-toque', f === 'toque'); this.medir(); }

  /** tipo: azul, verde, marrom, amarelo, multa. Msm chave troca o aviso que já tá na tela em vez de empilhar outro. */
  aviso(texto, tipo = 'azul', { sub, ms = 3200, icone, chave = '' } = {}) {
    if (chave) this.avisos.querySelector(`[data-chave=${chave}]`)?.remove();
    if (this.avisos.childElementCount > 1) this.avisos.firstElementChild.remove();
    const a = el(`div.placa.${tipo}.aviso`, {}, icone && el('i', { svg: ICONES[icone] }), el('div', {}, el('b', { texto }), sub && el('span', { texto: sub })));
    if (chave) a.dataset.chave = chave;
    this.avisos.append(a);
    setTimeout(() => { a.classList.add('vai'); setTimeout(() => a.remove(), 260); }, ms);
  }

  semaforo(s) {
    ver(this.sinal, s < 3);
    ['v', 'a', 'g'].forEach((c, i) => marcar(this.sinal.children[i], 'aceso', i === s));
    clearTimeout(this.tSinal);
    if (s === 2) this.tSinal = setTimeout(() => ver(this.sinal, false), 1500);
  }
  piscar() { this.clarao.classList.remove('bate'); void this.clarao.offsetWidth; this.clarao.classList.add('bate'); }

  quadro(dt) {
    const { jogo } = this, c = jogo.jogador, m = jogo.modo, o = c.boneco.pos, kmh = c.vel * 3.6;
    this.t += dt;
    this.toque.quadro();
    if ((this.tRua -= dt) <= 0) {
      this.tRua = 0.3;
      const r = jogo.rede.perto(o[0], o[2], { raio: 14, filtro: (v) => v.classe < 6, dentro: true });
      if (r) { this.via = r.v; por(this.rua, r.v.nome ? encurtar(r.v.nome) : r.v.piso > 3 ? 'Estrada de terra' : 'Rua sem nome'); }
      ver(this.limite, !!r && !!r.v.vmax && r.v.classe < 6);
      if (r?.v.vmax) por(this.limite, r.v.vmax);
      marcar(this.placaRua, 'some', !r);
      // caiu fora da rua e tá quase parado, ou furou o pneu? aí sim o botão de voltar aparece
      ver(this.btVolta, (!r && c.vel < 6) || c.Y[1] < 0.6 || c.rodas.some((w) => w.furado));
    }
    const longe = Math.hypot(o[0] - (this.ondeX ?? 1e9), o[2] - (this.ondeZ ?? 1e9)) > 90; // mudou de cidade pelo mapa: a placa não pode ficar dois segundos no bairro velho
    if ((this.tOnde -= dt) <= 0 || longe) { this.tOnde = 2; this.ondeX = o[0]; this.ondeZ = o[2]; const q = this.atlas.onde(o[0], o[2]); por(this.bairro, q.bairro && q.bairro !== q.cidade ? `${q.bairro}, ${q.cidade}` : q.cidade); }
    this.velocidade(c, kmh);
    if ((this.tMini -= dt) <= 0) { this.tMini = 0.045; this.mm.quadro(o[0], o[2], Math.atan2(c.Z[0], c.Z[2]), c.vel, this.gente()); }
    if ((this.tLento -= dt) <= 0) {
      this.tLento = 0.1;
      this.relogio();
      if (m?.percurso) this.corrida(m); else this.passeio(m);
    }
  }

  velocidade(c, kmh) {
    if ((this.tLed = (this.tLed ?? 0) + 1) % 2) return;
    const v = Math.round(kmh), acima = this.via?.vmax && v > this.via.vmax * 1.07 + 2, cor = acima ? '#ff3a22' : '#ffb21a', t = String(Math.min(v, 999)), g = c.ligado === false ? '-' : c.marcha < 0 ? 'R' : c.marcha === 0 ? 'N' : String(c.marcha), f = c.f.motor;
    const giro = saturar((c.rpm - f.lenta * 0.6) / (f.corte - f.lenta * 0.6));
    this.visor.mostrar([{ t, x: 18 - Led.largura(t), y: 2, cor }], { n: Math.round(giro * 19), corte: 17 });
    por(this.marcha, g);
    marcar(this.marcha, 'corta', giro > 0.965);
  }

  relogio() {
    const a = this.jogo.amb, f = Math.floor(this.t / 6) % 2, t = f && a.v ? `${Math.round(a.v.temp)}°C` : relogio(a.hora ?? 0);
    this.hora.mostrar([{ t, x: Math.round((31 - Led.largura(t)) / 2), y: 1 }]);
  }

  gente() {
    const { jogo } = this, l = [], pisca = Math.floor(this.t * 5) % 2;
    if (!jogo.modo?.percurso) { for (const p of this.lugares) if (Math.abs(p.x - jogo.jogador.p[0]) < 4000) l.push({ x: p.x, z: p.z, cor: '#6a3a1e', forma: 'placa' }); for (const p of jogo.modo?.pertinho ?? []) l.push(p); }
    for (const o of jogo.outros) { const p = o.boneco.pos; l.push({ x: p[0], z: p[2], cor: o.policia ? (pisca ? '#e02a2a' : '#3a78ff') : '#f7f8f5', borda: !!o.policia }); }
    const d = jogo.modo?.destino;
    if (d) l.push({ x: d.x, z: d.z, cor: '#f283ae', raio: 5.5, borda: true });
    return l;
  }

  corrida(m) {
    const falta = Math.max(0, m.chegada - m.s);
    if (m.tipo === 'fuga') {
      por(this.pos, distancia(falta));
      por(this.linha2, cronometro(m.tempo));
      por(this.linha1, m.perto < 400 ? `Viatura a ${Math.round(m.perto)} m` : 'Ninguém na cola');
      ver(this.cerco, m.cerco > 0.02);
      this.nivelCerco.style.transform = `scaleX(${m.cerco.toFixed(2)})`;
    } else {
      por(this.pos, `${m.pos ?? m.rivais.length + 1}º`);
      por(this.linha2, cronometro(m.tempo));
      const i = m.fila.findIndex((q) => q.eu), p = i > 0 ? m.fila[i - 1] : m.fila[i + 1], gap = p && !p.chegou ? Math.abs(p.total - m.fila[i].total) / Math.max(m.jogo.jogador.vel, 9) : null;
      por(this.linha1, `${m.percurso.fechado ? `Volta ${limitar(m.volta + 1, 1, m.voltas)} de ${m.voltas}` : `Faltam ${distancia(falta)}`}${gap != null && m.correndo ? `  ${i > 0 ? '+' : '−'}${decimal(gap)} s` : ''}`);
      this.classificacao(m);
    }
    ver(this.contra, m.tContra > 0.9 && !m.acabou);
  }

  /** Lista de quem tá na frente só onde sobra tela. */
  classificacao(m) {
    const cabe = innerHeight > 560 && innerWidth > 900;
    ver(this.lista, cabe && m.fila.length > 1);
    if (!cabe) return;
    const k = m.fila.map((q) => q.nome).join();
    if (k === this.ordem) return;
    this.ordem = k;
    this.lista.replaceChildren(...m.fila.map((q, i) => el(q.eu ? 'li.eu' : 'li', {}, el('b', { texto: i + 1 }), el('span', { texto: q.nome }))));
  }

  passeio(m) {
    const d = m?.destino;
    ver(this.destino, !!d);
    if (d) por(this.txDestino, `${d.nome} a ${distancia(m.faltaRota ?? Math.hypot(d.x - this.jogo.jogador.p[0], d.z - this.jogo.jogador.p[2]))}`);
    ver(this.contra, !!m?.contramao);
  }

  dinheiro(v, motivo) { this.aviso(`${v < 0 ? '−' : '+'} ${reais(Math.abs(v))}`, v < 0 ? 'multa' : 'verde', { sub: motivo }); }
}
// RNCWEB
