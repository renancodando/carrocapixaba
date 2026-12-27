// O que tem pra lá do último bloco: serra de verdade até 60 km, prédio alto de cada cidade e a luz delas de noite.
import { gl, programa, criarTextura, recortar, criarMalha, apagarMalha, desenhar } from '../motor/gl.js';
import { caixaVisivel, limitar, misturar, sorteador } from '../base/matematica.js';
import { relevoLonge, baixarGz, ORIGEM, BLOCO } from './formato.js';
import { erros, indices, gradeFixa, NOS } from './malha_terreno.js';
import { porQuadra } from './montador.js';

const REGIAO = 16384, F = 128, N = F + 1, ESTADO = { x: 13 * REGIAO - ORIGEM[0], z: ORIGEM[1] - 489 * REGIAO, passo: 512 }, AGUA = -8;
// água, mata, pasto, cidade, areia/pedra, brejo. já em linear
const CHAO = [[0.02, 0.035, 0.035], [0.032, 0.053, 0.018], [0.098, 0.112, 0.036], [0.2, 0.18, 0.15], [0.38, 0.34, 0.27], [0.05, 0.068, 0.025]], PEDRA = [0.15, 0.14, 0.13];
const srgb = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
const mod = (a, n) => ((a % n) + n) % n;

/** Normal e cor de cada nó da grade. Vale enxuto: fundo de grota escurece, costão empinado vira pedra. */
function pintar({ col, lin, z, c }, passo, li, co) {
  const n = new Uint8Array(li * co * 2), k = new Uint8Array(li * co * 4), em = (i, j) => z[limitar(j, 0, lin - 1) * col + limitar(i, 0, col - 1)];
  for (let j = 0; j < li; j++) for (let i = 0; i < co; i++) {
    const o = j * co + i, q = c[j * col + i], y = em(i, j), l = em(i - 1, j), r = em(i + 1, j), u = em(i, j - 1), d = em(i, j + 1), dx = ((r - l) / ((Math.min(i + 1, col - 1) - Math.max(i - 1, 0)) * passo)) * 1.2, dz = ((d - u) / ((Math.min(j + 1, lin - 1) - Math.max(j - 1, 0)) * passo)) * 1.2, t = Math.hypot(dx, 1, dz), incl = Math.hypot(dx, dz);
    n[o * 2] = Math.round((-dx / t) * 127.5 + 127.5);
    n[o * 2 + 1] = Math.round((-dz / t) * 127.5 + 127.5);
    const grota = limitar(1 - ((l + r + u + d) / 4 - y) / (passo * 0.16), 0.62, 1.16), pedra = q ? limitar((incl - 0.72) * 2.4, 0, 0.85) : 0;
    for (let e = 0; e < 3; e++) k[o * 4 + e] = srgb(misturar(CHAO[q][e], PEDRA[e], pedra) * grota);
    k[o * 4 + 3] = q === 3 ? 255 : 0;
  }
  return { n, k };
}

const vazio = new Uint16Array(0);
/** Malha adaptativa de 128×128 casas, fatiada em 4×4 e com dois níveis de capricho. Beira d'água pesa mais: costa torta aparece, morro torto não. */
function malha(grade, z, c, limites) {
  const h = new Float32Array(NOS), peso = new Float32Array(NOS), v = new Int16Array(NOS + 4 * N);
  let min = 1e9, max = -1e9;
  for (let k = 0; k < NOS; k++) { h[k] = c(k) || z(k) > 3 ? z(k) : AGUA; min = Math.min(min, h[k]); max = Math.max(max, h[k]); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, seco = h[k] > 0; peso[k] = (i && h[k - 1] > 0 !== seco) || (i < F && h[k + 1] > 0 !== seco) || (j && h[k - N] > 0 !== seco) || (j < F && h[k + N] > 0 !== seco) ? 2.5 : 1; v[k] = Math.round(h[k] * 4); }
  for (let l = 0; l < 4; l++) for (let i = 0; i < N; i++) v[NOS + l * N + i] = v[(l < 2 ? (l ? F : 0) : i) * N + (l < 2 ? i : l === 2 ? 0 : F)] - 240;
  const e = erros(h, peso);
  // obriga o triângulo a caber na fatia, senão não dá pra pular fatia sem abrir buraco
  for (let j = 0; j < N; j += 32) for (let i = 0; i < N; i += 32) e[j * N + i] = 1e9;
  const xz = (k, p) => { if (k < NOS) { p[0] = (k % N) * 24; p[1] = Math.floor(k / N) * 24; } else { const l = Math.floor((k - NOS) / N), q = ((k - NOS) % N) * 24; p[0] = l < 2 ? q : l === 2 ? 0 : F * 24; p[1] = l < 2 ? (l ? F * 24 : 0) : q; } };
  const [a, b] = limites.map((L) => { const i = indices(h, e, L, AGUA + 1); return i.length ? porQuadra(i, xz, () => 0, 1) : { i: vazio, faixas: new Uint32Array(17) }; });
  if (!a.i.length) return null;
  const idx = new Uint16Array(a.i.length + b.i.length);
  idx.set(a.i); idx.set(b.i, a.i.length);
  return Object.assign(criarMalha([{ buffer: grade, passo: 2, campos: [[0, 2, gl.UNSIGNED_BYTE, 0]] }, { dados: v, passo: 2, campos: [[1, 1, gl.SHORT, 0]] }], idx), { min, max, faixas: [a.faixas, b.faixas.map((q) => q + a.i.length)] });
}

export default class Distante {
  constructor(mundo, nivel) {
    this.mundo = mundo;
    this.nivel = nivel;
    this.p = { relevo: programa('distante'), predio: programa('distante', { PREDIO: true }), lume: programa('lume', { LONGE: true }) };
    this.grade = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.grade);
    gl.bufferData(gl.ARRAY_BUFFER, gradeFixa(), gl.STATIC_DRAW);
    this.anel = { n: criarTextura({ formato: 'RG8', larg: 512, alt: 512, borda: 'repete' }), c: criarTextura({ formato: 'SRGB8_ALPHA8', larg: 512, alt: 512, borda: 'repete' }) };
    this.regioes = new Map();
    this.janelas = new Map();
    this.cheio = new Float32Array(9);
    const lados = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]], v = [], idx = [];
    for (const [x, y, z] of lados) {
      const k = v.length / 6;
      for (const [a, b] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) v.push(...(y ? [a, 1, b * 2 - 1] : x ? [x, b, a] : [a, b, z]), x, y, z);
      idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
    this.lista = gl.createBuffer();
    this.caixa = criarMalha([{ dados: Int8Array.from(v), passo: 6, campos: [[0, 3, gl.BYTE, 0], [1, 3, gl.BYTE, 3]] }, { buffer: this.lista, passo: 32, campos: [[2, 4, gl.FLOAT, 0, false, 1], [3, 3, gl.FLOAT, 16, false, 1], [4, 4, gl.UNSIGNED_BYTE, 28, true, 1]] }], Uint16Array.from(idx));
    this.qtd = 0;
    this.sujo = true;
  }

  async carregar(base = '') {
    this.base = base;
    const [lista, estado, silhueta] = await Promise.all([fetch(`${base}mapa/longe/regioes.json`).then((r) => r.json()), baixarGz(`${base}mapa/distante.bin`), baixarGz(`${base}mapa/silhueta.bin`)]);
    this.tem = new Set(lista);
    this.estado = relevoLonge(estado);
    const { col, lin } = this.estado, { n, k } = pintar(this.estado, 512, lin, col);
    this.tEstado = { n: criarTextura({ formato: 'RG8', larg: col, alt: lin, dados: n }), c: criarTextura({ formato: 'SRGB8_ALPHA8', larg: col, alt: lin, dados: k }) };
    this.predios = this.abrirSilhueta(silhueta);
  }

  /** Um prédio são 8 números: x, y, z, giro, meia frente, meio fundo, altura e cor. */
  abrirSilhueta(u) {
    const v = new DataView(u.buffer, u.byteOffset), regioes = v.getUint16(0, true), r = [];
    let o = 2 + regioes * 6, total = 0;
    for (let k = 0; k < regioes; k++) total += v.getUint16(6 + k * 6, true);
    const d = new Float32Array(total * 8), cor = new Uint32Array(d.buffer), bloco = new Array(total);
    for (let k = 0, i = 0; k < regioes; k++) {
      const [tx, ty, n] = [0, 2, 4].map((q) => v.getUint16(2 + k * 6 + q, true)), p = (q) => o + n * q;
      for (let j = 0; j < n; j++, i++) {
        const e = (u[p(0) + j] | (u[p(1) + j] << 8)) / 4 + tx * REGIAO, nt = (u[p(2) + j] | (u[p(3) + j] << 8)) / 4 + ty * REGIAO, q = u[p(9) + j] | (u[p(10) + j] << 8);
        d.set([e - ORIGEM[0], u[p(4) + j] / 2, ORIGEM[1] - nt, (u[p(8) + j] / 256) * Math.PI, u[p(6) + j] / 4, u[p(7) + j] / 4, u[p(5) + j] / 2], i * 8);
        cor[i * 8 + 7] = (((q >> 11) & 31) << 3) | (((q >> 5) & 63) << 10) | ((q & 31) << 19) | ((i * 37) & 255) << 24;
        bloco[i] = `${Math.floor(e / BLOCO)}_${Math.floor(nt / BLOCO)}`;
      }
      o += n * 11;
    }
    r.d = d; r.bloco = bloco; r.n = total;
    return r;
  }

  entrou() { this.sujo = true; }
  saiu() { this.sujo = true; }

  /** Região de 16 km com nó a cada 128 m. Vem uma por vez, sem pressa: tá longe mesmo. */
  async buscar(tx, ty) {
    const k = `${tx}_${ty}`, g = { tx, ty, x: tx * REGIAO - ORIGEM[0], z: ORIGEM[1] - (ty + 1) * REGIAO, pronta: false };
    this.regioes.set(k, g);
    this.ocupado = true;
    try {
      const r = relevoLonge(await baixarGz(`${this.base}mapa/longe/${k}.bin`));
      if (this.regioes.get(k) !== g) return;
      const { n, k: c } = pintar(r, F, F, F), x = mod(tx, 4) * F, y = mod(-ty - 1, 4) * F;
      recortar(this.anel.n, 0, x, y, F, F, n);
      recortar(this.anel.c, 0, x, y, F, F, c);
      g.m = malha(this.grade, (i) => r.z[i], (i) => r.c[i], [8, 16].map((q) => q / this.nivel.longe));
      // poste de rua que ainda não carregou: 3 pontos por casinha de cidade, um perdido na roça
      const rnd = sorteador(tx * 928371 + ty), luz = [];
      for (let j = 0; j < F; j++) for (let i = 0; i < F; i++) { const o = j * N + i, q = r.c[o], qtd = q === 3 ? 3 : (q === 2 || q === 1) && rnd() < 0.018 ? 1 : 0; for (let a = 0; a < qtd; a++) luz.push((i + rnd() - 0.5) * F, r.z[o] + 8, (j + rnd() - 0.5) * F); }
      if (luz.length) { g.lume = criarMalha([{ dados: new Float32Array(luz), passo: 12, campos: [[0, 3, gl.FLOAT, 0]] }], null, gl.POINTS); g.nl = luz.length / 3; }
      g.pronta = true;
    } catch { this.regioes.delete(k); this.espera = performance.now() + 6000; } finally { this.ocupado = false; }
  }

  quadro(cam, dt, est) {
    if (!this.estado) return;
    this.acesas = est.acesas;
    const [x, , z] = cam.pos, e = x + ORIGEM[0], n = ORIGEM[1] - z, tx = Math.floor(e / REGIAO), ty = Math.floor(n / REGIAO);
    for (const [k, g] of this.regioes) if (Math.abs(g.tx - tx) > 1 || Math.abs(g.ty - ty) > 1) { if (g.m) apagarMalha(g.m); if (g.lume) apagarMalha(g.lume); this.regioes.delete(k); }
    if (!this.ocupado && performance.now() > (this.espera ?? 0)) {
      let melhor = null, d0 = 1e9;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const k = `${tx + i}_${ty + j}`, d = Math.hypot((tx + i + 0.5) * REGIAO - e, (ty + j + 0.5) * REGIAO - n);
        if (this.tem.has(k) && !this.regioes.has(k) && d < d0) { d0 = d; melhor = [tx + i, ty + j]; }
      }
      if (melhor) this.buscar(...melhor);
    }
    // o estado todo em janelas de 65 km, feitas quando a câmera chega perto
    const L = F * ESTADO.passo, { col, lin, z: alt, c: tipo } = this.estado, ci = (x - ESTADO.x) / L, cj = (z - ESTADO.z) / L;
    for (let j = 0; j * F < lin - 1; j++) for (let i = 0; i * F < col - 1; i++) {
      const k = j * 8 + i, longe = Math.hypot(Math.max(i - ci, 0, ci - i - 1), Math.max(j - cj, 0, cj - j - 1)) * L;
      if (longe > 60000 || this.janelas.has(k)) continue;
      const em = (q) => Math.min(j * F + Math.floor(q / N), lin - 1) * col + Math.min(i * F + (q % N), col - 1);
      this.janelas.set(k, { x: ESTADO.x + i * L, z: ESTADO.z + j * L, m: malha(this.grade, (q) => alt[em(q)], (q) => tipo[em(q)], [20, 42].map((q) => q / this.nivel.longe)) });
      break;
    }
    this.cheio.fill(0);
    const ox = Math.floor(e / BLOCO), oy = Math.floor(n / BLOCO);
    for (const b of this.mundo.blocos.values()) { const i = b.bx - ox + 4, j = oy - b.by + 4; if (i >= 0 && j >= 0 && i < 9 && j < 9) this.cheio[j] += 2 ** i; }
    this.escolherPredios(cam);
  }

  escolherPredios(cam) {
    const [x, y, z] = cam.pos, giro = Math.atan2(cam.frente[0], cam.frente[2]), b = this.ref;
    if (b && !this.sujo && Math.hypot(x - b.x, z - b.z) < 60 && Math.abs(Math.sin((giro - b.giro) / 2)) < 0.05 && Math.abs(cam.fov - b.fov) < 0.06) return;
    this.ref = { x, y, z, giro, fov: cam.fov };
    this.sujo = false;
    const { d, bloco, n } = this.predios, abre = Math.atan(Math.tan(cam.fov / 2) * (cam.aspecto ?? 2)) + 0.24, cosA = Math.cos(Math.min(abre, 3.1)), inclina = Math.abs(cam.frente[1]) > 0.6, fx = Math.sin(giro), fz = Math.cos(giro), min = this.nivel.raio < 3 ? 0.0075 : 0.0042, saida = (this.saida ??= new Float32Array(n * 8)), u = new Uint32Array(saida.buffer), du = new Uint32Array(d.buffer), blocos = this.mundo.blocos;
    let q = 0;
    for (let i = 0; i < n; i++) {
      const o = i * 8, dx = d[o] - x, dz = d[o + 2] - z, r = Math.hypot(dx, dz);
      if (r > 26000 || d[o + 6] < r * min || (!inclina && r > 200 && dx * fx + dz * fz < r * cosA) || blocos.has(bloco[i])) continue;
      saida[q] = dx; saida[q + 1] = d[o + 1] - y; saida[q + 2] = dz; saida[q + 3] = d[o + 3]; saida[q + 4] = d[o + 4]; saida[q + 5] = d[o + 5]; saida[q + 6] = d[o + 6]; u[q + 7] = du[o + 7];
      q += 8;
    }
    this.qtd = q / 8;
    if (!q) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lista);
    gl.bufferData(gl.ARRAY_BUFFER, saida.subarray(0, q), gl.DYNAMIC_DRAW);
  }

  ve(cam, x, z, lado, min, max) { const p = cam.pos, m = lado / 2, queda = 7.85e-8 * (Math.hypot(x + m - p[0], z + m - p[2]) + m * 1.5) ** 2; return caixaVisivel(cam.planos, x + m - p[0], (min + max - queda) / 2 - p[1], z + m - p[2], m, (max - min + queda) / 2 + 4, m); }

  /** Desenha as 16 fatias que aparecem. A que tá debaixo de bloco de verdade ou de região melhor nem entra. */
  fatias(cam, g, lado, perto, pula) {
    const { m } = g, L = lado / 4, [x, , z] = cam.pos;
    let ini = -1, fim = 0;
    for (let q = 0; q < 16; q++) {
      const cx = g.x + (q & 3) * L, cz = g.z + (q >> 2) * L;
      if (pula?.(cx, cz) || !this.ve(cam, cx, cz, L, m.min, m.max)) continue;
      const f = m.faixas[Math.hypot(Math.max(cx - x, 0, x - cx - L), Math.max(cz - z, 0, z - cz - L)) < perto ? 0 : 1], a = f[q], b = f[q + 1];
      if (a === b) continue;
      if (a === fim && ini >= 0) { fim = b; continue; }
      if (ini >= 0) desenhar(m, ini, fim - ini);
      ini = a; fim = b;
    }
    if (ini >= 0) desenhar(m, ini, fim - ini);
  }

  opaco(cam) {
    if (!this.estado) return;
    const [x, y, z] = cam.pos;
    if (this.qtd) {
      gl.disable(gl.CULL_FACE);
      const j = this.mundo.janela, b = this.ref;
      this.p.predio.usar().v3('uBase', b.x - x, b.y - y, b.z - z).v4('uJanela', j[0], j[1], j[2], 0).f('uPixel', (2 * Math.tan(cam.fov / 2)) / cam.altPx);
      desenhar(this.caixa, 0, this.caixa.n, this.qtd);
      gl.enable(gl.CULL_FACE);
    }
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(6, 260);
    gl.disable(gl.CULL_FACE);
    const p = this.p.relevo.usar().tex('tRelevoN', this.anel.n).tex('tRelevoC', this.anel.c).vs('uCheio', this.cheio, 1).f('uPasso', F), prontas = new Set();
    p.v4('uMapa', mod(x + ORIGEM[0], REGIAO * 4) + F / 2, mod(z - ORIGEM[1], REGIAO * 4) + F / 2, 1 / (REGIAO * 4), 1 / (REGIAO * 4));
    for (const g of this.regioes.values()) {
      if (!g.pronta) continue;
      prontas.add(`${g.x}_${g.z}`);
      if (g.m) { p.v3('uBloco', g.x - x, -y, g.z - z); this.fatias(cam, g, REGIAO, 7000); }
    }
    const { col, lin } = this.estado;
    p.tex('tRelevoN', this.tEstado.n).tex('tRelevoC', this.tEstado.c).f('uPasso', ESTADO.passo).v4('uMapa', x - ESTADO.x + 256, z - ESTADO.z + 256, 1 / (512 * col), 1 / (512 * lin));
    for (const g of this.janelas.values()) if (g.m) { p.v3('uBloco', g.x - x, -y, g.z - z); this.fatias(cam, g, F * ESTADO.passo, 26000, (a, b) => prontas.has(`${a}_${b}`)); }
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }

  transparente(cam) {
    const acesas = this.acesas ?? 0;
    if (!this.estado || acesas < 0.01) return;
    const [x, y, z] = cam.pos, p = this.p.lume.usar().v4('uForca', 3000 * acesas, cam.altPx / (2 * Math.tan(cam.fov / 2)), 1, 30000).vs('uCheio', this.cheio, 1);
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    for (const g of this.regioes.values()) if (g.pronta && g.lume && this.ve(cam, g.x, g.z, REGIAO, 0, 900)) { p.v3('uBloco', g.x - x, -y, g.z - z); desenhar(g.lume, 0, g.nl); }
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
  }
}
// RNCWEB
