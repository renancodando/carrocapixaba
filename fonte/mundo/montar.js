// Receita de bolo de um km²: relevo, rua, prédio, plantio, luz e colisão, tudo a partir do .bin.
import { vias, cruzamentos, guias, predios } from './formato.js';
import { Grade } from './grade.js';
import { erros, indices, verticesTerreno, verticesCopa, NOS } from './malha_terreno.js';
import { malhaVias, detalhes, emVia, comCabeceiras } from './malha_vias.js';
import { malhaPredios, alturaVizinha } from './malha_predios.js';
import { plantar, postes, mapaLuz, mapaAreia, mascaraRua } from './plantio.js';
import { gradeVias, gradeParedes } from './colisao.js';

const lazer = (b, nome, f) => (b[nome] ??= f(b)); // calcula na primeira vez que alguém pede

export const LIMITE = 0.1;
const REBAIXO = 0.24, NADA = { tipo: [] };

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

/**
 * Alça de viaduto colada na pista de baixo: com relevo de 8 em 8 m a rua virava uma rampa de skate de lado.
 * Cada nó passa a obedecer a rua mais perto dele. Nó da borda não mexe, senão abre fresta com o vizinho.
 */
function aplainar(b) {
  const A = b.alt, dono = new Map(), r = {}, em = (x, z) => { const u = Math.min(Math.max(x / 8, 0), 127.999), v = Math.min(Math.max(z / 8, 0), 127.999), i = u | 0, j = v | 0, f = u - i, h = v - j, o = j * 129 + i; return (A[o] * (1 - f) + A[o + 1] * f) * (1 - h) + (A[o + 129] * (1 - f) + A[o + 130] * f) * h; };
  let torta = false;
  for (const v of lazer(b, 'vias', vias)) if (!v.ponte && v.classe < 5) for (let q = 0; q <= v.L; q += 4) {
    emVia(v, q, r);
    const m = v.meia, raio = m + 5, lx = -r.tz, lz = r.tx, c = em(r.x, r.z), cai = Math.abs(em(r.x + lx * m, r.z + lz * m) - em(r.x - lx * m, r.z - lz * m)) / (2 * m);
    if (cai > 0.13) torta = true;
    for (let j = Math.max(1, Math.ceil((r.z - raio) / 8)); j <= Math.min(127, Math.floor((r.z + raio) / 8)); j++) for (let i = Math.max(1, Math.ceil((r.x - raio) / 8)); i <= Math.min(127, Math.floor((r.x + raio) / 8)); i++) {
      const d = Math.hypot(i * 8 - r.x, j * 8 - r.z), k = j * 129 + i, a = dono.get(k);
      if (d < raio && (!a || d < a[0])) dono.set(k, [d, c, cai]);
    }
  }
  if (!torta) return A;
  const B = new Float32Array(A);
  for (const [k, [, c, cai]] of dono) if (cai > 0.13) B[k] = c;
  return B;
}

/** Rua da quadra do lado que passa da divisa: quem desenha é o vizinho, mas a roda, o muro e a árvore precisam saber dela aqui. */
function invasoras(em, verDet) {
  const sobra = [], detS = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const n = em(dx, dy);
    if (!n || (!dx && !dy)) continue;
    const ox = dx * 1024, oz = -dy * 1024;
    lazer(n, 'vias', vias).forEach((v, i) => {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let k = 0; k < v.p.length; k += 2) { const x = v.p[k] + ox, z = v.p[k + 1] + oz; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      if (x1 < -30 || z1 < -30 || x0 > 1054 || z0 > 1054) return;
      sobra.push({ ...v, p: v.p.map((q, k) => q + (k & 1 ? oz : ox)) });
      detS.push(verDet(n)[i]);
    });
  }
  return { sobra, detS };
}

/** Altura do dossel por nó. De longe o chão da mata sobe até aqui e a árvore só fura por cima; perto de rua e de casa fica no chão. */
function dossel(em, perto, ocup) {
  const m = new Float32Array(NOS), casa = (x, z) => x >= 0 && z >= 0 && x < 1024 && z < 1024 && ocup[(z >> 1) * 512 + (x >> 1)];
  const classe = (i, j) => em(i < 0 ? -1 : i > 127 ? 1 : 0, j < 0 ? 1 : j > 127 ? -1 : 0)?.s.piso[(j & 127) * 128 + (i & 127)] ?? 0;
  for (let j = 0; j < 129; j++) for (let i = 0; i < 129; i++) {
    const k = j * 129 + i;
    if (perto[k]) continue;
    let mata = 0, capoeira = 0;
    for (const [a, c] of [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]]) { const t = classe(a, c); if (t === 4) mata++; else if (t === 3 || t === 9) capoeira++; }
    if (mata + capoeira < 4) continue;
    const x = i * 8, z = j * 8;
    if (casa(x, z) || casa(x - 7, z) || casa(x + 7, z) || casa(x, z - 7) || casa(x, z + 7)) continue;
    m[k] = 1.5 + mata * 1.25;
  }
  return m;
}

/** pegar(x, y) → bloco decodificado ou null; pintar(webp) → imagem do chão. Separado do worker pra rodar nos testes tb. */
export async function montar(bx, by, pegar, pintar) {
  const viz = await Promise.all([-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => pegar(bx + dx, by + dy).catch(() => null))));
  const em = (dx, dy) => viz[(dy + 1) * 3 + dx + 1], b = em(0, 0);
  if (!b) throw new Error('bloco vazio');
  const alt = (n) => n && lazer(n, 'reta', aplainar), H = new Grade((dx, dy) => alt(em(dx, dy))), z = new Float32Array(alt(b)), peso = new Float32Array(NOS).fill(1), perto = new Uint8Array(NOS);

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
    for (let q = 0; q < c.tipo.length; q++) {
      const a = c.ini[q], f = c.ini[q + 1];
      let z0 = 1e9, z1 = -1e9;
      for (let k = a; k < f; k++) {
        const j = k + 1 < f ? k + 1 : a, x = c.p[k * 2] + ox, zz = c.p[k * 2 + 1] + oz, dx = c.p[j * 2] + ox - x, dz = c.p[j * 2 + 1] + oz - zz, n = Math.ceil(Math.hypot(dx, dz) / 6) || 1;
        for (let e = 0; e < n; e++) marca(x + (dx * e) / n, zz + (dz * e) / n, 9.5);
        z0 = Math.min(z0, zz); z1 = Math.max(z1, zz);
      }
      // o miolo do cruzamento grande ficava alto e a grama furava o asfalto
      for (let j = Math.max(0, Math.ceil(z0 / 8)); j <= Math.min(128, Math.floor(z1 / 8)); j++) {
        const cortes = [];
        for (let k = a; k < f; k++) { const i = k + 1 < f ? k + 1 : a, y0 = c.p[k * 2 + 1] + oz - j * 8, y1 = c.p[i * 2 + 1] + oz - j * 8; if (y0 < 0 !== y1 < 0) cortes.push(c.p[k * 2] + ox + ((c.p[i * 2] - c.p[k * 2]) * y0) / (y0 - y1)); }
        cortes.sort((p, q) => p - q);
        for (let k = 0; k + 1 < cortes.length; k += 2) for (let i = Math.max(0, Math.ceil(cortes[k] / 8)); i <= Math.min(128, Math.floor(cortes[k + 1] / 8)); i++) perto[j * 129 + i] = 1;
      }
    }
  }
  for (let k = 0; k < NOS; k++) if (perto[k]) { z[k] -= REBAIXO; peso[k] = 3; }

  const vs = lazer(b, 'vias', vias), verDet = (n) => lazer(n, 'det', (q) => detalhes(q, lazer(q, 'vias', vias))), gs = guias(b.s), pr = lazer(b, 'pr', (q) => predios(q.s));
  const baixo = (x, zz) => { const u = Math.min(Math.max(x / 8, 0), 127.999), v = Math.min(Math.max(zz / 8, 0), 127.999), i = u | 0, j = v | 0, f = u - i, h = v - j, o = j * 129 + i; return (z[o] * (1 - f) + z[o + 1] * f) * (1 - h) + (z[o + 129] * (1 - f) + z[o + 130] * f) * h; };
  const { sobra, detS } = invasoras(em, verDet), todas = vs.concat(sobra), R = comCabeceiras(H, todas);
  const via = malhaVias(vs, verDet(b), lazer(b, 'cruz', (q) => cruzamentos(q.s)), gs, R, baixo, todas, 7750000 - (b.by + 1) * 1024), extra = sobra.length ? malhaVias(sobra, detS, NADA, NADA, R, baixo, todas) : null;
  const rua = mascaraRua(todas), casa = malhaPredios(b, pr, gs, R, rua, todas);
  const copa = dossel(em, perto, casa.ocup), err = erros(z, peso, copa), fundo = -2.8;
  const terreno = { v: verticesTerreno(z, H), copa: verticesCopa(copa), i: [indices(z, err, LIMITE, fundo), indices(z, err, 0.9, fundo), indices(z, err, 3.2, fundo)] };

  const FOLGA = 16, L = 256 + FOLGA * 2, topo = new Float32Array(L * L);
  for (let j = 0; j < 256; j++) topo.set(casa.topo.subarray(j * 256, j * 256 + 256), (j + FOLGA) * L + FOLGA);
  let lampadas = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const n = em(dx, dy);
    if (!n || (!dx && !dy)) continue;
    alturaVizinha(topo, L, FOLGA, lazer(n, 'pr', (q) => predios(q.s)), dx * 1024, -dy * 1024);
    lampadas = lampadas.concat(lazer(n, 'luzes', (q) => postes(q, lazer(q, 'vias', vias), null).l).map((p) => ({ ...p, lx: p.lx + dx * 1024, lz: p.lz - dy * 1024 })).filter((p) => p.lx > -40 && p.lx < 1064 && p.lz > -40 && p.lz < 1064));
  }
  const po = postes(b, vs, R), luz = mapaLuz(topo, L, FOLGA, po.l.concat(lampadas));
  const areia = mapaAreia(em), pele = new Uint8Array(131072);
  for (let k = 0; k < 65536; k++) { pele[k * 2] = luz.poste[k]; pele[k * 2 + 1] = areia[k]; }
  const plant = plantar(b, vs, R, casa.ocup, b.s.piso, z, po.l, rua);
  // fio de luz com barriga: guarda só as pontas, a curva é do shader
  const fios = new Float32Array((po.fios.length / 2) * 6);
  for (let k = 0; k < po.fios.length; k += 2) { const p = po.l[po.fios[k]], q = po.l[po.fios[k + 1]]; fios.set([p.x, p.y + p.alt * 0.96, p.z, q.x, q.y + q.alt * 0.96, q.z], k * 3); }

  let min = 1e9, max = -1e9;
  for (const v of b.alt) { if (v < min) min = v; if (v > max) max = v; }
  const cor = await pintar(b.s.cor, luz.ceu);
  const chao = gradeVias([[via.malha.v, via.cru, via.col], ...(extra ? [[extra.malha.v, extra.cru, extra.col]] : [])]), muro = Float32Array.from([...casa.paredes, ...via.muros, ...(extra?.muros ?? [])]);
  return {
    bx, by, min, max, terreno, alt: z, err, piso: b.s.piso.slice(), cor, luz: pele,
    via: via.malha, casa: casa.malha, chao, muro: gradeParedes(muro, plant.troncos),
    postes: Float32Array.from(po.l.flatMap((p) => [p.x, p.y, p.z, p.giro, p.tipo, p.alt, p.braco, p.luz ? 1 : 0, p.trafo ? 1 : 0])), fios, arv: plant.arv, carros: plant.carros, sois: plant.sois, sinais: plant.sinais, miudos: casa.miudos,
    rede: empacotarRede(b.nomes, vs),
  };
}
// RNCWEB
