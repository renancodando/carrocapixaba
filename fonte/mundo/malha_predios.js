// Casas, prédios, galpões, igrejas, muros e caixas d'água. O desenho da fachada fica por conta do shader.
import { Montador, triangular, porQuadra } from './montador.js';
import { limitar, sorteador, semente2 } from '../base/matematica.js';
import { emVia } from './malha_vias.js';

export const P = { casa: 0, alto: 1, medio: 2, galpao: 3, igreja: 4, muro: 5, grade: 6, telha: 7, laje: 8, tanque: 9, metal: 10, reboco: 11, palha: 12, choque: 13 };
// o que cada andar repete de janela em janela. a mesma tabela mora no predios.glsl: mexeu aqui, mexe lá
export const PADROES = [[7, 1, 1, 7], [7, 1, 9], [8, 1, 9], [4, 1], [8, 8, 4, 4], [7, 7, 1, 9, 1], [4, 4, 9], [13]];
export const MIUDO = { vidro: 0, alvenaria: 1, ar: 2, toldo: 3, beiral: 4, n: 9 };
const TOLDOS = [[150, 28, 30], [24, 78, 120], [22, 96, 62], [206, 150, 40], [222, 218, 206], [70, 74, 80], [186, 84, 30]];

// peso na repetição: litoral capixaba é branco, creme e cinza. cor viva é exceção, senão vira cenário de novela
const CASAS = [[238, 235, 226], [238, 235, 226], [240, 240, 238], [240, 240, 238], [230, 221, 203], [230, 221, 203], [218, 208, 190], [218, 208, 190], [204, 196, 184], [204, 196, 184], [228, 208, 168], [212, 184, 150], [190, 200, 196], [178, 196, 204], [216, 192, 174], [190, 116, 88], [168, 172, 166]];
const TORRES = [[240, 239, 234], [240, 239, 234], [232, 227, 216], [232, 227, 216], [220, 211, 195], [208, 196, 176], [196, 190, 182], [178, 174, 168], [224, 214, 192], [160, 146, 130], [132, 128, 126], [214, 206, 200]];

/** Quem quiser saber de cada prédio pronto (a silhueta de longe usa isso pra sair da msm cor) se pendura aqui. */
export const olheiro = { predio: null };

export function malhaPredios(b, pr, gs, H, rua, vs = [], solo = (x, z) => H.em(x, z)) {
  const m = new Montador(24, 9000), paredes = [], grupos = [[], [], []], tanques = [], mastros = [], miudos = [], lumes = [];
  const poe = (tipo, x, y, z, nx, nz, larg, prof, c, sem) => miudos.push(x, y, z, Math.atan2(nx, nz), larg, prof, tipo, c[0] * 65536 + c[1] * 256 + c[2], sem);
  const ocup = new Uint8Array(512 * 512), topo = new Float32Array(256 * 256), balcao = new Uint8Array(512 * 512);
  const vert = (x, y, z, sem, nx, ny, nz, t, u, v, cor, and, larg, alt, ex) => {
    const k = m.novo(), o = k * 24, h = o / 2;
    m.h[h] = Math.round(x * 16); m.h[h + 1] = Math.round(y * 16); m.h[h + 2] = Math.round(z * 16); m.uh[h + 3] = sem;
    m.i[o + 8] = nx * 127; m.i[o + 9] = ny * 127; m.i[o + 10] = nz * 127; m.u[o + 11] = t;
    m.h[h + 6] = Math.round(u * 16); m.h[h + 7] = Math.round(v * 16);
    m.u[o + 16] = cor[0]; m.u[o + 17] = cor[1]; m.u[o + 18] = cor[2]; m.u[o + 19] = and;
    m.uh[h + 10] = Math.min(Math.round(larg * 16), 65535); m.u[o + 22] = Math.min(Math.round(alt * 2), 255); m.u[o + 23] = ex;
    return k;
  };
  // a obra da rua rebaixou o terreno em volta e o prédio ficava flutuando: alicerce desce até o chão que ficou
  const alicerce = (px, pz, qx, qz, y) => {
    const q = Math.ceil(Math.hypot(qx - px, qz - pz) / 3) || 1;
    for (let k = 0; k <= q; k++) y = Math.min(y, solo(px + ((qx - px) * k) / q, pz + ((qz - pz) * k) / q));
    return y;
  };
  // parede do ponto p pro q, com o lado de fora à direita de quem anda (anel anti-horário no mapa)
  const parede = (px, pz, qx, qz, y0, y1, zero, s, t, cor, and, alt, ex) => {
    const dx = qx - px, dz = qz - pz, L = Math.hypot(dx, dz);
    if (L < 0.08) return;
    const nx = -dz / L, nz = dx / L, a = vert(px, y0, pz, s, nx, 0, nz, t, 0, y0 - zero, cor, and, L, alt, ex), c = vert(qx, y0, qz, s, nx, 0, nz, t, L, y0 - zero, cor, and, L, alt, ex), d = vert(qx, y1, qz, s, nx, 0, nz, t, L, y1 - zero, cor, and, L, alt, ex), e = vert(px, y1, pz, s, nx, 0, nz, t, 0, y1 - zero, cor, and, L, alt, ex);
    m.quad(a, c, d, e);
  };
  const plano = (pts, s, t, cor, ex, eixo) => {
    const [a, bb, c] = pts, ux = bb[0] - a[0], uy = bb[1] - a[1], uz = bb[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const k = pts.map((p) => vert(p[0], p[1], p[2], s, nx, ny, nz, t, (p[0] - a[0]) * eixo[0] + (p[2] - a[2]) * eixo[1], ((p[0] - a[0]) * -eixo[1] + (p[2] - a[2]) * eixo[0]) / Math.max(ny, 0.3), cor, 0, 0, 0, ex));
    for (let i = 2; i < k.length; i++) m.tri(k[0], k[i - 1], k[i]);
  };
  const caixote = (cx, cz, ax, az, a, l, y0, y1, s, t, cor, tampa = P.laje, ex = 0) => {
    const c = [[-a, -l], [-a, l], [a, l], [a, -l]].map(([p, q]) => [cx + ax * p - az * q, cz + az * p + ax * q]);
    for (let i = 0; i < 4; i++) parede(c[i][0], c[i][1], c[(i + 1) % 4][0], c[(i + 1) % 4][1], y0, y1, y0, s, t, cor, 1, y1 - y0, ex);
    plano([...c].map((p) => [p[0], y1, p[1]]), s, tampa, cor, 0, [ax, az]);
  };

  const chao = (x, z) => b.s.piso[Math.min(127, Math.max(0, z >> 3)) * 128 + Math.min(127, Math.max(0, x >> 3))];
  const ordem = Array.from(pr.tipo, (_, i) => i);
  const folga = folgaDaRua(vs), praia = faixaDeAreia(vs, chao, rua);
  const vol = ordem.map((i) => pr.alt[i]);
  // planta de todo mundo antes de levantar parede, pra saber qual lado tem vizinho encostado
  const planta = new Uint8Array(512 * 512), lixo = new Float32Array(256 * 256);
  for (const i of ordem) { const q = Array.from({ length: pr.n[i] }, (_, k) => pr.ini[i] + k); ocupar(planta, lixo, q.map((k) => pr.p[k * 2]), q.map((k) => pr.p[k * 2 + 1]), i + 1, 1); }
  const livre = (ax, az, bx, bz, L) => {
    for (const f of [0.2, 0.5, 0.8]) for (const d of [2.4, 4]) { const x = ax + (bx - ax) * f - ((bz - az) / L) * d, z = az + (bz - az) * f + ((bx - ax) / L) * d; if (x >= 0 && z >= 0 && x < 1024 && z < 1024 && planta[(z >> 1) * 512 + (x >> 1)]) return false; }
    return true;
  };
  ordem.sort((x, y) => vol[y] - vol[x]);
  for (const i of ordem) {
    const a = pr.ini[i], n = pr.n[i], p = pr.p, reto = !!(pr.tipo[i] & 8);
    let h = pr.alt[i] / 2, t = pr.tipo[i] & 7;
    const sem = semente2(Math.round((b.bx * 1024 + p[a * 2]) * 4), Math.round((b.by * 1024 - p[a * 2 + 1]) * 4)), rnd = sorteador(sem), s = sem & 65535;
    const xs = [], zs = [];
    let lo = 1e9, hi = -1e9, med = 0, area = 0, cx = 0, cz = 0;
    for (let k = 0; k < n; k++) {
      const x = p[(a + k) * 2], z = p[(a + k) * 2 + 1], y = H.em(x, z);
      xs.push(x); zs.push(z);
      lo = Math.min(lo, y); hi = Math.max(hi, y); med += y / n; cx += x / n; cz += z / n;
    }
    for (let k = 0; k < n; k++) { const j = (k + 1) % n; area += xs[k] * zs[j] - xs[j] * zs[k]; lo = alicerce(xs[k], zs[k], xs[j], zs[j], lo); }
    // prédio em cima da ponte ou da pista é erro de cadastro, e o carro que pagava
    let invade = false;
    for (let k = 0; k < n && !invade; k++) { const j = (k + 1) % n, q = Math.ceil(Math.hypot(xs[j] - xs[k], zs[j] - zs[k]) / 2.5); for (let e = 0; e < q && !invade; e++) invade = folga(xs[k] + ((xs[j] - xs[k]) * e) / q, zs[k] + ((zs[j] - zs[k]) * e) / q) < -0.7; }
    if (invade) continue;
    area = Math.abs(area) / 2;
    if (area > 200 && med < 0.25 && chao(cx, cz) < 2) continue; // satélite viu navio atracado e jurou que era prédio
    if (t === 3 && area > 280 && chao(cx, cz) === 1) continue; // galpão em cima da areia é tenda de show que o satélite pegou no dia da foto
    if (area > 3500 && h < 24 && t < 3) t = 3; // planta de campo de futebol com seis andares não é apartamento, é galpão ou shopping
    if (pr.tipo[i] & 16) { // esse tem modelo próprio nos marcos. aqui fica só a parede de bater e a sombra no chão
      for (let k = 0; k < n; k++) { const j = (k + 1) % n; paredes.push(xs[k], zs[k], xs[j], zs[j], lo - 0.7, hi + h); }
      ocupar(ocup, topo, xs, zs, i + 1, h);
      continue;
    }
    const quiosque = t !== 1 && t !== 4 && ((area < 280 && chao(cx, cz) === 1) || (area < 900 && praia(cx, cz)));
    // a luz do balcão morre antes da divisa do bloco: o vizinho não sabe dela e ficava um corte reto na areia
    if (quiosque) { h = Math.min(h, 3.1); t = 0; lumes.push({ lx: cx, lz: cz, alt: 9, luz: limitar(Math.min(cx, cz, 1024 - cx, 1024 - cz) / 36, 0, 1) * 0.75 }); } // cadastrado como prédio médio, nascia um cubo branco cego no meio da areia
    else if (t === 0 && area < 45) h = Math.min(h, 3.3); // 28 m² com dois andares era um cubo branco no meio do gramado
    const zero = Math.min(med + 0.15, hi + 0.1), base = lo - 0.7, alto = zero + h, bruto = rnd();
    const tijolo = t === 0 && bruto > 0.95 && !quiosque, cor = (quiosque ? CASAS[2] : t === 1 || (t === 2 && h > 9) ? TORRES[(rnd() * TORRES.length) | 0] : tijolo ? [164, 96, 66] : CASAS[(rnd() * (t === 4 ? 10 : CASAS.length)) | 0]).map((c, _, l) => { const tom = (l.tom ??= 0.9 + rnd() * 0.12); return Math.min(255, Math.round(c * (tom + rnd() * 0.02))); });
    const andares = Math.max(1, Math.round(h / (t === 1 ? 3.05 : 3.0))), q = pr.cor[i], tel = [((q >> 11) & 31) * 8 + 4, ((q >> 5) & 63) * 4 + 2, (q & 31) * 8 + 4];
    const ini = m.idx.length;
    // telhado inclinado só qdo a planta é quase um retângulo; o resto vira laje, que aqui é o que mais tem mesmo
    const obb = retangulo(xs, zs), barro = tel[0] > tel[2] * 1.12 && tel[0] > tel[1] * 1.05, torta = t === 4 && area < 3.6 * obb.a * obb.l, cheia = area / (4 * obb.a * obb.l), inclina = t === 4 ? !torta : reto && obb.l > 2.4 && (t === 0 || (t === 3 && cheia > 0.93)) && (t !== 0 || barro || quiosque || rnd() < 0.55);
    const platibanda = inclina ? 0 : t === 1 ? 1.1 : t === 0 ? 0.25 : 0.7;
    const estilo = quiosque ? 7 : t === 1 ? [0, 0, 1, 1, 1, 2, 2, 3, 4, 5, 5, 6, 7][(rnd() * 13) | 0] : 0, ex = (tijolo ? 1 : 0) | (estilo << 2), pe = Math.min(Math.round(h * 2), 255) / 2 / andares;
    olheiro.predio?.(obb, zero, h + platibanda, cor);
    let ares = 14;
    // a frente recebe tinta, a lateral fica no reboco cru ou nem isso: o dinheiro acabou antes. bairro com os quatro lados pintados parecia condomínio
    const obra = t === 0 && !quiosque && !tijolo ? (s * 0.7548) % 1 : 1, cru = obra < 0.27 ? 8 : obra < 0.36 ? 1 : 0;
    const frentes = frentesDaRua(xs, zs, rua, t === 0);
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n, dx = xs[j] - xs[k], dz = zs[j] - zs[k], L = Math.hypot(dx, dz) || 1, frente = frentes[k];
      parede(xs[k], zs[k], xs[j], zs[j], base, alto + platibanda, zero, s, t, cor, andares, h, ex | frente | (!frente && !quiosque && (t === 0 || t === 2) && L > 2.4 && livre(xs[k], zs[k], xs[j], zs[j], L) ? 4 : 0) | (frente ? 0 : cru));
      paredes.push(xs[k], zs[k], xs[j], zs[j], base, alto);
      const nc = Math.max(1, Math.floor(L / 3.05 + 0.4)), lc = L / nc, ux = dx / L, uz = dz / L, em = (tipo, u, y, larg, prof, c) => poe(tipo, xs[k] + ux * u, y, zs[k] + uz * u, -uz, ux, larg, prof, c, s);
      if (t === 1 && L > 1.5) {
        const pad = PADROES[estilo], P = pad.length, claro = cor.map((c) => Math.min(255, Math.round(c * 0.4 + 146)));
        if (frente && nc > 2) for (let c = 0; c < nc; c++) {
          const tipo = pad[c % P];
          if (tipo !== 7 && tipo !== 8) continue;
          let f = c + 1;
          while (f < nc && pad[f % P] === tipo && f - c < 3) f++;
          for (let a = 1; a < andares; a++) em(tipo === 7 ? MIUDO.vidro : MIUDO.alvenaria, ((c + f) / 2) * lc, zero + a * pe, (f - c) * lc - 0.14, 1.25, tipo === 7 ? claro : cor);
          c = f - 1;
        }
        if (estilo !== 7) for (let a = 1; a < andares; a++) for (let c = 0; c < nc && ares; c++) if (pad[c % P] < 7 && rnd() < (frente ? 0.03 : 0.09)) { ares--; em(MIUDO.ar, (c + 0.5) * lc + (rnd() < 0.5 ? -0.9 : 0.9) * Math.min(1, lc / 3), zero + a * pe + 0.3, 0.86, 0.34, [226, 226, 220]); }
      } else if (t === 2 && L > 5) {
        if (frente) for (let c = 0; c + 1 < nc; c += 2) if (rnd() < 0.42) em(MIUDO.toldo, (c + 1) * lc, zero + pe * 0.85, 2 * lc - 0.25, 0.95 + rnd() * 0.5, TOLDOS[(rnd() * TOLDOS.length) | 0]);
        for (let a = 1; a < andares; a++) for (let c = 0; c < nc && ares; c++) if (rnd() < 0.1) { ares--; em(MIUDO.ar, (c + 0.5) * lc + 0.95, zero + a * pe + 0.35, 0.86, 0.34, [222, 222, 214]); }
      }
    }
    const cobre = ({ cx: ox, cz: oz, ax, az, a: ca, l: cl }, alto) => {
      const be = t === 3 ? 0.25 : quiosque ? 1.3 : 0.5, A = ca + be, B = cl + be, cai = t === 3 ? 0.14 : t === 4 ? 0.62 : barro ? 0.36 : 0.2, sobe = B * cai, y0 = alto - be * cai + 0.06, y1 = y0 + sobe, quatro = t === 0 && (rnd() < 0.55 || cheia < 0.94), rec = quatro ? Math.min(B, A * 0.95) : 0, mat = quiosque && rnd() < 0.6 ? P.palha : t === 3 || !barro && t === 0 ? P.metal : P.telha;
      const W = (u, v, y) => [ox + ax * u - az * v, y, oz + az * u + ax * v];
      const ct = mat === P.palha ? [168, 138, 92] : mat === P.telha && !barro ? [150, 92, 66] : tel, forro = mat === P.palha ? [120, 88, 52] : rnd() < 0.45 ? [232, 229, 220] : [104, 68, 42];
      const pecas = quatro && cheia < 0.985 && aguas(xs, zs, be);
      if (pecas) {
        for (const { nx, nz, p } of pecas.faces) {
          plano(p.map(([x, z, d]) => [x, y0 + d * cai, z]), s, mat, ct, 0, [nz, -nx]);
          const pe = p.filter((q) => q[2] < 0.02);
          if (pe.length > 1) { const [e, f] = [pe[0], pe[pe.length - 1]], L = Math.hypot(f[0] - e[0], f[1] - e[1]); if (L > 0.3) poe(MIUDO.beiral, (e[0] + f[0]) / 2, y0, (e[1] + f[1]) / 2, nx, nz, L, be, forro, s); }
        }
        plano(pecas.fora.map(([x, z]) => [x, y0, z]), s, mat, forro, 0, [ax, az]);
        return;
      }
      for (const g of [1, -1]) {
        const e = W(0, B * g, 0);
        poe(MIUDO.beiral, e[0], y0, e[2], -az * g, ax * g, 2 * A, be, forro, s);
        if (quatro) { const l = W(A * g, 0, 0); poe(MIUDO.beiral, l[0], y0, l[2], ax * g, az * g, 2 * B, be, forro, s); }
      }
      plano([W(-A, B, y0), W(A, B, y0), W(A - rec, 0, y1), W(-A + rec, 0, y1)], s, mat, ct, 0, [ax, az]);
      plano([W(A, -B, y0), W(-A, -B, y0), W(-A + rec, 0, y1), W(A - rec, 0, y1)], s, mat, ct, 0, [-ax, -az]);
      if (quatro) {
        plano([W(A, B, y0), W(A, -B, y0), W(A - rec, 0, y1)], s, mat, ct, 0, [az, -ax]);
        plano([W(-A, -B, y0), W(-A, B, y0), W(-A + rec, 0, y1)], s, mat, ct, 0, [-az, ax]);
      } else for (const g of [1, -1]) plano([W(-A * g, 0, y1), W(A * g, 0, y1), W(A * g, B * g, y0), W(-A * g, B * g, y0)], s, mat, forro, 0, [ax, az]);
      if (!quatro) for (const g of [1, -1]) {
        const A2 = ca * g, y2 = alto - 0.02;
        plano(g > 0 ? [W(A2, cl, y2), W(A2, -cl, y2), W(A2, 0, y2 + cl * cai)] : [W(A2, -cl, y2), W(A2, cl, y2), W(A2, 0, y2 + cl * cai)], s, P.reboco, cor, ex, [ax, az]);
      }
      if (t === 4) { // torre da igreja, na ponta que olha pra rua (chute honesto: a mais longe do meio do bloco)
        const g = (ox + ax * ca - 512) * ax + (oz + az * ca - 512) * az > 0 ? 1 : -1, tx = ox + ax * (ca + 0.2) * g, tz = oz + az * (ca + 0.2) * g, lt = Math.min(1.7, cl * 0.4), yt = y1 + 3.5 + h * 0.3;
        caixote(tx, tz, ax, az, lt, lt, base, yt, s, P.igreja, cor, P.laje, 4);
        for (let k = 0; k < 4; k++) { const f = [[-1, -1], [1, -1], [1, 1], [-1, 1]], u = f[k], w = f[(k + 1) % 4], Q = (e) => [tx + ax * e[0] * (lt + 0.15) - az * e[1] * (lt + 0.15), yt, tz + az * e[0] * (lt + 0.15) + ax * e[1] * (lt + 0.15)]; plano([Q(w), Q(u), [tx, yt + lt * 2.4, tz]], s, P.telha, [150, 88, 64], 0, [ax, az]); }
        caixote(tx, tz, ax, az, 0.06, 0.06, yt + lt * 2.3, yt + lt * 2.4 + 1.6, s, P.reboco, [240, 240, 236]);
        caixote(tx, tz, ax, az, 0.05, 0.45, yt + lt * 2.4 + 0.95, yt + lt * 2.4 + 1.1, s, P.reboco, [240, 240, 236]);
      }
    };
    if (inclina) cobre(obb, alto);
    else {
      const pts = new Float32Array(n * 2);
      xs.forEach((x, k) => { pts[k * 2] = x; pts[k * 2 + 1] = zs[k]; });
      const tri = triangular(pts), ks = xs.map((x, k) => vert(x, alto, zs[k], s, 0, 1, 0, P.laje, x - xs[0], zs[k] - zs[0], tel, 0, 0, 0, 0));
      for (let k = 0; k < tri.length; k += 3) m.tri(ks[tri[k]], ks[tri[k + 1]], ks[tri[k + 2]]);
      if (torta) {
        // telhado do retângulo inteiro numa planta em cruz dava beiral de quatro metros. laje na planta e a nave subindo no meio dela
        const c = miolo(xs, zs, obb, obb.a * 0.94, obb.l * 0.8, 0.3), sobe = 2.2 + h * 0.12;
        if (c) { caixote(c.x, c.z, obb.ax, obb.az, c.a, c.l, alto, alto + sobe, s, P.reboco, cor); cobre({ cx: c.x, cz: c.z, ax: obb.ax, az: obb.az, a: c.a, l: c.l }, alto + sobe); }
      }
      if (t === 1 && obb.l > 4) {
        const c = miolo(xs, zs, obb, Math.min(obb.a * 0.38, 5), Math.min(obb.l * 0.42, 3.6), 0.6), y = alto + 3.2 + rnd() * 2.6;
        if (c) {
          // casa de máquinas com laje de pingadeira por cima e o para-raios espetado. sem isso era um dado em cima do prédio
          caixote(c.x, c.z, obb.ax, obb.az, c.a, c.l, alto, y, s, P.reboco, cor, P.laje, 1);
          caixote(c.x, c.z, obb.ax, obb.az, c.a + 0.2, c.l + 0.2, y, y + 0.19, s, P.reboco, cor.map((q) => q * 0.86));
          mastros.push([c.x + obb.ax * c.a * 0.5, y + 0.19, c.z + obb.az * c.a * 0.5, 2.6 + ((s * 0.7548) % 1) * 2.6]);
        }
      } else if (t === 0 && area > 34 && rnd() < 0.62) {
        const x = obb.cx + obb.ax * obb.a * (rnd() - 0.5), z = obb.cz + obb.az * obb.a * (rnd() - 0.5), r = rnd(), c = folgaNaLaje(xs, zs, x, z) > 1 ? { x, z } : miolo(xs, zs, obb, 0.8, 0.8, 0.2);
        if (c) tanques.push([c.x, alto, c.z, r]);
      }
    }
    grupos[h > 9 || area > 420 ? 0 : 1].push([ini, m.idx.length]);
    ocupar(ocup, topo, xs, zs, i + 1, h);
    if (t === 2) ocupar(balcao, lixo, xs, zs, 0, 1);
  }

  const iniC = m.idx.length;
  for (const [x, y, z, alt] of mastros) { caixote(x, z, 1, 0, 0.05, 0.05, y, y + alt, 0, P.reboco, [120, 122, 122]); caixote(x, z, 0.707, 0.707, 0.3, 0.05, y + alt - 0.6, y + alt - 0.52, 0, P.reboco, [120, 122, 122]); }
  for (const [x, y, z, r] of tanques) {
    const R = 0.55 + r * 0.25, cor = r < 0.75 ? [28, 84, 160] : [186, 190, 188], s = 0, k = 9, pe = 0.35 + r * 0.6;
    for (let i = 0; i < k; i++) {
      const a0 = (-i / k) * 6.2832, a1 = (-(i + 1) / k) * 6.2832, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const q = [[c0, s0, 0], [c1, s1, 0], [c1, s1, 1], [c0, s0, 1]].map(([c, q2, t]) => vert(x + c * R * (0.86 + 0.14 * t), y + pe + t * 0.95, z + q2 * R * (0.86 + 0.14 * t), s, c, 0, q2, P.tanque, 0, t, cor, 0, 0, 0, 0));
      m.quad(q[0], q[1], q[2], q[3]);
      const t0 = vert(x + c0 * R, y + pe + 0.95, z + s0 * R, s, c0 * 0.3, 0.95, s0 * 0.3, P.tanque, 0, 1, cor, 0, 0, 0, 0), t1 = vert(x + c1 * R, y + pe + 0.95, z + s1 * R, s, c1 * 0.3, 0.95, s1 * 0.3, P.tanque, 0, 1, cor, 0, 0, 0, 0), t2 = vert(x, y + pe + 1.12, z, s, 0, 1, 0, P.tanque, 0, 1, cor, 0, 0, 0, 0);
      m.tri(t0, t1, t2);
    }
    caixote(x, z, 1, 0, R * 0.7, R * 0.7, y, y + pe, s, P.reboco, [150, 146, 140]);
  }

  const { patios, jardim } = muros(gs, H, ocup, balcao, parede, plano, paredes, b, chao, folga, praia, alicerce);
  grupos[2].push([iniC, m.idx.length]);
  // miudeza por último: de longe eu simplesmente não desenho esse grupo
  const qual = new Uint8Array(m.idx.length / 3);
  grupos.forEach((g, c) => { for (const [x, y] of g) qual.fill(c, x / 3, y / 3); });
  const malha = m.fechar(), h16 = new Int16Array(malha.v);
  Object.assign(malha, porQuadra(malha.i, (k, p) => { p[0] = h16[k * 12] / 16; p[1] = h16[k * 12 + 2] / 16; }, (t) => qual[t], 3));
  return { malha, paredes: Float32Array.from(paredes), topo, ocup, patios, jardim, lumes, miudos: Float32Array.from(miudos) };
}

/** Contorno convexo da planta, sem os cantinhos que cadastro de prefeitura adora. */
function casco(xs, zs) {
  const p = xs.map((x, k) => [x, zs[k]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), vira = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const meia = (l) => { const h = []; for (const q of l) { while (h.length > 1 && vira(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  const h = [...meia(p), ...meia([...p].reverse())];
  for (let k = 0; k < h.length && h.length > 3; k++) {
    const a = h[(k + h.length - 1) % h.length], b = h[k], c = h[(k + 1) % h.length], u = Math.hypot(b[0] - a[0], b[1] - a[1]), w = Math.hypot(c[0] - b[0], c[1] - b[1]);
    if (u < 0.7 || Math.abs(vira(a, b, c)) < 0.2 * u * w) { h.splice(k, 1); k = -1; }
  }
  return h;
}
/** Fica com o pedaço do polígono onde a·x + b·z <= c. */
function recorta(pol, a, b, c) {
  const s = [];
  pol.forEach((p, k) => {
    const q = pol[(k + 1) % pol.length], f = a * p[0] + b * p[1] - c, g = a * q[0] + b * q[1] - c;
    if (f <= 1e-6) s.push(p);
    if ((f > 1e-6 && g < -1e-6) || (f < -1e-6 && g > 1e-6)) { const e = f / (f - g); s.push([p[0] + (q[0] - p[0]) * e, p[1] + (q[1] - p[1]) * e]); }
  });
  return s;
}
/** Telhado de planta convexa: cada parede levanta sua água e quem manda em cada ponto é a mais baixa. Casa de esquina chanfrada ganhava um bico de telha de três metros. */
function aguas(xs, zs, be) {
  const h = casco(xs, zs), n = h.length, mx = h.reduce((s, p) => s + p[0], 0) / n, mz = h.reduce((s, p) => s + p[1], 0) / n;
  const lados = h.map((p, k) => { const q = h[(k + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = (q[1] - p[1]) / L, nz = (p[0] - q[0]) / L, g = (mx - p[0]) * nx + (mz - p[1]) * nz > 0 ? -1 : 1; return [nx * g, nz * g, (p[0] * nx + p[1] * nz) * g + be]; });
  // a malha sobe com a normal pra cima só se o anel girar pra esse lado
  const gira = (l) => (l.reduce((s, p, k) => { const q = l[(k + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? l.reverse() : l);
  const fora = gira(lados.reduce((p, l) => recorta(p, ...l), [[-3e3, -3e3], [3e3, -3e3], [3e3, 3e3], [-3e3, 3e3]]));
  if (fora.length < 3) return null;
  const faces = lados.map(([nx, nz, d], i) => ({ nx, nz, p: lados.reduce((p, [ox, oz, e], j) => (j === i ? p : recorta(p, ox - nx, oz - nz, e - d)), fora).map(([x, z]) => [x, z, d - x * nx - z * nz]) })).filter((f) => f.p.length > 2);
  return { faces, fora: [...fora].reverse() };
}
/** Fachada que olha pra rua ganha loja, portão e sacada; fundo de terreno não. Mas casa nenhuma é um cubo cego: sem parede pra rua, a que olha pra rua mais perto vira a frente. */
function frentesDaRua(xs, zs, rua, casa) {
  const n = xs.length, olha = (k, l) => {
    const j = (k + 1) % n, dx = xs[j] - xs[k], dz = zs[j] - zs[k], L = Math.hypot(dx, dz) || 1, mx = (xs[k] + xs[j]) / 2, mz = (zs[k] + zs[j]) / 2;
    return [l.find((d) => rua(mx - (dz / L) * d, mz + (dx / L) * d)) ?? 0, L];
  };
  const f = xs.map((_, k) => (olha(k, [4, 8, 12])[0] ? 2 : 0));
  if (!casa || f.some(Boolean)) return f;
  let nota = 0, q = -1;
  for (let k = 0; k < n; k++) { const [d, L] = olha(k, [18, 26, 36, 50]); if (L > 2.6 && L + (d ? 70 - d : 0) > nota) { nota = L + (d ? 70 - d : 0); q = k; } }
  if (q >= 0) f[q] = 2;
  return f;
}
/** Quanto o ponto tá pra dentro da planta. Negativo = já caiu da laje. */
function folgaNaLaje(xs, zs, x, z) {
  let d = 1e9, dentro = false;
  for (let k = 0, j = xs.length - 1; k < xs.length; j = k++) {
    const ex = xs[j] - xs[k], ez = zs[j] - zs[k], f = Math.min(Math.max(((x - xs[k]) * ex + (z - zs[k]) * ez) / (ex * ex + ez * ez || 1), 0), 1);
    d = Math.min(d, Math.hypot(x - xs[k] - ex * f, z - zs[k] - ez * f));
    if (zs[k] > z !== zs[j] > z && x < (ex * (z - zs[k])) / ez + xs[k]) dentro = !dentro;
  }
  return dentro ? d : -d;
}
/** Onde cabe uma caixa em cima da laje. Prédio em L ou triangular tem o centro do retângulo no vazio, e a casa de máquinas ficava voando. */
function miolo(xs, zs, { cx, cz, ax, az, a, l }, A, B, borda) {
  let r = null, nota = -1e9;
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
    const u = (i / 4) * a, v = (j / 4) * l, x = cx + ax * u - az * v, z = cz + az * u + ax * v, f = Math.min(folgaNaLaje(xs, zs, x, z), Math.hypot(A, B) + borda) - (Math.abs(i) + Math.abs(j)) * 0.05;
    if (f > nota) { nota = f; r = { x, z, a: A, l: B }; }
  }
  for (let q = 0; q < 7; q++, r.a *= 0.84, r.l *= 0.84) {
    if ([[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([s, t]) => folgaNaLaje(xs, zs, r.x + ax * r.a * s - az * r.l * t, r.z + az * r.a * s + ax * r.l * t) > borda)) return r.a > 0.75 && r.l > 0.75 ? r : null;
  }
  return null;
}
/** Menor retângulo que abraça a planta, girando pelas arestas. */
function retangulo(xs, zs) {
  let r = null, menor = 1e18;
  const n = xs.length;
  for (let k = 0; k < n; k++) {
    const j = (k + 1) % n, dx = xs[j] - xs[k], dz = zs[j] - zs[k], L = Math.hypot(dx, dz);
    if (L < 1) continue;
    const ax = dx / L, az = dz / L;
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (let q = 0; q < n; q++) {
      const u = xs[q] * ax + zs[q] * az, v = -xs[q] * az + zs[q] * ax;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    const A = (u1 - u0) * (v1 - v0);
    if (A < menor) {
      menor = A;
      const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2, a = (u1 - u0) / 2, l = (v1 - v0) / 2, cx = uc * ax - vc * az, cz = uc * az + vc * ax;
      r = a >= l ? { cx, cz, ax, az, a, l } : { cx, cz, ax: -az, az: ax, a: l, l: a };
    }
  }
  return r ?? { cx: xs[0], cz: zs[0], ax: 1, az: 0, a: 1, l: 1 };
}

/** Só a altura, com folga em volta: serve pros prédios dos blocos vizinhos na conta da luz do céu. */
export function alturaVizinha(topo, lado, folga, pr, ox, oz) {
  for (let i = 0; i < pr.tipo.length; i++) {
    const a = pr.ini[i], n = pr.n[i], h = pr.alt[i] / 2;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let k = 0; k < n; k++) { const x = pr.p[(a + k) * 2] + ox, z = pr.p[(a + k) * 2 + 1] + oz; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const i0 = Math.max(0, Math.round(x0 / 4) + folga), i1 = Math.min(lado, Math.round(x1 / 4) + folga), j0 = Math.max(0, Math.round(z0 / 4) + folga), j1 = Math.min(lado, Math.round(z1 / 4) + folga);
    for (let j = j0; j < j1; j++) for (let q = i0; q < i1; q++) topo[j * lado + q] = Math.max(topo[j * lado + q], h);
  }
}

/** Pinta a planta numa grade de 2 m (quem mora onde) e a altura numa de 4 m (pra sombra ambiente). */
function ocupar(ocup, topo, xs, zs, id, h) {
  const n = xs.length, zmin = Math.max(0, Math.floor(Math.min(...zs) / 2)), zmax = Math.min(511, Math.ceil(Math.max(...zs) / 2));
  for (let j = zmin; j <= zmax; j++) {
    const z = j * 2 + 1, c = [];
    for (let k = 0; k < n; k++) {
      const q = (k + 1) % n;
      if ((zs[k] > z) !== (zs[q] > z)) c.push(xs[k] + ((z - zs[k]) / (zs[q] - zs[k])) * (xs[q] - xs[k]));
    }
    c.sort((x, y) => x - y);
    for (let k = 0; k + 1 < c.length; k += 2) for (let i = Math.max(0, Math.round(c[k] / 2)); i < Math.min(512, Math.max(Math.round(c[k + 1] / 2), Math.round(c[k] / 2) + 1)); i++) {
      ocup[j * 512 + i] = 1 + (id % 255);
      const t = (j >> 1) * 256 + (i >> 1);
      topo[t] = Math.max(topo[t], h);
    }
  }
}

/** Metros até a beirada do asfalto mais perto (negativo = em cima da pista). Só enxerga 16 m em volta. */
function folgaDaRua(vs) {
  // casa e muro só perguntam de dentro do bloco: duas células de sobra em volta e pronto
  const N = 68, g = new Array(N * N), r = {}, cel = (q) => (q >> 4) + 2;
  for (const v of vs) for (let q = 0; q < v.L + 3; q += 3) { emVia(v, Math.min(q, v.L), r); const i = cel(r.x), j = cel(r.z); if (i >= 0 && j >= 0 && i < N && j < N) (g[j * N + i] ??= []).push(r.x, r.z, v.meia); }
  return (x, z) => {
    let m = 16;
    const a = cel(x), b = cel(z), i1 = Math.min(N - 1, a + 1), j1 = Math.min(N - 1, b + 1);
    for (let j = Math.max(0, b - 1); j <= j1; j++) for (let i = Math.max(0, a - 1); i <= i1; i++) { const l = g[j * N + i]; if (l) for (let k = 0; k < l.length; k += 3) { const dx = l[k] - x, dz = l[k + 1] - z, d = Math.sqrt(dx * dx + dz * dz) - l[k + 2]; if (d < m) m = d; } }
    return m;
  };
}

/** Tá entre a avenida da orla e a areia? Ali só tem calçadão, coqueiro e quiosque, ninguém constrói sobrado. */
function faixaDeAreia(vs, chao, rua) {
  const g = new Map(), r = {}, C = 32;
  for (const v of vs) if (v.classe <= 3 && !v.ponte) for (let q = 0; q < v.L; q += 9) { emVia(v, q, r); const k = Math.floor(r.x / C) * 4096 + Math.floor(r.z / C), l = g.get(k); if (l) l.push(r.x, r.z); else g.set(k, [r.x, r.z]); }
  return (x, z) => {
    let m = 46, dx = 0, dz = 0;
    const a = Math.floor(x / C), b = Math.floor(z / C);
    for (let i = a - 2; i <= a + 2; i++) for (let j = b - 2; j <= b + 2; j++) { const l = g.get(i * 4096 + j); if (l) for (let k = 0; k < l.length; k += 2) { const d = Math.hypot(l[k] - x, l[k + 1] - z); if (d < m) { m = d; dx = (x - l[k]) / d; dz = (z - l[k + 1]) / d; } } }
    if (m >= 46 || m < 1) return false;
    // anda de costas pra avenida: se bater em areia antes de outra rua, é orla
    for (let d = 0; d <= 72; d += 6) { const px = x + dx * d, pz = z + dz * d; if (px < 0 || pz < 0 || px > 1023 || pz > 1023) return false; if (d && rua(px, pz)) return false; if (chao(px, pz) < 2) return true; }
    return false;
  };
}

/** Muro na testada dos lotes: rua brasileira sem muro fica com cara de subúrbio americano. */
function muros(gs, H, ocup, balcao, parede, plano, paredes, b, chao, folga, praia, alicerce) {
  const onde = (x, z) => (x >= 0 && z >= 0 && x < 1024 && z < 1024 ? (z >> 1) * 512 + (x >> 1) : -1), tem = (x, z) => ocup[onde(x, z)] > 0, patios = new Set(), jardim = [];
  /** Comércio logo atrás da calçada: ninguém levanta muro na frente da própria vitrine. O recuo vira pátio cimentado. */
  const vende = (x, z, nx, nz) => {
    let d = 0.6;
    while (d < 11 && !tem(x + nx * d, z + nz * d)) d += 1.5;
    if (d >= 11 || !balcao[onde(x + nx * d, z + nz * d)]) return false;
    for (let q = 1; q < d; q += 3) { const px = x + nx * q, pz = z + nz * q; if (![0, 1, 6].includes(chao(px, pz))) patios.add((pz >> 3) * 128 + (px >> 3)); }
    return true;
  };
  /** Um lance de muro de A até B, com espessura, topo e parede de bater. Cada ponta é [x, z, nx, nz]. */
  const pano = (A, B, sem, t, cor, hM, qual) => {
    const y0 = Math.min(H.em(A[0], A[1]), H.em(B[0], B[1])), pe = alicerce(A[0], A[1], B[0], B[1], y0) - 0.5, y1 = y0 + hM + 0.15, e = 0.13;
    const C = [A[0] + A[2] * e, A[1] + A[3] * e], D = [B[0] + B[2] * e, B[1] + B[3] * e];
    parede(B[0], B[1], A[0], A[1], pe, y1, y0 + 0.15, sem, t, cor, 1, hM, qual);
    parede(C[0], C[1], D[0], D[1], pe, y1, y0 + 0.15, sem, t, cor, 1, hM, 9);
    if (t === P.muro) plano([[A[0], y1, A[1]], [C[0], y1, C[1]], [D[0], y1, D[1]], [B[0], y1, B[1]]], sem, P.reboco, cor, 0, [1, 0]);
    paredes.push(A[0], A[1], B[0], B[1], pe, y1);
    // cerca elétrica ou concertina em cima do muro, o enfeite de natal permanente da Grande Vitória
    if (t === P.muro && choque && sem % 100 < 30) {
      const m = (P1, q) => P1[q] + P1[q + 2] * e * 0.5;
      parede(m(B, 0), m(B, 1), m(A, 0), m(A, 1), y1 - 0.02, y1 + 0.52, y1, sem, P.choque, cor, 1, 0.5, sem % 100 < 11 ? 1 : 0);
      parede(m(A, 0), m(A, 1), m(B, 0), m(B, 1), y1 - 0.02, y1 + 0.52, y1, sem, P.choque, cor, 1, 0.5, sem % 100 < 11 ? 1 : 0);
    }
  };
  const N = b.by * 1024, choque = N > 7738000 && N < 7776000;
  for (let g = 0; g < gs.tipo.length; g++) {
    if (gs.tipo[g] !== 1) continue;
    const a = gs.ini[g], n = gs.ini[g + 1] - a, p = gs.p;
    const linha = [];
    let c = 0;
    for (let i = 0; i < n; i++) {
      const q = Math.min(i, n - 2), dx = p[(a + q + 1) * 2] - p[(a + q) * 2], dz = p[(a + q + 1) * 2 + 1] - p[(a + q) * 2 + 1], L = Math.hypot(dx, dz) || 1, larg = gs.larg[a + i] / 20 + 0.1;
      if (i) c += Math.hypot(p[(a + i) * 2] - p[(a + i - 1) * 2], p[(a + i) * 2 + 1] - p[(a + i - 1) * 2 + 1]);
      linha.push([p[(a + i) * 2] - (dz / L) * larg, p[(a + i) * 2 + 1] + (dx / L) * larg, c, -dz / L, dx / L]);
    }
    const em = (s) => { let k = 1; while (k < n - 1 && linha[k][2] < s) k++; const A = linha[k - 1], B = linha[k], f = Math.min(Math.max((s - A[2]) / (B[2] - A[2] || 1), 0), 1); return [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, B[3], B[4]]; };
    const rnd = sorteador(semente2(b.bx * 131 + g, b.by * 977 + Math.round(p[a * 2])));
    let s = rnd() * 3, fechado = -1;
    while (s < c - 2.5) {
      const lote = Math.min(8 + rnd() * 6, c - s), [x, z, nx, nz] = em(s + lote / 2);
      let dist = 99;
      for (let d = 0.6; d < 32; d += 1.5) if (tem(x + nx * d, z + nz * d)) { dist = d; break; }
      const jeito = rnd(), hM = 1.9 + rnd() * 0.9, sem = (rnd() * 65535) | 0;
      const areia = chao(x + nx * 5, z + nz * 5) === 1 || chao(x + nx * 14, z + nz * 14) === 1 || praia(x + nx * 6, z + nz * 6);
      const poe = !areia && (dist > 1.8 && dist < 17 ? jeito < 0.86 : dist > 17 && dist < 32 && jeito < 0.3); // muro na praia não existe, é crime inclusive
      if (poe) {
        const cor = jeito < 0.3 ? [214, 206, 192] : jeito < 0.56 ? CASAS[(rnd() * CASAS.length) | 0] : jeito < 0.6 ? [170, 104, 74] : jeito < 0.75 ? [186, 182, 176] : [232, 230, 224], t = jeito > 0.76 ? P.grade : P.muro, passo = Math.min(3.2, lote);
        let subiu = false;
        for (let q = s; q < s + lote - 0.3; q += passo) {
          const A = em(q), B = em(Math.min(q + passo, s + lote));
          if (vende((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, A[2], A[3])) continue;
          if (tem(A[0] + A[2] * 0.5, A[1] + A[3] * 0.5) || tem(B[0] + B[2] * 0.5, B[1] + B[3] * 0.5) || tem((A[0] + B[0]) / 2, (A[1] + B[1]) / 2)) continue;
          // na esquina a testada dobra e o muro atravessava a rua. fechou avenida uma vez, nunca mais
          if (folga(A[0], A[1]) < 0.9 || folga(B[0], B[1]) < 0.9 || folga((A[0] + B[0]) / 2, (A[1] + B[1]) / 2) < 0.9) continue;
          // u contínuo no lote inteiro pro portão cair num lugar só
          pano(A, B, sem, t, cor, hM, Math.round((q - s) / passo));
          subiu = true;
        }
        // primavera caindo por cima do muro, ou uma moita qualquer que ninguém poda
        if (subiu && sem % 37 < 14 && dist > 2.4) {
          // a copa nasce atrás do muro e só a beirada debruça na rua. encostada demais ela brotava do meio do tijolo
          const [gx, gz, hx, hz] = em(s + lote * (0.2 + (sem % 61) / 100)), esc = 0.62 + (sem % 23) / 70, x = gx + hx * (0.13 + esc), z = gz + hz * (0.13 + esc);
          if (!tem(x, z) && folga(gx, gz) > 1.2) jardim.push(x, H.em(gx, gz) + (t === P.muro ? hM + 0.37 - esc : -0.1), z, esc, sem % 37 < 8 ? 1 : 0);
        }
        // divisa: o muro dobra e vai até a casa. testada sozinha parecia cenário de papelão visto da coxia
        if (subiu) for (const q of [s, s + lote]) {
          if (q < fechado + 0.5) continue;
          const [px, pz, mx, mz] = em(q), fundo = Math.min(dist + 3, 14);
          let d = 0;
          for (let e = 0.5; e <= fundo; e += 0.5) { const casa = tem(px + mx * e, pz + mz * e); if (!casa && folga(px + mx * e, pz + mz * e) < (e < 2 ? 1.2 : 3)) break; d = e; if (casa) break; }
          if (d < 1.4 || folga(px, pz) < 0.9) continue;
          const l = Math.ceil(d / 3.4), pt = (k) => [px + (mx * d * k) / l, pz + (mz * d * k) / l, -mz, mx];
          for (let k = 0; k < l; k++) pano(pt(k), pt(k + 1), sem, P.muro, t === P.muro ? cor : [214, 206, 192], hM, 9);
          fechado = q;
        }
      }
      s += lote;
    }
  }
  return { patios, jardim };
}
// RNCWEB
