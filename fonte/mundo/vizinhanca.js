// Quem passa perto deste canto? Perguntar pra todas as ruas do bloco em cada pontinho de calçada era metade do tempo de montagem de Vila Velha.
const CEL = 32, LADO = 1024 / CEL + 2, NINGUEM = [];
const cel = (q) => (q < 0 ? 0 : q >= 1024 ? LADO - 1 : (q >> 5) + 1); // fora do bloco cai tudo na moldura

/** Devolve (x, z) → índices, em ordem, das vias que podem estar a menos de `folga` da beira do asfalto. RNCWEB */
export function viasPerto(vs, folga) {
  const g = new Array(LADO * LADO);
  vs.forEach((v, k) => {
    const p = v.p, e = v.meia + folga + 0.01;
    for (let q = 2; q < p.length; q += 2) {
      const i0 = cel(Math.min(p[q - 2], p[q]) - e), i1 = cel(Math.max(p[q - 2], p[q]) + e), j0 = cel(Math.min(p[q - 1], p[q + 1]) - e), j1 = cel(Math.max(p[q - 1], p[q + 1]) + e);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const l = (g[j * LADO + i] ??= []); if (l[l.length - 1] !== k) l.push(k); }
    }
  });
  return (x, z) => g[cel(z) * LADO + cel(x)] ?? NINGUEM;
}
