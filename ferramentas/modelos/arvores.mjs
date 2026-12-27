// Pega árvore CC0 de 2 milhões de triângulos e devolve os ramalhetes assados das folhas de verdade; o galho o jogo monta na hora.
// Cada espécie sai com a cor e com um segundo webp cinza de 4 quadrantes: normal x, normal y, sombra entre as folhas e o que é folha.
// uso: node arvores.mjs <pasta com os gltf do Poly Haven> <pasta de saída>   (precisa de python3 com Pillow pra ler/gravar imagem)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { lerGltf, caixa } from './gltf.mjs';
import { sorteador } from '../../fonte/base/matematica.js';

const ESPECIES = [
  { nome: 'castanheira', arq: 'tree_small_02', folha: 1, galhos: [0], tronco: 2, grupos: 26, cartas: 170, raio: 0.52, alt: 7.2 },
  { nome: 'oiti', arq: 'island_tree_01', folha: 1, galhos: [2], tronco: 0, grupos: 30, cartas: 190, raio: 0.6, alt: 8.5 },
];
const CEL = 512, SUPER = 2, G = CEL * SUPER;
const [, , origem, saida] = process.argv;
const PY = process.env.PYTHON ?? 'python3';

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

/** Rasteriza triângulos numa célula: cor, normal e altura de cada pixel. eixo: 0 = olhando de +z, 1 = de +x */
function desenhar(lista, centro, meio, eixo) {
  const cor = new Float32Array(G * G * 3), nor = new Float32Array(G * G * 2), eh = new Uint8Array(G * G), z = new Float32Array(G * G).fill(-1e9);
  const E = eixo ? [2, 1, 0] : [0, 1, 2], sg = eixo ? -1 : 1;
  for (const { p, tris, tex, folha } of lista) for (const t of tris) {
    const X = [], Y = [], Z = [];
    for (let k = 0; k < 3; k++) { const o = p.idx[t * 3 + k] * 3; X.push(((sg * (p.pos[o + E[0]] - centro[E[0]])) / meio[E[0]] * 0.5 + 0.5) * G); Y.push((0.5 - ((p.pos[o + E[1]] - centro[E[1]]) / meio[E[1]]) * 0.5) * G); Z.push(p.pos[o + E[2]]); }
    const x0 = Math.max(0, Math.floor(Math.min(...X))), x1 = Math.min(G - 1, Math.ceil(Math.max(...X))), y0 = Math.max(0, Math.floor(Math.min(...Y))), y1 = Math.min(G - 1, Math.ceil(Math.max(...Y)));
    const d = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]);
    if (Math.abs(d) < 1e-9) continue;
    const I = [p.idx[t * 3], p.idx[t * 3 + 1], p.idx[t * 3 + 2]];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const b = ((x + 0.5 - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (y + 0.5 - Y[0])) / d, c = ((X[1] - X[0]) * (y + 0.5 - Y[0]) - (x + 0.5 - X[0]) * (Y[1] - Y[0])) / d, a = 1 - b - c;
      if (a < -1e-3 || b < -1e-3 || c < -1e-3) continue;
      const q = a * Z[0] + b * Z[1] + c * Z[2], o = y * G + x;
      if (q <= z[o]) continue;
      const s = tex(a * p.uv[I[0] * 2] + b * p.uv[I[1] * 2] + c * p.uv[I[2] * 2], a * p.uv[I[0] * 2 + 1] + b * p.uv[I[1] * 2 + 1] + c * p.uv[I[2] * 2 + 1]);
      if (s[3] < 110) continue;
      z[o] = q;
      eh[o] = folha ? 1 : 0;
      const n = E.map((e) => a * p.nor[I[0] * 3 + e] + b * p.nor[I[1] * 3 + e] + c * p.nor[I[2] * 3 + e]), l = Math.hypot(...n) || 1, vira = n[2] < 0 ? -1 : 1;
      nor[o * 2] = (sg * n[0] * vira) / l;
      nor[o * 2 + 1] = (n[1] * vira) / l;
      for (let e = 0; e < 3; e++) cor[o * 3 + e] = (s[e] / 255) ** 2.2;
    }
  }
  const r = new Float32Array(CEL * CEL * 4), m = new Float32Array(CEL * CEL * 4), h = new Float32Array(CEL * CEL).fill(-1e9);
  for (let y = 0; y < CEL; y++) for (let x = 0; x < CEL; x++) {
    let n = 0, zs = 0, f = 0;
    const s = [0, 0, 0, 0, 0], o = y * CEL + x;
    for (let j = 0; j < SUPER; j++) for (let i = 0; i < SUPER; i++) { const q = (y * SUPER + j) * G + x * SUPER + i; if (z[q] < -1e8) continue; n++; zs += z[q]; f += eh[q]; for (let e = 0; e < 3; e++) s[e] += cor[q * 3 + e]; s[3] += nor[q * 2]; s[4] += nor[q * 2 + 1]; }
    r[o * 4 + 3] = n / (SUPER * SUPER);
    if (!n) continue;
    h[o] = zs / n;
    for (let e = 0; e < 3; e++) r[o * 4 + e] = s[e] / n;
    m[o * 4] = (s[3] / n) * 0.5 + 0.5; m[o * 4 + 1] = (s[4] / n) * 0.5 + 0.5; m[o * 4 + 3] = f / n;
  }
  // quanto a folha da frente tapa a de trás: é o que dá volume no ramalhete
  const px = (2 * meio[0]) / CEL, raios = [[5, 0.45], [16, 0.35], [44, 0.2]];
  for (let y = 0; y < CEL; y++) for (let x = 0; x < CEL; x++) {
    const o = y * CEL + x;
    if (h[o] < -1e8) continue;
    let tapa = 0;
    for (const [R, peso] of raios) {
      let t = 0;
      for (let k = 0; k < 12; k++) {
        const g = (k / 12) * 6.2832 + R + (x * 7 + y * 13) * 0.61, i = Math.round(x + Math.cos(g) * R), j = Math.round(y + Math.sin(g) * R);
        if (i < 0 || j < 0 || i >= CEL || j >= CEL || h[j * CEL + i] < -1e8) continue;
        t += Math.min(Math.max((h[j * CEL + i] - h[o]) / (R * px) - 0.12, 0), 1.4) / 1.4;
      }
      tapa += (t / 12) * peso;
    }
    m[o * 4 + 2] = Math.exp(-tapa * 3.2);
  }
  return [r, m];
}

/** Espalha a cor pra fora do recorte, senão o mip traz halo preto. */
function sangrar(a, L) {
  const m = [0, 0, 0, 0];
  for (let i = 0; i < L * L; i++) if (a[i * 4 + 3] > 0.3) { m[0] += a[i * 4]; m[1] += a[i * 4 + 1]; m[2] += a[i * 4 + 2]; m[3]++; }
  let feito = Uint8Array.from({ length: L * L }, (_, i) => (a[i * 4 + 3] > 0.05 ? 1 : 0));
  for (let v = 0; v < 12; v++) {
    const novo = feito.slice();
    for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) {
      const o = y * L + x;
      if (feito[o]) continue;
      const s = [0, 0, 0];
      let n = 0;
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const p = x + i, q = y + j; if (p < 0 || q < 0 || p >= L || q >= L || !feito[q * L + p]) continue; n++; for (let e = 0; e < 3; e++) s[e] += a[(q * L + p) * 4 + e]; }
      if (n) { for (let e = 0; e < 3; e++) a[o * 4 + e] = s[e] / n; novo[o] = 1; }
    }
    feito = novo;
  }
  for (let i = 0; i < L * L; i++) if (!feito[i]) for (let e = 0; e < 3; e++) a[i * 4 + e] = m[e] / Math.max(m[3], 1);
}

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
  const atlas = new Float32Array(1024 * 1024 * 4), jeito = new Float32Array(1024 * 1024 * 4);
  mod.forEach((i, cel) => {
    const c = cartas[i], bola = (p, R) => { const l = []; for (let t = 0; t < p.idx.length / 3; t++) { const o = p.idx[t * 3] * 3; if (dist2(c, p.pos[o], p.pos[o + 1], p.pos[o + 2]) < R * R) l.push(t); } return l; };
    const [im, je] = desenhar([{ p: folha, tris: bola(folha, esp.raio * 0.9), tex: texF, folha: true }, ...galhos.map((p, k) => ({ p, tris: bola(p, esp.raio * 0.75), tex: texG[k] }))], c, [esp.raio, esp.raio, esp.raio], cel & 1);
    // a máscara de folha pega carona no 4º canal, então sangra as duas com o mesmo recorte
    const so = je.slice();
    for (let i = 0; i < CEL * CEL; i++) so[i * 4 + 3] = im[i * 4 + 3];
    sangrar(im, CEL);
    sangrar(so, CEL);
    const ox = (cel % 2) * CEL, oy = Math.floor(cel / 2) * CEL;
    for (let y = 0; y < CEL; y++) atlas.set(im.subarray(y * CEL * 4, (y + 1) * CEL * 4), ((oy + y) * 1024 + ox) * 4);
    for (let y = 0; y < CEL; y++) for (let x = 0; x < CEL; x++) { const o = (y * CEL + x) * 4, q = ((oy + y) * 1024 + ox + x) * 4; for (let e = 0; e < 3; e++) jeito[q + e] = so[o + e]; jeito[q + 3] = im[o + 3] > 0.05 ? je[o + 3] : 1; }
  });
  const px = Buffer.alloc(1024 * 1024 * 4);
  for (let i = 0; i < 1024 * 1024; i++) { for (let e = 0; e < 3; e++) px[i * 4 + e] = Math.round(Math.min(atlas[i * 4 + e], 1) ** (1 / 2.2) * 255); px[i * 4 + 3] = Math.round(atlas[i * 4 + 3] * 255); }
  fs.writeFileSync(path.join(saida, `${esp.nome}.rgba`), px);
  execFileSync(PY, ['-I', '-c', 'import sys;from PIL import Image;im=Image.frombytes("RGBA",(1024,1024),open(sys.argv[1],"rb").read());im.save(sys.argv[2],"WEBP",quality=58,alpha_quality=60,method=6,exact=True);im.save(sys.argv[2]+".png")', path.join(saida, `${esp.nome}.rgba`), path.join(saida, `${esp.nome}.webp`)]);
  // normal em webp colorido perde metade da resolução no croma: vai em cinza, um canal por quadrante
  const cz = Buffer.alloc(1024 * 1024);
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) for (let e = 0; e < 4; e++) { let s = 0; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) s += jeito[((y * 2 + j) * 1024 + x * 2 + i) * 4 + e]; cz[(y + (e >> 1) * 512) * 1024 + x + (e & 1) * 512] = Math.round(Math.min(Math.max(s / 4, 0), 1) * 255); }
  fs.writeFileSync(path.join(saida, `${esp.nome}.rgba`), cz);
  execFileSync(PY, ['-I', '-c', 'import sys;from PIL import Image;im=Image.frombytes("L",(1024,1024),open(sys.argv[1],"rb").read());im.convert("RGB").save(sys.argv[2],"WEBP",quality=62,method=6);im.save(sys.argv[2]+".png")', path.join(saida, `${esp.nome}.rgba`), path.join(saida, `${esp.nome}_n.webp`)]);
  fs.unlinkSync(path.join(saida, `${esp.nome}.rgba`));
  // cor média da casca
  const casca = [tx(esp.tronco)].map((f) => { const s = [0, 0, 0]; for (let i = 0; i < 900; i++) { const c = f((i % 30) / 30, Math.floor(i / 30) / 30); for (let e = 0; e < 3; e++) s[e] += (c[e] / 255) ** 2.2 / 900; } return s; })[0];
  const arr = (c) => c.map((v) => +(v * esc).toFixed(2));
  fs.writeFileSync(path.join(saida, `${esp.nome}.json`), JSON.stringify({ casca, raio: +(esp.raio * esc).toFixed(2), ramos: C.map(arr), cartas: cartas.filter((_, i) => cheia[i] > 24000 / esp.cartas * 0.45).map(arr) }));
  console.log(esp.nome, 'escala', esc.toFixed(2), 'webp', fs.statSync(path.join(saida, `${esp.nome}.webp`)).size >> 10, '+', fs.statSync(path.join(saida, `${esp.nome}_n.webp`)).size >> 10, 'KB json', fs.statSync(path.join(saida, `${esp.nome}.json`)).size >> 10, 'KB');
}
// RNCWEB
