// Traseira que veio pelada do modelista: painel com LED, frisos, vinco da tampa, escape e difusor, tudo colado na lataria por projeção.

/** m: malha vazia. casca(x, y, -1): qto a lataria sai pra trás naquele ponto. grau 0 = de perto, 1 = rua, 2 = longe */
export function vestirTraseira(m, C, casca, grau) {
  const pele = (x, y) => casca(x, y, -1), passo = [22, 10, 5][grau];
  const normal = (x, y) => {
    const e = 0.03, d = (a, b) => (a < -8 || b < -8 ? 0 : (a - b) / (2 * e)), gx = d(pele(x + e, y), pele(x - e, y)), gy = d(pele(x, y + e), pele(x, y - e)), l = Math.hypot(gx, gy, 1);
    return [-gx / l, -gy / l, -1 / l];
  };
  // triângulo sempre virado pra fora, qqr que seja a ordem que eu tenha errado
  const tri = (a, b, c) => {
    const P = [a, b, c].map((i) => m.pos.slice(i * 3, i * 3 + 3)), N = m.nor.slice(a * 3, a * 3 + 3), u = P[1].map((v, e) => v - P[0][e]), w = P[2].map((v, e) => v - P[0][e]);
    const fora = (u[1] * w[2] - u[2] * w[1]) * N[0] + (u[2] * w[0] - u[0] * w[2]) * N[1] + (u[0] * w[1] - u[1] * w[0]) * N[2];
    m.idx.push(...(fora < 0 ? [a, c, b] : [a, b, c]));
  };
  const grade = (nu, nv, ponto) => {
    const g = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) g.push(ponto(i / nu, j / nv));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; tri(g[a], g[a + 1], g[b]); tri(g[a + 1], g[b + 1], g[b]); }
  };
  /** Retalho por cima da lataria. borda(u, v) → [x, y]. boleado inclina a normal nas beiradas, senão friso vira adesivo */
  const retalho = (nu, nv, borda, folga, [cl, cor, rug, met = 0], boleado = 0) => grade(nu, nv, (u, v) => {
    const [x, y] = borda(u, v), N = normal(x, y), q = (v * 2 - 1) * boleado, n = [N[0], N[1] + q, N[2]], l = Math.hypot(...n);
    return m.vert([x, y, -(pele(x, y) + folga * (1 - 0.45 * Math.abs(q)))], n.map((c) => c / l), cl, cor, rug, met);
  });
  const fio = (pontos, meia, folga, material) => { for (let k = 0; k + 1 < pontos.length; k++) { const [a, b] = [pontos[k], pontos[k + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; retalho(Math.ceil(l / (grau ? 0.07 : 0.018)), 1, (u, v) => [0, 1].map((e) => a[e] + (b[e] - a[e]) * u + t[e] * (v * 2 - 1) * meia), folga, material); } };
  const PRETO = [C.preto, [0.012, 0.012, 0.013], 0.16], FOSCO = [C.preto, [0.02, 0.02, 0.021], 0.62], FRESTA = [C.preto, [0.004, 0.004, 0.004], 0.95], LED = [C.lanterna, [1, 1, 1], 0.12], CROMO = [C.metal, [0.7, 0.7, 0.71], 0.16, 1];

  // painel: [altura, meia largura]
  const perfil = [[0.655, 0.6], [0.69, 0.72], [0.727, 0.8], [0.757, 0.835], [0.792, 0.78]], nv = [4, 4, 2][grau];
  retalho(passo, nv, (u, v) => { const k = Math.min(perfil.length - 2, Math.floor(v * (perfil.length - 1))), f = v * (perfil.length - 1) - k, y = perfil[k][0] + (perfil[k + 1][0] - perfil[k][0]) * f, w = perfil[k][1] + (perfil[k + 1][1] - perfil[k][1]) * f; return [(u * 2 - 1) * w, y]; }, 0.004, PRETO);
  for (const s of [1, -1]) {
    retalho(passo >> 1, grau ? 1 : 2, (u, v) => [s * (0.055 + 0.735 * u), 0.7715 - 0.012 * u * u + (v - 0.5) * 0.0135], 0.013, LED, 0.8);
    if (grau < 2) retalho(passo >> 2, 1, (u, v) => [s * (0.5 + 0.235 * u), 0.737 - 0.004 * u + (v - 0.5) * 0.009], 0.011, LED, 0.7);
  }
  if (grau > 1) return;
  for (const [y, w] of grau ? [[0.69, 0.62]] : [[0.713, 0.44], [0.693, 0.62], [0.673, 0.55]]) retalho(passo, 2, (u, v) => [(u * 2 - 1) * w, y + (v - 0.5) * 0.011], 0.014, FOSCO, 0.9);
  for (const s of [1, -1]) {
    fio(Array.from({ length: grau ? 4 : 11 }, (_, k, q = k / (grau ? 3 : 10), r = 1 - q) => [s * (0.785 * r * r + 1.81 * r * q + 0.69 * q * q), 0.788 * r * r + 1.74 * r * q + 0.965 * q * q]), 0.0028, 0.0032, FRESTA);
    fio([[s * 0.6, 0.657], [s * 0.665, 0.56], [s * 0.72, 0.43]], 0.0028, 0.0024, FRESTA);
  }
  // escapamento: cano, beiço e o escuro lá dentro
  const lados = grau ? 10 : 22, anel = (x, y, z, r, nr, nz, mat) => Array.from({ length: lados }, (_, g) => { const w = (g / lados) * Math.PI * 2, c = Math.cos(w), t = Math.sin(w); return m.vert([x + c * r, y + t * r, z], [c * nr, t * nr, nz], ...mat); });
  const cinta = (a, b) => a.forEach((_, g) => { const h = (g + 1) % lados; tri(a[g], a[h], b[g]); tri(a[h], b[h], b[g]); });
  for (const s of [1, -1]) for (const x of [0.43, 0.535]) {
    const z = -(pele(s * x, 0.24) + 0.028), y = 0.24, r = 0.043;
    cinta(anel(s * x, y, z + 0.12, r, 1, 0, CROMO), anel(s * x, y, z + 0.005, r, 1, 0, CROMO));
    cinta(anel(s * x, y, z + 0.005, r, 0.7, -0.7, CROMO), anel(s * x, y, z, r - 0.007, -0.3, -0.95, CROMO));
    cinta(anel(s * x, y, z, r - 0.007, -1, 0, [C.metal, [0.1, 0.095, 0.09], 0.5, 1]), anel(s * x, y, z + 0.1, r - 0.007, -1, 0, FRESTA));
    const f = anel(s * x, y, z + 0.09, r - 0.006, 0, -1, FRESTA); for (let g = 1; g < lados - 1; g++) tri(f[0], f[g], f[g + 1]);
  }
  if (grau) return;
  // emblema e aleta: aquele monte de barbatana que promete downforce
  const cx = 0, cy = 0.7715, elo = (r) => Array.from({ length: 24 }, (_, g) => { const w = (g / 24) * Math.PI * 2, x = cx + Math.cos(w) * r * 1.45, y = cy + Math.sin(w) * r; return m.vert([x, y, -(pele(x, y) + 0.012)], [Math.cos(w) * 0.45, Math.sin(w) * 0.45, -0.77], ...CROMO); });
  { const a = elo(0.0165), b = elo(0.0225); a.forEach((_, g) => { const h = (g + 1) % 24; tri(a[g], a[h], b[g]); tri(a[h], b[h], b[g]); }); }
  for (const x of [-0.3, -0.18, -0.06, 0.06, 0.18, 0.3]) for (const s of [1, -1]) {
    const q = [[0.135, -1.72], [0.225, -1.72], [0.238, -2.142], [0.165, -2.15]].map(([y, z]) => m.vert([x + s * 0.0045, y, z], [s, 0, 0], ...FOSCO));
    tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]);
  }
  for (const x of [-0.3, -0.18, -0.06, 0.06, 0.18, 0.3]) { const q = [[-1, 0.165, -2.15], [1, 0.165, -2.15], [1, 0.238, -2.142], [-1, 0.238, -2.142]].map(([e, y, z]) => m.vert([x + e * 0.0045, y, z], [0, 0, -1], ...FOSCO)); tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]); }
}
// RNCWEB
