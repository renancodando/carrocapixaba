// Árvore de perto é malha, de longe é cartaz com 8 vistas. A troca é pontilhada e o TAA esconde a costura. RNCWEB
import { gl, programa, criarTextura, criarAlvo, usarAlvo, apagarAlvo, apagarTextura, criarMalha, desenhar, apagarMalha, preencher, gerarMips, telaCheia } from '../motor/gl.js';
import { caixaVisivel } from '../base/matematica.js';
import { abrirPacote, pacotesDe } from './materiais.js';
import { deCopa, deCopaSolta, deMangue, deMastro, deGuardaChuva, dePagode, palmeira, pintarFolha, PASSO } from './arvores_malha.js';

const ESP = 11, FLUTUA = 6;

// quanto o cartaz de cada espécie precisa clarear pra bater com a malha na distância da troca. medido em foto, sol a favor e contra
// folha que nunca enche um pixel vale pela cobertura: [fiapo na foto, borrão na foto, fiapo na tela, se a copa é fechada]
const FECHADA = [0, -1, 0, 1], RALA = [0, -1, 0, 0], COPA = [RALA, RALA, FECHADA, FECHADA, FECHADA, FECHADA, [0, 0.8, 1, 0], [1, 0.6, 1, 0], [0.2, -1, 0, 1], FECHADA, FECHADA];
const ACERTO = [1.42, 1.62, 0.88, 0.94, 0.95, 1, [1.52, 1.45, 1.76], [1.98, 1.92, 1.95], 0.88, 0.97, 0.95].map((c) => (c.length ? c : [c, c, c]));

export default class Vegetacao {
  constructor(mundo, nivel) {
    this.mundo = mundo;
    this.nivel = nivel;
    this.perto = { leve: 34, medio: 52, alto: 72, ultra: 105 }[Object.entries({ leve: 420, medio: 700, alto: 1100, ultra: 1600 }).find(([, v]) => v === nivel.alcanceArv)?.[0] ?? 'medio'];
    const L = nivel.luzCor < 2048 ? 512 : 1024, C = nivel.luzCor < 2048 ? 512 : 768;
    this.folha = criarTextura({ tipo: 'lista', larg: L, alt: L, prof: 4, niveis: 'todos', aniso: Math.min(nivel.aniso, 4) });
    this.folhaN = criarTextura({ tipo: 'lista', larg: L / 2, alt: L / 2, prof: 4, niveis: 'todos' });
    // sRGB de propósito: a placa faz a média em luz de verdade. guardando a raiz na mão a árvore de longe saía 25% mais escura
    this.cartaz = criarTextura({ formato: 'SRGB8_ALPHA8', tipo: 'lista', larg: C, alt: C / 2, prof: ESP, niveis: 6 });
    this.cartazN = criarTextura({ tipo: 'lista', larg: C, alt: C / 2, prof: ESP, niveis: 6 });
    const d = { SOMBRA_LEVE: true };
    this.p = { perto: programa('vegetacao', d), sombra: programa('vegetacao', { PASSE_SOMBRA: true }), assar: programa('vegetacao', { ASSAR: true }), folha: programa('folha_assar'), longe: programa('cartaz', d), longeS: programa('cartaz', { PASSE_SOMBRA: true }) };
    this.blocos = new Map();
    this.base = null;
    this.tam = new Float32Array(ESP * 2);
    this.tintas = new Float32Array(ESP * 4);
    this.flores = new Float32Array(ESP * 4);
    this.miolos = new Float32Array(ESP * 4);
    this.copas = new Float32Array(ESP * 4);
  }

  async carregar(url = '') {
    const pac = await abrirPacote(`${url}${pacotesDe(this.nivel)[1]}`), L = this.folha.larg, txt = (n) => JSON.parse(new TextDecoder().decode(pac[n].bytes));
    const foto = (n) => createImageBitmap(new Blob([pac[n].bytes], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const pintada = (l) => Promise.all(l.map((c, i) => createImageBitmap(c, { premultiplyAlpha: 'none', resizeWidth: L >> i, resizeHeight: L >> i, resizeQuality: 'high' })));
    const fotos = ['castanheira', 'oiti', 'ramos'], onde = [0, 1, 3], [cor, jeito, coqueiro] = await Promise.all([Promise.all(fotos.map((n) => foto(`${n}.webp`))), Promise.all(fotos.map((n) => foto(`${n}_n.webp`))), pintada(pintarFolha())]);
    [cor[0], cor[1], coqueiro[0], cor[2]].forEach((im, i) => { preencher(this.folha, im, i); im.close(); });
    gerarMips(this.folha);
    const cru = criarTextura({ larg: jeito[0].width, alt: jeito[0].height });
    jeito.forEach((im, i) => {
      preencher(cru, im);
      im.close();
      const a = criarAlvo({ cor: [this.folhaN], camada: onde[i] });
      usarAlvo(a);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      this.p.folha.usar().tex('tCru', cru);
      telaCheia();
      apagarAlvo(a);
    });
    apagarTextura(cru);
    preencher(this.folhaN, coqueiro[1], 2);
    coqueiro[1].close();
    gerarMips(this.folhaN);
    const oit = txt('oiti.json'), pagode = dePagode({ semente: 28, raio: 0.94, andares: [[3.1, 3.9, 19], [4.45, 3.4, 15], [5.6, 2.6, 10], [6.5, 1.7, 6], [7.2, 0.7, 3]] }), pouca = this.nivel.luzCor < 2048 ? { qtd: 100, tam: 1.28 } : {};
    const malhas = [
      palmeira({ alt: 8.2, inclina: 1.5, raio: 0.2, folhas: 27, compr: 4.5, larg: 0.84, semente: 11, camada: 3, cocos: 11 }),
      palmeira({ alt: 11.5, inclina: 0.1, raio: 0.27, folhas: 20, compr: 4.1, larg: 0.8, semente: 5, camada: 3, liso: true, arco: 0.8 }),
      deCopa(pagode, 1, { tronco: 0.2, chato: 0.6, gira: 0.4, densidade: 1.5, ...pouca }), deCopa(oit, 2, { tronco: 0.24, poda: 2.4, rasga: 0.07, ...pouca }), deCopa(oit, 2, { tronco: 0.2, esc: [0.95, 1.16, 0.95], poda: 2.1, rasga: 0.26, semente: 5, densidade: 1.9, ...pouca }),
      deCopa(oit, 2, { tronco: 0, so: [...oit.cartas[7], 1.5], tam: 0.8, densidade: 1.8 }),
      deCopa(deMastro({ semente: 71, alt: 21, saia: 0.42, raio: 1, galhos: 17, cheio: 6, sobe: 1.05, torto: 0.9, espalha: 1.05, solto: 0.8, forma: (t) => 0.8 + 3.1 * Math.sin(Math.PI * (0.16 + 0.78 * t)) }), 4, { tronco: 0.2, celas: [0], gira: 0.3, densidade: 1.2 }),
      deCopa(deMastro({ semente: 19, alt: 16, saia: 0.14, raio: 0.92, galhos: 47, cheio: 3, sobe: 0.8, torto: 0.8, espalha: 0.42, solto: 0.75, ponta: 2, plumas: [[1.12, 1, 0, 0.62], [0.9, 1, 0.05, 0.85], [0.64, 1, 0.15], [0.36, 1, 0.2]], forma: (t) => 0.22 + 4.1 * (1 - t) ** 0.9 * Math.min(1, 0.6 + t * 3) }), 4, { tronco: 0.21, celas: [1], gira: 0.3, densidade: 1.15, acende: 0.4 }),
      deCopa(deGuardaChuva({ semente: 43, alt: 8.6, larg: 5.4, raio: 0.95, galhos: 29, cheio: 7 }), 4, { tronco: 0.23, celas: [2, 3], densidade: 0.95 }),
      deCopa(deCopaSolta({ semente: 88, alt: 6.6, larg: 2.9, raio: 0.62, pernadas: 11, cheio: 9 }), 2, { tronco: 0.13, densidade: 1.5 }),
      deCopa(deMangue({ semente: 28, alt: 6.4, larg: 5.6, ...(this.nivel.luzCor < 2048 ? { raio: 1, pes: 5, galhos: 4, cheio: 8 } : { raio: 0.86, pes: 6, galhos: 5, cheio: 9 }) }), 2, { densidade: 2.2 }),
    ];
    this.cascas = [[0.24, 0.215, 0.18], [0.4, 0.39, 0.36], [0.2, 0.18, 0.155], oit.casca, oit.casca.map((c) => c * 0.8), oit.casca, [0.44, 0.4, 0.345], [0.17, 0.145, 0.12], [0.25, 0.225, 0.19], [0.21, 0.185, 0.155], [0.185, 0.155, 0.125]];
    this.fibras = [0, 0, 1, 1, 1, 1, 0.7, 1, 1, 1, 0.6]; // 0 = estipe, 0.6 = mangue, 0.7 = eucalipto lisinho, 1 = casca rachada
    this.verdes = [[0.92, 0.79, 0.46], [0.86, 0.79, 0.48], [1.08, 1.12, 0.95], [0.74, 0.9, 0.6], [0.62, 0.84, 0.5], [0.9, 0.95, 0.8], [0.68, 0.74, 0.66], [0.92, 0.96, 1], [1.1, 1.14, 0.92], [0.88, 1.02, 0.72], [0.8, 0.94, 0.5]];
    this.malhas = malhas.map((m) => {
      const inst = gl.createBuffer();
      const r = criarMalha([{ dados: m.v, passo: PASSO, campos: [[0, 3, gl.SHORT, 0], [1, 2, gl.UNSIGNED_BYTE, 6], [2, 4, gl.BYTE, 8, true], [3, 2, gl.UNSIGNED_SHORT, 12, true], [6, 2, gl.SHORT, 16], [7, 4, gl.BYTE, 20, true]] }, { buffer: inst, passo: FLUTUA * 4, campos: [[4, 4, gl.FLOAT, 0, false, 1], [5, 2, gl.FLOAT, 16, false, 1]] }], m.i);
      return Object.assign(r, { inst, qtd: 0, alt: m.alt, raio: m.raio, grosso: m.grosso ?? m.i.length });
    });
    malhas.forEach((m, i) => { this.tam.set([m.raio, m.alt], i * 2); this.miolos.set(m.miolo, i * 4); this.copas.set([...m.copa, COPA[i][2], COPA[i][3]], i * 4); });
    this.epoca(new Date().getMonth());
    this.forno = this.assar(); // uma espécie por quadro: a mata inteira de uma vez segurava a abertura
  }

  /** Flamboyant pega fogo em dezembro, ipê amarela no fim do inverno, quaresmeira roxa na quaresma (dã) e de novo em setembro. */
  epoca(mes) {
    const flamb = [0.4, 0.15, 0, 0, 0, 0, 0, 0, 0, 0.05, 0.3, 0.55][mes], ipe = [0, 0, 0, 0, 0, 0.15, 0.4, 0.6, 0.45, 0.1, 0, 0][mes], roxa = [0.1, 0.4, 0.55, 0.35, 0, 0, 0, 0.2, 0.35, 0.15, 0, 0][mes];
    this.verdes.forEach((v, i) => this.tintas.set([...v, i === 8 ? flamb : i === 3 ? ipe : i === 9 ? roxa : i === 5 ? 0.66 : 0], i * 4));
    // 4º número: folha velha avermelhada, que castanheira de praia tem o ano inteiro
    this.flores.set([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.78, 0.5, 0.03, 0.004, 0, 0, 0, 0.004, 0.52, 0.025, 0.2, 0.012, 0, 0, 0, 0.006, 0, 0, 0, 0.01, 0.62, 0.05, 0.02, 0.003, 0.5, 0.08, 0.42, 0.008, 0, 0, 0, 0.003]);
  }

  /** Assa grande com corte sorteado e reduz. No tamanho final e com corte seco, fiapo virava mancha e palma de coqueiro saía tracejada. */
  *assar() {
    const dobra = this.nivel.luzCor < 2048 ? 1 : 2, larg = this.cartaz.larg << dobra, alt = this.cartaz.alt << dobra, L = larg / 4, final = [this.cartaz, this.cartazN];
    const cru = final.map((t) => criarTextura({ formato: t.formato, larg, alt, niveis: dobra + 1 })), rb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, larg, alt);
    const forno = criarAlvo({ cor: cru, prof: { rb } }), menor = cru.map((t) => criarAlvo({ cor: [t], nivel: dobra }));
    for (const [e, m] of this.malhas.entries()) {
      const p = this.p.assar.usar().tex('tFolha', this.folha).tex('tFolhaN', this.folhaN);
      this.mundo.mat.amarrar();
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LESS);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      usarAlvo(forno);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      p.f('uFibra', this.fibras[e]).v3('uCasca', ...this.cascas[e]).v4('uTinta', ...this.verdes[e], 0).f('uBorra', COPA[e][1]).v4('uFlor', ...ACERTO[e], this.flores[e * 4 + 3]);
      gl.vertexAttrib4f(4, 0, 0, 0, 1);
      for (let k = 0; k < 8; k++) {
        gl.viewport((k % 4) * L, Math.floor(k / 4) * L, L, L);
        p.v4('uAssar', m.raio, m.alt, (k / 8) * 6.2831853, COPA[e][0]);
        gl.bindBuffer(gl.ARRAY_BUFFER, m.inst);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 0, 1, 0, 0]), gl.DYNAMIC_DRAW);
        desenhar(m, 0, m.n, 1);
      }
      final.forEach((t, i) => {
        gerarMips(cru[i]);
        const a = criarAlvo({ cor: [t], camada: e });
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, menor[i].id);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, a.id);
        gl.blitFramebuffer(0, 0, t.larg, t.alt, 0, 0, t.larg, t.alt, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        apagarAlvo(a);
      });
      gl.disable(gl.DEPTH_TEST);
      yield;
    }
    [forno, ...menor].forEach(apagarAlvo);
    cru.forEach(apagarTextura);
    gl.deleteRenderbuffer(rb);
    final.forEach(gerarMips);
  }

  entrou(b) {
    const n = b.arv.length / 7;
    if (!n) return;
    const buf = new ArrayBuffer(n * 10), h = new Int16Array(buf), uh = new Uint16Array(buf), u = new Uint8Array(buf), a = b.arv;
    // árvore antes, moita no fim, cada turma na ordem em que o shader ia sumir com ela: de longe basta mandar o começo da lista
    const peso = Float32Array.from({ length: n }, (_, i) => (a[i * 7 + 4] === 5 ? 2 : 0) + ((Math.round(a[i * 7 + 6] * 255) * 0.618) % 1)), ordem = Array.from({ length: n }, (_, i) => i).sort((x, y) => peso[x] - peso[y]);
    let arv = 0;
    for (let i = 0; i < n; i++) {
      const o = ordem[i] * 7;
      if (a[o + 4] !== 5) arv++;
      uh[i * 5] = a[o] * 60;
      h[i * 5 + 1] = Math.round(a[o + 1] * 16);
      uh[i * 5 + 2] = a[o + 2] * 60;
      u[i * 10 + 6] = Math.min(255, a[o + 3] * 100);
      u[i * 10 + 7] = a[o + 4];
      u[i * 10 + 8] = (a[o + 5] / 6.2831853) * 255;
      u[i * 10 + 9] = Math.round(a[o + 6] * 255);
    }
    const m = criarMalha([{ dados: buf, passo: 10, campos: [[0, 3, gl.SHORT, 0, false, 1], [1, 4, gl.UNSIGNED_BYTE, 6, false, 1]] }], null, gl.TRIANGLE_STRIP);
    // x e z passam de 32767 quando o bloco é cheio: lê como sem sinal
    gl.bindVertexArray(m.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.bufs[0]);
    gl.vertexAttribPointer(0, 1, gl.UNSIGNED_SHORT, false, 10, 0);
    gl.vertexAttribPointer(2, 1, gl.SHORT, false, 10, 2);
    gl.vertexAttribPointer(3, 1, gl.UNSIGNED_SHORT, false, 10, 4);
    for (const l of [2, 3]) { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); }
    gl.bindVertexArray(null);
    this.blocos.set(b.k, { b, m, n, arv });
    this.base = null;
  }

  saiu(b) {
    const q = this.blocos.get(b.k);
    if (q) apagarMalha(q.m);
    this.blocos.delete(b.k);
  }

  /** Recolhe quem tá perto da câmera. Só refaz a cada 6 m andados. */
  quadro(cam) {
    if (this.forno?.next().done) this.forno = null;
    const p = cam.pos;
    if (this.base && Math.hypot(p[0] - this.base[0], p[2] - this.base[2]) < 6) return;
    this.base = [...p];
    const R = this.perto + 8, l = this.malhas.map(() => []);
    for (const { b } of this.blocos.values()) {
      const x = p[0] - b.ox, z = p[2] - b.oz, a = b.arv;
      if (x < -R || z < -R || x > 1024 + R || z > 1024 + R) continue;
      for (let i = 0; i < a.length; i += 7) {
        const dx = a[i] - x, dz = a[i + 2] - z;
        if (dx * dx + dz * dz < R * R) l[a[i + 4]].push(dx, a[i + 1] - p[1], dz, a[i + 3], a[i + 5], a[i + 6]);
      }
    }
    l.forEach((q, i) => {
      const m = this.malhas[i];
      m.qtd = q.length / FLUTUA;
      if (!m.qtd) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, m.inst);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(q), gl.DYNAMIC_DRAW);
    });
  }

  malhasPerto(p, cam, longe = false) {
    p.v3('uBase', this.base[0] - cam.pos[0], this.base[1] - cam.pos[1], this.base[2] - cam.pos[2]).v4('uLimite', this.perto, 8, 0, 0).tex('tFolha', this.folha).tex('tFolhaN', this.folhaN);
    this.malhas.forEach((m, e) => {
      if (!m.qtd) return;
      p.f('uFibra', this.fibras[e]).v3('uCasca', ...this.cascas[e]).v4('uTinta', ...this.tintas.subarray(e * 4, e * 4 + 4)).v4('uFlor', ...this.flores.subarray(e * 4, e * 4 + 4)).v4('uMiolo', ...this.miolos.subarray(e * 4, e * 4 + 4)).v2('uCopa', this.copas[e * 4], this.copas[e * 4 + 1]);
      desenhar(m, 0, longe ? m.grosso : m.n, m.qtd);
    });
  }

  cartazes(p, cam, planos, longe, dens, perto = this.perto) {
    p.v4('uLimite', perto, 8, longe, dens).vs('uTam', this.tam, 2).tex('tCartaz', this.cartaz).tex('tCartazN', this.cartazN).vs('uMiolos', this.miolos).vs('uCopas', this.copas);
    for (const { b, m, n, arv } of this.blocos.values()) {
      const D = this.mundo.distancia(b, cam.pos);
      if (D > longe || !caixaVisivel(planos, b.ox + 512 - cam.pos[0], (b.min + b.max) / 2 + 6 - cam.pos[1], b.oz + 512 - cam.pos[2], 520, (b.max - b.min) / 2 + 10, 520)) continue;
      p.v3('uBloco', b.ox - cam.pos[0], -cam.pos[1], b.oz - cam.pos[2]);
      const f = Math.min(Math.max((D / longe - 0.4) / 0.6, 0), 1);
      desenhar(m, 0, 4, D > longe * 0.34 ? Math.max(1, Math.min(arv, Math.ceil(arv * (dens + 1 - f * f * (3 - 2 * f))) + 40)) : n);
    }
  }

  sombra(cam, c, planos) {
    if (!this.base) return;
    gl.disable(gl.CULL_FACE);
    if (c < 2) this.malhasPerto(this.p.sombra.usar(), cam, c > 0);
    if (c > 0) this.cartazes(this.p.longeS.usar(), cam, planos, this.nivel.cascatas[c] * 1.3, 1);
    gl.enable(gl.CULL_FACE);
  }

  refletir(cam, longe) {
    if (!this.base) return;
    gl.disable(gl.CULL_FACE);
    this.cartazes(this.p.longe.usar().vs('uTintas', this.tintas).vs('uFlores', this.flores), cam, cam.planos, longe, 1, 0);
    gl.enable(gl.CULL_FACE);
  }

  opaco(cam) {
    if (!this.base) return;
    gl.disable(gl.CULL_FACE);
    this.malhasPerto(this.p.perto.usar(), cam);
    this.cartazes(this.p.longe.usar().vs('uTintas', this.tintas).vs('uFlores', this.flores), cam, cam.planos, this.nivel.alcanceArv, this.nivel.arvore);
    gl.enable(gl.CULL_FACE);
  }
}
