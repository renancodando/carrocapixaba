// Receita de bolo de um km²: relevo, rua, prédio, plantio, luz e colisão, tudo a partir do .bin.
import { vias, cruzamentos, guias, predios } from './formato.js';
import { Grade } from './grade.js';
import { erros, indices, verticesTerreno, verticesCopa, NOS } from './malha_terreno.js';
import { malhaVias, detalhes, emVia, comCabeceiras } from './malha_vias.js';
import { malhaPredios, alturaVizinha } from './malha_predios.js';
import { plantar, postes, mapaLuz, mapaAreia, mascaraRua, MARE } from './plantio.js';
import { gradeVias, gradeParedes } from './colisao.js';
import { jeitoDaRua, buracosDe } from './buraco.js';
import { mapaBeira } from './beira.js';
import { cercar } from './pasto.js';
import { interditar } from './interdicao.js';

const juntar = (...l) => { const r = new Float32Array(l.reduce((t, a) => t + a.length, 0)); let k = 0; for (const a of l) { r.set(a, k); k += a.length; } return r; };
const lazer = (b, nome, f) => (b[nome] ??= f(b)); // calcula na primeira vez que alguém pede

export const LIMITE = 0.1;
const REBAIXO = 0.24, NADA = { tipo: [] };
/** Piso da célula de 8 m contada do canto do bloco, podendo cair no vizinho. */
const classeEm = (em) => (i, j) => em(i < 0 ? -1 : i > 127 ? 1 : 0, j < 0 ? 1 : j > 127 ? -1 : 0)?.s.piso[(j & 127) * 128 + (i & 127)] ?? 0;

// um buffer só pra todas as ruas: transferir mil arrayzinhos do worker custa mais que montar a malha
function empacotarRede(nomes, vs) {
  const n = vs.reduce((t, v) => t + v.c.length, 0), pts = new Float32Array(n * 4);
  let k = 0;
  const lista = vs.map((v) => {
    const i0 = k;
    for (let q = 0; q < v.c.length; q++, k++) pts.set([v.p[q * 2], v.p[q * 2 + 1], v.c[q], v.z ? v.z[q] : NaN], k * 4);
    const { a, b, classe, piso, faixas, mao, ponte, urbana, alca, rotatoria, cruzA, cruzB, cedeA, cedeB, meia, vmax, nome, L, lombas, fecha } = v;
    // rua interditada: pra quem dirige sozinho ela acaba uns metros antes da barreira
    const t0 = fecha?.a == null ? v.t0 : fecha.a + 11, t1 = fecha?.b == null ? v.t1 : fecha.b - 11;
    return { i0, i1: k, a, b, classe, piso, faixas, mao, ponte, urbana, alca, rotatoria, cruzA, cruzB, cedeA, cedeB, meia, vmax, nome, t0, t1, L, lombas, fecha };
  });
  return { nomes, pts, vias: lista };
}

/** Toda via a menos de 90 m daqui. A rampa da ponte do vizinho pode vir pousar deste lado, e os dois têm que fazer a msm conta. */
function cercania(em) {
  const l = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const n = em(dx, dy), ox = dx * 1024, oz = -dy * 1024;
    if (n) for (const v of lazer(n, 'vias', vias)) {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let k = 0; k < v.p.length; k += 2) { const x = v.p[k] + ox, z = v.p[k + 1] + oz; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      if (x1 > -90 && z1 > -90 && x0 < 1114 && z0 < 1114) l.push(dx || dy ? { ...v, p: v.p.map((q, k) => q + (k & 1 ? oz : ox)) } : v);
    }
  }
  return l.some((v) => v.ponte) ? l : [];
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
      sobra.push({ ...v, p: v.p.map((q, k) => q + (k & 1 ? oz : ox)), dono: v });
      detS.push(verDet(n)[i]);
    });
  }
  return { sobra, detS };
}

/**
 * Barranco colado na rua: o triângulo de 8 m passava por cima do asfalto e a calçada sumia em dente de serra.
 * Mede quanto o terreno sobra em cima da pista e desce os quatro nós da célula, tudo de uma vez. A conta usa as ruas
 * dos vizinhos tb e o msm passo nos dois lados, então o nó da divisa sai igual.
 */
function escavar(z, H, em) {
  const falta = new Float32Array(NOS), r = {};
  const prova = (x, zz, teto) => {
    if (x < -8 || zz < -8 || x > 1032 || zz > 1032) return;
    const i = Math.floor(x / 8), j = Math.floor(zz / 8), f = x / 8 - i, h = zz / 8 - j;
    // fora do bloco o z não existe: vale o relevo cru com o msm rebaixo, que é o que o vizinho vai ter ali
    const no = (a, b) => (a < 0 || b < 0 || a > 128 || b > 128 ? H.no(a, b) - REBAIXO : z[b * 129 + a]);
    const sobra = (no(i, j) * (1 - f) + no(i + 1, j) * f) * (1 - h) + (no(i, j + 1) * (1 - f) + no(i + 1, j + 1) * f) * h - teto;
    if (sobra <= 0) return;
    for (const [a, b] of [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]) if (a >= 0 && b >= 0 && a <= 128 && b <= 128 && falta[b * 129 + a] < sobra) falta[b * 129 + a] = sobra;
  };
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const n = em(dx, dy);
    if (!n) continue;
    const ox = dx * 1024, oz = -dy * 1024;
    for (const v of lazer(n, 'vias', vias)) {
      const P = v.p;
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let k = 0; k < P.length; k += 2) { x0 = Math.min(x0, P[k]); x1 = Math.max(x1, P[k]); z0 = Math.min(z0, P[k + 1]); z1 = Math.max(z1, P[k + 1]); }
      if (x1 + ox < -24 || z1 + oz < -24 || x0 + ox > 1048 || z0 + oz > 1048) continue;
      const m = v.meia, passa = v.urbana ? 2.2 : 0.7;
      for (let q = 0; q <= v.L; q += 2.7) {
        emVia(v, q, r);
        const x = r.x + ox, zz = r.z + oz, px = -r.tz, pz = r.tx;
        if (v.ponte) { for (const u of [-m, -m / 2, 0, m / 2, m]) prova(x + px * u, zz + pz * u, r.y - 0.3); continue; } // aterro da cabeceira não fura o tabuleiro
        for (const u of [-m, -m / 2, 0, m / 2, m]) prova(x + px * u, zz + pz * u, H.em(x + px * u, zz + pz * u) - 0.05);
        for (const l of [-1, 1]) prova(x + px * l * (m + passa), zz + pz * l * (m + passa), H.em(x + px * l * m, zz + pz * l * m) + (v.urbana ? 0.26 : 0));
      }
    }
    const c = lazer(n, 'cruz', (q) => cruzamentos(q.s));
    for (let q = 0; q < c.tipo.length; q++) {
      const a = c.ini[q], f = c.ini[q + 1];
      let z0 = 1e9, z1 = -1e9;
      for (let k = a; k < f; k++) { z0 = Math.min(z0, c.p[k * 2 + 1]); z1 = Math.max(z1, c.p[k * 2 + 1]); }
      if (z1 + oz < -8 || z0 + oz > 1032) continue;
      for (let y = Math.ceil(z0 / 2.5) * 2.5; y <= z1; y += 2.5) {
        const cortes = [];
        for (let k = a; k < f; k++) { const i = k + 1 < f ? k + 1 : a, y0 = c.p[k * 2 + 1] - y, y1 = c.p[i * 2 + 1] - y; if (y0 < 0 !== y1 < 0) cortes.push(c.p[k * 2] + ((c.p[i * 2] - c.p[k * 2]) * y0) / (y0 - y1)); }
        cortes.sort((p, q) => p - q);
        for (let k = 0; k + 1 < cortes.length; k += 2) for (let x = Math.ceil(cortes[k] / 2.5) * 2.5; x <= cortes[k + 1]; x += 2.5) prova(x + ox, y + oz, H.em(x + ox, y + oz) - 0.05);
      }
    }
  }
  for (let k = 0; k < NOS; k++) z[k] -= falta[k];
}

/** Altura do dossel por nó. De longe o chão da mata sobe até aqui e a árvore só fura por cima; perto de rua e de casa fica no chão. */
function dossel(em, H, perto, ocup) {
  const m = new Float32Array(NOS), casa = (x, z) => x >= 0 && z >= 0 && x < 1024 && z < 1024 && ocup[(z >> 1) * 512 + (x >> 1)];
  // proporção de mata nos 48 m em volta. antes era tudo ou nada: uma pedrinha no morro e o dossel virava barraca de camping
  const classe = classeEm(em), L = 135, som = new Float32Array(L * L);
  // brejo na cota da maré é mangue fechado; mais alto é taboa, sem copa nenhuma. e canal tb vem como brejo, então abaixo d'água não conta
  const pesa = (i, j) => { const t = classe(i, j); return t === 4 ? 1 : t === 3 ? 0.62 : t === 9 && H.no(i, j) > 0.3 && H.no(i, j) < MARE ? 0.9 : 0; };
  for (let j = 1; j < L; j++) for (let i = 1, l = 0; i < L; i++) { l += pesa(i - 4, j - 4); som[j * L + i] = som[(j - 1) * L + i] + l; }
  for (let j = 0; j < 129; j++) for (let i = 0; i < 129; i++) {
    const k = j * 129 + i;
    if (perto[k]) continue;
    const f = (som[(j + 6) * L + i + 6] - som[j * L + i + 6] - som[(j + 6) * L + i] + som[j * L + i]) / 36;
    if (f < 0.4) continue;
    const x = i * 8, z = j * 8;
    if (casa(x, z) || casa(x - 7, z) || casa(x + 7, z) || casa(x, z - 7) || casa(x, z + 7)) continue;
    const s = Math.min((f - 0.4) / 0.55, 1);
    m[k] = 6.5 * s * s * (3 - 2 * s) * Math.min(1, Math.max(0, H.no(i, j) * 2 - 0.4));
  }
  return m;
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
  const R = comCabeceiras(H, cercania(em));
  escavar(z, R, em);

  const vs = lazer(b, 'vias', vias), verDet = (n) => lazer(n, 'det', (q) => detalhes(q, lazer(q, 'vias', vias))), gs = lazer(b, 'gs', (q) => guias(q.s)), pr = lazer(b, 'pr', (q) => predios(q.s));
  const baixo = (x, zz) => { const u = Math.min(Math.max(x / 8, 0), 127.999), v = Math.min(Math.max(zz / 8, 0), 127.999), i = u | 0, j = v | 0, f = u - i, h = v - j, o = j * 129 + i; return (z[o] * (1 - f) + z[o + 1] * f) * (1 - h) + (z[o + 129] * (1 - f) + z[o + 130] * f) * h; };
  const { sobra, detS } = invasoras(em, verDet), todas = vs.concat(sobra);
  todas.forEach(jeitoDaRua);
  const via = malhaVias(vs, verDet(b), lazer(b, 'cruz', (q) => cruzamentos(q.s)), gs, R, baixo, todas, 7750000 - (b.by + 1) * 1024), extra = sobra.length ? malhaVias(sobra, detS, NADA, NADA, R, baixo, todas) : null;
  const rua = mascaraRua(todas), casa = malhaPredios(b, pr, gs, R, rua, todas, baixo);
  const copa = dossel(em, H, perto, casa.ocup), err = erros(z, peso, copa), fundo = -2.8;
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
  const po = postes(b, vs, R), luz = mapaLuz(topo, L, FOLGA, po.l.concat(lampadas, casa.lumes));
  const areia = mapaAreia(em), pele = new Uint8Array(262144), vizinhos = [];
  for (let k = 0; k < 65536; k++) { pele[k * 4] = luz.poste[k]; pele[k * 4 + 1] = areia[k]; }
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const n = em(dx, dy);
    if (n) vizinhos.push({ ox: dx * 1024, oz: -dy * 1024, vias: lazer(n, 'vias', vias), cruz: lazer(n, 'cruz', (q) => cruzamentos(q.s)), guias: lazer(n, 'gs', (q) => guias(q.s)) });
  }
  // embaixo do mangue é lama pura, capim não nasce em água salgada
  const classe = classeEm(em), folhas = (i, j) => em(i < 0 ? -1 : i > 127 ? 1 : 0, j < 0 ? 1 : j > 127 ? -1 : 0)?.s.mata[((j & 127) >> 1) * 64 + ((i & 127) >> 1)] ?? 0;
  mapaBeira(pele, vizinhos, (i, j) => { const t = classe(i, j); return t === 9 && H.no(i, j) < MARE && folhas(i, j) > 3 ? 0 : t; });
  const piso = b.s.piso.slice();
  for (const k of casa.patios) piso[k] = 10;
  const plant = plantar(b, vs, R, casa.ocup, piso, z, po.l, rua, casa.jardim), roca = cercar(b, todas, R, piso, (x, zz) => !casa.ocup[(zz >> 1) * 512 + (x >> 1)], plant.troncos, pr);
  // fio de luz com barriga: guarda só as pontas, a curva é do shader
  const fios = new Float32Array((po.fios.length / 2) * 6);
  for (let k = 0; k < po.fios.length; k += 2) { const p = po.l[po.fios[k]], q = po.l[po.fios[k + 1]]; fios.set([p.x, p.y + p.alt * 0.96, p.z, q.x, q.y + q.alt * 0.96, q.z], k * 3); }

  let min = 1e9, max = -1e9;
  for (const v of b.alt) { if (v < min) min = v; if (v > max) max = v; }
  // entre a rua e a mata sempre tem uma faixa de capim: folha seca de floresta não chega no asfalto
  for (let k = 0; k < 16384; k++) if (piso[k] === 3 || piso[k] === 4) { const x = (k & 127) * 8, z = (k >> 7) * 8; if (rua(x + 2, z + 2) || rua(x + 6, z + 2) || rua(x + 2, z + 6) || rua(x + 6, z + 6)) piso[k] = 8; }
  const cor = await pintar(b.s.cor, luz.ceu, b.emenda);
  // dois blocos pra lá não dá pra saber daqui: conta como mapeado e quem fecha é quem tá do lado
  const real = (x, zz) => { const dx = Math.floor(x / 1024), dy = -Math.floor(zz / 1024); if (Math.abs(dx) > 1 || Math.abs(dy) > 1) return true; const n = em(dx, dy); return !!n && !n.inventado; };
  const ligadas = (no, v) => viz.some((n) => n && lazer(n, 'vias', vias).some((w) => !w.extra && w !== (v.dono ?? v) && (w.a === no || w.b === no))), fim = interditar(vs, R, real, ligadas);
  const chao = gradeVias([[via.malha.v, via.cru, via.col], ...(extra ? [[extra.malha.v, extra.cru, extra.col]] : [])]), muro = juntar(casa.paredes, via.muros, extra?.muros ?? [], fim.muros, interditar(sobra, R, real, ligadas).muros);
  return {
    bx, by, min, max, terreno, alt: z, err, piso, cor, luz: pele, areia: areia.some((q) => q > 5) ? areia : null, buracos: buracosDe(todas, emVia),
    via: via.malha, casa: casa.malha, chao, muro: gradeParedes(muro, Float32Array.from(plant.troncos)),
    postes: Float32Array.from(po.l.flatMap((p) => [p.x, p.y, p.z, p.giro, p.tipo, p.alt, p.braco, p.luz ? 1 : 0, p.trafo ? 1 : 0])), fios, arv: plant.arv, carros: plant.carros, sois: plant.sois, sinais: plant.sinais, miudos: casa.miudos, ...roca, fecho: fim.fecho, inventado: !!b.inventado,
    rede: empacotarRede(b.nomes, vs.filter((v) => !v.extra)),
  };
}
// RNCWEB
