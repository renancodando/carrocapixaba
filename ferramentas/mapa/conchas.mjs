// Esconde as 28 conchas: fim de rua que dá na praia, no costão ou no mirante. Uma por canto do litoral, mais em Piúma e na Grande Vitória.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { abrir, vias, alturas } from '../../fonte/mundo/formato.js';
import { deGeo } from '../../fonte/base/geo.js';

const RAIZ = new URL('../../publico/mapa/', import.meta.url).pathname;
// [lat, lon, dica, prefere: mar = perto da água, alto = lá em cima]
const PONTOS = [
  [-20.8425, -40.7265, 'Orla de Piúma', 'mar'], [-20.8475, -40.7365, 'Praia Acaiaca, em Piúma', 'mar'], [-20.8365, -40.7180, 'Beira do Rio Piúma', 'mar'], [-20.8560, -40.7480, 'Caminho do Aghá', 'mar'], [-20.8690, -40.7690, 'Pé do Monte Aghá', 'alto'],
  [-20.3255, -40.2745, 'Morro do Moreno', 'alto'], [-20.3303, -40.2872, 'Ladeira do Convento', 'alto'], [-20.3345, -40.2760, 'Praia da Costa', 'mar'], [-20.3627, -40.2990, 'Itapuã', 'mar'], [-20.3832, -40.3118, 'Itaparica', 'mar'], [-20.4450, -40.3370, 'Barra do Jucu', 'mar'],
  [-20.2980, -40.2900, 'Ilha do Frade', 'alto'], [-20.2736, -40.2795, 'Camburi', 'mar'], [-20.3205, -40.3380, 'Centro de Vitória', 'alto'], [-20.2660, -40.3010, 'Mata da Praia', 'alto'],
  [-20.1905, -40.1960, 'Manguinhos', 'mar'], [-20.1420, -40.1800, 'Jacaraípe', 'mar'], [-20.0600, -40.1935, 'Nova Almeida', 'mar'], [-19.9560, -40.1520, 'Santa Cruz', 'mar'], [-19.6480, -39.8330, 'Regência', 'mar'], [-18.7370, -39.7470, 'Guriri', 'mar'], [-18.4170, -39.7060, 'Itaúnas', 'mar'],
  [-20.6560, -40.4830, 'Praia do Morro', 'alto'], [-20.7380, -40.5400, 'Meaípe', 'mar'], [-20.8050, -40.6430, 'Anchieta', 'alto'], [-20.8330, -40.6960, 'Iriri', 'mar'], [-20.8920, -40.7750, 'Itaipava', 'mar'], [-21.0400, -40.8260, 'Marataízes', 'mar'],
];

const cache = new Map();
function bloco(bx, by) {
  const k = `${bx}_${by}`;
  if (!cache.has(k)) {
    const a = `${RAIZ}b/${k}.bin`;
    let b = null;
    if (existsSync(a)) { const u = gunzipSync(readFileSync(a)); b = abrir(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength)); Object.assign(b, { ox: bx * 1024 - 360000, oz: 7750000 - (by + 1) * 1024, v: vias(b), alt: alturas(b.s) }); }
    cache.set(k, b);
  }
  return cache.get(k);
}
const em = (x, z) => bloco(Math.floor((x + 360000) / 1024), Math.floor((7750000 - z) / 1024));
const piso = (x, z) => { const b = em(x, z); return b ? b.s.piso[Math.min(127, Math.floor((z - b.oz) / 8)) * 128 + Math.min(127, Math.floor((x - b.ox) / 8))] : 0; };
const alt = (x, z) => { const b = em(x, z); return b ? b.alt[Math.round((z - b.oz) / 8) * 129 + Math.round((x - b.ox) / 8)] : 0; };
const aguaPerto = (x, z) => { for (let r = 8; r <= 160; r += 8) for (let k = 0; k < 12; k++) if (piso(x + Math.cos(k / 1.91) * r, z + Math.sin(k / 1.91) * r) === 0) return r; return 200; };

const saida = [];
PONTOS.forEach(([la, lo, dica, quer], id) => {
  const [x0, z0] = deGeo(la, lo), grau = new Map(), pontas = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const b = em(x0 + i * 900, z0 + j * 900);
    if (!b || pontas.some((q) => q.b === b)) continue;
    for (const v of b.v) {
      if (v.classe > 5 || v.ponte || v.L < 18) continue;
      for (const f of [0, 1]) { const n = f ? v.b : v.a, k = f ? v.p.length - 2 : 0, w = f ? k - 2 : 2; grau.set(n, (grau.get(n) ?? 0) + 1); pontas.push({ b, n, x: v.p[k] + b.ox, z: v.p[k + 1] + b.oz, dx: v.p[k] - v.p[w], dz: v.p[k + 1] - v.p[w + 1], nome: v.nome }); }
    }
  }
  let melhor = null;
  for (const q of pontas) {
    const d = Math.hypot(q.x - x0, q.z - z0);
    if (d > 1300 || saida.some((s) => Math.hypot(s.x - q.x, s.z - q.z) < 350)) continue;
    const fim = grau.get(q.n) === 1 ? 0 : 260, nota = d * 0.35 + fim + (quer === 'mar' ? aguaPerto(q.x, q.z) * 3 : -alt(q.x, q.z) * 9);
    if (!melhor || nota < melhor.nota) melhor = { ...q, nota, d };
  }
  if (!melhor) { console.log('SEM LUGAR', dica); return; }
  const l = Math.hypot(melhor.dx, melhor.dz) || 1, x = melhor.x - (melhor.dx / l) * 2.5, z = melhor.z - (melhor.dz / l) * 2.5;
  saida.push({ id, x: Math.round(x * 10) / 10, y: Math.round(alt(x, z) * 10) / 10, z: Math.round(z * 10) / 10, dica });
  console.log(String(id).padStart(2), dica.padEnd(26), `${Math.round(melhor.d)} m`, melhor.nome || '(sem nome)', `alt ${alt(x, z).toFixed(0)}`, `água ${aguaPerto(x, z)}`);
});
writeFileSync(`${RAIZ}conchas.json`, JSON.stringify(saida));
console.log(saida.length, 'conchas');
// RNCWEB
