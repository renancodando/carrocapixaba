// O maestro. Junta mundo, céu, física, carros e o modo que tiver rolando. RNCWEB
import { Renderizador } from '../motor/renderizador.js';
import { NIVEIS, sugerirNivel } from '../motor/qualidade.js';
import { compilarTudo, estreia } from '../motor/gl.js';
import { Ceu } from '../ceu/ceu.js';
import { Mundo } from '../mundo/mundo.js';
import { Rede } from '../mundo/rede.js';
import Vegetacao from '../mundo/vegetacao.js';
import Mar from '../mundo/mar.js';
import Grama from '../mundo/grama.js';
import Fachadas from '../mundo/fachadas.js';
import Objetos from '../mundo/objetos.js';
import Gente from '../mundo/gente.js';
import Gado from '../mundo/gado.js';
import Aves from '../mundo/aves.js';
import Pista from '../mundo/pista.js';
import Efeitos from '../mundo/efeitos.js';
import Distante from '../mundo/distante.js';
import Marcos from '../mundo/marcos.js';
import Carros from '../carros/desenhista.js';
import { Boneco } from '../carros/boneco.js';
import { CARROS, fichaDe } from '../carros/catalogo.js';
import { Carro, PASSO } from '../fisica/carro.js';
import { paredes, lataria, carros as baterCarros } from '../fisica/batida.js';
import { deitar, qGirar, saturar, limitar, suavizar } from '../base/matematica.js';
import { deUtm } from '../base/geo.js';
import { adiantar, baixarJson } from '../base/baixar.js';
import { pacotesDe } from '../mundo/materiais.js';
import { Ambiente } from './ambiente.js';
import { CameraJogo } from './camera.js';
import { Transito } from './transito.js';
import { INICIO } from './lugares.js';
import { novaProva } from './corrida.js';
import { escolher, vivo, abriu } from './socorro.js';

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

export class Jogo {
  constructor(tela, progresso, comandos) {
    Object.assign(this, { tela, progresso, comandos, estado: 'abrindo', modo: null, outros: [], ouvintes: {} });
    this.rend = new Renderizador(tela);
    this.definirNivel(progresso.ajustes.nivel);
    this.vaga = 0;
    this.quadros = 0;
    this.frio = true;
    tela.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.avisar('perdeu'); });
    addEventListener('resize', () => this.rend.redimensionar());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.avisar('escondeu'); this.ultimo = null; });
  }

  em(nome, fn) { (this.ouvintes[nome] ??= []).push(fn); }
  avisar(nome, dado) { for (const f of this.ouvintes[nome] ?? []) f(dado); }

  definirNivel(n) {
    this.nomeNivel = escolher(n ?? 'auto', n && n !== 'auto' ? n : sugerirNivel());
    this.nivel = { ...NIVEIS[this.nomeNivel] };
    this.rend.obturador = this.progresso.ajustes.borrao === false ? 0 : 0.5;
    this.rend.configurar(this.nivel);
  }

  async iniciar(andar) {
    const [x, z] = deUtm(...INICIO.utm), base = '', carro = this.progresso.carro, t0 = performance.now();
    adiantar('ceu/estrelas.bin', 'ceu/lua.webp', 'mapa/indice.json', ...pacotesDe(this.nivel), `modelos/carros/${carro}_rua.bin`, `modelos/carros/${carro}.bin`, 'mapa/distante.bin', 'mapa/silhueta.bin', 'mapa/longe/regioes.json', 'mapa/abrigo.bin', 'mapa/marcos.json', 'modelos/gado.bin');
    this.ceu = new Ceu(this.nivel);
    this.mundo = new Mundo(this.nivel);
    this.rede = new Rede(this.mundo);
    this.amb = new Ambiente(x, z);
    // boletim do tempo e montagem de Vila Velha correm por fora, enquanto a placa de vídeo compila
    const boletim = this.amb.clima.atualizar(Date.now(), ...this.amb.geo).catch(() => {});
    this.mundo.abrir(base, x, z).catch(() => {});
    this.camera = new CameraJogo(this.rend.cam, this.mundo, this.progresso.ajustes.camera);
    const [fachadas, veg, distante, mar, marcos, grama, objetos, gente, gado, aves, pista, efeitos, carros] = [Fachadas, Vegetacao, Distante, Mar, Marcos, Grama, Objetos, Gente, Gado, Aves, Pista, Efeitos, Carros].map((C) => new C(this.mundo, this.nivel, this.rend));
    Object.assign(this, { objetos, gente, gado, aves, pista, efeitos, carros });
    carros.ceu = this.ceu;
    this.mundo.camadas = [fachadas, veg, distante, marcos, mar, ...(this.nivel.grama ? [grama] : []), objetos, gente, gado, aves, pista, efeitos, carros];
    this.mundo.ouvintes = [this.rede, ...this.mundo.camadas];
    this.transito = new Transito(this);
    andar(0.04, 'Ligando a chave');
    await this.ceu.carregar();
    await compilarTudo((f) => andar(0.05 + 0.3 * f, 'Aquecendo a placa de vídeo'));
    await this.mundo.iniciar(base);
    andar(0.4, 'Pintando o asfalto');
    await Promise.all(this.mundo.camadas.map((c) => c.carregar?.(base)));
    await compilarTudo();
    andar(0.52, 'Estacionando os carros');
    this.rend.redimensionar();
    await this.escalar(carro);
    await this.levar(x, z, INICIO.giro, (f) => andar(0.6 + 0.4 * f, 'Montando Vila Velha'));
    this.amb.quadro(0.016, this.rend.cam.pos, this.mundo, [0, 0, -1]);
    this.boletim = Promise.race([espera(Math.max(400, 4000 - performance.now() + t0)), boletim]);
    andar(1, 'Pronto');
    this.estado = 'menu';
    this.pronto = true;
    this.carros.trazerRua().catch((e) => console.warn('carros da rua', e.message));
    this.gente.trazer().catch((e) => console.warn('gente', e.message));
    requestAnimationFrame((t) => this.laco(t));
  }

  /**
   * A placa só monta o programa de verdade no primeiro desenho dele. Com a cidade inteira estreando no msm quadro, o menu abria e ficava
   * surdo por segundos. Aqui vai de pouquinho por trás da placa do menu: céu, mata, um programa de cada vez. O que faltar quando a pessoa
   * escolher o lugar vai na viagem.
   */
  async aquecer(vale = () => true, andar) {
    await this.fogo;
    if (this.frio) await (this.fogo = this.estrear(vale, andar).catch((e) => { console.warn('aquecer', e.message); this.esquentou(); }));
  }

  esquentou() { this.frio = false; abriu(); this.avisar('quente'); }

  async estrear(vale, andar = () => {}) {
    const { rend, mundo } = this, { cam } = rend, ja = this.boletim ? 0.4 : 0;
    let k = 0;
    // no menu espera a placa a cada passo, senão o dedo não responde. na viagem ninguém toca em nada: vai de quatro em quatro
    const folga = () => (vivo(), this.estado === 'menu' || ++k % 4 === 0 ? rend.alcancar() : espera(0));
    this.acc = 0;
    if (this.boletim) {
      await this.boletim;
      cam.frente = [0, 0.05, -1];
      await this.ceu.aquecer(rend.quadro, this.amb.quadro(0.016, cam.pos, mundo, cam.frente), (f) => andar(ja * f), folga);
      this.boletim = null;
    }
    for (let n = 0, cabe = 1, quieto = 0; quieto < 4 && n < 240; n++) {
      if (!vale()) return;
      const { vitrine, filmar } = this, t = performance.now(), a = n * 1.5708; // olha pros quatro lados, senão o que tava nas costas engasga na primeira curva
      this.vitrine = null;
      this.filmar = (_, { pos }) => { cam.pos = [pos[0] - Math.sin(a) * 6, pos[1] + 2.2, pos[2] - Math.cos(a) * 6]; cam.frente = [Math.sin(a), -0.08, Math.cos(a)]; };
      Object.assign(estreia, { so: true, cabe });
      try { this.quadro(0.001); } finally {
        quieto = estreia.cabe < cabe || mundo.camadas.some((k) => k.forno) ? 0 : quieto + 1;
        Object.assign(estreia, { so: false, cabe: 1 });
        Object.assign(this, { vitrine, filmar });
      }
      await folga();
      andar(1 - (1 - ja) * 0.94 ** n);
      cabe = performance.now() - t < 12 ? Math.min(cabe * 2, 8) : 1; // placa boa leva de lote
    }
    if (!vale()) return;
    // céu e acabamento estreiam no primeiro quadro inteiro
    cam.posAnt = null;
    this.quadro(0.001);
    await rend.alcancar();
    this.esquentou();
  }

  /* ---------- quem tá na pista ---------- */
  todos() { return [this.jogador, ...this.outros, ...this.transito.l]; }

  criar(id, visual = {}, extra = {}) {
    const meta = this.carros.garagem.pega(id).meta, c = Object.assign(new Carro(fichaDe(id), meta), extra), b = new Boneco(c, id, visual);
    c.boneco = b;
    return c;
  }

  /** Troca o carro do jogador. */
  async escalar(id, cor) {
    await this.carros.garagem.completo(id);
    const g = this.progresso.garagem(id), k = CARROS[id].cores[cor ?? g.cor] ?? CARROS[id].cores[0], antes = this.jogador;
    const c = this.criar(id, { cor: k[1], cor2: k[2], chapa: 0, taa: 1 });
    c.boneco.heroi = true;
    Object.assign(c.ajudas, this.progresso.ajudas());
    this.id = id;
    this.jogador = c;
    this.carros.heroi = c.boneco;
    this.carros.chapas.trocar(this.progresso.placa);
    if (antes) { const o = antes.origem(); this.pousar(c, o[0], o[2], Math.atan2(antes.Z[0], antes.Z[2]), 0, o[1] + 2); }
    this.avisar('carro', c);
    return c;
  }

  pintar(cor) { const k = CARROS[this.id].cores[cor]; if (k) this.jogador.boneco.tinta = new Boneco(this.jogador, this.id, { cor: k[1], cor2: k[2] }).tinta; }

  pousar(c, x, z, giro, v = 0, teto = 1e4) {
    const s = {};
    this.mundo.chao(x, z, teto, s);
    c.por(x, (s.y ?? 0) + 0.01, z, deitar(giro, s.nx ?? 0, s.ny ?? 1, s.nz ?? 0), v);
    c.boneco?.guardar();
    if (c.boneco) c.boneco.antes = null;
    if (c === this.jogador) this.carros.abrirVaga(x, z);
  }

  /** Viagem: carrega o lugar e larga o carro na rua mais perto. */
  async levar(x, z, giro = 0, andar) {
    const cam = this.rend.cam;
    cam.pos = [x, 60, z];
    this.mundo.vel = null;
    this.outros.length = 0;
    if (this.pronto) this.gente.trazer().catch(() => {}); // a rede deixou o povo pra trás na abertura? cada viagem é uma carona nova
    this.transito.limpar();
    this.gente.limpar();
    if (this.estado !== 'abrindo') await this.carros.trazerRua();
    await this.mundo.encher(cam, this.nivel.raio > 2 ? 900 : 700, andar);
    const r = this.rede.renascer(x, z, giro);
    this.pousar(this.jogador, r?.x ?? x, r?.z ?? z, r?.giro ?? giro, 0, r && !Number.isNaN(r.y) ? r.y + 2 : 1e4);
    this.camera.y = null;
    cam.posAnt = null;
    this.efeitos.limpar();
    return !!r;
  }

  /** Capotou, caiu no mar, entalou na pedra: volta pra rua mais perto. */
  voltar(recuo = 6) {
    const c = this.jogador, o = c.origem(), g = Math.atan2(c.Z[0], c.Z[2]), r = this.modo?.renascer?.() ?? this.rede.renascer(o[0], o[2], g, { recuo });
    if (!r) return;
    const km = c.km;
    this.pousar(c, r.x, r.z, r.giro, r.v0 ?? 0, Number.isNaN(r.y ?? NaN) ? 1e4 : r.y + 2);
    c.km = km;
    this.camera.y = null;
    this.avisar('voltou');
  }

  /* ---------- modos ---------- */
  comecar(modo) {
    this.modo?.fim?.();
    this.modo = modo;
    this.estado = 'dirigindo';
    this.comandos.soltar();
    this.comandos.ativo = true;
    this.camera.y = null;
    this.acc = 0;
    this.objetos.arrumar();
    modo?.comecar?.();
    this.avisar('modo', modo);
  }
  /** Lista das corridas (json leve, só o cabeçalho de cada uma). */
  async provas() { return (this.listaProvas ??= await baixarJson('mapa/corridas.json')); }
  async correr(id, andar) {
    const info = (await this.provas()).corridas.find((c) => c.id === id);
    return this.partir(novaProva(this, info), andar);
  }
  /** Prova, viagem ou sair de onde tá: monta o lugar, termina de esquentar a placa e só então solta o carro. */
  async partir(modo, andar, ...onde) {
    this.modo?.fim?.();
    this.modo = null;
    this.estado = 'carregando';
    this.comandos.ativo = false;
    const { frio } = this, ate = frio ? 0.6 : 1;
    await modo.preparar((f) => andar(f * ate), ...onde);
    if (frio) await this.aquecer(undefined, (f) => andar(ate + (1 - ate) * f));
    this.comecar(modo);
    return modo;
  }

  pausar(sim = true) {
    if (sim && this.estado === 'dirigindo') { this.estado = 'pausa'; this.avisar('pausa', true); } else if (!sim && this.estado === 'pausa') { this.estado = 'dirigindo'; this.ultimo = null; this.comandos.soltar(); this.avisar('pausa', false); }
  }
  aoMenu() {
    this.modo?.fim?.();
    this.modo = null;
    this.outros.length = 0;
    this.estado = 'menu';
    this.comandos.ativo = false;
    this.comandos.soltar();
    const c = this.jogador;
    Object.assign(c.cmd, { acel: 0, freio: 0, est: 0, mao: 1, nitro: 0 });
    if (c.vel > 1 || c.Y[1] < 0.8) this.voltar(0);
    this.avisar('modo', null);
    this.aquecer(() => this.estado === 'menu');
  }

  /* ---------- laço ---------- */
  laco(t) {
    requestAnimationFrame((q) => this.laco(q));
    if (this.ultimo == null) { this.ultimo = t; return; }
    const ms = t - this.ultimo;
    // limitador: 30 fps cravado gasta metade da bateria, tem gente que prefere
    if (this.progresso.ajustes.fps === 30 && ms < 31) return;
    this.ultimo = t;
    const dt = limitar(ms / 1000, 0.001, 0.1);
    // mapa ou ajuste tampando tudo: pra que desenhar cidade que ninguém vê? e na viagem é obrigatório parar: a câmera grudada no carro
    // velho mandava descarregar a cidade nova antes dela chegar, e Piúma nunca abria
    if (document.hidden || this.coberto || this.estado === 'carregando') return;
    if (this.frio) { this.avisar('quadro', dt); return; } // cidade esquentando: só o relógio do menu anda
    estreia.cabe = 1; // programa novo no meio da pista: um por quadro, que ninguém percebe
    this.quadro(dt);
    if (this.progresso.ajustes.dinamica !== false) { const e = this.rend.dinamica.medir(ms, dt); if (e) this.rend.redimensionar(); }
  }

  quadro(dt) {
    const c = this.jogador, { rend, mundo, amb, comandos } = this, cam = rend.cam;
    this.quadros++;
    if (this.estado === 'dirigindo') {
      comandos.quadro(dt, c);
      this.atalhos();
      this.modo?.antes?.(dt);
      this.fisica(dt);
      this.modo?.quadro?.(dt);
      const corpos = [c, ...this.outros], solto = (o, k, f) => {
        this.avisar('evento', { t: 'solto', que: o.tipo, carro: k, f, p: [o.x, o.y, o.z] });
        if (k === c && o.f.prende) { this.camera.sacudir(saturar(f / 40) * o.f.prende / 150); comandos.tremer(f / 18, f / 25, 70); }
      };
      this.pista.derrubar(corpos, dt, solto);
      this.objetos.derrubar(corpos, dt, solto);
      if (c.tombado > 2.2 || c.afogado > 3 || c.p[1] < amb.ar.mar - 25) this.voltar();
    } else if (this.estado === 'menu') { c.cmd.mao = 1; c.cmd.acel = 0; this.fisica(Math.min(dt, 0.034)); }
    const f = this.estado === 'pausa' ? 1 : this.acc / PASSO, est = amb.est, info = { acesas: amb.acesas ?? 0, tempo: est.tempo ?? 0, chuva: amb.clima.v.chuva };
    if (this.estado !== 'pausa') {
      c.boneco.atualizar(f, dt, info);
      for (const o of this.outros) o.boneco.atualizar(f, dt, info);
      this.transito.vestir(f, dt, info);
    }
    const quer = this.camera.vista === 'dentro' && !this.vitrine && !this.filmar, banco = (quer && this.carros.garagem.pega(c.boneco.m)?.dentro) || null;
    if (quer && !banco) this.carros.sentar(c.boneco.m).catch(() => { this.camera.vista = 'capo'; });
    c.boneco.dentro = banco;
    // sentado no banco, faísca e caco que cairiam no colo do motorista somem
    this.efeitos.cabine = banco ? (g) => { const [x, y, z] = c.boneco.pos, a = g.x - x, h = g.y - y, b = g.z - z; return h > 0 && h < c.meta.alt && Math.abs(a * c.X[0] + b * c.X[2]) < c.meta.larg / 2 && Math.abs(a * c.Z[0] + b * c.Z[2]) < c.meta.compr / 2; } : null;
    const pose = { pos: c.boneco.pos, q: c.boneco.q, compr: c.meta.compr, alt: c.meta.alt, banco: banco && { olho: banco.meta.olho, cabine: this.carros.cabine } };
    if (this.vitrine) this.camera.orbitar(pose, dt, this.vitrine); else if (this.filmar) this.filmar(dt, pose); else this.camera.seguir(pose, c, this.estado === 'pausa' ? 1e-3 : dt, { atras: comandos.atras, olhar: comandos.olhar });
    c.boneco.oculto = !this.vitrine && !this.filmar && (this.camera.vista === 'parachoque');
    mundo.vel = c.vel > 3 ? c.v : null;
    const e = amb.quadro(dt, cam.pos, mundo, cam.frente);
    this.carros.moveis = [...this.outros.map((o) => o.boneco), ...this.transito.visiveis];
    Object.assign(this.efeitos, { carros: this.estado === 'dirigindo' ? [c, ...this.outros.filter((o) => !o.dormindo)] : [], agua: amb.clima.molhado, vento: amb.ar.vento });
    if (this.estado !== 'pausa') {
      const vida = { cam, corpos: [c, ...this.outros], jogador: c, rede: this.rede, hora: amb.hora ?? 12, chuva: amb.clima.v.chuva, mar: amb.ar.mar, sol: e.astros.sol.el, percurso: this.modo?.percurso ?? null, buzina: this.estado === 'dirigindo' && comandos.buzina };
      this.gente.passo(Math.min(dt, 0.1), vida);
      this.gado.passo(Math.min(dt, 0.1), vida);
      this.aves.passo(Math.min(dt, 0.1), vida);
    }
    mundo.quadro(cam, dt, this.estado === 'menu' ? 6 : 2.2);
    for (const k of mundo.camadas) k.quadro?.(cam, dt, e, this.ceu);
    rend.lente = saturar(amb.clima.v.chuva / 6) * (this.vitrine ? 0.3 : banco ? 0 : 1);
    rend.abrigo = banco ? 1.7 : 0;
    amb.chover(rend, this.ceu, mundo, this.estado === 'pausa' ? 0 : dt);
    rend.preto = this.apagado ?? 0;
    const L = c.boneco, F = qGirar(L.q, [0, -0.028, 1]), [me, md] = L.caolho, n = qGirar(L.q, [(md - me) * (c.meta.farol?.[0] ?? 0.6), c.meta.farol?.[1] ?? 0.65, c.meta.compr / 2 + 0.05]); // farol quebrado de um lado: a luz que sobra sai do outro
    const farol = { p: [L.pos[0] + n[0], L.pos[1] + n[1], L.pos[2] + n[2]], d: F, forca: 1.9 * L.farol * (1 - (me + md) / 2) * saturar(0.15 + (amb.acesas ?? 0)), alto: L.alto ? 1 : 0, compr: c.meta.compr + 0.15 };
    e.lanterna = this.ceu.expo * 2.6e-3 * L.farol * saturar(0.15 + (amb.acesas ?? 0)) * (0.25 + (L.luz[1] ? 0.75 : 0));
    rend.desenhar(this.ceu, e, { sombra: (a, b, r) => mundo.sombra(cam, a, b, r), opaco: (x) => { mundo.prepararVista(x); mundo.opaco(x); }, transparente: (x) => mundo.transparente(x), refletir: (x) => mundo.refletir(x), refletirRetro: (x) => mundo.refletir(x, this.nivel?.sombraLeve ? 240 : 330, true), retro: banco && { p: L.pos, q: L.q, compr: c.meta.compr, alt: c.meta.alt }, centro: [L.pos[0], L.pos[1] + c.meta.alt * 0.55, L.pos[2]] }, (u, ceu) => amb.uniformes(u, ceu, cam, mundo, farol), dt);
    this.avisar('quadro', dt);
  }

  /** Próxima câmera. Fica guardada: quem gosta de volante não tem que apertar o botão toda vez que abre o jogo. */
  trocarCamera() {
    this.progresso.ajustes.camera = this.camera.proxima();
    this.progresso.salvar();
  }

  atalhos() {
    const q = this.comandos;
    if (q.pulso('pausa')) this.avisar('pedirPausa');
    if (q.pulso('camera')) this.trocarCamera();
    if (q.pulso('volta')) this.voltar();
    if (q.pulso('mapa')) this.avisar('mapa');
    if (q.pulso('foto')) this.avisar('foto');
    if (q.pulso('radio')) this.avisar('radio');
    if (q.pulso('farol')) { const b = this.jogador.boneco; if (this.amb.acesas > 0.08) b.alto = !b.alto; else b.farolLigado = !b.farolLigado; }
  }

  /** Passo fixo de 240 Hz pro jogador e 120 Hz pro resto. */
  fisica(dt) {
    const c = this.jogador, { mundo, outros } = this, ar = this.amb.ar;
    this.acc = Math.min((this.acc ?? 0) + dt, PASSO * 26);
    this.meio ??= 0;
    this.esteira();
    while (this.acc >= PASSO) {
      this.acc -= PASSO;
      c.boneco.guardar();
      c.passo(PASSO, mundo, ar);
      paredes(c, mundo);
      lataria(c, mundo);
      this.meio ^= 1;
      if (this.meio) {
        for (const o of outros) { if (o.dormindo) continue; o.boneco.guardar(); o.piloto?.(PASSO * 2, o); o.passo(PASSO * 2, mundo, ar); paredes(o, mundo, PASSO * 2); lataria(o, mundo); }
        for (let i = 0; i < outros.length; i++) { if (outros[i].dormindo) continue; baterCarros(c, outros[i], PASSO * 2); for (let j = i + 1; j < outros.length; j++) if (!outros[j].dormindo) baterCarros(outros[i], outros[j], PASSO * 2); }
        this.transito.passo(PASSO * 2);
      }
    }
    this.colher(c, true);
    this.comandos.sentir(dt, c);
    for (const o of outros) this.colher(o, false);
  }

  /** Vácuo: atrás de carro grande o ar já vem rasgado. Anda mais na reta e apoia menos na curva, igualzinho na vida. */
  esteira() {
    const quem = [this.jogador, ...this.outros], todos = [...quem, ...this.transito.l];
    for (const c of quem) {
      c.vacuo = c.arSujo = 1;
      c.sopros = null;
      if (c.dormindo) continue;
      const o = c.origem();
      for (const a of todos) {
        if (a === c) continue;
        const [ax, , az] = a.pos ?? a.p, dx = o[0] - ax, dz = o[2] - az;
        if (dx * dx + dz * dz > 2700) continue;
        const g = a.giro, fx = g === undefined ? a.Z[0] : Math.sin(g), fz = g === undefined ? a.Z[2] : Math.cos(g), va = a.vel;
        if (va > 6 && a.meta.larg * a.meta.alt > 5) this.soprar(c, a, ax, az, fx, fz);
        if (c.vel < 12) continue;
        const d = -(dx * fx + dz * fz) - (a.meta.compr + c.meta.compr) / 2, l = Math.abs(dx * fz - dz * fx), larg = a.meta.larg * 0.62 + Math.max(d, 0) * 0.075;
        if (d < 0 || d > 48 || l > larg * 1.6 || va < 8) continue;
        const k = Math.exp(-d / 17) * saturar(1.6 - l / larg) * saturar(va / 24) * Math.min(1.35, (a.meta.larg * a.meta.alt) / 2.5);
        c.vacuo = Math.min(c.vacuo, 1 - 0.4 * Math.min(k, 1.2));
        c.arSujo = Math.min(c.arSujo, 1 - 0.32 * Math.min(k, 1.2));
      }
    }
  }

  /** Ônibus empurra uma parede de ar no nariz e chupa do meio pra trás. De Besouro na Rodosol a gente aprende a segurar o volante. */
  soprar(c, a, ax, az, fx, fz) {
    const H = a.meta.compr / 2, q = 0.59 * a.vel ** 2 * c.meta.compr * c.meta.alt * 0.4;
    for (const z of [0.32 * c.meta.compr, -0.32 * c.meta.compr]) {
      const dx = c.p[0] + c.Z[0] * z - ax, dz = c.p[2] + c.Z[2] * z - az, u = dx * fx + dz * fz, l = dx * fz - dz * fx, vao = Math.abs(l) - (a.meta.larg + c.meta.larg) / 2;
      if (Math.abs(u) > H + 6 || vao < -0.3 || vao > 5) continue;
      const f = q * Math.sign(l) * Math.exp(-Math.max(vao, 0) / 1.3) * (0.62 * Math.exp(-(((u - H - 0.6) / 1.7) ** 2)) - 0.26 * suavizar(H + 0.5, H - 2, u) * suavizar(-H - 3, 1 - H, u));
      (c.sopros ??= []).push([fz * f, -fx * f, z]);
    }
  }

  /** Eventos que a física deixou no caminho: som, faísca, amassado, tremida. */
  colher(c, eu) {
    for (const e of c.eventos) {
      if (e.t === 'batida') { c.boneco.bater(e); c.danificar(e.p, e.n, e.f); this.efeitos.batida(e, c); if (eu && e.f) { this.camera.sacudir(e.f / 11); this.comandos.tremer(e.f / 9, e.f / 6, 120); } }
      if (eu && e.t === 'fundo') { this.camera.sacudir(e.f / 9); this.comandos.tremer(e.f / 5, e.f / 8, 90); }
      if (eu && e.t === 'furou') { this.camera.sacudir(0.5); this.comandos.tremer(1, 0.6, 260); }
      if (eu && e.t === 'seco') { this.camera.sacudir(0.12 + e.f / 16); this.comandos.tremer(e.f / 4, e.f / 5, 60); }
      e.carro = c;
      this.avisar('evento', e);
      if (eu) this.modo?.evento?.(e);
    }
    c.eventos.length = 0;
  }
}
