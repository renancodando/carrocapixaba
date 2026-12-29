// Marcos capixabas no lugar de verdade: Convento, igreja, farol, antena, porto, píer, navio fundeado e barco de pesca.
import { gl, programa, criarMalha, desenhar } from '../motor/gl.js';
import { caixaVisivel, limitar } from '../base/matematica.js';
import { baixarJson } from '../base/baixar.js';
import { Obra, MAT } from './obra.js';
import { MODELOS } from './modelos_marcos.js';
import { triangular } from './montador.js';

// tamanho de verdade (m), quantas vezes o tamanho ele aguenta na tela e o balanço na onda (sobe, joga)
const FICHA = {
  convento: [30, 400], santuario: [27, 260], capela: [12, 260], matriz: [24, 260], catedral: [44, 260], farol_ferro: [14, 420], farol_torre: [20, 300], farol_trelica: [20, 240], torre: [45, 125], caixa: [19, 220], chamine: [85, 200], guindaste: [58, 200],
  tanque: [1, 240], silo: [1, 260], graneleiro: [115, 150, 0.12, 0.002], petroleiro: [122, 150, 0.1, 0.002], conteiner: [132, 150, 0.1, 0.002], traineira: [5.6, 240, 0.9, 0.05], atuneiro: [8.4, 240, 0.85, 0.035], bote: [2.9, 240, 1, 0.09],
  lancha: [4.6, 240, 1, 0.07], veleiro: [9, 260, 0.9, 0.05], escuna: [13, 240, 0.7, 0.025],
};
const PAREDES = [[238, 235, 227], [238, 235, 227], [240, 238, 232], [240, 214, 140], [172, 202, 220], [234, 200, 180], [206, 222, 198], [226, 206, 168]], FRISOS = [[190, 186, 176], [246, 244, 238], [58, 96, 152], [150, 92, 62], [120, 140, 120]];
const CASCOS = [[34, 36, 40], [26, 46, 82], [118, 32, 28], [28, 74, 58], [52, 56, 62], [30, 62, 104]], PORAO = [[118, 60, 46], [48, 98, 72], [62, 92, 132], [196, 164, 60], [150, 152, 150]];
const PESCA = [[240, 240, 236], [240, 240, 236], [236, 226, 190], [44, 104, 168], [36, 120, 92], [206, 60, 44], [232, 184, 40], [96, 168, 204]], LISTRA = [[196, 38, 32], [30, 78, 150], [24, 112, 72], [236, 176, 30], [28, 32, 38], [230, 104, 34]];
const FAROIS = [[240, 240, 236], [196, 34, 28], [30, 112, 66], [30, 32, 36]];
const TINTA = {
  capela: (s) => [PAREDES[s % 8], FRISOS[(s >> 3) % 5]], matriz: (s) => [PAREDES[s % 8], FRISOS[(s >> 3) % 5]], farol_torre: (s) => [FAROIS[s % 4]], farol_trelica: (s) => [FAROIS[s % 4]],
  torre: (s) => [s % 5 < 3 ? [200, 60, 30] : [206, 208, 206]], caixa: (s) => [[[40, 96, 162], [240, 240, 236], [60, 130, 190]][s % 3]], guindaste: (s) => [[[38, 88, 150], [204, 86, 30], [222, 172, 40], [150, 156, 160]][s % 4]],
  tanque: (s) => [[[236, 236, 232], [222, 222, 214], [206, 204, 190]][s % 3]], graneleiro: (s) => [CASCOS[s % 6], PORAO[(s >> 3) % 5]], petroleiro: (s) => [CASCOS[s % 6], PORAO[(s >> 3) % 5]], conteiner: (s) => [CASCOS[s % 6], PORAO[(s >> 3) % 5]],
  traineira: (s) => [PESCA[s % 8], LISTRA[(s >> 3) % 6]], atuneiro: (s) => [PESCA[s % 3], LISTRA[(s >> 3) % 6]], bote: (s) => [PESCA[(s >> 2) % 8], LISTRA[(s >> 5) % 6]], lancha: (s) => [LISTRA[s % 6], [[24, 40, 74], [190, 34, 30], [60, 62, 66]][(s >> 3) % 3]],
  veleiro: (s) => [LISTRA[s % 6], [[24, 44, 88], [170, 30, 34], [22, 84, 64]][(s >> 3) % 3]], escuna: (s) => [[[240, 236, 224], [236, 196, 60], [60, 120, 180]][s % 3], [236, 226, 200]],
};
const BRANCA = [1, 0.86, 0.66], VERMELHA = [1, 0.09, 0.04];
// luz fixa: x, y, z no modelo, cor e candela. navio fundeado é obrigado a dormir de luz acesa
const navio = (l) => [[0, 27, l * 0.46, BRANCA, 260], [0, 39, -l * 0.41, BRANCA, 260], ...[-0.28, -0.1, 0.08, 0.26].map((t, k) => [k % 2 ? 12 : -12, 17.5, l * t, BRANCA, 1500]), [13, 24, -l * 0.38, BRANCA, 1900], [-13, 24, -l * 0.38, BRANCA, 1900], [0, 20, -l * 0.35, BRANCA, 1600]];
const LUZES = { torre: [[0, 45.3, 0, VERMELHA, 90]], guindaste: [[0, 58.8, 8, VERMELHA, 90], [0, 38, 51, VERMELHA, 90], [7, 32, 12, BRANCA, 5200], [-7, 32, 12, BRANCA, 5200], [0, 33, 34, BRANCA, 3600], [0, 33, -14, BRANCA, 3600]], graneleiro: navio(225), petroleiro: navio(236), conteiner: navio(262), caixa: [[0, 19, 0, VERMELHA, 40]] };
const BATE = { torre: 1.9, caixa: 1.9, farol_ferro: 3.4, farol_torre: 2.6, farol_trelica: 2.9, chamine: 4.4, tanque: 1, silo: 1 };
const PASSO = 160;

export default class Marcos {
  constructor(mundo, nivel) {
    this.mundo = mundo;
    this.k = nivel.longe;
    this.p = { marco: programa('marco', { SOMBRA_LEVE: true }), sombra: programa('marco', { PASSE_SOMBRA: true }), lume: programa('lume', { CARRO: true }), pluma: programa('pluma') };
    this.itens = [];
    this.perto = [];
    this.m = new Map();
    this.acesas = 0;
  }

  async carregar(base = '') {
    const { itens, pieres } = await baixarJson(`${base}mapa/marcos.json`).catch(() => ({ itens: {}, pieres: [] }));
    for (const [t, l] of Object.entries(itens)) for (const [x, y, z, giro, sx, sy, sz, s] of l) {
      // igreja veio com a medida da planta; o modelo tem a dele
      const e = t === 'capela' ? [sx / 10.5, limitar((sx / 10.5 + sz / 22) / 2, 0.75, 1.5), sz / 22] : t === 'matriz' ? [sx / 14.6, limitar((sx / 14.6 + sz / 34) / 2, 0.7, 1.35), sz / 34] : t === 'catedral' ? [sx / 27, 1, sz / 62] : [sx, sy, sz], f = FICHA[t];
      const [c1 = [255, 255, 255], c2 = c1] = TINTA[t]?.(Math.round(s)) ?? [], tam = f[0] * Math.max(e[0], e[1], e[2]);
      this.itens.push({ t, x, y, z, giro, e, s: Math.round(s), cor: [...c1, 255, ...c2, 255], tam, max: tam * f[1] * this.k, d: 0, n: -1 });
    }
    for (const [grande, larg, pts] of pieres) {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let k = 0; k < pts.length; k += 2) { x0 = Math.min(x0, pts[k]); x1 = Math.max(x1, pts[k]); z0 = Math.min(z0, pts[k + 1]); z1 = Math.max(z1, pts[k + 1]); }
      const x = (x0 + x1) / 2, z = (z0 + z1) / 2, tam = Math.max(12, Math.hypot(x1 - x0, z1 - z0) / 2);
      this.itens.push({ t: 'pier', pier: { grande, larg, pts }, x, y: 0, z, giro: 0, e: [1, 1, 1], s: 0, cor: [255, 255, 255, 255, 255, 255, 255, 255], tam, max: Math.min(tam * 60, 5000) * this.k + tam, d: 0, n: -1 });
    }
  }

  /** Malha só nasce quando alguém chega perto. Montar tudo na abertura é tempo de tela preta à toa. */
  malha(i, n) {
    const k = i.pier ? `p${i.x}|${n}` : `${i.t}|${n}`;
    let m = this.m.get(k);
    if (!m) { m = (i.pier ? pier(i.pier, i.x, i.z, n) : MODELOS[i.t](n)).malha(); Object.assign(m, { l: [], chave: '', boia: FICHA[i.t]?.slice(2) ?? [], np: 0 }); this.m.set(k, m); }
    return m;
  }

  quadro(cam, dt, est) {
    const p = cam.pos;
    this.acesas = est.acesas;
    this.agora = est.tempo;
    if (!this.base || Math.hypot(p[0] - this.base[0], p[2] - this.base[2]) > PASSO) this.juntar(p, est);
    for (const m of this.m.values()) { m.l.length = 0; m.np = 0; }
    this.vivos = new Set();
    // primeiro quem faz sombra (mesmo atrás da câmera), depois o resto que aparece na tela
    for (const passe of [0, 1]) for (const i of this.perto) {
      if (!passe) i.d = Math.hypot(i.x - p[0], i.y - p[1], i.z - p[2]);
      const colado = i.d < 260 + i.tam;
      if (colado !== !passe || i.d > i.max) continue;
      if (passe && !caixaVisivel(cam.planos, i.x - p[0], i.y + i.tam * 0.45 - p[1], i.z - p[2], i.tam * 1.1, i.tam, i.tam * 1.1)) continue;
      const q = i.d / i.tam / this.k, n = i.pier ? (i.d > 700 + i.tam ? 1 : 0) : i.t === 'torre' && q > 26 ? 2 : q > (i.n === 0 ? 17 : 15) ? 1 : 0, m = this.malha(i, n);
      i.n = n;
      m.l.push(i);
      if (!passe) m.np++;
      this.vivos.add(m);
    }
    for (const m of this.vivos) {
      const chave = m.l.map((i) => i.id).join();
      if (chave === m.chave && m.feita === this.vez) continue;
      m.chave = chave; m.feita = this.vez;
      const b = new ArrayBuffer(m.l.length * 40), f = new Float32Array(b), u = new Uint8Array(b);
      m.l.forEach((i, k) => {
        // parte inteira = quanto o lugar pega de onda, parte quebrada = a fase de cada um
        const ab = m.boia.length ? Math.round((this.mundo.aberto?.(i.x, i.z) ?? 1) * 20) : 0;
        f.set([i.x - this.base[0], i.y, i.z - this.base[2], i.giro, ...i.e, ab + (i.s % 97) / 98], k * 10);
        u.set(i.cor, k * 40 + 32);
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, m.inst);
      gl.bufferData(gl.ARRAY_BUFFER, b, gl.DYNAMIC_DRAW);
    }
  }

  /** Andou uns metros: refaz a lista de quem interessa, as luzes e em quem dá pra bater. */
  juntar(p) {
    this.base = [p[0], 0, p[2]];
    this.vez = (this.vez ?? 0) + 1;
    this.perto = this.itens.filter((i) => Math.hypot(i.x - p[0], i.z - p[2]) < i.max + PASSO * 2);
    this.perto.forEach((i, k) => { i.id = k; });
    this.mundo.estacas = this.perto.filter((i) => (BATE[i.t] || (i.t === 'bote' && i.y > 0.4)) && Math.hypot(i.x - p[0], i.z - p[2]) < 700).map((i) => [i.x, i.z, (BATE[i.t] ?? 1) * i.e[0]]);
    const l = [];
    this.pisca = [];
    this.fumo = [];
    for (const i of this.perto) {
      const s = Math.sin(i.giro), c = Math.cos(i.giro), poe = (d, x, y, z, cor, cd) => d.push(i.x - p[0] + c * x * i.e[0] + s * z * i.e[2], i.y + y * i.e[1], i.z - p[2] - s * x * i.e[0] + c * z * i.e[2], ...cor, cd);
      for (const [x, y, z, cor, cd] of LUZES[i.t] ?? []) poe(l, x, y, z, cor, cd);
      if ((i.t === 'traineira' || i.t === 'atuneiro' || i.t === 'escuna' || i.t === 'veleiro') && i.s % 3) poe(l, 0, { traineira: 4.3, atuneiro: 7.4, escuna: 14.2, veleiro: 13.4 }[i.t], 1.5, BRANCA, 55);
      if (i.t === 'pier' && i.pier.larg) for (const [x, z] of postes(i.pier.pts, i.pier.grande ? 32 : 18)) l.push(x - p[0], i.pier.grande ? 8.6 : 4.4, z - p[2], ...BRANCA, i.pier.grande ? 1500 : 500);
      if (i.t.startsWith('farol')) this.pisca.push({ x: i.x - p[0], y: i.y + (i.t === 'farol_ferro' ? 11.9 : 18.3) * i.e[1], z: i.z - p[2], cor: i.t === 'farol_ferro' ? [1, 0.94, 0.8] : [[1, 0.94, 0.8], VERMELHA, [0.1, 1, 0.4], [1, 0.94, 0.8]][i.s % 4], cd: i.t === 'farol_ferro' ? 160000 : 9000, t: i.t === 'farol_ferro' ? 12 : 4 + (i.s % 3) * 2, w: 0.32, f: i.s });
      if (i.t === 'chamine') { this.pisca.push({ x: i.x - p[0], y: i.y + 83 * i.e[1], z: i.z - p[2], cor: VERMELHA, cd: 2600, t: 2.4, w: 0.42, f: i.s * 0.37 }); this.fumo.push(i.x - p[0], i.y + 85 * i.e[1], i.z - p[2], (i.s % 89) / 90); }
    }
    this.nl = l.length / 7;
    const campos = [{ passo: 28, campos: [[0, 3, gl.FLOAT, 0], [1, 4, gl.FLOAT, 12]] }];
    if (!this.lumes) {
      this.lumes = criarMalha([{ ...campos[0], dados: new Float32Array(7) }], null, gl.POINTS);
      this.piscas = criarMalha([{ ...campos[0], dados: new Float32Array(7) }], null, gl.POINTS);
      this.fumos = criarMalha([{ passo: 16, dados: new Float32Array(4), campos: [[0, 4, gl.FLOAT, 0, false, 1]] }], null, gl.TRIANGLE_STRIP);
    }
    for (const [m, d] of [[this.lumes, l], [this.fumos, this.fumo]]) if (d.length) { gl.bindBuffer(gl.ARRAY_BUFFER, m.bufs[0]); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); }
  }

  passar(p, cam, so) {
    p.v3('uBase', this.base[0] - cam.pos[0], -cam.pos[1], this.base[2] - cam.pos[2]);
    for (const m of this.vivos) {
      const n = so ? m.np : m.l.length;
      if (n) { p.v2('uBoia', m.boia[0] ?? 0, m.boia[1] ?? 0); desenhar(m, 0, m.n, n); }
    }
  }

  sombra(cam) { if (this.vivos?.size) this.passar(this.p.sombra.usar(), cam, true); }
  opaco(cam) { if (this.vivos?.size) this.passar(this.p.marco.usar().f('uAcesas', this.acesas), cam, false); }

  transparente(cam) {
    if (!this.base) return;
    const x = this.base[0] - cam.pos[0], z = this.base[2] - cam.pos[2];
    if (this.fumo.length) { gl.disable(gl.CULL_FACE); this.p.pluma.usar().v3('uBase', x, -cam.pos[1], z); desenhar(this.fumos, 0, 58, this.fumo.length / 4); gl.enable(gl.CULL_FACE); }
    if (this.acesas < 0.01) return;
    const p = this.p.lume.usar().v4('uForca', 0, cam.altPx / (2 * Math.tan(cam.fov / 2)), 3, 26000).v3('uBloco', x, -cam.pos[1], z);
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    if (this.nl) desenhar(this.lumes, 0, this.nl);
    const l = [];
    for (const q of this.pisca) { const t = (((this.agora + q.f) % q.t) - q.w * 1.5) / q.w, f = Math.exp(-t * t * 2.2); if (f > 0.004) l.push(q.x, q.y, q.z, ...q.cor, q.cd * f); }
    if (l.length) { gl.bindBuffer(gl.ARRAY_BUFFER, this.piscas.bufs[0]); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(l), gl.DYNAMIC_DRAW); desenhar(this.piscas, 0, l.length / 7); }
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
  }
}

/** Um ponto a cada `passo` metros da linha. */
function* postes(p, passo) {
  let falta = passo * 0.6;
  for (let k = 0; k + 3 < p.length; k += 2) {
    const dx = p[k + 2] - p[k], dz = p[k + 3] - p[k + 1], L = Math.hypot(dx, dz) || 1;
    let s = falta;
    for (; s < L; s += passo) yield [p[k] + (dx * s) / L, p[k + 1] + (dz * s) / L, dx / L, dz / L];
    falta = s - L;
  }
}

function pier({ grande, larg, pts }, cx, cz, n) {
  const o = new Obra(), y = grande ? 2.7 : 1.45, C = grande ? [178, 174, 164] : [138, 116, 92], mat = grande ? MAT.concreto : MAT.madeira, P = [];
  for (let k = 0; k < pts.length; k += 2) { const q = [pts[k] - cx, pts[k + 1] - cz], a = P[P.length - 1]; if (!a || Math.hypot(q[0] - a[0], q[1] - a[1]) > 0.3) P.push(q); }
  if (!larg) { // cais fechado: paredão até o fundo e pátio em cima
    if (Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < 0.3) P.pop();
    if (P.length < 3) return o.caixa(-1, -1, -1, 1, y, 1, mat, C);
    o.prisma(P, -7, y, mat, C, null);
    const t = triangular(Float32Array.from(P.flat())), v = P.map(([x, z]) => o.ponto([x, y, z], [0, 1, 0], MAT.concreto, C, x, z));
    for (let k = 0; k < t.length; k += 3) { const [a, b, c] = [t[k], t[k + 1], t[k + 2]], s = (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[c][0] - P[a][0]) * (P[b][1] - P[a][1]); o.i.push(v[a], ...(s > 0 ? [v[c], v[b]] : [v[b], v[c]])); }
    return o;
  }
  const m = larg / 2, lado = P.map((p, k) => { const a = P[Math.max(k - 1, 0)], b = P[Math.min(k + 1, P.length - 1)], u = (q, r) => { const l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1; return [(r[0] - q[0]) / l, (r[1] - q[1]) / l]; }, d0 = k ? u(a, p) : u(p, b), d1 = k < P.length - 1 ? u(p, b) : d0, nx = -(d0[1] + d1[1]) / 2, nz = (d0[0] + d1[0]) / 2, q = 1 / Math.max(nx * nx + nz * nz, 0.3); return [nx * q * m, nz * q * m]; });
  const e = grande ? 0.9 : 0.24;
  for (let k = 0; k + 1 < P.length; k++) {
    const [a, b] = [P[k], P[k + 1]], [p, q] = [lado[k], lado[k + 1]], A = [a[0] + p[0], a[1] + p[1]], B = [b[0] + q[0], b[1] + q[1]], c = [b[0] - q[0], b[1] - q[1]], D = [a[0] - p[0], a[1] - p[1]], f = (r, h) => [r[0], h, r[1]];
    o.poli([f(A, y), f(B, y), f(c, y), f(D, y)], mat, C).poli([f(A, y - e), f(D, y - e), f(c, y - e), f(B, y - e)], mat, [90, 86, 78]).poli([f(A, y - e), f(B, y - e), f(B, y), f(A, y)], mat, C).poli([f(c, y - e), f(D, y - e), f(D, y), f(c, y)], mat, C);
  }
  const w = lado[P.length - 1], z = P[P.length - 1], w0 = lado[0], z0 = P[0];
  for (const [p, q, s] of [[z, w, 1], [z0, w0, -1]]) o.poli((s > 0 ? [1, -1] : [-1, 1]).flatMap((g) => (g === (s > 0 ? 1 : -1) ? [y - e, y] : [y, y - e]).map((h) => [p[0] + q[0] * g, h, p[1] + q[1] * g])).reverse(), mat, C);
  const linha = P.flat();
  for (const [x, zz, dx, dz] of postes(linha, n ? 24 : grande ? 9 : 3.6)) {
    for (const g of m > 5 ? [-0.8, 0, 0.8] : [-0.82, 0.82]) o.torno(x - dz * g * m, zz + dx * g * m, [[grande ? 0.42 : 0.11, -7], [grande ? 0.42 : 0.11, y - 0.1]], n ? 4 : grande ? 9 : 6, mat, grande ? [150, 146, 136] : [96, 78, 60]);
    if (!n && !grande) for (const g of [-1, 1]) o.barra([x - dz * g * (m - 0.08), y, zz + dx * g * (m - 0.08)], [x - dz * g * (m - 0.08), y + 1, zz + dx * g * (m - 0.08)], 0.08, MAT.madeira, [226, 224, 216]);
  }
  // guarda-corpo só no trapiche; cais de porto é na coragem mesmo
  if (!grande) for (const g of [-1, 1]) for (const h of n ? [1] : [0.55, 1]) for (let k = 0; k + 1 < P.length; k++) { const c = (1 - 0.08 / m) * g, a = P[k], b = P[k + 1]; o.barra([a[0] + lado[k][0] * c, y + h, a[1] + lado[k][1] * c], [b[0] + lado[k + 1][0] * c, y + h, b[1] + lado[k + 1][1] * c], 0.07, MAT.madeira, [226, 224, 216]); }
  for (const [x, zz, dx, dz] of postes(linha, grande ? 32 : 18)) { const a = grande ? 6 : 3, q = grande ? 0.16 : 0.09; o.barra([x - dz * m * 0.86, y, zz + dx * m * 0.86], [x - dz * m * 0.86, y + a, zz + dx * m * 0.86], q, MAT.metal, [150, 154, 156]).barra([x - dz * m * 0.86, y + a, zz + dx * m * 0.86], [x, y + a + 0.05, zz], q * 0.7, MAT.metal, [150, 154, 156]); }
  return o;
}
// RNCWEB
