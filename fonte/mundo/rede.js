// Grafo das ruas que estão carregadas. Serve pro GPS, pro trânsito, pro rival e pra devolver o carro pra pista.
const TERRA = new Set([4, 5]);

export class Rede {
  constructor(mundo) { this.mundo = mundo; this.nos = new Map(); this.id = 0; }

  entrou(b) {
    const P = b.rede.pts;
    for (const v of b.rede.vias) {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let i = v.i0; i < v.i1; i++) { const x = P[i * 4], z = P[i * 4 + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      Object.assign(v, { ox: b.ox, oz: b.oz, pts: P, cx: [x0 + b.ox, z0 + b.oz, x1 + b.ox, z1 + b.oz], id: ++this.id, gente: [] });
      for (const [n, ponta] of [[v.a, 0], [v.b, 1]]) { if (!this.nos.has(n)) this.nos.set(n, []); this.nos.get(n).push({ v, ponta }); }
    }
  }

  saiu(b) {
    for (const v of b.rede.vias) {
      v.morta = true;
      for (const n of [v.a, v.b]) { const l = this.nos.get(n)?.filter((q) => q.v !== v); if (l?.length) this.nos.set(n, l); else this.nos.delete(n); }
    }
  }

  /** Ponto a s metros do começo. o: { x, z, dx, dz, y } */
  ponto(v, s, o = {}) {
    const P = v.pts;
    let lo = v.i0, hi = v.i1 - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m * 4 + 2] <= s) lo = m; else hi = m; }
    const a = lo * 4, b = a + 4, L = P[b + 2] - P[a + 2] || 1, f = (s - P[a + 2]) / L, dx = P[b] - P[a], dz = P[b + 1] - P[a + 1], l = Math.hypot(dx, dz) || 1;
    o.x = P[a] + dx * f + v.ox; o.z = P[a + 1] + dz * f + v.oz; o.dx = dx / l; o.dz = dz / l;
    o.y = v.ponte ? P[a + 3] + (P[b + 3] - P[a + 3]) * f : NaN;
    return o;
  }

  /** Rua mais perto. filtro(v) descarta trilha, terra... o que o chamador quiser. */
  perto(x, z, { raio = 60, filtro, dx = 0, dz = 0 } = {}) {
    let r = null, menor = raio;
    const vistos = new Set();
    for (const [ex, ez] of [[0, 0], [raio, raio], [raio, -raio], [-raio, raio], [-raio, -raio]]) {
      const b = this.mundo.em(x + ex, z + ez);
      if (!b || vistos.has(b)) continue;
      vistos.add(b);
      for (const v of b.rede.vias) {
        const c = v.cx;
        if (!c || x < c[0] - menor || x > c[2] + menor || z < c[1] - menor || z > c[3] + menor || (filtro && !filtro(v))) continue;
        const P = v.pts, lx = x - v.ox, lz = z - v.oz;
        for (let i = v.i0; i < v.i1 - 1; i++) {
          const a = i * 4, sx = P[a + 4] - P[a], sz = P[a + 5] - P[a + 1], L2 = sx * sx + sz * sz;
          if (!L2) continue;
          const t = Math.min(1, Math.max(0, ((lx - P[a]) * sx + (lz - P[a + 1]) * sz) / L2)), qx = P[a] + sx * t - lx, qz = P[a + 1] + sz * t - lz, l = Math.sqrt(L2);
          const d = Math.hypot(qx, qz) + (dx || dz ? (1 - Math.abs((sx * dx + sz * dz) / l)) * 5 : 0);
          if (d < menor) { menor = d; r = { v, s: P[a + 2] + t * (P[a + 6] - P[a + 2]), d: Math.hypot(qx, qz), x: x + qx, z: z + qz, dx: sx / l, dz: sz / l }; }
        }
      }
    }
    return r;
  }

  /** Distância do eixo até o meio da faixa n (0 = a da direita), já com sinal: + é a direita de quem anda no sentido da via. */
  faixa(v, sentido, n = 0) {
    const larg = v.meia * 2;
    if (v.mao) { const q = Math.max(1, v.faixas), w = larg / q; return v.meia - w * (Math.min(n, q - 1) + 0.5); }
    const q = Math.max(1, v.faixas >> 1), w = v.meia / q;
    return sentido * (v.faixas < 2 ? Math.min(v.meia * 0.42, 1.2) : v.meia - w * (Math.min(n, q - 1) + 0.5));
  }
  quantas(v) { return v.mao ? Math.max(1, v.faixas) : Math.max(1, v.faixas >> 1); }

  /** Ruas que dá pra pegar saindo de v no nó da ponta. */
  saidas(v, sentido, { terra = false, maxClasse = 5 } = {}) {
    const no = sentido > 0 ? v.b : v.a, l = [];
    for (const { v: w, ponta } of this.nos.get(no) ?? []) {
      if (w === v || w.classe > maxClasse || (w.mao && ponta === 1) || (!terra && TERRA.has(w.piso))) continue;
      l.push({ v: w, sentido: ponta === 0 ? 1 : -1 });
    }
    return l;
  }

  /** Lugar no asfalto pra renascer, já virado pro lado certo. */
  renascer(x, z, giro, { recuo = 0 } = {}) {
    const dx = Math.sin(giro), dz = Math.cos(giro), bom = (v) => v.classe < 6 && v.L > 12;
    const r = this.perto(x, z, { raio: 90, filtro: (v) => bom(v) && !TERRA.has(v.piso), dx, dz }) ?? this.perto(x, z, { raio: 260, filtro: bom, dx, dz });
    if (!r) return null;
    const lado = r.dx * dx + r.dz * dz >= 0 || r.v.mao ? 1 : -1, f = this.faixa(r.v, lado, 0), s = Math.min(Math.max(r.s - lado * recuo, 0), r.v.L), p = this.ponto(r.v, s);
    return { x: p.x - p.dz * f, z: p.z + p.dx * f, y: p.y, giro: Math.atan2(p.dx * lado, p.dz * lado), v: r.v, s, sentido: lado };
  }
}
// RNCWEB
