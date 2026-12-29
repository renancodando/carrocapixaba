// Buffer de vértice que cresce sozinho + triangulação simples. RNCWEB
export class Montador {
  constructor(passo, cap = 2048) {
    this.passo = passo;
    this.n = 0;
    this.crescer(cap);
    this.idx = [];
  }

  crescer(cap) {
    const b = new ArrayBuffer(cap * this.passo);
    if (this.buf) new Uint8Array(b).set(new Uint8Array(this.buf));
    Object.assign(this, { buf: b, cap, f: new Float32Array(b), h: new Int16Array(b), uh: new Uint16Array(b), u: new Uint8Array(b), i: new Int8Array(b), w: new Uint32Array(b) });
  }

  novo() {
    if (this.n === this.cap) this.crescer(this.cap * 2);
    return this.n++;
  }

  tri(a, b, c) { this.idx.push(a, b, c); }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }

  fechar() {
    const I = this.n > 65535 ? Uint32Array : Uint16Array;
    return { v: this.buf.slice(0, this.n * this.passo), i: new I(this.idx), n: this.n };
  }
}

/** Reordena os triângulos por [corte de distância][quadra de 256 m]: dá pra pular o que a câmera não vê sem picotar em mil chamadas. */
export function porQuadra(idx, xz, grupo, cortes) {
  const n = idx.length / 3, chave = new Uint8Array(n), faixas = new Uint32Array(cortes * 16 + 1), p = [0, 0], caixas = new Float32Array(64);
  for (let i = 0; i < 64; i++) caixas[i] = i & 2 ? -1e9 : 1e9;
  for (let t = 0; t < n; t++) {
    let x = 0, z = 0;
    for (let k = 0; k < 3; k++) { xz(idx[t * 3 + k], p); x += p[0]; z += p[1]; }
    chave[t] = grupo(t) * 16 + Math.min(3, Math.max(0, Math.floor(z / 768))) * 4 + Math.min(3, Math.max(0, Math.floor(x / 768)));
    faixas[chave[t] + 1] += 3;
    // caixa de verdade de cada quadra (x0, z0, x1, z1): rua e galpão não respeitam a divisa do bloco
    const c = (chave[t] & 15) * 4;
    for (let k = 0; k < 3; k++) { xz(idx[t * 3 + k], p); caixas[c] = Math.min(caixas[c], p[0]); caixas[c + 1] = Math.min(caixas[c + 1], p[1]); caixas[c + 2] = Math.max(caixas[c + 2], p[0]); caixas[c + 3] = Math.max(caixas[c + 3], p[1]); }
  }
  for (let k = 0; k < cortes * 16; k++) faixas[k + 1] += faixas[k];
  const r = new idx.constructor(idx.length), usado = faixas.slice();
  for (let t = 0; t < n; t++) { const o = usado[chave[t]]; r[o] = idx[t * 3]; r[o + 1] = idx[t * 3 + 1]; r[o + 2] = idx[t * 3 + 2]; usado[chave[t]] = o + 3; }
  return { i: r, faixas, caixas };
}

const area2 = (p, a, b, c) => (p[b * 2] - p[a * 2]) * (p[c * 2 + 1] - p[a * 2 + 1]) - (p[c * 2] - p[a * 2]) * (p[b * 2 + 1] - p[a * 2 + 1]);

/** Tira ponto repetido, ponto no meio de reta e cauda (a borda vai 40 m e volta por cima dela msm). O esquadro do OSM vem com cada coisa... */
export function limparAnel(p, tol = 0.06) {
  let v = [];
  for (let i = 0; i < p.length; i += 2) if (!v.length || Math.hypot(p[i] - v[v.length - 1][0], p[i + 1] - v[v.length - 1][1]) > tol) v.push([p[i], p[i + 1]]);
  while (v.length > 1 && Math.hypot(v[0][0] - v[v.length - 1][0], v[0][1] - v[v.length - 1][1]) <= tol) v.pop();
  for (let mudou = true; mudou && v.length > 3;) {
    mudou = false;
    v = v.filter((b, i) => {
      const a = v[(i + v.length - 1) % v.length], c = v[(i + 1) % v.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), h = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / (L || 1);
      const ux = a[0] - b[0], uz = a[1] - b[1], wx = c[0] - b[0], wz = c[1] - b[1], u = Math.hypot(ux, uz), w = Math.hypot(wx, wz), area = Math.abs(ux * wz - uz * wx);
      // agulha é o bico fino, menos de 20 graus. canto largo de pedaço estreito fica: cortar ele abria fresta entre duas pistas
      const cauda = ux * wx + uz * wz > 0 && area < 0.25 * Math.max(u, w) && area < 0.35 * u * w;
      if (mudou || (h > 0.02 && !cauda)) return true;
      mudou = true;
      return false;
    });
  }
  return Float32Array.from(v.flat());
}

/** Corta-orelha pra polígono simples, até umas dezenas de vértices. Devolve trincas de índice com a face virada pra cima. */
export function triangular(p) {
  const n = p.length / 2, v = [], r = [];
  let a = 0;
  for (let i = 0; i < n; i++) a += p[i * 2] * p[((i + 1) % n) * 2 + 1] - p[((i + 1) % n) * 2] * p[i * 2 + 1];
  for (let i = 0; i < n; i++) v.push(a > 0 ? i : n - 1 - i);
  const igual = (i, j) => Math.abs(p[i * 2] - p[j * 2]) + Math.abs(p[i * 2 + 1] - p[j * 2 + 1]) < 1e-4, d2 = (i, j) => (p[i * 2] - p[j * 2]) ** 2 + (p[i * 2 + 1] - p[j * 2 + 1]) ** 2;
  const cruzam = (i, j, k, l) => area2(p, i, j, k) * area2(p, i, j, l) < 0 && area2(p, k, l, i) * area2(p, k, l, j) < 0;
  while (v.length > 2) {
    const m = v.length, em = (i) => v[(i + m) % m];
    let orelha = -1, nota = 0, fora = -1, raso = 1e9;
    for (let i = 0; i < m && fora < 0; i++) {
      const A = em(i - 1), B = v[i], C = em(i + 1), s = area2(p, A, B, C);
      if (Math.abs(s) < 1e-5 || igual(A, B)) { fora = i; break; } // repetido ou no meio da reta: sai sem deixar triângulo
      if (Math.abs(s) < raso) raso = Math.abs(s);
      // orelha gorda primeiro: lasca comprida deixa o chão com normal maluca
      const q = s / Math.max(d2(A, B), d2(B, C), d2(C, A));
      if (s < 0 || q <= nota) continue;
      if (v.some((o) => o !== A && o !== B && o !== C && !igual(o, A) && !igual(o, B) && !igual(o, C) && area2(p, A, B, o) >= 0 && area2(p, B, C, o) >= 0 && area2(p, C, A, o) >= 0)) continue;
      orelha = i;
      nota = q;
    }
    if (fora >= 0) { v.splice(fora, 1); continue; }
    if (orelha >= 0) { r.push(em(orelha - 1), em(orelha + 1), v[orelha]); v.splice(orelha, 1); continue; }
    // sobrou laçada: a aresta de antes cruza a de depois. corta o nó fora
    const no = v.findIndex((_, i) => m > 4 && cruzam(em(i - 1), v[i], em(i + 1), em(i + 2)));
    if (no >= 0) {
      if (area2(p, em(no - 1), v[no], em(no + 2)) > 0) r.push(em(no - 1), em(no + 2), v[no]);
      const x = v[no], y = em(no + 1);
      v.splice(v.indexOf(x), 1);
      v.splice(v.indexOf(y), 1);
      continue;
    }
    v.splice(v.findIndex((_, i) => Math.abs(area2(p, em(i - 1), v[i], em(i + 1))) === raso), 1);
  }
  return r;
}

/** Quebra triângulo grande no meio da aresta. Vizinho quebra igual, então não abre fresta. */
export function subdividir(p, tri, max) {
  const pts = Array.from(p), meio = new Map(), saida = [];
  const novo = (a, b) => {
    const k = a < b ? a * 65536 + b : b * 65536 + a;
    let m = meio.get(k);
    if (m === undefined) {
      m = pts.length / 2;
      pts.push((pts[a * 2] + pts[b * 2]) / 2, (pts[a * 2 + 1] + pts[b * 2 + 1]) / 2);
      meio.set(k, m);
    }
    return m;
  };
  const pilha = [];
  for (let i = 0; i < tri.length; i += 3) pilha.push([tri[i], tri[i + 1], tri[i + 2]]);
  const comp = (a, b) => Math.hypot(pts[a * 2] - pts[b * 2], pts[a * 2 + 1] - pts[b * 2 + 1]);
  while (pilha.length) {
    const [a, b, c] = pilha.pop(), x = comp(a, b) > max, y = comp(b, c) > max, z = comp(c, a) > max;
    if (!x && !y && !z) saida.push(a, b, c);
    else if (x && y && z) { const m = novo(a, b), n = novo(b, c), o = novo(c, a); pilha.push([a, m, o], [m, b, n], [o, n, c], [m, n, o]); }
    else if (x && y) { const m = novo(a, b), n = novo(b, c); pilha.push([m, b, n], [a, m, n], [a, n, c]); }
    else if (y && z) { const n = novo(b, c), o = novo(c, a); pilha.push([o, n, c], [a, b, n], [a, n, o]); }
    else if (z && x) { const o = novo(c, a), m = novo(a, b); pilha.push([a, m, o], [m, b, c], [m, c, o]); }
    else if (x) { const m = novo(a, b); pilha.push([a, m, c], [m, b, c]); }
    else if (y) { const n = novo(b, c); pilha.push([a, b, n], [a, n, c]); }
    else { const o = novo(c, a); pilha.push([a, b, o], [o, b, c]); }
  }
  return { p: pts, t: saida };
}
