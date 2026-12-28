// Colisão do bloco. A grade nasce no worker e a consulta roda na física, em cima da msm malha que vai pra tela. RNCWEB
const CEL = 4, N = 256; // 256 células de 4 m = 1024 m

function encher(n, caixa, larg = N, cel = CEL) {
  const conta = new Uint32Array(larg * larg + 1), cel0 = (v) => Math.min(larg - 1, Math.max(0, Math.floor(v / cel)));
  const passa = (fn) => { for (let k = 0; k < n; k++) { const c = caixa(k); if (!c) continue; const i1 = cel0(c[2]), j1 = cel0(c[3]); for (let j = cel0(c[1]); j <= j1; j++) for (let i = cel0(c[0]); i <= i1; i++) fn(j * larg + i, k); } };
  passa((q) => { conta[q + 1]++; });
  for (let i = 0; i < larg * larg; i++) conta[i + 1] += conta[i];
  const lista = new Uint32Array(conta[larg * larg]), usado = conta.slice(0, larg * larg);
  passa((q, k) => { lista[usado[q]++] = k; });
  return { conta, lista };
}

/** pecas: [buffer de vértices, índices, onde começa cada triângulo pisável]. O que cai fora do bloco é problema do vizinho. */
export function gradeVias(pecas) {
  const n = pecas.reduce((t, p) => t + p[2].length, 0), tri = new Float32Array(n * 9), tipo = new Uint8Array(n * 4), us = new Int16Array(n * 4), barro = new Uint8Array(n * 3); // us: onde cada quina fica na largura da rua, e a meia largura
  let k = 0;
  for (const [buf, idx, col] of pecas) {
    const f = new Float32Array(buf), u8 = new Uint8Array(buf), i16 = new Int16Array(buf), u16 = new Uint16Array(buf);
    // barro que veio da rua de chão. no cruzamento ele mora na quina, na fita é a distância até a ponta (vias.glsl faz a msm conta)
    const sujo = (v) => { const t = u8[v * 4 + 24], d = Math.min(u16[v * 2 + 10], u16[v * 2 + 11]) / 64; return t === 1 ? u16[v * 2 + 11] / 512 : u8[v * 4 + 25] & 128 ? 1 - d / 3.8 : 0; };
    for (const c of col) {
      const a = idx[c] * 8, b = idx[c + 1] * 8, d = idx[c + 2] * 8;
      if (Math.max(f[a], f[b], f[d]) < -1 || Math.max(f[a + 2], f[b + 2], f[d + 2]) < -1 || Math.min(f[a], f[b], f[d]) > 1025 || Math.min(f[a + 2], f[b + 2], f[d + 2]) > 1025) continue;
      tri.set([f[a], f[a + 1], f[a + 2], f[b], f[b + 1], f[b + 2], f[d], f[d + 1], f[d + 2]], k * 9);
      us.set([i16[a * 2 + 8], i16[b * 2 + 8], i16[d * 2 + 8], i16[a * 2 + 9]], k * 4);
      tipo.set([u8[a * 4 + 24], u8[a * 4 + 25] & 7, u8[a * 4 + 26], u8[a * 4 + 27]], k * 4);
      barro.set([a, b, d].map((v) => Math.max(sujo(v), 0) * 255), k * 3);
      k++;
    }
  }
  const g = encher(k, (q) => { const o = q * 9; return [Math.min(tri[o], tri[o + 3], tri[o + 6]), Math.min(tri[o + 2], tri[o + 5], tri[o + 8]), Math.max(tri[o], tri[o + 3], tri[o + 6]), Math.max(tri[o + 2], tri[o + 5], tri[o + 8])]; });
  return { tri: tri.slice(0, k * 9), tipo: tipo.slice(0, k * 4), us: us.slice(0, k * 4), barro: barro.slice(0, k * 3), ...g };
}

/** paredes e muretas: [x0, z0, x1, z1, base, topo]; troncos: [x, z, raio] */
export function gradeParedes(segs, troncos) {
  const g = encher(segs.length / 6, (k) => { const o = k * 6; if (Math.max(segs[o], segs[o + 2]) < -3 || Math.max(segs[o + 1], segs[o + 3]) < -3 || Math.min(segs[o], segs[o + 2]) > 1027 || Math.min(segs[o + 1], segs[o + 3]) > 1027) return null; return [Math.min(segs[o], segs[o + 2]) - 0.1, Math.min(segs[o + 1], segs[o + 3]) - 0.1, Math.max(segs[o], segs[o + 2]) + 0.1, Math.max(segs[o + 1], segs[o + 3]) + 0.1]; }, 128, 8);
  const t = encher(troncos.length / 3, (k) => { const o = k * 3; return [troncos[o] - troncos[o + 2], troncos[o + 1] - troncos[o + 2], troncos[o] + troncos[o + 2], troncos[o + 1] + troncos[o + 2]]; }, 128, 8);
  return { segs, conta: g.conta, lista: g.lista, troncos, tconta: t.conta, tlista: t.lista };
}

/** Triângulo mais alto que ainda tá abaixo de `teto`. saida: { y, nx, ny, nz, tipo, piso, u, meia, fl, guia, barro } */
export function pisoVia(g, x, z, teto, saida) {
  const i = Math.floor(x / CEL), j = Math.floor(z / CEL);
  if (i < 0 || j < 0 || i >= N || j >= N) return false;
  const c = j * N + i, t = g.tri;
  let melhor = -1e9, qual = -1, pu = 0, pv = 0;
  for (let p = g.conta[c]; p < g.conta[c + 1]; p++) {
    const k = g.lista[p], o = k * 9, ax = t[o], az = t[o + 2], bx = t[o + 3] - ax, bz = t[o + 5] - az, cx = t[o + 6] - ax, cz = t[o + 8] - az, px = x - ax, pz = z - az, d = bx * cz - cx * bz;
    if (d > -1e-9 && d < 1e-9) continue;
    const u = (px * cz - cx * pz) / d, v = (bx * pz - px * bz) / d;
    if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
    const y = t[o + 1] + (t[o + 4] - t[o + 1]) * u + (t[o + 7] - t[o + 1]) * v;
    if (y > melhor && y < teto) { melhor = y; qual = k; pu = u; pv = v; }
  }
  if (qual < 0) return false;
  const o = qual * 9, ux = t[o + 3] - t[o], uy = t[o + 4] - t[o + 1], uz = t[o + 5] - t[o + 2], vx = t[o + 6] - t[o], vy = t[o + 7] - t[o + 1], vz = t[o + 8] - t[o + 2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const l = (ny < 0 ? -1 : 1) * (Math.hypot(nx, ny, nz) || 1);
  nx /= l; ny /= l; nz /= l;
  saida.y = melhor; saida.nx = nx; saida.ny = ny; saida.nz = nz;
  const q = qual * 4, m = g.us, u0 = m[q];
  saida.tipo = g.tipo[q];
  saida.piso = g.tipo[q + 1];
  saida.fl = g.tipo[q + 2];
  saida.u = (u0 + (m[q + 1] - u0) * pu + (m[q + 2] - u0) * pv) / 1024;
  saida.meia = m[q + 3] / 1024;
  saida.guia = g.tipo[q + 3] & (saida.u > 0 ? 16 : 8) ? 0 : 1;
  const w = g.barro, b = qual * 3;
  saida.barro = (w[b] + (w[b + 1] - w[b]) * pu + (w[b + 2] - w[b]) * pv) / 255;
  return true;
}

/** Chama fn(ax, az, bx, bz, y0, y1) pra cada parede perto do ponto e fnT(x, z, r) pra cada tronco. */
export function vizinhas(g, x, z, raio, fn, fnT) {
  const c = (v) => Math.min(127, Math.max(0, Math.floor(v / 8))), i0 = c(x - raio), i1 = c(x + raio), j0 = c(z - raio), j1 = c(z + raio), s = g.segs, t = g.troncos;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const q = j * 128 + i;
    for (let p = g.conta[q]; p < g.conta[q + 1]; p++) { const o = g.lista[p] * 6; fn(s[o], s[o + 1], s[o + 2], s[o + 3], s[o + 4], s[o + 5]); }
    for (let p = g.tconta[q]; p < g.tconta[q + 1]; p++) { const o = g.tlista[p] * 3; fnT(t[o], t[o + 1], t[o + 2]); }
  }
}
