// Tudo de mapa: atlas do estado, rota do GPS, minimapa redondo e o mapa grande de arrastar.
import { Percurso } from '../jogo/percurso.js';
import { baixarBloco, vias as lerVias } from '../mundo/formato.js';
import { limitar, saturar } from '../base/matematica.js';

const COR = { mar: '#16405c', terra: '#3a4043', areia: '#8f8058', agua: '#1d4d6c', divisa: '#5b6468', rua: ['#f6c945', '#f7f8f5', '#e4e8e8', '#b9c1c4', '#8a9498', '#777f83', '#6b6a5e'] };
const LARG = [4.2, 3.4, 2.7, 2, 1.45, 1.1, 0.9], PLACA = 8192;

/** Fila de prioridade mínima, o básico pro A*. */
class Fila {
  constructor() { this.k = []; this.v = []; }
  get n() { return this.k.length; }
  por(k, v) { const { k: K, v: V } = this; let i = K.length; K.push(k); V.push(v); while (i) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v; }
  tirar() {
    const { k: K, v: V } = this, r = V[0], k = K.pop(), v = V.pop(), n = K.length;
    if (n) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v; }
    return r;
  }
}

/** quanto custa andar 1 m em cada classe de rua: BR anda, beco não */
const CUSTO = [0.62, 0.7, 0.8, 0.95, 1.25, 1.5, 4];

export class Atlas {
  static async abrir() { return new Atlas(await fetch('mapa/atlas.json').then((r) => { if (!r.ok) throw new Error(`atlas ${r.status}`); return r.json(); })); }

  constructor(d) {
    const P = (this.passo = d.passo);
    this.cidades = d.cidades;
    this.lugares = d.lugares.map(([nome, x, z, c, tipo]) => ({ nome, x: x * P, z: z * P, cidade: d.cidades[c], tipo }));
    this.nos = Float32Array.from(d.nos, (v) => v * P);
    this.refs = d.refs;
    this.arestas = [];
    this.liga = Array.from({ length: d.nos.length / 2 }, () => []);
    for (let i = 0; i < d.vias.length;) {
      const [a, b, c, ref, L, n] = d.vias.slice(i, i + 6), p = new Float32Array(n * 2 + 4);
      i += 6;
      let x = d.nos[a * 2], z = d.nos[a * 2 + 1];
      p[0] = x * P; p[1] = z * P;
      for (let k = 1; k <= n; k++) { x += d.vias[i++]; z += d.vias[i++]; p[k * 2] = x * P; p[k * 2 + 1] = z * P; }
      p[n * 2 + 2] = this.nos[b * 2]; p[n * 2 + 3] = this.nos[b * 2 + 1];
      const e = { a, b, classe: c & 7, mao: !!(c & 8), ref, L, p };
      this.arestas.push(e);
      this.liga[a].push(e); this.liga[b].push(e);
    }
    this.camadas(d);
  }

  camadas(d) {
    const P = this.passo, anel = (l, t) => { let x = l[0], z = l[1]; t.moveTo(x * P, z * P); for (let i = 2; i < l.length; i += 2) { x += l[i]; z += l[i + 1]; t.lineTo(x * P, z * P); } };
    this.terra = new Path2D(); this.agua = new Path2D(); this.divisas = new Path2D();
    for (const l of d.terra) { anel(l, this.terra); this.terra.closePath(); }
    for (const l of d.agua) { anel(l, this.agua); this.agua.closePath(); }
    for (const l of d.divisas) anel(l, this.divisas);
    // rua dividida em quadrados de 8 km: mapa aberto na Bahia não precisa traçar rua de Kennedy
    this.placas = new Map();
    for (const e of this.arestas) {
      const k = `${Math.floor(e.p[0] / PLACA)}_${Math.floor(e.p[1] / PLACA)}`;
      let q = this.placas.get(k);
      if (!q) this.placas.set(k, (q = { x: Math.floor(e.p[0] / PLACA) * PLACA, z: Math.floor(e.p[1] / PLACA) * PLACA, c: [] }));
      const t = (q.c[e.classe] ??= new Path2D());
      t.moveTo(e.p[0], e.p[1]);
      for (let i = 2; i < e.p.length; i += 2) t.lineTo(e.p[i], e.p[i + 1]);
    }
  }

  /** Tem água no caminho? Capuaba fica a 600 m da Beira-Mar de Vitória, só que do outro lado da baía. */
  molha(x0, z0, x1, z1) {
    this.ponta ??= document.createElement('canvas').getContext('2d');
    for (let i = 1; i < 6; i++) if (!this.ponta.isPointInPath(this.terra, x0 + ((x1 - x0) * i) / 6, z0 + ((z1 - z0) * i) / 6)) return true;
    return false;
  }

  /** Bairro e cidade de um ponto. */
  onde(x, z) {
    let c = null, dc = 9000;
    const l = [];
    for (const q of this.lugares) {
      const d = Math.hypot(q.x - x, q.z - z);
      if (q.tipo >= 2 && d < 1800) l.push([d, q]);
      if (d < dc) { dc = d; c = q; }
    }
    l.sort((a, b) => a[0] - b[0]);
    const b = (l.slice(0, 5).find(([, q]) => !this.molha(x, z, q.x, q.z)) ?? l[0])?.[1];
    return { bairro: b?.nome ?? null, cidade: (b ?? c)?.cidade ?? 'Espírito Santo', perto: c?.nome ?? null };
  }

  /** Caminho grosso pelas vias principais. Devolve [[x, z]...] ou null. */
  rota(x0, z0, x1, z1) {
    const A = this.encostar(x0, z0), B = this.encostar(x1, z1);
    if (!A || !B) return null;
    const N = this.nos, h = (n) => Math.hypot(N[n * 2] - x1, N[n * 2 + 1] - z1) * 0.6, g = new Map(), de = new Map(), f = new Fila();
    const vai = (n, c, e, vem) => { if (c < (g.get(n) ?? 1e12)) { g.set(n, c); de.set(n, [vem, e]); f.por(c + h(n), n); } };
    vai(A.e.b, (A.e.L - A.s) * CUSTO[A.e.classe], A.e, -1);
    vai(A.e.a, A.s * CUSTO[A.e.classe] * (A.e.mao ? 6 : 1), A.e, -1);
    const fecha = new Set(), alvo = [B.e.a, B.e.b];
    let fim = -1;
    while (f.n) {
      const n = f.tirar();
      if (fecha.has(n)) continue;
      fecha.add(n);
      if (alvo.includes(n)) { fim = n; break; }
      for (const e of this.liga[n]) { const vaiB = e.a === n, m = vaiB ? e.b : e.a; vai(m, g.get(n) + e.L * CUSTO[e.classe] * (e.mao && !vaiB ? 6 : 1), e, n); }
    }
    if (fim < 0) return null;
    const pts = [[B.x, B.z]];
    const trecho = (e, a) => { const q = []; for (let i = 0; i < e.p.length; i += 2) q.push([e.p[i], e.p[i + 1]]); return e.a === a ? q.reverse() : q; };
    for (let n = fim; n >= 0;) { const [vem, e] = de.get(n); if (vem < 0) { pts.push([N[n * 2], N[n * 2 + 1]]); break; } pts.push(...trecho(e, vem)); n = vem; }
    pts.push([A.x, A.z]);
    return pts.reverse();
  }

  encostar(x, z, vale) {
    let r = null, m = 12000;
    for (const e of this.arestas) {
      const p = e.p;
      if (Math.abs(p[0] - x) - e.L > m || Math.abs(p[1] - z) - e.L > m) continue;
      let s = 0;
      for (let i = 2; i < p.length; i += 2) {
        const sx = p[i] - p[i - 2], sz = p[i + 1] - p[i - 1], L2 = sx * sx + sz * sz || 1, t = saturar(((x - p[i - 2]) * sx + (z - p[i - 1]) * sz) / L2), qx = p[i - 2] + sx * t, qz = p[i - 1] + sz * t, d = Math.hypot(qx - x, qz - z), l = Math.sqrt(L2);
        if (d < m && (!vale || vale(qx, qz))) { m = d; r = { e, s: s + l * t, x: qx, z: qz, d }; }
        s += l;
      }
    }
    return r;
  }
}

/** Caminho fino, rua por rua, só no pedaço de mundo que tá carregado. Devolve [[x, z, y]...] */
export function rotaLocal(rede, x0, z0, x1, z1, { dx = 0, dz = 0 } = {}) {
  const bom = (v) => v.classe < 6, A = rede.perto(x0, z0, { raio: 60, filtro: bom, dx, dz }), B = rede.perto(x1, z1, { raio: 260, filtro: bom });
  if (!A || !B) return null;
  const O = {}, pos = new Map(), g = new Map(), de = new Map(), f = new Fila(), fecha = new Set();
  const onde = (n, v, ponta) => { if (!pos.has(n)) { rede.ponto(v, ponta ? v.L : 0, O); pos.set(n, [O.x, O.z]); } return pos.get(n); };
  const vai = (n, v, ponta, c, vem) => { if (c < (g.get(n) ?? 1e12)) { const p = onde(n, v, ponta); g.set(n, c); de.set(n, [vem, v, ponta]); f.por(c + Math.hypot(p[0] - x1, p[1] - z1) * 0.7, n); } };
  // já tá virado pra um lado: voltar custa, senão o GPS vive mandando fazer retorno
  const frente = A.dx * dx + A.dz * dz >= 0, custo = (v) => CUSTO[v.classe] ?? 2;
  if (A.v === B.v && (!A.v.mao || (B.s > A.s))) return cortar(rede, A.v, A.s, B.s);
  vai(A.v.b, A.v, 1, (A.v.L - A.s) * custo(A.v) + (frente ? 0 : 60), null);
  vai(A.v.a, A.v, 0, A.s * custo(A.v) * (A.v.mao ? 5 : 1) + (frente ? 60 : 0), null);
  const alvo = new Map([[B.v.a, B.s * (1)], [B.v.b, (B.v.L - B.s) * (B.v.mao ? 5 : 1)]]);
  let fim = null, n = 0;
  while (f.n && n++ < 9000) {
    const k = f.tirar();
    if (fecha.has(k)) continue;
    fecha.add(k);
    if (alvo.has(k)) { fim = k; break; }
    for (const { v, ponta } of rede.nos.get(k) ?? []) { if (!bom(v)) continue; const m = ponta ? v.a : v.b; vai(m, v, ponta ? 0 : 1, g.get(k) + v.L * custo(v) * (v.mao && ponta ? 5 : 1) + 4, k); }
  }
  if (fim == null) return null;
  const lista = [];
  for (let k = fim; k != null;) { const [vem, v, ponta] = de.get(k); lista.push(vem == null ? [v, A.s, ponta ? v.L : 0] : [v, ponta ? 0 : v.L, ponta ? v.L : 0]); k = vem; }
  lista.reverse();
  lista.push([B.v, fim === B.v.a ? 0 : B.v.L, B.s]);
  const pts = [];
  for (const [v, a, b] of lista) for (const p of cortar(rede, v, a, b)) { const u = pts.at(-1); if (!u || Math.hypot(u[0] - p[0], u[1] - p[1]) > 0.8) pts.push(p); }
  return pts;
}
function cortar(rede, v, a, b) {
  const n = Math.max(1, Math.ceil(Math.abs(b - a) / 7)), r = [];
  for (let i = 0; i <= n; i++) { const o = rede.ponto(v, a + ((b - a) * i) / n, {}); r.push([o.x, o.z, o.y]); }
  return r;
}


/** Minimapa: pinta um quadradão norte-em-cima de vez em quando e só gira a figura pronta no resto do tempo. */
export class Minimapa {
  constructor(tela, jogo) {
    Object.assign(this, { tela, jogo, ctx: tela.getContext('2d'), folha: document.createElement('canvas'), cx: 1e9, cz: 0, esc: 0, alcance: 130, partes: new Map(), rota: null, pinos: [] });
    this.medir();
  }
  medir() { const d = Math.min(devicePixelRatio || 1, 2.5), w = Math.round((this.tela.clientWidth || 110) * d); this.tela.width = this.tela.height = w; this.d = d; this.cx = 1e9; }

  bloco(b) {
    let q = this.partes.get(b);
    if (q) return q;
    q = { ruas: [], solo: document.createElement('canvas') };
    for (const v of b.rede.vias) {
      const t = (q.ruas[v.classe] ??= new Path2D()), P = b.rede.pts;
      for (let i = v.i0; i < v.i1; i++) { const x = P[i * 4] + b.ox, z = P[i * 4 + 1] + b.oz; if (i === v.i0) t.moveTo(x, z); else t.lineTo(x, z); }
    }
    const s = b.s?.piso ?? b.piso, k = q.solo.getContext('2d');
    const N = 256, H = b.alt, mar = [22, 64, 92], raso = [44, 104, 120], areia = [143, 128, 88], pedra = [84, 88, 90], terra = [58, 64, 67];
    q.solo.width = q.solo.height = N;
    if (s) {
      const im = k.createImageData(N, N), D = im.data;
      for (let j = 0, o = 0; j < N; j++) for (let i = 0; i < N; i++, o += 4) {
        // fundo do mar tb é areia: quem diz se tem água em cima é a altura, interpolada pra margem não sair em escadinha
        const u = i / 2, v = j / 2, a = u | 0, e = v | 0, f = u - a, g = v - e, n = e * 129 + a, h = H ? (H[n] * (1 - f) + H[n + 1] * f) * (1 - g) + (H[n + 129] * (1 - f) + H[n + 130] * f) * g : 9, t = s[e * 128 + a];
        const c = h < -1.6 || (t === 0 && h < 0.6) ? mar : h < 0.25 ? raso : t === 1 ? areia : t === 6 ? pedra : terra;
        D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = 255;
      }
      k.putImageData(im, 0, 0);
    }
    if (this.partes.size > 30) this.partes.delete(this.partes.keys().next().value);
    this.partes.set(b, q);
    return q;
  }

  folhear(x, z, esc) {
    const { folha, jogo } = this, L = Math.round(this.tela.width * 2.1), c = folha.getContext('2d');
    if (folha.width !== L) folha.width = folha.height = L;
    this.cx = x; this.cz = z; this.esc = esc;
    const r = L / 2 / esc;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = COR.mar; c.fillRect(0, 0, L, L);
    c.setTransform(esc, 0, 0, esc, L / 2 - x * esc, L / 2 - z * esc);
    c.lineCap = c.lineJoin = 'round';
    const bs = new Set();
    for (const [ex, ez] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) { const b = jogo.mundo.em(x + ex * r, z + ez * r); if (b?.rede) bs.add(b); }
    for (const b of bs) c.drawImage(this.bloco(b).solo, b.ox - 0.5, b.oz - 0.5, 1025, 1025);
    // casca escura embaixo primeiro: é ela que separa uma rua da outra
    for (let k = 6; k >= 0; k--) for (const b of bs) { const t = this.bloco(b).ruas[k]; if (!t) continue; c.strokeStyle = '#1f2325'; c.lineWidth = (LARG[k] * 1.7 + 2.2) * this.d / esc; c.stroke(t); }
    for (let k = 6; k >= 0; k--) for (const b of bs) { const t = this.bloco(b).ruas[k]; if (!t) continue; c.strokeStyle = COR.rua[k]; c.lineWidth = LARG[k] * 1.7 * this.d / esc; c.stroke(t); }
    if (this.rota) { c.strokeStyle = '#f283ae'; c.lineWidth = 5.2 * this.d / esc; c.stroke(this.rota); }
    this.velha = false;
  }

  /** pts: [[x, z]...] ou Percurso */
  tracar(pts) {
    if (!pts) this.rota = null; else {
      const t = (this.rota = new Path2D());
      if (pts instanceof Percurso) { for (let i = 0; i < pts.n; i++) t[i ? 'lineTo' : 'moveTo'](pts.x[i], pts.z[i]); if (pts.fechado) t.closePath(); } else pts.forEach((p, i) => t[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
    }
    this.velha = true;
  }

  /** gente: [{ x, z, cor, forma }] */
  quadro(x, z, giro, vel, gente) {
    const { ctx: c, tela } = this, L = tela.width, quer = vel > 24 ? 230 : vel < 17 ? 130 : this.alcance;
    this.alcance = quer;
    const esc = L / 2 / quer, sobra = (this.folha.width / 2 / esc) - quer * 1.35;
    if (this.velha || esc !== this.esc || Math.hypot(x - this.cx, z - this.cz) > Math.max(sobra, 20)) this.folhear(x, z, esc);
    const py = L * 0.64, a = giro + Math.PI, s = Math.sin(a), k = Math.cos(a);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, L, L);
    c.save();
    c.beginPath(); c.arc(L / 2, L / 2, L / 2 - 1, 0, 7); c.clip();
    c.fillStyle = COR.mar; c.fillRect(0, 0, L, L);
    c.translate(L / 2, py); c.rotate(a);
    c.drawImage(this.folha, -this.folha.width / 2 + (this.cx - x) * esc, -this.folha.height / 2 + (this.cz - z) * esc);
    c.setTransform(1, 0, 0, 1, 0, 0);
    const R = L / 2 - 7 * this.d;
    for (const g of gente) {
      let u = ((g.x - x) * k - (g.z - z) * s) * esc + L / 2, w = ((g.x - x) * s + (g.z - z) * k) * esc + py;
      const dx = u - L / 2, dy = w - L / 2, d = Math.hypot(dx, dy);
      if (d > R) { if (!g.borda) continue; u = L / 2 + (dx / d) * R; w = L / 2 + (dy / d) * R; }
      c.fillStyle = g.cor; c.strokeStyle = '#17191b'; c.lineWidth = 1.5 * this.d;
      c.beginPath();
      if (g.forma === 'placa') { const q = 4.5 * this.d; c.rect(u - q, w - q, q * 2, q * 2); } else c.arc(u, w, (g.raio ?? 4) * this.d, 0, 7);
      c.fill(); c.stroke();
    }
    c.restore();
    // vc: a seta rosa, sempre apontando pra cima
    const q = 7.5 * this.d;
    c.beginPath(); c.moveTo(L / 2, py - q * 1.25); c.lineTo(L / 2 + q, py + q); c.lineTo(L / 2, py + q * 0.45); c.lineTo(L / 2 - q, py + q); c.closePath();
    c.fillStyle = '#f283ae'; c.strokeStyle = '#f7f8f5'; c.lineWidth = 2 * this.d; c.lineJoin = 'round'; c.stroke(); c.fill();
    // norte
    const nx = L / 2 + Math.sin(a) * -0 + Math.cos(a - Math.PI / 2) * (L / 2 - 9 * this.d), ny = L / 2 + Math.sin(a - Math.PI / 2) * (L / 2 - 9 * this.d);
    c.fillStyle = '#17191b'; c.beginPath(); c.arc(nx, ny, 7 * this.d, 0, 7); c.fill();
    c.fillStyle = '#f7f8f5'; c.font = `900 ${10 * this.d}px Overpass, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', nx, ny + this.d);
  }
}

/** Mapa grande: arrasta, dá zoom e abre rua por rua qdo chega perto. */
export class MapaGrande {
  constructor(tela, atlas, { aoTocar, pinos = () => [], eu = () => null } = {}) {
    Object.assign(this, { tela, atlas, aoTocar, pinos, eu, ctx: tela.getContext('2d', { alpha: false }), x: 0, z: 0, esc: 0.01, dedos: new Map(), detalhe: new Map(), rota: null });
    for (const [t, f] of [['pointerdown', 'baixou'], ['pointermove', 'moveu'], ['pointerup', 'subiu'], ['pointercancel', 'subiu']]) tela.addEventListener(t, (e) => this[f](e));
    tela.addEventListener('wheel', (e) => { e.preventDefault(); this.rodinha = true; clearTimeout(this.assenta); this.assenta = setTimeout(() => { this.rodinha = false; this.pedir(); }, 140); this.zoom(Math.exp(-e.deltaY * 0.0016), e.offsetX, e.offsetY); }, { passive: false });
    this.obs = new ResizeObserver(() => this.medir());
    this.obs.observe(tela);
  }
  fim() { this.obs.disconnect(); cancelAnimationFrame(this.pedido); clearTimeout(this.assenta); this.detalhe.clear(); this.folha = null; }
  medir() { const d = (this.d = Math.min(devicePixelRatio || 1, 2.5)); this.w = this.tela.clientWidth; this.h = this.tela.clientHeight; this.tela.width = Math.round(this.w * d); this.tela.height = Math.round(this.h * d); this.pedir(); }

  ver(x, z, esc = this.esc) { Object.assign(this, { x, z, esc }); this.pedir(); }
  /** Voa até lá: afasta, anda e aproxima. */
  voar(x, z, esc) {
    const a = [this.x, this.z, this.esc], d = Math.hypot(x - a[0], z - a[1]), alto = Math.min(a[2], esc, Math.max(0.6 * Math.min(this.w, this.h) / Math.max(d, 1), 0.003)), T = 700, t0 = performance.now();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return this.ver(x, z, esc);
    const passo = (t) => {
      const q = saturar((t - t0) / T), f = q * q * (3 - 2 * q);
      this.x = a[0] + (x - a[0]) * f; this.z = a[1] + (z - a[1]) * f;
      this.esc = Math.exp(q < 0.5 ? Math.log(a[2]) + (Math.log(alto) - Math.log(a[2])) * (q * 2) ** 0.8 : Math.log(alto) + (Math.log(esc) - Math.log(alto)) * ((q - 0.5) * 2) ** 1.25);
      this.pedir();
      if (this.voo !== passo) return;
      if (q < 1) requestAnimationFrame(passo); else this.voo = null; // pousou: a folha esticada do voo dá lugar a uma nítida
    };
    this.voo = passo;
    requestAnimationFrame(passo);
  }

  zoom(k, px = this.w / 2, py = this.h / 2) {
    const e = limitar(this.esc * k, 0.0014, 1.6), f = 1 / this.esc - 1 / e;
    this.x += (px - this.w / 2) * f; this.z += (py - this.h / 2) * f; this.esc = e; this.voo = null;
    this.pedir();
  }
  baixou(e) { this.tela.setPointerCapture(e.pointerId); this.dedos.set(e.pointerId, [e.offsetX, e.offsetY]); if (this.dedos.size === 1) this.toque = { x: e.offsetX, y: e.offsetY, t: e.timeStamp, andou: 0 }; else this.toque = null; this.voo = null; }
  moveu(e) {
    const a = this.dedos.get(e.pointerId);
    if (!a) return;
    const n = [e.offsetX, e.offsetY];
    if (this.dedos.size === 1) { this.x -= (n[0] - a[0]) / this.esc; this.z -= (n[1] - a[1]) / this.esc; if (this.toque) this.toque.andou += Math.hypot(n[0] - a[0], n[1] - a[1]); this.pedir(); } else {
      const o = [...this.dedos].find(([k]) => k !== e.pointerId)[1], d0 = Math.hypot(a[0] - o[0], a[1] - o[1]), d1 = Math.hypot(n[0] - o[0], n[1] - o[1]);
      this.x -= (n[0] - a[0]) / 2 / this.esc; this.z -= (n[1] - a[1]) / 2 / this.esc;
      this.zoom(d1 / Math.max(d0, 1), (n[0] + o[0]) / 2, (n[1] + o[1]) / 2);
    }
    this.dedos.set(e.pointerId, n);
  }
  subiu(e) {
    this.dedos.delete(e.pointerId);
    const t = this.toque;
    if (e.type === 'pointerup' && t && t.andou < 9 && e.timeStamp - t.t < 600) this.aoTocar?.(this.x + (t.x - this.w / 2) / this.esc, this.z + (t.y - this.h / 2) / this.esc, 26 / this.esc);
    this.toque = null;
    if (!this.dedos.size) this.pedir();
  }

  pedir(suja) { if (suja && this.folha) this.folha.suja = true; this.pedido ??= requestAnimationFrame(() => { this.pedido = null; this.pintar(); }); }

  /** Rua miúda do bloco, baixada na hora que o zoom pede. */
  ruas(bx, by) {
    const k = `${bx}_${by}`;
    let q = this.detalhe.get(k);
    if (q !== undefined) return q;
    if ((this.baixando ?? 0) > 5) return null;
    this.detalhe.set(k, null);
    this.baixando = (this.baixando ?? 0) + 1;
    baixarBloco('', bx, by).then((b) => {
      const ox = bx * 1024 - 360000, oz = 7750000 - (by + 1) * 1024, c = [], nomes = [];
      for (const v of lerVias(b)) {
        if (v.L < 4) continue;
        const t = (c[v.classe] ??= new Path2D());
        for (let i = 0; i < v.p.length; i += 2) t[i ? 'lineTo' : 'moveTo'](v.p[i] + ox, v.p[i + 1] + oz);
        if (v.nome && v.L > 90) { const m = (v.p.length >> 2) << 1, a = Math.max(0, m - 2), z = Math.min(v.p.length - 2, m + 2); nomes.push({ t: v.nome, x: v.p[m] + ox, z: v.p[m + 1] + oz, a: Math.atan2(v.p[z + 1] - v.p[a + 1], v.p[z] - v.p[a]), L: v.L, c: v.classe }); }
      }
      if (this.detalhe.size > 90) for (const j of [...this.detalhe.keys()].slice(0, 30)) this.detalhe.delete(j);
      this.detalhe.set(k, { c, nomes });
    }).catch(() => {}).finally(() => { this.baixando--; this.pedir(true); });
    return null;
  }

  /** O estado inteiro tem uns 60 mil pontos. Riscar tudo a cada dedada travava o celular: risca uma folha maior que a tela e dps só desliza ela. */
  pintar() {
    const { ctx: c, esc, d, w, h } = this;
    if (!w) return;
    let f = this.folha;
    const k = f ? esc / f.esc : 0, mexendo = this.dedos.size > 0 || !!this.voo || this.rodinha, cobre = f && Math.abs(this.x - f.x) + w / 2 / esc <= f.w / 2 / f.esc && Math.abs(this.z - f.z) + h / 2 / esc <= f.h / 2 / f.esc;
    const torta = Math.abs(k - 1) > 1e-3;
    if (!f || f.suja || !cobre || k > 1.9 || k < 0.5 || (torta && !mexendo)) f = this.riscar();
    const q = esc / f.esc, L = f.w * q, A = f.h * q;
    c.setTransform(d, 0, 0, d, 0, 0);
    c.drawImage(f.tela, w / 2 + (f.x - this.x) * esc - L / 2, h / 2 + (f.z - this.z) * esc - A / 2, L, A);
    const X = (x) => (x - this.x) * esc + w / 2, Y = (z) => (z - this.z) * esc + h / 2;
    for (const p of this.pinos()) this.pino(X(p.x), Y(p.z), p);
    const eu = this.eu();
    if (eu) { const x = X(eu.x), y = Y(eu.z), q = 9; c.save(); c.translate(x, y); c.rotate(Math.PI - eu.giro); c.beginPath(); c.moveTo(0, -q * 1.3); c.lineTo(q, q); c.lineTo(0, q * 0.45); c.lineTo(-q, q); c.closePath(); c.lineWidth = 4; c.strokeStyle = '#f7f8f5'; c.stroke(); c.fillStyle = '#e4578f'; c.fill(); c.restore(); }
  }

  riscar() {
    const { atlas, esc, d } = this, f = (this.folha ??= { tela: document.createElement('canvas') });
    Object.assign(f, { x: this.x, z: this.z, esc, w: Math.ceil(this.w * 1.5), h: Math.ceil(this.h * 1.36), suja: false });
    const c = (f.c ??= f.tela.getContext('2d', { alpha: false })), { w, h } = f, E = esc * d, x0 = f.x - w / 2 / esc, x1 = f.x + w / 2 / esc, z0 = f.z - h / 2 / esc, z1 = f.z + h / 2 / esc;
    if (f.tela.width !== Math.round(w * d) || f.tela.height !== Math.round(h * d)) { f.tela.width = Math.round(w * d); f.tela.height = Math.round(h * d); }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = COR.mar; c.fillRect(0, 0, f.tela.width, f.tela.height);
    c.setTransform(E, 0, 0, E, (w / 2) * d - f.x * E, (h / 2) * d - f.z * E);
    c.lineCap = c.lineJoin = 'round';
    c.fillStyle = COR.terra; c.fill(atlas.terra, 'evenodd');
    c.fillStyle = COR.agua; c.fill(atlas.agua, 'evenodd');
    c.strokeStyle = COR.divisa; c.lineWidth = 1.2 / esc; c.setLineDash([7 / esc, 5 / esc]); c.stroke(atlas.divisas); c.setLineDash([]);
    const perto = esc > 0.085, ks = saturar((Math.log2(esc) + 9) / 6), larg = (k) => LARG[k] * (0.42 + 0.75 * ks) / esc, max = perto ? 6 : esc < 0.006 ? 1 : esc < 0.014 ? 2 : 3;
    const blocos = [];
    if (perto) for (let bx = Math.floor((x0 + 360000) / 1024); bx <= Math.floor((x1 + 360000) / 1024); bx++) for (let by = Math.floor((7750000 - z1) / 1024); by <= Math.floor((7750000 - z0) / 1024); by++) { const q = this.ruas(bx, by); if (q) blocos.push(q); }
    const placas = [...atlas.placas.values()].filter((q) => q.x < x1 + 9000 && q.x + PLACA > x0 - 9000 && q.z < z1 + 9000 && q.z + PLACA > z0 - 9000);
    for (const casca of [true, false]) for (let k = max; k >= 0; k--) {
      c.strokeStyle = casca ? '#212628' : COR.rua[k];
      c.lineWidth = larg(k) + (casca ? 2.2 / esc : 0);
      if (casca && !perto && k > 1) continue;
      for (const q of perto && blocos.length ? blocos : placas) if (q.c[k]) c.stroke(q.c[k]);
      if (perto && blocos.length && k <= 3 && casca) { c.strokeStyle = COR.rua[k]; for (const q of placas) if (q.c[k]) c.stroke(q.c[k]); }
    }
    if (this.rota) { c.strokeStyle = '#17191b'; c.lineWidth = 8 / esc; c.stroke(this.rota); c.strokeStyle = '#f283ae'; c.lineWidth = 5 / esc; c.stroke(this.rota); }
    this.rotulos(c, f, x0, x1, z0, z1, blocos);
    return f;
  }

  rotulos(c, f, x0, x1, z0, z1, blocos) {
    const { esc, d } = this, { w, h } = f, X = (x) => (x - f.x) * esc + w / 2, Y = (z) => (z - f.z) * esc + h / 2, ocup = [];
    const cabe = (x, y, a, b) => { if (x - a < 2 || x + a > w - 2 || y - b < 2 || y + b > h - 2) return false; for (const o of ocup) if (Math.abs(o[0] - x) < o[2] + a && Math.abs(o[1] - y) < o[3] + b) return false; ocup.push([x, y, a, b]); return true; };
    c.setTransform(d, 0, 0, d, 0, 0);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const lista = this.pinos();
    for (const p of lista) ocup.push([X(p.x), Y(p.z) - 14, 13, 14]);
    const escrever = (t, x, y, tam, peso, cor) => { c.font = `${peso} ${tam}px Overpass, sans-serif`; c.lineWidth = 3.5; c.strokeStyle = 'rgba(24,28,30,.85)'; c.strokeText(t, x, y); c.fillStyle = cor; c.fillText(t, x, y); };
    // o nome vai grudado na plaquinha: um monte de interrogação sem legenda ninguém sabe onde é
    c.font = '800 13px Overpass, sans-serif';
    for (const p of lista) if (p.nome && !p.solto && p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1) {
      const l = c.measureText(p.nome).width, x = X(p.x), y = Y(p.z);
      for (const [dx, dy] of [[0, 9], [l / 2 + 18, -15], [-l / 2 - 18, -15]]) if (cabe(x + dx, y + dy, l / 2 + 3, 8)) { escrever(p.nome, x + dx, y + dy, 13, 800, '#ffe9b8'); break; }
    }
    for (const tipo of [0, 1, 2, 3, 4, 5]) {
      if (esc < [0, 0.0042, 0.011, 0.02, 0.045, 0.06][tipo]) continue;
      for (const l of this.atlas.lugares) {
        if (l.tipo !== tipo || l.x < x0 || l.x > x1 || l.z < z0 || l.z > z1) continue;
        const t = tipo < 2 ? 15 - tipo : 12;
        c.font = `${tipo < 2 ? 800 : 600} ${t}px Overpass, sans-serif`;
        if (cabe(X(l.x), Y(l.z), c.measureText(l.nome).width / 2 + 5, t * 0.7)) escrever(l.nome, X(l.x), Y(l.z), t, tipo < 2 ? 800 : 600, tipo < 2 ? '#f7f8f5' : '#c8d0d2');
      }
    }
    if (esc > 0.3) for (const b of blocos) for (const n of b.nomes) {
      if (n.L * esc < 78 || n.x < x0 || n.x > x1 || n.z < z0 || n.z > z1) continue;
      c.font = '600 11px Overpass, sans-serif';
      const l = c.measureText(n.t).width;
      if (l > n.L * esc * 1.15 || !cabe(X(n.x), Y(n.z), l * 0.4 + 6, 12)) continue;
      const a = Math.cos(n.a) < 0 ? n.a + Math.PI : n.a;
      c.save(); c.translate(X(n.x), Y(n.z)); c.rotate(a); escrever(n.t, 0, 0, 11, 600, '#f7f8f5'); c.restore();
    }
  }

  /** Plaquinha marrom de atrativo turístico espetada no lugar. */
  pino(x, y, p) {
    if (x < -30 || y < -40 || x > this.w + 30 || y > this.h + 40) return;
    const c = this.ctx, l = p.aceso ? 14 : 11, a = p.aceso ? 14 : 11;
    c.fillStyle = '#c4c9cb'; c.fillRect(x - 1.2, y - 8, 2.4, 9);
    c.beginPath(); c.roundRect(x - l, y - 8 - a * 2, l * 2, a * 2, 4); c.fillStyle = p.cor ?? '#6a3a1e'; c.fill();
    c.lineWidth = 1.6; c.strokeStyle = '#f7f8f5'; c.beginPath(); c.roundRect(x - l + 2.2, y - 5.8 - a * 2, l * 2 - 4.4, a * 2 - 4.4, 2.5); c.stroke();
    c.fillStyle = '#f7f8f5'; c.font = `900 ${p.aceso ? 14 : 11}px Overpass, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(p.sinal ?? '', x, y - 7.2 - a);
  }
}
// RNCWEB
