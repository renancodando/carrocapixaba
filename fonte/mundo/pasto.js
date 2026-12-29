// Cerca, cupinzeiro e boi: o que separa pasto capixaba de campo de golfe. Tudo sai de sorteio com semente, então o dono da fazenda nunca muda a cerca de lugar.
import { sorteador, semente2 } from '../base/matematica.js';
import { emVia } from './malha_vias.js';

const VAO = 3.4, CO = Math.cos(0.35), SE = Math.sin(0.35);
export const MOURAO = { madeira: 0, esticador: 1 };

/** Índice das ruas em células de 32 m: cada mourão pergunta se caiu no asfalto dos outros, e são milhares. */
function indice(vs) {
  const g = new Map();
  for (const v of vs) for (let j = 1; j < v.c.length; j++) {
    const ax = v.p[j * 2 - 2], az = v.p[j * 2 - 1], bx = v.p[j * 2], bz = v.p[j * 2 + 1], f = v.meia + 12;
    for (let k = Math.floor((Math.min(az, bz) - f) / 32); k <= Math.floor((Math.max(az, bz) + f) / 32); k++) for (let i = Math.floor((Math.min(ax, bx) - f) / 32); i <= Math.floor((Math.max(ax, bx) + f) / 32); i++) {
      const q = k * 4096 + i;
      let l = g.get(q);
      if (!l) g.set(q, (l = []));
      l.push([ax, az, bx - ax, bz - az, v.meia]);
    }
  }
  /** Quanto falta pra encostar na beira da rua mais perto. */
  return (x, z) => {
    let d = 12;
    for (const [ax, az, dx, dz, m] of g.get(Math.floor(z / 32) * 4096 + Math.floor(x / 32)) ?? []) {
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t) - m);
    }
    return d;
  };
}

/** Onde ainda é cidade, em quadras de 64 m: rua com calçada perto ou casa junta. Grama ali é praça, não é pasto. */
function cidade(vs, casas) {
  const c = new Uint8Array(256), soma = (x, z, n, r) => { for (let j = Math.floor(z / 64) - r; j <= Math.floor(z / 64) + r; j++) for (let i = Math.floor(x / 64) - r; i <= Math.floor(x / 64) + r; i++) if (i >= 0 && j >= 0 && i < 16 && j < 16) c[j * 16 + i] = Math.min(255, c[j * 16 + i] + n); };
  for (const v of vs) if (v.urbana) for (let k = 0; k < v.c.length; k++) soma(v.p[k * 2], v.p[k * 2 + 1], 9, 1);
  for (let k = 0; k < casas.n.length; k++) soma(casas.p[casas.ini[k] * 2], casas.p[casas.ini[k] * 2 + 1], 2, 1);
  return (x, z) => c[Math.min(15, Math.max(0, z >> 6)) * 16 + Math.min(15, Math.max(0, x >> 6))] > 8;
}

export function cercar(b, vs, H, solo, livre, troncos, casas) {
  const cercas = [], cupins = [], gado = [], E0 = b.bx * 1024, N0 = (b.by + 1) * 1024, rnd = sorteador(semente2(b.bx * 31 + 5, b.by * 17 + 3)), beira = indice(vs), urbano = cidade(vs, casas);
  const dentro = (x, z) => x > 0.5 && z > 0.5 && x < 1023.5 && z < 1023.5, chao = (x, z) => { const c = solo[Math.min(127, Math.max(0, z >> 3)) * 128 + Math.min(127, Math.max(0, x >> 3))]; return c === 2 && !urbano(x, z) ? 8 : c; };
  const sorte = (x, z, lado, sal) => (semente2(Math.floor((E0 + x) / lado) + sal, Math.floor((N0 - z) / lado) - sal) >>> 0) % 1000 / 1000;
  const manso = (x, z) => Math.hypot(H.em(x + 2, z) - H.em(x - 2, z), H.em(x, z + 2) - H.em(x, z - 2)) / 4;

  /* mourão por mourão. liga = tem arame até o próximo */
  let ant = -1, conta = 0;
  const quebra = () => { ant = -1; conta = 0; };
  const finca = (x, z, giro) => {
    if (!livre(x, z) || manso(x, z) > 0.85) return quebra();
    const y = H.em(x, z), canto = conta % 15 === 0;
    if (ant >= 0) cercas[ant + 5] = 1;
    ant = cercas.length;
    cercas.push(x, y, z, giro + (rnd() - 0.5) * 0.5, canto ? MOURAO.esticador : MOURAO.madeira, 0);
    conta++;
  };
  /* na beira da estrada, no limite da faixa de domínio */
  const r = {};
  for (const v of vs) {
    quebra();
    if (v.urbana || v.ponte || v.alca || v.rotatoria || v.classe > 6 || v.L < 24) continue;
    const recuo = v.classe <= 1 ? 9.5 : v.classe <= 3 ? 6.2 : 3.4;
    for (const lado of [1, -1]) {
      quebra();
      for (let q = v.t0 + 1.5; q < v.t1 - 1.5; q += VAO) {
        emVia(v, q, r);
        const px = -r.tz * lado, pz = r.tx * lado, x = r.x + px * (v.meia + recuo), z = r.z + pz * (v.meia + recuo), c = dentro(x, z) ? chao(x + px * 7, z + pz * 7) : 0, h = sorte(x, z, 210, 7);
        // dentro da curva fechada a cerca ia pisar no asfalto de volta: só finca se a beira mais perto ainda tá longe
        if ((c === 8 ? h < 0.93 : c === 2 || c === 5 ? h < 0.6 : c === 3 ? h < 0.45 : c === 4 && h < 0.25) && beira(x, z) > recuo - 0.7) finca(x, z, Math.atan2(r.tx, r.tz)); else quebra();
      }
    }
  }
  /* divisa de pasto: reta de verdade, subindo o morro sem perguntar */
  for (const [passo, du, dv, sal] of [[340, 0, 1, 11], [265, 1, 0, 23]]) {
    const cantos = [[0, 0], [1024, 0], [0, 1024], [1024, 1024]].map(([x, z]) => [(E0 + x) * CO + (N0 - z) * SE, (N0 - z) * CO - (E0 + x) * SE]), us = cantos.map((c) => c[0]), ws = cantos.map((c) => c[1]);
    const fixo = dv ? us : ws, corre = dv ? ws : us;
    for (let i = Math.ceil(Math.min(...fixo) / passo); i * passo < Math.max(...fixo); i++) {
      quebra();
      for (let q = Math.ceil(Math.min(...corre) / VAO); q * VAO < Math.max(...corre); q++) {
        const u = dv ? i * passo : q * VAO, w = dv ? q * VAO : i * passo, x = u * CO - w * SE - E0, z = N0 - w * CO - u * SE;
        if (!dentro(x, z) || chao(x, z) !== 8 || chao(x + 9, z) !== 8 || chao(x - 9, z) !== 8 || chao(x, z + 9) !== 8 || chao(x, z - 9) !== 8 || (semente2(i * 3 + sal, Math.floor((q * VAO) / (dv ? 265 : 340))) >>> 0) % 100 > 68 || beira(x, z) < 10) { quebra(); continue; }
        finca(x, z, Math.atan2(du * CO - dv * SE, -du * SE - dv * CO));
      }
    }
  }

  /* cupinzeiro nasce em bando: ou o pasto tá tomado ou não tem nenhum */
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    const h = sorte(i * 128 + 64, j * 128 + 64, 128, 41);
    if (h > 0.5) continue;
    for (let k = 0, n = 2 + Math.floor(h * 16); k < n; k++) {
      const x = (i + rnd()) * 128, z = (j + rnd()) * 128, esc = 0.5 + rnd() ** 1.6 * 0.85;
      if (chao(x, z) !== 8 || !livre(x, z) || beira(x, z) < 5 || manso(x, z) > 0.5) continue;
      cupins.push(x, H.em(x, z) - 0.05, z, rnd() * 6.28, esc);
      troncos.push(x, z, 0.34 * esc);
    }
  }

  /* rebanho: cada piquete tem o seu, e bezerro anda colado na mãe */
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const cx = (i + 0.2 + rnd() * 0.6) * 256, cz = (j + 0.2 + rnd() * 0.6) * 256;
    if (sorte(i * 256 + 128, j * 256 + 128, 256, 67) > 0.62 || [[0, 0], [22, 0], [-22, 0], [0, 22], [0, -22]].filter(([a, c]) => chao(cx + a, cz + c) === 8).length < 4) continue;
    const n = 4 + Math.floor(rnd() * 9), raio = 9 + n * 1.9;
    for (let k = 0, bravo = 0; k < n && bravo < 60; bravo++) {
      const a = rnd() * 6.28, d = Math.sqrt(rnd()) * raio, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (!dentro(x, z) || chao(x, z) !== 8 || !livre(x, z) || beira(x, z) < 8 || manso(x, z) > 0.42 || H.em(x, z) < 0.6) continue;
      let bate = false;
      for (let q = 0; q < gado.length && !bate; q += 5) bate = Math.hypot(gado[q] - x, gado[q + 1] - z) < 3.4;
      for (let q = 0; q < troncos.length && !bate; q += 3) bate = Math.abs(troncos[q] - x) < 1.6 && Math.abs(troncos[q + 1] - z) < 1.6;
      if (bate) continue;
      const boi = rnd() < 0.3;
      gado.push(x, z, rnd() * 6.28, boi ? 1.02 + rnd() * 0.1 : 0.9 + rnd() * 0.12, boi ? 0 : 1);
      if (!boi && rnd() < 0.34) gado.push(x + Math.cos(a) * 1.7, z + Math.sin(a) * 1.7, rnd() * 6.28, 0.5 + rnd() * 0.16, 1);
      k++;
    }
  }
  return { cercas: Float32Array.from(cercas), cupins: Float32Array.from(cupins), gado: Float32Array.from(gado) };
}
// RNCWEB
