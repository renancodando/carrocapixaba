// Leva cada carro pra pista plana e anota 0 a 100, máxima e freada. É daqui que sai o número da garagem, não do folheto.
import { readFileSync, writeFileSync } from 'node:fs';
import { CARROS } from '../fonte/carros/catalogo.js';
import { Carro, PASSO } from '../fonte/fisica/carro.js';
import { pista, metaDe } from '../testes/ajuda.js';

const arq = new URL('../fonte/carros/catalogo.js', import.meta.url).pathname;
let fonte = readFileSync(arq, 'utf8');
for (const [id, f] of Object.entries(CARROS)) {
  const c = new Carro(f, metaDe(id)), mundo = pista(), ar = { molhado: 0, rho: 1.18, vento: [0, 0], mar: -99 };
  Object.assign(c.ajudas, { abs: true, tcs: true, esc: true, cambio: true, direcao: 1 });
  c.por(0, 0.01, 0, [0, 0, 0, 1], 0);
  const anda = (seg, cmd, fim) => { const n = seg / PASSO; for (let i = 0; i < n; i++) { Object.assign(c.cmd, cmd); c.passo(PASSO, mundo, ar); c.eventos.length = 0; if (fim?.(i * PASSO)) return i * PASSO; } return seg; };
  anda(1, { acel: 0, freio: 1, est: 0, mao: 0 });
  const cem = anda(60, { acel: 1, freio: 0, est: 0 }, () => c.vlong * 3.6 >= 100);
  let ant = 0, t = 0;
  while (t < 90) { anda(3, { acel: 1, freio: 0, est: 0 }); t += 3; if (c.vlong - ant < 0.04) break; ant = c.vlong; }
  const max = c.vlong * 3.6;
  anda(120, { acel: 0, freio: 0.5, est: 0 }, () => c.vlong * 3.6 <= 100);
  const z0 = c.p[2];
  anda(20, { acel: 0, freio: 1, est: 0 }, () => c.vlong < 0.3);
  const m = `medido: [${cem.toFixed(1)}, ${Math.round(max)}, ${(c.p[2] - z0).toFixed(0)}]`;
  console.log(id.padEnd(10), m);
  fonte = fonte.replace(new RegExp(`(\\n  ${id}: \\{\\n    nome: [^\\n]*?som: '\\w+',)( medido: \\[[^\\]]*\\],)?`), `$1 ${m},`);
}
writeFileSync(arq, fonte);
// RNCWEB
