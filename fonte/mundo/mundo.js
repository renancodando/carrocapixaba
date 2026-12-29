// O pedaço do Espírito Santo que tá em volta da câmera: carrega, guarda, desenha e responde "o que tem embaixo da roda?".
import { gl, programa, criarTextura, assar, recortar, amarrar, UNIDADES, malhaAosPoucos, criarMalha, desenhar, apagarMalha } from '../motor/gl.js';
import { caixaVisivel, limitar } from '../base/matematica.js';
import { baixarJson } from '../base/baixar.js';
import { gradeFixa, alturaNoTriangulo } from './malha_terreno.js';
import { pisoVia, vizinhas } from './colisao.js';
import { VOLTA } from './anel.js';
import { fundura, pele } from './buraco.js';
import { Materiais } from './materiais.js';
import { alcanceCapim } from './grama.js';
import { LuzesPista } from './luzes_pista.js';

export const LADO = 1024, ATLAS = 8192, LESTE0 = 360000, NORTE0 = 7750000;
export const blocoDe = (x, z) => [Math.floor((x + LESTE0) / LADO), Math.floor((NORTE0 - z) / LADO)];
export const cantoDe = (bx, by) => [bx * LADO - LESTE0, NORTE0 - (by + 1) * LADO];
const mod = (a, n) => ((a % n) + n) % n;
const FUNDO = -14;

export class Mundo {
  constructor(nivel) {
    this.nivel = nivel;
    const N = nivel.luzCor;
    this.tCor = criarTextura({ formato: 'SRGB8_ALPHA8', larg: 2048, alt: 2048, niveis: 9, borda: 'repete', aniso: nivel.aniso });
    this.tLuz = criarTextura({ formato: 'RGBA8', /* poste, areia, distância até a rua, altura do capim */ larg: 2048, alt: 2048, borda: 'repete' });
    this.tAltura = criarTextura({ formato: 'R16F', larg: 1024, alt: 1024, borda: 'repete' });
    this.tPiso = criarTextura({ formato: 'R8', larg: 1024, alt: 1024, borda: 'repete', filtro: 'ponto' });
    recortar(this.tAltura, 0, 0, 0, 1024, 1024, new Float32Array(1024 * 1024).fill(FUNDO), gl.FLOAT);
    this.tPisada = assar('areia_assar', { aniso: Math.min(nivel.aniso, 8) });
    this.mat = new Materiais(nivel);
    const defs = { SSR: nivel.ssr, CONTATO: nivel.contato || false, SOMBRA_LEVE: nivel.sombraLeve, ALCANCE: nivel.alcanceArv.toFixed(1), CAPIM: alcanceCapim(nivel) ? alcanceCapim(nivel).toFixed(1) : false };
    this.luzesPista = new LuzesPista(nivel.luzesPista);
    const daPista = { ...defs, LUZES: nivel.luzesPista, SSR_LEVE: nivel.ssrLeve };
    this.p = Object.fromEntries(['terreno', 'vias', 'predios'].flatMap((n) => [[n, programa(n, n === 'vias' ? daPista : defs)], [`${n}_s`, programa(n, { PASSE_SOMBRA: true })]]));
    this.blocos = new Map();
    this.pedidos = new Map();
    this.fila = [];
    this.folga = 9;  // quantos prontos podem esperar na porta. dirigindo são 2, que cada um pesa uns megas
    this.obra = null;
    this.existe = new Set();
    this.anel = new Set(); // vizinho que ninguém mapeou: o worker inventa, ou avisa que ali é mar
    this.id = 0;
    this.vis = [];
    this.janela = [0.4, 0.8, 0];
    this.camadas = [];   // vegetação, mar, postes... cada um se vira pra desenhar
    this.ouvintes = [];  // quem quer saber de bloco que entra e sai
    this.N = N;
    this.detalhe = nivel.fachada; // até onde sacada e beiral são geometria
  }

  /** Índice e peões não dependem da placa de vídeo: começam antes de tudo, e o entorno vai sendo montado enquanto o resto compila. */
  abrir(base, x, z) {
    return (this.aberto ??= this.#contratarTodos(base).then(() => { this.planejar(x, z); this.despachar(); }));
  }

  async #contratarTodos(base) {
    const ind = await baixarJson(`${base}mapa/indice.json`);
    for (const [y, l] of Object.entries(ind.b)) for (let k = 0; k < l.length; k += 2) for (let x = 0; x < l[k + 1]; x++) this.existe.add(`${l[k] + x}_${y}`);
    for (const k of this.existe) { const [x, y] = k.split('_').map(Number); for (const [i, j] of VOLTA) { const v = `${x + i}_${y + j}`; if (!this.existe.has(v)) this.anel.add(v); } }
    const n = (navigator.hardwareConcurrency || 4) >= 4 ? 2 : 1;
    this.turno = { tipo: 'inicio', base: new URL(base || './', location.href).href, blocos: [...this.existe], longe: this.nivel.longe };
    this.tombos = 0;
    this.peoes = Array.from({ length: n }, (_, i) => this.contratar(i));
  }

  async iniciar(base) {
    this.grade = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.grade);
    gl.bufferData(gl.ARRAY_BUFFER, gradeFixa(), gl.STATIC_DRAW);
    await Promise.all([this.aberto, this.mat.carregar(base)]);
  }

  /** Peão que nem chegou a carregar (rede piscou no 4G) é trocado. Depois de quatro tombos desiste, e quem tá na tela de espera fica sabendo. */
  contratar(i) {
    const w = new Worker(new URL('./bloco.worker.js', import.meta.url), { type: 'module' });
    w.postMessage(this.turno);
    w.serve = new Set(); // o que ele tem na mão
    w.onmessage = ({ data }) => { w.serve.delete(data.id); this.receber(data); };
    w.onerror = (e) => {
      console.error('montador de blocos', e.message ?? 'não carregou');
      w.terminate();
      w.foi = true;
      for (const k of w.serve) this.pedidos.delete(k);
      if (++this.tombos < 4) setTimeout(() => { this.peoes[i] = this.contratar(i); }, 1200);
    };
    return w;
  }

  /** Lista do que precisa, mais perto primeiro. frente puxa a fila pro lado que o carro tá indo. */
  planejar(x, z, vx = 0, vz = 0) {
    const R = this.nivel.raio, [cx, cy] = blocoDe(x, z), quer = [];
    for (let j = -R - 1; j <= R + 1; j++) for (let i = -R - 1; i <= R + 1; i++) {
      const bx = cx + i, by = cy + j, k = `${bx}_${by}`;
      if (!this.existe.has(k) && !this.anel.has(k)) continue;
      const [ox, oz] = cantoDe(bx, by), dx = Math.max(ox - x, 0, x - ox - LADO), dz = Math.max(oz - z, 0, z - oz - LADO), d = Math.hypot(dx, dz);
      if (d < (R - 0.45) * LADO) quer.push([Math.hypot(ox + 512 - x - vx * 7, oz + 512 - z - vz * 7) + d, k, bx, by]);
    }
    quer.sort((a, b) => a[0] - b[0]);
    this.quer = quer;
    for (const [k, b] of this.blocos) {
      const dx = Math.max(b.ox - x, 0, x - b.ox - LADO), dz = Math.max(b.oz - z, 0, z - b.oz - LADO);
      if (Math.hypot(dx, dz) > (R + 0.1) * LADO) this.soltar(k);
    }
  }

  despachar() {
    if (this.fila.length > this.folga) return;
    // na tela de espera cada um já leva o próximo na mão: se a tela engasgar, ninguém fica de braço cruzado
    for (let mao = 0; mao < (this.folga > 2 ? 2 : 1); mao++) for (const w of this.peoes) {
      if (w.foi || w.serve.size > mao) continue;
      const q = this.quer.find(([, k]) => !this.blocos.has(k) && !this.pedidos.has(k));
      if (!q) return;
      w.serve.add(q[1]);
      this.pedidos.set(q[1], ++this.id);
      w.postMessage({ id: q[1], bx: q[2], by: q[3] });
    }
  }

  receber({ id, r, erro, nada }) {
    if (nada) { this.anel.delete(id); this.pedidos.delete(id); this.quer = this.quer.filter((q) => q[1] !== id); return; }
    if (erro) {
      console.warn('bloco', id, erro);
      // rede caiu? tenta de novo daqui a pouco, sem martelar o servidor
      setTimeout(() => this.pedidos.delete(id), 4000);
      return;
    }
    this.fila.push(r);
    this.despachar(); // peão não espera o próximo quadro pra saber o que fazer
  }

  * subir(r) {
    const [ox, oz] = cantoDe(r.bx, r.by), k = `${r.bx}_${r.by}`, ax = mod(r.bx, 8), az = mod(-(r.by + 1), 8);
    const b = { k, bx: r.bx, by: r.by, ox, oz, min: r.min, max: r.max, topo: r.max + 60, alt: r.alt, err: r.err, chao: r.chao, muro: r.muro, rede: r.rede, piso: r.piso, areia: r.areia, buracos: r.buracos, arv: r.arv, carros: r.carros, sois: r.sois, sinais: r.sinais, miudos: r.miudos, cercas: r.cercas, cupins: r.cupins, gado: r.gado, postes: r.postes, fios: r.fios, fecho: r.fecho, ax, az };
    let l = 256;
    for (let n = 0; n < 9; n++, l >>= 1) recortar(this.tCor, n, ax * l, az * l, l, l, r.cor[n]);
    recortar(this.tLuz, 0, ax * 256, az * 256, 256, 256, r.luz);
    const h = new Float32Array(16384);
    for (let j = 0; j < 128; j++) h.set(r.alt.subarray(j * 129, j * 129 + 128), j * 128);
    recortar(this.tAltura, 0, ax * 128, az * 128, 128, 128, h, gl.FLOAT);
    recortar(this.tPiso, 0, ax * 128, az * 128, 128, 128, r.piso);
    yield;
    const t = r.terreno, junto = new Uint16Array(t.i[0].length + t.i[1].length + t.i[2].length);
    b.nivelT = [];
    let o = 0;
    for (const q of t.i) { junto.set(q, o); b.nivelT.push([o, q.length]); o += q.length; }
    b.terreno = yield* malhaAosPoucos([{ buffer: this.grade, passo: 2, campos: [[0, 2, gl.UNSIGNED_BYTE, 0]] }, { dados: t.v, passo: 4, campos: [[1, 1, gl.SHORT, 0], [2, 2, gl.BYTE, 2, true]] }, { dados: t.copa, passo: 1, campos: [[3, 1, gl.UNSIGNED_BYTE, 0]] }], junto);
    yield;
    if (r.via.i.length) b.via = yield* malhaAosPoucos([{ dados: r.via.v, passo: 32, campos: [[0, 4, gl.FLOAT, 0], [1, 2, gl.SHORT, 16], [2, 2, gl.UNSIGNED_SHORT, 20], [3, 4, gl.UNSIGNED_BYTE, 24], [4, 3, gl.BYTE, 28, true]] }], r.via.i);
    b.fv = r.via.faixas;
    b.cv = r.via.caixas;
    yield;
    if (r.casa.i.length) b.casa = yield* malhaAosPoucos([{ dados: r.casa.v, passo: 24, campos: [[0, 4, gl.SHORT, 0], [1, 4, gl.BYTE, 8], [2, 2, gl.SHORT, 12], [3, 4, gl.UNSIGNED_BYTE, 16], [4, 1, gl.UNSIGNED_SHORT, 20], [5, 2, gl.UNSIGNED_BYTE, 22]] }], r.casa.i);
    b.fc = r.casa.faixas;
    b.cc = r.casa.caixas;
    b.ponte = r.rede.vias.some((v) => v.ponte);
    // centro da cidade tem dez vezes mais rua por bloco que a roça, e tudo tapado por prédio: quanto mais denso, mais cedo corta
    const orca = 24000 * this.nivel.longe ** 2, cedo = (f, c) => limitar(Math.sqrt((orca * 3) / Math.max(f[(c + 1) * 16] - f[c * 16], 1)), 0.42, 1);
    b.cabe = [r.via.i.length ? cedo(r.via.faixas, 0) : 1, r.casa.i.length ? cedo(r.casa.faixas, 1) : 1];
    b.defensa = r.via.i.length > 0 && r.via.faixas[48] < r.via.faixas[64];
    for (const v of r.rede.vias) v.bloco = b;
    this.blocos.set(k, b);
    this.pedidos.delete(k);
    for (const f of this.ouvintes) f.entrou?.(b, this);
  }

  soltar(k) {
    const b = this.blocos.get(k);
    this.blocos.delete(k);
    [b.terreno, b.via, b.casa].forEach(apagarMalha);
    // devolve o mar pro buraco que ficou no atlas, se ninguém novo sentou no lugar
    if (![...this.blocos.values()].some((q) => q.ax === b.ax && q.az === b.az)) recortar(this.tAltura, 0, b.ax * 128, b.az * 128, 128, 128, new Float32Array(16384).fill(FUNDO), gl.FLOAT);
    for (const f of this.ouvintes) f.saiu?.(b, this);
  }

  /** Roda um pedacinho da obra por quadro. verba em ms. */
  quadro(cam, dt, verba = 2) {
    this.tPisada.pintar();
    this.tique = (this.tique ?? 0) + 1;
    if (this.tique % 12 === 1) this.planejar(cam.pos[0], cam.pos[2], this.vel?.[0], this.vel?.[2]);
    this.despachar();
    const t = performance.now();
    while (this.obra || this.fila.length) {
      if (!this.obra) {
        const r = this.fila.shift(), k = `${r.bx}_${r.by}`;
        if (!this.quer.some((q) => q[1] === k)) { this.pedidos.delete(k); continue; }
        this.obra = this.subir(r);
      }
      if (this.obra.next().done) this.obra = null;
      if (performance.now() - t > verba) break;
    }
  }

  get faltam() { return this.quer ? this.quer.filter((q) => !this.blocos.has(q[1])).length : 99; }

  /** Espera o entorno ficar pronto (carregamento e viagem rápida). */
  async encher(cam, raio, andar) {
    if (this.tombos > 3) { this.tombos = 0; this.peoes = this.peoes.map((_, i) => this.contratar(i)); }
    cam = { pos: [...cam.pos] }; // destino é destino: ninguém muda no meio da viagem
    this.folga = 9;
    this.planejar(cam.pos[0], cam.pos[2]);
    const alvo = this.quer.filter(([, , bx, by]) => { const [ox, oz] = cantoDe(bx, by); return Math.hypot(Math.max(ox - cam.pos[0], 0, cam.pos[0] - ox - LADO), Math.max(oz - cam.pos[2], 0, cam.pos[2] - oz - LADO)) < raio; }).map((q) => q[1]);
    for (let antes = -1, parado = 0, relogio = performance.now(); ;) {
      this.quadro(cam, 0, 28); // tela de espera na frente: dá pra pegar pesado
      const agora = performance.now(), n = alvo.filter((k) => this.blocos.has(k) || !(this.existe.has(k) || this.anel.has(k))).length;
      andar?.(alvo.length ? n / alvo.length : 1);
      if (n >= alvo.length) { this.folga = 2; return; }
      // celular bloqueado no meio da carga não conta como espera, por isso o teto em cada passo
      parado = n !== antes ? 0 : parado + Math.min(agora - relogio, 250);
      if (this.tombos > 3 || parado > 45000) throw new Error('o mapa parou de chegar');
      antes = n;
      relogio = agora;
      await new Promise((r) => setTimeout(r, 4));
    }
  }

  /**
   * Quadras de 256 m que aparecem, em 16 bits, uma máscara pra cada distância pedida (null = nenhuma). Vale a caixa de verdade
   * de cada uma: rua e galpão passam da divisa, e cortando pela grade o asfalto sumia qdo a câmera dava as costas pro bloco dono dele.
   */
  quadras(b, caixas, pos, pl, ...longe) {
    const m = longe.map(() => 0), cy = (b.min + b.topo) / 2 - pos[1], ey = (b.topo - b.min) / 2 + 2, teto = Math.max(...longe);
    let tem = 0;
    for (let q = 0; q < 16; q++) {
      const x0 = caixas[q * 4], z0 = caixas[q * 4 + 1], ex = (caixas[q * 4 + 2] - x0) / 2, ez = (caixas[q * 4 + 3] - z0) / 2;
      if (ex < 0) continue;
      const cx = b.ox + x0 + ex - pos[0], cz = b.oz + z0 + ez - pos[2], d = Math.hypot(Math.max(Math.abs(cx) - ex, 0), Math.max(Math.abs(cz) - ez, 0));
      if (d >= teto || !caixaVisivel(pl, cx, cy, cz, ex + 1, ey, ez + 1)) continue;
      for (let k = 0; k < m.length; k++) if (d < longe[k]) { m[k] |= 1 << q; tem = 1; }
    }
    return tem ? m : null;
  }

  /** mascaras: uma por corte de detalhe. */
  pedacos(malha, faixas, mascaras) {
    let ini = -1, fim = 0;
    for (let c = 0; c < mascaras.length; c++) for (let q = 0; q < 16; q++) {
      const a = faixas[c * 16 + q], b = faixas[c * 16 + q + 1];
      if (a === b || !(mascaras[c] & (1 << q))) continue;
      if (ini >= 0 && a === fim) { fim = b; continue; }
      if (ini >= 0) desenhar(malha, ini, fim - ini);
      ini = a;
      fim = b;
    }
    if (ini >= 0) desenhar(malha, ini, fim - ini);
  }

  distancia(b, p) { return Math.hypot(Math.max(b.ox - p[0], 0, p[0] - b.ox - LADO), Math.max(b.oz - p[2], 0, p[2] - b.oz - LADO)); }

  prepararVista(cam) {
    const p = cam.pos;
    this.perto = [...this.blocos.values()].map((b) => ({ b, d: this.distancia(b, p) })).sort((a, b) => a.d - b.d);
    this.vis = this.perto.filter(({ b }) => this.noQuadro(b, p, cam.planos));
  }

  noQuadro(b, p, pl) { return caixaVisivel(pl, b.ox + 512 - p[0], (b.min + b.topo) / 2 - p[1], b.oz + 512 - p[2], 530, (b.topo - b.min) / 2 + 4, 530); }

  amarrar() {
    amarrar(UNIDADES.tCor, this.tCor);
    amarrar(UNIDADES.tLuz, this.tLuz);
    amarrar(UNIDADES.tAltura, this.tAltura);
    amarrar(UNIDADES.tPiso, this.tPiso);
    this.mat.amarrar();
  }

  /** Coisas do atlas no bloco uniforme. */
  uniformes(q, cam, nivelMar) {
    q.por('Atlas', mod(cam.pos[0] + LESTE0, ATLAS), mod(cam.pos[2] - NORTE0, ATLAS), 1 / ATLAS, nivelMar);
  }

  sombra(cam, c, planos, raio) {
    const p = cam.pos, L = [30, 150, 700][c], lista = [];
    for (const b of this.blocos.values()) if (this.distancia(b, p) < raio * 2 + 180) lista.push(b);
    const s = this.p.predios_s.usar();
    for (const b of lista) {
      const m = b.casa && this.quadras(b, b.cc, p, planos, 1e9, 1e9, c > (this.nivel.sombraLeve ? 0 : 1) ? 0 : 1e9);
      if (m) { s.v3('uBloco', b.ox - p[0], -p[1], b.oz - p[2]); this.pedacos(b.casa, b.fc, m); }
    }
    const pontes = lista.filter((b) => (c > 0 && b.ponte) || (c < 2 && b.defensa)).map((b) => ({ b, m: this.quadras(b, b.cv, p, planos, 0, 0, 0, c < 2 ? 1e9 : 0, c > 0 && b.ponte ? 1e9 : 0) })).filter((q) => q.m);
    if (pontes.length) {
      const v = this.p.vias_s.usar();
      gl.disable(gl.CULL_FACE);
      for (const { b, m } of pontes) { v.v3('uBloco', b.ox - p[0], -p[1] - 0.05, b.oz - p[2]); this.pedacos(b.via, b.fv, m); }
      gl.enable(gl.CULL_FACE);
    }
    if (c > 0) {
      const t = this.p.terreno_s.usar();
      for (const b of lista) { if ((b.max - b.min < 18 && c < 2) || !this.noQuadro(b, p, planos)) continue; t.v3('uBloco', b.ox - p[0], -p[1] - 0.4, b.oz - p[2]); const [o, n] = b.nivelT[c]; desenhar(b.terreno, o, n); }
    }
    for (const k of this.camadas) k.sombra?.(cam, c, planos, L);
  }

  opaco(cam) {
    const p = cam.pos, k = this.nivel.longe;
    for (const c of this.camadas) c.antes?.();
    this.amarrar();
    const v = this.p.vias.usar().tex('tPlacas', this.mat.placas).vs('uReflexos', this.luzesPista.v);
    for (const { b } of this.perto) {
      const m = b.via && this.quadras(b, b.cv, p, cam.planos, 1700 * k * b.cabe[0], 620 * k, 170 * k, 480 * k, b.ponte ? 1e9 : 0);
      if (m) { v.v3('uBloco', b.ox - p[0], -p[1], b.oz - p[2]); this.pedacos(b.via, b.fv, m); }
    }
    const c = this.p.predios.usar().tex('tFachada', this.mat.fachada).tex('tFachadaN', this.mat.fachadaN).tex('tPlacas', this.mat.placas).tex('tDentro', this.mat.dentro).v4('uJanela', this.janela[0], this.janela[1], this.janela[2], this.detalhe);
    for (const { b } of this.perto) {
      const m = b.casa && this.quadras(b, b.cc, p, cam.planos, 1e9, 1700 * k * b.cabe[1], 300 * k);
      if (m) { c.v3('uBloco', b.ox - p[0], -p[1], b.oz - p[2]); this.pedacos(b.casa, b.fc, m); }
    }
    const t = this.beiraMar(this.p.terreno.usar(), p);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    for (const { b, d } of this.vis) {
      const l = d < 220 ? 0 : d < 1300 ? 1 : 2, [o, n] = b.nivelT[l], e = d < 1700 * k ? l : 0;
      // de longe o relevo simplificado sobe em cima da rua: empurra ele pra trás. só até onde tem rua, senão terra plana ia parar atrás do mar
      gl.polygonOffset(3 * e, 60 * e);
      t.v3('uBloco', b.ox - p[0], -p[1], b.oz - p[2]);
      desenhar(b.terreno, o, n);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    for (const k of this.camadas) k.opaco?.(cam);
  }

  /** O chão molhado pela onda depende de quanto o lugar enxerga o oceano. Quem traz o mapa é o mar. */
  beiraMar(t, p) {
    const a = this.abrigo;
    t.tex('tPisada', this.tPisada).tex('tAbrigo', a?.tex ?? this.tPisada);
    if (a) t.v4('uAbrigoL', p[0] - a.x0, p[2] - a.z0, 1 / (a.l * a.passo), 1 / (a.a * a.passo)); else t.v4('uAbrigoL', 0, 0, 0, 0);
    return t;
  }

  /** Cenário magro pro espelho da lataria: rua, prédio e árvore de perto. Miudeza em 64 pixels ninguém vê. */
  refletir(cam, L = 330, retro = false) {
    const p = cam.pos, vis = [];
    for (const b of this.blocos.values()) if (this.distancia(b, p) < L + 180) vis.push(b);
    this.amarrar();
    const v = this.p.vias.usar().tex('tPlacas', this.mat.placas);
    for (const b of vis) { const m = b.via && this.quadras(b, b.cv, p, cam.planos, L, 90, 0, 0, L); if (m) { v.v3('uBloco', b.ox - p[0], -p[1], b.oz - p[2]); this.pedacos(b.via, b.fv, m); } }
    const c = this.p.predios.usar().tex('tFachada', this.mat.fachada).tex('tFachadaN', this.mat.fachadaN).tex('tPlacas', this.mat.placas).tex('tDentro', this.mat.dentro).v4('uJanela', this.janela[0], this.janela[1], this.janela[2], this.detalhe);
    for (const b of vis) { const m = b.casa && this.quadras(b, b.cc, p, cam.planos, L, 90); if (m) { c.v3('uBloco', b.ox - p[0], -p[1], b.oz - p[2]); this.pedacos(b.casa, b.fc, m); } }
    const t = this.beiraMar(this.p.terreno.usar(), p);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(3, 60);
    for (const b of vis) { if (!this.noQuadro(b, p, cam.planos)) continue; t.v3('uBloco', b.ox - p[0], -p[1] - 0.3, b.oz - p[2]); const [o, n] = b.nivelT[1]; desenhar(b.terreno, o, n); }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    for (const k of this.camadas) k.refletir?.(cam, L, retro);
  }

  transparente(cam) { for (const k of this.camadas) k.transparente?.(cam); }

  /* ---------- perguntas da física e do jogo ---------- */
  em(x, z) { const [bx, by] = blocoDe(x, z); return this.blocos.get(`${bx}_${by}`); }

  /** Quantos metros já passou do último pedaço mapeado. 0 = tá em casa. */
  alem(x, z) {
    const [bx, by] = blocoDe(x, z);
    if (this.existe.has(`${bx}_${by}`)) return 0;
    let m = LADO;
    for (const [i, j] of VOLTA) if (this.existe.has(`${bx + i}_${by + j}`)) { const [ox, oz] = cantoDe(bx + i, by + j); m = Math.min(m, Math.hypot(Math.max(ox - x, 0, x - ox - LADO), Math.max(oz - z, 0, z - oz - LADO))); }
    return m;
  }

  /** Superfície embaixo do ponto. s: { y, nx, ny, nz, tipo, piso }. tipo 255 = fora da rua */
  chao(x, z, teto, s) {
    const b = this.em(x, z);
    if (!b) return false;
    const lx = x - b.ox, lz = Math.min(z - b.oz, 1023.999), n = NORMAL;
    const y = alturaNoTriangulo(b.alt, b.err, 0.1, lx, lz, n);
    s.y = y; s.nx = n[0]; s.ny = n[1]; s.nz = n[2];
    s.tipo = 255;
    s.piso = b.piso[(lz >> 3) * 128 + (lx >> 3)];
    if (pisoVia(b.chao, lx, lz, teto, VIA) && (VIA.y > y - 0.05 || y > teto)) {
      Object.assign(s, VIA);
      if (b.buracos && !s.tipo && !s.piso) s.y -= fundura(b.buracos, lx, lz);
    }
    else if (s.piso === 0 && y > SECO) s.y -= this.funda(b, lx >> 3, lz >> 3);
    return true;
  }

  /** O que tá em cima do asfalto que o chao() acabou de achar: s.areia e s.agua, de 0 a 1. */
  pele(x, z, s, ar) {
    s.areia = s.agua = 0;
    if (s.tipo > 1 || s.piso) return;
    const b = this.em(x, z), t = b?.areia, poca = ar?.poca ?? 0;
    if (!b || (!t && poca < 0.01 && !(s.barro > 0.02))) return;
    let tem = 0;
    if (t) {
      const u = Math.min(Math.max((x - b.ox) / 4 - 0.5, 0), 254.999), v = Math.min(Math.max((z - b.oz) / 4 - 0.5, 0), 254.999), i = u | 0, j = v | 0, f = u - i, k = j * 256 + i;
      tem = ((t[k] + (t[k + 1] - t[k]) * f) * (1 - v + j) + (t[k + 256] + (t[k + 257] - t[k + 256]) * f) * (v - j)) / 255;
    }
    pele(mod(x + LESTE0, ATLAS), mod(z - NORTE0, ATLAS), s, tem, poca, ar?.chuva ?? 0);
  }

  /** Lagoa e rio: o relevo só conhece a lâmina, o fundo é palpite. Quanto mais água em volta, mais fundo. */
  funda(b, i, j) {
    let n = 0;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) if (b.piso[Math.min(Math.max(j + dj, 0), 127) * 128 + Math.min(Math.max(i + di, 0), 127)] === 0) n++;
    return 0.15 + 2.6 * (n / 25) ** 2;
  }

  /** Altura da lâmina d'água doce aqui, ou nada se é chão seco (ou mar, que quem cuida é a maré). */
  lago(x, z) {
    const b = this.em(x, z);
    if (!b) return undefined;
    const lx = x - b.ox, lz = Math.min(z - b.oz, 1023.999);
    if (b.piso[(lz >> 3) * 128 + (lx >> 3)] !== 0) return undefined;
    const y = alturaNoTriangulo(b.alt, b.err, 0.1, lx, lz, NORMAL);
    return y > SECO ? y : undefined;
  }

  paredes(x, z, raio, fn, fnT) {
    for (const [dx, dz] of [[0, 0], [raio, 0], [-raio, 0], [0, raio], [0, -raio]]) {
      const b = this.em(x + dx, z + dz);
      if (!b || b.visto === this.passagem) continue;
      b.visto = this.passagem;
      vizinhas(b.muro, x - b.ox, z - b.oz, raio, (ax, az, bx, bz, y0, y1) => fn(ax + b.ox, az + b.oz, bx + b.ox, bz + b.oz, y0, y1), (tx, tz, r) => fnT(tx + b.ox, tz + b.oz, r));
    }
    this.passagem = (this.passagem ?? 0) + 1;
    for (const l of [this.avulsos, this.estacas]) if (l) for (const [tx, tz, r] of l) if (Math.abs(tx - x) < raio + r + 1 && Math.abs(tz - z) < raio + r + 1) fnT(tx, tz, r); // pé do pórtico, antena, tanque
  }

  /** De que lado tá o mar, se der pra ver ele daqui. É pra lá que a câmera do menu olha. */
  rumoDoMar(x, z) {
    const s = {};
    let sx = 0, sz = 0, soma = 0;
    for (let k = 0; k < 32; k++) for (let d = 40; d < 460; d += 30) {
      const a = (k * Math.PI) / 16;
      if (!this.chao(x + Math.sin(a) * d, z + Math.cos(a) * d, 1e4, s) || s.y > -0.2) continue;
      const w = 1 / (d + 80);
      sx += Math.sin(a) * w; sz += Math.cos(a) * w; soma += w;
    }
    return soma > 0.15 && Math.hypot(sx, sz) > soma * 0.35 ? Math.atan2(sx, sz) : null;
  }

  /** Quanta luz de poste chega aqui (0–1), pra exposição. */
  posteEm(x, z) {
    const b = this.em(x, z);
    if (!b) return 0;
    const P = b.postes, lx = x - b.ox, lz = z - b.oz;
    let s = 0;
    for (let i = 0; i < P.length; i += 9) { if (!P[i + 7]) continue; const d = (P[i] - lx) ** 2 + (P[i + 2] - lz) ** 2; if (d < 3600) s += 1 / (1 + d / 90); }
    return Math.min(s, 1);
  }
}
// acima da maior maré: água daqui pra cima é doce
const SECO = 1.3;
const NORMAL = [0, 1, 0], VIA = { y: 0, nx: 0, ny: 1, nz: 0, tipo: 0, piso: 0, u: 0, meia: 0, fl: 0, guia: 0, barro: 0 };
// RNCWEB
