// Carro do Sketchfab entra gordo, com logo e textura de 1 MB. Sai magro: classe + cor por vértice, roda separada, oclusão assada e 4 níveis.
// uso: node carros.mjs <pasta dos glb> [id...]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { lerGltf } from './gltf.mjs';
import { empacotar } from '../pacote.mjs';
import { limitar, misturar, sorteador } from '../../fonte/base/matematica.js';
import { vestirTraseira } from './traseira.mjs';
import { montarCabine, temCabine } from './cabine.mjs';
import { alisarVidro, costurar, vestirFrestas } from './frestas.mjs';
import { medirCabine, ocupar } from './ocupante.mjs';
import { rodaDeFerro } from './ferro.mjs';

const [, , pasta, ...so] = process.argv, PY = process.env.PYTHON ?? 'python3', RAIZ = new URL('../../', import.meta.url).pathname;
const C = { pintura: 0, pintura2: 1, vidro: 2, preto: 3, metal: 4, farol: 5, lanterna: 6, seta: 7, re: 8, interior: 9, brilho: 10, pneu: 11, placa: 12, disco: 13, roda: 14, giroV: 15, giroA: 16, letreiro: 17, volante: 18, espelho: 19, relogio: 20, limpaA: 21, limpaB: 22, camisa: 23, borrao: 24, fresta: 25, pele: 26, calca: 27, cabelao: 28, bone: 29 }, SOME = 32;
const lum = (c) => c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15, vivo = (c) => (Math.max(...c) - Math.min(...c)) / (Math.max(...c) + 0.01);
const vermelho = (c) => c[0] > 0.12 && c[1] < c[0] * 0.22, laranja = (c) => c[0] > 0.2 && c[1] > c[0] * 0.12 && c[1] < c[0] * 0.62 && c[2] < c[1] * 0.6;
const porMat = (m, resto) => (t) => { const v = m[t.m]; return v === undefined ? resto : typeof v === 'function' ? v(t) : v; };
const suv = (paint, escuro) => (t) => {
  const n = t.nm;
  if (/varnish/.test(n)) return C.pintura;
  if (/glass/.test(n)) return /lights/.test(t.no) ? (t.z > 0.5 ? C.farol : C.lanterna) : C.vidro;
  if (/front_lamps/.test(n)) return C.farol;
  if (/brakelights/.test(n)) return C.lanterna;
  if (/blinker/.test(n)) return C.seta;
  if (/rearlights_white/.test(n)) return C.re;
  if (/wheel_rubber/.test(n)) return C.pneu;
  if (/sits|panel|interior/.test(n) || /interior|driving/.test(t.no)) return C.interior;
  if (/mirror/.test(n)) return C.metal;
  if (t.roda) return /black/.test(n) ? C.preto : /brakes|dark/.test(n) ? C.disco : C.roda;
  return /metal|chrome/.test(n) ? C.metal : C.preto;
};

const perto = (t, x, y, r) => Math.hypot(Math.abs(t.x) - x, t.y * t.alt - y) < r;

/* frente: pra onde o carro aponta no arquivo original. placas: altura (ou [x, altura]) da [dianteira, traseira]; o encaixe na lataria é por raio */
const CARROS = {
  agha: { novo: true, arq: 'khronos_conceito', frente: '+z', compr: 4.36, larg: 2.12, roda: (t) => /Wheel(Front|Rear)[LR]\//.test(`${t.nome}/`) && !/BrakePad/.test(t.nome), tris: 30000, palitos: /Wipers$/,
    classe: porMat({ 0: C.preto, 1: C.vidro, 2: (t) => (/Interior/.test(t.nome) ? C.interior : C.preto), 5: (t) => (/Interior/.test(t.no) ? C.interior : C.metal), 9: null, 10: C.pintura2, 11: C.pintura, 12: C.seta, 13: C.lanterna, 14: C.farol, 15: C.metal, 16: C.brilho, 17: C.disco, 18: C.pneu, 19: C.pneu, 20: C.metal, 21: C.roda }, C.interior), placas: [0.36, 0.33], traseira: true },
  moreno: { novo: true, arq: '70fbe62656ec4bd0b136c4a52ee39904', frente: '-x', compr: 4.28, roda: (t) => /wheel00\d/.test(t.no), tris: 26000,
    classe: porMat({ 0: (t) => (t.z < 0.2 ? (t.lado > 0.6 && t.y < 0.62 ? C.lanterna : C.vidro) : /Cyber/.test(t.no) ? null : C.brilho), 1: (t) => (t.z > 0.5 ? C.seta : C.lanterna), 2: C.farol, 3: (t) => (t.roda ? C.pneu : C.preto), 4: null, 5: C.pintura, 6: (t) => (/hub/.test(t.no) ? C.brilho : t.z > 0.5 ? null : C.lanterna), 7: C.vidro, 8: C.roda, 9: C.disco, 10: C.disco, 11: C.roda, 12: C.brilho, 13: null }, C.preto), placas: [0.42, 0.6] },
  mare: { forro: false, arq: '2322139894c545b6838000f08d853662', frente: '+z', compr: 4.12, roda: (t) => /Pneu_/.test(t.no), tris: 26000,
    classe: porMat({ 0: (t) => (t.c[2] > t.c[0] * 2 ? C.pintura : C.preto), 1: (t) => (perto(t, 0.563, 0.664, 0.092) && t.z > 0.94 && lum(t.c) > 0.1 ? C.farol : vermelho(t.c) ? (t.z > 0.5 ? C.seta : C.lanterna) : laranja(t.c) ? C.seta : lum(t.c) > 0.3 ? C.metal : C.preto), 2: null, 3: C.vidro, 10: C.pneu, 11: C.roda }, C.interior), placas: [0.36, 0.42] },
  besouro: { forro: false, arq: 'cb6e82e73386448fb3b4e2dd25255a5e', frente: '-z', compr: 4.07, roda: (t) => /Wheel_/.test(t.no), tris: 26000,
    classe: (t) => {
      const c = t.c, azul = c[2] > c[0] * 2.2 && c[1] > c[0] * 1.8, roxo = c[0] > c[1] * 1.5 && c[2] > c[1] * 1.8;
      if (t.roda) return azul || lum(c) > 0.25 ? (t.raio < 0.34 ? C.metal : azul ? C.roda : C.roda) : t.raio > 0.6 ? C.pneu : C.preto;
      if (t.m !== 0 && t.z < 0.12 && perto(t, 0.568, 0.675, 0.095)) return C.lanterna;
      if (t.z > 0.9 && t.x3 < 1.84 && t.m !== 0 && perto(t, 0.542, 0.719, 0.09)) return null;
      if (t.z < 0.2 && t.m !== 0 && Math.abs(t.x) < 0.08 && t.y > 0.55 && t.y < 0.66) return null;
      if (t.m === 2 && t.y > 0.62 && c[2] > c[0] * 1.25 && c[2] > 0.3) return null; // chapa pintada de céu atrás do para-brisa. tapava a cabine inteira
      // o para-choque vem com o reflexo pintado na textura: vermelho e laranja nele não é luz, é cromo
      if (vermelho(c)) return t.z > 0.5 ? C.seta : t.z > 0.1 || perto(t, 0.568, 0.675, 0.078) ? C.lanterna : C.metal;
      if (t.m === 1 && t.y > 0.55 && c[0] > 0.25 && c[2] > c[0] * 1.4) return C.vidro;
      if (t.m === 0 && t.lado > 0.74 && lum(c) > 0.3) return C.pintura2; // saia e blusa, igual da época
      if (roxo) return t.m === 1 ? C.vidro : t.z > 0.62 ? C.farol : C.vidro;
      if (azul) return C.pintura;
      // banco laranja é banco. já piscou de seta, um metro de luz atrás do motorista
      if (laranja(c)) return t.fora && t.lado > 0.5 && (t.y < 0.5 || t.z > 0.6) ? C.seta : t.z > 0.9 || t.z < 0.1 ? C.metal : C.interior;
      if (t.m === 0) return C.interior;
      return lum(c) > 0.45 ? C.metal : t.m === 3 && !t.fora ? C.interior : C.preto;
    }, placas: [0.43, 0.735], lentes: [[0.542, 0.719, 0.1, 0.3]] },
  colibri: { novo: true, arq: '52f04071cf054a9a900bac4938f6665f', frente: '-z', compr: 4.55, roda: (t) => [17, 18, 19, 20, 23, 24, 25, 26].includes(t.i), tris: 30000,
    classe: (t) => {
      const e = t.emi;
      if (t.a < 0.7) return t.a < 0.03 ? null : t.y > 0.5 && t.z < 0.8 && t.z > 0.2 ? C.vidro : C.farol;
      if (t.roda) return t.m === 17 ? C.pneu : t.m === 18 ? C.roda : t.m === 19 ? C.disco : C.brilho;
      if (t.m === 0) return C.pintura;
      if ([66, 68].includes(t.i)) return null;
      if (t.z < 0.08 && (vermelho(t.c) || (e && e[0] > 0.5 && e[1] < 0.1))) return C.lanterna;
      if (e && t.z > 0.85) return e[0] > 0.9 && e[1] < 0.5 ? C.seta : C.farol;
      if (t.m === 34) return C.farol;
      if (t.m === 1) return C.pintura2;
      return t.met > 0.35 && lum(t.c) > 0.25 ? C.metal : t.z < 0.62 && t.z > 0.36 && !t.fora ? C.interior : t.rug < 0.35 ? C.brilho : C.preto;
    }, placas: [0.33, 0.5] },
  itaunas: { arq: '67beae18c3d24be68f9c8f0ec382d8e3', frente: '-x', compr: 5.05, roda: (t) => /Wheel_/.test(t.no), tris: 26000, cacamba: [0.74, 0.72, 1.28, -2.36, -0.47],
    classe: porMat({ 0: (t) => (vermelho(t.c) ? C.lanterna : lum(t.c) > 0.42 ? C.metal : C.preto), 1: (t) => (t.raio > 0.56 ? C.pneu : C.roda), 2: (t) => (vermelho(t.c) ? C.lanterna : laranja(t.c) ? C.seta : t.z > 0.36 ? C.farol : C.re), 3: C.pintura, 4: C.vidro, 5: null, 6: null }, C.interior), placas: [0.5, [-0.32, 0.925]] },
  canela: { forro: false, arq: '194ab4697e7a46be8ffb5103f877cd59', frente: '-x', compr: 4.72, tris: 26000, roda: (t) => /Tire\.00/.test(t.nome),
    classe: porMat({ 0: null, 1: C.pintura, 2: C.pintura, 3: C.vidro, 4: (t) => (t.roda ? C.pneu : t.fora ? C.preto : C.interior), 5: (t) => (t.roda ? C.roda : C.metal), 6: C.pintura2, 7: C.pintura2, 8: null, 9: C.metal, 11: C.seta, 12: (t) => (t.z > 0.5 ? C.farol : C.re), 14: C.lanterna }, C.interior), placas: [0.47, 0.77] },
  milzinho: { arq: 'cf685e42e7b54f348f6d5c145f1175dc', frente: '+z', compr: 3.69, roda: (t) => /Wheel/.test(t.no), tris: 14000, transito: true, ferro: true,
    classe: (t) => {
      if (t.roda) return t.raio > 0.66 ? C.pneu : C.roda;
      if (t.m === 2) return C.vidro;
      if (vermelho(t.c) || (t.m === 1 && t.z < 0.3 && !laranja(t.c))) return C.lanterna;
      if (laranja(t.c)) return C.seta;
      if (t.m === 1) return C.farol;
      if (t.lado > 0.855 && t.x3 > 0.4 && t.x3 < 0.62 && t.y > 0.6 && t.y < 0.74) return C.preto; // a cara do espelho veio cor de lata
      return lum(t.c) > 0.3 && !(t.y < 0.36 && (t.z > 0.9 || t.z < 0.08)) ? C.pintura : C.preto;
    }, placas: [0.4, 0.62] },
  // Uno com escada em cima é o carro mais rápido do Brasil, isso é ciência
  firma: { escada: true },
  viatura: { giroflex: true },
  tucano: { novo: true, arq: '7674a3bd168a451daf73fc0a33d39589', frente: '+z', compr: 4.48, roda: (t) => /[FB][LR]_wheel/.test(t.no) && !/brakes/.test(t.no), tris: 13000, transito: true, classe: suv(), semLogo: true, placas: [0.46, 0.76] },
  sertao: { novo: true, arq: '30bc2e09de66426bb67be72c95fa2476', frente: '+z', compr: 4.32, roda: (t) => /[FB][LR]_wheel/.test(t.no) && !/brakes/.test(t.no), tris: 13000, transito: true, classe: suv(), semLogo: true, placas: [0.59, 0.84] },
  busao: { arq: '14fe03d792914d51b6c6250b393c44fd', frente: '+x', compr: 12.2, roda: (t) => [3, 4].includes(t.m), tris: 13000, transito: true, ferro: 'pesada',
    classe: porMat({ 0: null, 1: C.preto, 2: C.metal, 3: (t) => (t.raio > 0.62 ? C.pneu : C.roda), 4: (t) => (t.raio > 0.62 ? C.pneu : C.roda), 5: (t) => (t.z > 0.97 && t.y < 0.33 ? C.farol : C.vidro), 6: (t) => (t.z > 0.8 ? C.farol : C.interior), 7: C.metal, 8: C.preto, 9: C.preto, 10: C.interior, 11: (t) => (t.z < 0.02 && t.y > 0.44 && t.y < 0.51 && t.tam < 0.2 ? null : C.pintura), 12: C.preto, 13: C.metal, 14: (t) => (t.z > 0.5 ? C.seta : C.lanterna), 15: (t) => (t.z > 0.5 ? C.seta : C.lanterna), 16: C.metal, 17: C.pintura2, 18: (t) => (t.y > 0.7 ? C.pintura : C.pintura2), 19: C.interior }, C.preto), placas: [0.44, 0.75] },
};

const LER = 'import sys;from PIL import Image;im=Image.open(sys.argv[1]).convert("RGB").resize((512,512),Image.BOX);sys.stdout.buffer.write(im.tobytes())';
const tmp = fs.mkdtempSync('/tmp/carro-');
function amostrador(bytes) {
  const f = path.join(tmp, 't.img');
  fs.writeFileSync(f, bytes);
  const b = execFileSync(PY, ['-I', '-c', LER, f], { maxBuffer: 1 << 26 });
  return (u, v) => { const x = Math.min(511, Math.floor((u - Math.floor(u)) * 512)), y = Math.min(511, Math.floor((v - Math.floor(v)) * 512)), o = (y * 512 + x) * 3; return [0, 1, 2].map((e) => (b[o + e] / 255) ** 2.2); };
}

/** Passa a régua: divide os triângulos que cruzam a altura h, senão faixa pintada por triângulo sai rasgada. */
function fatiar(p, h) {
  const idx = [], meio = new Map(), y = (i) => p.pos[i * 3 + 1] - h;
  const corte = (a, b) => {
    const ch = a < b ? a * 1e7 + b : b * 1e7 + a;
    let k = meio.get(ch);
    if (k !== undefined) return k;
    const t = y(a) / (y(a) - y(b));
    k = p.pos.length / 3;
    for (const [n, w] of [['pos', 3], ['nor', 3], ['uv', 2]]) if (p[n]?.length) for (let e = 0; e < w; e++) p[n].push(p[n][a * w + e] * (1 - t) + p[n][b * w + e] * t);
    meio.set(ch, k);
    return k;
  };
  for (const n of ['pos', 'nor', 'uv']) if (p[n]) p[n] = Array.from(p[n]);
  for (let t = 0; t < p.idx.length; t += 3) {
    let v = [p.idx[t], p.idx[t + 1], p.idx[t + 2]];
    const s = v.map((i) => y(i) > 0), alto = s.filter(Boolean).length;
    if (alto % 3 === 0 || v.some((i) => Math.abs(y(i)) < 1e-4)) { idx.push(...v); continue; }
    const so = s.findIndex((q) => q === (alto === 1)); // o vértice que ficou sozinho de um lado
    v = [v[so], v[(so + 1) % 3], v[(so + 2) % 3]];
    const a = corte(v[0], v[1]), b = corte(v[0], v[2]);
    idx.push(v[0], a, b, a, v[1], v[2], a, v[2], b);
  }
  p.idx = idx;
}

class Malha {
  constructor() { this.pos = []; this.nor = []; this.cor = []; this.cl = []; this.rm = []; this.idx = []; this.mapa = new Map(); }
  vert(p, n, cl, c, rug, met) {
    const k = `${p.map((v) => Math.round(v * 4000))}|${n.map((v) => Math.round(v * 60))}|${cl}|${c.map((v) => Math.round(v * 40))}`;
    let i = this.mapa.get(k);
    if (i === undefined) { i = this.cl.length; this.mapa.set(k, i); this.pos.push(...p); this.nor.push(...n); this.cor.push(...c); this.cl.push(cl); this.rm.push(rug, met); }
    return i;
  }
}

/**
 * Lente não usa a cor do vértice (o vermelho é do shader), então vai aí o mapa dela: de ponta a ponta (u de dentro pra fora do carro, v de baixo pra cima),
 * largura em metros / 0,64, raiz da altura em 6 bits, se é de carro novo e se é redonda. Com isso o shader sabe onde pôr refletor, lâmpada e olho de gato.
 */
function mapearLentes(m, novo) {
  const pai = new Map(), raiz = (k) => { while (pai.get(k) !== k) { pai.set(k, pai.get(pai.get(k))); k = pai.get(k); } return k; };
  const nome = (i) => `${m.cl[i]}|${[0, 1, 2].map((e) => Math.round(m.pos[i * 3 + e] * 1500))}`, pecas = new Map();
  for (let t = 0; t < m.idx.length; t += 3) if (FORA.includes(m.cl[m.idx[t]])) { const k = [0, 1, 2].map((q) => nome(m.idx[t + q])); for (const q of k) if (!pai.has(q)) pai.set(q, q); pai.set(raiz(k[1]), raiz(k[0])); pai.set(raiz(k[2]), raiz(k[0])); }
  for (let t = 0; t < m.idx.length; t += 3) if (FORA.includes(m.cl[m.idx[t]])) { const k = raiz(nome(m.idx[t])); pecas.set(k, [...(pecas.get(k) ?? []), m.idx[t], m.idx[t + 1], m.idx[t + 2]]); }
  for (const I of pecas.values()) {
    const V = [...new Set(I)], P = (i) => m.pos.slice(i * 3, i * 3 + 3), xs = V.map((i) => m.pos[i * 3]), meio = Math.min(...xs) < -0.05 && Math.max(...xs) > 0.05, s = V.reduce((q, i) => q + m.pos[i * 3 + 2], 0) > 0 ? 1 : -1;
    // lanterna que dobra a quina: a medida vai junto com a dobra, mas o caimento da tampa não conta
    const y = V.map((i) => m.pos[i * 3 + 1]), w = V.map((i) => (meio ? 0 : -s * m.pos[i * 3 + 2])), my = y.reduce((a, b) => a + b, 0) / V.length, mw = w.reduce((a, b) => a + b, 0) / V.length;
    const cai = y.reduce((q, v, k) => q + (v - my) * (w[k] - mw), 0) / (y.reduce((q, v) => q + (v - my) ** 2, 0) + 1e-6), h = new Map(V.map((i, k) => [i, (meio ? xs[k] : Math.abs(xs[k])) + w[k] - cai * (y[k] - my)]));
    const h0 = Math.min(...h.values()), L = Math.max(Math.max(...h.values()) - h0, 0.004), y0 = Math.min(...y), A = Math.max(Math.max(...y) - y0, 0.004);
    // frente e verso da casca contam separado, senão toda lente fechada parecia o dobro dela mesma
    const lado = [0, 0];
    for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [0, 1, 2].map((q) => [h.get(I[t + q]), P(I[t + q])[1]]), d = ((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2; lado[d > 0 ? 1 : 0] += Math.abs(d); }
    const cheia = Math.max(...lado) / (L * A), redonda = cheia > 0.72 && cheia < 0.85 && L / A > 0.75 && L / A < 1.33 && I.length > 36 ? 1 : 0;
    for (const i of V) { m.cor.splice(i * 3, 3, ((h.get(i) - h0) / L) ** 2, ((m.pos[i * 3 + 1] - y0) / A) ** 2, Math.min(L / 0.64, 1) ** 2); m.rm.splice(i * 2, 2, (Math.round(Math.sqrt(Math.min(A / 0.64, 1)) * 63) * 2 + (novo ? 1 : 0)) / 127, redonda); }
    if (process.env.LENTES && L * A > 4e-4) console.log('  lente', m.cl[I[0]], s > 0 ? 'frente' : 'trás', `${(L * 100).toFixed(1)}×${(A * 100).toFixed(1)} cm`, `cheia ${cheia.toFixed(2)}`, redonda ? 'redonda' : '', `x ${(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2)} y ${my.toFixed(2)} tris ${I.length / 3}`);
  }
}

/** Oclusão por raio numa grade: é o que separa carro de verdade de brinquedo de plástico. */
function oclusao(m, solidos, rnd, raios = 28, alc = 1.1, lado = null) {
  const tris = [];
  for (const { pos, idx, d = [0, 0, 0] } of solidos) for (let t = 0; t < idx.length; t += 3) tris.push([0, 1, 2].map((q) => [0, 1, 2].map((e) => pos[idx[t + q] * 3 + e] + d[e])));
  const G = 0.09, grade = new Map(), ch = (x, y, z) => (x + 200) * 1000000 + (y + 200) * 1000 + z + 200;
  tris.forEach((t, i) => { const a = [0, 1, 2].map((e) => Math.floor(Math.min(t[0][e], t[1][e], t[2][e]) / G)), b = [0, 1, 2].map((e) => Math.floor(Math.max(t[0][e], t[1][e], t[2][e]) / G)); for (let x = a[0]; x <= b[0]; x++) for (let y = a[1]; y <= b[1]; y++) for (let z = a[2]; z <= b[2]; z++) { const k = ch(x, y, z); let l = grade.get(k); if (!l) grade.set(k, (l = [])); l.push(i); } });
  const bate = (o, d) => {
    const visto = new Set();
    if (d[1] < 0 && o[1] / -d[1] < alc * 1.6) return 0.75; // chão
    let p = o.map((v) => Math.floor(v / G));
    const passo = d.map(Math.sign), prox = d.map((v, e) => (v ? ((p[e] + (v > 0 ? 1 : 0)) * G - o[e]) / v : 1e9)), delta = d.map((v) => (v ? G / Math.abs(v) : 1e9));
    for (let k = 0; k < 40; k++) {
      for (const i of grade.get(ch(...p)) ?? []) {
        if (visto.has(i)) continue;
        visto.add(i);
        const [a, b, c] = tris[i], e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
        if (Math.abs(det) < 1e-12) continue;
        const s = [o[0] - a[0], o[1] - a[1], o[2] - a[2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det;
        if (u < 0 || u > 1) continue;
        const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
        if (v < 0 || u + v > 1) continue;
        const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
        if (t > 0.004 && t < alc) return 1 - (t / alc) * 0.6;
      }
      const e = prox[0] < prox[1] ? (prox[0] < prox[2] ? 0 : 2) : prox[1] < prox[2] ? 1 : 2;
      if (prox[e] > alc) break;
      p[e] += passo[e];
      prox[e] += delta[e];
    }
    return 0;
  };
  const n = m.cl.length, ao = new Float32Array(n);
  const aberto = (P, N, qtd) => {
    let s = 0;
    const o = P.map((v, e) => v + N[e] * 0.006);
    for (let r = 0; r < qtd; r++) {
      let d = [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1], l = Math.hypot(...d);
      while (l > 1 || l < 0.05) { d = [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]; l = Math.hypot(...d); }
      d = d.map((v, e) => v / l + N[e]);
      l = Math.hypot(...d) || 1;
      s += bate(o, d.map((v) => v / l));
    }
    return 1 - s / qtd;
  };
  const vert = (i) => [m.pos.slice(i * 3, i * 3 + 3), m.nor.slice(i * 3, i * 3 + 3)];
  // tem modelo com capô virado do avesso. quem olha de fora decide; painel que ninguém vê vota pela oclusão
  const pai = Int32Array.from({ length: n }, (_, i) => i), raiz = (i) => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; };
  for (let t = 0; t < m.idx.length; t += 3) { const a = raiz(m.idx[t]); pai[raiz(m.idx[t + 1])] = a; pai[raiz(m.idx[t + 2])] = a; }
  const membros = new Map();
  for (let i = 0; i < n; i++) { const r = raiz(i); let l = membros.get(r); if (!l) membros.set(r, (l = [])); l.push(i); }
  let virados = 0;
  for (const l of membros.values()) {
    let voto = 0;
    const passo = Math.max(1, Math.floor(l.length / 60)), visto = lado ? l.reduce((q, i) => q + lado[i], 0) : 0;
    if (Math.abs(visto) > 40) voto = visto;
    else for (let k = 0; k < l.length; k += passo) { const [P, N] = vert(l[k]); voto += aberto(P, N, 8) - aberto(P, N.map((v) => -v), 8); }
    if (voto < 0) { virados += l.length; for (const i of l) for (let e = 0; e < 3; e++) m.nor[i * 3 + e] *= -1; }
  }
  const cache = new Map();
  for (let i = 0; i < n; i++) {
    const [P, N] = vert(i), k = `${P.map((v) => Math.round(v * 50))}|${N.map((v) => Math.round(v * 2))}`;
    if (!cache.has(k)) cache.set(k, aberto(P, N, raios));
    ao[i] = cache.get(k);
  }
  // 40 raios ainda granulam. duas passadas de vizinhança resolvem
  for (let v = 0; v < 2; v++) {
    const s = new Float32Array(n), q = new Uint16Array(n);
    for (let t = 0; t < m.idx.length; t += 3) for (let a = 0; a < 3; a++) for (let b = 1; b < 3; b++) { const i = m.idx[t + a]; s[i] += ao[m.idx[t + ((a + b) % 3)]]; q[i]++; }
    for (let i = 0; i < n; i++) if (q[i]) ao[i] = ao[i] * 0.45 + (s[i] / q[i]) * 0.55;
  }
  ao.virados = virados / n;
  return ao;
}

const FORA = [C.farol, C.lanterna, C.seta, C.re];

/**
 * Olha o carro de 90 lados e anota quantos pixels cada triângulo mostra. O que ninguém vê (motor, forro de porta, avesso do para-lama)
 * comia 2/3 do orçamento dos níveis de longe e a lataria chegava rasgada. Vidro é transparente: o banco atrás dele conta (menos com tapado).
 */
function visiveis(m, N = 420, tapado = false) {
  const nt = m.idx.length / 3, conta = new Float32Array(nt), P = m.pos, nv = P.length / 3, lado = (conta.lado = new Float32Array(nv));
  let R = 0;
  const cen = [0, 0, 0], cx = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (let i = 0; i < P.length; i++) { cx[i % 3] = Math.min(cx[i % 3], P[i]); cx[3 + (i % 3)] = Math.max(cx[3 + (i % 3)], P[i]); }
  for (let e = 0; e < 3; e++) { cen[e] = (cx[e] + cx[3 + e]) / 2; R += ((cx[3 + e] - cx[e]) / 2) ** 2; }
  R = Math.sqrt(R);
  const q = new Float32Array(nv * 3), Z = new Float32Array(N * N), dono = new Int32Array(N * N), k = (N / 2 - 1) / R;
  for (let d = 0; d < 90; d++) {
    const y = 1 - ((d + 0.5) / 90) * 1.36, h = Math.sqrt(1 - y * y), g = d * 2.399963, w = [Math.cos(g) * h, y, Math.sin(g) * h], u = [-Math.sin(g), 0, Math.cos(g)], v = [w[1] * u[2], w[2] * u[0] - w[0] * u[2], -w[1] * u[0]];
    for (let i = 0; i < nv; i++) { const a = P[i * 3] - cen[0], b = P[i * 3 + 1] - cen[1], c = P[i * 3 + 2] - cen[2]; q[i * 3] = (a * u[0] + c * u[2]) * k + N / 2; q[i * 3 + 1] = (a * v[0] + b * v[1] + c * v[2]) * k + N / 2; q[i * 3 + 2] = a * w[0] + b * w[1] + c * w[2]; }
    Z.fill(-1e9);
    for (const vidro of [false, true]) {
      dono.fill(-1);
      for (let t = 0; t < nt; t++) {
        const [A, B, D] = [m.idx[t * 3] * 3, m.idx[t * 3 + 1] * 3, m.idx[t * 3 + 2] * 3];
        if ((!tapado && m.cl[A / 3] === C.vidro) !== vidro) continue;
        const ax = q[A], ay = q[A + 1], bx = q[B], by = q[B + 1], dx = q[D], dy = q[D + 1], ar = (bx - ax) * (dy - ay) - (dx - ax) * (by - ay);
        if (Math.abs(ar) < 1e-7) continue;
        const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, dx) - 0.5)), x1 = Math.min(N - 1, Math.floor(Math.max(ax, bx, dx) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, dy) - 0.5)), y1 = Math.min(N - 1, Math.floor(Math.max(ay, by, dy) - 0.5));
        for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
          const X = px + 0.5 - ax, Y = py + 0.5 - ay, s = (X * (dy - ay) - (dx - ax) * Y) / ar, r = ((bx - ax) * Y - X * (by - ay)) / ar;
          if (s < 0 || r < 0 || s + r > 1) continue;
          const z = q[A + 2] + s * (q[B + 2] - q[A + 2]) + r * (q[D + 2] - q[A + 2]), o = py * N + px;
          if (z > Z[o] + (vidro ? -0.004 : 0)) { if (!vidro) Z[o] = z; dono[o] = t; }
        }
      }
      for (let o = 0; o < dono.length; o++) if (dono[o] >= 0) { const t = dono[o] * 3; conta[dono[o]] += y < -0.05 ? 0.25 : 1; for (let k = t; k < t + 3; k++) { const i = m.idx[k]; lado[i] += m.nor[i * 3] * w[0] + m.nor[i * 3 + 1] * w[1] + m.nor[i * 3 + 2] * w[2]; } }
    }
  }
  return conta;
}

/**
 * Enxuga sem rasgar: joga fora o que não aparece, protege a fronteira entre pintura, vidro e lanterna e deixa o simplificador mexer no resto.
 * Devolve a malha com posição e normal já ajustadas.
 */
function reduzir(m, alvo, { tira = [], ver = null, minimo = 0.5, lente = null, segura = null, grau = 0 } = {}) {
  const idx = [];
  for (let t = 0; t < m.idx.length; t += 3) if (!tira.includes(m.cl[m.idx[t]]) && (!ver || ver[t / 3] >= minimo)) idx.push(m.idx[t], m.idx[t + 1], m.idx[t + 2]);
  const n = m.cl.length, pos = Float32Array.from(m.pos), CL = 24, at = new Float32Array(n * (3 + CL)), I = Uint32Array.from(idx);
  if (idx.length / 3 <= alvo) return alisar(m, I);
  const dobrar = (fn) => { for (let i = 0; i < pos.length; i += 3) pos.set(fn([pos[i], pos[i + 1], pos[i + 2]]), i); };
  if (lente) dobrar(lente[0]);
  for (let i = 0; i < n; i++) { for (let e = 0; e < 3; e++) at[i * (3 + CL) + e] = m.nor[i * 3 + e]; at[i * (3 + CL) + 3 + m.cl[i]] = 1; }
  // vértice onde duas classes se encontram segura a linha. sem isso o vidro escorria pra porta
  const irmao = MeshoptSimplifier.generatePositionRemap(pos, 3), classe = new Map(), trava = new Uint8Array(n);
  for (const i of I) { const r = irmao[i], c = classe.get(r); if (c === undefined) classe.set(r, m.cl[i]); else if (c !== m.cl[i]) classe.set(r, -1); }
  for (const i of I) if (segura?.[i] > grau) trava[i] = 1; else if (classe.get(irmao[i]) === -1) trava[i] = 2;
  const pesos = [0.4, 0.4, 0.4, ...Array(CL).fill(0.5)];
  let quer = alvo * 3, q = I, fim = I.length;
  for (const [erro, tr, op] of [[0.02, trava, ['Prune', 'Permissive', 'RegularizeLight']], [0.05, trava, ['Prune', 'Permissive', 'RegularizeLight']], [0.12, null, ['Prune', 'Permissive']]]) {
    q = Uint32Array.from(q.subarray(0, fim));
    [fim] = MeshoptSimplifier.simplifyWithUpdate(q, pos, 3, at, 3 + CL, pesos, tr, quer, erro, op);
    if (fim <= quer * 1.12) break;
  }
  if (lente) dobrar(lente[1]);
  const nor = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const o = i * (3 + CL), l = Math.hypot(at[o], at[o + 1], at[o + 2]) || 1; for (let e = 0; e < 3; e++) nor[i * 3 + e] = at[o + e] / l; }
  return alisar({ ...m, pos, nor }, q.subarray(0, fim));
}

/**
 * A normal que sobra do enxugamento escorre por cima de triângulo gigante e a porta fica com cara de origami.
 * Aqui painel grande manda na normal e a dobra que se vire com a curva. Quina que já era viva no original continua viva.
 */
function alisar(m, idx) {
  const { pos: P, nor: O } = m, nt = idx.length / 3, F = new Float32Array(nt * 3), W = new Float32Array(nt * 3), pontas = new Map(), dir = (a, b) => { const d = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]], l = Math.hypot(...d) || 1; return d.map((v) => v / l); };
  for (let t = 0; t < nt; t++) {
    const v = [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]], a = [0, 1, 2].map((e) => P[v[1] * 3 + e] - P[v[0] * 3 + e]), b = [0, 1, 2].map((e) => P[v[2] * 3 + e] - P[v[0] * 3 + e]);
    let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const l = Math.hypot(...n) || 1e-12, lado = v.reduce((q, i) => q + O[i * 3] * n[0] + O[i * 3 + 1] * n[1] + O[i * 3 + 2] * n[2], 0) < 0 ? -1 : 1;
    n = n.map((q) => (q / l) * lado);
    for (let k = 0; k < 3; k++) {
      F[t * 3 + k] = n[k];
      const i = v[k], c = dir(i, v[(k + 1) % 3]), d = dir(i, v[(k + 2) % 3]), ch = `${Math.round(P[i * 3] * 4000)},${Math.round(P[i * 3 + 1] * 4000)},${Math.round(P[i * 3 + 2] * 4000)}`;
      W[t * 3 + k] = l * Math.acos(Math.max(-1, Math.min(1, c[0] * d[0] + c[1] * d[1] + c[2] * d[2])));
      let lista = pontas.get(ch);
      if (!lista) pontas.set(ch, (lista = []));
      lista.push(t * 3 + k);
    }
  }
  const nor = [], de = [], ja = new Map(), I = new Uint32Array(idx.length);
  for (const lista of pontas.values()) for (const p of lista) {
    const t = (p / 3) | 0, i = idx[p], N = m.cl[i] === C.vidro ? [O[i * 3], O[i * 3 + 1], O[i * 3 + 2]] : [0, 0, 0]; // vidro já chega alisado
    if (m.cl[i] !== C.vidro) for (const q of lista) {
      const u = (q / 3) | 0, j = idx[q];
      if (F[t * 3] * F[u * 3] + F[t * 3 + 1] * F[u * 3 + 1] + F[t * 3 + 2] * F[u * 3 + 2] < 0.45 || O[i * 3] * O[j * 3] + O[i * 3 + 1] * O[j * 3 + 1] + O[i * 3 + 2] * O[j * 3 + 2] < 0.82) continue;
      for (let e = 0; e < 3; e++) N[e] += F[u * 3 + e] * W[q];
    }
    const l = Math.hypot(...N) || 1, n = l > 1e-9 ? N.map((v) => v / l) : [O[i * 3], O[i * 3 + 1], O[i * 3 + 2]], ch = `${i}|${n.map((v) => Math.round(v * 40))}`;
    let k = ja.get(ch);
    if (k === undefined) { k = de.length; ja.set(ch, k); de.push(i); nor.push(...n); }
    I[p] = k;
  }
  const leva = (a, w) => Float32Array.from({ length: de.length * w }, (_, k) => a[de[(k / w) | 0] * w + (k % w)]);
  return { m: { pos: leva(P, 3), nor, cor: leva(m.cor, 3), cl: de.map((i) => m.cl[i]), rm: leva(m.rm, 2) }, idx: I, de };
}

/** Foto da roda vista de lado: qual triângulo aparece em cada pixel e a que distância. Pneu de modelo caro tem forro escondido, então só vale o que se vê. */
function deLado(m, R, N) {
  const Z = new Float32Array(N * N).fill(-1e9), D = new Int32Array(N * N).fill(-1), k = N / 2 / R, P = m.pos;
  for (let t = 0; t < m.idx.length; t += 3) {
    const [a, b, c] = [m.idx[t] * 3, m.idx[t + 1] * 3, m.idx[t + 2] * 3], q = [a, b, c].map((i) => [P[i + 2] * k + N / 2, P[i + 1] * k + N / 2, P[i]]), ar = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
    if (Math.abs(ar) < 1e-7) continue;
    const lim = (e) => [Math.max(0, Math.floor(Math.min(q[0][e], q[1][e], q[2][e]))), Math.min(N - 1, Math.ceil(Math.max(q[0][e], q[1][e], q[2][e])))], [x0, x1] = lim(0), [y0, y1] = lim(1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const X = x + 0.5 - q[0][0], Y = y + 0.5 - q[0][1], u = (X * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * Y) / ar, v = ((q[1][0] - q[0][0]) * Y - X * (q[1][1] - q[0][1])) / ar;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const z = q[0][2] + u * (q[1][2] - q[0][2]) + v * (q[2][2] - q[0][2]);
      if (z > Z[y * N + x]) { Z[y * N + x] = z; D[y * N + x] = t; }
    }
  }
  return { Z, D };
}

/** Até que raio aparece aro, e dali pra fora borracha? */
function raioDoAro(m, R, N = 180) {
  const { D } = deLado(m, R, N), aro = new Float32Array(N / 2), tudo = new Float32Array(N / 2);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const r = Math.floor(Math.hypot(x + 0.5 - N / 2, y + 0.5 - N / 2)), t = D[y * N + x]; if (r < N / 2 && t >= 0) { tudo[r]++; aro[r] += m.cl[m.idx[t]] === C.pneu ? 1 : 0; } }
  let r = N / 2 - 2;
  while (r > N * 0.2 && aro[r] >= tudo[r] * 0.55) r--;
  return ((r + 1) / (N / 2)) * R;
}

/** Roda embalada não mostra raio, mostra borrão. Mede anel por anel quanto é metal e quanto é vão, e o jogo troca os raios por esse disco. Calota lisa fica de fora: girando ela é igual. */
function borrar(m, ao, aneis, lados, N = 360) {
  let R = 0;
  for (const i of m.idx) if (m.cl[i] === C.pneu) R = Math.max(R, Math.hypot(m.pos[i * 3 + 1], m.pos[i * 3 + 2]));
  const aro = raioDoAro(m, R), { Z, D } = deLado(m, aro, N), dono = (k) => (D[k] < 0 ? -1 : m.cl[m.idx[D[k]]]), metal = (c) => c >= 0 && c !== C.pneu && c !== C.disco;
  let face = -9;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (Math.hypot(x - N / 2, y - N / 2) < N * 0.44 && metal(dono(y * N + x))) face = Math.max(face, Z[y * N + x]);
  const corte = face - 0.095, A = Array.from({ length: aneis }, () => ({ n: 0, c: 0, x: 0, nx: 0, nr: 0, nt: 0, tinta: 0, l: 0, ao: 0 }));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dz = x + 0.5 - N / 2, dy = y + 0.5 - N / 2, r = Math.hypot(dy, dz), k = y * N + x, a = A[Math.floor((r / (N / 2)) * aneis)];
    if (!a) continue;
    a.n++;
    if (!metal(dono(k)) || Z[k] < corte) continue;
    a.c++;
    a.x += Z[k];
    for (let e = 0; e < 3; e++) {
      const i = m.idx[D[k] + e], ny = m.nor[i * 3 + 1], nz = m.nor[i * 3 + 2], s = m.nor[i * 3] < 0 ? -1 : 1;
      a.nx += Math.abs(m.nor[i * 3]) / 3; a.nr += (s * (ny * dy + nz * dz)) / r / 3; a.nt += ((nz * dy - ny * dz) / r) ** 2 / 3; a.ao += ao[i] / 3;
      if (m.cl[i] === C.roda) a.tinta += 1 / 3; else a.l += lum([m.cor[i * 3], m.cor[i * 3 + 1], m.cor[i * 3 + 2]]) / 3;
    }
  }
  const miolo = A.slice(Math.floor(aneis * 0.2), Math.floor(aneis * 0.92)), vao = 1 - miolo.reduce((s, a) => s + a.c / a.n, 0) / miolo.length, torce = miolo.reduce((s, a) => s + a.nt / Math.max(a.c, 1), 0) / miolo.length;
  if (vao < 0.05 && torce < 0.03 && !m.ferro) return { vao, torce };
  const o = { pos: [], nor: [], cor: [], cl: [], rm: [] }, idx = [], sombra = [];
  let xis = face - 0.01;
  const perfil = A.map((a, k) => {
    const c = a.c / Math.max(a.n, 1), q = Math.max(a.c, 1);
    if (a.c > 6) xis = a.x / q;
    const n = [a.nx / q || 1, a.nr / q], l = Math.hypot(...n) || 1;
    return { x: xis + 0.004, r: ((k + (k ? 0.5 : 0)) / aneis) * aro, c, tinta: a.tinta / q, l: a.c > a.tinta ? a.l / Math.max(a.c - a.tinta, 1) : 0, nx: n[0] / l, nr: n[1] / l, ao: a.c ? a.ao / q : 0.8 };
  });
  perfil.push({ ...perfil[aneis - 1], r: aro * 0.995 });
  for (let g = 0; g < lados; g++) for (const p of perfil) {
    const w = (g / lados) * Math.PI * 2, c = Math.cos(w), s = Math.sin(w);
    o.pos.push(p.x, p.r * c, p.r * s); o.nor.push(p.nx, p.nr * c, p.nr * s); o.cor.push(p.c ** 2, p.tinta ** 2, p.l); o.cl.push(C.borrao); o.rm.push(0.42, 0); sombra.push(p.ao);
  }
  const n = perfil.length;
  for (let g = 0; g < lados; g++) for (let k = 0; k < n - 1; k++) { const a = g * n + k, b = ((g + 1) % lados) * n + k; if (k) idx.push(a, b, a + 1); idx.push(a + 1, b, b + 1); }
  return { vao, torce, corte, aro, disco: { m: o, idx: Uint32Array.from(idx), ao: sombra } };
}

/** Raio vai marcado: embalou, o sombreador some com ele e fica o borrão. Aro, pneu e o que é redondo de nascença ficam. */
function separar({ m, idx, ao, de }, { corte, aro }) {
  const fica = [], some = [];
  for (let t = 0; t < idx.length; t += 3) {
    const v = [idx[t], idx[t + 1], idx[t + 2]], c = [0, 1, 2].map((e) => (m.pos[v[0] * 3 + e] + m.pos[v[1] * 3 + e] + m.pos[v[2] * 3 + e]) / 3);
    (m.cl[v[0]] !== C.pneu && m.cl[v[0]] !== C.disco && c[0] > corte && Math.hypot(c[1], c[2]) < aro * 0.93 ? some : fica).push(...v);
  }
  return [{ m, idx: Uint32Array.from(fica), ao, de }, { m: { ...m, cl: Array.from(m.cl, (v) => v + SOME) }, idx: Uint32Array.from(some), ao, de }];
}

/**
 * Limpador e antena esfarelam no simplificador: 24 mil triângulos pra dois palitos e sobrava só caco.
 * Cada pedaço solto vira uma barra varrida em fatias, medida cortando a malha de origem. Devolve [[centro, meia largura, meia altura], ...] e os eixos.
 */
function palitos(p, minimo = 0.04) {
  const chave = new Map(), v = Array.from(p.idx, (i) => { const k = [0, 1, 2].map((e) => Math.round(p.pos[i * 3 + e] * 5000)).join(); if (!chave.has(k)) chave.set(k, chave.size); return chave.get(k); }), pai = Int32Array.from({ length: chave.size }, (_, i) => i);
  const raiz = (a) => { while (pai[a] !== a) a = pai[a] = pai[pai[a]]; return a; }, P = [...chave.keys()].map((k) => k.split(',').map((q) => q / 5000)), solto = new Map();
  for (let t = 0; t < v.length; t += 3) for (const b of [v[t + 1], v[t + 2]]) pai[raiz(b)] = raiz(v[t]);
  for (let t = 0; t < v.length; t += 3) { const r = raiz(v[t]); if (!solto.has(r)) solto.set(r, []); solto.get(r).push([P[v[t]], P[v[t + 1]], P[v[t + 2]]]); }
  const esc = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], un = (a) => { const l = Math.hypot(...a) || 1; return a.map((q) => q / l); }, cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], saida = [];
  for (const tris of solto.values()) {
    const l = tris.flat(), c = [0, 1, 2].map((e) => l.reduce((s, q) => s + q[e], 0) / l.length);
    let x = [1, 0.3, 0.2];
    for (let k = 0; k < 40; k++) { const s = [0, 0, 0]; for (const q of l) { const d = q.map((w, e) => w - c[e]), f = esc(d, x); for (let e = 0; e < 3; e++) s[e] += d[e] * f; } x = un(s); }
    const z = un(cruz(x, [0, 1, 0])), y = cruz(z, x), sq = l.map((q) => esc(q, x)), a = Math.min(...sq), b = Math.max(...sq);
    if (b - a < minimo) continue;
    const n = Math.max(2, Math.min(14, Math.round((b - a) / 0.05))), fatias = [];
    for (let k = 0; k <= n; k++) {
      const s0 = a + (b - a) * (0.004 + 0.992 * (k / n)), m = [9, -9, 9, -9];
      for (const T of tris) for (let e = 0; e < 3; e++) {
        const A = T[e], B = T[(e + 1) % 3], da = esc(A, x) - s0, db = esc(B, x) - s0;
        if (da * db > 0 || da === db) continue;
        const f = da / (da - db), q = A.map((w, i) => w + (B[i] - w) * f), u = esc(q, y), w = esc(q, z);
        m[0] = Math.min(m[0], u); m[1] = Math.max(m[1], u); m[2] = Math.min(m[2], w); m[3] = Math.max(m[3], w);
      }
      if (m[0] < 9) fatias.push([s0, ...m]);
    }
    if (fatias.length > 1) saida.push({ x, y, z, fatias });
  }
  return saida;
}
function varrer(m, { x, y, z, fatias }, pula, cl, cor) {
  const f = fatias.filter((_, k) => k % pula === 0 || k === fatias.length - 1), P = (s, u, w) => [0, 1, 2].map((e) => x[e] * s + y[e] * u + z[e] * w), quad = (a, b, c, d, n) => { const q = [a, b, c, d].map((v) => m.vert(v, n, cl, cor, 0.6, 0)); m.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); }, menos = (n) => n.map((q) => -q);
  for (let k = 0; k + 1 < f.length; k++) {
    const [s, a, b, c, d] = f[k], [S, A, B, G, D] = f[k + 1];
    quad(P(s, b, d), P(S, B, D), P(S, B, G), P(s, b, c), y); quad(P(s, a, c), P(S, A, G), P(S, A, D), P(s, a, d), menos(y));
    quad(P(s, a, d), P(S, A, D), P(S, B, D), P(s, b, d), z); quad(P(s, b, c), P(S, B, G), P(S, A, G), P(s, a, c), menos(z));
  }
  const [s, a, b, c, d] = f[0], [S, A, B, G, D] = f.at(-1);
  quad(P(s, a, c), P(s, a, d), P(s, b, d), P(s, b, c), menos(x)); quad(P(S, A, D), P(S, A, G), P(S, B, G), P(S, B, D), x);
}

/** Pneu torneado: mede o perfil no modelo e gira. O simplificador deixava roda de rua com 12 lados, parecia carro de papelão. */
function tornear(roda, lados, cheio) {
  const x = [], r = [], cor = [0, 0, 0];
  let q = 0;
  for (const i of new Set(roda.idx)) if (roda.cl[i] === C.pneu) { x.push(roda.pos[i * 3]); r.push(Math.hypot(roda.pos[i * 3 + 1], roda.pos[i * 3 + 2])); for (let e = 0; e < 3; e++) cor[e] += roda.cor[i * 3 + e]; q++; }
  if (q < 24) return null;
  const R = r.reduce((a, b) => Math.max(a, b)), aro = raioDoAro(roda, R), fora = (f0, f1) => { let m = -9; r.forEach((v, k) => { if (v >= R * f0 && v <= R * f1) m = Math.max(m, x[k]); }); return m; }, dentro = (f0, f1) => { let m = 9; r.forEach((v, k) => { if (v >= R * f0 && v <= R * f1) m = Math.min(m, x[k]); }); return m; };
  const xf = fora(0, 1), xd = dentro(0, 1), L = xf - xd, meio = (aro + R) / 2, ombro = Math.min(fora(0.985, 1), xf - L * 0.05), ombroD = Math.max(dentro(0.985, 1), xd + L * 0.05);
  const S = R - aro, perfil = cheio > 2 ? [[xf - L * 0.12, aro * 0.93], [xf - L * 0.035, aro * 1.004], [xf - L * 0.008, aro + S * 0.2], [xf, aro + S * 0.46], [xf - L * 0.01, aro + S * 0.68], [misturar(ombro, xf, 0.6) - L * 0.004, aro + S * 0.86], [ombro - L * 0.004, R * 0.982], [ombro - L * 0.05, R * 0.9965], [(xf + xd) / 2, R], [ombroD + L * 0.05, R * 0.9965], [ombroD, R * 0.982], [xd, meio]]
    : cheio > 1 ? [[xf - L * 0.12, aro * 0.93], [xf - L * 0.015, aro * 1.03], [xf, meio], [xf - L * 0.03, R * 0.955], [ombro - L * 0.02, R * 0.994], [(xf + xd) / 2, R], [ombroD + L * 0.02, R * 0.994], [xd, meio]] : cheio ? [[xf - L * 0.08, aro * 0.93], [xf, meio], [ombro, R * 0.985], [ombroD, R * 0.985]] : [[xf - L * 0.05, aro * 0.9], [ombro, R], [ombroD, R]];
  const m = { pos: [], nor: [], cor: [], cl: [], rm: [] }, idx = [], n = perfil.length, ao = [];
  const nr = perfil.map((_, k) => { const a = perfil[Math.max(k - 1, 0)], b = perfil[Math.min(k + 1, n - 1)], dx = b[0] - a[0], dr = b[1] - a[1], l = Math.hypot(dx, dr) || 1; return [dr / l, -dx / l]; });
  for (let g = 0; g < lados; g++) perfil.forEach(([px, pr], k) => {
    const w = (g / lados) * Math.PI * 2, c = Math.cos(w), s = Math.sin(w);
    m.pos.push(px, pr * c, pr * s); m.nor.push(nr[k][0], nr[k][1] * c, nr[k][1] * s); m.cor.push(aro * aro, limitar((pr - aro) / S, 0, 1) ** 2, R * R); m.cl.push(C.pneu); m.rm.push(0.9, 0);
    ao.push(k === 0 && cheio ? 0.55 : px > xd + L * 0.3 ? 0.95 : 0.6);
  });
  for (let g = 0; g < lados; g++) for (let k = 0; k < n - 1; k++) { const a = g * n + k, b = ((g + 1) % lados) * n + k; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  // tampa escura no fundo: aro vazado mostrava a rua do outro lado
  const T = 12, base = m.cl.length;
  for (let g = 0; g < T; g++) { const w = (g / T) * Math.PI * 2; m.pos.push(xf - L * 0.62, aro * Math.cos(w), aro * Math.sin(w)); m.nor.push(1, 0, 0); m.cor.push(0.014, 0.014, 0.015); m.cl.push(C.preto); m.rm.push(0.8, 0); ao.push(0.4); }
  for (let g = 1; g < T - 1; g++) idx.push(base, base + g, base + g + 1);
  return { m, idx: Uint32Array.from(idx), ao };
}

/** Onde quatro chapas se encontram sobra um furo de 3 mm que mostra o breu de dentro. Cada furo ganha um remendo por trás, da cor da lata. */
function remendar({ m, idx, ao, de }) {
  const ch = (i) => [0, 1, 2].map((e) => Math.round(m.pos[i * 3 + e] * 3200)).join(), aresta = new Map(), soltos = new Map(), G = 0.0045, grade = new Map(), o = { pos: [], nor: [], cor: [], cl: [], rm: [] }, I = [], sombra = [];
  for (let t = 0; t < idx.length; t += 3) if (m.cl[idx[t]] < 2) for (let k = 0; k < 3; k++) { const a = idx[t + k], b = idx[t + ((k + 1) % 3)], e = [ch(a), ch(b)].sort().join('|'); aresta.set(e, aresta.has(e) ? null : [a, b]); }
  for (const p of aresta.values()) for (const i of p ?? []) soltos.set(ch(i), i);
  const cel = (i, d = [0, 0, 0]) => d.map((v, e) => Math.floor(m.pos[i * 3 + e] / G) + v).join();
  for (const i of soltos.values()) { const c = cel(i); grade.set(c, [...(grade.get(c) ?? []), i]); }
  const foi = new Set();
  for (const i of soltos.values()) {
    if (foi.has(i)) continue;
    const viz = [];
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const j of grade.get(cel(i, [x, y, z])) ?? []) if (Math.hypot(...[0, 1, 2].map((e) => m.pos[j * 3 + e] - m.pos[i * 3 + e])) < G && [0, 1, 2].reduce((s, e) => s + m.nor[j * 3 + e] * m.nor[i * 3 + e], 0) > 0.9) viz.push(j);
    if (viz.length < 3) continue;
    viz.forEach((j) => foi.add(j));
    const med = (a) => [0, 1, 2].map((e) => viz.reduce((s, j) => s + a[j * 3 + e], 0) / viz.length), c = med(m.pos), n = med(m.nor), l = Math.hypot(...n) || 1, N = n.map((v) => v / l), u = Math.abs(N[1]) < 0.9 ? [N[2], 0, -N[0]] : [1, 0, 0], lu = Math.hypot(...u), U = u.map((v) => v / lu), V = [N[1] * U[2] - N[2] * U[1], N[2] * U[0] - N[0] * U[2], N[0] * U[1] - N[1] * U[0]], b = o.cl.length;
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { o.pos.push(...c.map((v, e) => v - N[e] * 0.0012 + (U[e] * s + V[e] * t) * 0.005)); o.nor.push(...N); o.cor.push(...med(m.cor)); o.cl.push(m.cl[i]); o.rm.push(m.rm[i * 2], m.rm[i * 2 + 1]); sombra.push(viz.reduce((q, j) => q + ao[de ? de[j] : j], 0) / viz.length); }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  return { m: o, idx: Uint32Array.from(I), ao: sombra };
}

/** Reordena pro cache de vértice da placa (e o gzip agradece). */
function arrumar(idx) {
  if (!idx.length) return [];
  const usa = [...new Set(idx)], de = new Map(usa.map((v, k) => [v, k])), q = Uint32Array.from(idx, (v) => de.get(v)), [mapa] = MeshoptEncoder.reorderMesh(q, true, true), volta = new Uint32Array(usa.length);
  mapa.forEach((novo, velho) => { if (velho < usa.length) volta[novo] = velho; });
  return [...q].map((v) => usa[volta[v]]);
}

/**
 * 16 bytes: posição i16×3 (1/3200 m), classe, oclusão, normal 10-10-10-2, cor (raiz), rugosidade 7 bits + metal 1 bit.
 * Vidro sempre no fim. partes: [{ m, idx, ao, d, s, k }] = malha, triângulos, deslocamento, lado e escala (roda embutida nos níveis de longe)
 */
function serializar(partes, esc = 1) {
  const ops = [], vidros = [];
  partes.forEach((p, q) => { const a = [], b = []; for (let t = 0; t < p.idx.length; t += 3) (p.m.cl[p.idx[t]] === C.vidro || p.m.cl[p.idx[t]] === C.borrao ? b : a).push(p.idx[t], p.idx[t + 1], p.idx[t + 2]); ops.push(...arrumar(a).map((i) => [q, i])); vidros.push(...arrumar(b).map((i) => [q, i])); });
  const mapa = new Map(), v = [], o = [...ops, ...vidros].map(([q, i]) => { const ch = q * 1e7 + i; let j = mapa.get(ch); if (j === undefined) { j = v.length; mapa.set(ch, j); v.push([partes[q], i]); } return j; });
  if (v.length > 65535) throw new Error('malha estourou 65k vértices');
  const b = Buffer.alloc(v.length * 16), dez = (x) => Math.max(-511, Math.min(511, Math.round(x * 511))) & 1023;
  v.forEach(([{ m, ao, de, d = [0, 0, 0], s = 1, k = 1 }, i], n) => {
    const p = n * 16, lado = [s, 1, s], N = [0, 1, 2].map((e) => m.nor[i * 3 + e] * lado[e]), l = Math.hypot(...N) || 1;
    for (let e = 0; e < 3; e++) { b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(((m.pos[i * 3 + e] * lado[e] * k + d[e]) * 3200) / esc))), p + e * 2); b[p + 12 + e] = Math.round(Math.sqrt(Math.max(0, Math.min(1, m.cor[i * 3 + e]))) * 255); }
    b[p + 6] = m.cl[i];
    b[p + 7] = Math.round(ao[de ? de[i] : i] * 255);
    b.writeUInt32LE((dez(N[0] / l) | (dez(N[1] / l) << 10) | (dez(N[2] / l) << 20)) >>> 0, p + 8);
    b[p + 15] = (m.rm[i * 2 + 1] > 0.5 ? 128 : 0) | Math.round(Math.max(0, Math.min(1, m.rm[i * 2])) * 127);
  });
  return { v: b, i: Buffer.from(Uint16Array.from(o).buffer), cab: [v.length, o.length, ops.length] };
}

CARROS.firma = { ...CARROS.milzinho, escada: true };
{
  const base = CARROS.sertao.classe;
  CARROS.viatura = { ...CARROS.sertao, giroflex: true, corta: [0.4, 0.56], classe: (t) => { const k = base(t); return k === C.pintura && t.y > 0.4 && t.y < 0.56 ? C.pintura2 : k; } };
}
// centro do volante de cada um, olhando de fora. atras = banco traseiro, um = monoposto
const DENTRO = {
  milzinho: { volante: [0.33, 0.84, 0.3], atras: -0.62 }, tucano: { volante: [0.39, 1.07, 0.46], atras: -0.68 }, sertao: { volante: [0.38, 1.1, 0.44], atras: -0.66 },
  besouro: { volante: [0.31, 0.985, 0.45], atras: -0.5 }, mare: { volante: [0.38, 0.8, 0.52], atras: -0.5 }, itaunas: { volante: [0.39, 1.12, 0.57], atras: -0.2 }, canela: { volante: [0.48, 0.89, 0.34] },
  moreno: { volante: [0.36, 0.79, 0.4], atras: -0.5, kit: true }, agha: { volante: [0, 0.65, 0.7], um: true }, colibri: { volante: [0.38, 0.61, 0.44] },
};
// no busão o banco já veio pronto: entra o motorista e quem conseguiu sentar
DENTRO.busao = { volante: [0.705, 1.58, 5.08], so: true, povo: [[0.97, 1.09, 2.18], [-0.95, 1.09, 1.32], [-0.48, 1.09, 1.32], [0.97, 1.09, 0.52], [-0.95, 1.09, -0.34], [0.5, 1.28, -1.19], [-0.95, 1.59, -2.01], [0.97, 1.59, -2.01]] };
DENTRO.firma = DENTRO.milzinho; DENTRO.viatura = DENTRO.sertao;
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const ids = so.length ? so : Object.keys(CARROS), rapido = process.env.RAPIDO;
for (const id of ids) {
  const cfg = CARROS[id], g = lerGltf(path.join(pasta, `${cfg.arq}.glb`)), rnd = sorteador(28), t0 = performance.now();
  const gira = { '+z': (x, z) => [x, z], '-z': (x, z) => [-x, -z], '+x': (x, z) => [-z, x], '-x': (x, z) => [z, -x] }[cfg.frente];
  const cx = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (const p of g.partes) for (let k = 0; k < p.pos.length; k += 3) {
    const [x, z] = gira(p.pos[k], p.pos[k + 2]), [a, b] = gira(p.nor[k], p.nor[k + 2]);
    p.pos[k] = x; p.pos[k + 2] = z; p.nor[k] = a; p.nor[k + 2] = b;
    if ((g.materiais[p.material]?.pbrMetallicRoughness?.baseColorFactor?.[3] ?? 1) < 0.02) continue;
    for (let e = 0; e < 3; e++) { const v = p.pos[k + e]; if (v < cx[e]) cx[e] = v; if (v > cx[3 + e]) cx[3 + e] = v; }
  }
  const esc = cfg.compr / (cx[5] - cx[2]), ex = cfg.larg ? cfg.larg / ((cx[3] - cx[0]) * esc) : 1, meio = [(cx[0] + cx[3]) / 2, cx[1], (cx[2] + cx[5]) / 2], meiaL = ((cx[3] - cx[0]) / 2) * esc * ex, alt = (cx[4] - cx[1]) * esc;
  for (const p of g.partes) for (let k = 0; k < p.pos.length; k++) p.pos[k] = (p.pos[k] - meio[k % 3]) * esc * (k % 3 ? 1 : ex);
  if (cfg.corta) for (const h of cfg.corta) for (const p of g.partes) fatiar(p, h * alt);
  const tex = new Map(), sonda = (m) => { const t = g.materiais[m]?.pbrMetallicRoughness?.baseColorTexture; if (!t) return null; const i = g.imagemDe(t.index); if (!tex.has(i)) tex.set(i, amostrador(g.imagens[i].bytes)); return tex.get(i); };

  // 1ª volta: descobre onde ficam as 4 rodas
  const info = g.partes.map((p, i) => { const m = g.materiais[p.material] ?? {}, b = m.pbrMetallicRoughness ?? {}; return { i, m: p.material, nm: m.name ?? '', no: p.no, nome: p.nome, met: b.metallicFactor ?? 1, rug: b.roughnessFactor ?? 1, a: b.baseColorFactor?.[3] ?? 1, base: b.baseColorFactor ?? [1, 1, 1, 1], emi: m.emissiveFactor, tx: sonda(p.material) }; });
  const cenT = (p, t) => [0, 1, 2].map((e) => (p.pos[p.idx[t] * 3 + e] + p.pos[p.idx[t + 1] * 3 + e] + p.pos[p.idx[t + 2] * 3 + e]) / 3);
  const eixos = cfg.eixos ?? null, quad = [0, 1, 2, 3].map(() => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
  const ehRoda = (inf, c) => cfg.roda({ ...inf, lado: Math.abs(c[0]) / meiaL });
  g.partes.forEach((p, i) => { for (let t = 0; t < p.idx.length; t += 3) { const c = cenT(p, t); if (!ehRoda(info[i], c)) continue; const q = quad[(c[0] > 0 ? 0 : 1) + (c[2] > 0 ? 0 : 2)]; for (let k = 0; k < 3; k++) for (let e = 0; e < 3; e++) { const v = p.pos[p.idx[t + k] * 3 + e]; if (v < q[e]) q[e] = v; if (v > q[3 + e]) q[3 + e] = v; } } });
  const rodas = quad.map((q) => ({ c: [0, 1, 2].map((e) => (q[e] + q[3 + e]) / 2), r: (q[4] - q[1]) / 2, l: q[3] - q[0] }));
  const corpo = new Malha(), roda = new Malha();
  const conta = {};
  const varas = [];
  g.partes.forEach((p, i) => {
    const inf = info[i];
    if (cfg.palitos?.test(p.no)) { varas.push(...palitos(p)); return; }
    for (let t = 0; t < p.idx.length; t += 3) {
      const c = cenT(p, t), w = rodas[(c[0] > 0 ? 0 : 1) + (c[2] > 0 ? 0 : 2)], ehR = ehRoda(inf, c) && [0, 1, 2].every((k) => { const o = p.idx[t + k] * 3; return Math.hypot(p.pos[o + 1] - w.c[1], p.pos[o + 2] - w.c[2]) < w.r * 1.06; }), qd = (c[0] > 0 ? 0 : 1) + (c[2] > 0 ? 0 : 2);
      if (ehR && qd !== 0) continue; // só a dianteira esquerda, o resto é cópia
      const uv = [0, 1].map((e) => (p.uv[p.idx[t] * 2 + e] + p.uv[p.idx[t + 1] * 2 + e] + p.uv[p.idx[t + 2] * 2 + e]) / 3), tx = inf.tx?.(uv[0], uv[1]);
      const cor = [0, 1, 2].map((e) => inf.base[e] * (tx ? tx[e] : 1));
      const R = rodas[0], ctx = { ...inf, alt, x3: c[2], c: cor, x: c[0], y: c[1] / alt, z: c[2] / cfg.compr + 0.5, roda: ehR, raio: ehR ? Math.hypot(c[1] - R.c[1], c[2] - R.c[2]) / R.r : 0, lado: Math.abs(c[0]) / meiaL, tam: Math.max(...[0, 1].map((k) => Math.hypot(...[0, 1, 2].map((e) => p.pos[p.idx[t + k] * 3 + e] - p.pos[p.idx[t + 2] * 3 + e])))) };
      const n = [0, 1, 2].map((e) => (p.nor[p.idx[t] * 3 + e] + p.nor[p.idx[t + 1] * 3 + e] + p.nor[p.idx[t + 2] * 3 + e]) / 3);
      ctx.fora = Math.abs(c[0]) > meiaL * 0.78 || Math.abs(c[2]) > cfg.compr * 0.4 || (n[1] > 0.3 && c[1] > alt * 0.55);
      if (cfg.semLogo && Math.abs(c[0]) < 0.14 && !ehR && (/chrome/.test(inf.nm) || (id === 'sertao' && /metal/.test(inf.nm) && Math.abs(c[0]) < 0.115 && c[2] > 0) || (id === 'tucano' && /black|varnish/.test(inf.nm) && Math.abs(c[0]) < 0.12 && ctx.tam < 0.09 && c[1] > 0.7)) && Math.abs(c[2]) > cfg.compr * 0.4 && c[1] > 0.6 && c[1] < 1.2 && /exterior/.test(inf.no)) continue;
      const cl = cfg.classe(ctx);
      if (cl === null || cl === undefined) continue;
      conta[cl] = (conta[cl] ?? 0) + 1;
      const alvo = ehR ? roda : corpo;
      let met = cl === C.metal || cl === C.disco || cl === C.roda ? 1 : 0, rug = cl === C.metal ? Math.min(inf.rug, 0.35) : cl === C.pneu ? 0.9 : cl === C.brilho ? 0.15 : cl === C.disco ? 0.35 : cl === C.roda ? 0.32 : inf.rug;
      // a foto da textura dava um cinza pra cada triângulo e o plástico preto saía facetado
      const cc = cl === C.preto && lum(cor) < 0.045 ? [0.0135, 0.0135, 0.014] : cl === C.preto || cl === C.pneu ? cor.map((v) => Math.min(Math.max(v, 0.012), 0.09)) : cl === C.metal ? cor.map((v) => Math.max(v, 0.45)) : cl === C.disco ? [0.42, 0.42, 0.43] : cl === C.interior ? cor.map((v) => Math.min(Math.max(v, 0.012), 0.45)) : cl === C.brilho && lum(cor) < 0.01 ? [0.01, 0.01, 0.011] : cl === C.roda && vivo(cor) > 0.4 ? [0.55, 0.55, 0.56] : cor;
      const ori = ehR ? R.c : [0, 0, 0];
      const vs = [0, 1, 2].map((k) => { const o = p.idx[t + k] * 3, N = [p.nor[o], p.nor[o + 1], p.nor[o + 2]]; return alvo.vert([0, 1, 2].map((e) => p.pos[o + e] - ori[e]), N, cl, cl <= 2 || FORA.includes(cl) ? [1, 1, 1] : cc, rug, met); });
      if (vs[0] !== vs[1] && vs[1] !== vs[2] && vs[0] !== vs[2]) alvo.idx.push(...vs);
    }
  });
  // tem modelista que salva o carro com o volante virado. roda assada torta gira igual moeda no chão
  {
    const xs = (g) => { const c = Math.cos(g), s = Math.sin(g); let a = 9, b = -9; for (let i = 0; i < roda.cl.length; i++) if (roda.cl[i] === C.pneu) { const x = roda.pos[i * 3] * c + roda.pos[i * 3 + 2] * s; a = Math.min(a, x); b = Math.max(b, x); } return b - a; };
    let g = 0;
    for (const passo of [0.02, 0.002]) for (let k = -30, g0 = g; k <= 30; k++) if (xs(g0 + k * passo) < xs(g) - 1e-5) g = g0 + k * passo;
    if (Math.abs(g) > 0.03) { const c = Math.cos(g), s = Math.sin(g); for (const l of [roda.pos, roda.nor]) for (let i = 0; i < l.length; i += 3) { const x = l[i], z = l[i + 2]; l[i] = x * c + z * s; l[i + 2] = z * c - x * s; } }
    rodas[0].l = xs(0);
  }
  // lataria que só aparece pela janela é forro. carro velho fica de fora: Fusca tem lata pintada por dentro mesmo
  if (cfg.forro !== false) {
    const v = visiveis(corpo, 420, true);
    for (let t = 0; t < v.length; t++) if (v[t] < 0.5) for (let k = t * 3; k < t * 3 + 3; k++) { const i = corpo.idx[k]; if (corpo.cl[i] === C.pintura) corpo.idx[k] = corpo.vert(corpo.pos.slice(i * 3, i * 3 + 3), corpo.nor.slice(i * 3, i * 3 + 3), C.interior, [0.06, 0.06, 0.065], 0.8, 0); }
  }
  // acha a lataria mais de fora num ponto (x, y), olhando de frente (s=1) ou de trás (s=-1)
  const casca = (x, y, s) => {
    let m = -9;
    for (let k = 0; k < corpo.idx.length; k += 3) {
      const [A, B, D] = [0, 1, 2].map((q) => corpo.idx[k + q] * 3), P = corpo.pos, d = (P[B] - P[A]) * (P[D + 1] - P[A + 1]) - (P[D] - P[A]) * (P[B + 1] - P[A + 1]);
      if (Math.abs(d) < 1e-9) continue;
      const u = ((x - P[A]) * (P[D + 1] - P[A + 1]) - (P[D] - P[A]) * (y - P[A + 1])) / d, v = ((P[B] - P[A]) * (y - P[A + 1]) - (x - P[A]) * (P[B + 1] - P[A + 1])) / d;
      if (u >= 0 && v >= 0 && u + v <= 1) m = Math.max(m, s * (P[A + 2] + u * (P[B + 2] - P[A + 2]) + v * (P[D + 2] - P[A + 2])));
    }
    return m;
  };
  cfg.placas.forEach((onde, k) => {
    const [x0, y] = [onde].flat().length > 1 ? onde : [0, onde], s = k ? -1 : 1, fila = Array.from({ length: 15 }, (_, e) => e / 7 - 1), z = fila.map((e) => Math.max(...[-0.19, -0.14, -0.09, -0.045, 0, 0.045, 0.09, 0.14, 0.19].map((x) => casca(x0 + x, y + e * 0.066, s))));
    // encosta no ponto mais saliente de uma grade fina. com 9 pontos um vinco no meio da grade furava a placa do Colibri
    const inc = Math.max(-0.7, Math.min(0.5, (z[14] - z[0]) / 0.132)), zc = Math.max(...z.map((q, e) => q - inc * fila[e] * 0.066)) + 0.01, h = 1 / Math.hypot(1, inc);
    const q = [[-0.2, -0.065], [0.2, -0.065], [0.2, 0.065], [-0.2, 0.065]].map(([a, b]) => corpo.vert([x0 + a * s, y + b * h, s * (zc + b * h * inc)], [0, -inc * h, s * h], C.placa, [a > 0 ? 1 : 0, b > 0 ? 0 : 1, 0], 0.4, 0));
    corpo.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  });
  const caixa = (c, e, cl = C.metal, cor = [0.62, 0.62, 0.6], rug = 0.42, met = 1) => { for (let a = 0; a < 3; a++) for (const s of [1, -1]) { const u = (a + 1) % 3, w = (a + 2) % 3, n = [0, 0, 0]; n[a] = s; const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const p = [...c]; p[a] += s * e[a]; p[u] += i * e[u]; p[w] += j * e[w]; return corpo.vert(p, n, cl, cor, rug, met); }); corpo.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); } };
  if (cfg.escada) {
    for (const x of [-0.19, 0.19]) caixa([x, alt + 0.13, -0.35], [0.018, 0.034, 1.72]);
    for (let k = 0; k < 11; k++) caixa([0, alt + 0.13, -1.95 + k * 0.32], [0.18, 0.014, 0.014]);
    for (const z of [-1.05, 0.12]) { caixa([0, alt + 0.075, z], [0.6, 0.016, 0.02]); for (const x of [-0.58, 0.58]) caixa([x, alt + 0.02, z], [0.02, 0.06, 0.02]); }
  }
  if (cfg.giroflex) {
    const y = alt + 0.05, z = 0.05;
    caixa([0, y - 0.015, z], [0.56, 0.016, 0.13], C.preto, [0.06, 0.06, 0.06], 0.5, 0);
    for (const s of [1, -1]) { caixa([s * 0.34, y + 0.045, z], [0.2, 0.045, 0.115], s > 0 ? C.giroV : C.giroA, [1, 1, 1], 0.1, 0); caixa([s * 0.42, y - 0.05, z], [0.03, 0.03, 0.05], C.preto, [0.06, 0.06, 0.06], 0.5, 0); }
    caixa([0, y + 0.04, z], [0.13, 0.04, 0.1], C.preto, [0.06, 0.06, 0.06], 0.4, 0);
    // nome na porta e na tampa: quem persegue faz questão de aparecer
    for (const s of [1, -1]) { const yc = alt * 0.485, n = 6, lin = []; for (let k = 0; k <= n; k++) { const zz = 0.62 - (k / n) * 1.24; lin.push([1, -1].map((v) => { const yy = yc + v * 0.085; let x = 0; for (let i = 0; i < corpo.pos.length; i += 3) if (corpo.pos[i] * s > x && Math.abs(corpo.pos[i + 1] - yy) < 0.09 && Math.abs(corpo.pos[i + 2] - zz) < 0.2 && corpo.cl[i / 3] < 2) x = corpo.pos[i] * s; return corpo.vert([s * (x + 0.006), yy, zz], [s, 0, 0], C.letreiro, [s > 0 ? k / n : 1 - k / n, v > 0 ? 0 : 1, 0], 0.4, 0); })); } for (let k = 0; k < n; k++) { const [a, b] = lin[k], [c, d] = lin[k + 1]; corpo.idx.push(a, b, d, a, d, c); } }
  }
  // farol que o modelista resolveu com textura vira lente de verdade
  for (const [x, y, r, inc] of cfg.lentes ?? []) for (const s of [1, -1]) {
    const zc = casca(s * x, y - r * 1.02, 1) - r * Math.sin(inc) * 0.2, up = [0, Math.cos(inc), -Math.sin(inc)], N = [0, Math.sin(inc), Math.cos(inc)], anel = [];
    for (let a = 0; a <= 4; a++) for (let g = 0; g < 24; g++) { const f = a / 4, w = (g / 24) * Math.PI * 2, dx = Math.cos(w) * f * r, dy = Math.sin(w) * f * r, prof = 0.035 * (1 - f * f), n = [dx * 0.7 / r, 0, 0].map((v, e) => v * 0.9 + N[e] + (up[e] * dy * 0.63) / r), l = Math.hypot(...n); anel.push(corpo.vert([s * x + dx, y + up[1] * dy + N[1] * prof, zc + r * Math.sin(inc) + up[2] * dy + N[2] * prof], n.map((v) => v / l), C.farol, [1, 1, 1], 0.1, 0)); }
    for (let a = 0; a < 4; a++) for (let g = 0; g < 24; g++) { const i = a * 24 + g, j = a * 24 + ((g + 1) % 24); if (a) corpo.idx.push(anel[i], anel[i + 24], anel[j]); corpo.idx.push(anel[j], anel[i + 24], anel[j + 24]); }
  }
  const costura = costurar(corpo, C, visiveis(corpo));
  alisarVidro(corpo, C);
  mapearLentes(corpo, cfg.novo);
  const dest = path.join(RAIZ, 'publico/modelos/carros'), embalar = (arq, it) => { const f = path.join(tmp, 'x.bin'); empacotar(f, it); fs.writeFileSync(path.join(dest, arq), zlib.gzipSync(fs.readFileSync(f), { level: 9 })); return fs.statSync(path.join(dest, arq)).size >> 10; };
  fs.mkdirSync(dest, { recursive: true });
  if (temCabine(id)) {
    const k = montarCabine({ id, C, Malha, corpo, alt, lado: visiveis(corpo).lado, oclusao, reduzir, serializar, rapido, rnd });
    const kb = ['d0', 'd1'].map((n) => embalar(`${id}_dentro${n === 'd1' ? '_leve' : ''}.bin`, { meta: Buffer.from(JSON.stringify(k.meta)), [`${n}v`]: k.malhas[n].v, [`${n}i`]: k.malhas[n].i }));
    console.log(id.padEnd(9), 'cabine', k.tris.join('+'), '→', k.malhas.d0.cab[1] / 3, k.malhas.d1.cab[1] / 3, `tris ${kb.join('/')} KB`, JSON.stringify({ volante: k.meta.volante, vidro: k.meta.vidro }), `${((performance.now() - t0) / 1000).toFixed(0)} s`);
  }
  if (process.env.SO === 'cabine') continue;
  const espelha = (m, s) => (s > 0 ? m : { pos: m.pos.map((v, k) => (k % 3 === 1 ? v : -v)), idx: m.idx });
  // de perto só o carro do jogador mostra o interior de fábrica. no resto entra o nosso, e o que ficava atrás do vidro libera triângulo pra lataria
  const lugar = DENTRO[id] && { ...(DENTRO[id].so ? {} : medirCabine(corpo, C, DENTRO[id].volante)), ...DENTRO[id] }, verF = lugar && !lugar.so ? visiveis(corpo, 420, true) : null;
  if (lugar) console.log(id.padEnd(9), 'cabine', JSON.stringify(lugar, (k, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
  const verC = visiveis(corpo), verR = visiveis(roda, 260), solido = (m, n, op) => { const r = reduzir(m, n, op); return { pos: r.m.pos, idx: [...r.idx] }; };
  const solidos = [solido(corpo, 9000, { tira: [C.vidro] }), ...rodas.map((r, k) => ({ ...espelha(solido(roda, 700), k % 2 ? -1 : 1), d: r.c }))];
  const aoC = rapido ? new Float32Array(corpo.cl.length).fill(1) : oclusao(corpo, solidos, rnd, 40, 1.1, verC.lado);
  // sombra por quina em parede grande e lisa vira leque de triângulo. dentro da caçamba ela sai da altura, que não depende de onde o modelista cortou a malha
  if (cfg.cacamba) { const [lx, y0, y1, z0, z1] = cfg.cacamba, p = corpo.pos; for (let i = 0; i < corpo.cl.length; i++) { const y = p[i * 3 + 1], z = p[i * 3 + 2]; if (corpo.cl[i] !== C.pintura && Math.abs(p[i * 3]) < lx && y > y0 && y < y1 && z > z0 && z < z1) aoC[i] = 0.5 + (0.45 * (y - y0)) / (y1 - y0); } }
  const aoR = rapido ? new Float32Array(roda.cl.length).fill(1) : oclusao(roda, [solido(roda, 2500)], rnd, 20, 0.35, verR.lado);
  let gira3 = '';
  const esq = id === 'busao' ? 2 : 1, fabrica = (grau) => !lugar || lugar.so || (grau === 0 && !cfg.transito && !lugar.kit), oC = (minimo, tira, grau = 9) => ({ ver: fabrica(grau) ? verC : verF, minimo, tira, segura: costura.trava, grau }), oR = { ver: verR, minimo: 0.5 };
  const ferro = cfg.ferro && [0, 1, 2].map((grau) => { let R = 0, xf = -9; for (const i of roda.idx) if (roda.cl[i] === C.pneu) { R = Math.max(R, Math.hypot(roda.pos[i * 3 + 1], roda.pos[i * 3 + 2])); xf = Math.max(xf, roda.pos[i * 3]); } const m = new Malha(), ao = rodaDeFerro(m, C, { xf, aro: raioDoAro(roda, R), pesada: cfg.ferro === 'pesada' }, grau); return { m, idx: Uint32Array.from(m.idx), ao }; });
  const calcar = (nr, lados, cheio) => { const p = lados && tornear(roda, lados, cheio); if (ferro) return [ferro[cheio > 2 ? 0 : cheio > 1 ? 1 : 2], ...(p ? [p] : [])]; return [{ ...reduzir(roda, nr, p ? { ...oR, tira: [C.pneu] } : oR), ao: aoR }, ...(p ? [p] : [])]; };
  // pro borrão o ferro precisa do pneu em volta, que é ele que dá a medida
  const borraFerro = ferro && (() => { const f = ferro[0].m, n = roda.cl.length, ps = []; for (let t = 0; t < roda.idx.length; t += 3) if (roda.cl[roda.idx[t]] === C.pneu) ps.push(roda.idx[t], roda.idx[t + 1], roda.idx[t + 2]); return [{ pos: [...roda.pos, ...f.pos], nor: [...roda.nor, ...f.nor], cor: [...roda.cor, ...f.cor], cl: [...roda.cl, ...f.cl], rm: [...roda.rm, ...f.rm], idx: [...ps, ...f.idx.map((i) => i + n)], ferro: true }, [...aoR, ...ferro[0].ao]]; })();
  const embala = (nr, lados, cheio, aneis, volta) => { const l = calcar(nr, lados, cheio), b = ferro ? borrar(...borraFerro, aneis, volta) : borrar(roda, aoR, aneis, volta); gira3 = `vão ${b.vao.toFixed(2)} torce ${b.torce.toFixed(3)}`; return b.disco ? [...separar(l[0], b), ...l.slice(1), b.disco] : l; };
  // entra depois da oclusão: colada na lata, ela mesma se fazia sombra
  const veste = (grau) => {
    const m = new Malha();
    if (cfg.traseira) { vestirTraseira(m, C, casca, grau); mapearLentes(m, cfg.novo); }
    if (grau < 2) vestirFrestas(m, C, costura, grau);
    if (grau < 2) for (const v of varas) varrer(m, v, 1 + grau * 2, C.preto, [0.0135, 0.0135, 0.014]);
    const g = new Malha(), ao = lugar ? ocupar(g, C, lugar, Math.min(grau, 2), fabrica(grau)) : [];
    return [...(m.idx.length ? [{ m, idx: m.idx, ao: new Float32Array(m.cl.length).fill(0.92) }] : []), ...(ao.length ? [{ m: g, idx: g.idx, ao }] : [])];
  };
  const solto = (nc, min, grau, ...r) => [serializar([{ ...reduzir(corpo, nc, oC(min, [], grau)), ao: aoC }, ...veste(grau)].flatMap((p, k) => (k || grau ? [p] : [p, remendar(p)])), esq), serializar(embala(...r))];
  const junto = (nc, min, ...r) => { const l = calcar(...r); return serializar([{ ...reduzir(corpo, nc, oC(min, [C.interior])), ao: aoC }, ...(nc > 1000 ? veste(2) : []), ...rodas.flatMap((w, k) => l.map((p) => ({ ...p, d: w.c, s: k % 2 ? -1 : 1, k: w.r / rodas[0].r })))], esq); };
  const [c0, r0] = cfg.transito ? solto(cfg.tris, 0.2, 0, 900, 48, 3, 12, 28) : solto(cfg.tris, 0.2, 0, 2600, 72, 3, 16, 40), [c1, r1] = solto(7400, 1, 1, 500, 36, 2, 9, 20), c2 = junto(2300, 3, 70, 18, 1), c3 = junto(620, 8, 14, 10, 0), malhas = { c0, r0, c1, r1, c2, c3 };
  const meta = { compr: cfg.compr, larg: +(meiaL * 2).toFixed(3), alt: +alt.toFixed(3), esc: esq, rodas: rodas.map((r) => r.c.map((v) => +v.toFixed(3))), raio: rodas.map((r) => +r.r.toFixed(3)), largRoda: +rodas[0].l.toFixed(3), malhas: Object.fromEntries(Object.entries(malhas).map(([n, m]) => [n, m.cab])) };
  // onde nasce o facho de cada lado
  const luz = (cl, s1) => { const s = [0, 0, 0, 0]; for (let k = 0; k < corpo.idx.length; k += 3) { const i = corpo.idx[k]; if (corpo.cl[i] !== cl || corpo.pos[i * 3] < 0 || corpo.pos[i * 3 + 2] * s1 < cfg.compr * 0.3) continue; for (let e = 0; e < 3; e++) s[e] += corpo.pos[i * 3 + e]; s[3]++; } return s[3] ? s.slice(0, 3).map((v) => +(v / s[3]).toFixed(3)) : null; };
  Object.assign(meta, { farol: luz(C.farol, 1), lanterna: luz(C.lanterna, -1) });
  // nível 0 só baixa qdo o carro é do jogador (ou rival colado); o resto vai no pacote da rua
  const grava = (arq, it) => embalar(arq, { meta: Buffer.from(JSON.stringify(meta)), ...it });
  const pega = (ns) => Object.fromEntries(ns.flatMap((n) => [[`${n}v`, malhas[n].v], [`${n}i`, malhas[n].i]]));
  const k0 = grava(`${id}.bin`, pega(['c0', 'r0'])), k1 = grava(`${id}_rua.bin`, pega(['c1', 'r1', 'c2', 'c3']));
  console.log(id.padEnd(9), `${cfg.compr}×${(meiaL * 2).toFixed(2)}×${alt.toFixed(2)}`, 'rodas', rodas.map((r) => `${r.c.map((v) => v.toFixed(2))}|r${r.r.toFixed(3)}`).join(' '), 'tris', Object.values(malhas).map((m) => (m.cab[1] / 3) | 0).join(' '), `${k0}/${k1} KB`, 'farol', meta.farol, 'lant', meta.lanterna, 'classes', JSON.stringify(conta), `virados ${((aoC.virados ?? 0) * 100).toFixed(0)}%`, gira3, `${((performance.now() - t0) / 1000).toFixed(1)}s`);
}
fs.rmSync(tmp, { recursive: true });
// RNCWEB
