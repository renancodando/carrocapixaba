// Orquestra o quadro: sombras → cena HDR → TAA → brilho → tela.
import { gl, criarContexto, programa, criarTextura, criarAlvo, usarAlvo, apagarAlvo, apagarTextura, telaCheia, amarrar, contagem, estreia, UNIDADES, recursos } from './gl.js';
import { Camera, Quadro } from './quadro.js';
import { Sombras } from './sombras.js';
import { Dinamica } from './qualidade.js';
import { Espelho } from './espelho.js';
import { Retrovisor } from './retrovisor.js';
import { inverter, multiplicar, limitar } from '../base/matematica.js';

export class Renderizador {
  constructor(tela) {
    this.tela = tela;
    criarContexto(tela);
    if (!recursos.hdr) throw new Error('sem-hdr');
    this.cam = new Camera();
    this.quadro = new Quadro();
    this.n = 0;
    this.objetos = new Float32Array(16 * 6);
    this.dinamica = new Dinamica();
    this.lente = 0;
    this.preto = 1;
    this.paciencia = 10000;
    this.branco = [1, 1, 1];
    this.chuva = { qtd: 0, cor: [0, 0, 0], eixo: [1, 0, 0, 0, 0, 1, 0, -1, 0], andou: 0, risco: 0.2 };
  }

  configurar(nivel) {
    this.nivel = nivel;
    this.p = {
      taa: programa('taa', { TAA_LEVE: nivel.taaLeve }), desce: programa('brilho_desce'), sobe: programa('brilho_sobe'),
      final: programa('final', { BORRAO: nivel.borrao || null, LENTE: nivel.lente, CHUVA: nivel.lente ? 5 : 3 }),
    };
    if (this.sombras) apagarTextura(this.sombras.tex);
    this.sombras = new Sombras(nivel);
    this.espelho?.apagar();
    this.espelho = nivel.espelho ? new Espelho(nivel.espelho) : null;
    this.retro?.apagar();
    this.retro = null;
    this.larg = 0;
  }

  redimensionar(forcar = false) {
    const dpr = window.devicePixelRatio || 1, l = this.tela.clientWidth || innerWidth, a = this.tela.clientHeight || innerHeight;
    let L = l * dpr, A = a * dpr;
    const cabe = Math.min(1, Math.sqrt(this.nivel.saida / (L * A)));
    L = Math.max(2, Math.round(L * cabe));
    A = Math.max(2, Math.round(A * cabe));
    const esc = Math.min(1, Math.sqrt(this.nivel.pixels / (L * A))) * this.dinamica.escala;
    const cl = Math.max(2, Math.round(L * esc)), ca = Math.max(2, Math.round(A * esc));
    if (!forcar && this.larg === L && this.alt === A && this.cl === cl && this.ca === ca) return;
    const mudouSaida = this.larg !== L || this.alt !== A;
    if (mudouSaida) {
      this.tela.width = L;
      this.tela.height = A;
    }
    Object.assign(this, { larg: L, alt: A, cl, ca });
    this.limparAlvos(mudouSaida);
    this.cor = criarTextura({ formato: 'RGBA16F', larg: cl, alt: ca });
    this.prof = [0, 1].map(() => criarTextura({ formato: 'DEPTH_COMPONENT24', larg: cl, alt: ca, filtro: 'ponto' }));
    this.cena = this.prof.map((p) => criarAlvo({ cor: [this.cor], prof: p }));
    if (mudouSaida || !this.hist) {
      this.hist = [0, 1].map(() => criarTextura({ formato: 'RGBA16F', larg: L, alt: A }));
      this.histA = this.hist.map((t) => criarAlvo({ cor: [t] }));
      this.zera = true;
      this.bri = [];
      let bl = L >> 1, ba = A >> 1;
      for (let i = 0; i < 6 && Math.min(bl, ba) > 6; i++, bl >>= 1, ba >>= 1) {
        const t = criarTextura({ formato: 'RGBA16F', larg: bl, alt: ba });
        this.bri.push({ t, a: criarAlvo({ cor: [t] }) });
      }
    }
  }

  limparAlvos(tudo) {
    if (this.cor) { apagarTextura(this.cor); this.prof.forEach(apagarTextura); this.cena.forEach(apagarAlvo); }
    if (tudo && this.hist) {
      this.hist.forEach(apagarTextura);
      this.histA.forEach(apagarAlvo);
      this.bri.forEach((b) => { apagarTextura(b.t); apagarAlvo(b.a); });
      this.hist = null;
    }
  }

  /** Matriz de reprojeção de um objeto que se mexe por conta própria. id de 1 a 6; pose = matriz relativa à câmera de agora. */
  registrarObjeto(id, agora, antes) {
    const inv = inverter(agora), t = multiplicar(antes, inv), r = multiplicar(this.cam.vpAnt, t);
    this.objetos.set(r, (id - 1) * 16);
  }

  /**
   * cena: { sombra(c, planos, raio), opaco(cam), transparente(cam), refletir(cam), centro }
   * extra(q): completa o bloco uniforme (clima, mar, faróis...)
   */
  desenhar(ceu, est, cena, extra, dt) {
    if (estreia.so) return this.estrear(ceu, cena);
    const { cam, quadro: q } = this;
    this.n++;
    contagem.chamadas = contagem.tris = 0;
    cam.preparar(this.n, this.cl, this.ca, true);
    if (cam.salto) this.zera = true;
    ceu.quadro(est, dt);

    q.por('VPlisa', cam.vpLisa);
    q.por('VPant', cam.vpAnt);
    q.por('InvVP', cam.inv);
    q.por('Cam', cam.frente[0], cam.frente[1], cam.frente[2], (est.tempo % 3600));
    q.por('Tela', this.cl, this.ca, 1 / this.cl, 1 / this.ca);
    ceu.uniformes(q, cam.pos);
    extra(q, ceu);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    const direta = ceu.astro.direta[1] * ceu.expo > 0.004 && ceu.astro.dir[1] > 0.012;
    // sombra não pode ler a própria textura
    amarrar(UNIDADES.tSombra, this.semSombra ??= criarTextura({ formato: 'DEPTH_COMPONENT24', larg: 1, alt: 1, comparar: true }));
    this.sombras.quadro(cam, ceu.astro.dir, q, direta, (c, pl, r) => cena.sombra(c, pl, r));

    q.por('Luz', est.noite, ceu.fatorReflexo, this.n % 4096, est.lanterna ?? 0);
    const i = this.n & 1;
    this.sombras.amarrar();
    ceu.amarrarGlobais();
    amarrar(UNIDADES.tAnterior, this.hist[1 - i]);
    amarrar(UNIDADES.tProfAnterior, this.prof[1 - i]);
    if (this.espelho && cena.centro) this.espelho.quadro(q, cam, cena.centro, ceu.expo, cena.refletir);
    if (cena.retro) (this.retro ??= new Retrovisor(this.nivel.retro)).quadro(q, cam, cena.retro, ceu.expo, cena.refletirRetro);
    q.por('VP', cam.vp);
    q.enviar(0);
    usarAlvo(this.cena[i]);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    cena.opaco(cam);
    gl.disable(gl.CULL_FACE);
    ceu.pintar(cam, est, limitar(this.ca / 420, 1.4, 4), (2 * Math.tan(cam.fov / 2)) / this.ca);
    ceu.amarrarGlobais();
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.depthMask(false);
    cena.transparente(cam);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    this.finalizar(i, ceu);
    ceu.imagem = this.medirImagem(ceu.expo);
    ceu.claroes = this.fotometro.alta;
  }

  /** Só pra placa conhecer os programas: sombra, cenário e vidro nos alvos de verdade, sem céu nem acabamento. */
  estrear(ceu, cena) {
    const { cam, quadro: q } = this;
    cam.preparar(this.n, this.cl, this.ca, true);
    q.por('VP', cam.vp);
    q.enviar(0);
    ceu.amarrarGlobais();
    amarrar(UNIDADES.tAnterior, this.hist[1]);
    amarrar(UNIDADES.tProfAnterior, this.prof[1]);
    amarrar(UNIDADES.tSombra, this.semSombra ??= criarTextura({ formato: 'DEPTH_COMPONENT24', larg: 1, alt: 1, comparar: true }));
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL); // estado diferente do quadro de verdade = programa montado duas vezes
    gl.depthMask(true);
    gl.enable(gl.SCISSOR_TEST); // interessa montar o programa, não pintar a tela
    gl.scissor(0, 0, 8, 8);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    usarAlvo(this.sombras.alvo);
    this.nivel.cascatas.forEach((r, i) => cena.sombra(i, cam.planos, r));
    gl.disable(gl.POLYGON_OFFSET_FILL);
    usarAlvo(this.cena[0]);
    cena.opaco(cam);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.depthMask(false);
    cena.transparente(cam);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.SCISSOR_TEST);
    this.sombras.esquecer();
    this.zera = true;
  }

  /** Espera a placa engolir o que já foi mandado, sem segurar a tela. Placa que não dá sinal de vida nem em 10 s não vai dar nunca: aí segue sem esperar. */
  async alcancar() {
    if (document.hidden) return; // aba escondida: o navegador só deixa acordar uma vez por segundo
    const c = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t = performance.now();
    gl.flush();
    while (performance.now() - t < this.paciencia && gl.getSyncParameter(c, gl.SYNC_STATUS) !== gl.SIGNALED) await new Promise((r) => setTimeout(r, 2));
    if (performance.now() - t >= this.paciencia) this.paciencia = 0;
    gl.deleteSync(c);
    await new Promise((r) => setTimeout(r));
  }

  /**
   * Fotômetro de verdade: olha a foto pronta (o último degrau do brilho, uns 15x8 px) e conta quanta luz tem ali.
   * Sem isso, carro na sombra do prédio às 2 da tarde saía parecendo noite. Lê com atraso pra não travar a placa.
   */
  medirImagem(expo) {
    const b = this.bri.at(-1), l = b.t.larg, a = b.t.alt, m = (this.fotometro ??= { pbo: gl.createBuffer(), luz: null, alta: 0, todas: [] });
    if (m.cerca) {
      if (gl.getSyncParameter(m.cerca, gl.SYNC_STATUS) !== gl.SIGNALED) return m.luz;
      gl.deleteSync(m.cerca);
      m.cerca = null;
      const px = m.px;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, m.pbo);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      let s = 0, t = 0;
      m.todas.length = 0;
      for (let y = 0; y < m.a; y++) for (let x = 0; x < m.l; x++) {
        const o = (y * m.l + x) * 4, v = px[o] * 0.2126 + px[o + 1] * 0.7152 + px[o + 2] * 0.0722;
        // o chão e o carro mandam, o céu só dá palpite
        const w = (1 - 0.55 * Math.abs((x + 0.5) / m.l * 2 - 1)) * ((y + 0.5) / m.a > 0.6 ? 0.4 : 1);
        if (v >= 0 && v < 1e4) { s += w * Math.log(v + 1e-3); t += w; m.todas.push(v); }
      }
      if (t) {
        m.luz = Math.exp(s / t) / m.expo;
        m.alta = m.todas.sort((x, y) => x - y)[Math.floor(m.todas.length * 0.86)] / m.expo;
      }
    } else if (this.n % 6 === 0) {
      if (m.l !== l || m.a !== a) { Object.assign(m, { l, a, px: new Float32Array(l * a * 4) }); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, m.pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, m.px.byteLength, gl.STREAM_READ); } else gl.bindBuffer(gl.PIXEL_PACK_BUFFER, m.pbo);
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.a.id);
      gl.readPixels(0, 0, l, a, gl.RGBA, gl.FLOAT, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      m.cerca = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      m.expo = expo;
    }
    return m.luz;
  }

  finalizar(i, ceu) {
    const { cam, p } = this;
    usarAlvo(this.histA[i]);
    p.taa.usar().tex('tCena', this.cor).tex('tProf', this.prof[i]).tex('tHist', this.hist[1 - i]).m4('uObj', this.objetos);
    p.taa.v4('uRes', this.cl, this.ca, 1 / this.cl, 1 / this.ca).v4('uSai', this.larg, this.alt, 1 / this.larg, 1 / this.alt).v4('uJit', cam.jitter[0], cam.jitter[1], this.zera ? 1 : 0, 0);
    telaCheia();
    this.zera = false;

    const d = p.desce.usar(), n = this.bri.length;
    let fonte = this.hist[i];
    this.bri.forEach((b, k) => {
      usarAlvo(b.a);
      d.tex('tFonte', fonte).v4('uTx', 1 / fonte.larg, 1 / fonte.alt, k ? 0 : 1, 0);
      telaCheia();
      fonte = b.t;
    });
    const s = p.sobe.usar();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let k = n - 1; k > 0; k--) {
      usarAlvo(this.bri[k - 1].a);
      s.tex('tFonte', this.bri[k].t).v4('uTx', 1 / this.bri[k].t.larg, 1 / this.bri[k].t.alt, 0.9, 0);
      telaCheia();
    }
    gl.disable(gl.BLEND);

    usarAlvo(null, 0, 0, this.larg, this.alt);
    const f = p.final.usar(), soma = Array.from({ length: n }, (_, k) => 0.9 ** k).reduce((a, b) => a + b, 0);
    f.tex('tImagem', this.hist[i]).tex('tBrilho', this.bri[0].t).tex('tProf', this.prof[i]).tex('tCena', this.cor).m4('uObj', this.objetos);
    f.v4('uTx', 1 / this.larg, 1 / this.alt, 0.16 + 0.12 * (1 - this.cl / this.larg), 0.045 + 0.05 * (ceu.noite ? 1 : 0)).v4('uLente', this.lente, this.obturador ?? 0.5, 0.42, this.preto);
    const q = Math.min(3, n - 1), c = this.chuva;
    f.vs('uBranco', this.branco, 3).v4('uPingo', ...c.cor, c.qtd).m3('uQueda', c.eixo).v4('uRisco', c.andou, c.risco, 2 * Math.tan(cam.fov / 2) / this.alt, this.abrigo ?? 0);
    f.f('uSomaBrilho', 1 / soma).tex('tLocal', this.bri[q].t).v2('uLocal', 0.1 / (1 - 0.9 ** (n - q)), Math.max((ceu.imagem ?? 0.27 / ceu.expo) * ceu.expo, 0.004));
    telaCheia();
  }
}
// RNCWEB
