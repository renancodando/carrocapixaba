// Cada tela é uma função que devolve { raiz, ...ganchos }. Quem empilha, volta e apaga é a interface.js.
import { el, svg, por, ver, reais, decimal, cronometro, relogio, inteiro, distancia } from './dom.js';
import { ICONES, escudo } from './icones.js';
import { Led } from './led.js';
import { MapaGrande } from './mapa.js';
import { CARROS, CLASSES } from '../carros/catalogo.js';
import { LUGARES } from '../jogo/lugares.js';
import { pontoDe, abrirConchas } from '../jogo/exploracao.js';
import { estrelasDe } from '../jogo/corrida.js';
import { DIFICULDADES } from '../jogo/progresso.js';
import { NIVEIS } from '../motor/qualidade.js';
import { descrever, mareSubindo } from '../ceu/clima.js';
import { horaLocal } from '../jogo/ambiente.js';
import { encurtar } from './painel.js';
import { daPraGuardar, jaGuardou, guardar, soltar, megas } from '../jogo/guardar.js';

const icone = (n) => el('i', { svg: ICONES[n] });
const botao = (texto, cor, onclick, ic, extra = {}) => el(`button.botao.placa.${cor}`, { type: 'button', onclick, ...extra }, ic && icone(ic), el('span', { texto }));
const voltar = (ui, texto = 'Voltar') => el('div.volta-topo', {}, botao(texto, 'verde', () => ui.voltar(), 'esquerda'));
const dado = (t, v) => el('div', {}, el('dt', { texto: t }), el('dd', { texto: v }));
export const estrelas = (n, novas = 0) => el('span.estrelas', { role: 'img', 'aria-label': `${n} de 3 estrelas` }, [1, 2, 3].map((k) => { const s = el('i', { svg: ICONES.estrela }); if (k <= n) s.firstChild.classList.add('tem'); if (k <= n && k > n - novas) { s.classList.add('nova'); s.style.animationDelay = `${0.5 + (k - n + novas) * 0.22}s`; } return s; }));
const poste = () => [el('i.poste'), el('i.poste')];
const rumo = (ic, nome, linha, fn, lado, curto) => el(`button.rumo${curto ? '.curto' : ''}`, { type: 'button', onclick: fn }, icone(ic), el('span', {}, el('b', { texto: nome }), linha && el('span', { texto: linha })), lado && el('em', { texto: lado }));

const DICAS = [
  'O sol, a lua, a maré e o tempo aqui dentro são os mesmos de lá de fora.', 'Vermelho na linha do chão é freio. Branco, alivia. Azul, pode ir.', 'O radar tá no lugar do radar de verdade. A multa também vale.', 'Tem 28 conchas espalhadas de Itaúnas até Marataízes.',
  'Chuva demora a secar: o asfalto fica liso mesmo dps que ela para.', 'Pneu frio escorrega. Pega leve na primeira curva.', 'Na areia, acelera macio. Quem afunda o pé, afunda o carro.', 'A Terceira Ponte tem 70 metros no vão central. Dá pra ver o Convento lá de cima.', 'A linha azul, branca e vermelha pode ser desligada nos ajustes.',
];

/* ---------- abertura ---------- */
export function abertura() {
  const faixas = Array.from({ length: 28 }, () => el('i')), passo = el('p.passo', { texto: 'Ligando a chave' }), dica = el('p.dica', { texto: DICAS[Math.floor(Math.random() * DICAS.length)] });
  const marca = el('div.marca', { svg: escudo() }), raiz = el('div.abertura', {}, marca, el('div.faixa', { role: 'progressbar', 'aria-label': 'Carregando' }, faixas), passo, dica);
  let t = null;
  return {
    raiz,
    andar(f, texto) { faixas.forEach((e, i) => e.classList.toggle('on', i < Math.round(f * 28))); if (texto) por(passo, texto); },
    abrir(texto) { raiz.classList.remove('vai'); ver(raiz, true); por(passo, texto ?? ''); por(dica, DICAS[Math.floor(Math.random() * DICAS.length)]); clearInterval(t); t = setInterval(() => por(dica, DICAS[Math.floor(Math.random() * DICAS.length)]), 6000); this.andar(0); },
    fechar() { clearInterval(t); raiz.classList.add('vai'); setTimeout(() => { if (raiz.classList.contains('vai')) ver(raiz, false); }, 520); },
    erro(titulo, texto, acao) { clearInterval(t); raiz.classList.remove('vai'); ver(raiz, true); por(passo, titulo); por(dica, texto); raiz.querySelector('.faixa')?.replaceWith(botao('Tentar de novo', 'amarelo', acao ?? (() => location.reload()), 'volta')); },
  };
}

/* ---------- menu principal ---------- */
export function menu(ui) {
  const { jogo, prog } = ui, rele = el('canvas.rele', { 'aria-hidden': 'true' }), ceu = el('span'), l1 = rumo('frente', 'Correr', ' ', () => ui.ir('corridas')), l2 = rumo('entrada', 'Explorar', ' ', () => ui.ir('explorar')), l3 = rumo('direita', 'Garagem', ' ', () => ui.ir('garagem'));
  const saldo = el('div.botao.placa.asfalto.saldo');
  const raiz = el('div.tela', {},
    el('div.totem', {}, ...poste(),
      el('nav.placa.verde.mestra', {}, el('div.cabeca', {}, el('div.marca', { svg: escudo() }), el('div', {}, el('h1', { texto: 'Fuga 028' }), el('p', { texto: 'O litoral capixaba inteiro, do jeito que ele tá agora' }))), l1, l2, l3),
      el('div.pendurada', {}, saldo, botao('Ajustes', 'azul', () => ui.ir('ajustes'), 'engrenagem'))),
    el('button.tempo-real', { type: 'button', 'aria-label': 'Mudar a hora e o tempo', onclick: () => ui.ir('ceu') }, rele, ceu));
  let led, t = 0, k = 0;
  return {
    raiz, vitrine: { vel: 0.07, dist: 6.6, sobe: 0.16, alvo: 0.55, lado: -0.34, pe: { alvo: -1.5, dist: 9.4, lado: 0 } },
    entrar() {
      const n = estrelasDe(prog), d = prog.d;
      l1.querySelector('span span').textContent = n ? `${Object.keys(d.vencidas).length} de ${ui.provas.corridas.length} provas no pódio` : 'Começa em Vila Velha, termina em Piúma';
      l2.querySelector('span span').textContent = `${d.lugares.length} de ${LUGARES.length} lugares, ${d.moedas.length} de 28 conchas`;
      l3.querySelector('span span').textContent = CARROS[prog.carro].nome;
      saldo.replaceChildren(el('span', { texto: reais(d.dinheiro) }), el('span', {}, icone('estrela'), el('span', { texto: `${n}/${ui.provas.corridas.length * 3}` })));
      led ??= new Led(rele, { colunas: 31, linhas: 9, cor: '#ff4a2a', apagada: '#260b06' });
      led.medir(); t = 0;
    },
    quadro(dt) {
      if ((t -= dt) > 0) return;
      t = 0.5; k++;
      const a = jogo.amb, s = Math.floor(k / 10) % 2 && a.v ? `${Math.round(a.v.temp)}°C` : relogio(a.hora ?? 0);
      led.mostrar([{ t: s, x: Math.round((31 - Led.largura(s)) / 2), y: 1 }]);
      if (k % 8 === 1) por(ceu, fraseDoCeu(ui));
    },
  };
}

export function fraseDoCeu(ui) {
  const { amb, jogador } = ui.jogo, onde = ui.atlas?.onde(jogador.p[0], jogador.p[2]), h = amb.hora ?? 12, { nasce, poe } = amb.sol(), hn = nasce && horaLocal(+nasce), hp = poe && horaLocal(+poe), sol = hn != null && h < hn ? `o sol nasce às ${relogio(hn)}` : hp != null && h < hp ? `o sol se põe às ${relogio(hp)}` : hn != null ? `o sol nasce às ${relogio(hn)}` : '';
  const c = descrever(amb.clima.manual ? { ...amb.v, codigo: codigoDe(amb.v) } : amb.v);
  return `${onde?.cidade ?? 'Vila Velha'}, ${c}. ${sol ? sol[0].toUpperCase() + sol.slice(1) + '.' : ''} Maré ${mareSubindo(amb.ms) ? 'enchendo' : 'vazando'}.`;
}
const codigoDe = (v) => (v.chuva > 8 ? 95 : v.chuva > 0.1 ? 63 : v.visib < 2000 ? 45 : v.baixa + v.media > 0.9 ? 3 : v.baixa + v.media > 0.25 ? 2 : 0);

/* ---------- lista de corridas ---------- */
function traco(info) {
  const t = info.traco, xs = [], zs = [];
  for (let i = 0; i < t.length; i += 2) { xs.push(t[i]); zs.push(t[i + 1]); }
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), W = 300, H = 130, m = 16, k = Math.min((W - m * 2) / (x1 - x0 || 1), (H - m * 2) / (z1 - z0 || 1)), ox = (W - (x1 - x0) * k) / 2, oz = (H - (z1 - z0) * k) / 2;
  const p = xs.map((x, i) => [ox + (x - x0) * k, oz + (zs[i] - z0) * k]), fecha = info.voltas > 1 || info.fechado, d = `M${p.map((q) => q.map((v) => v.toFixed(1)).join(' ')).join('L')}${fecha ? 'Z' : ''}`, [a, b] = [p[0], p[Math.min(3, p.length - 1)]], g = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'traco', role: 'img', 'aria-label': `Traçado de ${info.nome}` });
  s.append(svg('path', { d, fill: 'none', stroke: '#17191b', 'stroke-width': 8.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }), svg('path', { d, fill: 'none', stroke: '#f7f8f5', 'stroke-width': 5.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }), svg('path', { d, fill: 'none', stroke: '#2b2e31', 'stroke-width': 3.6, 'stroke-linejoin': 'round' }), svg('path', { d, fill: 'none', stroke: '#f6b400', 'stroke-width': 0.9, 'stroke-dasharray': '4 3.4' }));
  if (!fecha) s.append(svg('rect', { x: p.at(-1)[0] - 4.5, y: p.at(-1)[1] - 4.5, width: 9, height: 9, fill: '#f7f8f5', stroke: '#17191b', 'stroke-width': 2 }));
  s.append(svg('path', { d: 'M-6 -7 9 0-6 7-2.5 0z', transform: `translate(${a[0]} ${a[1]}) rotate(${g})`, fill: '#f283ae', stroke: '#17191b', 'stroke-width': 1.6, 'stroke-linejoin': 'round' }));
  return s;
}

export function corridas(ui) {
  const { prog } = ui, lista = el('div.rola'), ficha = el('section.ficha.placa.asfalto', { 'aria-live': 'polite' });
  const raiz = el('div.tela.corridas', {}, voltar(ui), el('div.lado', {}, el('div.placa.verde.distancias', {}, lista)), ficha);
  const abrir = (c, linha) => {
    ui.prova = c.id;
    for (const b of lista.querySelectorAll('.km')) b.setAttribute('aria-pressed', b === linha);
    const tem = estrelasDe(prog), falta = (c.pede ?? 0) - tem, r = prog.d.recordes[c.id], meu = CARROS[prog.carro], fraco = CLASSES.indexOf(meu.classe) < CLASSES.indexOf(c.classe), forte = CLASSES.indexOf(meu.classe) > CLASSES.indexOf(c.classe) + 1;
    ficha.replaceChildren(el('div.rola', {}, traco(c), el('h2', { texto: c.nome }), el('p', { texto: c.texto }),
      el('dl.dados', {}, dado('Distância', `${decimal(c.km)} km${c.voltas > 1 ? ` × ${c.voltas}` : ''}`), c.fuga ? dado('Viaturas', `até ${c.fuga}`) : dado('Rivais', c.rivais), dado('Prêmio', reais(c.premio * (prog.d.vencidas[c.id] ? 0.5 : 1))), dado('Seu recorde', r ? cronometro(r.t) : 'nenhum'), c.chao > 0.2 && dado('Piso', `${Math.round(c.chao * 100)}% terra`)),
      falta <= 0 && fraco && el('p.alerta', { texto: `Prova de classe ${c.classe}. Seu ${meu.nome} vai penar aqui.` }), falta <= 0 && forte && el('p.alerta', { texto: `Seu ${meu.nome} sobra pra essa prova. Os rivais vêm à altura.` })),
    el('div.acoes', {}, falta > 0 ? botao(`Faltam ${falta} ${falta > 1 ? 'estrelas' : 'estrela'}`, 'asfalto', null, 'cadeado', { disabled: true }) : botao('Largar', 'rosa', () => ui.correr(c.id)), el('button.botao.placa.azul', { type: 'button', 'aria-label': 'Hora e tempo', onclick: () => ui.ir('ceu') }, icone('agora'))));
  };
  return {
    raiz, vitrine: { vel: 0.05, dist: 7.4, sobe: 0.2, alvo: 0.5, lado: 0 },
    entrar() {
      const tem = estrelasDe(prog), topo = lista.scrollTop;
      lista.replaceChildren();
      let certa;
      for (const s of ui.provas.series) {
        const cs = ui.provas.corridas.filter((c) => c.serie === s.id);
        lista.append(el('h2', {}, el('span', { texto: s.nome }), el('small', { texto: `DDD ${s.ddd}` })));
        for (const c of cs) {
          const falta = (c.pede ?? 0) - tem, p = prog.d.vencidas[c.id], b = el(`button.km${falta > 0 ? '.fechada' : ''}`, { type: 'button', 'aria-pressed': 'false', onclick: () => { abrir(c, b); ui.som?.tocar('toque'); } }, el('b', { texto: c.nome }), el('em', { texto: decimal(c.km * (c.voltas ?? 1)) }), el('span', {}, falta > 0 ? `Abre com ${c.pede} ${c.pede > 1 ? 'estrelas' : 'estrela'}` : `${c.cidade}, classe ${c.classe}`), falta > 0 ? el('span.estrelas', {}, icone('cadeado')) : estrelas(p ? 4 - p : 0));
          lista.append(b);
          if (c.id === ui.prova || (!ui.prova && !certa && falta <= 0 && !p)) certa = [c, b];
        }
      }
      if (!certa) certa = [ui.provas.corridas[0], lista.querySelector('.km')];
      abrir(...certa);
      lista.scrollTop = topo;
      if (certa[1].offsetTop > lista.scrollTop + lista.clientHeight - 60 || certa[1].offsetTop < lista.scrollTop) lista.scrollTop = certa[1].offsetTop - lista.clientHeight / 3;
    },
  };
}

/* ---------- garagem ---------- */
export function garagem(ui) {
  const { jogo, prog } = ui, ids = Object.keys(CARROS), ficha = el('section.ficha.placa.asfalto');
  let i = ids.indexOf(prog.carro), ocupado = false, cor = 0;
  const raiz = el('div.tela.garagem', {}, voltar(ui), el('button.passa.ant', { type: 'button', 'aria-label': 'Carro anterior', svg: ICONES.seta, onclick: () => mudar(-1) }), el('button.passa.pro', { type: 'button', 'aria-label': 'Próximo carro', svg: ICONES.seta, onclick: () => mudar(1) }), ficha);
  const mudar = async (d) => {
    if (ocupado) return;
    ocupado = true;
    i = (i + d + ids.length) % ids.length;
    cor = prog.garagem(ids[i]).cor ?? 0;
    pintar();
    try { await jogo.escalar(ids[i], cor); ui.som?.tocar('porta'); } finally { ocupado = false; }
    if (prog.tem(ids[i])) prog.escolher(ids[i]);
  };
  const pintar = () => {
    const id = ids[i], c = CARROS[id], tem = prog.tem(id), falta = c.preco - prog.dinheiro, [cem, max, freia] = c.medido;
    ficha.replaceChildren(el('div.rola', {}, el('div', {}, el('h2', { texto: c.nome }), el('p', { texto: `${c.ano}, classe ${c.classe}, de ${c.origem}` })), el('p', { texto: c.texto }),
      el('dl.dados', {}, dado('0 a 100', `${decimal(cem)} s`), dado('Máxima', `${max} km/h`), dado('100 a 0 em', `${freia} m`), dado('Potência', `${c.cv} cv`), dado('Peso', `${inteiro(c.massa)} kg`), dado('Tração', { T: 'traseira', D: 'dianteira', 4: 'nas quatro' }[c.tracao.eixo])),
      el('div.tintas', { role: 'group', 'aria-label': 'Cor' }, c.cores.map(([nome, tinta], k) => el('button', { type: 'button', 'aria-label': nome, title: nome, 'aria-pressed': String(k === cor), estilo: { background: `linear-gradient(150deg, rgb(${tinta.slice(0, 3).map((v) => Math.min(255, v * 1.25 + 26)).join()}), rgb(${tinta.slice(0, 3).join()}) 55%)` }, onclick: () => { cor = k; jogo.pintar(k); if (tem) prog.escolher(id, k); pintar(); } })))),
    el('div.acoes', {}, tem ? botao(id === prog.carro ? 'Esse é o seu carro' : 'Usar esse', 'verde', () => { prog.escolher(id, cor); ui.voltar(); }, 'certo') : falta > 0 ? botao(`${reais(c.preco)}, faltam ${reais(falta)}`, 'asfalto', null, 'cadeado', { disabled: true }) : botao(`Comprar por ${reais(c.preco)}`, 'rosa', () => { if (!prog.comprar(id)) return; prog.escolher(id, cor); ui.som?.tocar('dinheiro'); ui.painel.aviso(`${c.nome} é seu`, 'verde', { icone: 'chave' }); pintar(); }, 'chave')));
  };
  return {
    raiz, vitrine: { vel: 0.16, dist: 6, sobe: 0.2, alvo: 0.5, lado: 0.3, pe: { alvo: -1.9, dist: 9, lado: 0 } },
    entrar() { i = ids.indexOf(prog.carro); cor = prog.garagem(prog.carro).cor ?? 0; pintar(); },
    async sair() { if (jogo.id !== prog.carro) await jogo.escalar(prog.carro); else jogo.pintar(prog.garagem(prog.carro).cor ?? 0); },
  };
}

/* ---------- explorar e mapa ---------- */
export function explorar(ui) {
  const { jogo, prog, atlas } = ui, tela = el('canvas', { 'aria-label': 'Mapa do litoral' }), ficha = el('section.ficha.placa.marrom', { hidden: true });
  const lugares = LUGARES.map((l) => { const [x, z] = pontoDe(l); return { ...l, x, z }; });
  const cidades = [...new Set(['Vila Velha', 'Vitória', 'Piúma', ...lugares.map((l) => l.cidade)])].map((c) => lugares.find((l) => l.cidade === c));
  let sel = null, mapa, conchas = [];
  const andando = () => jogo.modo?.tipo === 'passeio';
  const raiz = el('div.tela.mapao', {}, tela, voltar(ui), el('div.lado-botoes', {}, el('button.redondo', { type: 'button', 'aria-label': 'Aproximar', texto: '+', onclick: () => mapa.zoom(1.7) }), el('button.redondo', { type: 'button', 'aria-label': 'Afastar', texto: '−', onclick: () => mapa.zoom(1 / 1.7) }), el('button.redondo', { type: 'button', 'aria-label': 'Onde eu tô', svg: ICONES.alvo, onclick: () => { const p = jogo.jogador.p; mapa.voar(p[0], p[2], 0.14); } }), el('button.redondo', { type: 'button', 'aria-label': 'Hora e tempo', svg: ICONES.agora, onclick: () => ui.ir('ceu') })), ficha, el('small.creditos-mapa', { texto: '© colaboradores do OpenStreetMap' }));
  const mostrar = (l, voa = true) => {
    sel = l;
    ver(ficha, true);
    const p = jogo.jogador.p, d = Math.hypot(l.x - p[0], l.z - p[2]), achou = prog.d.lugares.includes(l.id), dentro = andando(), perto = l.solto ? atlas.onde(l.x, l.z) : null;
    ficha.replaceChildren(el('div.rola', {}, el('h2', { texto: l.nome }), el('p', { texto: l.solto ? perto.cidade : `${l.cidade}${achou ? '' : ', ainda não visitado'}` }), l.texto && el('p', { texto: l.texto }), dentro && el('p', { texto: `A ${distancia(d)} daqui em linha reta` })),
      el('div.acoes', {}, dentro && botao('Traçar rota', 'rosa', () => { ui.rota(l); }, 'alvo'), botao(dentro ? 'Ir direto' : 'Rodar aqui', dentro ? 'verde' : 'rosa', () => ui.passear(l), dentro ? 'troca' : null)));
    if (voa) mapa.voar(l.x, l.z, Math.max(mapa.esc, 0.03));
  };
  return {
    raiz, cobre: true,
    entrar(op = {}) {
      abrirConchas().then((c) => { conchas = c; mapa?.pedir(); });
      mapa = new MapaGrande(tela, atlas, {
        eu: () => ({ x: jogo.jogador.p[0], z: jogo.jogador.p[2], giro: Math.atan2(jogo.jogador.Z[0], jogo.jogador.Z[2]) }),
        pinos: () => [...conchas.filter((c) => prog.d.moedas.includes(c.id)).map((c) => ({ x: c.x, z: c.z, sinal: '', cor: '#c65c86' })), ...lugares.map((l) => ({ ...l, sinal: prog.d.lugares.includes(l.id) ? '✓' : '?', aceso: sel?.id === l.id })), ...(sel?.solto ? [{ ...sel, cor: '#e4578f', sinal: '', aceso: true }] : [])],
        aoTocar: (x, z, raio) => {
          let m = raio * 1.5, r = null;
          // o dedo mira na plaquinha, que fica uns 19 px acima do lugar de verdade
          for (const l of lugares) { const d = Math.min(Math.hypot(l.x - x, l.z - z - 19 / mapa.esc), Math.hypot(l.x - x, l.z - z)); if (d < m) { m = d; r = l; } }
          if (r) { mostrar(r); return; }
          // errou todas? vale a rua mais perto. tocar e não acontecer nada é o msm que travar
          const e = atlas.encostar(x, z, (a, b) => !jogo.mundo.alem(a, b));
          if (!e) { mostrar(lugares.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a))); return; }
          const o = atlas.onde(e.x, e.z);
          mostrar({ solto: true, nome: o.bairro ?? o.perto ?? 'Ponto no mapa', x: e.x, z: e.z, giro: 0 }, mapa.esc < 0.02);
        },
      });
      const p = jogo.jogador.p, w = innerWidth, h = innerHeight;
      if (andando() || op.aqui) mapa.ver(p[0], p[2], 0.09); else mapa.ver(p[0] - (w > h ? 0 : 0), p[2] + 9000, Math.min(w, h) / 42000);
      mapa.rota = ui.rotaNoMapa();
      mapa.medir();
      ver(ficha, false);
      sel = null;
      if (!andando()) {
        const o = prog.d.onde;
        ver(ficha, true);
        ficha.replaceChildren(el('div.rola', {}, el('h2', { texto: 'Pra onde vamos?' }), el('p', { texto: 'Escolhe a cidade ou toca em qualquer rua do mapa.' }), el('div.atalhos', { role: 'group', 'aria-label': 'Cidades' }, cidades.map((l) => el('button', { type: 'button', texto: l.cidade, onclick: () => mostrar(l) })))), el('div.acoes', {}, botao('Sair daqui mesmo', 'rosa', () => ui.passear(null)), o && botao('De onde parei', 'verde', () => ui.passear({ nome: 'onde vc parou', x: o[0], z: o[1], giro: o[2] }))));
      }
    },
    sair() { mapa?.fim(); mapa = null; },
  };
}

/* ---------- hora e tempo ---------- */
export function ceu(ui) {
  const { amb } = ui.jogo, faixa = el('div.ceu'), barra = el('input', { type: 'range', min: 0, max: 24, step: 0.05, 'aria-label': 'Hora do dia' }), hora = el('b.preco'), frase = el('p'), tempos = el('div.tempos', { role: 'group', 'aria-label': 'Tempo' });
  const NOMES = [['', 'Agora', 'agora'], ['limpo', 'Sol', 'sol'], ['nuvens', 'Nuvens', 'nuvens'], ['nublado', 'Nublado', 'nublado'], ['chuva', 'Chuva', 'chuva'], ['temporal', 'Temporal', 'temporal'], ['neblina', 'Neblina', 'neblina']];
  let esc = (ui.escolhaCeu ??= { hora: null, clima: null, fator: 1 });
  const aplicar = () => { esc.clima ??= null; amb.escolher(esc); atualizar(); };
  const real = botao('Voltar pro tempo real', 'verde', () => { esc = ui.escolhaCeu = { hora: null, clima: null, fator: 1 }; aplicar(); }, 'agora');
  const corre = el('button.chavinha', { type: 'button', role: 'switch', 'aria-label': 'Relógio acelerado', onclick: () => { esc.hora = amb.hora; esc.fator = esc.fator > 1 ? 1 : 60; aplicar(); } });
  for (const [id, nome, ic] of NOMES) tempos.append(el('button', { type: 'button', 'data-id': id, onclick: () => { esc.hora = amb.desvio || amb.correu ? amb.hora : null; esc.clima = id || null; aplicar(); } }, icone(ic), el('span', { texto: nome })));
  barra.addEventListener('input', () => { esc.hora = +barra.value % 24; aplicar(); });
  const atualizar = () => {
    for (const b of tempos.children) b.setAttribute('aria-pressed', String(b.dataset.id === (esc.clima ?? '')));
    corre.setAttribute('aria-checked', String(esc.fator > 1));
    ver(real, !(esc.hora == null && !esc.clima && esc.fator === 1));
    por(frase, esc.hora == null && !esc.clima && esc.fator === 1 ? `Tá igual lá fora. ${fraseDoCeu(ui)}` : fraseDoCeu(ui));
  };
  const raiz = el('div.janela', { onclick: (e) => { if (e.target === raiz) ui.voltar(); } }, el('section.placa.asfalto', { role: 'dialog', 'aria-label': 'Hora e tempo' }, el('div.ajuste', { estilo: { border: 0, 'min-height': 0, padding: 0 } }, el('h2', { texto: 'Hora e tempo' }), hora), el('div', {}, el('div.dia', {}, faixa, barra), el('div.horas', {}, ...['0h', '6h', '12h', '18h', '24h'].map((t) => el('span', { texto: t })))), tempos, frase, el('div.ajuste', { estilo: { border: 0, padding: 0 } }, el('span', {}, 'Relógio acelerado', el('small', { texto: 'Um minuto aqui vale uma hora lá' })), corre), el('div.acoes', {}, real, botao('Pronto', 'rosa', () => ui.voltar()))));
  let t = 0;
  return {
    raiz, janela: true,
    entrar() {
      const { nasce, poe } = amb.sol(), a = nasce ? horaLocal(+nasce) / 24 : 0.22, b = poe ? horaLocal(+poe) / 24 : 0.75, p = (v) => `${(v * 100).toFixed(1)}%`;
      faixa.style.background = `linear-gradient(90deg, #070b1c, #0d1633 ${p(a - 0.055)}, #6d4a6e ${p(a - 0.02)}, #f0a15e ${p(a + 0.012)}, #7db6de ${p(a + 0.07)}, #3f8fd0 ${p((a + b) / 2)}, #7fb4d8 ${p(b - 0.07)}, #f3955a ${p(b - 0.01)}, #6b4470 ${p(b + 0.02)}, #0d1633 ${p(b + 0.055)}, #070b1c)`;
      atualizar(); t = 0;
    },
    quadro(dt) { if ((t -= dt) > 0) return; t = 0.25; por(hora, relogio(amb.hora ?? 0)); if (document.activeElement !== barra || esc.hora == null) barra.value = amb.hora ?? 0; },
  };
}

/* ---------- ajustes ---------- */
/** Uma linha só: guardar, andamento e jogar fora. O download segue mesmo saindo da tela. */
const deposito = { indo: null, f: 0, tem: false, erro: null, pinta() {} };
async function mexerNoDeposito() {
  const d = deposito;
  d.erro = null;
  if (d.indo) return d.indo.abort();
  if (d.tem) { await soltar(); d.tem = false; return d.pinta(); }
  d.indo = new AbortController();
  d.pinta();
  try { await guardar((f) => { d.f = f; d.pinta(); }, d.indo.signal); d.tem = true; } catch (e) { d.erro = { QuotaExceededError: 'Faltou espaço no aparelho.', AbortError: null }[e.name] ?? (e.name === 'AbortError' ? null : 'A internet caiu. Toca de novo que segue de onde parou.'); }
  d.indo = null;
  d.pinta();
}
function semSinal() {
  const d = deposito, sub = el('small'), b = botao('Guardar', 'azul', mexerNoDeposito);
  d.pinta = () => {
    por(b.lastChild, d.indo ? 'Parar' : d.tem ? 'Apagar do aparelho' : 'Guardar');
    por(sub, d.erro ?? (d.indo ? `Guardando, ${Math.floor(d.f * 100)}%` : d.tem ? 'Tudo guardado. Pode jogar no meio do mato.' : `Ocupa ${megas} MB. Sem isso, só abre onde vc já passou.`));
  };
  d.pinta();
  jaGuardou().then((s) => { d.tem = s; d.pinta(); });
  return el('div.ajuste', {}, el('span', {}, 'Litoral inteiro no aparelho', sub), b);
}

export function ajustes(ui) {
  const { prog } = ui, A = prog.ajustes, rola = el('div.colunas');
  const muda = (k, v) => { A[k] = v; prog.salvar(); ui.aplicar(k); };
  const opcoes = (k, lista) => { const g = el('div.opcoes', { role: 'group' }, lista.map(([v, t]) => el('button', { type: 'button', 'aria-pressed': String(A[k] === v), texto: t, onclick: (e) => { muda(k, v); for (const b of g.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); } }))); return g; };
  const chave = (k) => el('button.chavinha', { type: 'button', role: 'switch', 'aria-checked': String(!!A[k]), onclick: (e) => { muda(k, !A[k]); e.currentTarget.setAttribute('aria-checked', String(!!A[k])); } });
  const barra = (k, de, ate, passo = 0.05) => { const i = el('input', { type: 'range', min: de, max: ate, step: passo, value: String(A[k]) }), pinta = () => i.style.setProperty('--v', `${((i.value - de) / (ate - de)) * 100}%`); i.addEventListener('input', () => { muda(k, +i.value); pinta(); }); pinta(); return i; };
  const linha = (nome, controle, sub, alto) => { controle.setAttribute('aria-label', nome); return el(`div.ajuste${alto ? '.alto' : ''}`, {}, el('span', {}, nome, sub && el('small', { texto: sub })), controle); };
  const grupo = (nome, ...ls) => el('section.grupo', {}, el('h2', { texto: nome }), ...ls);
  const raiz = el('div.folha', {}, voltar(ui), el('div.rola', {}, rola));
  return {
    raiz, cobre: true,
    entrar() {
      const placa = el('input.emplaca', { type: 'text', maxlength: 7, value: prog.placa, spellcheck: false, autocomplete: 'off', 'aria-label': 'Placa do carro' });
      placa.addEventListener('input', () => { placa.value = placa.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
      placa.addEventListener('change', () => { prog.d.placa = placa.value || 'FUG0A28'; placa.value = prog.d.placa; prog.salvar(); ui.jogo.carros.chapas.trocar(prog.placa); });
      let certeza = false;
      const apaga = botao('Apagar tudo e recomeçar', 'asfalto', () => { if (!certeza) { certeza = true; por(apaga.lastChild, 'Toca de novo pra apagar mesmo'); setTimeout(() => { certeza = false; por(apaga.lastChild, 'Apagar tudo e recomeçar'); }, 3500); return; } prog.apagar(); location.reload(); });
      rola.replaceChildren(
        grupo('Controle no dedo', linha('Direção', opcoes('direcao', [['volante', 'Volante'], ['setas', 'Setas'], ['inclinar', 'Inclinar']]), null, true), linha('Sensibilidade', barra('sensibilidade', 0.6, 1.6), null, true), linha('Acelerar sozinho', chave('gasSozinho'), 'Vc só vira e freia'), linha('Vibrar', chave('vibrar'))),
        grupo('Ajuda pra dirigir', linha('Rivais', opcoes('dificuldade', Object.entries(DIFICULDADES).map(([k, d]) => [k, d.nome])), 'Brabo paga 35% a mais', true), linha('Linha no asfalto', chave('tracado'), 'Azul vai, branco alivia, vermelho freia'), linha('Câmbio', opcoes('cambio', [['auto', 'Automático'], ['manual', 'Manual']]), ui.jogo.comandos.fonte === 'toque' ? 'No manual aparecem + e − do lado do freio' : 'No manual: E sobe, Q desce', true), linha('ABS', chave('abs'), 'Roda não trava na freada'), linha('Controle de tração', chave('tcs')), linha('Controle de estabilidade', chave('esc')), linha('Dano no carro', chave('dano'), 'Batida forte entorta roda e tira motor'), linha('Contraesterço', barra('ajudaDirecao', 0, 1), 'Segura a traseira por vc', true)),
        grupo('Imagem', linha('Qualidade', opcoes('nivel', [['auto', 'Auto'], ...Object.entries(NIVEIS).map(([k, n]) => [k, n.nome])]), `Agora: ${NIVEIS[ui.jogo.nomeNivel].nome}`, true), linha('Baixar a resolução se engasgar', chave('dinamica')), linha('Quadros por segundo', opcoes('fps', [[30, '30'], [60, '60 ou mais']]), '30 economiza bateria', true), linha('Borrão de velocidade', chave('borrao')), linha('Trânsito', barra('transito', 0, 1), null, true)),
        grupo('Som', linha('Geral', barra('som', 0, 1), null, true), linha('Motor', barra('motor', 0, 1), null, true), linha('Rádio', barra('musica', 0, 1), null, true)),
        grupo('Placa do carro', el('div.ajuste', {}, el('span', {}, 'Padrão Mercosul, 7 letras ou números'), placa)),
        ...(daPraGuardar() ? [grupo('Sem internet', semSinal())] : []),
        grupo('Jogo', el('div.ajuste', {}, el('span', { texto: `${inteiro(prog.d.km)} km rodados, ${prog.d.multas ?? 0} multas, ${inteiro(prog.d.maior)} km/h de recorde` })), el('div.ajuste', {}, el('div.acoes', {}, document.fullscreenEnabled && botao('Tela cheia', 'azul', () => ui.telaCheia(), 'tela'), botao('Créditos', 'azul', () => ui.ir('creditos')))), el('div.ajuste', {}, apaga)));
    },
  };
}

/* ---------- pausa ---------- */
export function pausa(ui) {
  const { jogo } = ui, raiz = el('div.tela');
  return {
    raiz, vitrine: { vel: 0.05, dist: 6.4, sobe: 0.22, alvo: 0.5, lado: -0.3, pe: { alvo: -1.7, dist: 9.4, lado: 0 } },
    entrar() {
      const m = jogo.modo, prova = !!m?.percurso, toca = (r) => r?.[0] ?? 'Desligado', dial = rumo('radio', 'Rádio', toca(ui.som?.tocando()), () => { dial.querySelector('span span').textContent = toca(ui.som?.radio()); }, null, true);
      raiz.replaceChildren(el('div.totem', {}, ...poste(), el('nav.placa.verde.mestra', {}, rumo('frente', 'Continuar', prova ? m.info.nome : m?.destino ? `Rota pra ${m.destino.nome}` : 'Passeio livre', () => ui.continuar()),
        prova && rumo('volta', 'Recomeçar', null, () => ui.correr(m.info.id), null, true), !prova && rumo('mapa', 'Mapa', null, () => ui.ir('explorar'), null, true), rumo('agora', 'Hora e tempo', null, () => ui.ir('ceu'), null, true), dial, rumo('foto', 'Tirar foto', null, () => ui.ir('foto'), null, true), rumo('engrenagem', 'Ajustes', null, () => ui.ir('ajustes'), null, true), rumo('casa', prova ? 'Largar a prova' : 'Encerrar o passeio', null, () => ui.aoMenu(), null, true))));
    },
  };
}

/* ---------- foto ---------- */
export function foto(ui) {
  const raiz = el('div.tela', {}, voltar(ui), el('div.ficha.acoes', { estilo: { width: 'auto', padding: 0, 'flex-direction': 'row' } }, botao('Salvar foto', 'rosa', () => ui.salvarFoto(), 'foto')));
  return { raiz, vitrine: { vel: 0, dist: 6.2, sobe: 0.16, alvo: 0.55, zoom: true, pe: { dist: 8 } }, livre: true };
}

/* ---------- bandeirada ---------- */
export function resultado(ui) {
  const raiz = el('div.quadro-final');
  return {
    raiz,
    entrar(r) {
      const { info } = r, cs = ui.provas.corridas, tem = estrelasDe(ui.prog), prox = cs[cs.findIndex((c) => c.id === info.id) + 1], pode = prox && (prox.pede ?? 0) <= tem && (r.pos <= 3 || r.escapou);
      const titulo = r.preso ? 'Pegaram vc' : r.escapou ? 'Escapou' : null;
      const sub = r.preso ? `Faltavam ${distancia(r.falta)}. Não para o carro com viatura do lado.` : r.escapou ? `${info.nome} em ${cronometro(r.tempo)}` : r.pos <= 3 ? 'Pódio garantido' : 'Do quarto pra trás não tem estrela';
      raiz.replaceChildren(...[
        el(`section.placa.${r.preso ? 'azul' : 'verde'}.fim`, {}, el('p', { texto: info.nome }), el('h2.lugar', {}, titulo ?? `${r.pos}º`, !titulo && el('small', { texto: ' lugar' })), !r.preso && estrelas(r.estrelas, r.novas), el('p', { texto: sub }), !r.preso && el('dl.dados', {}, dado('Tempo', cronometro(r.tempo, 2)), dado('Prêmio', reais(r.premio)), r.melhorVolta && dado('Melhor volta', cronometro(r.melhorVolta, 2))), r.recorde && !r.preso && el('p.alerta', { texto: 'Seu melhor tempo nessa prova' })),
        r.lista && el('section.placa.asfalto.chegada', {}, el('ol.rola', {}, r.lista.map((q, i) => el(q.eu ? 'li.eu' : 'li', {}, el('b', { texto: `${i + 1}º` }), el('span', {}, q.nome, el('small', { texto: CARROS[q.carro]?.nome ?? '' })), el('span', { texto: i ? `+${decimal(q.t - r.lista[0].t)}` : cronometro(q.t, 1) }))))),
        el('div.acoes', {}, pode && botao(`Próxima: ${encurtar(prox.nome)}`, 'rosa', () => ui.correr(prox.id), 'frente'), botao('De novo', pode ? 'verde' : 'rosa', () => ui.correr(info.id), 'volta'), botao('Corridas', 'verde', () => ui.aoMenu('corridas')))].filter(Boolean));
    },
  };
}

/* ---------- créditos ---------- */
export function creditos(ui) {
  const p = (t, ...l) => el('p', {}, el('b', { texto: `${t}: ` }), ...l);
  return { cobre: true, raiz: el('div.folha', {}, voltar(ui), el('div.rola', {}, el('div.creditos', {}, el('h2', { texto: 'Fuga 028', estilo: { 'font-size': '1.8rem', 'margin-bottom': '1rem' } }),
    p('Jogo, motor, física e arte', 'RNCWEB'), p('Ruas, prédios e costa', '© colaboradores do OpenStreetMap (ODbL), Overture Maps, Google e Microsoft Open Buildings'), p('Relevo e foto aérea do Espírito Santo', 'GEOBASES, IEMA e Governo do Estado do Espírito Santo'), p('Relevo do horizonte', 'Copernicus GLO-90 © DLR e Airbus, fornecido pela ESA'), p('Uso do solo', 'ESA WorldCover 2021 (CC BY 4.0)'), p('Municípios', 'IBGE'),
    p('Tempo, ondas e maré', 'Open-Meteo (CC BY 4.0), MET Norway (CC BY 4.0) e Copernicus Marine'), p('Lua', 'NASA, Lunar Reconnaissance Orbiter'), p('Estrelas', 'Yale Bright Star Catalogue'), p('Texturas', 'Poly Haven e ambientCG (CC0)'), p('Letra', 'Overpass, Red Hat (OFL 1.1), parente da letra das placas de estrada'),
    p('Modelos 3D, todos adaptados (CC BY 4.0)', 'Khronos Group (base do Aghá GT), Ezequiel.Bohemio (Moreno RS), Laerte.Hubaleque (Maré), soujagah (Besouro), RoxanneWolf27 (Colibri R), DanielZhabotinsky (Itaúnas 4x4), SimonStrikesBack (Canela V8), B.M.A (Milzinho), razor24 (Tucano e Sertão), own.guest (Busão)'),
    el('p', { texto: 'As marcas, os nomes dos carros e os pilotos são inventados. As ruas não: dirija assim só aqui dentro.' })))) };
}
// RNCWEB
