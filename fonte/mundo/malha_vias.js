// Asfalto, cruzamento, calçada, meio-fio, acostamento, canteiro e ponte numa malha só por bloco.
import { Montador, triangular, subdividir, porQuadra, limparAnel } from './montador.js';
import { viasPerto } from './vizinhanca.js';

export const T = { fita: 0, cruz: 1, calcada: 2, guia: 3, acostamento: 4, canteiro: 5, ilha: 6, concreto: 7, faixa: 8, lomba: 9, aco: 10, refletor: 11 };
const GUIA = 0.15, VAO_POSTE = 4, COSPE = 3.8;

/** Posição, direção e índice do segmento em qualquer metro da via. */
export function emVia(v, s, r = {}) {
  const { c, p } = v, n = c.length;
  let a = 0, b = n - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (c[m] <= s) a = m; else b = m; }
  const d = c[b] - c[a] || 1, f = (s - c[a]) / d;
  r.x = p[a * 2] + (p[b * 2] - p[a * 2]) * f;
  r.z = p[a * 2 + 1] + (p[b * 2 + 1] - p[a * 2 + 1]) * f;
  r.tx = (p[b * 2] - p[a * 2]) / d;
  r.tz = (p[b * 2 + 1] - p[a * 2 + 1]) / d;
  r.y = v.z ? v.z[a] + (v.z[b] - v.z[a]) * f : 0;
  r.i = a;
  return r;
}

/** Direção suavizada: sem isso cada vértice do OSM vira uma quina na faixa pintada. */
function direcao(v, s, r) {
  emVia(v, s, r);
  const a = emVia(v, Math.max(s - 1.4, 0), {}), b = emVia(v, Math.min(s + 1.4, v.L), {}), l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  if (l > 0.5) { r.tx = (b.x - a.x) / l; r.tz = (b.z - a.z) / l; }
  return r;
}

/**
 * O mapa guarda curva como um punhado de retas, e a faixa amarela mostrava cada quina. Aqui sai o quanto o miolo da pista
 * foge da reta pra virar curva de verdade: o eixo de metro em metro, borrado duas vezes. A borda não mexe, ela é da guia.
 */
function curvar(v) {
  const n = Math.floor(v.L) + 1;
  if (n < 14 || v.c.length < 3) return null;
  const r = {}, eixo = new Float32Array(n * 2), R = 4;
  for (let i = 0; i < n; i++) { emVia(v, i, r); eixo[i * 2] = r.x; eixo[i * 2 + 1] = r.z; }
  let a = eixo;
  for (let volta = 0; volta < 2; volta++) {
    const b = new Float32Array(a);
    for (let i = 1; i < n - 1; i++) {
      const k = Math.min(R, i, n - 1 - i);
      let x = 0, z = 0;
      for (let q = -k; q <= k; q++) { x += a[(i + q) * 2]; z += a[(i + q) * 2 + 1]; }
      b[i * 2] = x / (2 * k + 1); b[i * 2 + 1] = z / (2 * k + 1);
    }
    a = b;
  }
  let maior = 0;
  const teto = v.meia * 0.3, d = a.map((q, i) => q - eixo[i]);
  for (let i = 0; i < n; i++) {
    const h = Math.hypot(d[i * 2], d[i * 2 + 1]), k = suave(Math.min(i - v.t0, v.t1 - i) / 9) * (h > teto ? teto / h : 1);
    d[i * 2] *= k; d[i * 2 + 1] *= k;
    maior = Math.max(maior, h * k);
  }
  if (maior < 0.025) return null;
  return (q) => { const u = limitar(q, 0, n - 1.001), i = Math.floor(u), f = u - i; return [d[i * 2] + (d[i * 2 + 2] - d[i * 2]) * f, d[i * 2 + 1] + (d[i * 2 + 3] - d[i * 2 + 1]) * f]; };
}

// Terceira Ponte: meio do vão central (z do mundo) e metade dele. são 260 m livres, é por ali que o navio entra
const MEIO = -2340, VAO = 130;
const suave = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)), limitar = (x, a, b) => Math.min(Math.max(x, a), b), saturar = (x) => limitar(x, 0, 1);

/** Quanto o miolo da pista tem que subir ou descer pra rua não virar valeta (nem lombo) entre um nó e outro do relevo. */
function concerta(H, x, z, lx, lz) {
  const c = H.em(x, z), corda = (H.em(x + lx, z + lz) + H.em(x - lx, z - lz)) / 2, d = c - corda;
  return Math.max(limitar(d, -0.015, 0.06), d - 0.12) - d;
}

/** Eixo da rua que sai da cabeceira, já em curva: a rampa reta ia pousar no quintal do vizinho. Para na próxima ponte. */
function saida(vs, no, x, z, dx, dz, teto) {
  const p = [x, z], s = [0], ruas = [], nos = new Map([[no, 0]]), por = (a, b) => { const l = Math.hypot(a - p.at(-2), b - p.at(-1)); if (l > 0.05) { p.push(a, b); s.push(s.at(-1) + l); } };
  let antes = null;
  while (s.at(-1) < teto) {
    let melhor = null, reto = 0.55;
    for (const v of vs) for (const ida of [true, false]) {
      if (v === antes || (ida ? v.a : v.b) !== no) continue;
      const n = v.c.length, i = ida ? 0 : n - 1, r = emVia(v, ida ? Math.min(6, v.L) : Math.max(v.L - 6, 0)), a = r.x - v.p[i * 2], b = r.z - v.p[i * 2 + 1], q = (a * dx + b * dz) / (Math.hypot(a, b) || 1);
      if (q > reto) { reto = q; melhor = [v, ida, n]; }
    }
    if (!melhor || melhor[0].ponte) { if (!melhor) por(p.at(-2) + dx * (teto - s.at(-1)), p.at(-1) + dz * (teto - s.at(-1))); break; }
    const [v, ida, n] = melhor;
    ruas.push(v);
    for (let k = 1; k < n && s.at(-1) < teto; k++) { const i = ida ? k : n - 1 - k; por(v.p[i * 2], v.p[i * 2 + 1]); }
    const u = p.length, l = Math.hypot(p[u - 2] - p[u - 4], p[u - 1] - p[u - 3]) || 1;
    dx = (p[u - 2] - p[u - 4]) / l; dz = (p[u - 1] - p[u - 3]) / l;
    no = ida ? v.b : v.a; antes = v;
    if (s.at(-1) < teto) nos.set(no, s.at(-1));
  }
  return { p, s, ruas, nos };
}

const BOCA = 28, rampa = (c, a) => { if (a < 0) return c.y + c.sobe * a; const t = a / c.R, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * c.y + (t3 - 2 * t2 + t) * c.R * c.sobe + (3 * t2 - 2 * t3) * c.y1 + (t3 - t2) * c.R * c.sobe1; };

/** Rua que passa perto da rampa sem fazer parte dela. A pista de baixo do viaduto fica no chão; a que nasce na rampa sai com a cota do nó e volta pro terreno em 28 m. */
function deFora(vs, c, la) {
  const l = [], puxa = (no) => { const a = c.nos.get(no); return a == null || a >= c.R ? 0 : (rampa(c, a) - la(a)) * (1 - suave((a / c.R - 0.7) / 0.3)); };
  let { x0, x1, z0, z1 } = c;
  for (const v of vs) {
    if (v.ponte || c.ruas.includes(v)) continue;
    const da = puxa(v.a), db = puxa(v.b), f = v.meia + 4;
    for (let i = 0; i < v.c.length - 1; i++) {
      const x = v.p[i * 2], z = v.p[i * 2 + 1], u = v.p[i * 2 + 2], w = v.p[i * 2 + 3], e = [Math.min(x, u) - f, Math.max(x, u) + f, Math.min(z, w) - f, Math.max(z, w) + f];
      const boca = (Math.abs(da) > 0.05 && v.c[i] < BOCA) || (Math.abs(db) > 0.05 && v.L - v.c[i + 1] < BOCA);
      if (!boca && (e[1] < c.x0 || e[0] > c.x1 || e[3] < c.z0 || e[2] > c.z1)) continue;
      if (boca) { x0 = Math.min(x0, e[0]); x1 = Math.max(x1, e[1]); z0 = Math.min(z0, e[2]); z1 = Math.max(z1, e[3]); }
      l.push({ x, z, bx: u - x, bz: w - z, l: (u - x) ** 2 + (w - z) ** 2 || 1, m: v.meia, s: v.c[i], d: v.c[i + 1] - v.c[i], L: v.L, da, db });
    }
  }
  Object.assign(c, { x0, x1, z0, z1 });
  return l;
}

/**
 * O relevo é de 8 em 8 m, a cabeceira da ponte não. Então quem manda na chegada é uma rampa: sai do tabuleiro com a cota e
 * a inclinação dele e pousa no terreno com a inclinação do terreno. Já tentei puxar o chão pra cota da cabeceira (degrau de
 * 12% lá na frente), só somar a diferença (dava lombada), rampa de tamanho fixo (17% na saída da Terceira) e tamanho pelo desnível
 * (regradava a avenida inteira à toa). Fica a menor que não dá tranco, e quem passa embaixo do viaduto não sobe junto.
 */
export function comCabeceiras(H, vs) {
  const cab = [], rua = new Set(), TETO = 76;
  for (const v of vs) if (!v.ponte) rua.add(v.a).add(v.b);
  for (const v of vs) if (v.ponte) for (const [k, q, no] of [[0, 1, v.a], [v.c.length - 1, v.c.length - 2, v.b]]) {
    const x = v.p[k * 2], z = v.p[k * 2 + 1], tx = v.p[q * 2] - x, tz = v.p[q * 2 + 1] - z, l = Math.hypot(tx, tz) || 1, c = { x, z, tx: tx / l, tz: tz / l, y: v.z[k], sobe: (v.z[k] - v.z[q]) / l, meia: v.meia };
    if (!rua.has(no) && Math.abs(c.y - H.em(x, z)) > 2.4) continue;
    Object.assign(c, saida(vs, no, x, z, -c.tx, -c.tz, TETO));
    const onde = (r) => { let i = 1; while (i < c.s.length - 1 && c.s[i] < r) i++; const l = c.s[i] - c.s[i - 1] || 1, f = (r - c.s[i - 1]) / l, u = c.p[i * 2] - c.p[i * 2 - 2], w = c.p[i * 2 + 1] - c.p[i * 2 - 1]; return [c.p[i * 2 - 2] + u * f, c.p[i * 2 - 1] + w * f, u / l, w / l]; };
    const la = (r) => { const q = onde(r); return H.em(q[0], q[1]); }, fim = c.s.at(-1);
    if (fim < 8) continue;
    // nota 1 é o limite: curva vertical de 1/170 e 5% de tombo onde ela pousa
    let nota = 1e9;
    for (let R = Math.min(12, fim - 1); R <= fim - 1 && nota > 1; R += 4) {
      const y1 = la(R), m = (la(R + 1) - la(R - 1)) / 2, d = (6 * (y1 - c.y)) / R, q = onde(R), k = Math.max(Math.abs(d - 4 * c.sobe - 2 * m) / R / 0.006, Math.abs(2 * c.sobe + 4 * m - d) / R / 0.006, Math.abs(H.em(q[0] - q[3] * c.meia, q[1] + q[2] * c.meia) - H.em(q[0] + q[3] * c.meia, q[1] - q[2] * c.meia)) / c.meia / 0.1);
      if (k < nota) { nota = k; c.R = R; c.y1 = y1; c.sobe1 = m; }
    }
    if (Math.abs(c.y1 - c.y) >= c.R * 0.3) continue;
    const f = c.meia + 7;
    c.x0 = c.z0 = 1e9; c.x1 = c.z1 = -1e9;
    for (let i = 0; i < c.p.length; i += 2) { c.x0 = Math.min(c.x0, c.p[i] - f); c.x1 = Math.max(c.x1, c.p[i] + f); c.z0 = Math.min(c.z0, c.p[i + 1] - f); c.z1 = Math.max(c.z1, c.p[i + 1] + f); }
    c.fora = deFora(vs, c, la);
    cab.push(c);
  }
  if (!cab.length) return H;
  const em = (x, z) => {
    let soma = 0, peso = 0, y = null;
    for (const c of cab) {
      if (x < c.x0 || x > c.x1 || z < c.z0 || z > c.z1) continue;
      const dx = x - c.x, dz = z - c.z;
      let a = -(dx * c.tx + dz * c.tz), lado = Math.abs(dx * c.tz - dz * c.tx);
      if (a > 0) {
        const { p, s } = c;
        lado = 1e9;
        for (let i = 1; i < s.length && s[i - 1] < c.R; i++) {
          const ax = p[i * 2 - 2], az = p[i * 2 - 1], bx = p[i * 2] - ax, bz = p[i * 2 + 1] - az, l = s[i] - s[i - 1], t = limitar(((x - ax) * bx + (z - az) * bz) / (l * l), 0, 1), d = Math.hypot(x - ax - bx * t, z - az - bz * t);
          if (d < lado) { lado = d; a = s[i - 1] + l * t; }
        }
      }
      let w = a < -6 || a >= c.R ? 0 : (1 - suave((lado - c.meia - 2.4) / 4.6)) ** 2 * (1 - suave(a < 0 ? (-a - 1.2) / 4.8 : (a / c.R - 0.7) / 0.3)), outra = 0;
      if (w <= 0 && !c.fora.length) continue;
      y ??= H.em(x, z);
      // na faixa da própria chegada a rampa manda sempre: degrau na ponta do tabuleiro é parede
      const solto = c.fora.length ? Math.max(suave((lado - c.meia - 0.2) / 2.6), a < 0 ? suave(-a / 1.2) : 0) : 0;
      if (solto > 0) {
        let g = 4, q = null, k = 0;
        for (const o of c.fora) { const u = limitar(((x - o.x) * o.bx + (z - o.z) * o.bz) / o.l, 0, 1), d = Math.hypot(x - o.x - o.bx * u, z - o.z - o.bz * u) - o.m; if (d < g) { g = d; q = o; k = u; } }
        if (q) { const s = (1 - suave((g - 0.6) / 3.4)) * solto, t = q.s + k * q.d; outra = s * (q.da * (1 - suave(t / BOCA)) + q.db * (1 - suave((q.L - t) / BOCA))); w *= 1 - s; }
      }
      soma += (w > 0 ? (rampa(c, a) - y) * w : 0) + outra; peso += w;
    }
    return y == null ? H.em(x, z) : y + soma / Math.max(peso, 1);
  };
  const perto = (x, z) => cab.some((c) => x > c.x0 - 4 && x < c.x1 + 4 && z > c.z0 - 4 && z < c.z1 + 4);
  return { em, cab, no: (i, j) => H.no(i, j), normal(x, z, e = 2) { if (!perto(x, z)) return H.normal(x, z, e); const dx = (em(x + e, z) - em(x - e, z)) / (2 * e), dz = (em(x, z + e) - em(x, z - e)) / (2 * e), l = Math.hypot(dx, 1, dz); return [-dx / l, 1 / l, -dz / l]; } };
}

/** Quebra-molas e faixa de pedestre do OSM grudados na via certa. */
export function detalhes(b, vs) {
  const { ot, oxy } = b.s, l = vs.map(() => []), perto = viasPerto(vs, 6);
  for (let k = 0; k < ot.length; k++) {
    if (ot[k] > 5) continue;
    const x = oxy[k * 2] / 16, z = 1024 - oxy[k * 2 + 1] / 16;
    let melhor = null, dm = 6;
    perto(x, z).forEach((i) => {
      const v = vs[i];
      if (v.ponte && ot[k] === 4) return;
      for (let j = 1; j < v.c.length; j++) {
        const ax = v.p[j * 2 - 2], az = v.p[j * 2 - 1], bx = v.p[j * 2] - ax, bz = v.p[j * 2 + 1] - az, t = Math.min(Math.max(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1), 0), 1), d = Math.hypot(x - ax - bx * t, z - az - bz * t);
        if (d < dm) { dm = d; melhor = [i, v.c[j - 1] + t * (v.c[j] - v.c[j - 1])]; }
      }
    });
    if (melhor) l[melhor[0]].push({ tipo: ot[k], s: melhor[1] });
  }
  return l;
}

export const perfilLomba = (d, meio, alt) => (Math.abs(d) >= meio ? 0 : alt * Math.cos((d / meio) * Math.PI * 0.5) ** 2);

/** todas: as vias daqui mais as que invadem a divisa, só pra guarda-corpo não fechar a pista dos outros. */
export function malhaVias(vs, det, cz, gs, H, chaoBaixo, todas = vs, oz = 0) {
  const m = new Montador(32, 6000), col = [], muros = [], pilares = [], vizinhas = viasPerto(todas, 6);
  const vert = (x, y, z, v, u, meia, d0, d1, t, piso, f, c, nx = 0, ny = 1, nz = 0) => {
    const k = m.novo(), o = k * 8, h = o * 2, q = o * 4;
    m.f[o] = x; m.f[o + 1] = y; m.f[o + 2] = z; m.f[o + 3] = v;
    m.h[h + 8] = Math.round(u * 1024); m.h[h + 9] = Math.round(meia * 1024);
    m.uh[h + 10] = Math.min(Math.max(Math.round(d0 * 64), 0), 65535); m.uh[h + 11] = Math.min(Math.max(Math.round(d1 * 64), 0), 65535);
    m.u[q + 24] = t; m.u[q + 25] = piso; m.u[q + 26] = f; m.u[q + 27] = c;
    m.i[q + 28] = nx * 127; m.i[q + 29] = ny * 127; m.i[q + 30] = nz * 127;
    return k;
  };
  const liga = (a, b, j) => m.quad(a[j], a[j + 1], b[j + 1], b[j]);
  const anda = (fn) => { const a = m.idx.length; fn(); for (let i = a; i < m.idx.length; i += 3) col.push(i); };

  // onde tem meio-fio de verdade, em quadradinho de 1 m. beirada de fita que encosta em asfalto não ganha sarjeta
  const guiado = new Uint8Array(gs.tipo.length ? 1 << 20 : 0);
  for (let k = 0; k < gs.tipo.length; k++) for (let i = gs.ini[k] + 1; i < gs.ini[k + 1]; i++) {
    const p = gs.p, ax = p[i * 2 - 2], az = p[i * 2 - 1], bx = p[i * 2] - ax, bz = p[i * 2 + 1] - az, n = Math.ceil(Math.hypot(bx, bz) * 1.6) || 1;
    for (let q = 0; q <= n; q++) { const x = Math.floor(ax + (bx * q) / n), z = Math.floor(az + (bz * q) / n); if (x >= 0 && z >= 0 && x < 1024 && z < 1024) guiado[z * 1024 + x] = 1; }
  }
  const temGuia = (x, z) => {
    if (!guiado.length || x < 1 || z < 1 || x > 1022 || z > 1022) return true;
    for (let j = Math.floor(z) - 1; j <= Math.floor(z) + 1; j++) for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) if (guiado[j * 1024 + i]) return true;
    return false;
  };

  // boca de rua de terra: é dali que o pneu arrasta barro pra cima do asfalto. sem isso as duas pistas acabavam num corte de estilete
  const bocas = [];
  for (const v of todas) if (!v.ponte && v.piso > 3 && v.t1 - v.t0 > 0.3) for (const [s, f, cruza] of [[v.t0, -1, v.cruzA], [v.t1, 1, v.cruzB]]) {
    if (cruza) { const r = emVia(v, s); bocas.push({ x: r.x, z: r.z, tx: r.tx * f, tz: r.tz * f, meia: v.meia, areia: v.piso === 5 }); }
  }
  /** Quanto barro chegou nesse ponto do cruzamento, de 0 a 1, e se é areia. */
  function barroEm(x, z, l) {
    let q = 0, areia = false;
    for (const b of l) {
      const dx = x - b.x, dz = z - b.z, a = Math.max(dx * b.tx + dz * b.tz, 0), lado = Math.max(Math.abs(dx * b.tz - dz * b.tx) - b.meia - a * 0.6, 0), k = 1 - a / COSPE - lado / 2.5;
      if (k > q) { q = k; areia = b.areia; }
    }
    return [q, areia];
  }

  /* ---------- fitas de rolamento ---------- */
  vs.forEach((v, iv) => {
    const trato = v.classe | (v.ruim ? 128 : 0), flags = v.faixas | (v.mao ? 8 : 0) | (v.urbana ? 16 : 0) | (v.rotatoria ? 32 : 0) | (v.ponte ? 64 : 0) | (v.alca ? 128 : 0);
    // por baixo do cruzamento passa uma tira lisa: qdo o polígono não fecha direito, abria cratera no asfalto
    if (!v.ponte) for (const [a, b] of [[0, Math.min(v.t0, v.L)], [Math.max(v.t1, 0), v.L]]) if (b - a > 0.4) forro(v, a, b);
    if (v.t1 - v.t0 < 0.3) { if (v.ponte) ponte(v, flags); return; }
    const esp = [];
    for (const d of det[iv]) {
      if (d.tipo === 4 && d.s > v.t0 + 2.5 && d.s < v.t1 - 2.5) esp.push({ s: d.s, meio: v.classe > 3 ? 0.95 : 1.85, tipo: T.lomba, alt: v.classe > 3 ? 0.08 : 0.1 });
      else if (d.tipo === 2 && v.t1 - v.t0 > 9) esp.push({ s: Math.min(Math.max(d.s, v.t0 + 3.2), v.t1 - 3.2), meio: 2, tipo: T.faixa, alt: 0 });
      else if (d.tipo === 1 && v.t1 - v.t0 > 18) for (const [q, s] of [[d.s < v.t0 + 14, v.t0 + 3.2], [d.s > v.t1 - 14, v.t1 - 3.2]]) if (q) esp.push({ s, meio: 2, tipo: T.faixa, alt: 0 });
    }
    esp.sort((a, b) => a.s - b.s);
    const limpos = esp.filter((e, i) => !i || e.s - e.meio > esp[i - 1].s + esp[i - 1].meio + 0.4);
    v.lombas = limpos.filter((e) => e.tipo === T.lomba);
    v.faixasPed = limpos.filter((e) => e.tipo === T.faixa).map((e) => e.s);
    // faixa colada na esquina empurra a retenção pra trás dela
    const recuo = (v.faixasPed.some((s) => s < v.t0 + 8) ? 32 : 0) | (v.faixasPed.some((s) => s > v.t1 - 8) ? 64 : 0);
    // retenção só pra quem cede a vez ou tem semáforo. avenida com PARE em toda esquina é coisa de quem nunca dirigiu
    const sinal = (perto) => det[iv].some((d) => d.tipo === 1 && perto(d.s)), piso = v.piso | (v.cedeA ? 8 : 0) | (v.cedeB ? 16 : 0) | (v.cedeA || sinal((s) => s < v.t0 + 14) ? 32 : 0) | (v.cedeB || sinal((s) => s > v.t1 - 14) ? 64 : 0);
    const trechos = [];
    let ini = v.t0;
    for (const e of limpos) {
      if (e.s - e.meio > ini + 0.05) trechos.push([ini, e.s - e.meio, null]);
      trechos.push([Math.max(e.s - e.meio, ini), Math.min(e.s + e.meio, v.t1), e]);
      ini = e.s + e.meio;
    }
    if (ini < v.t1 - 0.05) trechos.push([ini, v.t1, null]);
    const nl = v.meia > 5 ? 5 : 3, r = {}, curva = v.ponte ? null : curvar(v);
    // às vezes é o contrário: a rua de terra é a principal e o cruzamento inteiro é de barro. aí quem suja é a ponta da fita
    const deBarro = (s, cruza) => cruza && !v.ponte && v.piso < 3 && (emVia(v, limitar(s, 0, v.L), r), areaEm(r.x, r.z) > 3), sujaA = deBarro(v.t0 - 0.8, v.cruzA), sujaB = deBarro(v.t1 + 0.8, v.cruzB);
    for (const [a, b, e] of trechos) {
      const cortes = [a];
      if (e?.tipo === T.lomba) for (let k = 1; k < 8; k++) cortes.push(a + ((b - a) * k) / 8);
      else {
        for (let k = 0; k < v.c.length; k++) if (v.c[k] > a + 0.4 && v.c[k] < b - 0.4) cortes.push(v.c[k]);
      }
      cortes.push(b);
      const s = [cortes[0]];
      for (let k = 1; k < cortes.length; k++) {
        const g = cortes[k] - cortes[k - 1], n = Math.ceil(g / 6.5);
        for (let q = 1; q <= n; q++) s.push(cortes[k - 1] + (g * q) / n);
      }
      // entra um tiquinho por baixo do cruzamento pra não aparecer fresta de arredondamento
      if (!v.ponte) quebraNaLadeira(v, s);
      if (curva && !e) quebraNaCurva(curva, s);
      // emenda sem cruzamento (cabeceira de ponte, curva partida) entra mais: em ângulo sobrava uma cunha aberta do lado de fora
      // e só a pontinha afunda: antes o último gomo inteiro descia junto, e toda esquina dava um toc na suspensão
      const pontaA = a === v.t0, pontaB = b === v.t1;
      if (pontaA) s.unshift(a - (a > 0 ? 0.28 : 0.9));
      if (pontaB) s.push(b + (b < v.L ? 0.28 : 0.9));
      let ant = null;
      anda(() => {
        s.forEach((q, k) => {
          if ((k === 0 && pontaA) || (k === s.length - 1 && pontaB)) { emVia(v, Math.min(Math.max(q, 0), v.L), r); const passa = q < 0 ? q : Math.max(q - v.L, 0); r.x += r.tx * passa; r.z += r.tz * passa; } else direcao(v, q, r);
          const px = -r.tz, pz = r.tx, fim = Math.min(v.cruzA ? saturar((q - v.t0) / 16) : 1, v.cruzB ? saturar((v.t1 - q) / 16) : 1);
          const meio = v.ponte ? 0 : concerta(H, r.x, r.z, px * v.meia, pz * v.meia) * fim;
          const beira = v.ponte ? 0 : (temGuia(r.x - px * v.meia, r.z - pz * v.meia) ? 0 : 8) | (temGuia(r.x + px * v.meia, r.z + pz * v.meia) ? 0 : 16);
          const suja = (sujaA && q < v.t0 + 6) || (sujaB && q > v.t1 - 6) ? 128 : 0, agora = [], foge = e?.tipo === T.faixa ? null : curva?.(q), lom = e?.tipo === T.lomba ? perfilLomba(q - e.s, e.meio, e.alt) : 0, enterra = q < v.t0 || q > v.t1 ? 0.025 : 0;
          for (let i = 0; i < nl; i++) {
            // a beirada entra por baixo da guia, e mais ainda perto da esquina, onde o canto arredondado abre. antes sobrava uma valeta entre o asfalto e o meio-fio
            const dentro = i && i < nl - 1, u = (i / (nl - 1) * 2 - 1) * (v.meia + (dentro || v.ponte ? 0 : beira & (i ? 16 : 8) ? 0.13 : 0.63 - 0.5 * fim)), dv = dentro ? foge : null, x = r.x + px * u + (dv ? dv[0] : 0), z = r.z + pz * u + (dv ? dv[1] : 0), bomba = Math.min((v.meia - Math.abs(u)) * 0.02, 0.07) * fim;
            const y = (v.ponte ? r.y : H.em(x, z)) + bomba + meio * (1 - (u / v.meia) ** 2) + lom * suave(Math.max((v.meia - Math.abs(u)) / 0.35 + 0.15, 0)) - enterra - (dentro || v.ponte ? 0 : 0.008);
            const n = v.ponte ? [0, 1, 0] : H.normal(x, z);
            agora.push(vert(x, y, z, e ? q - e.s : q + v.desl, u, v.meia, v.cruzA ? q - v.t0 : 900, v.cruzB ? v.t1 - q : 900, e ? e.tipo : T.fita, piso | suja, flags, trato | recuo | beira, n[0] - px * u * 0.004, n[1], n[2] - pz * u * 0.004));
          }
          if (ant) for (let i = 0; i < nl - 1; i++) m.quad(ant[i], ant[i + 1], agora[i + 1], agora[i]);
          ant = agora;
        });
      });
    }
    if (v.ponte) ponte(v, flags);
  });

  function quebraNaCurva(curva, s) {
    for (let k = 1; k < s.length;) {
      const a = s[k - 1], b = s[k], c = (a + b) / 2, [x0, z0] = curva(a), [x1, z1] = curva(b), [x, z] = curva(c);
      if (b - a > 2.4 && Math.hypot(x - (x0 + x1) / 2, z - (z0 + z1) / 2) > 0.03) s.splice(k, 0, c); else k++;
    }
  }

  /** Fileira a mais só onde o terreno dobra. Na planície a rua fica com meia dúzia de triângulo e tá ótimo. */
  function quebraNaLadeira(v, s) {
    const r = {}, y = (q, u) => { emVia(v, q, r); return H.em(r.x - r.tz * u, r.z + r.tx * u); };
    for (let k = 1; k < s.length;) {
      const a = s[k - 1], b = s[k], c = (a + b) / 2;
      if (b - a > 2.6 && [-v.meia, 0, v.meia].some((u) => Math.abs(y(c, u) - (y(a, u) + y(b, u)) / 2) > 0.016)) s.splice(k, 0, c); else k++;
    }
  }

  /** Passa um tanto da pista de cada lado: onde duas se juntam sobrava uma lasca de mato no meio do asfalto. */
  function forro(v, a, b) {
    const n = Math.max(1, Math.ceil((b - a) / 6)), r = {};
    let ant = null;
    anda(() => {
      for (let k = 0; k <= n; k++) {
        direcao(v, a + ((b - a) * k) / n, r);
        const agora = [-2, -1, 0, 1, 2].map((u) => { const aba = Math.abs(u) > 1, q = Math.sign(u) * (v.meia + (aba ? 1.35 : 0)), x = r.x - r.tz * q, z = r.z + r.tx * q, no = H.normal(x, z); return vert(x, H.em(x, z) - (aba ? 0.06 : 0.004), z, z, 0, 8, 0, 0, T.cruz, v.piso, 0, 4, no[0], no[1], no[2]); });
        if (ant) for (let i = 0; i < 4; i++) m.quad(ant[i], ant[i + 1], agora[i + 1], agora[i]);
        ant = agora;
      }
    });
  }

  /* ---------- pontes: laje, guarda-corpo e pilar ---------- */
  function ponte(v, flags) {
    const s = [0], r = {}, grande = /Terceira|Darcy Castello/.test(v.nome);
    for (let k = 1; k < v.c.length; k++) { const g = v.c[k] - v.c[k - 1], n = Math.ceil(g / 9); for (let q = 1; q <= n; q++) s.push(v.c[k - 1] + (g * q) / n); }
    const aoMeio = (z) => Math.abs(z + oz - MEIO), fino = Math.min(0.75 + v.meia * 0.09, 1.6);
    // viga caixão de balanço sucessivo: engrossa em cima do pilar grande e afina no meio do vão
    const fundo = (y, z) => {
      if (!grande) return fino;
      const d = aoMeio(z);
      return fino + (3.2 - fino) * suave((y - 12) / 20) + 8.6 * (d < VAO ? (d / VAO) ** 2.2 : Math.max(0, 1 - (d - VAO) / 80) ** 2);
    };
    for (const lado of [-1, 1]) {
      let ant = null, antS = 0;
      for (const q of s) {
        direcao(v, q, r);
        const px = -r.tz * lado, pz = r.tx * lado, y = r.y, gx = r.x + px * (v.meia + 0.05), gz = r.z + pz * (v.meia + 0.05), abre = (v.cruzA && q < 16 && naBoca(gx, gz, y)) || (v.cruzB && q > v.L - 16 && naBoca(gx, gz, y)) || noCaminho(v, gx, gz, y);
        // perfil: topo interno, topo externo, base externa da mureta, quina da laje, barriga
        const topo = abre ? 0.04 : 0.86, e = v.meia, perf = [[e, 0.02, -lado, 0], [e + 0.02, topo, 0, 1], [e + 0.11, topo, 0, 1], [e + 0.11, -0.35, lado, 0], [e * 0.72, -fundo(y, r.z), 0, -1], [0, -fundo(y, r.z), 0, -1]];
        const agora = perf.map(([o, h, nn, ny]) => vert(r.x + px * o, y + h, r.z + pz * o, q, o, v.meia, 0, 0, T.concreto, 1, flags, v.classe, Math.abs(nn) * px * (o === e ? -1 : 1), ny, Math.abs(nn) * pz * (o === e ? -1 : 1)));
        if (ant) {
          for (let i = 0; i < perf.length - 1; i++) lado > 0 ? m.quad(ant[i], ant[i + 1], agora[i + 1], agora[i]) : m.quad(ant[i], agora[i], agora[i + 1], ant[i + 1]);
          if (!abre && !ant.abre) muros.push(ant.x, ant.z, r.x + px * (e + 0.05), r.z + pz * (e + 0.05), Math.min(ant.y, y) - 0.3, Math.max(ant.y, y) + 1.1);
        }
        ant = agora;
        Object.assign(ant, { x: gx, z: gz, y, abre });
        antS = q;
      }
    }
    const alto = emVia(v, v.L / 2, {}).y, passo = grande ? (alto > 30 ? 62 : 40) : 26, n = Math.round(v.L / passo);
    for (let k = v.a < 0 ? 0 : 1; k < Math.max(n, 1); k++) {
      const q = (v.L * k) / n;
      direcao(v, q, r);
      const chao = Math.min(H.em(r.x, r.z), 1.5), alt = r.y - fundo(r.y, r.z);
      if (alt - chao < 1.6 || (grande && aoMeio(r.z) < VAO + 42)) continue;
      if (vs.some((o) => o !== v && !o.ponte && perto(o, r.x, r.z) < o.meia + 1.6)) continue;
      caixa(r.x, chao - 5, r.z, alt + 0.1, r.tx, r.tz, grande && alt > 20 ? 2.2 : 0.65, Math.min(v.meia * 0.66, 4.5), v);
      pilares.push(r.x, r.z, Math.max(v.meia * 0.5, 1), chao - 2, alt);
      if (grande && chao < 0.4) caixa(r.x, -3, r.z, 1.5, r.tx, r.tz, 3.4, v.meia * 0.95, v);
    }
    if (!grande) return;
    // os dois pilares que seguram o vão: par de paredes finas em cima de um bloco do tamanho de uma casa
    for (let k = 1; k < s.length; k++) {
      const d0 = aoMeio(direcao(v, s[k - 1], r).z) - VAO, d1 = aoMeio(direcao(v, s[k], r).z) - VAO;
      if (d0 * d1 > 0 || d0 === d1) continue;
      direcao(v, s[k - 1] + ((s[k] - s[k - 1]) * d0) / (d0 - d1), r);
      const alt = r.y - fundo(r.y, r.z);
      for (const l of [-3.6, 3.6]) caixa(r.x + r.tx * l, -6, r.z + r.tz * l, alt + 0.2, r.tx, r.tz, 0.75, v.meia * 0.78, v);
      caixa(r.x, -4, r.z, 2.6, r.tx, r.tz, 8, v.meia + 1.6, v);
      pilares.push(r.x, r.z, 4.5, -4, alt);
    }
    ciclovia(v, s, flags);
  }
  /** Ciclovia da Vida: passarela de aço pendurada do lado de fora, com grade alta dos dois lados. */
  function ciclovia(v, s, flags) {
    const r = {}, tira = (a, b, n) => { const q = (p, y) => vert(p.x, y, p.z, 0, 0, 1, 0, 0, T.concreto, 1, flags, v.classe, ...n); m.quad(q(a, a.y0), q(a, a.y1), q(b, b.y1), q(b, b.y0)); };
    const risco = (a, b, nx, nz) => { tira(a, b, [nx, 0, nz]); tira(b, a, [-nx, 0, -nz]); };
    let ant = null;
    for (const q of s) {
      direcao(v, q, r);
      if (r.y < 9) { ant = null; continue; }
      const px = -r.tz, pz = r.tx, em = (o) => ({ x: r.x + px * o, z: r.z + pz * o }), a = { d: em(v.meia + 0.12), f: em(v.meia + 3.1), y: r.y, px, pz };
      if (ant) {
        const chapa = (y, ny) => [[ant.d, ant.y], [ant.f, ant.y], [a.f, a.y], [a.d, a.y]].map(([p, h]) => vert(p.x, h + y, p.z, 0, 0, 1, 0, 0, T.concreto, 1, flags, v.classe, 0, ny, 0)), c = chapa(-0.1, 1), b = chapa(-0.3, -1);
        m.quad(c[0], c[1], c[2], c[3]);
        m.quad(b[0], b[3], b[2], b[1]);
        for (const [y0, y1] of [[-0.3, 0.1], [1.05, 1.13], [2.62, 2.74]]) risco({ ...ant.f, y0: ant.y + y0, y1: ant.y + y1 }, { ...a.f, y0: a.y + y0, y1: a.y + y1 }, px, pz);
        for (let w = 0; w < 1; w += 0.25) {
          const x = ant.f.x + (a.f.x - ant.f.x) * w, z = ant.f.z + (a.f.z - ant.f.z) * w, y = ant.y + (a.y - ant.y) * w, e = 0.045, p = (l) => ({ x: x + r.tx * l, z: z + r.tz * l, y0: y - 0.1, y1: y + 2.74 });
          risco(p(-e), p(e), px, pz);
        }
      }
      ant = a;
    }
  }
  /** O ponto cai no asfalto do cruzamento da ponta da ponte? Só ali a mureta abre. */
  function naBoca(x, z, y) { return !cz.ini || (Math.abs(H.em(x, z) - y) <= 1.2 && areaEm(x, z) >= 0); }
  /** Piso do cruzamento que cobre esse ponto, -1 se não tem nenhum. */
  function areaEm(x, z) {
    if (!cz.ini) return -1;
    for (let k = 0; k < cz.tipo.length; k++) {
      if (cz.tipo[k] > 100) continue;
      let dentro = false;
      for (let a = cz.ini[k], f = cz.ini[k + 1], i = a, j = f - 1; i < f; j = i++) {
        const ax = cz.p[i * 2], az = cz.p[i * 2 + 1], bx = cz.p[j * 2], bz = cz.p[j * 2 + 1];
        if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) dentro = !dentro;
      }
      if (dentro) return cz.tipo[k];
    }
    return -1;
  }
  /** Tem outra pista passando aqui, na msm altura? */
  function noCaminho(v, x, z, y) {
    const r = {};
    return vizinhas(x, z).some((k) => {
      const o = todas[k];
      if (o.a === v.a && o.b === v.b) return false;
      const s = projeta(o, x, z, o.meia + 0.15);
      if (s < 0 || s < 0.05 || s > o.L - 0.05) return false;
      return Math.abs((o.ponte ? emVia(o, s, r).y : H.em(x, z)) - y) < 1.6;
    });
  }
  /** Metro da via mais perto do ponto, ou -1 se passar de `teto` de distância. */
  function projeta(o, x, z, teto) {
    let d = teto, s = -1;
    for (let j = 1; j < o.c.length; j++) {
      const ax = o.p[j * 2 - 2], az = o.p[j * 2 - 1], bx = o.p[j * 2] - ax, bz = o.p[j * 2 + 1] - az;
      if (Math.min(ax, ax + bx) - teto > x || Math.max(ax, ax + bx) + teto < x || Math.min(az, az + bz) - teto > z || Math.max(az, az + bz) + teto < z) continue;
      const t = Math.min(Math.max(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1), 0), 1), h = Math.hypot(x - ax - bx * t, z - az - bz * t);
      if (h < d) { d = h; s = o.c[j - 1] + t * (o.c[j] - o.c[j - 1]); }
    }
    return s;
  }
  /** A rua que passa aqui é de chão? Beira dela é capim, brita é coisa de rodovia. */
  function deTerra(x, z) {
    let d = 6, piso = 0;
    for (const k of vizinhas(x, z)) {
      const o = todas[k];
      if (o.ponte) continue;
      const s = projeta(o, x, z, o.meia + d);
      if (s < 0) continue;
      const q = perto(o, x, z) - o.meia;
      if (q < d) { d = q; piso = o.piso; }
    }
    return piso > 3;
  }
  /** Classe da rua que encosta neste meio-fio: 0 rodovia … 4 rua de bairro. */
  function ruaDe(x, z) {
    let d = 5, c = 9;
    for (const k of vizinhas(x, z)) { const o = todas[k]; if (projeta(o, x, z, o.meia + d) < 0) continue; const q = perto(o, x, z) - o.meia; if (q < d - 0.3 || (q < d + 0.3 && o.classe < c)) { d = Math.min(d, q); c = o.classe; } }
    return c;
  }
  function perto(o, x, z) {
    let d = 1e9;
    for (let j = 1; j < o.c.length; j++) {
      const ax = o.p[j * 2 - 2], az = o.p[j * 2 - 1], bx = o.p[j * 2] - ax, bz = o.p[j * 2 + 1] - az, t = Math.min(Math.max(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1), 0), 1);
      d = Math.min(d, Math.hypot(x - ax - bx * t, z - az - bz * t));
    }
    return d;
  }
  function caixa(x, y0, z, y1, tx, tz, a, l, v) {
    const c = [[-a, -l], [a, -l], [a, l], [-a, l]].map(([p, q]) => [x + tx * p - tz * q, z + tz * p + tx * q]);
    for (let i = 0; i < 4; i++) {
      const p = c[i], q = c[(i + 1) % 4], nx = (q[1] - p[1]), nz = -(q[0] - p[0]), k = Math.hypot(nx, nz), L = k;
      const w = [[p, y0, 0], [q, y0, L], [q, y1, L], [p, y1, 0]].map(([e, y, u]) => vert(e[0], y, e[1], u + i * 3.7, 0, 1, 0, 0, T.concreto, 1, 64, v.classe, nx / k, 0, nz / k));
      m.quad(w[0], w[3], w[2], w[1]);
    }
  }

  /* ---------- cruzamentos e canteiros ---------- */
  for (let k = 0; k < cz.tipo.length; k++) {
    const p = limparAnel(cz.p.subarray(cz.ini[k] * 2, cz.ini[k + 1] * 2)), t = cz.tipo[k];
    if (p.length < 6) continue;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    if (t < 3) for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
    const sujo = t < 3 ? bocas.filter((b) => b.x > x0 - 3 && b.x < x1 + 3 && b.z > z0 - 3 && b.z < z1 + 3) : [];
    const s = colada(p, sujo.length ? 2.4 : 9), sobe = t === 101 ? GUIA - 0.035 : t === 102 ? GUIA - 0.004 : 0.005, tipo = t === 101 ? T.canteiro : t === 102 ? T.ilha : T.cruz;
    const base = [], classe = t > 100 ? 4 : classeEm(p);
    for (let i = 0; i < s.p.length; i += 2) {
      const x = s.p[i], z = s.p[i + 1], n = H.normal(x, z);
      const [barro, areia] = sujo.length ? barroEm(x, z, sujo) : [0, false];
      base.push(vert(x, H.em(x, z) + sobe, z, z, 0, 8, 0, barro * 8, tipo, t > 100 ? 1 : t, areia ? 1 : 0, classe, n[0], n[1], n[2]));
    }
    anda(() => { for (let i = 0; i < s.t.length; i += 3) m.tri(base[s.t[i]], base[s.t[i + 1]], base[s.t[i + 2]]); });
  }

  /* ---------- calçadas, acostamentos e meio-fio de canteiro ---------- */
  for (let k = 0; k < gs.tipo.length; k++) {
    const jeito = gs.tipo[k], [P, W] = contorno(gs, k), n = W.length;
    let v = 0, ant = null;
    const mx = P[(n >> 1) * 2], mz = P[(n >> 1) * 2 + 1], mato = jeito ? 0 : deTerra(mx, mz) ? 1 : 0, linha = [], fecha = Math.hypot(P[0] - P[n * 2 - 2], P[1] - P[n * 2 - 1]) < 0.05;
    // calçadão da prefeitura com piso tátil é coisa de avenida da Grande Vitória. rua de bairro é cada dono com o seu gosto, e o sorteio dele vai no d0
    const vix = jeito === 1 && oz > -27000 && oz < 16000, dono = Math.abs(Math.round(P[0] * 7 + P[1] * 13)) % 997;
    for (let i = 0; i < n; i++) {
      const x = P[i * 2], z = P[i * 2 + 1], larg = W[i], pi = i ? i - 1 : fecha ? n - 2 : -1, ni = i < n - 1 ? i + 1 : fecha ? 1 : -1;
      let nx = 0, nz = 0, m1 = 1;
      const soma = (p, q) => { const dx = P[q * 2] - P[p * 2], dz = P[q * 2 + 1] - P[p * 2 + 1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l, l]; };
      const e = pi >= 0 ? soma(pi, i) : null, f = ni >= 0 ? soma(i, ni) : null;
      if (e && f) { nx = e[0] + f[0]; nz = e[1] + f[1]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; m1 = Math.min(1 / Math.max(nx * e[0] + nz * e[1], 0.35), 1.8); } else { const q = e ?? f; nx = q[0]; nz = q[1]; }
      if (i && e) v += e[2];
      const h = H.em(x, z), no = H.normal(x, z), l = larg * m1, x1 = x + nx * l, z1 = z + nz * l, w = Math.min(0.14, l), nobre = vix && larg > 1.9 && ruaDe(x, z) < 3 ? 1 : 4;
      if (jeito < 2) linha.push(x, z, larg);
      let q;
      const guia = jeito && [vert(x, h - 0.05, z, v, 0, larg, dono, 0, T.guia, 1, 16, nobre, -nx, 0.12, -nz), vert(x, h + GUIA - 0.012, z, v, 0.13, larg, dono, 0, T.guia, 1, 16, nobre, -nx * 0.7, 0.7, -nz * 0.7),
        vert(x + nx * 0.02, h + GUIA, z + nz * 0.02, v, 0.15, larg, dono, 0, T.guia, 1, 16, nobre, no[0], no[1], no[2]), vert(x + nx * w, h + GUIA, z + nz * w, v, 0.29, larg, dono, 0, T.guia, 1, 16, nobre, no[0], no[1], no[2])];
      if (jeito === 2) {
        q = guia;
        q.push(vert(x + nx * w, h + GUIA - 0.1, z + nz * w, v, 0.02, larg, 0, 0, T.guia, 1, 16, 4, nx, 0.1, nz));
        if (ant) { liga(ant, q, 0); liga(ant, q, 1); liga(ant, q, 3); anda(() => liga(ant, q, 2)); }
      } else if (jeito) {
        // calçada é quase plana de lado. quem sobe é o barranco, e ele não pode engolir o passeio
        const hx = H.em(x1, z1), topo = Math.max(h + limitar(hx - h, -0.07 * l, 0.07 * l), hx - 0.2 - GUIA);
        q = [...guia, vert(x + nx * w, h + GUIA, z + nz * w, v, w, larg, dono, 0, T.calcada, 1, 16, nobre, no[0], no[1], no[2]), vert(x1, topo + GUIA + 0.02, z1, v, larg, larg, dono, 0, T.calcada, 1, 16, nobre, no[0], no[1], no[2]),
          vert(x1, Math.min(hx, topo) - 0.9, z1, v, larg + 1, larg, dono, 0, T.calcada, 1, 16, nobre, nx, 0.2, nz)];
        q.pe = pe(x1, z1, nx, nz, topo + GUIA + 0.02, v);
        if (ant) {
          for (const j of [0, 1]) liga(ant, q, j);
          if (!arrimo(ant.pe, q.pe)) liga(ant, q, 5);
          anda(() => { liga(ant, q, 2); liga(ant, q, 4); });
        }
      } else {
        const cai = Math.min(1.5, larg * 1.3) * m1, x2 = x + nx * (l + cai), z2 = z + nz * (l + cai);
        q = [vert(x - nx * 0.12, h - 0.012, z - nz * 0.12, v, -0.12, larg, 0, 0, T.acostamento, 4, mato, 4, no[0], no[1], no[2]), vert(x1, H.em(x1, z1) - 0.05, z1, v, larg, larg, 0, 0, T.acostamento, 4, mato, 4, no[0], no[1], no[2]),
          vert(x2, chaoBaixo(x2, z2) - 0.07, z2, v, larg + 1.5, larg, 0, 0, T.acostamento, 4, mato, 4, no[0], no[1], no[2])];
        q.pe = pe(x1, z1, nx, nz, H.em(x1, z1) - 0.05, v);
        if (ant) { const muro = arrimo(ant.pe, q.pe); anda(() => { liga(ant, q, 0); if (!muro) liga(ant, q, 1); }); if (muro !== ant.muro) bochecha(ant, muro); q.muro = muro; }
      }
      ant = q;
    }
    if (linha.length > 9) defensa(linha, jeito);
  }

  function pe(x, z, nx, nz, y, v) { return { x, z, nx, nz, y, v, chao: Math.min(chaoBaixo(x + nx * 0.4, z + nz * 0.4), chaoBaixo(x, z)) - 0.3 }; }
  /** Aterro alto encostado na cidade não vira barranco, vira muro de arrimo. Antes era uma parede de grama em pé, coisa de labirinto. */
  function arrimo(a, b) {
    if (Math.max(a.y - a.chao, b.y - b.chao) < 1.5) return false;
    const ponto = (p, y, u) => vert(p.x + p.nx * u, y, p.z + p.nz * u, p.v, Math.min(y - p.chao, 30), 1, 0, 0, T.concreto, 2, 64, 1, p.nx, 0.03, p.nz), capa = (p, u) => vert(p.x + p.nx * u, p.y + 0.02, p.z + p.nz * u, p.v, u, 1, 0, 0, T.concreto, 1, 64, 1, 0, 1, 0);
    m.quad(ponto(a, a.y + 0.02, 0.16), ponto(a, a.chao, 0.16), ponto(b, b.chao, 0.16), ponto(b, b.y + 0.02, 0.16));
    m.quad(capa(a, -0.12), capa(a, 0.16), capa(b, 0.16), capa(b, -0.12));
    muros.push(a.x, a.z, b.x, b.z, Math.min(a.chao, b.chao), Math.min(a.y, b.y) - 0.5);
    return true;
  }
  /** Fecha o triângulo que sobra onde o barranco de grama encosta no muro. */
  function bochecha(q, muro) {
    const o = q[1] * 8, f = q[2] * 8, g = [m.f[o], m.f[o + 1], m.f[o + 2]], h = [m.f[f], m.f[f + 1], m.f[f + 2]], b = q.pe, l = [g, h, [b.x, b.chao, b.z]].map((e) => vert(e[0], e[1], e[2], b.v + Math.hypot(e[0] - b.x, e[2] - b.z), Math.min(e[1] - b.chao, 30), 1, 0, 0, T.concreto, 2, 64, 1, -b.nz, 0, b.nx));
    if (muro) m.tri(l[0], l[1], l[2]); else m.tri(l[0], l[2], l[1]);
  }

  /**
   * Beira de aterro: viga ondulada em poste na estrada, guarda-corpo de tubo na calçada. A ponta solta mergulha no chão,
   * que é como o DER termina quase todas. `q`: x, z e largura da beirada, com o barranco na direita de quem anda nela.
   */
  function defensa(q, calcada) {
    const c = [0];
    for (let i = 3; i < q.length; i += 3) c.push(c.at(-1) + Math.hypot(q[i] - q[i - 3], q[i + 1] - q[i - 2]));
    const L = c.at(-1), n = Math.round(L / VAO_POSTE);
    if (n < 3) return;
    const P = [];
    for (let i = 0, k = 0; i <= n; i++) {
      const s = (L * i) / n;
      while (k < c.length - 2 && c[k + 1] < s) k++;
      const f = (s - c[k]) / (c[k + 1] - c[k] || 1), o = k * 3, em = (e) => q[o + e] + (q[o + 3 + e] - q[o + e]) * f;
      P.push({ s, x: em(0), z: em(1), larg: em(2) });
    }
    P.forEach((p, i) => {
      const a = P[Math.max(i - 1, 0)], b = P[Math.min(i + 1, n)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      p.nx = -(b.z - a.z) / l; p.nz = (b.x - a.x) / l;
      const la = (d) => H.em(p.x + p.nx * d, p.z + p.nz * d), h = la(0);
      // fica na crista: acostamento que já virou barranco não segura poste
      p.o = calcada ? p.larg - 0.1 : 0.35;
      while (!calcada && p.o < p.larg + 0.3 && h - la(p.o + 0.25) < 0.22) p.o += 0.25;
      p.cai = calcada ? h - la(p.larg + 2.5) > 1.5 : h - Math.min(la(p.o + 2.5), la(p.o + 5)) > 1.8;
    });
    const vale = P.map((_, i) => P.slice(Math.max(i - 2, 0), i + 3).some((p) => p.cai)), recuo = P.map((p, i) => ((P[i - 1] ?? p).o + p.o * 2 + (P[i + 1] ?? p).o) / 4);
    P.forEach((p, i) => { p.x += p.nx * recuo[i]; p.z += p.nz * recuo[i]; p.y = H.em(p.x, p.z) + (calcada ? GUIA : -0.03); });
    for (let i = 0; i <= n; i++) {
      if (!vale[i]) continue;
      let j = i;
      while (j < n && vale[j + 1]) j++;
      if (j - i > 2) viga(P.slice(i, j + 1), calcada);
      i = j + 1;
    }
  }
  function viga(P, tubo) {
    const n = P.length - 1, preso = (p) => p.x < 0.5 || p.z < 0.5 || p.x > 1023.5 || p.z > 1023.5 || todas.some((o) => o.ponte && [0, o.c.length - 1].some((k) => Math.hypot(o.p[k * 2] - p.x, o.p[k * 2 + 1] - p.z) < o.meia + 4));
    const solta = tubo ? [false, false] : [!preso(P[0]), !preso(P[n])], perfil = tubo ? [[1.02, 0.03, 1.08, 0.03], [0.55, 0.02, 0.6, 0.02]] : [[0.75, 0, 0.6725, -0.083], [0.6725, -0.083, 0.595, 0], [0.595, 0, 0.5175, -0.083], [0.5175, -0.083, 0.44, 0]];
    const mergulha = (i) => { const d = Math.min(solta[0] ? i : 9, solta[1] ? n - i : 9); return d > 1 ? 0 : d ? 0.34 : 0.86; };
    const aco = (x, y, z, v, u, jeito, nx, ny, nz) => vert(x, y, z, v, u, 1, 0, 0, T.aco, jeito, 0, 4, nx, ny, nz);
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[i + 1], ya = a.y - mergulha(i), yb = b.y - mergulha(i + 1);
      perfil.forEach(([h0, d0, h1, d1], k) => {
        const [t0, t1] = tubo ? [h1, h0] : [h0, h1], [e0, e1] = tubo ? [d1, d0] : [d0, d1], u0 = tubo ? 0 : k / 4, u1 = tubo ? 1 : (k + 1) / 4;
        const f = [[a, ya, t0, e0, u0], [a, ya, t1, e1, u1], [b, yb, t1, e1, u1], [b, yb, t0, e0, u0]].map(([p, y, h, d, u]) => aco(p.x + p.nx * d, y + h, p.z + p.nz * d, p.s, u, tubo ? 2 : 1, -p.nx, 0, -p.nz));
        m.quad(f[0], f[3], f[2], f[1]);
      });
      const [t, r] = tubo ? [1.08, 1.02] : [0.75, 0.44], costas = [[a, ya, t], [a, ya, r], [b, yb, r], [b, yb, t]].map(([p, y, h]) => aco(p.x + p.nx * 0.035, y + h, p.z + p.nz * 0.035, p.s, 0.5, 0, p.nx, 0, p.nz));
      m.quad(costas[0], costas[1], costas[2], costas[3]);
      if (mergulha(i) < 0.5 && mergulha(i + 1) < 0.5) muros.push(a.x, a.z, b.x, b.z, Math.min(a.y, b.y) - 0.3, Math.max(a.y, b.y) + (tubo ? 1.1 : 0.82));
    }
    P.forEach((p, i) => {
      if (mergulha(i) > 0.5) return;
      const tx = p.nz, tz = -p.nx, alto = p.y - mergulha(i) + (tubo ? 1.05 : 0.7), la = tubo ? 0.03 : 0.055, fu = tubo ? [-0.02, 0.05] : [0.04, 0.19];
      const quina = [[-la, fu[0]], [la, fu[0]], [la, fu[1]], [-la, fu[1]]].map(([t, d]) => [p.x + tx * t + p.nx * d, p.z + tz * t + p.nz * d]);
      for (let k = 0; k < 4; k++) {
        const a = quina[k], b = quina[(k + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l;
        const f = [[a, p.y - 0.5], [b, p.y - 0.5], [b, alto], [a, alto]].map(([e, y]) => aco(e[0], y, e[1], p.s, 0.5, 0, nx, 0, nz));
        m.quad(f[0], f[3], f[2], f[1]);
      }
      // olho de gato em pé na viga: de noite é ele que conta que a estrada faz curva
      if (tubo || i % 3 !== 1 || mergulha(i)) return;
      for (const l of [-1, 1]) {
        const f = [[-0.05, 0.75], [0.05, 0.75], [0.05, 0.87], [-0.05, 0.87]].map(([d, h]) => vert(p.x + p.nx * (d - 0.03) + tx * l * 0.004, p.y + h, p.z + p.nz * (d - 0.03) + tz * l * 0.004, p.s, 0, 1, 0, 0, T.refletor, l > 0 ? 1 : 0, 0, 4, tx * l, 0, tz * l));
        if (l > 0) m.quad(f[0], f[1], f[2], f[3]); else m.quad(f[0], f[3], f[2], f[1]);
      }
    });
  }

  /** Cruzamento é da rua mais importante que passa nele: a massa e o tom vêm dela. */
  function classeEm(p) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, c = 9;
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
    const dentro = (x, z) => x > x0 - 4 && x < x1 + 4 && z > z0 - 4 && z < z1 + 4;
    for (const v of vs) if (v.classe < c && (dentro(v.p[0], v.p[1]) || dentro(v.p.at(-2), v.p.at(-1)))) c = v.classe;
    return c > 6 ? 4 : c;
  }
  /** Polígono com triângulo pequeno o bastante pra vestir a ladeira. Um tamanho só por polígono: cortar aresta por aresta não acaba nunca numa curva em S. */
  function colada(p, teto = 9) {
    const tri = triangular(p);
    for (const lim of [9, 4.5, 2.4]) {
      if (lim > teto) continue;
      const s = subdividir(p, tri, lim), q = s.p, t = s.t, aresta = (a, b) => torto(q[a * 2], q[a * 2 + 1], q[b * 2], q[b * 2 + 1]);
      let bom = lim < 3;
      if (!bom) { bom = true; for (let i = 0; bom && i < t.length; i += 3) bom = !(aresta(t[i], t[i + 1]) || aresta(t[i + 1], t[i + 2]) || aresta(t[i + 2], t[i])); }
      if (bom) return s;
    }
  }
  function torto(ax, az, bx, bz) { return Math.abs(H.em((ax + bx) / 2, (az + bz) / 2) - (H.em(ax, az) + H.em(bx, bz)) / 2) > 0.025; }

  /** Pontos e largura (m) de um trecho de guia, com ponto extra onde a ladeira dobra: reta de 60 m tem só as duas pontas no mapa. */
  function contorno(gs, k) {
    const P = [], W = [], a = gs.ini[k], b = gs.ini[k + 1], vai = (ax, az, aw, bx, bz, bw) => {
      const L = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2, mw = (aw + bw) / 2;
      if (L > 2.2 && (torto(ax, az, bx, bz) || (L > 14 && (torto(ax, az, mx, mz) || torto(mx, mz, bx, bz))))) { vai(ax, az, aw, mx, mz, mw); vai(mx, mz, mw, bx, bz, bw); } else { P.push(bx, bz); W.push(bw); }
    };
    P.push(gs.p[a * 2], gs.p[a * 2 + 1]); W.push(gs.larg[a] / 20);
    for (let i = a + 1; i < b; i++) vai(gs.p[i * 2 - 2], gs.p[i * 2 - 1], gs.larg[i - 1] / 20, gs.p[i * 2], gs.p[i * 2 + 1], gs.larg[i] / 20);
    return [P, W];
  }
  const malha = m.fechar(), f32 = new Float32Array(malha.v), u8 = new Uint8Array(malha.v), CORTE = [0, 0, 1, 2, 1, 1, 1, 0, 0, 0, 3, 3];
  const cru = malha.i;
  Object.assign(malha, porQuadra(cru, (k, p) => { p[0] = f32[k * 8]; p[1] = f32[k * 8 + 2]; }, (t) => { const o = cru[t * 3] * 32 + 24, c = CORTE[u8[o]]; return !c && u8[o + 2] & 64 ? 4 : c; }, 5)); // 4 = tabuleiro de ponte, que se vê de longe
  return { malha, cru, col: Uint32Array.from(col), muros: Float32Array.from(muros), pilares: Float32Array.from(pilares) };
}
// RNCWEB
