// O céu inteiro: atmosfera, nuvens, sombra de nuvem, luz ambiente e exposição. Tudo parcelado pra não engasgar celular.
import { gl, programa, criarTextura, criarAlvo, usarAlvo, telaCheia, amarrar, gerarMips, criarMalha, desenhar, UNIDADES } from '../motor/gl.js';
import { aproximar, limitar, misturar, ponto, saturar, suavizar } from '../base/matematica.js';
import { baixar } from '../base/baixar.js';

// unidade de luz do jogo: 1 = 10 mil lux. Sol fora da atmosfera dá uns 133 mil
const SOL_FORA = [14.26, 12.59, 12.5];
const R0 = 6360, R1 = 6460;
const lum = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;

function transmitancia(elSen, h, ar) {
  const r = R0 + h, fim = -r * elSen + Math.sqrt(Math.max(r * r * (elSen * elSen - 1) + R1 * R1, 0)), od = [0, 0, 0];
  let ant = 0;
  for (let i = 1; i <= 40; i++) {
    const t = fim * (i / 40) ** 2, m = (t + ant) / 2, dt = t - ant, y = Math.max(Math.sqrt(r * r + m * m + 2 * r * elSen * m) - R0, 0);
    const dr = Math.exp(-y / 8), dm = ar[0] * Math.exp(-y / ar[1]) + 3.6e-3 * Math.exp(-y / 1.2), pinta = suavizar(0.7, 0.13, ar[0]), oz = Math.max(0, 1 - Math.abs(y - 25) / 15);
    od[0] += dt * (7.076e-3 * dr + dm * (1 - 0.12 * pinta) + 2.602e-3 * oz);
    od[1] += dt * (14.272e-3 * dr + dm + 1.759e-3 * oz);
    od[2] += dt * (32.714e-3 * dr + dm * (1 + 0.24 * pinta) + 0.066e-3 * oz);
    ant = t;
  }
  return od.map((v) => Math.exp(-v));
}

// medido no próprio shader: quanto do céu fecha pra cada valor do campo. assim 40% no boletim é 40% na tela
const COBERTURA = [[0, 0.1], [0.01, 0.15], [0.03, 0.25], [0.09, 0.35], [0.21, 0.45], [0.4, 0.55], [0.58, 0.65], [0.71, 0.75], [0.83, 0.85], [0.95, 1], [1, 1.25]];
function coberturaParaCampo(c) {
  for (let i = 1; i < COBERTURA.length; i++) if (c <= COBERTURA[i][0]) return misturar(COBERTURA[i - 1][1], COBERTURA[i][1], (c - COBERTURA[i - 1][0]) / (COBERTURA[i][0] - COBERTURA[i - 1][0]));
  return 1.25;
}

export class Ceu {
  constructor(nivel) {
    const hdr = 'RGBA16F';
    this.nivel = nivel;
    this.trans = criarTextura({ formato: hdr, larg: 256, alt: 64 });
    this.multi = criarTextura({ formato: hdr, larg: 32, alt: 32 });
    this.limpo = criarTextura({ formato: hdr, larg: 384, alt: 128, niveis: 6, borda: 'repete', bordaV: 'prende' });
    this.aereo = criarTextura({ formato: hdr, tipo: '3D', larg: 32, alt: 32, prof: 24 });
    this.junto = criarTextura({ formato: hdr, larg: 512, alt: 128, niveis: 7, borda: 'repete', bordaV: 'prende' });
    this.nuvens = [0, 1].map(() => criarTextura({ formato: hdr, larg: nivel.nuvemL, alt: nivel.nuvemL / 4, borda: 'repete', bordaV: 'prende' }));
    this.sombra = criarTextura({ formato: 'RGBA8', larg: 256, alt: 256 });
    this.forma = criarTextura({ formato: 'RGBA8', tipo: '3D', larg: 128, alt: 128, prof: 32, borda: 'repete' });
    this.fino = criarTextura({ formato: 'RGBA8', tipo: '3D', larg: 64, alt: 64, prof: 64, borda: 'repete' });
    this.a = {
      trans: criarAlvo({ cor: [this.trans] }), multi: criarAlvo({ cor: [this.multi] }), limpo: criarAlvo({ cor: [this.limpo] }), junto: criarAlvo({ cor: [this.junto] }), mini: criarAlvo({ cor: [this.junto], nivel: 4 }), miniLimpo: criarAlvo({ cor: [this.limpo], nivel: 5 }),
      sombra: criarAlvo({ cor: [this.sombra] }), nuvens: this.nuvens.map((t) => criarAlvo({ cor: [t] })), aereo: Array.from({ length: 24 }, (_, i) => criarAlvo({ cor: [this.aereo], camada: i })),
    };
    this.p = Object.fromEntries(['trans', 'multi', 'ceu_limpo', 'aereo_fatia', 'nuvem_ruido', 'nuvens', 'nuvem_sombra', 'ceu_junto', 'ceu_tela', 'estrelas'].map((n) => [n, programa(n, n === 'ceu_tela' ? { NUVEM_FINA: nivel.lente ? 2 : 1 } : undefined)]));
    this.ar = [0.05, 1.2, 0.93, 0.8];
    this.arFeito = null;
    this.escala = 0;
    this.expo = 0;
    this.fotos = [null, null];
    this.vez = 0;
    this.peso = 0;
    this.coluna = 0;
    this.fase = 'desenha';
    this.fatia = 0;
    this.n = 0;
    this.sh = new Float32Array(36);
    this.tomChao = [0.15, 0.14, 0.12];
    this.shBruto = this.chaoRad = this.ceuMedio = null;
    this.vento = [Math.random() * 40, Math.random() * 40, Math.random() * 8];
    this.sombraFoto = null;
    this.pbo = gl.createBuffer();
    this.cerca = null;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, 32 * 8 * 16 + 12 * 4 * 16, gl.STREAM_READ);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  }

  async carregar() {
    const [est, lua] = await Promise.all([baixar('ceu/estrelas.bin').then((r) => r.arrayBuffer()), baixar('ceu/lua.webp').then((r) => r.blob()).then((b) => createImageBitmap(b, { imageOrientation: 'flipY' }))]);
    const d = new DataView(est), n = est.byteLength / 6, f = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) f.set([d.getUint16(i * 6, true) / 65535, d.getInt16(i * 6 + 2, true) / 32767, d.getUint8(i * 6 + 4) / 255, d.getUint8(i * 6 + 5) / 255], i * 4);
    this.estrelas = criarMalha([{ dados: f, passo: 16, campos: [[0, 2, gl.FLOAT, 0], [1, 2, gl.FLOAT, 8]] }], null, gl.POINTS);
    this.estrelas.n = n;
    this.luaTex = criarTextura({ formato: 'RGBA8', larg: 256, alt: 256, dados: lua });
  }

  gerarRuido() {
    const p = this.p.nuvem_ruido.usar();
    for (const [t, prof, fino] of [[this.forma, 32, 0], [this.fino, 64, 1]]) {
      p.f('uFino', fino);
      for (let i = 0; i < prof; i++) {
        const a = criarAlvo({ cor: [t], camada: i });
        usarAlvo(a);
        p.f('uFatia', (i + 0.5) / prof);
        telaCheia();
        gl.deleteFramebuffer(a.id);
      }
    }
  }

  /** Traduz o boletim do tempo em números de atmosfera. */
  meteorologia(v, dt) {
    const gama = Math.log(Math.max(v.umid, 20) / 100) + (17.62 * v.temp) / (243.12 + v.temp), orvalho = (243.12 * gama) / (17.62 - gama);
    const chove = saturar(v.chuva / 4), cheio = suavizar(0.55, 0.95, v.baixa);
    this.nuv = {
      base: limitar(0.125 * (v.temp - orvalho), 0.45, 1.9) * misturar(1, 0.7, chove),
      esp: misturar(misturar(1.25, 0.8, cheio), 2.4, chove) * (v.codigo >= 95 ? 1.5 : 1),
      cob: coberturaParaCampo(v.baixa), real: v.baixa, ext: misturar(24, 34, Math.max(chove, cheio * 0.4)), tipo: misturar(1, 0.25, cheio * (1 - chove * 0.6)),
    };
    const vis = Math.max(v.visib, 90) / 1000;
    const umido = 0.058 + 0.075 * suavizar(50, 97, v.umid);
    // visibilidade de estação satura em 24 km, então acima disso quem manda é a umidade
    this.ar[0] = Math.max(umido, vis < 20 ? 3.0 / vis : 0);
    this.ar[1] = vis < 2 ? 0.16 : vis < 8 ? 0.6 : 1.2;
    const ang = (v.direcao * Math.PI) / 180, vel = (v.vento * 1.7 + 1.5) / 1000;
    this.vento[0] += Math.sin(ang) * vel * dt;
    this.vento[1] -= Math.cos(ang) * vel * dt;
    this.vento[2] += dt * 0.00035 * (1 + this.nuv.tipo);
  }

  /** Quem manda na luz agora: o sol até sumir de vez, dps a lua. */
  luzes(a, cidade) {
    const sol = a.sol, lua = a.lua, magLua = -12.73 + 0.026 * Math.abs(lua.fase) + 4e-9 * lua.fase ** 4;
    // olho no escuro enxerga muito mais que câmera, daí o empurrão
    const forcaLua = 10 ** ((-14.18 - magLua) / 2.5) * 1e-4 * 5 * suavizar(-1.5, 2, lua.el);
    const noite = sol.el < -7 && forcaLua > 2e-7;
    const el = noite ? lua.el : sol.el, dir = noite ? lua.dir : sol.dir;
    const fora = noite ? [forcaLua * 0.86, forcaLua * 0.94, forcaLua] : SOL_FORA.map((c) => c / sol.dist ** 2);
    const some = noite ? 1 : suavizar(-0.75, 0.35, sol.el);
    const T = transmitancia(Math.sin((Math.max(el, -0.25) * Math.PI) / 180), 0.02, this.ar), Tn = transmitancia(Math.max(dir[1], -0.015), 1.8, this.ar);
    // com o sol já sumido aqui embaixo, a nuvem lá em cima ainda pega fogo
    const someN = noite ? 1 : suavizar(-2.6, -0.4, sol.el);
    this.noite = noite;
    this.solEl = sol.el;
    this.astro = { dir, el, fora, direta: fora.map((c, i) => c * T[i] * some), nuvem: fora.map((c, i) => c * Tn[i] * someN) };
    this.outro = noite ? { dir: sol.dir, fora: SOL_FORA } : { dir: lua.dir, fora: sol.el < 3 ? [forcaLua * 0.86, forcaLua * 0.94, forcaLua] : [0, 0, 0] };
    const escuro = suavizar(2, -8, sol.el);
    this.clarao = [1, 0.83, 0.64].map((c) => c * (1e-7 + 8.5e-6 * cidade) * escuro * (1 + 1.6 * this.nuv.real));
    this.brilhoNoite = 5.5e-7 * escuro;
  }

  /** Fotômetro: luz no plano do chão + pra onde a câmera aponta. Mirar no sol fecha o diafragma, igual câmera de verdade. */
  medir(posteAqui, acesas, frente) {
    const s = this.shBruto, ceu = s ? Math.PI * Math.max(lum([0, 1, 2].map((c) => s[c] + s[4 + c] - s[24 + c] - s[32 + c])), 0) : lum(this.astro.direta) * 0.12 + this.brilhoNoite;
    const dir = lum(this.astro.direta) * Math.max(this.astro.dir[1], 0) * (1 - this.nuv.real * 0.72);
    this.luzCeu = ceu;
    const [x, y, z] = frente ?? [0, 1, 0], m = (c) => s[c] + s[4 + c] * y + s[8 + c] * z + s[12 + c] * x + s[16 + c] * x * y + s[20 + c] * y * z + s[24 + c] * (3 * z * z - 1) + s[28 + c] * x * z + s[32 + c] * (x * x - y * y);
    const mira = s ? Math.PI * Math.max(lum([m(0), m(1), m(2)]), 0) : ceu;
    return ceu * 0.6 + mira * 0.5 + dir + acesas * (2.1e-4 + 1.3e-3 * posteAqui);
  }

  /** Quanto a câmera abre ou fecha em cima da conta do céu, olhando a imagem que saiu. De noite quase não mexe: noite tem que ser noite. */
  olho(base) {
    if (!this.imagem) return 1;
    // hora dourada é mais escura que o meio-dia e tem que parecer. subindo cedo demais, o céu de costas pro sol virava piscina
    const dia = suavizar(-6, 20, this.solEl), quer = misturar(0.085, 0.25, dia) * (1 - 0.32 * this.nuv.real * dia), sobra = quer / Math.max(this.imagem * base, 1e-3);
    // no escuro quase não abre, mas fecha com vontade: farol batendo em muro branco não pode transformar 21h em meio-dia
    const abre = limitar(sobra ** misturar(sobra < 1 ? 0.75 : 0.3, 0.64, dia), misturar(0.3, 0.5, dia), 2.7);
    // rua na sombra com prédio branco no sol: abrir pra uma é torrar o outro. o lado claro tem direito a voto
    const torra = (this.claroes ?? 0) * base * abre / 1.15;
    return abre * (torra > 1 ? torra ** (-0.62 * dia) : 1);
  }

  exposicao(E, dt, pulou) {
    const l = Math.log10(Math.max(E, 1.6e-4));
    const pts = [[-3.8, 0.36], [-3, 0.68], [-2, 1.1], [-1, 1.38], [0, 1.9], [0.8, 2.3], [1.2, 2.35]];
    let k = pts[0][1];
    for (let i = 1; i < pts.length; i++) if (l > pts[i - 1][0]) k = misturar(pts[i - 1][1], pts[i][1], saturar((l - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0])));
    const base = (Math.PI / 10 ** l) * k, alvo = base * this.olho(base);
    this.expo = this.expo ? Math.exp(aproximar(Math.log(this.expo), Math.log(alvo), this.corre > 0 ? 9 : 0.9, dt)) : alvo;
    if (pulou && alvo < this.expo) this.expo = alvo; // saiu da noite direto pro meio-dia: fecha o olho na hora, senão é meio segundo de tela branca
    this.corre = Math.max((this.corre ?? 0) - dt, 0);
  }

  comuns(p) {
    const [a, o] = [this.astro, this.outro], e = this.escala;
    p.usar().vs('uAr', this.ar).v4('uAstro', ...a.dir, 1 - 0.75 * this.nuv.real).v4('uAstroCor', ...a.fora.map((c) => c * e), this.brilhoNoite * e);
    p.v4('uAstro2', ...o.dir, 0).v4('uAstro2Cor', ...o.fora.map((c) => c * e), 0).v4('uCidade', ...this.clarao.map((c) => c * e), 0.03);
    p.tex('tTrans', this.trans).tex('tMulti', this.multi);
    return p;
  }

  campo(p) {
    const n = this.nuv;
    p.v4('uNuvA', n.base, n.esp, n.cob, n.ext).v4('uNuvB', this.vento[0], this.vento[1], this.vento[2], n.tipo).tex('tForma', this.forma).tex('tFino', this.fino);
    return p;
  }

  fazerAr() {
    usarAlvo(this.a.trans);
    this.comuns(this.p.trans);
    telaCheia();
    usarAlvo(this.a.multi);
    this.comuns(this.p.multi);
    telaCheia();
    this.arFeito = [...this.ar];
  }

  fazerLimpo() {
    usarAlvo(this.a.limpo);
    this.comuns(this.p.ceu_limpo);
    telaCheia();
    gerarMips(this.limpo);
    this.solFeito = [...this.astro.dir];
  }

  fazerAereo(n) {
    const p = this.comuns(this.p.aereo_fatia);
    for (let i = 0; i < n; i++) {
      usarAlvo(this.a.aereo[this.fatia]);
      p.f('uFatia', (this.fatia + 0.5) / 24);
      telaCheia();
      this.fatia = (this.fatia + 1) % 24;
    }
  }

  fazerNuvem(cam, colunas) {
    const alvo = 1 - this.vez, a = this.a.nuvens[alvo], L = a.larg;
    if (this.coluna === 0) this.fotos[alvo] = { olho: [cam[0] / 1000, cam[2] / 1000], vento: [...this.vento], escala: this.escala, nuv: { ...this.nuv }, astro: this.astro, k: this.escala, semente: this.n % 61 };
    const f = this.fotos[alvo], e = f.k, n = Math.min(colunas, L - this.coluna);
    usarAlvo(a);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(this.coluna, 0, n, a.alt);
    const p = this.p.nuvens.usar(), topo = [0, 1, 2].map((c) => (this.ceuMedio?.[c] ?? this.astro.nuvem[c] * 0.05 + this.brilhoNoite) * e), chaoL = [0, 1, 2].map((c) => ((this.chaoRad?.[c] ?? this.astro.direta[c] * 0.04) + this.clarao[c] * 2.4) * e);
    amarrar(UNIDADES.tAereo, this.aereo);
    p.v4('uNuvA', f.nuv.base, f.nuv.esp, f.nuv.cob, f.nuv.ext).v4('uNuvB', f.vento[0], f.vento[1], f.vento[2], f.nuv.tipo).tex('tForma', this.forma).tex('tFino', this.fino);
    p.v4('uAstro', ...f.astro.dir, 1).v4('uSolNuv', ...f.astro.nuvem.map((c) => c * e), 0).v4('uCeuTopo', ...topo, 0).v4('uCeuChao', ...chaoL, 0);
    p.v4('uMedia', this.media, this.alta, f.semente, e / this.escala).v4('uOlho', f.olho[0], f.olho[1], cam[1] / 1000 + 0.002, 0);
    telaCheia();
    gl.disable(gl.SCISSOR_TEST);
    this.coluna += n;
    if (this.coluna >= L) {
      this.coluna = 0;
      this.fase = 'troca';
    }
  }

  fazerSombra(cam) {
    usarAlvo(this.a.sombra);
    const p = this.campo(this.p.nuvem_sombra.usar());
    p.v4('uAstro', ...this.astro.dir, 1).v4('uOlho', cam[0] / 1000, cam[2] / 1000, 0, 0).v4('uMedia', this.media, this.alta, 0, 0).f('uLadoKm', 24);
    telaCheia();
    this.sombraFoto = { olho: [cam[0], cam[2]], vento: [this.vento[0], this.vento[1]], quando: this.n };
  }

  uniNuvem(p, cam) {
    const [a, b] = [this.fotos[this.vez], this.fotos[1 - this.vez] ?? this.fotos[this.vez]];
    const d = (f) => [cam[0] / 1000 - f.olho[0] + this.vento[0] - f.vento[0], cam[2] / 1000 - f.olho[1] + this.vento[1] - f.vento[1]];
    const troca = this.fase === 'troca';
    p.v4('uDesl', ...d(a), ...(troca ? d(b) : d(a))).v4('uMist', troca ? this.peso : 0, this.nuv.base + this.nuv.esp * 0.35, this.expoCeu / a.k, this.expoCeu / b.k);
    p.tex('tNuvemA', this.nuvens[this.vez]).tex('tNuvemB', troca ? this.nuvens[1 - this.vez] : this.nuvens[this.vez]);
    return p;
  }

  fazerJunto(cam) {
    usarAlvo(this.a.junto);
    this.expoCeu = this.escala;
    const p = this.uniNuvem(this.p.ceu_junto.usar(), cam).tex('tCeuLimpo', this.limpo).f('uFatorCeu', 1);
    telaCheia();
    gerarMips(this.junto);
    this.juntoEscala = this.escala;
    if (!this.cerca) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.a.mini.id);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
      gl.readPixels(0, 0, 32, 8, gl.RGBA, gl.FLOAT, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.a.miniLimpo.id);
      gl.readPixels(0, 0, 12, 4, gl.RGBA, gl.FLOAT, 32 * 8 * 16);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      this.cerca = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      this.cercaEscala = this.escala;
      gl.flush();
    }
  }

  lerSH(espera) {
    if (!this.cerca) return;
    if (!espera && gl.getSyncParameter(this.cerca, gl.SYNC_STATUS) !== gl.SIGNALED) return;
    gl.deleteSync(this.cerca);
    this.cerca = null;
    const px = new Float32Array(32 * 8 * 4 + 12 * 4 * 4), r = new Float64Array(36), k = 1 / this.cercaEscala;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    // já sai convoluído com o cosseno: o shader só avalia o polinômio
    const K = [0.0795775, 0.1591549, 0.1591549, 0.1591549, 0.2984155, 0.2984155, 0.024868, 0.2984155, 0.0746039];
    const somar = (x, y, z, w, c) => {
      const pol = [1, y, z, x, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y];
      for (let i = 0; i < 9; i++) for (let q = 0; q < 3; q++) r[i * 4 + q] += w * K[i] * pol[i] * c[q];
    };
    const cima = [0, 0, 0];
    for (let j = 0; j < 8; j++) {
      const v0 = j / 8, v1 = (j + 1) / 8, e0 = v0 * v0 * 1.5708, e1 = v1 * v1 * 1.5708, w = (Math.sin(e1) - Math.sin(e0)) * (Math.PI / 16), em = Math.asin((Math.sin(e0) + Math.sin(e1)) / 2);
      for (let i = 0; i < 32; i++) {
        const az = ((i + 0.5) / 32 - 0.5) * 2 * Math.PI, o = (j * 32 + i) * 4, c = [px[o] * k, px[o + 1] * k, px[o + 2] * k];
        somar(Math.cos(az) * Math.cos(em), Math.sin(em), Math.sin(az) * Math.cos(em), w, c);
        for (let q = 0; q < 3; q++) cima[q] += c[q] * w * Math.sin(em);
      }
    }
    if (!Number.isFinite(cima[0])) return;
    // meia esfera de baixo: chão devolvendo a luz que recebeu
    const sen = Math.max(this.astro.dir[1], 0) * (1 - this.nuv.real * 0.7);
    this.chaoRad = this.tomChao.map((a, q) => (a * (cima[q] + this.astro.direta[q] * sen)) / Math.PI);
    for (let j = 0; j < 6; j++) {
      const y0 = j / 6, y1 = (j + 1) / 6, y = -(y0 + y1) / 2, h = Math.sqrt(1 - y * y);
      for (let i = 0; i < 12; i++) somar(Math.cos((i * Math.PI) / 6) * h, y, Math.sin((i * Math.PI) / 6) * h, (Math.PI / 6) * (y1 - y0), this.chaoRad);
    }
    this.shBruto = Array.from(r);
    // média do céu sem nuvem: é ela que ilumina o topo da nuvem. usar o céu pronto aqui realimenta e estoura
    this.ceuMedio = [0, 1, 2].map((q) => {
      let soma = 0;
      for (let j = 0; j < 4; j++) for (let i = 0; i < 12; i++) soma += px[1024 + (j * 12 + i) * 4 + q] * [0.0975, 0.2852, 0.3893, 0.228][j];
      return (soma * k) / 12;
    });
  }

  /** Primeira vez: faz tudo de uma vez, com respiro entre as partes pra barra de carregamento andar. */
  async aquecer(q, est, aoAndar, respiro = () => new Promise((r) => setTimeout(r))) {
    this.atualizarNumeros(est, 0);
    q.por('Sol', ...this.astro.dir, 0);
    q.enviar(0);
    this.shBruto = this.chaoRad = this.ceuMedio = null;
    if (this.cerca) gl.deleteSync(this.cerca); // leitura pendente do céu antigo contaminava o novo
    this.cerca = null;
    this.expo = 0;
    this.exposicao(this.medir(0, 0), 0);
    if (!this.temRuido) this.gerarRuido();
    this.temRuido = true;
    aoAndar?.(0.15);
    await respiro();
    for (let volta = 0; volta < 2; volta++) {
      this.escolherEscala();
      this.fazerAr();
      this.fazerLimpo();
      this.fazerAereo(24);
      this.vez = 1;
      this.fotos[1] = null;
      const L = this.nivel.nuvemL;
      // 1ª volta só pra descobrir a luz ambiente: céu de uma passada já basta
      for (this.coluna = 0, this.fase = 'desenha'; this.fase === 'desenha';) {
        this.fazerNuvem(est.cam, L / 8);
        gl.flush();
        aoAndar?.(0.15 + 0.4 * (volta + this.coluna / L));
        await respiro();
      }
      this.vez = 0;
      this.fase = 'desenha';
      this.fazerJunto(est.cam);
      // espera a placa sem travar a tela, senão a barra congela bem no finalzinho
      for (let n = 0; n < 500 && this.cerca && gl.getSyncParameter(this.cerca, gl.SYNC_STATUS) !== gl.SIGNALED; n++) await new Promise((r) => setTimeout(r, 4));
      this.lerSH(true);
      this.expo = 0;
      this.exposicao(this.medir(est.poste ?? 0, est.acesas ?? 0, est.frente), 0);
    }
    this.fazerSombra(est.cam);
    aoAndar?.(1);
  }

  escolherEscala() {
    const e = 4 ** Math.round(Math.log(this.expo * 0.6) / Math.log(4));
    if (!this.escala || Math.abs(Math.log(this.expo * 0.6 / this.escala)) > 1.0) {
      this.escala = e;
      return true;
    }
    return false;
  }

  atualizarNumeros(est, dt) {
    this.meteorologia(est.clima, dt);
    this.media = est.clima.media;
    this.alta = est.clima.alta;
    this.clarear = est.clarao ?? 0;
    this.tomChao = est.chao ?? this.tomChao;
    this.luzes(est.astros, est.cidade);
  }

  /** est: { astros, clima, cam, cidade, poste, acesas } */
  quadro(est, dt) {
    this.n++;
    const eraNoite = this.noite;
    this.atualizarNumeros(est, dt);
    this.lerSH(false);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    // hora ou clima trocado no menu: refaz tudo agora. esperar o conta-gotas dava 20:30 com céu de tarde
    const pulou = (this.solFeito && ponto(this.astro.dir, this.solFeito) < 0.99994) || est.clima.pulo;
    est.clima.pulo = false;
    // duas voltas de nuvem: a primeira não pode herdar a claridade antiga, a segunda já se ilumina com o céu novo
    if (pulou) Object.assign(this, { pressa: 2, fase: 'desenha', peso: 0, coluna: 0, corre: 1.6, chaoRad: null, ceuMedio: null });
    this.exposicao(this.medir(est.poste, est.acesas, est.frente), dt, pulou);
    const virou = this.escolherEscala() || eraNoite !== this.noite || pulou;
    if (virou || !this.arFeito || Math.abs(this.ar[0] / this.arFeito[0] - 1) > 0.04 || Math.abs(this.ar[1] - this.arFeito[1]) > 0.02) {
      this.fazerAr();
      this.fazerLimpo();
      this.fazerAereo(24);
    } else if (ponto(this.astro.dir, this.solFeito) < 0.9999995 && this.n % 90 === 0) this.fazerLimpo();
    else if (this.n % 2 === 0) this.fazerAereo(2);
    let trocou = false;
    if (this.fase === 'troca') {
      this.peso += this.pressa ? 1 : dt / 3.5;
      if (this.peso >= 1) {
        this.peso = 0;
        this.vez = 1 - this.vez;
        this.fase = 'desenha';
        trocou = this.pressa > 0;
        if (trocou) this.pressa--;
      }
    } else this.fazerNuvem(est.cam, this.pressa ? this.nivel.nuvemL / 8 : this.nivel.colunas);
    if (trocou || (!this.pressa && (this.n % 8 === 3 || virou))) {
      if (trocou && this.cerca) { gl.deleteSync(this.cerca); this.cerca = null; }
      this.fazerJunto(est.cam);
      if (trocou) this.lerSH(true);
    }
    if (pulou || this.n - this.sombraFoto.quando > 200) this.fazerSombra(est.cam);
  }

  /** Preenche a parte do céu no bloco uniforme. */
  uniformes(q, cam) {
    const e = this.expo, a = this.astro, s = this.shBruto;
    q.por('Sol', ...a.dir, this.noite ? 1 : 0);
    q.por('SolCor', ...a.direta.map((c) => c * e), e / this.escala);
    for (let i = 0; i < 36; i++) this.sh[i] = s ? s[i] * e : 0;
    // relâmpago: clareia tudo de uma vez, azulado, e a câmera não tem tempo de se defender
    if (this.clarear > 0.01) { const s = Float32Array.from(this.sh); [0.27, 0.31, 0.4].forEach((c, i) => { s[i] += c * this.clarear; }); q.por('SH', s); } else q.por('SH', this.sh);
    const f = this.sombraFoto, larg = 24000;
    q.por('Nuvem', cam[0] - f.olho[0] + (this.vento[0] - f.vento[0]) * 1000 + larg / 2, cam[2] - f.olho[1] + (this.vento[1] - f.vento[1]) * 1000 + larg / 2, 1 / larg, 1);
    q.por('Chao', ...(this.chaoRad ?? [0.1, 0.1, 0.1]).map((c) => c * e), 0);
    this.fatorReflexo = e / (this.juntoEscala || this.escala);
  }

  amarrarGlobais() {
    amarrar(UNIDADES.tAereo, this.aereo);
    amarrar(UNIDADES.tCeu, this.junto);
    amarrar(UNIDADES.tNuvemSombra, this.sombra);
  }

  /** Desenha o céu no fundo da cena (profundidade máxima). */
  pintar(cam, est, pixel, angulo) {
    const A = est.astros, e = this.expo;
    this.expoCeu = e;
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);
    const p = this.uniNuvem(this.p.ceu_tela.usar(), cam.pos).tex('tCeuLimpo', this.limpo).f('uPixel', angulo).f('uFatorCeu', e / this.escala).tex('tFino', this.fino).v3('uAncora', (cam.pos[0] / 1000 + this.vento[0]) % 100, (cam.pos[2] / 1000 + this.vento[1]) % 100, 1 - this.nuv.tipo);
    const T = transmitancia(Math.sin((Math.max(A.sol.el, -0.4) * Math.PI) / 180), 0.02, this.ar);
    p.v4('uDisco', ...A.sol.dir, Math.cos((A.sol.raio * Math.PI) / 180)).v4('uDiscoCor', ...SOL_FORA.map((c, i) => Math.min(c * T[i] * 14700 * e, 900 * (0.15 + 0.85 * T[i]))), 0);
    const Tl = transmitancia(Math.max(A.lua.dir[1], -0.01), 0.02, this.ar), noite = suavizar(6, -6, A.sol.el);
    // lua cheia tem 2.500 cd/m². de dia ela aparece lavada no azul, de noite a câmera segura pra não virar farol
    const bl = Math.min(0.25 * e, misturar(0.55, 2.6, noite)) * suavizar(-0.6, 0.4, A.lua.el);
    p.v4('uLua', ...A.lua.dir, (A.lua.raio * Math.PI) / 180).v4('uLuaCor', ...Tl.map((t) => t * bl * 1.5), 0).v3('uLuaCima', ...A.polo).tex('tLua', this.luaTex);
    p.v3('uLuaLuz', ...A.sol.dir);
    const vl = this.brilhoNoite * e * 54 * (1 - 0.93 * est.cidade) * (1 - 0.8 * A.lua.iluminada * suavizar(0, 20, A.lua.el));
    p.f('uViaLactea', vl > 1e-4 ? vl : 0);
    p.m3('uGalaxia', galaxia(A.estrelas));
    const R = est.relampago, f = est.clarao ?? 0;
    p.v4('uRaio', Math.sin(R?.rumo ?? 0), Math.cos(R?.rumo ?? 0), f, R?.semente ?? 0).v3('uCanal', R?.chao ? 1 : 0, Math.min(1100 / (R?.dist ?? 3000), 0.9), Math.exp(-(R?.dist ?? 3000) / 5200));
    telaCheia();
    const forca = suavizar(-3, -11, A.sol.el) * 4 * (1 - 0.8 * est.cidade);
    if (forca > 0.01 && this.estrelas) {
      const s = this.uniNuvem(this.p.estrelas.usar(), cam.pos);
      s.m3('uGiro', A.estrelas).f('uForca', forca * 2.6).f('uPonto', pixel);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
      desenhar(this.estrelas, 0, Math.min(this.estrelas.n, est.cidade > 0.5 ? 1400 : 4450));
      gl.disable(gl.BLEND);
    }
    gl.depthMask(true);
  }
}

// direção do jogo → coordenada galáctica (inversa da rotação das estrelas composta com o polo galáctico)
const GAL = [-0.0548755604, -0.8734370902, -0.4838350155, 0.4941094279, -0.44482963, 0.7469822445, -0.867666149, -0.1980763734, 0.4559837762];
function galaxia(e) {
  const r = new Float32Array(9);
  for (let l = 0; l < 3; l++) for (let c = 0; c < 3; c++) r[c * 3 + l] = GAL[l * 3] * e[c] + GAL[l * 3 + 1] * e[3 + c] + GAL[l * 3 + 2] * e[6 + c];
  return r;
}
// RNCWEB
