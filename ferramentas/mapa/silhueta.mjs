// Silhueta das cidades: todo prédio de 16 m pra cima vira uma caixa de 11 bytes, já na cor que ele tem de perto.
// node ferramentas/mapa/silhueta.mjs → publico/mapa/silhueta.bin e a lista de regiões do relevo de longe
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { abrir, alturas, predios, BLOCO } from '../../fonte/mundo/formato.js';
import { montar } from '../../fonte/mundo/montar.js';
import { olheiro } from '../../fonte/mundo/malha_predios.js';

const MAPA = fileURLToPath(new URL('../../publico/mapa/', import.meta.url)), REGIAO = 16384, MIN = 16;

if (isMainThread) {
  const fila = readdirSync(`${MAPA}b`).map((f) => f.replace('.bin', '')), n = cpus().length, tudo = (await Promise.all(Array.from({ length: n }, (_, k) => new Promise((fim, erro) => new Worker(new URL(import.meta.url), { workerData: fila.filter((_, i) => i % n === k) }).on('message', fim).on('error', erro))))).flat();
  const caixas = new Map();
  for (const p of tudo) { const tx = Math.floor(p.e / REGIAO), ty = Math.floor(p.n / REGIAO), k = `${tx}_${ty}`; if (!caixas.has(k)) caixas.set(k, { tx, ty, l: [] }); caixas.get(k).l.push(p); }
  const pedacos = [], cab = new Uint16Array(1 + caixas.size * 3);
  cab[0] = caixas.size;
  let i = 1;
  for (const { tx, ty, l } of [...caixas.values()].sort((a, b) => a.ty - b.ty || a.tx - b.tx)) {
    l.sort((a, b) => a.e - b.e || a.n - b.n);
    cab.set([tx, ty, l.length], i); i += 3;
    const N = l.length, u16 = (f) => { const u = new Uint8Array(N * 2); l.forEach((p, k) => { const v = Math.min(65535, Math.max(0, Math.round(f(p)))); u[k] = v & 255; u[N + k] = v >> 8; }); return u; }, u8 = (f) => Uint8Array.from(l, (p) => Math.min(255, Math.max(0, Math.round(f(p)))));
    pedacos.push(u16((p) => (p.e - tx * REGIAO) * 4), u16((p) => (p.n - ty * REGIAO) * 4), u8((p) => p.y * 2), u8((p) => p.h * 2), u8((p) => p.a * 4), u8((p) => p.l * 4), u8((p) => ((((p.g % Math.PI) + Math.PI) % Math.PI) / Math.PI) * 256 % 256), u16((p) => ((p.cor[0] >> 3) << 11) | ((p.cor[1] >> 2) << 5) | (p.cor[2] >> 3)));
  }
  const z = gzipSync(Buffer.concat([Buffer.from(cab.buffer), ...pedacos.map((p) => Buffer.from(p))]), { level: 9 });
  writeFileSync(`${MAPA}silhueta.bin`, z);
  writeFileSync(`${MAPA}longe/regioes.json`, JSON.stringify(readdirSync(`${MAPA}longe`).filter((f) => f.endsWith('.bin')).map((f) => f.slice(0, -4))));
  console.log(tudo.length, 'prédios em', caixas.size, 'regiões,', Math.round(z.length / 1024), 'KB');
} else {
  const lidos = new Map(), saida = [];
  const pegar = async (x, y) => { const k = `${x}_${y}`; if (!lidos.has(k)) { if (lidos.size > 60) lidos.clear(); try { const b = abrir(new Uint8Array(gunzipSync(readFileSync(`${MAPA}b/${k}.bin`))).buffer); lidos.set(k, { ...b, alt: alturas(b.s) }); } catch { lidos.set(k, null); } } return lidos.get(k); };
  for (const k of workerData) {
    const [bx, by] = k.split('_').map(Number), b = await pegar(bx, by);
    if (!b?.s.ph || !predios(b.s).alt.some((h) => h / 2 >= MIN - 2)) continue;
    olheiro.predio = (o, y, h, cor) => { if (o && h >= MIN && o.cx > 0 && o.cx < BLOCO && o.cz > 0 && o.cz < BLOCO) saida.push({ e: bx * BLOCO + o.cx, n: (by + 1) * BLOCO - o.cz, y, h, a: o.a, l: o.l, g: Math.atan2(o.az, o.ax), cor }); };
    await montar(bx, by, pegar, async () => null);
    olheiro.predio = null;
  }
  parentPort.postMessage(saida);
}
// RNCWEB
