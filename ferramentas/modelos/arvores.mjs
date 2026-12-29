// Pega árvore CC0 de 2 milhões de triângulos e devolve os ramalhetes assados das folhas de verdade; o galho o jogo monta na hora.
// Só o oiti sai daqui: castanheira, casuarina, eucalipto e flamboyant ninguém escaneou de graça, então nascem no ramos.mjs.
// Cada espécie sai com a cor e com um segundo webp cinza de 4 quadrantes: normal x, normal y, sombra entre as folhas e o que é folha.
// uso: node arvores.mjs <pasta com os gltf do Poly Haven> <pasta de saída>   (precisa de python3 com Pillow pra ler/gravar imagem)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { lerGltf, caixa } from './gltf.mjs';
import { sorteador } from '../../fonte/base/matematica.js';
import { desenhar, montar, PY } from './fotografar.mjs';

const ESPECIES = [
  { nome: 'oiti', arq: 'island_tree_01', folha: 1, galhos: [2], tronco: 0, grupos: 30, cartas: 190, raio: 0.6, alt: 8.5 },
];
const [, , origem, saida] = process.argv;

const LER = `import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert("RGBA").resize((1024, 1024))
if len(sys.argv) > 2: im.putalpha(Image.open(sys.argv[2]).convert("L").resize((1024, 1024)))
sys.stdout.buffer.write(im.tobytes())`;
function imagem(arq, alfa) {
  const b = execFileSync(PY, ['-I', '-c', LER, arq, ...(alfa ? [alfa] : [])], { maxBuffer: 1 << 26 });
  return (u, v) => { const x = Math.min(1023, Math.floor((u - Math.floor(u)) * 1024)), y = Math.min(1023, Math.floor((v - Math.floor(v)) * 1024)), o = (y * 1024 + x) * 4; return [b[o], b[o + 1], b[o + 2], b[o + 3]]; };
}

function kmeans(pts, k, rnd) {
  const n = pts.length / 3, c = [];
  for (let i = 0; i < k; i++) { // espalha as sementes, senão junta tudo no mesmo canto
    let m = 0, dm = -1;
    for (let t = 0; t < 40; t++) { const q = Math.floor(rnd() * n) * 3; let d = 1e9; for (const o of c) d = Math.min(d, (pts[q] - o[0]) ** 2 + (pts[q + 1] - o[1]) ** 2 + (pts[q + 2] - o[2]) ** 2); if (d > dm) { dm = d; m = q; } }
    c.push([pts[m], pts[m + 1], pts[m + 2]]);
  }
  for (let v = 0; v < 14; v++) {
    const s = c.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) { const q = i * 3, m = perto(c, pts[q], pts[q + 1], pts[q + 2]); s[m][0] += pts[q]; s[m][1] += pts[q + 1]; s[m][2] += pts[q + 2]; s[m][3]++; }
    s.forEach((q, i) => { if (q[3]) c[i] = [q[0] / q[3], q[1] / q[3], q[2] / q[3]]; });
  }
  return c;
}
const perto = (c, x, y, z) => { let m = 0, dm = 1e9; for (let i = 0; i < c.length; i++) { const d = (x - c[i][0]) ** 2 + (y - c[i][1]) ** 2 + (z - c[i][2]) ** 2; if (d < dm) { dm = d; m = i; } } return m; };

fs.mkdirSync(saida, { recursive: true });
for (const esp of ESPECIES) {
  const g = lerGltf(path.join(origem, esp.arq, `${esp.arq}.gltf`)), cx = caixa(g.partes), esc = esp.alt / (cx[4] - Math.max(cx[1], 0)), rnd = sorteador(77);
  const porMat = (m) => g.partes.find((p) => p.material === m), folha = porMat(esp.folha), galhos = esp.galhos.map(porMat);
  const tx = (m, alfa) => imagem(path.join(origem, esp.arq, g.json.images[g.imagemDe(g.materiais[m].pbrMetallicRoughness.baseColorTexture.index)].uri), alfa && path.join(origem, esp.arq, 'alfa.png'));
  const texF = tx(esp.folha, true), texG = galhos.map((_, i) => tx(esp.galhos[i]));
  const nT = folha.idx.length / 3, cen = new Float32Array(nT * 3);
  for (let t = 0; t < nT; t++) for (let k = 0; k < 3; k++) for (let e = 0; e < 3; e++) cen[t * 3 + e] += folha.pos[folha.idx[t * 3 + k] * 3 + e] / 3;
  const am = new Float32Array(24000 * 3);
  for (let i = 0; i < 24000; i++) am.set(cen.subarray(Math.floor(rnd() * nT) * 3).subarray(0, 3), i * 3);
  const C = kmeans(am, esp.grupos, rnd), dist2 = (o, x, y, z) => (o[0] - x) ** 2 + (o[1] - y) ** 2 + (o[2] - z) ** 2;
  // espalha as cartas por cima das folhas de verdade, uma sempre longe da outra
  const cartas = [[am[0], am[1], am[2]]], longe = new Float32Array(24000).fill(1e9);
  while (cartas.length < esp.cartas) {
    const u = cartas[cartas.length - 1];
    let m = 0;
    for (let i = 0; i < 24000; i++) { longe[i] = Math.min(longe[i], dist2(u, am[i * 3], am[i * 3 + 1], am[i * 3 + 2])); if (longe[i] > longe[m]) m = i; }
    cartas.push([am[m * 3], am[m * 3 + 1], am[m * 3 + 2]]);
  }
  // 4 bolas de folha bem cheias e afastadas viram as fotos
  const cheia = cartas.map((c) => { let n = 0; for (let i = 0; i < 24000; i++) if (dist2(c, am[i * 3], am[i * 3 + 1], am[i * 3 + 2]) < esp.raio ** 2) n++; return n; });
  const mod = [];
  for (const i of cartas.map((_, i) => i).sort((a, b) => cheia[b] - cheia[a])) if (mod.length < 4 && mod.every((j) => dist2(cartas[i], ...cartas[j]) > esp.raio ** 2 * 1.6)) mod.push(i);
  montar(path.join(saida, esp.nome), mod.map((i, cel) => {
    const c = cartas[i], bola = (p, R) => { const l = []; for (let t = 0; t < p.idx.length / 3; t++) { const o = p.idx[t * 3] * 3; if (dist2(c, p.pos[o], p.pos[o + 1], p.pos[o + 2]) < R * R) l.push(t); } return l; };
    return desenhar([{ p: folha, tris: bola(folha, esp.raio * 0.9), tex: texF, folha: true }, ...galhos.map((p, k) => ({ p, tris: bola(p, esp.raio * 0.75), tex: texG[k] }))], c, [esp.raio, esp.raio, esp.raio], cel & 1);
  }));
  // cor média da casca
  const casca = [tx(esp.tronco)].map((f) => { const s = [0, 0, 0]; for (let i = 0; i < 900; i++) { const c = f((i % 30) / 30, Math.floor(i / 30) / 30); for (let e = 0; e < 3; e++) s[e] += (c[e] / 255) ** 2.2 / 900; } return s; })[0];
  const arr = (c) => c.map((v) => +(v * esc).toFixed(2));
  fs.writeFileSync(path.join(saida, `${esp.nome}.json`), JSON.stringify({ casca, raio: +(esp.raio * esc).toFixed(2), ramos: C.map(arr), cartas: cartas.filter((_, i) => cheia[i] > 24000 / esp.cartas * 0.45).map(arr) }));
  console.log(esp.nome, 'escala', esc.toFixed(2), 'webp', fs.statSync(path.join(saida, `${esp.nome}.webp`)).size >> 10, '+', fs.statSync(path.join(saida, `${esp.nome}_n.webp`)).size >> 10, 'KB json', fs.statSync(path.join(saida, `${esp.nome}.json`)).size >> 10, 'KB');
}
// RNCWEB
