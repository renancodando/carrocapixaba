// Desenha tudo que tem roda: jogador, rival, trânsito e carro parado no meio-fio.
import { gl, programa, criarMalha, desenhar } from '../motor/gl.js';
import { deitar, limitar, matrizDeQP, qMult, qGirar, saturar } from '../base/matematica.js';
import { Garagem, dividir, subirPilha } from './modelos.js';
import { Chapas, CHAPAS } from './chapas.js';
import { Arredores } from './arredores.js';
import { Cabine } from './cabine.js';

/** Solta só o que é da cópia: vértice e índice são do modelo e continuam em uso. */
const largar = (m) => { if (m) { gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.inst); } };
const VIRA = [0, 1, 0, 0], PARADA = new Uint8Array(4), semId = new Uint8Array(4), ARO = { padrao: [178, 180, 184, 255], escuro: [40, 41, 43, 255], ferro: [152, 154, 158, 70] };
/** quem estaciona na rua: [modelo, peso] */
const PARADOS = [['milzinho', 0.24], ['firma', 0.04], ['mare', 0.12], ['besouro', 0.11], ['tucano', 0.2], ['sertao', 0.19], ['itaunas', 0.06], ['moreno', 0.04]];
/** cor de carro brasileiro: branco, prata, preto, cinza, vermelho... e um azul perdido. rgb em sRGB + metalicidade */
export const CORES_RUA = [[236, 236, 232, 0], [236, 236, 232, 0], [236, 236, 232, 0], [176, 179, 182, 235], [176, 179, 182, 235], [24, 25, 27, 60], [24, 25, 27, 60], [92, 95, 99, 225], [92, 95, 99, 225], [150, 18, 20, 40], [168, 30, 26, 0], [30, 58, 112, 200], [196, 184, 156, 180], [58, 74, 58, 170], [212, 176, 40, 0]];
/** Popular roda de ferro pintada. No resto, um em cada cinco pintou de preto. */
export const aroDe = (id, sem = 1) => (id === 'milzinho' || id === 'firma' || id === 'busao' ? ARO.ferro : sem % 5 ? ARO.padrao : ARO.escuro);
export const tintaDe = (c, c2 = c, aro = ARO.padrao) => ({ corpo: Uint8Array.from([...c, ...c2]), roda: Uint8Array.from([...aro, ...aro]) });

export default class Carros {
  constructor(mundo, nivel, rend) {
    Object.assign(this, { mundo, nivel, rend });
    const leve = { SOMBRA_LEVE: nivel.sombraLeve, ESPELHO: !!nivel.espelho }, heroi = { ...leve, HEROI: true };
    this.p = {
      corpo: programa('carro', leve), heroi: programa('carro', heroi), vidro: programa('carro', { ...leve, VIDRO: true }), vidroH: programa('carro', { ...heroi, VIDRO: true }),
      sombra: programa('carro', { PASSE_SOMBRA: true }), sombraH: programa('carro', { PASSE_SOMBRA: true, HEROI: true }), sob: programa('decalque'), facho: programa('decalque', { FACHO: true }), lume: programa('lume', { CARRO: true }),
    };
    this.garagem = new Garagem('', nivel.sombraLeve);
    this.perto = nivel.sombraLeve ? 20 : 30; // tela pequena não paga maçaneta a 18 m
    this.arredores = new Arredores(mundo);
    this.chapas = new Chapas(nivel);
    this.moveis = [];
    this.heroi = null;
    this.parados = new Map();
    this.k = { 420: 0.62, 700: 0.85, 1100: 1.25, 1600: 1.8 }[nivel.alcanceArv] ?? 1;
    this.feridos = [];
    this.leito = Array.from({ length: nivel.sombraLeve ? 2 : 4 }, () => ({}));
    this.amasso = new Float32Array(24);
    this.amassoD = new Float32Array(24);
    const g = (n, m) => { const v = [], i = []; for (let a = 0; a <= m; a++) for (let b = 0; b <= n; b++) v.push((b / n) * 2 - 1, a / m); for (let a = 0; a < m; a++) for (let b = 0; b < n; b++) { const q = a * (n + 1) + b; i.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); } return [new Float32Array(v), new Uint16Array(i)]; };
    const cria = ([v, i], campos, passo) => { const inst = gl.createBuffer(), m = criarMalha([{ dados: v, passo: 8, campos: [[0, 2, gl.FLOAT, 0]] }, { buffer: inst, passo, campos }], i); return Object.assign(m, { inst, d: [] }); };
    this.sob = cria(g(1, 1), [[5, 4, gl.FLOAT, 0, false, 1], [6, 4, gl.FLOAT, 16, false, 1], [7, 2, gl.FLOAT, 32, false, 1]], 40);
    this.facho = cria(g(6, 4), [[5, 4, gl.FLOAT, 0, false, 1], [6, 4, gl.FLOAT, 16, false, 1], [7, 1, gl.FLOAT, 32, false, 1]], 36);
    const lb = gl.createBuffer();
    this.lume = Object.assign(criarMalha([{ buffer: lb, passo: 28, campos: [[0, 3, gl.FLOAT, 0], [1, 4, gl.FLOAT, 12]] }], null, gl.POINTS), { inst: lb, d: [] });
  }

  async carregar(base = '') {
    this.garagem.base = base;
  }

  /** Os carros da rua chegam dps do menu: são 1,8 MB que ninguém precisa ver pra escolher onde quer ir. Quem já tava com vaga marcada estaciona de novo. */
  async trazerRua() {
    await Promise.all(PARADOS.map(([id]) => this.garagem.rua(id)));
    if (this.rua) return;
    this.rua = true;
    for (const g of this.parados.values()) g.l = null;
  }

  /** Sentou no banco: monta a cabine na primeira vez e baixa o miolo do carro. Enquanto não chega, a câmera fica no capô. */
  sentar(id) {
    this.cabine ??= new Cabine(this.nivel, { SOMBRA_LEVE: this.nivel.sombraLeve, ESPELHO: !!this.nivel.espelho }, () => this.contar?.() ?? {});
    return this.garagem.sentar(id);
  }

  entrou(b) { if (b.carros.length) this.parados.set(b.k, { b, l: null }); }
  saiu(b) { this.parados.delete(b.k); }

  /** Rua fechada pra corrida não tem carro parado no caminho. */
  livrar(percurso) { this.livre = percurso; for (const g of this.parados.values()) g.l = null; }

  /** Nasceu ou voltou pra pista: quem tava estacionado bem ali já foi embora. */
  abrirVaga(x, z) {
    this.vaga = [x, z];
    for (const g of this.parados.values()) for (const c of g.l ?? []) if (Math.hypot(c.pos[0] - x, c.pos[2] - z) < 6.5) c.sumiu = true;
  }

  /** Só resolve inclinação e modelo de quem chegou perto: chao() não é de graça. */
  estacionar({ b }) {
    const l = [], C = b.carros, s = {};
    for (let i = 0; i < C.length; i += 6) {
      const x = C[i] + b.ox, z = C[i + 2] + b.oz, sem = C[i + 4], giro = C[i + 3];
      if (this.vaga && Math.hypot(x - this.vaga[0], z - this.vaga[1]) < 6.5) continue;
      let r = ((sem * 7919) % 997) / 997, m = PARADOS[0][0];
      for (const [id, p] of PARADOS) { m = id; if ((r -= p) < 0) break; }
      const g = this.garagem.pega(m), a = this.livre?.dentro(x, z, 1.4) || !g ? null : this.assentar(x, z, giro, C[i + 1] + 2, g.meta, s);
      if (!a) continue;
      const q = deitar(giro, ...a.n), cor = m === 'firma' ? CORES_RUA[0] : CORES_RUA[(sem * 31) % CORES_RUA.length];
      const c = { m, pos: [a.x, a.y, a.z], q, tinta: tintaDe(cor, m === 'besouro' ? CORES_RUA[0] : [30, 31, 33, 0], aroDe(m, sem)), luz: PARADA, mais: Uint8Array.from([0, (sem * 17) % 120, 65 + (sem % (CHAPAS - 1)), 0]), azar: C[i + 5], parado: true };
      c.rodas = g.meta.rodas.map((w, k) => { const p = qGirar(q, w); return { p: [a.x + p[0], limitar(a.y + p[1], a.chao[k] + g.meta.raio[k] - 0.02, a.chao[k] + g.meta.raio[k] + 0.05), a.z + p[2]], q: k % 2 ? qMult(q, VIRA) : q, e: g.meta.raio[k] / g.meta.raio[0] }; });
      l.push(c);
    }
    return l;
  }

  /** Cada roda no seu chão. Caiu em cima da guia, chega pro lado da rua. Não coube? Fica com duas na calçada, igual todo mundo faz. */
  assentar(x, z, giro, teto, meta, s) {
    const c = Math.cos(giro), k = Math.sin(giro), R = meta.rodas;
    for (let t = 0; ; t++) {
      const y = [], alto = [];
      for (const [lx, , lz] of R) {
        const a = lx + Math.sign(lx) * 0.13;
        if (!this.mundo.chao(x + c * a + k * lz, z - k * a + c * lz, teto, s)) return null;
        y.push(s.y); alto.push(s.tipo === 2 || s.tipo === 3 || s.tipo === 5 || s.tipo === 6);
      }
      const esq = alto[0] || alto[2], dir = alto[1] || alto[3];
      if (esq !== dir && t < 5) { const d = esq ? -0.13 : 0.13; x += c * d; z -= k * d; continue; }
      const f = (y[0] + y[1] - y[2] - y[3]) / 2 / (R[0][2] - R[2][2]), l = (y[0] + y[2] - y[1] - y[3]) / 2 / (R[0][0] - R[1][0]), n = Math.hypot(f, l, 1);
      if (Math.abs(l) > 0.16 || Math.abs(y[0] + y[3] - y[1] - y[2]) > 0.16) return null; // torto demais pra alguém ter parado ali
      return { x, z, y: (y[0] + y[1] + y[2] + y[3]) / 4 - (f * (R[0][2] + R[1][2] + R[2][2] + R[3][2])) / 4, n: [(-l * c - f * k) / n, 1 / n, (l * k - f * c) / n], chao: y };
    }
  }

  por(c, cam) {
    const g = this.garagem.pega(c.m);
    if (!g) return;
    const P = cam.pos, x = c.pos[0] - P[0], y = c.pos[1] - P[1], z = c.pos[2] - P[2], d = Math.hypot(x, y, z), longe = c.parado ? 95 * this.k : 420 * this.k;
    if (d > longe && !c.heroi) return;
    const pl = cam.planos, raio = g.meta.compr * 0.6 + 3;
    if (d > 28) for (let i = 0; i < 24; i += 4) if (pl[i] * x + pl[i + 1] * y + pl[i + 2] * z + pl[i + 3] < -raio) return;
    const zoom = Math.tan(cam.fov / 2) / 0.55, D = (d * zoom) / this.k, bota = (m, rodas) => { for (const w of rodas) m.pilha.por(w.p[0] - P[0], w.p[1] - P[1], w.p[2] - P[2], w.e ?? 1, w.q, c.tinta.roda, w.luz ?? PARADA, c.mais); };
    if (c.heroi) {
      const h = (this.hm ??= {});
      if (h.id !== c.m || (g.c0 && !h.cheio)) largar(h.c), largar(h.r), Object.assign(h, { id: c.m, cheio: !!g.c0, c: dividir(g.c0 ?? g.c1), r: dividir((!this.garagem.leve && g.r0) || g.r1) });
      h.c.pilha.n = h.r.pilha.n = 0;
      const eu = (m) => m.pilha.por(x, y, z, 1, c.q, c.tinta.corpo, c.luz, c.mais);
      this.banco = c.dentro ?? null;
      if (this.banco) { this.banco.m.pilha.n = 0; eu(this.banco.m); } else if (!c.oculto) { eu(h.c); bota(h.r, c.rodas); }
      eu(g.s1); eu(g.s3); bota(g.sr, c.rodas);
      this.usa.add(g);
    } else {
      const lod = g.c0 && D < 13 && this.k > 1 ? 0 : D < this.perto ? 1 : D < 85 ? 2 : 3;
      let m = [g.c0, g.c1, g.c2, g.c3][lod];
      const cama = c.mossas?.length && lod < 2 ? this.leito[this.feridos.length] : null;
      if (cama) { // carro batido sai da fila das cópias: cada um tem o amassado dele
        if (cama.de !== m) { largar(cama.m); cama.m = dividir(m); cama.de = m; }
        m = cama.m;
        m.pilha.n = 0;
        this.feridos.push({ c, m });
      }
      m.pilha.por(x, y, z, 1, c.q, c.tinta.corpo, c.luz, c.mais);
      if (lod < 2) bota(lod ? g.r1 : g.r0, c.rodas);
      // sombra não precisa de maçaneta: malha enxuta de perto, a mais simples de longe
      if (d < 26) g.s2.pilha.por(x, y, z, 1, c.q, c.tinta.corpo, c.luz, c.mais);
      if (d < 90) g.s3.pilha.por(x, y, z, 1, c.q, c.tinta.corpo, c.luz, c.mais);
      this.usa.add(g);
    }
    const ar = c.ar ?? 0; // altura do vão entre o pneu e o chão
    if (d < 130 * this.k) this.sob.d.push(x, y - ar, z, Math.max(0, 1 - ar * 1.4), ...c.q, g.meta.larg / 2 - 0.12, g.meta.compr / 2 - 0.12);
    if (c.parado) return;
    const [lf, lb] = [c.luz[0] / 255, c.luz[1] / 255], F = qGirar(c.q, [0, 0, 1]);
    if (lf > 0.4 && !c.heroi && d < 170 * this.k && this.est.acesas > 0.05) { const n = qGirar(c.q, [0, 0, g.meta.compr / 2]); this.facho.d.push(x + n[0], y + n[1], z + n[2], Math.atan2(F[0], F[2]), ...(c.pista ?? [0, 0, 0, 0]), 34 * lf * this.est.acesas); }
    if (d > 22 && (lf > 0 || lb > 0)) {
      const s = -(F[0] * x + F[1] * y + F[2] * z) / d, frente = s > 0, meta = g.meta, L = (frente ? meta.farol : meta.lanterna) ?? [meta.larg * 0.36, 0.7, frente ? meta.compr / 2 : -meta.compr / 2];
      const cd = frente ? this.candela(lf, s) : (lf > 0 ? 9 : 0) + lb * 90 * -s;
      for (const q of [1, -1]) { const w = qGirar(c.q, [L[0] * q, L[1], L[2] + (frente ? 0.1 : -0.1)]); this.lume.d.push(x + w[0], y + w[1], z + w[2], 1, frente ? 0.93 : 0.05, frente ? 0.82 : 0.03, cd); }
    }
  }

  quadro(cam, dt, est) {
    this.est = est;
    this.banco = null;
    if (this.usa) for (const g of this.usa) for (const n of ['c0', 'r0', 'c1', 'r1', 'c2', 'c3', 's1', 'sr', 's2', 's3']) if (g[n]) g[n].pilha.n = 0;
    if (this.hm) this.hm.c.pilha.n = this.hm.r.pilha.n = 0;
    this.usa = new Set();
    this.feridos.length = 0;
    this.sob.d.length = this.facho.d.length = this.lume.d.length = 0;
    for (const g of this.parados.values()) {
      if (this.mundo.distancia(g.b, cam.pos) > 100 * this.k) continue;
      g.l ??= this.estacionar(g);
      for (const c of g.l) if (!c.sumiu && c.azar < (this.lotacao ?? 0.75)) this.por(c, cam);
    }
    // só cabem 6 no TAA: o meu e os 5 mais perto
    this.moveis.sort((a, b) => (a.pos[0] - cam.pos[0]) ** 2 + (a.pos[2] - cam.pos[2]) ** 2 - (b.pos[0] - cam.pos[0]) ** 2 - (b.pos[2] - cam.pos[2]) ** 2);
    this.moveis.forEach((c, k) => { c.mais[3] = k < 5 ? k + 2 : 0; });
    for (const c of this.moveis) this.por(c, cam);
    if (this.heroi) this.por(this.heroi, cam);
    for (const [x, y, z, k, g, l, c] of this.mundo.pes ?? []) this.sob.d.push(x - cam.pos[0], y - cam.pos[1], z - cam.pos[2], k, 0, Math.sin(g / 2), 0, Math.cos(g / 2), l, c);
    for (const g of this.usa) for (const n of ['c0', 'r0', 'c1', 'r1', 'c2', 'c3', 's1', 'sr', 's2', 's3']) if (g[n]) subirPilha(g[n]);
    if (this.heroi) { subirPilha(this.hm.c); subirPilha(this.hm.r); }
    if (this.banco) { subirPilha(this.banco.m); this.cabine.quadro(dt, this.heroi, this.banco.meta, { chuva: this.heroi.chuva, noite: est.noite }); }
    for (const f of this.feridos) subirPilha(f.m);
    for (const [m, n] of [[this.sob, 10], [this.facho, 9], [this.lume, 7]]) { m.qtd = m.d.length / n; if (!m.qtd) continue; gl.bindBuffer(gl.ARRAY_BUFFER, m.inst); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.d), gl.DYNAMIC_DRAW); }
    this.arredores.quadro(this.heroi?.pos ?? cam.pos, cam.pos, dt, 3400 * est.acesas * this.emissao());
  }

  emissao() { return (this.ceu?.expo ?? 0) * 1e-4; }

  /** Pose de antes e de agora pro TAA não borrar quem anda junto com a câmera. */
  registrar(cam) {
    const P = cam.pos, todos = this.heroi ? [this.heroi, ...this.moveis] : this.moveis;
    for (const c of todos) {
      const agora = matrizDeQP(c.q, [c.pos[0] - P[0], c.pos[1] - P[1], c.pos[2] - P[2]]);
      if (c.mais[3]) { const a = c.antes ?? { q: c.q, p: c.pos }; this.rend.registrarObjeto(c.mais[3], agora, matrizDeQP(a.q, [a.p[0] - P[0], a.p[1] - P[1], a.p[2] - P[2]])); }
      c.antes = { q: [...c.q], p: [...c.pos] };
    }
  }

  sombra(cam, c) {
    if (c > 1 || !this.usa) return;
    gl.disable(gl.CULL_FACE);
    const p = this.p.sombra.usar(), um = (m, n = m.n) => { if (m?.pilha.n) { p.f('uEsc', m.esc); desenhar(m, 0, n, m.pilha.n); } };
    for (const g of this.usa) if (c) um(g.s3); else { um(g.s1, this.banco ? g.s1.opaco : undefined); um(g.sr, g.sr.opaco); um(g.s2); } // de dentro, vidro deixa o sol entrar
    gl.enable(gl.CULL_FACE);
  }

  comum(p) {
    const e = this.rend.espelho;
    if (e) p.tex('tEspelho', e.cubo).vs('uFotos', e.centros);
    return p.vs('uHorizonte', this.arredores.h, 2).tex('tChapa', this.chapas.tex);
  }
  /** Leva os amassados pro sombreador. Roda passa sem nada: ela mora em outro eixo. */
  marcas(p, l = []) {
    this.amasso.fill(0);
    l.forEach(({ p: [x, y, z], n, fundo, larg, altu }, i) => { this.amasso.set([x, y, z, fundo], i * 4); this.amassoD.set([n[0] * (1 + altu), n[1] * (1 + altu), n[2] * (1 + altu), larg], i * 4); });
    return p.vs('uAmasso', this.amasso).vs('uAmassoD', this.amassoD);
  }

  proHeroi(p, c = this.heroi) {
    const { meta: m } = this.garagem.pega(c.m);
    return this.marcas(this.comum(p).v2('uPlanta', m.larg / 2, m.compr / 2).vs('uLampadas', this.arredores.lamp), c.mossas);
  }

  /** Em que altura da tela caem o pé e o topo do para-brisa. */
  faixa(cam) {
    const { q, pos } = this.heroi, { olho, vidro: { o, y, alt } } = this.banco.meta, m = cam.vpLisa;
    return [0.03, alt - 0.03].map((k) => {
      const d = qGirar(q, [olho[0], o[1] + y[1] * k, o[2] + y[2] * k]).map((v, e) => v + pos[e] - cam.pos[e]);
      return 0.5 + (0.5 * (m[1] * d[0] + m[5] * d[1] + m[9] * d[2] + m[13])) / Math.max(m[3] * d[0] + m[7] * d[1] + m[11] * d[2] + m[15], 0.05);
    });
  }

  antes(limpar = false) {
    if (!this.usa || !this.banco) return;
    gl.disable(gl.CULL_FACE);
    this.cabine.vulto(this.proHeroi(this.cabine.p.vulto.usar()), this.banco.m, this.banco.meta, limpar);
    if (!limpar) gl.enable(gl.CULL_FACE);
  }

  opaco(cam) {
    if (!this.usa) return;
    this.registrar(cam);
    gl.disable(gl.CULL_FACE);
    if (this.sob.qtd) {
      // o escuro debaixo do carro entra antes dele. por cima, como é puxado pro olho, cortava o pé do pneu com uma régua
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ZERO);
      this.p.sob.usar();
      desenhar(this.sob, 0, 6, this.sob.qtd);
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    if (this.heroi && this.hm.c.pilha.n) {
      const p = this.proHeroi(this.p.heroi.usar());
      p.f('uEsc', this.hm.c.esc);
      desenhar(this.hm.c, 0, this.hm.c.opaco, 1);
      this.marcas(p.f('uEsc', 1).v2('uPlanta', 0, 0));
      desenhar(this.hm.r, 0, this.hm.r.opaco, this.hm.r.pilha.n);
    }
    if (this.banco) {
      this.antes(true);
      this.cabine.opaco(this.proHeroi(this.cabine.p.carro.usar()), this.banco.m, this.banco.meta, this.rend.retro);
    }
    for (const { c, m } of this.feridos) { this.proHeroi(this.p.heroi.usar(), c).f('uEsc', m.esc); desenhar(m, 0, m.opaco, 1); }
    const p = this.comum(this.p.corpo.usar());
    for (const g of this.usa) for (const [n, tudo] of [['c0', 0], ['r0', 0], ['c1', 0], ['r1', 0], ['c2', 1], ['c3', 1]]) {
      const m = g[n];
      if (!m?.pilha.n) continue;
      p.f('uEsc', m.esc).f('uSalao', g.meta.compr > 9 ? 1 : 0);
      desenhar(m, 0, tudo ? m.n : m.opaco, m.pilha.n);
    }
    gl.enable(gl.CULL_FACE);
  }

  /** Quem vem atrás aparece no retrovisor. A foto tem uns 500 pontos de largura, malha de longe resolve. */
  /** Quanto o farol acende no olho de quem vê. De dia o msm farol é só um ponto claro, e antes ele pintava o carro inteiro de branco. */
  candela(lf, s) { const v = Math.max(s, 0); return (lf * lf * 900 * v ** 1.5 + lf * 14000 * v ** 18) * (0.05 + 0.95 * saturar(this.est?.acesas ?? 0)); }

  refletir(cam, L, retro) {
    if (!retro) return;
    const P = cam.pos, o = cam.olho, F = cam.frente, usa = new Set(), luz = [], por = (c, alc) => {
      const g = this.garagem.pega(c.m), x = c.pos[0] - P[0], y = c.pos[1] - P[1], z = c.pos[2] - P[2], dx = x - o[0], dy = y - o[1], dz = z - o[2], f = dx * F[0] + dy * F[1] + dz * F[2];
      if (!g || f < 1 || f > alc || dx * dx + dz * dz > (f * 1.3 + 4) ** 2) return;
      const m = f < 28 ? (g.v2 ??= dividir(g.c2)) : (g.v3 ??= dividir(g.c3)), lf = c.luz[0] / 255;
      if (!usa.has(m)) { usa.add(m); m.pilha.n = 0; }
      // o número do carro mora no alfa e o espelho lê alfa como céu: quem vinha atrás virava fantasma branco
      semId.set(c.mais); semId[3] = 0;
      m.pilha.por(x, y, z, 1, c.q, c.tinta.corpo, c.luz, semId);
      if (c.parado || lf <= 0 || f < 5) return;
      const Z = qGirar(c.q, [0, 0, 1]), cd = this.candela(lf, -(Z[0] * dx + Z[1] * dy + Z[2] * dz) / Math.hypot(dx, dy, dz)) * 0.5 * saturar((f - 4) / 18);
      for (const q of [1, -1]) { const w = qGirar(c.q, [(g.meta.farol?.[0] ?? 0.6) * q, g.meta.farol?.[1] ?? 0.7, g.meta.compr / 2 + 0.1]); luz.push(x + w[0], y + w[1], z + w[2], 1, 0.93, 0.82, cd); }
    };
    for (const c of this.moveis) por(c, L * 0.6);
    for (const g of this.parados.values()) for (const c of g.l ?? []) if (!c.sumiu && c.azar < (this.lotacao ?? 0.75)) por(c, 80);
    if (!usa.size) return;
    gl.disable(gl.CULL_FACE);
    const p = this.comum(this.p.corpo.usar());
    for (const m of usa) { subirPilha(m); p.f('uEsc', m.esc).f('uSalao', 0); desenhar(m, 0, m.n, m.pilha.n); }
    gl.enable(gl.CULL_FACE);
    if (!luz.length) return;
    this.lumeR ??= (() => { const b = gl.createBuffer(); return Object.assign(criarMalha([{ buffer: b, passo: 28, campos: [[0, 3, gl.FLOAT, 0], [1, 4, gl.FLOAT, 12]] }], null, gl.POINTS), { inst: b }); })();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lumeR.inst);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(luz), gl.DYNAMIC_DRAW);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    this.p.lume.usar().v3('uBloco', 0, 0, 0).v4('uForca', 0, cam.altPx / (2 * Math.tan(cam.fov / 2)), 2, 2600);
    desenhar(this.lumeR, 0, luz.length / 7);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  transparente(cam) {
    if (!this.usa) return;
    gl.disable(gl.CULL_FACE);
    if (this.facho.qtd) { this.p.facho.usar(); desenhar(this.facho, 0, this.facho.n, this.facho.qtd); }
    const p = this.comum(this.p.vidro.usar());
    for (const g of this.usa) for (const n of ['r0', 'r1', 'c0', 'c1']) { const m = g[n]; if (m?.pilha.n && m.n > m.opaco) { p.f('uEsc', m.esc); desenhar(m, m.opaco, m.n - m.opaco, m.pilha.n); } }
    for (const { c, m } of this.feridos) { this.proHeroi(this.p.vidroH.usar(), c).f('uEsc', m.esc); desenhar(m, m.opaco, m.n - m.opaco, 1); }
    if (this.heroi && this.hm.r.pilha.n && this.hm.r.n > this.hm.r.opaco) {
      this.marcas(this.proHeroi(this.p.vidroH.usar()).f('uEsc', 1).v2('uPlanta', 0, 0));
      desenhar(this.hm.r, this.hm.r.opaco, this.hm.r.n - this.hm.r.opaco, this.hm.r.pilha.n);
    }
    if (this.heroi && this.hm.c.pilha.n) { this.proHeroi(this.p.vidroH.usar()).f('uEsc', this.hm.c.esc); desenhar(this.hm.c, this.hm.c.opaco, this.hm.c.n - this.hm.c.opaco, 1); }
    if (this.banco) this.cabine.vidro(this.banco.m, this.banco.meta, 1, this.faixa(cam), this.heroi?.mossas);
    if (this.lume.qtd) {
      this.p.lume.usar().v3('uBloco', 0, 0, 0).v4('uForca', 0, cam.altPx / (2 * Math.tan(cam.fov / 2)), 8, 2600);
      gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
      desenhar(this.lume, 0, this.lume.qtd);
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    }
    gl.enable(gl.CULL_FACE);
  }
}
// RNCWEB
