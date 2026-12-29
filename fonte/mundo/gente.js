// O povo: quem anda na calçada, quem corre na orla, quem torra na praia. Ninguém é atropelado, todo mundo aqui tem reflexo bom.
import { gl, programa, criarMalha, desenhar, criarTextura, preencher, criarAlvo, usarAlvo, apagarAlvo, apagarTextura, telaCheia, gerarMips } from '../motor/gl.js';
import { abrirPacote, metade } from './materiais.js';
import { RAD, limitar, misturar, saturar, suavizar, anguloCurto, aproximar, aproximarAngulo } from '../base/matematica.js';
import { CADEIRAS } from './objetos.js';

const N = {}, PASSO = 64, PASSO_V = 20, TIPOS = ['rapaz', 'senhor', 'banhista', 'moca', 'jeans', 'verao', 'gordo'];
// quem anda com quem: dupla de gente igualzinha parecia erro na Matrix
const OUTRO = [4, 3, 5, 0, 0, 2, 3];
/** O que o sombreador precisa saber de cada um: calça comprida, homem, grisalho, relevo do pano (1 em cima, 2 embaixo) e a faixa de tom de pele que combina com o rosto. */
const JEITO = [[0, 1, 0, 0.7, 2.4], [1, 1, 1, 0, 1.7], [0, 1, 0, 0.5, 2.5], [0, 0, 0, 1.7, 3], [1, 0, 0, 0, 1.5], [0, 0, 0, 0.1, 1.9], [0, 1, 0, 0.2, 2.1]];
const [CE, CD, JE, JD, TE, TD, INC, GIR, OE, OD, VE, VD, AE, AD, NOD, OLHA] = Array(16).keys();
/** Ângulo das juntas ao longo da passada, em graus: medida de laboratório de marcha, 10 amostras por ciclo. */
const ANDA = { coxa: [28, 24, 14, 4, -5, -10, -4, 14, 28, 31], joelho: [4, 16, 16, 9, 5, 12, 36, 60, 40, 10], pe: [0, -5, 3, 7, 10, 2, -16, -6, 1, 2] };
const CORRE = { coxa: [32, 26, 10, -6, -12, -2, 20, 40, 46, 40], joelho: [16, 34, 36, 20, 16, 48, 88, 92, 58, 22], pe: [2, 8, 16, 2, -20, -14, -4, 0, 2, 4] };
/** Movimento por hora do dia: de madrugada só fica quem tá voltando do forró. */
const HORAS = [[0, 0.1], [4.5, 0.04], [6, 0.5], [8, 0.9], [17, 1], [20, 0.75], [22.5, 0.35], [24, 0.1]];

const ciclo = (t, f) => {
  const n = t.length, x = (f - Math.floor(f)) * n, i = x | 0, u = x - i, a = t[(i + n - 1) % n], b = t[i], c = t[(i + 1) % n], d = t[(i + 2) % n];
  return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
};
/** Perna em cadeia: devolve altura e avanço da sola vista do quadril. */
const PE = [0, 0];
function sola(coxa, joelho, pe) {
  const r = (a, y, z) => { const c = Math.cos(a), s = Math.sin(a); return [c * y + s * z, c * z - s * y]; };
  const a = r(coxa, -0.42, 0.006), b = r(coxa - joelho, -0.42, -0.034), f = coxa - joelho + pe, h = r(f, -0.085, -0.06), t = r(f, -0.085, 0.165);
  PE[0] = a[0] + b[0] + Math.min(h[0], t[0]); PE[1] = a[1] + b[1];
  return PE;
}
const passada = (m) => { const z = (f) => sola(ciclo(m.coxa, f) * RAD, ciclo(m.joelho, f) * RAD, ciclo(m.pe, f) * RAD)[1]; return 2 * (z(0) - z(0.5)); };
const PASSADA = passada(ANDA), PASSADA_CORRE = passada(CORRE) * 1.35;

/** O pacote guarda diferença entre vizinhos, campo por campo: metade do peso no 4G. Aqui volta a ser vértice. */
const CAMPOS = [2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2];
function lerVertices(s) {
  const n = s.length / PASSO_V, b = new Uint8Array(s.length);
  let o = 0, d = 0;
  for (const t of CAMPOS) {
    let a = 0;
    for (let k = 0, j = d; k < n; k++, j += PASSO_V) {
      a += s[o + k];
      if (t === 2) { a += s[o + n + k] << 8; b[j + 1] = a >> 8; }
      b[j] = a;
    }
    o += n * t; d += t;
  }
  return b;
}
function lerIndices(s) {
  const n = s.length / 2, i = new Uint16Array(n);
  for (let k = 0, novo = 0; k < n; k++) { const d = s[k] + (s[n + k] << 8); i[k] = novo - d; if (!d) novo++; }
  return i;
}

class Pessoa {
  constructor(tipo, { esc, abre }, faz) {
    Object.assign(this, { tipo, esc: esc * (0.94 + Math.random() * 0.11), abre: Math.max(abre, 8), faz, x: 0, y: 0, z: 0, g: 0, vel: 0, fase: Math.random(), sem: Math.random(), jeito: Math.random(), t: Math.random() * 60, medo: 0, ang: new Float32Array(16), quer: new Float32Array(16), tombo: 0, fecha: 0, alt: 0.925, novo: true });
  }

  /** Escolhe os ângulos do que a pessoa tá fazendo e persegue eles sem dar tranco. */
  mexer(dt) {
    const q = this.quer, a = this.ang, t = (this.t += dt), j = this.jeito, corre = this.vel > 2.1;
    let fecha = 0.12, tombo = 0, apoio = null, pulo = 0;
    q.fill(0);
    q[AE] = q[AD] = this.abre;
    q[VE] = q[VD] = 14;
    if (this.vel > 0.15) {
      const m = corre ? CORRE : ANDA, k = corre ? 1 : limitar(this.vel / 1.35, 0.55, 1.15), f = this.fase;
      this.fase += (this.vel * dt) / ((corre ? PASSADA_CORRE : PASSADA * k) * this.esc);
      for (const [c, jo, p, o] of [[CE, JE, TE, 0], [CD, JD, TD, 0.5]]) { q[c] = ciclo(m.coxa, f + o) * k; q[jo] = ciclo(m.joelho, f + o) * k; q[p] = ciclo(m.pe, f + o) * k; }
      const b = corre ? 0.95 : 0.62;
      q[OE] = (q[CD] - 9) * b; q[OD] = (q[CE] - 9) * b;
      if (corre) { q[VE] = q[VD] = 92; fecha = 0.35; pulo = Math.abs(Math.sin(f * 6.2832 + 0.9)) * 0.045; } else { q[VE] += Math.max(q[OE], 0) * 0.7; q[VD] += Math.max(q[OD], 0) * 0.7; }
      q[INC] = corre ? 9 : 2.5;
      q[GIR] = Math.sin(f * 6.2832) * (corre ? 9 : 5);
      q[OLHA] = -q[GIR];
    } else if (this.faz === 'senta') {
      q[CE] = 84 + j * 8; q[CD] = 88 - j * 10; q[JE] = 66 + j * 14; q[JD] = 74 - j * 26; q[INC] = -11; q[NOD] = 6;
      // braço no braço da cadeira ou mão na barriga. antes ficava segurando uma cerveja invisível
      if (j > 0.6) { q[OE] = q[OD] = 6; q[VE] = 80; q[VD] = 74; fecha = 1.12; } else { q[OE] = q[OD] = 4; q[VE] = q[VD] = 73; q[AE] = q[AD] = 17; fecha = 0.04; }
      apoio = 0.4;
    } else if (this.faz === 'deita') {
      const barriga = j > 0.62;
      tombo = barriga ? -Math.PI / 2 : Math.PI / 2;
      q[CE] = barriga ? -4 : 46; q[JE] = barriga ? 34 + Math.sin(t * 0.7) * 22 : 88; q[JD] = barriga ? 18 : 4; q[OE] = q[OD] = barriga ? 128 : 4; q[VE] = q[VD] = barriga ? 96 : 18; q[AE] = q[AD] = barriga ? 24 : 14; q[NOD] = barriga ? -22 : 14; fecha = barriga ? 0.8 : 0.3;
      apoio = barriga ? 0.12 : 0.115;
    } else if (this.faz === 'agua') {
      q[AE] = 34 + Math.sin(t * 1.3) * 12; q[AD] = 36 + Math.sin(t * 1.3 + 0.8) * 12; q[OE] = 18 + Math.sin(t * 1.1) * 16; q[OD] = 18 - Math.sin(t * 1.1) * 16; q[VE] = q[VD] = 34; q[INC] = 4 + Math.sin(t * 0.9) * 4; q[GIR] = Math.sin(t * 0.6) * 12;
      pulo = Math.max(0, Math.sin(t * 0.9)) * 0.12;
    } else if (this.faz === 'torce' && !this.medo) {
      const w = t * (7.4 + j * 2);
      if (j < 0.4) { q[OE] = q[OD] = 58; q[VE] = q[VD] = 72; q[AE] = q[AD] = 12; fecha = 0.52 + Math.sin(w * 2.2) * 0.2; q[NOD] = 3; } // palma
      else if (j < 0.72) { q[OE] = 158 + Math.sin(w) * 14; q[OD] = 150 - Math.sin(w) * 14; q[VE] = q[VD] = 22; q[AE] = q[AD] = 16; pulo = Math.max(0, Math.sin(w)) ** 0.7 * 0.16; q[JE] = q[JD] = Math.max(0, -Math.sin(w)) * 30; q[CE] = q[CD] = q[JE] * 0.5; } // pulando
      else if (j < 0.88) { q[OD] = 74; q[VD] = 38; q[AD] = 6; q[NOD] = 2; fecha = 0.35; } // filmando pro grupo da família
      else { q[OE] = 150 + Math.sin(w * 0.9) * 18; q[VE] = 20; q[AE] = 14; }
    } else {
      const s = Math.sin(t * 0.45 + j * 9);
      q[CE] = 2 + s * 1.5; q[JE] = 4 + s * 2; q[CD] = -1; q[JD] = 1; q[GIR] = s * 4; q[INC] = 1; q[NOD] = 3;
      if (this.medo > 0) { q[OE] = q[OD] = 74; q[VE] = q[VD] = 96; q[INC] = -7; fecha = 0.25; }
      else if (this.papo) { const w = Math.sin(t * (1.6 + j)) * saturar(Math.sin(t * 0.31 + j * 20) * 3); q[OD] = 22 + w * 16; q[VD] = 72 + w * 22; q[AD] = 14; q[NOD] = 2 + Math.sin(t * 2.1) * 3; }
      else if (j < 0.4) { q[OE] = -6; q[AE] = 36; q[VE] = 84; q[NOD] = 4; fecha = 1.35; } // mão na cintura, esperando alguém que tá sempre chegando
      else if (j < 0.6) { q[OE] = q[OD] = 24; q[VE] = 96; q[VD] = 90; fecha = 1.05; } // braço cruzado
    }
    if (this.guarda && this.vel < 2.1) { q[OD] = -16; q[VD] = 130; q[AD] = 5; if (this.vel < 0.15) { q[OE] = 2; q[VE] = 16; q[AE] = this.abre; } fecha = 0.14; }
    if (this.mira !== undefined && this.faz !== 'deita') q[OLHA] += limitar(this.mira / RAD, -72, 72);
    const k = this.novo ? 1 : 1 - Math.exp(-dt * (this.vel > 0.15 ? 16 : 7));
    for (let i = 0; i < 16; i++) a[i] += (q[i] * RAD - a[i]) * k;
    this.fecha += (fecha - this.fecha) * k;
    this.tombo += (tombo - this.tombo) * k;
    // quadril fica na altura que encosta o pé mais baixo no chão, assim ninguém flutua
    const alt = apoio ?? -Math.min(sola(a[CE], a[JE], a[TE])[0], sola(a[CD], a[JD], a[TD])[0]);
    this.alt += (alt + pulo - this.alt) * (this.novo ? 1 : 1 - Math.exp(-dt * 24));
    this.novo = false;
  }
}

export default class Gente {
  constructor(mundo, nivel) {
    const f = nivel.transito / 20;
    this.mundo = mundo;
    this.alcance = { 8: 80, 14: 115, 20: 150, 28: 200 }[nivel.transito] ?? 110;
    this.corte = nivel.transito < 10 ? [0, 26] : nivel.transito < 16 ? [9, 36] : [16, 55];
    this.meta = Math.round(34 * f + 6);
    this.teto = Math.round(46 * f + 8); // da praia
    this.sombras = nivel.transito < 10 ? 1 : 2;
    this.meio = metade(nivel);
    this.p = { corpo: programa('gente', nivel.sombraLeve ? { SOMBRA_LEVE: true } : {}), sombra: programa('gente', { PASSE_SOMBRA: true }), assa: programa('gente_assar') };
    this.l = [];
    this.praia = new Map();
    this.vaga = 0;
    this.primeira = 40;
    this.buf = new ArrayBuffer(PASSO * 256);
    this.f = new Float32Array(this.buf);
    this.s = new Int16Array(this.buf);
  }

  /** Chega dps do menu: calçada vazia por um segundo é melhor que barra de carregar parada. */
  trazer(base = '') { return (this.vindo ??= this.buscar(base).catch((e) => { this.vindo = null; throw e; })); }
  async buscar(base) {
    const [pac, tex] = await Promise.all([abrirPacote(`${base}modelos/gente.bin`), abrirPacote(`${base}tex/gente${this.meio}.bin`)]);
    const campos = (v) => [{ dados: v, passo: PASSO_V, campos: [[0, 3, gl.SHORT, 0], [1, 2, gl.UNSIGNED_BYTE, 6], [2, 4, gl.BYTE, 8, true], [3, 4, gl.UNSIGNED_BYTE, 12, true], [10, 2, gl.UNSIGNED_SHORT, 16, true]] }];
    const malha = (v, i) => {
      const inst = gl.createBuffer(), m = criarMalha([...campos(v), { buffer: inst, passo: PASSO, campos: [[4, 4, gl.FLOAT, 0, false, 1], [5, 4, gl.FLOAT, 16, false, 1], ...[6, 7, 8, 9].map((l, k) => [l, 4, gl.SHORT, 32 + k * 8, true, 1])] }], i);
      return Object.assign(m, { inst, qtd: 0 });
    };
    const L = this.meio ? 256 : 512, cru = criarTextura({ larg: L * 2, alt: L * 2 }), modelos = [];
    this.atlas = criarTextura({ tipo: 'lista', larg: L, alt: L, prof: TIPOS.length, niveis: 'todos', aniso: 2 });
    for (const [k, n] of TIPOS.entries()) {
      const im = await createImageBitmap(new Blob([tex[n].bytes], { type: 'image/webp' }), { colorSpaceConversion: 'none' });
      // um por quadro: os sete de uma vez davam um soluço bem na hora de arrancar
      await new Promise(requestAnimationFrame);
      this.assar(cru, im, k);
      modelos.push({ ...pac[`${n}0v`].extra, nivel: [0, 1, 2].map((q) => malha(lerVertices(pac[`${n}${q}v`].bytes), lerIndices(pac[`${n}${q}i`].bytes))) });
    }
    apagarTextura(cru);
    gerarMips(this.atlas);
    this.acessorios = [canga(), guardaChuva()].map((g) => ({ eixos: { ombro: [0, 0, 0], cotovelo: [0, 0, 0], nuca: [0, 1.5, 0] }, relevo: 0, nivel: [malha(g.v, g.i)] }));
    this.modelos = modelos;
  }
  /** Os quatro canais vêm em azulejos cinza, pq webp respeita cinza e borra cor. */
  assar(cru, im, k) {
    preencher(cru, im);
    im.close();
    for (const q of [gl.DEPTH_TEST, gl.BLEND, gl.CULL_FACE]) gl.disable(q);
    const a = criarAlvo({ cor: [this.atlas], camada: k });
    usarAlvo(a);
    this.p.assa.usar().tex('tCru', cru);
    telaCheia();
    apagarAlvo(a);
  }

  saiu(b) { for (const [k, g] of this.praia) if (g.bloco === b.k) this.praia.delete(k); this.l = this.l.filter((p) => !p.via || p.via.oz !== b.oz || p.via.ox !== b.ox); }
  limpar() { this.l = []; this.praia.clear(); this.primeira = 40; this.palco = undefined; }

  /* ---------- de onde sai essa gente ---------- */
  lotacao(hora) { for (let i = 1; i < HORAS.length; i++) if (hora <= HORAS[i][0]) return misturar(HORAS[i - 1][1], HORAS[i][1], (hora - HORAS[i - 1][0]) / (HORAS[i][0] - HORAS[i - 1][0])); return 0.1; }

  nova(tipo, faz) { const p = new Pessoa(tipo, this.modelos[tipo], faz); return p; }

  calcada(cam, primeira) {
    const { mundo, rede } = this, a = Math.random() * 6.2832, d = primeira ? 8 + Math.random() * this.alcance : misturar(0.6, 1, Math.random()) * this.alcance, x = cam.pos[0] + Math.sin(a) * d, z = cam.pos[2] + Math.cos(a) * d, F = cam.frente;
    // na cara do jogador ninguém brota: ou nasce longe, ou nasce nas costas
    if (!primeira && Math.sin(a) * F[0] + Math.cos(a) * F[2] > 0.5 && d < this.alcance * 0.85) return;
    const r = rede.perto(x, z, { raio: 34, filtro: (v) => v.urbana && !v.ponte && !v.alca && v.classe < 6 && v.classe > 0 && v.t1 - v.t0 > 14 });
    if (!r) return;
    const s = {}, lado = Math.random() < 0.5 ? 1 : -1, fora = r.v.meia + 1.05 + Math.random() * 0.7, px = r.x - r.dz * lado * fora, pz = r.z + r.dx * lado * fora;
    if (!mundo.chao(px, pz, 1e4, s) || s.tipo !== 2) return;
    for (const o of this.l) if (Math.abs(o.x - px) < 7 && Math.abs(o.z - pz) < 7) return;
    const orla = this.areiaPerto(px, pz), n = Math.random() < 0.34 ? 2 : 1, sent = Math.random() < 0.5 ? 1 : -1, sorte = Math.random(), corre = orla && sorte < 0.2, para = !corre && sorte > 0.8, vel = corre ? 2.6 + Math.random() * 0.8 : 1.05 + Math.random() * 0.4;
    for (let k = 0; k < n; k++) {
      const q = Math.random(), par = k ? this.l.at(-1) : null, sai = corre ? (q < 0.55 ? 0 : 5) : orla && q < 0.4 ? (q < 0.2 ? 2 : 5) : q < 0.42 ? 0 : q < 0.6 ? 6 : q < 0.7 ? 1 : q < 0.83 ? 3 : 4, p = this.nova(par?.tipo !== sai ? sai : corre ? 5 - sai : OUTRO[sai], para ? 'para' : 'anda');
      if (par) p.fase = par.fase + 0.3 + Math.random() * 0.4;
      Object.assign(p, { via: r.v, s: r.s + (para ? 0 : k * 0.1), sent, lado, fora: fora - r.v.meia + (n > 1 && !para ? (k - 0.5) * 0.62 : 0), ritmo: vel, x: px + (para && k ? r.dx * 0.95 : 0), z: pz + (para && k ? r.dz * 0.95 : 0), papo: para && n > 1 });
      p.y = s.y;
      p.g = para ? (n > 1 ? Math.atan2(r.dx, r.dz) + (k ? Math.PI : 0) : Math.atan2(r.dz * lado, -r.dx * lado) + (Math.random() - 0.5) * 2) : Math.atan2(r.dx * sent, r.dz * sent);
      this.l.push(p);
    }
  }
  areiaPerto(x, z) { for (const [a, c] of [[40, 0], [-40, 0], [0, 40], [0, -40]]) { const b = this.mundo.em(x + a, z + c); if (b?.piso[((z + c - b.oz) >> 3) * 128 + ((x + a - b.ox) >> 3)] === 1) return true; } return false; }

  /** Caminhada na beira: acha a areia molhada mais perto do ponto sorteado e segue a linha da maré. */
  beira(cam, mar, primeira) {
    const a = Math.random() * 6.2832, d = primeira ? 10 + Math.random() * this.alcance : misturar(0.65, 1, Math.random()) * this.alcance, s = {};
    let x = cam.pos[0] + Math.sin(a) * d, z = cam.pos[2] + Math.cos(a) * d;
    for (let k = 0; k < 14; k++) {
      if (!this.mundo.chao(x, z, 1e4, s) || s.tipo !== 255 || s.piso !== 1 || s.y > mar + 4 || s.y < mar - 1) return;
      const falta = s.y - mar - 0.55, l = Math.hypot(s.nx, s.nz);
      if (Math.abs(falta) < 0.3) break;
      if (l < 0.004 || k === 13) return;
      x += (s.nx / l) * Math.sign(falta) * 5; z += (s.nz / l) * Math.sign(falta) * 5;
    }
    const corre = Math.random() < 0.28, n = !corre && Math.random() < 0.45 ? 2 : 1, sent = Math.random() < 0.5 ? 1 : -1, ritmo = corre ? 2.5 + Math.random() * 0.9 : 0.95 + Math.random() * 0.4;
    for (let k = 0; k < n; k++) { const sai = corre ? (Math.random() < 0.6 ? 2 : 5) : [2, 5, 0, 3, 5][Math.floor(Math.random() * 5)], p = this.nova(k && this.l.at(-1).tipo === sai ? OUTRO[sai] : sai, 'beira'); Object.assign(p, { x: x + k * 0.5, z: z + k * 0.4, y: s.y, sent, ritmo, nivel: 0.3 + k * 0.07 + Math.random() * 0.3, g: Math.atan2(-s.nz * sent, s.nx * sent) }); this.l.push(p); }
  }
  margem(p, dt, mar) {
    const s = N, ok = this.mundo.chao(p.x, p.z, p.y + 2, s), l = Math.hypot(s.nx, s.nz);
    if (!ok || l < 1e-3) return;
    const ux = s.nx / l, uz = s.nz / l, k = limitar((s.y - mar - p.nivel) * 1.6, -0.9, 0.9);
    p.vel = aproximar(p.vel, p.ritmo, 5, dt);
    p.g = aproximarAngulo(p.g, Math.atan2(-uz * p.sent + ux * k, ux * p.sent + uz * k), 1.8, dt);
    p.x += Math.sin(p.g) * p.vel * dt; p.z += Math.cos(p.g) * p.vel * dt;
  }

  /** Cada guarda-sol tem a sua turma: quem senta, quem deita na canga, quem tá na água. */
  turma(b, i, mar) {
    const s = b.sois, x = s[i] + b.ox, z = s[i + 2] + b.oz, g = s[i + 3], c = Math.cos(g), q = Math.sin(g), sorte = (k) => { const v = Math.sin((s[i] + s[i + 2] * 1.7) * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); }, l = [], chao = {};
    const por = (a, k, giro, faz, tipo) => {
      const p = this.nova(tipo, faz);
      p.x = x + c * a + q * k; p.z = z - q * a + c * k;
      if (!this.mundo.chao(p.x, p.z, s[i + 1] + 2, chao)) return null;
      p.y = chao.y; p.g = giro; p.sem = sorte(l.length + 31); p.jeito = sorte(l.length + 57); p.fixo = true;
      l.push(p);
      return p;
    };
    let antes = -1;
    const quem = (k) => { const v = sorte(k), t = v < 0.44 ? 2 : v < 0.84 ? 5 : v < 0.92 ? 6 : 0; return (antes = t === antes ? OUTRO[t] : t); };
    CADEIRAS.forEach(([a, k], n) => { if (sorte(n) < 0.58) por(a, k - 0.1, g, 'senta', quem(n + 4)); });
    if (sorte(8) < 0.36) { const p = por(-2.15, 0.35, g + (sorte(9) - 0.5) * 0.8, 'deita', sorte(10) < 0.5 ? 2 : 5); if (p) p.canga = sorte(11); }
    if (sorte(12) < 0.3) por(1.7 + sorte(13), 1.6, g + (sorte(14) - 0.5) * 5, 'para', quem(15));
    if (sorte(16) < 0.42) { // desce até a água bater na cintura
      const n = {}, fundo = mar - 0.62 - sorte(17) * 0.42;
      let u = x + q * 6, w = z + c * 6;
      for (let k = 0; k < 40 && this.mundo.chao(u, w, 1e4, n); k++) { if (n.y < fundo) { const p = this.nova(quem(18), 'agua'); Object.assign(p, { x: u, y: n.y, z: w, g: g + sorte(19) * 6.28, sem: sorte(20), fixo: true }); l.push(p); break; } u += q * 3 + (sorte(21) - 0.5) * 2; w += c * 3 + (sorte(22) - 0.5) * 2; }
    }
    return l;
  }

  /** Torcida na largada e na chegada. Campeonato de bairro sem plateia não existe. */
  plateia(perc, s0) {
    const s = {}, L = perc.L;
    for (let k = 0, n = Math.round(this.meta * 0.75); k < n; k++) {
      const d = s0 + (s0 ? -34 : -14) + Math.random() * 48, onde = perc.fechado ? (d + L) % L : limitar(d, 0.5, L - 0.5), lado = k % 2 ? 1 : -1, { x, z, dx, dz } = perc.em(onde, lado * (perc.em(onde, 0).meia + 1 + Math.random() ** 1.6 * 2.4));
      if (!this.mundo.chao(x, z, 1e4, s) || s.tipo < 2 || perc.dentro(x, z, 0.6)) continue;
      if (this.l.some((o) => Math.hypot(o.x - x, o.z - z) < 0.6)) continue;
      const p = this.nova([0, 4, 6, 3, 1, 5, 0][Math.floor(Math.random() * 7)], 'torce');
      Object.assign(p, { x, y: s.y, z, g: Math.atan2(dz * lado, -dx * lado) + (Math.random() - 0.5) * 0.9, fixo: true });
      this.l.push(p);
    }
  }

  /* ---------- andar ---------- */
  /** Contorna o quarteirão: na esquina pega a rua mais fechada pro lado de quem anda. */
  virar(p) {
    const { rede } = this, v = p.via, no = p.sent > 0 ? v.b : v.a, dir = p.lado * p.sent, o = rede.ponto(v, limitar(p.s, 0, v.L)), dx = o.dx * p.sent, dz = o.dz * p.sent;
    let melhor = null, giro = -9;
    for (const { v: w, ponta } of rede.nos.get(no) ?? []) {
      if (w === v || !w.urbana || w.ponte || w.alca || w.classe > 5 || w.t1 - w.t0 < 6) continue;
      const q = rede.ponto(w, ponta ? w.t1 : w.t0), s = ponta ? -1 : 1, a = Math.atan2(dx * q.dz * s - dz * q.dx * s, dx * q.dx * s + dz * q.dz * s) * dir;
      if (a > giro) { giro = a; melhor = { v: w, s }; }
    }
    if (melhor && giro > -0.6) { Object.assign(p, { via: melhor.v, sent: melhor.s, s: melhor.s > 0 ? melhor.v.t0 : melhor.v.t1, lado: dir * melhor.s }); } else p.sent = -p.sent;
  }

  caminhar(p, dt) {
    const v = p.via, o = this.rede.ponto(v, limitar(p.s, 0, v.L)), f = (v.meia + p.fora) * p.lado, tx = o.x - o.dz * f, tz = o.z + o.dx * f, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    if (d < 1.3) { p.s += p.sent * p.ritmo * dt; if (p.s > v.t1 - 0.4 || p.s < v.t0 + 0.4) if ((p.s > v.t1 - 0.4) === p.sent > 0) this.virar(p); }
    p.vel = aproximar(p.vel, p.ritmo * (d < 0.25 ? 0.4 : 1), 5, dt);
    if (d > 0.05) p.g = aproximarAngulo(p.g, Math.atan2(dx, dz), d < 0.5 ? 2.5 : 5, dt);
    const passo = Math.min(p.vel * dt, d);
    p.x += Math.sin(p.g) * passo * 0.6 + (dx / (d || 1)) * passo * 0.4;
    p.z += Math.cos(p.g) * passo * 0.6 + (dz / (d || 1)) * passo * 0.4;
  }

  /** Carro vindo em cima? Sai da frente. Devolve true se tá correndo do carro. */
  fugir(p, corpos, dt) {
    let perigo = 0, sx = 0, sz = 0;
    for (const c of corpos) {
      const v = c.vel, dx = p.x - c.p[0], dz = p.z - c.p[2];
      if (Math.abs(dx) > 70 || Math.abs(dz) > 70 || Math.abs(c.p[1] - p.y) > 3) continue;
      const Z = c.Z, lz = Math.hypot(Z[0], Z[2]) || 1, fx = v > 1 ? c.v[0] / v : Z[0] / lz, fz = v > 1 ? c.v[2] / v : Z[2] / lz, ao = dx * fx + dz * fz, la = dx * -fz + dz * fx, meia = c.meta.larg / 2, t = ao / Math.max(v, 1);
      const quer = meia + 1.5 + Math.min(v, 30) * 0.02;
      if (ao < -c.meta.compr * 0.6 || t > 1.5 || Math.abs(la) > quer || (v < 1 && ao > c.meta.compr * 0.5 + 0.5)) continue;
      const lado = Math.abs(la) < 0.25 && p.via ? Math.sign((this.rede.ponto(p.via, limitar(p.s, 0, p.via.L)).dx * p.lado * fx + 1e-6)) || 1 : Math.sign(la) || 1, k = 1.6 - t;
      if (k > perigo) { perigo = k; sx = -fz * lado; sz = fx * lado; }
    }
    if (perigo) { p.medo = 2.4; p.fx = sx; p.fz = sz; p.susto = 0.45; } else p.medo = Math.max(0, p.medo - dt);
    p.susto = (p.susto ?? 0) - dt;
    if (p.susto <= 0) return false;
    p.vel = aproximar(p.vel, 5.4, 9, dt);
    p.g = aproximarAngulo(p.g, Math.atan2(p.fx, p.fz), 14, dt);
    let nx = p.x + p.fx * p.vel * dt, nz = p.z + p.fz * p.vel * dt;
    // muro atrás: escorrega pela parede em vez de entrar na casa do vizinho
    this.mundo.paredes(nx, nz, 0.5, (ax, az, bx, bz, y0, y1) => {
      if (p.y + 1 < y0 || p.y + 0.6 > y1) return;
      const ux = bx - ax, uz = bz - az, t = limitar(((nx - ax) * ux + (nz - az) * uz) / (ux * ux + uz * uz || 1), 0, 1), ex = nx - ax - ux * t, ez = nz - az - uz * t, d = Math.hypot(ex, ez);
      if (d < 0.4 && d > 1e-4) { nx += (ex / d) * (0.4 - d); nz += (ez / d) * (0.4 - d); }
    }, () => {});
    p.x = nx; p.z = nz;
    return true;
  }

  /** Último recurso, com o carro de lado e tudo: quem o reflexo não salvou sai pela lateral mais perto da carroceria. */
  desviar(p, corpos) {
    for (const c of corpos) {
      const dx = p.x - c.p[0], dz = p.z - c.p[2];
      if (Math.abs(dx) > 4 || Math.abs(dz) > 4 || Math.abs(c.p[1] - p.y) > 3) continue;
      const Z = c.Z, l = Math.hypot(Z[0], Z[2]) || 1, fx = Z[0] / l, fz = Z[2] / l, ao = dx * fx + dz * fz, la = dz * fx - dx * fz, falta = c.meta.larg / 2 + 0.32 - Math.abs(la);
      if (falta <= 0 || Math.abs(ao) > c.meta.compr / 2 + 0.32) continue;
      const k = falta * (Math.sign(la) || 1);
      p.x -= fz * k; p.z += fx * k; p.medo = 2.4;
    }
  }

  passo(dt, { cam, corpos, jogador, rede, hora, chuva, mar, sol, percurso }) {
    this.rede = rede;
    if (!this.modelos) return;
    const P = cam.pos, R = this.alcance, chove = chuva > 0.4, cheio = this.lotacao(hora) * (chove ? 0.45 : 1);
    if (percurso !== this.palco) {
      this.l = this.l.filter((p) => p.faz !== 'torce');
      this.palco = percurso;
      this.chegou = !percurso || percurso.fechado;
      if (percurso) this.plateia(percurso, 0);
    }
    if (percurso && !this.chegou) {
      // o pessoal da chegada só existe qdo o chão de lá já carregou
      const f = percurso.em(percurso.L - 1, 0);
      if (Math.hypot(f.x - P[0], f.z - P[2]) < 380 && this.mundo.em(f.x, f.z)) { this.chegou = true; this.plateia(percurso, percurso.L); }
    }
    /* beira d'água */
    let naBeira = 0, torcida = 0;
    for (const p of this.l) { if (p.faz === 'beira') naBeira++; else if (p.faz === 'torce') torcida++; }
    if (sol > 2 && !chove && naBeira < this.teto * 0.4) for (let i = 0; i < (this.primeira > 0 ? 6 : 2); i++) this.beira(cam, mar, this.primeira > 0);
    /* calçada */
    const naRua = this.l.length - torcida - naBeira, falta = Math.round(this.meta * cheio) - naRua;
    for (let i = 0, n = Math.min(falta, this.primeira > 0 ? 8 : 1); i < n; i++) this.calcada(cam, this.primeira > 0);
    this.primeira--;
    this.l = this.l.filter((p) => (p.via?.morta ? false : p.faz === 'torce' ? true : Math.hypot(p.x - P[0], p.z - P[2]) < R * 1.12));
    /* praia */
    if ((this.vaga -= dt) < 0) {
      this.vaga = 0.35;
      const aberta = sol > 8 && !chove;
      for (const [k, g] of this.praia) if (!aberta || Math.hypot(g.x - P[0], g.z - P[2]) > R * 1.15) this.praia.delete(k);
      if (aberta) {
        const perto = [];
        for (const b of this.mundo.blocos.values()) if (b.sois?.length && this.mundo.distancia(b, P) < R) for (let i = 0; i < b.sois.length; i += 5) { const d = Math.hypot(b.sois[i] + b.ox - P[0], b.sois[i + 2] + b.oz - P[2]); if (d < R && !this.praia.has(`${b.k}:${i}`)) perto.push([d, b, i]); }
        perto.sort((a, b) => a[0] - b[0]);
        let n = 0;
        for (const g of this.praia.values()) n += g.l.length;
        for (const [, b, i] of perto) { if (n >= this.teto * saturar(cheio * 1.3)) break; const l = this.turma(b, i, mar); this.praia.set(`${b.k}:${i}`, { l, bloco: b.k, x: b.sois[i] + b.ox, z: b.sois[i + 2] + b.oz }); n += l.length; }
      }
    }
    const s = {}, J = jogador.p, rapido = jogador.vel > 8;
    this.todos = this.l.slice();
    for (const g of this.praia.values()) this.todos.push(...g.l);
    for (const p of this.todos) {
      const d = Math.hypot(p.x - P[0], p.z - P[2]);
      p.d = d;
      if (d > R * 1.1) continue;
      const corre = d < 75 && this.fugir(p, corpos, dt);
      if (!corre) {
        if (p.medo > 0.2 || p.fixo || p.faz === 'para') { p.vel = aproximar(p.vel, 0, 9, dt); if (p.medo > 0 && p.susto > -1.6) p.g = aproximarAngulo(p.g, Math.atan2(J[0] - p.x, J[2] - p.z), 6, dt); if (corre === false && p.medo > 0 && p.fixo && p.faz !== 'torce') p.faz = 'para'; } else if (p.faz === 'beira') this.margem(p, dt, mar); else this.caminhar(p, dt);
      }
      this.desviar(p, corpos);
      if (p.vel > 0.1 || p.medo > 0) if (this.mundo.chao(p.x, p.z, p.y + 1.1, s)) p.y = aproximar(p.y, s.y, 14, dt);
      // carro passando voado: o pescoço vai junto
      const jx = J[0] - p.x, jz = J[2] - p.z, jd = Math.hypot(jx, jz);
      p.mira = (rapido || p.faz === 'torce') && jd < 42 ? anguloCurto(Math.atan2(jx, jz) - p.g) : (p.d < 60 && p.faz === 'para' && !p.papo ? Math.sin(p.t * 0.23 + p.jeito * 30) * 0.7 : undefined);
      p.guarda = chove && p.faz !== 'agua' && p.jeito > 0.25 && !p.medo;
      p.mexer(dt);
    }
  }

  /* ---------- desenho ---------- */
  quadro(cam) {
    if (!this.modelos) return;
    const listas = this.modelos.map(() => [[], [], []]), P = cam.pos, F = cam.frente, R = this.alcance, canga = [], chuva = [];
    for (const p of this.todos ?? []) {
      if (p.d > R || p.d === undefined) continue;
      const dx = p.x - P[0], dz = p.z - P[2];
      if (p.d > 14 && (dx * F[0] + dz * F[2]) / p.d < 0.15) continue;
      const n = p.d < this.corte[0] ? 0 : p.d < this.corte[1] ? 1 : 2;
      listas[p.tipo][n].push(p);
      if (p.canga !== undefined) canga.push(p);
      if (p.guarda) chuva.push(p);
    }
    // mancha de contato no pé (quem desenha é a camada dos carros, que já tem isso pronto): sem ela o povo levita qdo fecha o tempo
    this.mundo.pes = listas.flat(2).filter((p) => p.d < 45 && p.faz !== 'agua').map((p) => (p.faz === 'deita' ? [p.x, p.y + 0.02, p.z, 0.8, p.g, 0.14, 0.62] : [p.x, p.y + 0.02, p.z, 1.15, p.g, 0.06, 0.1]));
    listas.forEach((t, i) => t.forEach((l, n) => this.subir(this.modelos[i].nivel[n], l, P, R)));
    this.subir(this.acessorios[0].nivel[0], canga, P, R, 1);
    this.subir(this.acessorios[1].nivel[0], chuva, P, R, 2);
  }
  subir(m, l, P, R, que = 0) {
    m.qtd = Math.min(l.length, 256);
    if (!m.qtd) return;
    const { f, s } = this;
    for (let k = 0; k < m.qtd; k++) {
      const p = l[k], o = k * 16, some = suavizar(R, R * 0.93, p.d), e = p.esc * some;
      f[o] = p.x - P[0]; f[o + 1] = p.y - P[1] + (que === 1 ? 0.02 + 0.925 : que === 2 ? 0.925 * e : p.alt * e); f[o + 2] = p.z - P[2]; f[o + 3] = p.g;
      f[o + 4] = que === 1 ? some : e; f[o + 5] = que ? 0 : p.tombo; f[o + 6] = p.fecha; f[o + 7] = que ? (p.canga ?? p.sem) : p.sem;
      for (let i = 0; i < 16; i++) s[k * 32 + 16 + i] = que ? 0 : (limitar(p.ang[i] / Math.PI, -1, 1) * 32767) | 0;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, m.inst);
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(this.buf, 0, m.qtd * PASSO), gl.DYNAMIC_DRAW);
  }

  pintar(p, desde = 0) {
    // saia e mecha de cabelo são folha solta, sem costas: tem que aparecer dos dois lados
    gl.disable(gl.CULL_FACE);
    [...this.modelos, ...this.acessorios].forEach((t, k) => {
      const { ombro, cotovelo, nuca } = t.eixos, j = JEITO[k] ?? [0, 0, 0, 0, 0];
      p.v4('uJunta', ombro[0], ombro[1], cotovelo[1], cotovelo[2]).v4('uEixo', ombro[2], nuca[1], nuca[2], k);
      if (!desde) p.v4('uVeste', j[0], j[1], j[2], t.relevo).v2('uTom', j[3], j[4]);
      // na sombra o nível de perto usa a malha do meio: ninguém confere dedo em sombra
      t.nivel.forEach((m, n) => { if (m.qtd && n <= 2 - (desde > 1 ? 1 : 0)) desenhar(m, 0, m.n, m.qtd); });
    });
    gl.enable(gl.CULL_FACE);
  }
  sombra(cam, c) { if (this.modelos && c < this.sombras) this.pintar(this.p.sombra.usar(), c + 1); }
  opaco() { if (this.modelos) this.pintar(this.p.corpo.usar().tex('tGente', this.atlas)); }
}

/* ---------- canga e guarda-chuva, que não precisam de osso ---------- */
function juntar(v, i) {
  const b = new ArrayBuffer(v.length * PASSO_V), s = new Int16Array(b), u = new Uint8Array(b), n = new Int8Array(b);
  v.forEach(([x, y, z, nx, ny, nz, mat], k) => { const o = k * PASSO_V; s.set([x * 1e4, y * 1e4, z * 1e4], o / 2); u[o + 6] = mat; u[o + 7] = 255; n.set([nx * 127, ny * 127, nz * 127], o + 8); });
  return { v: new Uint8Array(b), i: Uint16Array.from(i) };
}
function canga() {
  const v = [], i = [];
  for (let k = 0; k <= 6; k++) for (const x of [0.46, -0.46]) v.push([x, Math.sin(k * 2.1 + x) * 0.006, -0.88 + k * 0.293, 0, 1, 0, 6]);
  for (let k = 0; k < 6; k++) { const a = k * 2; i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  return juntar(v, i);
}
function guardaChuva() {
  const v = [], i = [], c = [-0.165, 0.265], anel = (r, y, vira) => { for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.2832; v.push([c[0] + Math.cos(a) * r, y, c[1] + Math.sin(a) * r, Math.cos(a) * 0.5 * vira, 0.86 * vira, Math.sin(a) * 0.5 * vira, 7]); } };
  for (const vira of [1, -1]) {
    const o = v.length;
    v.push([c[0], 2.13, c[1], 0, vira, 0, 7]);
    anel(0.3, 2.07, vira); anel(0.53, 1.9, vira);
    for (let k = 0; k < 8; k++) { const a = o + 1 + k, b = o + 1 + ((k + 1) % 8), t = [o, b, a, a, b, a + 8, b, b + 8, a + 8]; if (vira < 0) t.reverse(); i.push(...t); }
  }
  for (const [dx, dz] of [[0.008, 0], [0, 0.008]]) { const o = v.length; for (const [l, y] of [[-1, 1.18], [1, 1.18], [1, 2.12], [-1, 2.12]]) v.push([c[0] + dx * l, y, c[1] + dz * l, 0, 0.3, 0.9, 7]); i.push(o, o + 1, o + 2, o, o + 2, o + 3, o, o + 2, o + 1, o, o + 3, o + 2); }
  return juntar(v, i);
}
// RNCWEB
