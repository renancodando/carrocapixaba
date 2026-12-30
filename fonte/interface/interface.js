// O garçom: leva recado do jogo pra tela e da tela pro jogo. Empilha tela, cuida do botão voltar e não deixa nada aberto sem dono. RNCWEB
import { el, ver, reais, cronometro, relogio } from './dom.js';
import { Painel } from './painel.js';
import { Atlas } from './mapa.js';
import * as TELAS from './telas.js';
import { Exploracao } from '../jogo/exploracao.js';
import { CARROS } from '../carros/catalogo.js';

import { vigiar, vivo, caiu, noFundo } from '../jogo/socorro.js';

const respiro = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

export class Interface {
  constructor(jogo, som) {
    Object.assign(this, { jogo, som, prog: jogo.progresso, pilha: [], prontas: new Map(), raiz: document.getElementById('painel') });
    document.documentElement.classList.add('frio');
    this.ab = TELAS.abertura();
    this.raiz.append(this.ab.raiz);
  }

  async iniciar() {
    const { jogo } = this;
    this.ab.abrir('Ligando a chave');
    jogo.em('perdeu', () => {
      const leve = noFundo();
      if (jogo.frio) { caiu(); if (!leve) { location.reload(); return; } }
      this.ab.erro('A placa de vídeo reiniciou', jogo.frio ? 'Faltou memória até no nível Leve. Fecha as outras abas e tenta de novo.' : 'Seu progresso tá salvo. Recarrega que volta.');
    });
    vigiar(() => { caiu(); this.ab.erro('Travou no caminho', `Parou em "${this.passo}", nível ${jogo.nivel.nome}. Tenta de novo que eu abro mais leve.`); });
    // o mapa vem junto com o resto: ninguém repara em 200 KB no meio do carregamento
    const extras = Promise.all([Atlas.abrir(), jogo.provas()]);
    await jogo.iniciar((f, t) => { vivo(); this.passo = t ?? this.passo; this.ab.andar(f * 0.98, t); });
    [this.atlas, this.provas] = await extras;
    this.painel = new Painel(jogo, this.atlas);
    this.raiz.prepend(this.painel.raiz);
    this.raiz.append(this.painel.avisos);
    jogo.carros.contar = () => this.telinha();
    this.ouvir();
    this.abrirSo('menu');
    this.ab.fechar();
    this.passo = 'Esquentando a cidade';
    jogo.aquecer(() => jogo.estado === 'menu');
  }

  /** O que aparece na multimídia do carro: hora, tempo e rádio de verdade, nada de tela pintada. */
  telinha() {
    const { jogo, som } = this, { amb } = jogo, v = amb.clima.v, fora = v.chuva > 12 ? 'Temporal' : v.chuva > 0.3 ? 'Chuva' : v.visib < 1500 ? 'Neblina' : v.baixa > 0.8 ? 'Nublado' : v.baixa + v.media * 0.5 > 0.35 ? 'Nuvens' : amb.est.noite > 0.5 ? 'Céu limpo' : 'Sol';
    return { relogio: relogio(amb.hora ?? 12), temp: v.temp, ceu: fora, radio: som?.tocando()?.[0], lugar: this.painel.bairro.textContent, km: jogo.progresso.d.km };
  }

  ouvir() {
    const { jogo, painel, som } = this, em = (n, f) => jogo.em(n, f);
    em('quadro', (dt) => this.quadro(dt));
    em('quente', () => document.documentElement.classList.remove('frio'));
    addEventListener('resize', () => this.arrumar());
    em('pedirPausa', () => this.pausar());
    em('escondeu', () => { if (jogo.estado === 'dirigindo' && !jogo.modo?.acabou) this.pausar(); som?.calar(); });
    em('mapa', () => { if (jogo.modo?.tipo === 'passeio') { jogo.pausar(); this.ir('explorar'); } });
    em('foto', () => { jogo.pausar(); this.ir('foto'); });
    em('radio', () => { const r = som?.radio(); painel.aviso(r ? r[0] : 'Rádio desligado', 'azul', { sub: r?.[1], icone: 'som' }); });
    em('sinal', (s) => { painel.semaforo(s); som?.tocar(s === 2 ? 'verde' : 'sinal'); });
    em('volta', (v) => painel.aviso(`Volta ${v.n - 1} em ${cronometro(v.t, 2)}`, 'azul', { sub: v.melhor && v.n > 2 ? 'Sua melhor até aqui' : null }));
    em('aviso', (a) => { painel.aviso(a.texto, 'amarelo'); som?.tocar('aviso'); });
    em('ganhou', (g) => { painel.dinheiro(g.v, g.motivo); som?.tocar('dinheiro'); });
    em('lugar', (q) => { painel.aviso(q.lugar.nome, 'marrom', { sub: `Lugar ${q.achados} de ${q.total}, + ${reais(q.premio)}`, icone: 'alvo', ms: 4600 }); som?.tocar('lugar'); });
    em('concha', (q) => { painel.aviso(q.tudo ? 'Todas as conchas!' : `Concha ${q.achadas} de ${q.total}`, 'rosa', { sub: `+ ${reais(q.premio)}`, icone: 'concha' }); som?.tocar('concha'); });
    em('radar', (r) => { if (!r.multa) return; painel.piscar(); painel.aviso(`${Math.round(r.kmh)} km/h numa de ${r.limite}`, 'multa', { sub: `Multa ${r.multa.tipo}: ${reais(r.valor)}`, ms: 4600 }); som?.tocar('radar'); });
    em('evento', (e) => { if (e.t === 'furou' && e.carro === jogo.jogador) painel.aviso(['Pneu furado', 'Dois pneus furados', 'Três pneus furados', 'Os quatro pneus furados'][jogo.jogador.rodas.filter((w) => w.furado).length - 1] ?? 'Pneu furado', 'amarelo', { chave: 'pneu', sub: jogo.comandos.fonte === 'toque' ? 'Toca em voltar pra trocar' : 'Aperta R pra trocar', ms: 5200 }); });
    em('divisa', () => painel.aviso('Acabou o mapa', 'amarelo', { sub: 'Daqui pra dentro é só mato. O litoral fica pra trás.', ms: 4600 }));
    em('chegou', (d) => { painel.aviso(`Chegou: ${d.nome}`, 'azul', { icone: 'alvo' }); som?.tocar('lugar'); });
    em('rota', (r) => painel.mm?.tracar(r));
    em('voltou', () => som?.tocar('volta'));
    em('terminou', (r) => this.bandeirada(r));
    em('evento', (e) => som?.evento(e));
    jogo.comandos.aoTrocar = (f) => painel.fonte(f);
    const acorda = () => { som?.ligar(); if (jogo.comandos.fonte === 'toque' && !this.pediuTela) { this.pediuTela = true; this.telaCheia(true); } };
    addEventListener('pointerup', acorda);
    addEventListener('keydown', (e) => { acorda(); if (e.key === 'Escape' && this.pilha.length) { e.preventDefault(); this.voltar(); } });
    // botão voltar do Android: uma entrada de sobra no histórico segura a saída
    history.pushState({ jogo: 1 }, '');
    addEventListener('popstate', () => { const raiz = this.pilha.length === 1 && this.topo.nome === 'menu'; if (raiz) return; history.pushState({ jogo: 1 }, ''); if (this.pilha.length) this.voltar(); else this.pausar(); });
    this.arrasto();
  }

  /** Dedo ou mouse na imagem gira a câmera; dois dedos ou a rodinha dão zoom na foto. */
  arrasto() {
    const { jogo } = this, tela = jogo.tela, dedos = new Map();
    const zoom = (k) => { const v = jogo.vitrine; if (v?.zoom) v.dist = Math.min(14, Math.max(3.4, v.dist * k)); };
    tela.addEventListener('pointerdown', (e) => { tela.setPointerCapture(e.pointerId); dedos.set(e.pointerId, [e.clientX, e.clientY]); });
    tela.addEventListener('pointermove', (e) => {
      const a = dedos.get(e.pointerId);
      if (!a) return;
      const dx = e.clientX - a[0], dy = e.clientY - a[1], k = 3.2 / Math.min(innerWidth, innerHeight);
      if (dedos.size > 1) { const o = [...dedos].find(([i]) => i !== e.pointerId)[1]; zoom(Math.hypot(a[0] - o[0], a[1] - o[1]) / Math.max(1, Math.hypot(e.clientX - o[0], e.clientY - o[1]))); } else if (jogo.vitrine) jogo.camera.arrastar(-dx * k * 0.13, dy * k * 0.1); else jogo.camera.arrastar(-dx * k, dy * k * 0.5);
      dedos.set(e.pointerId, [e.clientX, e.clientY]);
    });
    for (const t of ['pointerup', 'pointercancel']) tela.addEventListener(t, (e) => dedos.delete(e.pointerId));
    tela.addEventListener('wheel', (e) => zoom(Math.exp(e.deltaY * 0.001)), { passive: true });
  }

  /* ---------- pilha de telas ---------- */
  get topo() { return this.pilha.at(-1); }
  pega(nome) { if (!this.prontas.has(nome)) { const t = TELAS[nome](this); t.nome = nome; ver(t.raiz, false); this.raiz.insertBefore(t.raiz, this.ab.raiz); this.prontas.set(nome, t); } return this.prontas.get(nome); }

  ir(nome, op) {
    const t = this.pega(nome);
    if (this.topo && !t.janela) ver(this.topo.raiz, false);
    this.painel.mostrar(false);
    this.pilha.push(t);
    ver(t.raiz, true);
    t.entrar?.(op);
    this.arrumar();
    this.som?.tocar('toque');
    if (this.jogo.comandos.fonte !== 'toque') t.raiz.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  }
  voltar() {
    const t = this.topo;
    if (!t || (this.pilha.length === 1 && t.nome === 'menu') || t.nome === 'resultado') return;
    this.pilha.pop();
    ver(t.raiz, false);
    t.sair?.();
    this.som?.tocar('toque');
    if (this.recarregar && t.nome === 'ajustes' && !this.jogo.modo) { location.reload(); return; }
    if (this.topo) { ver(this.topo.raiz, true); if (!t.janela) this.topo.entrar?.(); this.arrumar(); } else this.continuar();
  }
  fecharTudo() { for (const t of this.pilha.splice(0).reverse()) { ver(t.raiz, false); t.sair?.(); } this.arrumar(); }
  abrirSo(nome, op) { this.fecharTudo(); this.ir(nome, op); }

  arrumar() {
    const { jogo } = this, t = [...this.pilha].reverse().find((q) => !q.janela), v = t?.vitrine;
    jogo.coberto = !!this.topo?.cobre;
    const pe = innerHeight > innerWidth;
    jogo.vitrine = v ? { ...v, ...(pe ? v.pe : null) } : t ? { vel: 0.05, dist: 7, sobe: 0.25, alvo: 0.5 } : null;
    if (jogo.vitrine) { jogo.camera.orbS = jogo.vitrine.sobe; jogo.vitrine.vao = pe || !t.vitrine ? null : this.vao(t.raiz); }
  }

  /** Pedaço da largura que a placa deixou livre. O carro tem que caber ali: com deslocamento chutado, em tela pequena ele ia parar atrás da placa. */
  vao(raiz) {
    const p = raiz.querySelector('.totem, .ficha:not(.acoes)');
    if (!p) return null;
    const e = p.offsetLeft / innerWidth, d = e + p.offsetWidth / innerWidth, seta = raiz.matches('.garagem') ? 0.06 : 0; // as setas de trocar de carro comem as pontas
    return e + d < 1 ? [d + seta, 1 - seta] : [seta, e - seta];
  }

  quadro(dt) {
    const { jogo, painel } = this;
    if (jogo.estado === 'dirigindo' && !this.pilha.length) painel.quadro(dt);
    for (const t of this.pilha) if (!t.raiz.hidden) t.quadro?.(dt);
    this.som?.quadro(dt);
  }

  /* ---------- ações ---------- */
  async carregar(texto, fn) {
    this.fecharTudo();
    this.painel.sair();
    this.ab.abrir(texto);
    this.jogo.coberto = false;
    this.som?.calar();
    await respiro();
    try { await fn((f) => this.ab.andar(f)); this.ab.fechar(); return true; } catch (e) {
      console.error(e);
      this.jogo.aoMenu();
      this.abrirSo('menu');
      this.ab.fechar();
      this.som?.voltar();
      this.painel.aviso('Não carregou', 'amarelo', { sub: navigator.onLine === false ? 'Sem internet. Esse pedaço do mapa ainda não tá no aparelho.' : 'O mapa não chegou inteiro. Tenta de novo.', ms: 6000 });
      return false;
    }
  }

  async correr(id) {
    const { jogo } = this, c = this.provas.corridas.find((q) => q.id === id);
    if (await this.carregar(c.nome, (f) => jogo.correr(id, f))) this.dirigir();
  }
  async passear(lugar) {
    const { jogo } = this, m = new Exploracao(jogo, this.atlas);
    if (await this.carregar(lugar ? `Indo pra ${lugar.nome}` : 'Dando partida', (f) => jogo.partir(m, f, lugar))) this.dirigir();
  }
  rota(l) { this.jogo.modo.irPara({ nome: l.nome, x: l.x, z: l.z }); if (!this.jogo.modo.grossa) this.painel.aviso('Sem estrada até lá', 'amarelo', { sub: 'O mapa não liga os dois pedaços. Dá pra ir direto.', ms: 4200 }); this.continuar(); }
  rotaNoMapa() { const m = this.jogo.modo, g = m?.grossa; if (!g) return null; const t = new Path2D(); g.forEach((p, i) => t[i ? 'lineTo' : 'moveTo'](p[0], p[1])); return t; }

  dirigir() {
    const { jogo, painel, prog } = this;
    jogo.vitrine = null;
    painel.entrar(jogo.modo);
    this.acordado(true);
    this.som?.voltar(); // sem isso a largada saía muda até a pessoa tirar o dedo do pedal, e no controle nem voltava
    if (jogo.comandos.fonte === 'toque' && prog.ajustes.direcao === 'inclinar') jogo.comandos.centrar();
    if (!prog.d.tutorial) this.ensinar();
  }

  /** Só na primeira vez, e some sozinho. Tutorial que trava o jogo ninguém lê. */
  ensinar() {
    this.prog.d.tutorial = true;
    this.prog.salvar();
    if (this.jogo.comandos.fonte !== 'toque') { this.painel.aviso('Setas ou WASD pra dirigir', 'azul', { sub: 'Espaço puxa o freio de mão, C troca a câmera, R volta pra pista', ms: 8000 }); return; }
    const e = el('div.dedinho.e', { texto: 'Arrasta o dedo aqui pra virar' }), d = el('div.dedinho.d', { texto: 'Aqui acelera e freia. Freio parado vira ré' });
    this.painel.raiz.append(e, d);
    setTimeout(() => { e.remove(); d.remove(); }, 6500);
  }

  pausar() { if (this.jogo.estado !== 'dirigindo' || this.pilha.length) return; this.jogo.pausar(); this.acordado(false); this.som?.calar(); this.ir('pausa'); }
  continuar() { this.fecharTudo(); this.jogo.vitrine = null; this.painel.mostrar(true); this.acordado(true); this.som?.voltar(); this.jogo.pausar(false); }
  aoMenu(tela) {
    clearTimeout(this.tFim);
    this.fecharTudo();
    this.painel.sair();
    this.acordado(false);
    this.jogo.aoMenu();
    this.som?.voltar();
    this.ir('menu');
    if (tela) this.ir(tela);
  }

  bandeirada(r) {
    this.som?.tocar(r.preso ? 'perdeu' : r.pos <= 3 ? 'venceu' : 'fim');
    this.painel.toque.soltar();
    this.painel.aviso(r.preso ? 'Cercado' : r.escapou ? 'Escapou!' : `${r.pos}º lugar`, r.preso ? 'amarelo' : 'verde', { ms: 2200 });
    this.tFim = setTimeout(() => { this.painel.sair(); this.abrirSo('resultado', r); }, 2600);
  }

  aplicar(k) {
    const { jogo, prog, som } = this, A = prog.ajustes, c = jogo.jogador;
    if (k === 'nivel') { this.recarregar = true; this.painel.aviso(jogo.modo ? 'Vale na próxima vez que abrir' : 'Aplico quando vc sair daqui', 'azul', { ms: 2600 }); }
    if (k === 'borrao') jogo.rend.obturador = A.borrao ? 0.5 : 0;
    if (k === 'transito' && jogo.modo?.tipo !== 'corrida' && jogo.modo?.tipo !== 'fuga') jogo.transito.densidade = A.transito;
    if (['cambio', 'abs', 'tcs', 'esc', 'dano', 'ajudaDirecao'].includes(k)) Object.assign(c.ajudas, prog.ajudas());
    if (['direcao', 'gasSozinho', 'sensibilidade', 'cambio'].includes(k)) this.painel.toque.ajustar(A);
    if (k === 'direcao' && A.direcao === 'inclinar') jogo.comandos.pedirGiro().then((ok) => { if (!ok) this.painel.aviso('Sem acesso ao giroscópio', 'amarelo', { sub: 'Libera nas permissões do navegador' }); else jogo.comandos.centrar(); });
    if (k === 'tracado' && jogo.modo?.percurso) jogo.pista.ligada = A.tracado;
    if (['som', 'motor', 'musica'].includes(k)) som?.volumes();
  }

  telaCheia(quieto) {
    if (!document.fullscreenEnabled) return;
    if (document.fullscreenElement) { if (!quieto) document.exitFullscreen(); return; }
    document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  }
  async acordado(sim) { try { if (sim) this.trava ??= await navigator.wakeLock?.request('screen'); else { await this.trava?.release(); this.trava = null; } } catch { /* sem wake lock a tela apaga, paciência */ } }

  /** Foto do quadro atual com o carimbo de onde e qdo. */
  async salvarFoto() {
    const { jogo, atlas } = this, t = jogo.tela;
    jogo.quadro(0.0001);
    const c = document.createElement('canvas'), k = c.getContext('2d');
    c.width = t.width; c.height = t.height;
    k.drawImage(t, 0, 0);
    const u = Math.min(c.width, c.height) / 100, p = jogo.jogador.p, o = atlas.onde(p[0], p[2]), h = jogo.amb.hora ?? 0, texto = `${o.bairro ? `${o.bairro}, ` : ''}${o.cidade}, ${String(Math.floor(h)).padStart(2, '0')}h${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
    k.font = `900 ${u * 5}px Overpass, sans-serif`; k.fillStyle = '#f7f8f5'; k.shadowColor = 'rgb(0 0 0 / .6)'; k.shadowBlur = u * 1.4;
    k.fillText('Fuga 028', u * 4, c.height - u * 8.4);
    k.font = `600 ${u * 3}px Overpass, sans-serif`;
    k.fillText(`${CARROS[jogo.id].nome}. ${texto}`, u * 4, c.height - u * 4.2);
    this.painel.piscar();
    this.som?.tocar('foto');
    const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.93)), arq = new File([b], `fuga028-${Date.now()}.jpg`, { type: 'image/jpeg' });
    if (jogo.comandos.fonte === 'toque' && navigator.canShare?.({ files: [arq] })) { await navigator.share({ files: [arq] }).catch(() => {}); return; }
    const a = el('a', { href: URL.createObjectURL(b), download: arq.name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
}
