// Leva cada carro pra pista plana e anota 0 a 100, máxima e freada. É daqui que sai o número da garagem, não do folheto.
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { CARROS, fichaDe } from '../fonte/carros/catalogo.js';
import { Carro, PASSO } from '../fonte/fisica/carro.js';
import { pista, metaDe } from '../testes/ajuda.js';

function medir(id) {
  const c = new Carro(fichaDe(id), metaDe(id)), mundo = pista(), ar = { molhado: 0, rho: 1.18, vento: [0, 0], mar: -99 };
  Object.assign(c.ajudas, { abs: true, tcs: true, esc: true, cambio: true, direcao: 1 });
  c.por(0, 0.01, 0, [0, 0, 0, 1], 0);
  const anda = (seg, cmd, fim) => { const n = seg / PASSO; for (let i = 0; i < n; i++) { Object.assign(c.cmd, cmd); c.passo(PASSO, mundo, ar); c.eventos.length = 0; if (fim?.(i * PASSO)) return i * PASSO; } return seg; };
  anda(1, { acel: 0, freio: 1, est: 0, mao: 0 });
  const cem = anda(60, { acel: 1, freio: 0, est: 0 }, () => c.vlong * 3.6 >= 100);
  let ant = 0, t = 0;
  while (t < 90) { anda(3, { acel: 1, freio: 0, est: 0 }); t += 3; if (c.vlong - ant < 0.04) break; ant = c.vlong; }
  const max = c.vlong * 3.6;
  // freada de revista é com freio frio, então ele não vem quente da máxima
  c.por(0, 0.01, 0, [0, 0, 0, 1], 100 / 3.6);
  c.zerar?.();
  anda(0.4, { acel: 0.2, freio: 0, est: 0 });
  const z0 = c.p[2], v0 = c.vlong;
  anda(20, { acel: 0, freio: 1, est: 0 }, () => c.vlong < 0.3);
  return `medido: [${cem.toFixed(1)}, ${Math.round(max)}, ${((c.p[2] - z0) * (100 / 3.6 / v0) ** 2).toFixed(0)}]`;
}

if (!isMainThread) parentPort.on('message', (id) => parentPort.postMessage([id, medir(id)]));
else {
  const arq = new URL('../fonte/carros/catalogo.js', import.meta.url).pathname, fila = Object.keys(CARROS), r = {};
  await Promise.all(Array.from({ length: Math.min(cpus().length, fila.length) }, () => new Promise((fim, erro) => {
    const w = new Worker(new URL(import.meta.url)), dá = () => { const id = fila.shift(); if (id) w.postMessage(id); else { w.terminate(); fim(); } };
    w.on('message', ([id, m]) => { r[id] = m; console.log(id.padEnd(10), m); dá(); }).on('error', erro);
    dá();
  })));
  let fonte = readFileSync(arq, 'utf8');
  for (const [id, m] of Object.entries(r)) fonte = fonte.replace(new RegExp(`(\\n  ${id}: \\{\\n    nome: [^\\n]*?som: '\\w+',)( medido: \\[[^\\]]*\\],)?`), `$1 ${m},`);
  writeFileSync(arq, fonte);
}
// RNCWEB
