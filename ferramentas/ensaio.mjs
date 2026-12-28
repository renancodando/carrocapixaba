// Ensaio geral: roda as corridas sem tela, com a física e as ruas de verdade, e diz onde os pilotos entalam.
// node ferramentas/ensaio.mjs [ids] · CARRO=besouro N=4 VOLTAS=1 CHUVA=22 (mm/h, 22 é temporal)
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { abrir, alturas, BLOCO, ORIGEM } from '../fonte/mundo/formato.js';
import { montar } from '../fonte/mundo/montar.js';
import { pisoVia, vizinhas } from '../fonte/mundo/colisao.js';
import { alturaNoTriangulo } from '../fonte/mundo/malha_terreno.js';
import { Carro } from '../fonte/fisica/carro.js';
import { paredes, lataria, carros as bater } from '../fonte/fisica/batida.js';
import { Percurso } from '../fonte/jogo/percurso.js';
import { Piloto } from '../fonte/jogo/piloto.js';
import { CARROS } from '../fonte/carros/catalogo.js';
import { metaDe } from '../testes/ajuda.js';

const RAIZ = fileURLToPath(new URL('../', import.meta.url)), lidos = new Map();
const pegar = async (x, y) => { const k = `${x}_${y}`; if (!lidos.has(k)) { try { const b = abrir(new Uint8Array(gunzipSync(readFileSync(`${RAIZ}publico/mapa/b/${k}.bin`))).buffer); lidos.set(k, { ...b, alt: alturas(b.s) }); } catch { lidos.set(k, null); } } return lidos.get(k); };


/** O msm contrato do Mundo, só que sem placa de vídeo. */
export class MundoSeco {
  constructor() { this.b = new Map(); this.v = { y: 0 }; this.n = [0, 1, 0]; }
  async carregar(x, z) {
    const bx = Math.floor((x + ORIGEM[0]) / BLOCO), by = Math.floor((ORIGEM[1] - z) / BLOCO), k = `${bx}_${by}`;
    if (this.b.has(k)) return;
    this.b.set(k, null);
    const r = (await pegar(bx, by)) && await montar(bx, by, pegar, async () => null);
    if (r) this.b.set(k, { ...r, ox: bx * BLOCO - ORIGEM[0], oz: ORIGEM[1] - (by + 1) * BLOCO });
  }
  em(x, z) { return this.b.get(`${Math.floor((x + ORIGEM[0]) / BLOCO)}_${Math.floor((ORIGEM[1] - z) / BLOCO)}`) ?? null; }
  chao(x, z, teto, s) {
    const b = this.em(x, z), V = this.v;
    if (!b) return false;
    const lx = x - b.ox, lz = Math.min(z - b.oz, 1023.999), n = this.n, y = alturaNoTriangulo(b.alt, b.err, 0.1, lx, lz, n);
    Object.assign(s, { y, nx: n[0], ny: n[1], nz: n[2], tipo: 255, piso: b.piso[(lz >> 3) * 128 + (lx >> 3)] });
    if (pisoVia(b.chao, lx, lz, teto, V) && (V.y > y - 0.05 || y > teto)) Object.assign(s, V);
    return true;
  }
  paredes(x, z, raio, fn, fnT) {
    const vistos = new Set();
    for (const [dx, dz] of [[0, 0], [raio, 0], [-raio, 0], [0, raio], [0, -raio]]) {
      const b = this.em(x + dx, z + dz);
      if (!b || vistos.has(b)) continue;
      vistos.add(b);
      vizinhas(b.muro, x - b.ox, z - b.oz, raio, (ax, az, bx, bz, y0, y1) => fn(ax + b.ox, az + b.oz, bx + b.ox, bz + b.oz, y0, y1), (tx, tz, r) => fnT(tx + b.ox, tz + b.oz, r));
    }
  }
}

export async function ensaiar(id, { carro = 'besouro', n = 4, voltas = 1, ritmo = 0.94, limite = 2400, chuva = 0, diz = null, olho = null } = {}) {
  const P = new Percurso(JSON.parse(readFileSync(`${RAIZ}publico/mapa/corridas/${id}.json`))), mundo = new MundoSeco(), t0 = performance.now(), O = {}, S = {}, molhado = Math.min(1, chuva * 2), poca = Math.min(1, chuva / 7);
  for (let i = 0; i < P.n; i++) for (const [a, b] of [[0, 0], [60, 60], [-60, 60], [60, -60], [-60, -60]]) await mundo.carregar(P.x[i] + a, P.z[i] + b);
  const monta = performance.now() - t0, jogo = { mundo, outros: [], modo: { correndo: true }, amb: { clima: { molhado, poca } }, todos() { return this.outros; } }, ar = { molhado, poca, rho: 1.18, vento: [0, 0], mar: 0 };
  const pil = Array.from({ length: n }, (_, k) => {
    const c = new Carro(CARROS[carro], metaDe(carro)), s = (P.fechado ? 0 : 40) - 5 - k * 5.2, lado = k % 2 ? -1.4 : 1.4;
    c.boneco = { m: carro, guardar() {} };
    P.em(s, lado, O);
    mundo.chao(O.x, O.z, O.y + 3, S);
    const g = Math.atan2(O.dx, O.dz);
    c.por(O.x, S.y + 0.02, O.z, [0, Math.sin(g / 2), 0, Math.cos(g / 2)]);
    jogo.outros.push(c);
    return c;
  }).map((c, k, l) => { jogo.jogador = l[0]; const s = (P.fechado ? P.L : 40) - 5 - k * 5.2, p = new Piloto(jogo, P, c, { ritmo: ritmo * (1.01 - k * 0.012), s, lado: 0, nome: `${k}` }); p.volta = P.fechado ? -1 : 0; return p; });
  const alvo = P.fechado ? voltas * P.L : P.L - Math.min(230, P.L * 0.06), entalos = new Map(), DT = 1 / 120;
  let t = 0, fila = n;
  for (; t < limite && fila; t += DT) {
    for (const p of pil) {
      if (p.fim) continue;
      const c = p.carro, antes = (p.vezes ?? 0);
      p.passo(DT); c.passo(DT, mundo, ar); paredes(c, mundo); lataria(c, mundo);
      for (const e of c.eventos) if (e.t === 'batida' && e.f > 2.5) (p.pancadas ??= []).push([Math.round(p.s), +e.f.toFixed(1), typeof e.com === 'string' ? e.com : 'carro']);
      c.eventos.length = 0;
      if (p.re > 0 && !p.eraRe) { const k = Math.round(p.s / 10) * 10; entalos.set(k, (entalos.get(k) ?? 0) + 1); }
      p.eraRe = p.re > 0;
      if (!p.fim && p.total >= alvo) { p.fim = t; fila--; }
    }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) bater(pil[i].carro, pil[j].carro);
    olho?.(t, pil, mundo);
    if (diz && Math.floor(t / 10) !== Math.floor((t - DT) / 10)) diz(t, pil);
  }
  const perfil = P.perfil(CARROS[carro], { molhado, poca, ritmo });
  let ideal = 0;
  for (let i = 1; i < P.n; i++) ideal += (P.s[i] - P.s[i - 1]) / Math.max(1, (perfil[i] + perfil[i - 1]) / 2);
  return { id, km: +(alvo / 1000).toFixed(2), monta: Math.round(monta), blocos: mundo.b.size, ideal: Math.round(ideal * (P.fechado ? voltas : 1)), tempos: pil.map((p) => (p.fim ? +p.fim.toFixed(1) : `parou em ${Math.round(p.total)}`)), entalos: [...entalos].sort((a, b) => b[1] - a[1]).slice(0, 8), quebrou: pil.reduce((t, p) => t + (p.carro.quebrou ?? 0), 0), pancadas: pil.flatMap((p) => p.pancadas ?? []).length, onde: pil.flatMap((p) => p.pancadas ?? []).slice(0, 12), roda: Math.round((performance.now() - t0 - monta) / 1000) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const todas = JSON.parse(readFileSync(`${RAIZ}publico/mapa/corridas.json`)).corridas.map((c) => c.id), ids = process.argv.slice(2).length ? process.argv.slice(2) : todas;
  for (const id of ids) console.log(JSON.stringify(await ensaiar(id, { carro: process.env.CARRO, n: +(process.env.N ?? 4), voltas: +(process.env.VOLTAS ?? 1), limite: +(process.env.LIMITE ?? 2400), chuva: +(process.env.CHUVA ?? 0) })));
}
// RNCWEB
