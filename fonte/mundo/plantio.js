// Tudo que fica espetado no chão: árvore, poste, semáforo, carro parado, guarda-sol. Sempre com a msm semente, então nunca muda de lugar.
import { sorteador, semente2, limitar } from '../base/matematica.js';
import { emVia } from './malha_vias.js';
import { arvores } from './formato.js';
import { viasPerto } from './vizinhanca.js';

export const ESPECIE = { coqueiro: 0, palmeira: 1, castanheira: 2, ipe: 3, mata: 4, arbusto: 5, eucalipto: 6, casuarina: 7, flamboyant: 8, moca: 9, mangue: 10 };

/** Até aqui a maré alcança (m): brejo abaixo disso é mangue, acima é taboa. */
export const MARE = 1.4;

const distVia = (v, x, z, teto) => {
  let d = teto;
  for (let j = 1; j < v.c.length; j++) {
    const ax = v.p[j * 2 - 2], az = v.p[j * 2 - 1], bx = v.p[j * 2] - ax, bz = v.p[j * 2 + 1] - az;
    if (Math.min(Math.abs(x - ax), Math.abs(x - ax - bx)) > teto + Math.abs(bx) || Math.min(Math.abs(z - az), Math.abs(z - az - bz)) > teto + Math.abs(bz)) continue;
    const t = limitar(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1), 0, 1);
    d = Math.min(d, Math.hypot(x - ax - bx * t, z - az - bz * t));
  }
  return d;
};

/** Poste de um bloco. Função separada pq o vizinho também precisa saber onde tem luz. */
export function postes(b, vs, H) {
  const l = [], fios = [], r = {}, perto = viasPerto(vs, 0.8);
  for (const v of vs) {
    const semente = semente2(Math.round(b.bx * 1024 + v.p[0]), Math.round(b.by * 1024 - v.p[1])), rnd = sorteador(semente), orla = /Beira Mar|Praiana|Dante Michelini|Gil Veloso|Saturnino|Orla|Estudante|Américo Buaiz/i.test(v.nome);
    const vai = v.ponte ? v.classe <= 2 : v.urbana ? v.classe <= 5 && v.L > 16 : v.classe <= 4 && rnd() < 0.55 && v.L > 60;
    if (!vai || v.alca || v.rotatoria) continue;
    const metal = v.ponte || orla || (v.classe <= 1 && v.urbana), passo = v.ponte ? 38 : metal ? 33 : v.urbana ? 34 : 62, lado = v.mao && !v.ponte ? 1 : rnd() < 0.5 ? 1 : -1, folga = v.ponte ? 0.02 : v.urbana ? 0.5 : 4.6;
    const n = Math.max(1, Math.round(v.L / passo));
    let ant = -1;
    for (let k = 0; k < n; k++) {
      const s = ((k + 0.5) * v.L) / n;
      emVia(v, s, r);
      const px = -r.tz * lado, pz = r.tx * lado, x = r.x + px * (v.meia + folga), z = r.z + pz * (v.meia + folga);
      if (!v.ponte && perto(x, z).some((q) => { const o = vs[q]; return o !== v && o.classe < 5 && Math.abs(o.p[0] - x) < 900 && distVia(o, x, z, o.meia + 0.8) < o.meia + 0.3; })) { ant = -1; continue; }
      const y = v.ponte ? r.y : H ? H.em(x, z) + (v.urbana ? 0.13 : 0) : 0, alt = metal ? 9.2 : 8.4, braco = metal ? 2.4 : 1.7, luz = v.urbana || v.ponte || v.classe <= 1 && rnd() < 0.15;
      const i = l.length;
      l.push({ x, y, z, giro: Math.atan2(-px, -pz), tipo: metal ? 1 : 0, alt, braco, luz, lx: x - px * braco, lz: z - pz * braco, trafo: !metal && rnd() < 0.14 });
      if (ant >= 0 && !metal) fios.push(ant, i);
      ant = i;
    }
  }
  return { l, fios };
}

/** Onde tem asfalto, em células de 4 m. */
export function mascaraRua(vs) {
  const m = new Uint8Array(256 * 256), r = {};
  for (const v of vs) for (let q = 0; q <= v.L; q += 2) {
    emVia(v, q, r);
    const e = v.meia + 0.9, k = Math.ceil(e / 3);
    for (let i = -k; i <= k; i++) { const x = r.x - (r.tz * e * i) / k, z = r.z + (r.tx * e * i) / k; if (x >= 0 && z >= 0 && x < 1024 && z < 1024) m[(z >> 2) * 256 + (x >> 2)] = 1; }
  }
  return (x, z) => (x < 0 || z < 0 || x >= 1024 || z >= 1024 ? 0 : m[(z >> 2) * 256 + (x >> 2)]);
}

export function plantar(b, vs, H, ocup, piso, baixo, malhaPostes, rua, jardim = []) {
  const s = b.s, saida = { arv: [], carros: [], sois: [], sinais: [], troncos: [] }, rnd = sorteador(semente2(b.bx * 7, b.by * 13));
  const livre = (x, z) => x > 0 && z > 0 && x < 1024 && z < 1024 && !ocup[(z >> 1) * 512 + (x >> 1)];
  const chao = (x, z) => piso[limitar(z >> 3, 0, 127) * 128 + limitar(x >> 3, 0, 127)];
  const poe = (x, z, esc, esp, tom) => {
    const y = H.em(x, z);
    if (esp === ESPECIE.arbusto) tom *= 0.83; // dali pra cima é primavera florida, e no meio do mato não tem disso
    saida.arv.push(x, y - 0.12, z, esc, esp, rnd() * 6.2832, Math.floor(tom * 255) / 255);
    if (esp !== ESPECIE.arbusto) saida.troncos.push(x, z, esp === ESPECIE.mangue ? 1.7 * esc : esp <= 1 || esp === ESPECIE.eucalipto ? 0.2 : 0.16 + esc * 0.14);
  };
  // eucalipto de celulose, em Aracruz e de São Mateus pra cima: talhão retangular, carreador no meio e árvore em fila até perder de vista. só no tabuleiro, que restinga não dá celulose
  const E0 = b.bx * 1024, N0 = (b.by + 1) * 1024, celulose = (N0 > 7793000 && N0 < 7832000) || N0 > 7921000;
  const CO = Math.cos(0.35), SE = Math.sin(0.35);
  const talhao = (x, z) => {
    const u = (E0 + x) * CO + (N0 - z) * SE, v = (N0 - z) * CO - (E0 + x) * SE, i = Math.floor(u / 410), j = Math.floor(v / 290), h = semente2(i, j) >>> 0;
    return h % 100 < 55 && u - i * 410 > 14 && v - j * 290 > 14 ? { u, v, idade: 0.6 + ((h >>> 8) % 100) / 190 } : null;
  };

  /* árvores que aparecem na ortofoto */
  const a = arvores(s);
  for (let i = 0; i < a.length; i += 3) {
    const x = a[i], z = a[i + 1], g = a[i + 2];
    if (rua(x, z) || !livre(x, z)) continue;
    const y = H.em(x, z), c = chao(x, z), praia = y < 7 && (c === 1 || c === 3 || temAreia(piso, x, z, 5));
    const q = rnd(), roca = !praia && c !== 7, grupo = roca && semente2(Math.floor((E0 + x) / 90), Math.floor((N0 - z) / 90)) % 9 === 0; // beira de cerca: ou é tudo eucalipto ou não tem nenhum
    const e = praia ? (q < 0.5 ? 0 : q < 0.62 ? 1 : q < 0.78 ? 7 : 2) : c === 7 ? (q < 0.1 ? 1 : q < 0.36 ? 2 : q < 0.82 ? 3 : 8) : grupo ? 6 : q < 0.09 ? 0 : q < 0.42 ? 3 : q < 0.52 ? 8 : 4;
    const esc = 0.55 + g * 0.6 + rnd() * 0.25;
    // copa pequena na foto é árvore nova, não árvore velha em miniatura
    if ((e === 3 || e === 4) && (esc < 0.85 || rnd() < 0.3)) poe(x, z, esc * 1.3, 9, rnd());
    else poe(x, z, e <= 1 ? 0.75 + rnd() * 0.5 : e < 6 ? esc : esc + 0.07, e, rnd());
  }
  /* mata fechada: a densidade vem da foto, a posição do sorteio. encosta no sol sai clara na foto e parecia pelada, daí o piso */
  const cabe = 9000, dens = new Float32Array(4096);
  let soma = 0;
  for (let k = 0; k < 4096; k++) {
    const c = piso[((k >> 6) * 2 + 1) * 128 + (k & 63) * 2 + 1], d = c === 4 ? Math.max(s.mata[k], 9 + ((k * 7) % 5)) : s.mata[k];
    soma += dens[k] = (d / 15) * (c === 4 ? 3.4 : 2.2);
  }
  const rala = Math.min(1, cabe / (soma || 1));
  for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
    const n = dens[j * 64 + i] * rala;
    if (!n) continue;
    const c = piso[(j * 2 + 1) * 128 + i * 2 + 1], T = celulose && c === 4 && H.em(i * 16 + 8, j * 16 + 8) > 14 && talhao(i * 16 + 8, j * 16 + 8);
    if (T) {
      for (let a = Math.ceil((T.u - 12) / 6); a * 6 < T.u + 12; a++) for (let q = Math.ceil((T.v - 12) / 11); q * 11 < T.v + 12; q++) {
        const x = a * 6 * CO - q * 11 * SE - E0 + rnd() * 0.5, z = N0 - q * 11 * CO - a * 6 * SE + rnd() * 0.5;
        if (Math.floor(x / 16) === i && Math.floor(z / 16) === j && rnd() < rala && livre(x, z) && !rua(x, z) && H.em(x, z) > 0.35) poe(x, z, T.idade * (0.92 + rnd() * 0.16), 6, rnd());
      }
      continue;
    }
    // brejo na cota da maré é mangue: touceira encostada em touceira. na grade tremida, que sorteio solto deixava clareira no meio
    if (c === 9 && H.em(i * 16 + 8, j * 16 + 8) < MARE) {
      for (let q = 0; q < 4; q++) {
        const x = (i + ((q & 1) + 0.12 + rnd() * 0.76) / 2) * 16, z = (j + ((q >> 1) + 0.12 + rnd() * 0.76) / 2) * 16;
        if (rnd() * 2.8 < n && H.em(x, z) > 0.3 && !rua(x, z) && livre(x, z)) poe(x, z, 0.72 + rnd() * 0.42, ESPECIE.mangue, rnd());
      }
      continue;
    }
    for (let k = 0; k < n; k++) {
      if (k + rnd() > n) continue;
      const x = (i + rnd()) * 16, z = (j + rnd()) * 16, y = H.em(x, z);
      if (y < 0.35 || rua(x, z) || !livre(x, z)) continue;
      const baixa = c === 3 || c === 9;
      poe(x, z, baixa ? 0.3 + rnd() * 0.3 : (0.85 + rnd() * 0.8) / Math.sqrt(Math.max(rala, 0.6)), baixa ? (rnd() < 0.55 ? 5 : 4) : rnd() < 0.05 ? 0 : 4, rnd());
      // sub-bosque: sem moita no pé a mata parece pomar
      if (!baixa && rnd() < 0.45) { const u = x + (rnd() - 0.5) * 9, w = z + (rnd() - 0.5) * 9; if (livre(u, w) && !rua(u, w)) poe(u, w, 0.75 + rnd() * 1.1, 5, rnd()); }
    }
  }

  for (let k = 0; k < jardim.length; k += 5) saida.arv.push(jardim[k], jardim[k + 1], jardim[k + 2], jardim[k + 3], ESPECIE.arbusto, rnd() * 6.2832, jardim[k + 4] ? 0.86 + rnd() * 0.13 : rnd() * 0.8);

  /* carro parado no meio-fio. palmeira nascida rente à guia fica com a vaga dela, senão o carro amanhecia abraçado no tronco */
  const T = saida.troncos, encostado = (x, z, tx, tz) => {
    for (let k = 0; k < T.length; k += 3) { const a = T[k] - x, c = T[k + 1] - z; if (Math.abs(a * tx + c * tz) < 2.9 && Math.abs(c * tx - a * tz) < 1.15 + T[k + 2]) return true; }
    return false;
  };
  for (const v of vs) {
    if (!v.urbana || v.ponte || v.alca || v.rotatoria || v.classe > 4 || v.classe < 2 || v.meia < 3.3 || v.t1 - v.t0 < 24) continue;
    const r = {}, lados = v.meia > 4.7 && v.classe > 2 ? [1, -1] : [rnd() < 0.5 ? 1 : -1], dens = 0.16 + rnd() * 0.34;
    for (const lado of lados) for (let q = v.t0 + 9; q < v.t1 - 9; q += 5.6) {
      if (rnd() > dens || v.lombas.some((l) => Math.abs(l.s - q) < 4) || v.faixasPed.some((f) => Math.abs(f - q) < 6)) continue;
      emVia(v, q, r);
      const px = -r.tz * lado, pz = r.tx * lado, x = r.x + px * (v.meia - 1.02), z = r.z + pz * (v.meia - 1.02);
      if (x < 0 || z < 0 || x >= 1024 || z >= 1024) continue;
      if (encostado(x, z, r.tx, r.tz)) continue;
      const contra = v.mao ? 1 : lado;
      saida.carros.push(x, H.em(x, z) + 0.02, z, Math.atan2(r.tx * contra, r.tz * contra) + (rnd() - 0.5) * 0.05, Math.floor(rnd() * 997), rnd());
    }
  }

  /* praia: guarda-sol só onde tem cidade por perto. dentro da baía de Vitória a areia é lodo de mangue, ninguém estende canga ali */
  const baia = (i, j) => { const E = b.bx * 1024 + i * 8, N = (b.by + 1) * 1024 - j * 8; return E > 350000 && E < 364100 && N > 7746000 && N < 7756500; };
  for (let j = 1; j < 127; j++) for (let i = 1; i < 127; i++) {
    if (piso[j * 128 + i] !== 1 || baia(i, j)) continue;
    const y = baixo[j * 129 + i];
    if (y < 1.3 || y > 3.6 || rnd() > 0.24 || ![36, 62, 88].some((r) => perto(ocup, i * 4, j * 4, r))) continue; // Camburi: a avenida afasta o prédio da areia
    const x = (i + rnd()) * 8, z = (j + rnd()) * 8;
    // cadeira olha pro mar, que é pra onde a areia desce. ninguém paga aluguel de guarda-sol pra ver parede
    if (livre(x, z) && !rua(x, z)) saida.sois.push(x, H.em(x, z), z, Math.atan2(H.em(x - 6, z) - H.em(x + 6, z), H.em(x, z - 6) - H.em(x, z + 6)) + (rnd() - 0.5) * 1.1, rnd());
  }

  /* semáforo e ponto de ônibus */
  const t = b.s.ot, o = b.s.oxy, esquinas = [];
  for (let k = 0; k < t.length; k++) {
    if (t[k] !== 1 && t[k] !== 3 && t[k] !== 5) continue;
    const x = o[k * 2] / 16, z = 1024 - o[k * 2 + 1] / 16;
    let melhor = null, dm = 14;
    for (const v of vs) { const d = distVia(v, x, z, 14); if (d < dm) { dm = d; melhor = v; } }
    if (!melhor) continue;
    let sm = 0, m = 1e9;
    const r = {};
    for (let q = 0; q <= melhor.L; q += 1.5) { emVia(melhor, q, r); const d = Math.hypot(r.x - x, r.z - z); if (d < m) { m = d; sm = q; } }
    const s1 = t[k] === 1 ? (sm < melhor.L / 2 ? melhor.t0 + 0.8 : melhor.t1 - 0.8) : sm;
    emVia(melhor, s1, r);
    const sentido = t[k] === 1 ? (sm < melhor.L / 2 ? -1 : 1) : 1, px = -r.tz * sentido, pz = r.tx * sentido, xx = r.x + px * (melhor.meia + 0.55), zz = r.z + pz * (melhor.meia + 0.55);
    saida.sinais.push(xx, H.em(xx, zz) + 0.13, zz, Math.atan2(-r.tx * sentido, -r.tz * sentido), t[k], esquina(esquinas, xx, zz));
  }
  for (const p of malhaPostes) saida.troncos.push(p.x, p.z, 0.17);
  // tronco segue como lista: o pasto ainda vai fincar cupinzeiro nela
  return Object.fromEntries(Object.entries(saida).map(([k, v]) => [k, k === 'troncos' ? v : Float32Array.from(v)]));
}

/** Sinais do msm cruzamento dividem o relógio, senão abre verde pros dois lados e vira notícia. */
function esquina(l, x, z) {
  let e = l.find((q) => Math.hypot(q[0] - x, q[1] - z) < 42);
  if (!e) l.push((e = [x, z, semente2(Math.round(x), Math.round(z)) % 499]));
  return e[2];
}

function temAreia(piso, x, z, r) {
  const i = x >> 3, j = z >> 3;
  for (const [a, c] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r], [r, -r], [-r, -r]]) {
    const p = i + a, q = j + c;
    if (p >= 0 && q >= 0 && p < 128 && q < 128 && piso[q * 128 + p] === 1) return true;
  }
  return false;
}
function perto(ocup, i, j, r) {
  for (let a = 0; a < 8; a++) {
    const x = Math.round(i + Math.cos(a * 0.785) * r), z = Math.round(j + Math.sin(a * 0.785) * r);
    if (x >= 0 && z >= 0 && x < 512 && z < 512 && ocup[z * 512 + x]) return true;
  }
  return false;
}

/** Dois mapas de 4 m: luz de poste e quanto do céu o chão enxerga. */
export function mapaLuz(topo, lado, folga, lampadas) {
  const poste = new Uint8Array(256 * 256), ceu = new Uint8Array(256 * 256), luz = new Float32Array(256 * 256);
  for (const p of lampadas) {
    if (!p.luz) continue;
    const x = p.lx / 4, z = p.lz / 4, R = 9, h2 = (p.alt / 4) ** 2;
    for (let j = Math.max(0, Math.floor(z - R)); j < Math.min(256, z + R); j++) for (let i = Math.max(0, Math.floor(x - R)); i < Math.min(256, x + R); i++) {
      const d2 = (i + 0.5 - x) ** 2 + (j + 0.5 - z) ** 2;
      if (d2 < R * R) luz[j * 256 + i] += (h2 / (h2 + d2)) ** 1.9 * (1 - d2 / (R * R)) * p.luz;
    }
  }
  const PASSOS = [1.2, 2.6, 5, 9, 15], pulo = new Int32Array(40), inv = new Float64Array(40);
  for (let k = 0; k < 40; k++) { const d = PASSOS[k % 5], a = Math.floor(k / 5) * 0.785398; pulo[k] = Math.round(Math.sin(a) * d) * lado + Math.round(Math.cos(a) * d); inv[k] = 1 / (d * 4); }
  // quadrado de 64 m sem nada em pé nem nele nem em volta enxerga o céu todo: nem faz a conta. na roça isso é quase o bloco inteiro
  const Q = lado >> 4, cheio = new Uint8Array(Q * Q);
  for (let j = 0; j < lado; j++) for (let i = 0; i < lado; i++) if (topo[j * lado + i]) cheio[(j >> 4) * Q + (i >> 4)] = 1;
  const temEmVolta = (a, b) => { for (let j = b - 1; j <= b + 1; j++) for (let i = a - 1; i <= a + 1; i++) if (i >= 0 && j >= 0 && i < Q && j < Q && cheio[j * Q + i]) return true; return false; };
  ceu.fill(255);
  for (let b = 0; b < 16; b++) for (let a = 0; a < 16; a++) {
    if (!temEmVolta(a + (folga >> 4), b + (folga >> 4))) continue;
    for (let j = b * 16; j < b * 16 + 16; j++) for (let i = a * 16; i < a * 16 + 16; i++) {
      const o = (j + folga) * lado + i + folga;
      let soma = 0;
      for (let k = 0; k < 40; k += 5) {
        let t = 0;
        for (let q = k; q < k + 5; q++) { const h = topo[o + pulo[q]] * inv[q]; if (h > t) t = h; }
        soma += 1 / (1 + t * t);
      }
      ceu[j * 256 + i] = Math.round((soma / 8) * 255);
    }
  }
  for (let k = 0; k < 65536; k++) poste[k] = Math.min(255, luz[k] * 150);
  return { poste, ceu };
}

/** Quão perto da areia da praia cada canto tá (255 = em cima, 0 = 48 m pra lá). É ela que invade calçada, guia e sarjeta. */
export function mapaAreia(em) {
  const F = 6, L = 128 + F * 2, d = new Uint8Array(L * L).fill(F + 1);
  for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) {
    const x = i - F, z = j - F, dx = x < 0 ? -1 : x > 127 ? 1 : 0, dz = z < 0 ? -1 : z > 127 ? 1 : 0, b = em(dx, -dz);
    if (b?.s.piso[(z - dz * 128) * 128 + x - dx * 128] === 1) d[j * L + i] = 0;
  }
  for (let j = 1; j < L; j++) for (let i = 1; i < L; i++) { const k = j * L + i; d[k] = Math.min(d[k], d[k - 1] + 1, d[k - L] + 1); }
  for (let j = L - 2; j >= 0; j--) for (let i = L - 2; i >= 0; i--) { const k = j * L + i; d[k] = Math.min(d[k], d[k + 1] + 1, d[k + L] + 1); }
  const r = new Uint8Array(256 * 256);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    const u = (i - 0.5) / 2 + F, v = (j - 0.5) / 2 + F, a = Math.floor(u), c = Math.floor(v), f = u - a, g = v - c, k = c * L + a;
    r[j * 256 + i] = 255 * Math.max(0, 1 - ((d[k] * (1 - f) + d[k + 1] * f) * (1 - g) + (d[k + L] * (1 - f) + d[k + L + 1] * f) * g) / F);
  }
  return r;
}
// RNCWEB
