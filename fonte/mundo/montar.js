// Receita de bolo de um km²: relevo, rua, prédio, plantio, luz e colisão, tudo a partir do .bin.
import { vias, cruzamentos, guias, predios } from './formato.js';
import { Grade } from './grade.js';
import { erros, indices, verticesTerreno, NOS } from './malha_terreno.js';
import { malhaVias, detalhes, emVia } from './malha_vias.js';
import { malhaPredios, alturaVizinha } from './malha_predios.js';
import { plantar, postes, mapaLuz, mascaraRua } from './plantio.js';
import { gradeVias, gradeParedes } from './colisao.js';

const lazer = (b, nome, f) => (b[nome] ??= f(b)); // calcula na primeira vez que alguém pede

export const LIMITE = 0.1;
const REBAIXO = 0.24;

// um buffer só pra todas as ruas: transferir mil arrayzinhos do worker custa mais que montar a malha
function empacotarRede(nomes, vs) {
  const n = vs.reduce((t, v) => t + v.c.length, 0), pts = new Float32Array(n * 4);
  let k = 0;
  const lista = vs.map((v) => {
    const i0 = k;
    for (let q = 0; q < v.c.length; q++, k++) pts.set([v.p[q * 2], v.p[q * 2 + 1], v.c[q], v.z ? v.z[q] : NaN], k * 4);
    const { a, b, classe, piso, faixas, mao, ponte, urbana, alca, rotatoria, cruzA, cruzB, meia, vmax, nome, t0, t1, L, lombas } = v;
    return { i0, i1: k, a, b, classe, piso, faixas, mao, ponte, urbana, alca, rotatoria, cruzA, cruzB, meia, vmax, nome, t0, t1, L, lombas };
  });
  return { nomes, pts, vias: lista };
}

/** pegar(x, y) → bloco decodificado ou null; pintar(webp) → imagem do chão. Separado do worker pra rodar nos testes tb. */
export async function montar(bx, by, pegar, pintar) {
  const viz = await Promise.all([-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => pegar(bx + dx, by + dy).catch(() => null))));
  const em = (dx, dy) => viz[(dy + 1) * 3 + dx + 1], b = em(0, 0);
  if (!b) throw new Error('bloco vazio');
  const H = new Grade((dx, dy) => em(dx, dy)?.alt), z = new Float32Array(b.alt), peso = new Float32Array(NOS).fill(1), perto = new Uint8Array(NOS);

  // chão embaixo de rua desce um palmo, contando as ruas dos vizinhos tb
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const n = em(dx, dy);
    if (!n) continue;
    const ox = dx * 1024, oz = -dy * 1024, r = {};
    const marca = (x, zz, raio) => {
      const i0 = Math.max(0, Math.ceil((x - raio) / 8)), i1 = Math.min(128, Math.floor((x + raio) / 8)), j0 = Math.max(0, Math.ceil((zz - raio) / 8)), j1 = Math.min(128, Math.floor((zz + raio) / 8));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if ((i * 8 - x) ** 2 + (j * 8 - zz) ** 2 < raio * raio) perto[j * 129 + i] = 1;
    };
    for (const v of lazer(n, 'vias', vias)) if (!v.ponte) for (let q = 0; q <= v.L + 2; q += 3) { emVia(v, Math.min(q, v.L), r); marca(r.x + ox, r.z + oz, v.meia + 10.2); }
    const c = lazer(n, 'cruz', (q) => cruzamentos(q.s));
    for (let k = 0; k < c.p.length; k += 2) marca(c.p[k] + ox, c.p[k + 1] + oz, 9.5);
  }
  for (let k = 0; k < NOS; k++) if (perto[k]) { z[k] -= REBAIXO; peso[k] = 3; }

  const err = erros(z, peso), fundo = -2.8;
  const terreno = { v: verticesTerreno(z, H), i: [indices(z, err, LIMITE, fundo), indices(z, err, 0.9, fundo), indices(z, err, 3.2, fundo)] };
  const vs = lazer(b, 'vias', vias), det = detalhes(b, vs), gs = guias(b.s), pr = lazer(b, 'pr', (q) => predios(q.s));
  const baixo = (x, zz) => { const u = Math.min(Math.max(x / 8, 0), 127.999), v = Math.min(Math.max(zz / 8, 0), 127.999), i = u | 0, j = v | 0, f = u - i, h = v - j, o = j * 129 + i; return (z[o] * (1 - f) + z[o + 1] * f) * (1 - h) + (z[o + 129] * (1 - f) + z[o + 130] * f) * h; };
  const via = malhaVias(vs, det, lazer(b, 'cruz', (q) => cruzamentos(q.s)), gs, H, baixo);
  const rua = mascaraRua(vs), casa = malhaPredios(b, pr, gs, H, rua);

  const FOLGA = 16, L = 256 + FOLGA * 2, topo = new Float32Array(L * L);
  for (let j = 0; j < 256; j++) topo.set(casa.topo.subarray(j * 256, j * 256 + 256), (j + FOLGA) * L + FOLGA);
  let lampadas = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const n = em(dx, dy);
    if (!n || (!dx && !dy)) continue;
    alturaVizinha(topo, L, FOLGA, lazer(n, 'pr', (q) => predios(q.s)), dx * 1024, -dy * 1024);
    lampadas = lampadas.concat(lazer(n, 'luzes', (q) => postes(q, lazer(q, 'vias', vias), null).l).map((p) => ({ ...p, lx: p.lx + dx * 1024, lz: p.lz - dy * 1024 })).filter((p) => p.lx > -40 && p.lx < 1064 && p.lz > -40 && p.lz < 1064));
  }
  const po = postes(b, vs, H), luz = mapaLuz(topo, L, FOLGA, po.l.concat(lampadas));
  const plant = plantar(b, vs, H, casa.ocup, b.s.piso, z, po.l, rua);
  // fio de luz com barriga: guarda só as pontas, a curva é do shader
  const fios = new Float32Array((po.fios.length / 2) * 6);
  for (let k = 0; k < po.fios.length; k += 2) { const p = po.l[po.fios[k]], q = po.l[po.fios[k + 1]]; fios.set([p.x, p.y + p.alt * 0.96, p.z, q.x, q.y + q.alt * 0.96, q.z], k * 3); }

  let min = 1e9, max = -1e9;
  for (const v of b.alt) { if (v < min) min = v; if (v > max) max = v; }
  const cor = await pintar(b.s.cor, luz.ceu);
  const chao = gradeVias(via.malha.v, via.cru, via.col), muro = new Float32Array(casa.paredes.length + via.muros.length);
  muro.set(casa.paredes);
  muro.set(via.muros, casa.paredes.length);
  return {
    bx, by, min, max, terreno, alt: z, err, piso: b.s.piso.slice(), cor, luz: luz.poste,
    via: via.malha, casa: casa.malha, chao, muro: gradeParedes(muro, plant.troncos),
    postes: Float32Array.from(po.l.flatMap((p) => [p.x, p.y, p.z, p.giro, p.tipo, p.alt, p.braco, p.luz ? 1 : 0, p.trafo ? 1 : 0])), fios, arv: plant.arv, carros: plant.carros, sois: plant.sois, sinais: plant.sinais,
    rede: empacotarRede(b.nomes, vs),
  };
}
// RNCWEB
