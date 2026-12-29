import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { abrir, alturas, relevoLonge } from '../fonte/mundo/formato.js';
import { esculpir, inventar, VOLTA, REGIAO } from '../fonte/mundo/anel.js';
import { interditar, FECHO } from '../fonte/mundo/interdicao.js';

const PASTA = new URL('../publico/mapa/', import.meta.url), N = 129, POR = REGIAO / 1024, comRelevo = new Set(JSON.parse(readFileSync(new URL('longe/regioes.json', PASTA))));
const nomes = readdirSync(new URL('b/', PASTA)).map((f) => f.slice(0, -4)), tem = new Set(nomes), lidos = new Map(), regioes = new Map();
const ler = (x, y) => {
  const k = `${x}_${y}`;
  if (!tem.has(k)) return null;
  if (!lidos.has(k)) { const b = abrir(new Uint8Array(gunzipSync(readFileSync(new URL(`b/${k}.bin`, PASTA)))).buffer); lidos.set(k, { ...b, alt: alturas(b.s) }); }
  return lidos.get(k);
};
const regiao = (x, y) => {
  const k = `${x}_${y}`;
  if (!comRelevo.has(k)) return null; // mar aberto
  if (!regioes.has(k)) { const { z, c } = relevoLonge(new Uint8Array(gunzipSync(readFileSync(new URL(`longe/${k}.bin`, PASTA))))); regioes.set(k, { c, ...esculpir((i) => z[i], (i) => c[i]) }); }
  return regioes.get(k);
};
const criar = (x, y) => { const r = regiao(Math.floor(x / POR), Math.floor(y / POR)); return r && inventar(x, y, r, 8, VOLTA.map(([i, j]) => ler(x + i, y + j))); };
/** Maior degrau entre dois blocos colados, só do que aparece fora d'água. RNCWEB */
const degrau = (a, b, dx) => { let m = 0; for (let k = 0; k < N; k++) { const u = dx ? a[k * N + 128] : a[128 * N + k], v = dx ? b[k * N] : b[k]; if (Math.max(u, v) > -1) m = Math.max(m, Math.abs(u - v)); } return m; };

test('bloco de verdade casa com o vizinho, principalmente na emenda das regiões de 4 km', () => {
  let n = 0;
  for (const k of nomes) {
    const [x, y] = k.split('_').map(Number);
    if ((x * 7 + y * 3) % 5) continue;
    for (const [dx, dy] of [[1, 0], [0, -1]]) {
      if ((dx ? x + 1 : y) % 4) continue;
      const a = ler(x, y), b = ler(x + dx, y + dy);
      if (!b) continue;
      n++;
      assert.ok(degrau(a.alt, b.alt, dx) < 0.15, `${k} faz degrau com ${x + dx}_${y + dy}`);
    }
  }
  assert.ok(n > 100, `só conferiu ${n}`);
});

test('o quilômetro inventado encosta no mapa e nele msm sem abrir fresta', () => {
  const borda = new Set();
  for (const k of nomes) { const [x, y] = k.split('_').map(Number); for (const [i, j] of VOLTA) if (!tem.has(`${x + i}_${y + j}`)) borda.add(`${x + i}_${y + j}`); }
  let n = 0;
  for (const k of [...borda].sort().filter((_, i) => i % 23 === 0)) {
    const [x, y] = k.split('_').map(Number), a = criar(x, y);
    if (!a) continue;
    for (const [dx, dy] of [[1, 0], [0, -1], [-1, 0], [0, 1]]) {
      const real = ler(x + dx, y + dy), b = real ?? (borda.has(`${x + dx}_${y + dy}`) ? criar(x + dx, y + dy) : null);
      if (!b) continue;
      n++;
      const d = dx + -dy > 0 ? degrau(a.alt, b.alt, dx) : degrau(b.alt, a.alt, dx);
      assert.ok(d < 0.03, `${k} abre ${d.toFixed(2)} m pro lado ${dx},${dy}`);
    }
  }
  assert.ok(n > 60, `só conferiu ${n}`);
});

test('rua que sai do mapa fecha logo dps da divisa, e a que tem saída fica aberta', () => {
  const via = (piso, a = 1, b = 2) => ({ p: Float32Array.of(900, 500, 1100, 500, 1240, 500), c: Float32Array.of(0, 200, 340), z: new Float32Array(3), L: 340, a, b, meia: 3.5, piso });
  const plano = { em: () => 7 }, real = (x) => x < 1024;
  const asfalto = via(0), f = interditar([asfalto], plano, real, () => false);
  assert.ok(asfalto.fecha.b > 124 && asfalto.fecha.b < 160, `fechou em ${asfalto.fecha.b}`);
  assert.equal(asfalto.fecha.a, undefined);
  const pecas = []; for (let i = 0; i < f.fecho.length; i += 6) pecas.push(FECHO[f.fecho[i]]);
  assert.ok(pecas.filter((p) => p === 'jersey').length * 2 > asfalto.meia * 2 && pecas.includes('aviso'));
  assert.ok(Math.hypot(f.muros[2] - f.muros[0], f.muros[3] - f.muros[1]) > asfalto.meia * 2, 'dá pra passar do lado da barreira');
  const terra = via(5); interditar([terra], plano, real, () => false);
  assert.ok(terra.fecha.b);
  const livre = via(0); interditar([livre], plano, real, () => true);
  assert.equal(livre.fecha, undefined);
});
