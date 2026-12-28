// Dois modelos vieram ocos: sentava no banco e dava pra ver a rua por dentro do cofre do motor. Aqui eles ganham painel, porta, console e banco.
const { hypot, sin, cos, PI, max, min, abs } = Math;
const unir = (a) => { const l = hypot(...a) || 1; return a.map((v) => v / l); }, cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mais = (a, b, k = 1) => a.map((v, e) => v + b[e] * k), ponto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const limitar = (v, a, b) => max(a, min(b, v));

/** Plásticos da casa: [cor linear, rugosidade]. */
const TOM = { painel: [[0.036, 0.037, 0.039], 0.72], fundo: [[0.018, 0.018, 0.019], 0.8], claro: [[0.075, 0.076, 0.08], 0.75], tecido: [[0.052, 0.055, 0.062], 0.95], carpete: [[0.02, 0.02, 0.022], 1], couro: [[0.022, 0.022, 0.023], 0.5], brilho: [[0.012, 0.012, 0.013], 0.12], metal: [[0.6, 0.6, 0.6], 0.3], teto: [[0.34, 0.33, 0.31], 0.95] };

export function kit(m, C) {
  const v = (p, n, tom, cl) => { const [cor, rug] = TOM[tom] ?? tom, k = cl ?? (tom === 'brilho' ? C.brilho : tom === 'metal' ? C.metal : C.interior); return m.vert(p, n, k, cor, rug, k === C.metal ? 1 : 0); };
  const quad = (a, b, c, d) => m.idx.push(a, b, c, a, c, d);
  /** caixa de quina redonda; inc deita em volta do x, giro em volta do y */
  const bloco = (c, e, r, tom, { inc = 0, giro = 0, cl } = {}) => {
    const R = min(r, ...e), ci = cos(inc), si = sin(inc), cg = cos(giro), sg = sin(giro), poe = ([x, y, z]) => { const Y = y * ci - z * si, Z = y * si + z * ci; return [x * cg + Z * sg, Y, Z * cg - x * sg]; };
    const eixo = (k) => (R < 0.004 ? [-e[k], e[k]] : [-e[k], -e[k] + R * 0.32, -e[k] + R, e[k] - R, e[k] - R * 0.32, e[k]]);
    for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
      const u = (a + 1) % 3, w = (a + 2) % 3, U = eixo(u), W = eixo(w), g = [];
      for (const j of W) for (const i of U) { const p = [0, 0, 0]; p[a] = s * e[a]; p[u] = i; p[w] = j; const q = p.map((t, k) => limitar(t, -(e[k] - R), e[k] - R)), d = mais(p, q, -1); if (R < 0.004) { d[0] = d[1] = d[2] = 0; d[a] = s; } const n = unir(d); g.push(v(mais(c, poe(R < 0.004 ? p : mais(q, n, R))), poe(n), tom, cl)); }
      for (let j = 0; j < W.length - 1; j++) for (let i = 0; i < U.length - 1; i++) { const o = j * U.length + i; quad(g[o], g[o + 1], g[o + U.length + 1], g[o + U.length]); }
    }
  };
  /** corte [z, y] puxado de lado a lado. estações: [x, dy, dz, troca], onde troca são os primeiros pontos já no lugar certo. quina de mais de 40° fica viva */
  const perfil = (pts, est, tom) => {
    const seg = pts.slice(1).map((p, k) => unir([p[1] - pts[k][1], pts[k][0] - p[0]])), N = [];
    for (let k = 0; k < pts.length - 1; k++) for (const o of [0, 1]) { const viz = seg[k + (o ? 1 : -1)], n = seg[k]; N.push(viz && n[0] * viz[0] + n[1] * viz[1] > 0.76 ? unir([n[0] + viz[0], n[1] + viz[1]]) : n); }
    // a normal em 2D sai do lado de cima do perfil: anda pra trás e ela aponta pro motorista
    const linhas = est.map(([x, dy = 0, dz = 0, fixo = []]) => pts.slice(0, -1).flatMap((_, k) => [0, 1].map((o) => { const [z, y] = fixo[k + o] ?? [pts[k + o][0] + dz, pts[k + o][1] + dy], n = N[k * 2 + o]; return { p: [x, y, z], n: unir([0, n[1], n[0]]), t: pts[k][2] ?? tom }; })));
    for (let i = 0; i < linhas.length - 1; i++) for (let k = 0; k < linhas[i].length; k += 2) { const [a, b, c, d] = [linhas[i][k], linhas[i + 1][k], linhas[i + 1][k + 1], linhas[i][k + 1]].map((q) => v(q.p, q.n, q.t)); quad(a, b, c, d); }
  };
  const base = (n) => { const u = unir(cruz(abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)); return [u, cruz(n, u)]; };
  /** anel deitado no eixo; corta achata a base, igual volante de carro novo */
  const toro = (c, n, R, r, nu, nv, tom, { cl, corta = 0, grosso = () => 1 } = {}) => {
    const [u, w] = base(n), g = [], fura = (a) => { const y = sin(a) * R, x = cos(a) * R; return corta && y < -R * corta ? [x * (1 - 0.06 * limitar((-y / R - corta) * 4, 0, 1)), -R * corta + (y + R * corta) * 0.12] : [x, y]; };
    for (let i = 0; i < nu; i++) {
      const a = (i / nu) * PI * 2, [x, y] = fura(a), [x1, y1] = fura(a + 0.02), t = unir(mais(mais([0, 0, 0], u, x1 - x), w, y1 - y)), d = unir(cruz(t, n)), o = mais(mais(c, u, x), w, y), k = r * grosso(a);
      for (let j = 0; j < nv; j++) { const b = (j / nv) * PI * 2, q = unir(mais(mais([0, 0, 0], d, cos(b)), n, sin(b))); g.push(v(mais(o, q, k), q, typeof tom === 'function' ? tom(a) : tom, cl)); }
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const p = ((i + 1) % nu) * nv, s = i * nv, z = (j + 1) % nv; quad(g[s + j], g[p + j], g[p + z], g[s + z]); }
  };
  const tubo = (a, b, ra, rb, n, tom, { cl, tampa = true, achata = 1, giro } = {}) => {
    const d = unir(mais(b, a, -1)), [u0, w0] = base(d), u = giro ?? u0, w = giro ? cruz(d, giro) : w0, g = [];
    for (const [c, r] of [[a, ra], [b, rb]]) for (let i = 0; i < n; i++) { const t = (i / n) * PI * 2, q = mais(mais([0, 0, 0], u, cos(t)), w, sin(t) * achata); g.push(v(mais(c, q, r), unir(mais(q, d, (ra - rb) / (hypot(...mais(b, a, -1)) || 1))), tom, cl)); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; quad(g[i], g[j], g[n + j], g[n + i]); }
    if (tampa) { const t = Array.from({ length: n }, (_, i) => { const k = (i / n) * PI * 2; return v(mais(mais(b, u, cos(k) * rb), w, sin(k) * rb * achata), d, tom, cl); }); for (let i = 1; i < n - 1; i++) m.idx.push(t[0], t[i], t[i + 1]); }
  };
  /** saída de ar: moldura, fundo escuro e aletas */
  const grade = (c, l, a, inc, aletas, tom = 'painel') => {
    const f = [0, sin(inc), -cos(inc)], s = [0, cos(inc), sin(inc)];
    bloco(mais(c, f, -0.012), [l, a, 0.012], 0.006, 'fundo', { inc });
    for (const q of [1, -1]) { bloco(mais(c, s, q * a), [l + 0.006, 0.006, 0.014], 0.004, tom, { inc }); bloco(mais(c, [1, 0, 0], q * l), [0.006, a, 0.014], 0.004, tom, { inc }); }
    for (let k = 0; k < aletas; k++) bloco(mais(mais(c, s, a * (((k + 0.5) / aletas) * 2 - 1)), f, 0.002), [l, 0.0022, 0.01], 0.001, tom, { inc: inc + 0.35 });
    bloco(mais(c, f, 0.006), [0.004, a * 0.9, 0.008], 0.002, tom, { inc });
  };
  const banco = (x, z, y, tom, lado, { alto = 0.34, esport = 0 } = {}) => {
    bloco([x, y, z], [0.2, 0.075, 0.25], 0.05, tom, { inc: -0.12 });
    for (const s of [1, -1]) bloco([x + s * 0.215, y + 0.02 + esport * 0.02, z], [0.045, 0.085, 0.24], 0.04, lado, { inc: -0.12 });
    bloco([x, y + 0.1 + alto, z - 0.34], [0.185, alto, 0.05], 0.045, tom, { inc: -0.2 });
    for (const s of [1, -1]) bloco([x + s * 0.2, y + 0.08 + alto, z - 0.31], [0.045, alto * 0.86, 0.06 + esport * 0.02], 0.04, lado, { inc: -0.2, giro: s * 0.25 });
    bloco([x, y + 0.2 + alto * 2, z - 0.43], [0.13, 0.09, 0.045], 0.04, tom, { inc: -0.16 });
    for (const s of [1, -1]) tubo([x + s * 0.05, y + 0.1 + alto * 2, z - 0.415], [x + s * 0.05, y + 0.16 + alto * 2, z - 0.425], 0.006, 0.006, 6, 'metal', { tampa: false });
  };
  /** peitoril: costura uma linha na outra dos dois lados do carro, com a normal sempre pra cima */
  const saia = (A, B, tom) => {
    for (const s of [1, -1]) {
      const g = A.map((a, i) => {
        const ant = max(i - 1, 0), prox = min(i + 1, A.length - 1), e = (p) => [p[0] * s, p[1], p[2]], n = unir(cruz(mais(e(A[prox]), e(A[ant]), -1), mais(e(B[i]), e(a), -1))), q = n[1] < 0 ? n.map((x) => -x) : n;
        return [v(e(a), q, tom), v(e(B[i]), q, tom)];
      });
      for (let i = 1; i < g.length; i++) quad(g[i - 1][0], g[i][0], g[i][1], g[i - 1][1]);
    }
  };
  /** acabamento da coluna: abaulado, morde um dedinho de cada vidro e some dentro do painel e do teto */
  const coluna = (l, tom, alto = 0.017) => {
    if (l.length < 3) return;
    const segue = (i, j, d) => [0, 1].map((e) => mais(l[i][e], unir(mais(l[i][e], l[j][e], -1)), d)), desce = (d) => l[0].map((p) => [p[0], p[1] - d, p[2]]), linhas = [desce(0.075), desce(0.03), ...l, segue(l.length - 1, l.length - 3, 0.05)], T = [0, 0.03, 0.12, 0.3, 0.5, 0.7, 0.88, 0.97, 1];
    for (const s of [1, -1]) {
      const g = linhas.map(([a, b], i) => {
        const u = mais(b, a, -1), larg = hypot(...u), d = unir(mais(linhas[min(i + 1, linhas.length - 1)][0], linhas[max(i - 1, 0)][0], -1)), n0 = unir(cruz(u, d)), n = n0[0] > 0 ? n0.map((x) => -x) : n0, w = unir(u), sobra = 0.007 / larg;
        return T.map((t) => mais(mais(a, u, t * (1 + 2 * sobra) - sobra), n, 0.002 + alto * (1 - (2 * t - 1) ** 4))).map((p, k) => ({ p, n: unir(mais(n, w, ((2 * T[k] - 1) ** 3 * alto * 8) / larg)) }));
      }).map((r) => r.map(({ p, n }) => v([p[0] * s, p[1], p[2]], [n[0] * s, n[1], n[2]], tom)));
      for (let i = 1; i < g.length; i++) for (let k = 1; k < T.length; k++) quad(g[i - 1][k - 1], g[i][k - 1], g[i][k], g[i - 1][k]);
    }
  };
  return { v, quad, bloco, perfil, toro, tubo, grade, banco, base, saia, coluna };
}

/** Onde o painel encosta no vidro: dado o x, a ponta da frente do perfil já na borda certa. */
const encosta = ({ l }, y1, folga) => (x) => {
  const a = abs(x), i = max(1, l.findIndex((p) => p[0] >= a)), p = l[i - 1], q = l[i] ?? p, f = limitar((a - p[0]) / (q[0] - p[0] || 1), 0, 1), z = p[2] + (q[2] - p[2]) * f, y = p[1] + (q[1] - p[1]) * f;
  return [[z - 0.003, y + 0.013], [z - folga, y1]];
};
/** Do canto do painel até a janela de trás: fecha o vão entre a porta e o vidro. */
const peitoril = (k, { lado }, L, topo, tom) => k.saia(lado.map(([x, y, z]) => [x - 0.004, y + 0.016, z]), lado.map(([, , z]) => [L - 0.012, topo(z), z]), tom);

/** Tapa o que sobrou de buraco: assoalho, porta e parede de trás. */
function casco(k, { L, z1, y1, chao, fundo, tomPorta = 'claro', tomFaixa = 'tecido', vidro }) {
  const xs = [-L, -L * 0.33, L * 0.33, L];
  k.perfil([[z1 + 0.02, y1 * 0.6], [z1, chao + 0.16], [z1 - 0.24, chao], [fundo, chao]], xs.map((x) => [x]), 'carpete');
  k.bloco([0, chao + 0.06, -0.1], [0.1, 0.08, z1 * 0.9], 0.04, 'carpete');
  for (const s of [1, -1]) {
    const X = s * (L - 0.005), meio = (chao + vidro) / 2, h = (vidro - chao) / 2, n = [-s, 0, 0], pl = (y0, y2, z0, z2, dx, tom) => { const a = [[z0, y0], [z2, y0], [z2, y2], [z0, y2]].map(([z, y]) => k.v([X - s * dx, y, z], n, tom)); k.quad(...a); };
    pl(chao, vidro, fundo, z1, 0, tomPorta);
    k.bloco([X - s * 0.012, vidro - 0.035, 0.05], [0.022, 0.035, z1 - 0.12], 0.018, tomPorta);
    k.bloco([X - s * 0.008, meio + h * 0.18, 0.02], [0.012, h * 0.34, 0.5], 0.01, tomFaixa);
    k.bloco([X - s * 0.04, meio + h * 0.02, -0.02], [0.038, 0.024, 0.24], 0.018, tomPorta);
    k.bloco([X - s * 0.02, vidro - 0.12, 0.3], [0.006, 0.014, 0.045], 0.006, 'metal');
    k.bloco([X - s * 0.016, meio - h * 0.62, 0.05], [0.016, h * 0.26, 0.4], 0.014, tomPorta);
  }
}

/** O Milzinho: prateleira reta, caixote de instrumento, tudo cinza. Honesto. */
export function popular({ m, C, b0, b1, olho, meta, contorno }) {
  const k = kit(m, C), x = olho[0], zb = b0[2], yb = b0[1], L = 0.665, cl = C.volante;
  const D = [[zb + 0.1, yb - 0.02], [zb - 0.08, yb - 0.035], [0.6, yb - 0.06], [0.5, yb - 0.075], [0.462, yb - 0.092], [0.452, yb - 0.125], [0.468, yb - 0.15, 'fundo'], [0.52, yb - 0.165, 'fundo'], [0.52, yb - 0.235, 'fundo'], [0.46, yb - 0.25], [0.448, yb - 0.27], [0.462, yb - 0.4], [0.5, yb - 0.425], [0.78, yb - 0.44], [zb + 0.02, yb - 0.5]];
  const pega = encosta(contorno, yb - 0.035, 0.1);
  k.perfil(D, [-1, -0.93, -0.86, -0.76, -0.66, -0.5, -0.33, -0.16, 0, 0.16, 0.33, 0.5, 0.66, 0.76, 0.86, 0.93, 1].map((t) => [t * L, 0, 0, pega(t * L)]), 'painel');
  peitoril(k, contorno, L, (z) => (z > 0.47 ? yb - 0.04 - (0.7 - z) * 0.15 : yb - 0.034), 'painel');
  k.coluna(contorno.coluna, 'painel');
  casco(k, { L, z1: zb, y1: yb, chao: 0.24, fundo: -1.1, vidro: yb - 0.03 });
  // caixote na frente do motorista, com os satélites de comando do lado, marca registrada do bicho
  k.bloco([x, yb - 0.025, 0.545], [0.172, 0.062, 0.1], 0.018, 'painel');
  k.bloco([x, yb + 0.034, 0.5], [0.178, 0.007, 0.075], 0.006, 'painel', { inc: 0.05 });
  k.bloco([x, yb - 0.027, 0.448], [0.152, 0.046, 0.006], 0.003, 'fundo');
  meta.relogio = [{ c: [x, yb - 0.027, 0.4405], n: [0, 0, -1], larg: 0.296, alto: 0.087, quina: 0.1 }];
  for (const s of [1, -1]) { k.bloco([x + s * 0.198, yb - 0.035, 0.5], [0.026, 0.04, 0.05], 0.012, 'painel'); for (let q = 0; q < 3; q++) k.bloco([x + s * 0.198, yb - 0.012 - q * 0.022, 0.449], [0.016, 0.007, 0.005], 0.003, 'claro'); }
  k.grade([-0.035, yb - 0.108, 0.452], 0.046, 0.022, -0.1, 4); k.grade([0.065, yb - 0.108, 0.452], 0.046, 0.022, -0.1, 4);
  k.grade([-0.59, yb - 0.108, 0.452], 0.044, 0.022, -0.1, 4);
  // console: comando do ar, rádio de encaixe torto e cinzeiro
  k.bloco([0.015, yb - 0.3, 0.462], [0.115, 0.135, 0.02], 0.012, 'painel');
  for (const [dx, r] of [[-0.06, 0.017], [0.015, 0.017], [0.09, 0.017]]) { k.tubo([dx, yb - 0.215, 0.445], [dx, yb - 0.215, 0.424], r, r * 0.86, 14, 'fundo'); k.bloco([dx, yb - 0.215, 0.422], [0.0018, r * 0.8, 0.002], 0.001, 'claro'); }
  k.bloco([0.015, yb - 0.283, 0.441], [0.09, 0.026, 0.006], 0.004, 'brilho');
  for (const s of [-1, 1]) k.tubo([0.015 + s * 0.072, yb - 0.283, 0.437], [0.015 + s * 0.072, yb - 0.283, 0.422], 0.011, 0.009, 12, 'claro');
  for (let q = 0; q < 5; q++) k.bloco([-0.022 + q * 0.019, yb - 0.297, 0.434], [0.007, 0.004, 0.003], 0.002, 'claro');
  k.bloco([0.015, yb - 0.36, 0.441], [0.07, 0.024, 0.005], 0.004, 'claro');
  k.bloco([-0.4, yb - 0.33, 0.448], [0.2, 0.055, 0.008], 0.006, 'painel'); k.bloco([-0.4, yb - 0.285, 0.437], [0.032, 0.007, 0.006], 0.004, 'fundo');
  // volante de dois raios largos
  const c = [x, yb - 0.115, 0.335], e = unir([0, 0.42, -0.9]), [u, w] = k.base(e), R = 0.186, em = (a, b, h = 0) => mais(mais(mais(c, u, a), w, b), e, h);
  k.toro(c, e, R, 0.0135, 44, 10, 'couro', { cl });
  for (const s of [1, -1]) { k.tubo(em(s * 0.04, 0.012, -0.02), em(s * (R - 0.006), 0.03, -0.002), 0.034, 0.02, 10, 'couro', { cl, achata: 0.34, tampa: false, giro: w }); k.tubo(em(s * 0.04, -0.03, -0.02), em(s * (R * 0.93), -0.062, -0.002), 0.026, 0.018, 10, 'couro', { cl, achata: 0.34, tampa: false, giro: w }); }
  const bz = (dx, dy, l, a, p, h, tom) => { const g = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [i * l, j * a]); const top = g.map(([i, j]) => em(dx + i * 0.86, dy + j * 0.84, h)), bas = g.map(([i, j]) => em(dx + i, dy + j, h - p)); k.quad(...top.map((q) => k.v(q, e, tom, cl))); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, n = unir(mais(mais([0, 0, 0], u, [0, 1, 0, -1][i]), w, [-1, 0, 1, 0][i])), nn = unir(mais(n, e, 0.5)); k.quad(...[bas[i], bas[j], top[j], top[i]].map((q) => k.v(q, nn, tom, cl))); } };
  bz(0, -0.012, 0.075, 0.062, 0.035, 0.016, 'couro'); bz(0, 0.004, 0.022, 0.014, 0.004, 0.0185, 'claro');
  k.tubo(em(0, -0.01, -0.02), mais(em(0, -0.01, -0.02), e, -0.2), 0.034, 0.042, 12, 'painel', { tampa: false });
  for (const s of [1, -1]) k.tubo(em(s * 0.03, 0.0, -0.05), em(s * 0.165, 0.035, -0.055), 0.006, 0.008, 8, 'painel');
  meta.volante = { c, e, r: R };
  // câmbio com sanfona, freio de mão e pedal gasto
  k.tubo([0.0, 0.36, 0.2], [0.004, 0.45, 0.165], 0.07, 0.022, 12, 'couro', { tampa: false }); k.tubo([0.004, 0.44, 0.17], [0.012, 0.6, 0.115], 0.007, 0.006, 8, 'metal'); k.bloco([0.013, 0.62, 0.108], [0.021, 0.028, 0.021], 0.02, 'couro', { inc: -0.3 });
  k.tubo([0.02, 0.34, -0.3], [0.02, 0.43, -0.06], 0.017, 0.014, 10, 'couro');
  [[0.2, 0.028, 0.036], [0.31, 0.03, 0.04], [0.42, 0.022, 0.06]].forEach(([dx, l, a]) => k.bloco([dx, 0.38, 0.7], [l, a, 0.008], 0.006, 'fundo', { inc: -0.6 }));
  for (const s of [1, -1]) k.banco(s * 0.335, -0.1, 0.42, 'tecido', 'claro');
  k.bloco([0, 0.42, -0.86], [0.6, 0.09, 0.22], 0.06, 'tecido'); k.bloco([0, 0.74, -1.1], [0.6, 0.27, 0.06], 0.05, 'tecido', { inc: -0.2 });
  for (const s of [1, -1]) k.bloco([s * 0.33, b1[1] - 0.02, b1[2] - 0.09], [0.17, 0.008, 0.06], 0.007, 'teto', { inc: 0.12 });
}

/** Moreno RS: painel que abraça, duas telas, banco concha e pesponto claro. */
export function esportivo({ m, C, b0, b1, olho, meta, contorno }) {
  const k = kit(m, C), x = olho[0], zb = b0[2], yb = b0[1], L = 0.71, cl = C.volante;
  const D = [[zb + 0.12, yb - 0.03], [zb - 0.12, yb - 0.03], [0.72, yb - 0.028], [0.6, yb - 0.04], [0.545, yb - 0.062], [0.522, yb - 0.1], [0.535, yb - 0.135, 'brilho'], [0.548, yb - 0.17, 'claro'], [0.535, yb - 0.24], [0.52, yb - 0.3], [0.55, yb - 0.36], [0.72, yb - 0.42], [zb + 0.02, yb - 0.46]];
  const pega = encosta(contorno, yb - 0.03, 0.16), curva = [-1, -0.93, -0.86, -0.76, -0.66, -0.5, -0.33, -0.16, 0, 0.16, 0.33, 0.5, 0.66, 0.76, 0.86, 0.93, 1].map((t) => [t * L, -0.012 * t * t, -0.09 * abs(t) ** 2.6, pega(t * L)]);
  k.perfil(D, curva, 'painel');
  peitoril(k, contorno, L, (z) => (z > 0.44 ? yb - 0.045 - max(0, 0.6 - z) * 0.25 : yb - 0.024), 'painel');
  k.coluna(contorno.coluna, 'fundo');
  casco(k, { L, z1: zb, y1: yb, chao: 0.24, fundo: -1.1, tomPorta: 'painel', vidro: yb - 0.02 });
  // capela dos instrumentos e a tela do meio, levemente virada pro motorista
  k.bloco([x, yb + 0.005, 0.6], [0.165, 0.05, 0.1], 0.03, 'painel');
  k.bloco([x, yb + 0.052, 0.545], [0.17, 0.009, 0.085], 0.008, 'couro', { inc: 0.1 });
  k.bloco([x, yb - 0.002, 0.5], [0.148, 0.045, 0.006], 0.004, 'brilho', { inc: 0.12 });
  k.bloco([0.02, yb + 0.005, 0.53], [0.125, 0.074, 0.009], 0.007, 'brilho', { inc: 0.14, giro: -0.12 });
  meta.relogio = [{ c: [x, yb - 0.0012, 0.4925], n: [0, sin(0.12), -cos(0.12)], larg: 0.288, alto: 0.084, quina: 0.1 }, { c: [0.0212, yb + 0.0064, 0.5196], n: [sin(0.12) * cos(0.14), sin(0.14), -cos(0.12) * cos(0.14)], larg: 0.24, alto: 0.138, quina: 0.08 }];
  k.grade([-0.02, yb - 0.115, 0.525], 0.055, 0.021, -0.2, 3); k.grade([0.1, yb - 0.115, 0.52], 0.05, 0.021, -0.2, 3);
  for (const s of [1, -1]) k.grade([s * 0.61, yb - 0.075, 0.475], 0.05, 0.026, -0.2, 3);
  for (let q = 0; q < 3; q++) { const dx = -0.045 + q * 0.065; k.tubo([dx + 0.02, yb - 0.2, 0.535], [dx + 0.02, yb - 0.203, 0.508], 0.021, 0.019, 18, 'fundo'); k.toro([dx + 0.02, yb - 0.203, 0.509], [0, -0.1, -0.995], 0.02, 0.0022, 18, 6, 'metal'); }
  k.bloco([0.02, yb - 0.255, 0.518], [0.1, 0.012, 0.008], 0.005, 'brilho');
  // console alto com manopla curta
  k.bloco([0.0, 0.5, 0.16], [0.1, 0.1, 0.4], 0.045, 'painel', { inc: 0.1 }); k.bloco([0.0, 0.6, 0.2], [0.066, 0.008, 0.15], 0.006, 'brilho', { inc: 0.1 });
  k.tubo([0.0, 0.6, 0.19], [0.0, 0.66, 0.17], 0.045, 0.018, 14, 'couro', { tampa: false }); k.tubo([0, 0.65, 0.175], [0, 0.71, 0.16], 0.008, 0.008, 8, 'metal'); k.bloco([0, 0.735, 0.155], [0.024, 0.027, 0.026], 0.024, 'couro');
  k.bloco([0, 0.63, -0.17], [0.085, 0.035, 0.15], 0.03, 'couro');
  // volante de base reta, três raios, costura vermelha às 12
  const c = [x, yb - 0.08, 0.38], e = unir([0, 0.4, -0.92]), [u, w] = k.base(e), R = 0.183, em = (a, b, h = 0) => mais(mais(mais(c, u, a), w, b), e, h);
  k.toro(c, e, R, 0.0158, 56, 12, (a) => (abs(a - PI / 2) < 0.07 ? [[0.42, 0.015, 0.015], 0.7] : 'couro'), { cl, corta: 0.8, grosso: (a) => 1 + 0.16 * max(0, 1 - abs(abs(cos(a)) - 0.86) * 5) });
  for (const s of [1, -1]) k.tubo(em(s * 0.045, 0.0, -0.02), em(s * (R - 0.01), 0.022, -0.004), 0.032, 0.017, 12, 'couro', { cl, achata: 0.36, tampa: false, giro: w }), k.tubo(em(s * 0.07, 0.008, 0.0), em(s * 0.13, 0.016, 0.004), 0.017, 0.013, 10, 'brilho', { cl, achata: 0.5, giro: w });
  for (const s of [1, -1]) k.tubo(em(s * 0.012, -0.05, -0.02), em(s * 0.022, -R * 0.8, -0.004), 0.013, 0.01, 8, 'metal', { cl, achata: 0.6, tampa: false, giro: u });
  k.tubo(em(0, 0, -0.045), em(0, 0, 0.012), 0.066, 0.056, 28, 'couro', { cl }); k.tubo(em(0, 0, 0.012), em(0, 0, 0.0145), 0.021, 0.019, 20, 'metal', { cl });
  k.tubo(em(0, 0, -0.03), mais(em(0, 0, -0.03), e, -0.2), 0.036, 0.045, 12, 'painel', { tampa: false });
  for (const s of [1, -1]) { k.tubo(em(s * 0.03, 0.01, -0.06), em(s * 0.16, 0.05, -0.062), 0.006, 0.009, 8, 'painel'); k.bloco(em(s * 0.115, 0.03, -0.036), [0.022, 0.045, 0.003], 0.003, 'metal', { inc: -0.4 }); }
  meta.volante = { c, e, r: R };
  [[0.22, 0.026, 0.04], [0.335, 0.03, 0.04], [0.45, 0.02, 0.075]].forEach(([dx, l, a]) => k.bloco([dx, 0.4, 0.76], [l, a, 0.006], 0.005, 'metal', { inc: -0.6 }));
  for (const s of [1, -1]) k.banco(s * 0.365, -0.12, 0.42, 'tecido', 'couro', { alto: 0.36, esport: 1 });
  k.bloco([0, 0.44, -0.86], [0.62, 0.1, 0.22], 0.06, 'couro'); k.bloco([0, 0.78, -1.1], [0.62, 0.28, 0.06], 0.05, 'tecido', { inc: -0.2 });
  for (const s of [1, -1]) k.bloco([s * 0.35, b1[1] - 0.02, b1[2] - 0.09], [0.17, 0.008, 0.06], 0.007, 'fundo', { inc: 0.12 });
}
// RNCWEB
