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

  /** Rua mais perto. filtro(v) descarta trilha, terra... o que o chamador quiser. `dentro` mede da guia: na avenida larga o eixo da ruazinha do lado fica mais perto que o dela. */
  perto(x, z, { raio = 60, filtro, dx = 0, dz = 0, dentro = false } = {}) {
    let r = null, menor = raio;
    // passou de meio bloco, só as quinas pulam o vizinho do lado
    const vistos = new Set(), borda = raio > 500 ? [-raio, 0, raio] : [-raio, raio];
    for (const ex of borda) for (const ez of borda) {
      const b = this.mundo.em(x + ex, z + ez);
      if (!b || vistos.has(b)) continue;
      vistos.add(b);
      for (const v of b.rede.vias) {
        const c = v.cx, m = dentro ? menor + v.meia : menor;
        if (!c || x < c[0] - m || x > c[2] + m || z < c[1] - m || z > c[3] + m || (filtro && !filtro(v))) continue;
        const P = v.pts, lx = x - v.ox, lz = z - v.oz;
        for (let i = v.i0; i < v.i1 - 1; i++) {
          const a = i * 4, sx = P[a + 4] - P[a], sz = P[a + 5] - P[a + 1], L2 = sx * sx + sz * sz;
          if (!L2) continue;
          const t = Math.min(1, Math.max(0, ((lx - P[a]) * sx + (lz - P[a + 1]) * sz) / L2)), qx = P[a] + sx * t - lx, qz = P[a + 1] + sz * t - lz, l = Math.sqrt(L2);
          const e = Math.hypot(qx, qz), d = (dentro ? Math.max(0, e - v.meia) + e * 0.02 + (v.nome ? 0 : 0.8) : e) + (dx || dz ? (1 - Math.abs((sx * dx + sz * dz) / l)) * 5 : 0);
          if (d < menor) { menor = d; r = { v, s: P[a + 2] + t * (P[a + 6] - P[a + 2]), d: e, x: x + qx, z: z + qz, dx: sx / l, dz: sz / l }; }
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
      if (w === v || w.classe > maxClasse || (w.mao && ponta === 1) || (!terra && TERRA.has(w.piso)) || (w.fecha && (w.mao || w.t1 - w.t0 < 16))) continue;
      l.push({ v: w, sentido: ponta === 0 ? 1 : -1 });
    }
    return l;
  }

  /** Lugar no asfalto pra renascer, já virado pro lado certo. */
  renascer(x, z, giro, { recuo = 0 } = {}) {
    const dx = Math.sin(giro), dz = Math.cos(giro), bom = (v) => v.classe < 6 && v.L > 12;
    const asfalto = this.perto(x, z, { raio: 90, filtro: (v) => bom(v) && !TERRA.has(v.piso), dx, dz }), qualquer = this.perto(x, z, { raio: asfalto ? 90 : 260, filtro: bom, dx, dz });
    // asfalto tem preferência, mas quem tava na estrada de chão não quer acordar em outra rua
    const r = (asfalto && qualquer.d + 22 > asfalto.d ? asfalto : qualquer) ?? this.perto(x, z, { raio: 900, filtro: bom, dx, dz });
    if (!r) return null;
    // perto de pista interditada volta de costas pra barreira
    const F = r.v.fecha, cara = F?.b != null && r.s > F.b - 45 ? -1 : F?.a != null && r.s < F.a + 45 ? 1 : 0, de = F?.a == null ? 0 : F.a + 9, ate = F?.b == null ? r.v.L : F.b - 9;
    const lado = cara || (r.dx * dx + r.dz * dz >= 0 || r.v.mao ? 1 : -1), f = this.faixa(r.v, lado, 0), s = Math.max(Math.min(Math.max(r.s - lado * recuo, de), ate), 0), p = this.ponto(r.v, s);
    return { x: p.x - p.dz * f, z: p.z + p.dx * f, y: p.y, giro: Math.atan2(p.dx * lado, p.dz * lado), v: r.v, s, sentido: lado };
  }
}
// RNCWEB
