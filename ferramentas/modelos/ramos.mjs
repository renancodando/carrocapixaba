// Ramo modelado folha por folha e fotografado em quatro poses: castanheira-da-praia num atlas; eucalipto, casuarina e dois de flamboyant no outro.
// Antes isso era pintado em canvas. De longe passava, a oito metros o flamboyant virava samambaia de plástico e a casuarina, palmeirinha.
// uso: node ramos.mjs <pasta de saída> [castanheira] [ramos]
import fs from 'node:fs';
import path from 'node:path';
import { cruz, misturar, normalizar, ponto, qEixo, qGirar, somarEscalado as mais, sorteador, subtrair } from '../../fonte/base/matematica.js';
import { forquilhas } from '../../fonte/mundo/arvores_malha.js';
import { desenhar, montar } from './fotografar.mjs';

const CIMA = [0, 1, 0], AUREO = 2.39996, gira = (v, e, g) => qGirar(qEixo(e, g), v), reto = (v, d) => normalizar(mais(v, d, -ponto(v, d)));
const paleta = (...l) => l.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
const malha = () => ({ pos: [], nor: [], uv: [], idx: [] });

class Ramo {
  constructor(semente, tons, casca) { Object.assign(this, { rnd: sorteador(semente), tons: paleta(...tons), casca: paleta(casca)[0], pau: malha(), verde: malha(), cor: [] }); }
  um(l) { return l[(this.rnd() * l.length) | 0]; }
  mais(k) { return (this.rnd() - 0.5) * 2 * k; }
  por(m, p, n, u, v) { m.pos.push(...p); m.nor.push(...n); m.uv.push(u, v); return m.pos.length / 3 - 1; }
  /** Cada folha tem o tom dela: o número mora na parte inteira do u. */
  tom(c, k = 0.16) { const f = 1 + this.mais(k), q = this.mais(k * 0.5); return this.cor.push([c[0] * f * (1 + q), c[1] * f, c[2] * f * (1 - q)]) - 1; }

  /** Caminho que sai num rumo e vai cedendo ao peso. */
  arco(o, d, compr, seg, cai, torto = 0) {
    const P = [o];
    for (let k = 0; k < seg; k++) { d = normalizar([d[0] + this.mais(torto), d[1] - cai / seg + this.mais(torto), d[2] + this.mais(torto)]); P.push(mais(P.at(-1), d, compr / seg)); }
    return P;
  }

  cano(P, r0, r1, lados = 5) {
    let U = [1, 0, 0], ant = null;
    P.forEach((p, k) => {
      const d = normalizar(subtrair(P[Math.min(k + 1, P.length - 1)], P[Math.max(k - 1, 0)]));
      U = reto(Math.abs(ponto(U, d)) > 0.95 ? [0.1, 0.3, 1] : U, d);
      const T = cruz(d, U), r = misturar(r0, r1, k / (P.length - 1));
      const anel = Array.from({ length: lados + 1 }, (_, q) => { const g = ((q % lados) / lados) * 6.28318, n = [0, 1, 2].map((e) => U[e] * Math.cos(g) + T[e] * Math.sin(g)); return this.por(this.pau, mais(p, n, r), n, q / lados, k * 0.37); });
      if (ant) for (let q = 0; q < lados; q++) this.pau.idx.push(ant[q], ant[q + 1], anel[q + 1], ant[q], anel[q + 1], anel[q]);
      ant = anel;
    });
  }

  /** Raminho bifurcando até cada ponta, mais grosso embaixo. */
  galhada(pe, pontas, r0, r1, op) {
    const nos = forquilhas(this.rnd, pe, pontas, op), peso = nos.map(() => 0);
    for (let i = nos.length - 1; i > 0; i--) { peso[i] ||= 1; peso[nos[i].pai] += peso[i]; }
    const raio = (i) => r1 + (r0 - r1) * Math.sqrt((peso[i] - 1) / peso[0]);
    for (let i = 1; i < nos.length; i++) { const a = nos[nos[i].pai].p, b = nos[i].p, L = Math.hypot(...subtrair(b, a)); this.cano([a, [0, 1, 2].map((e) => (a[e] + b[e]) / 2 + this.mais(0.05) * L), b], raio(i) * 1.1, raio(i), 5); }
  }

  /** Lâmina dobrada na nervura: a metade de cá e a de lá pegam luz diferente, que é o que faz folha parecer folha. */
  folha(o, d, cima, compr, larg, forma, { cai = 0.3, dobra = 0.25, torce = 0, foice = 0, seg = 8, tom }) {
    const id = this.tom(tom ?? this.um(this.tons)), m = this.verde, a = -cai / seg;
    let p = o, dir = normalizar(d), n = reto(cima, dir), ant = null;
    for (let k = 0; k <= seg; k++) {
      const t = k / seg, s = cruz(dir, n), w = larg * 0.5 * forma(t), c = Math.cos(dobra), q = Math.sin(dobra);
      const nE = [0, 1, 2].map((e) => n[e] * c - s[e] * q), nD = [0, 1, 2].map((e) => n[e] * c + s[e] * q), borda = (g) => [0, 1, 2].map((e) => p[e] + s[e] * w * c * g + n[e] * w * q);
      const l = [this.por(m, borda(1), nE, id + 0.002, t), this.por(m, p, nE, id + 0.498, t), this.por(m, p, nD, id + 0.502, t), this.por(m, borda(-1), nD, id + 0.998, t)];
      if (ant) for (const i of [0, 2]) m.idx.push(ant[i], ant[i + 1], l[i + 1], ant[i], l[i + 1], l[i]);
      ant = l;
      p = mais(p, dir, compr / seg);
      dir = gira(dir, s, a); n = gira(n, s, a);
      if (torce) n = gira(n, dir, torce / seg);
      if (foice) dir = gira(dir, n, foice / seg);
    }
  }

  /** Folha de pena do flamboyant: raque, uns 15 pares de pena e uns 30 folíolos em cada. De verdade são 8 mm cada um, e é isso que dá a renda contra o céu. */
  pena(o, d, cima, compr) {
    const seg = 12, m = this.verde, tom = this.um(this.tons), eixo = [];
    let p = o, dir = normalizar(d), n = reto(cima, dir);
    for (let k = 0; k <= seg; k++) { eixo.push({ p, dir, n }); const s = cruz(dir, n); p = mais(p, dir, compr / seg); const g = -0.075 - this.rnd() * 0.02; dir = gira(dir, s, g); n = gira(n, s, g); }
    this.cano(eixo.map((e) => e.p), 0.0022, 0.001, 3);
    const pares = Math.round(compr * 34);
    for (let k = 0; k < pares; k++) {
      const t = 0.13 + 0.87 * (k / (pares - 1)), i = Math.min(Math.floor(t * seg), seg - 1), f = t * seg - i, q = eixo[i], o2 = mais(q.p, subtrair(eixo[i + 1].p, q.p), f), s = cruz(q.dir, q.n), b = misturar(0.12, 0.85, t ** 1.4), lp = compr * 0.17 * Math.sin(3.14159 * (0.14 + 0.78 * t)) ** 0.6;
      for (const lado of [-1, 1]) {
        const dp = normalizar([0, 1, 2].map((e) => s[e] * lado * Math.cos(b) + q.dir[e] * Math.sin(b) - q.n[e] * (0.1 + this.rnd() * 0.22))), nq = reto(q.n, dp), pe = cruz(nq, dp), id = this.tom(tom, 0.13) + 0.5, N = 15;
        for (let j = 0; j < N; j++) for (const g of [-1, 1]) {
          const u = (j + 0.7) / N, l = 0.0098 * Math.sin(3.14159 * (0.18 + 0.74 * u)) ** 0.7, w = 0.0019, c = mais(o2, dp, lp * u), r = normalizar([0, 1, 2].map((e) => pe[e] * g * 0.94 + dp[e] * 0.34 - nq[e] * 0.12)), nl = normalizar([0, 1, 2].map((e) => nq[e] + pe[e] * g * 0.3));
          const v = [mais(c, dp, -w), mais(mais(c, dp, -w * 0.6), r, l), mais(mais(c, dp, w * 0.6), r, l), mais(c, dp, w)].map((x, y) => this.por(m, x, nl, id, y & 2 ? 0.8 : 0.3));
          m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]);
        }
      }
    }
  }

  /** Fiapo de casuarina: fita de 1 mm que cai com o peso. */
  fio(o, d, compr, cai, larg, id) {
    const P = this.arco(o, d, compr, 6, cai, 0.05), m = this.verde;
    let ant = null;
    P.forEach((p, k) => {
      const t = normalizar(subtrair(P[Math.min(k + 1, 6)], P[Math.max(k - 1, 0)])), s = normalizar([t[1] + 1e-4, -t[0], 0]), g = this.mais(0.9), n = normalizar([s[0] * g, s[1] * g + 0.25, 0.75]), w = larg * (1 - 0.5 * (k / 6)), l = [this.por(m, mais(p, s, w), n, id, k / 6), this.por(m, mais(p, s, -w), n, id, k / 6)];
      if (ant) m.idx.push(ant[0], ant[1], l[1], ant[0], l[1], l[0]);
      ant = l;
    });
  }

  /** Pontas espalhadas num ovo achatado, uma longe da outra. */
  pontas(n, rx, ry, rz) {
    const l = [];
    for (let k = 0; k < n; k++) {
      let m = null, dm = -1;
      for (let t = 0; t < 30; t++) { const a = this.rnd() * 6.28318, r = Math.sqrt(this.rnd()), p = [Math.cos(a) * r * rx, this.mais(ry), Math.sin(a) * r * rz], d = Math.min(9, ...l.map((q) => Math.hypot((p[0] - q[0]), (p[1] - q[1]) * 1.6, (p[2] - q[2]) * 0.7))); if (d > dm) { dm = d; m = p; } }
      l.push(m);
    }
    return l;
  }

  /** De onde olha: negativo é de baixo pra cima, que é como todo mundo vê árvore. */
  foto(raio, chato, sobe, pele, SUPER = 4) {
    const vira = (m) => { for (const v of [m.pos, m.nor]) for (let k = 0; k < v.length; k += 3) { const [x, y, z] = gira([v[k], v[k + 1], v[k + 2]], [1, 0, 0], sobe); v[k] = x; v[k + 1] = y; v[k + 2] = z; } return m; };
    const todos = (m) => Array.from({ length: m.idx.length / 3 }, (_, i) => i), casca = this.casca, pau = vira(this.pau), verde = vira(this.verde), cor = this.cor;
    const tex = (u, v) => { const id = Math.floor(u), k = pele(Math.abs((u - id) * 2 - 1), v), c = cor[id]; return [c[0] * k[0], c[1] * k[1], c[2] * k[2], 255].map((x) => Math.min(Math.max(x, 0), 255)); };
    return desenhar([{ p: pau, tris: todos(pau), tex: (u, v) => { const k = 0.8 + 0.35 * Math.abs(Math.sin(u * 19 + v * 7)); return [casca[0] * k, casca[1] * k, casca[2] * k, 255]; } }, { p: verde, tris: todos(verde), tex, folha: true }], [0, 0, 0], [raio, raio * chato, raio], 0, SUPER);
  }
}

/** Terminalia catappa: folha de um palmo, mais larga perto da ponta, em roseta no fim do galho. A velha avermelha e fica lá até cair no para-brisa. */
function castanheira(semente, sobe) {
  const r = new Ramo(semente, ['#46602c', '#4f6b32', '#3f5829', '#587338', '#5f7b3e', '#384f26'], '#6e5f4c'), velha = paleta('#8d5628', '#93422a', '#a27f3a', '#7c6a34'), nova = paleta('#748f45', '#7d9a4c', '#6a853f'), R = 0.74, C = 0.6;
  const forma = (t) => (t < 0.06 ? 0.1 : Math.sin(3.14159 * t ** 1.45) ** 0.72 + 0.02), pe = [r.mais(0.1), -0.3, 0];
  const pontas = r.pontas(17, R * 0.76, 0.19, R * 0.74);
  r.galhada(pe, pontas, 0.011, 0.005, { turmas: 3, sobe: 0 });
  for (const p of pontas) {
    const ax = normalizar([p[0] * 0.55 + r.mais(0.2), 1, p[2] * 0.55 + r.mais(0.2)]), A = reto([1, 0.1, 0.2], ax), B = cruz(ax, A), n = 8 + ((r.rnd() * 4) | 0), az0 = r.rnd() * 6;
    for (let k = 0; k < n; k++) {
      const f = k / (n - 1), az = az0 + k * AUREO + r.mais(0.25), el = misturar(1.05, -0.18, f ** 0.8) + r.mais(0.16), L = misturar(0.12, 0.235, f ** 0.6) * (0.86 + r.rnd() * 0.3), rad = [0, 1, 2].map((e) => A[e] * Math.cos(az) + B[e] * Math.sin(az)), d = [0, 1, 2].map((e) => ax[e] * Math.sin(el) + rad[e] * Math.cos(el)), c = [0, 1, 2].map((e) => ax[e] * Math.cos(el) - rad[e] * Math.sin(el));
      r.folha(mais(p, ax, -0.03 * f), d, c, L, L * (0.5 + r.rnd() * 0.08), forma, { cai: 0.35 + 0.75 * f + r.mais(0.2), dobra: 0.16 + r.rnd() * 0.18, torce: r.mais(0.5), tom: f > 0.6 && r.rnd() < 0.028 ? r.um(velha) : f < 0.2 ? r.um(nova) : null });
    }
  }
  // nervura clara no meio e uns oito pares saindo dela
  return r.foto(R, C, sobe, (x, t) => { const k = x < 0.06 ? 1.24 : Math.abs(((t * 8.5 - x * 1.5 + 9) % 1) - 0.5) < 0.08 ? 1.07 : 0.98 - 0.05 * x; return [k, k, k]; });
}

function flamboyant(semente, sobe) {
  const r = new Ramo(semente, ['#587637', '#628240', '#506c33', '#6b8c48', '#74964f', '#48622e'], '#7b705c'), R = 0.95, pe = [r.mais(0.1), -0.32, 0];
  const pontas = r.pontas(15, R * 0.6, 0.27, R * 0.62);
  r.galhada(pe, pontas, 0.013, 0.005, { turmas: 3 });
  for (const p of pontas) {
    const n = 5 + ((r.rnd() * 3) | 0), az0 = r.rnd() * 6;
    for (let k = 0; k < n; k++) { const az = az0 + k * AUREO + r.mais(0.3), el = misturar(0.75, -0.2, k / (n - 1)) + r.mais(0.18), d = [Math.cos(az) * Math.cos(el) + p[0] * 0.35, Math.sin(el), Math.sin(az) * Math.cos(el) + p[2] * 0.35]; r.pena(p, d, CIMA, 0.34 + r.rnd() * 0.17); }
  }
  return r.foto(R, 1, sobe, () => [1, 1, 1]);
}

/** Casuarina não tem ramo com forma: é um punhado de fiapo cinza-esverdeado que cede ao peso. Com raminho desenhado ela virava bordo canadense a 15 m. */
function casuarina(semente, sobe) {
  const r = new Ramo(semente, ['#5f6c45', '#6c7950', '#76825b', '#55613c', '#808b63'], '#5b5040'), R = 0.92, pontas = r.pontas(34, R * 0.6, R * 0.5, R * 0.55);
  r.galhada([0, -0.45, 0], pontas, 0.01, 0.0018, { turmas: 3, torto: 0.14 });
  for (const p of pontas) {
    const P = r.arco(p, [p[0] + r.mais(0.9), 0.5 + r.mais(0.6), r.mais(1)], 0.2 + r.rnd() * 0.22, 6, 1.5, 0.12);
    r.cano(P, 0.002, 0.001, 3);
    for (let k = 0; k < 44; k++) {
      const u = k / 43, j = Math.min(Math.floor(u * 6), 5), q = mais(P[j], subtrair(P[j + 1], P[j]), u * 6 - j);
      r.fio(q, normalizar([p[0] * 0.5 + r.mais(1), 0.55 + r.mais(0.7), r.mais(1)]), 0.16 + 0.2 * r.rnd() ** 1.5, 1.7 + r.rnd() * 1.5, 0.0014, r.tom(r.um(r.tons), 0.2) + 0.5);
    }
  }
  return r.foto(R, 1, sobe, (x, t) => [0.82 + 0.4 * t, 0.82 + 0.36 * t, 0.85 + 0.2 * t]);
}

function eucalipto(semente, sobe) {
  const r = new Ramo(semente, ['#64784d', '#748a58', '#59704a', '#83966a', '#8b9c72', '#6d7a4c'], '#8a6a4e'), R = 1, forma = (t) => Math.sin(3.14159 * Math.min(t, 1) ** 0.72) ** 0.9 * (1 - 0.25 * t) + 0.02;
  const pontas = r.pontas(46, R * 0.72, R * 0.6, R * 0.6).map((p) => [p[0], p[1] + 0.16, p[2]]);
  r.galhada([0, -0.25, 0], pontas, 0.012, 0.004, { turmas: 3 });
  for (const p of pontas) {
    const P = r.arco(p, [p[0] * 1.1 + r.mais(0.9), 0.25 + r.mais(0.5), r.mais(1)], 0.2 + r.rnd() * 0.34, 8, 0.9 + r.rnd() * 1.4, 0.16);
    r.cano(P, 0.0055, 0.002, 4);
    for (let k = 0; k < 13; k++) {
      const u = 0.05 + 0.95 * (k / 12), j = Math.min(Math.floor(u * 8), 7), q = mais(P[j], subtrair(P[j + 1], P[j]), u * 8 - j), a = r.rnd() * 6.28318, d = normalizar([Math.cos(a) * 0.8, -1 + r.rnd() * 0.9, Math.sin(a) * 0.8]), L = 0.12 + r.rnd() * 0.085;
      r.folha(q, d, [Math.cos(a + 1.5), 0.2, Math.sin(a + 1.5)], L, 0.021 + r.rnd() * 0.009, forma, { cai: r.mais(0.3), dobra: 0.14, torce: r.mais(0.8), foice: r.mais(0.6), seg: 7, tom: r.rnd() < 0.03 ? [150, 105, 70] : null });
    }
  }
  return r.foto(R, 1, sobe, (x) => { const k = x < 0.12 ? 1.18 : 0.98; return [k, k, k]; });
}

const [, , saida, ...quais] = process.argv, faz = (n) => !quais.length || quais.includes(n);
fs.mkdirSync(saida, { recursive: true });
if (faz('castanheira')) montar(path.join(saida, 'castanheira'), [castanheira(3, -0.2), castanheira(17, -0.35), castanheira(41, -0.55), castanheira(58, -0.12)], { qualidade: 62 });
if (faz('ramos')) montar(path.join(saida, 'ramos'), [eucalipto(5, -0.1), casuarina(9, -0.1), flamboyant(23, -0.3), flamboyant(47, -0.6)], { qualidade: 58, alfa: 70 });
for (const n of ['castanheira', 'ramos']) if (faz(n)) console.log(n, fs.statSync(path.join(saida, `${n}.webp`)).size >> 10, '+', fs.statSync(path.join(saida, `${n}_n.webp`)).size >> 10, 'KB');
// RNCWEB
