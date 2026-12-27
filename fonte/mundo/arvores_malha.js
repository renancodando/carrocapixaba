// Malha das árvores: castanheira e oiti saem do pacote assado, coqueiro e palmeira nascem aqui na unha.
import { sorteador, limitar } from '../base/matematica.js';

export const PASSO = 20;

class Copa {
  constructor() { this.v = []; this.i = []; }

  /** p em metros; balança 0–1; camada 0 = casca, 1.. = textura de folha */
  por(p, n, uv, balanca, camada, ao, abre = [0, 0]) { this.v.push([...p, balanca, camada, ...n, ao, ...uv, ...abre]); return this.v.length - 1; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }

  fechar() {
    const b = new ArrayBuffer(this.v.length * PASSO), h = new Int16Array(b), u = new Uint8Array(b), s = new Int8Array(b), w = new Uint16Array(b);
    this.v.forEach((v, k) => {
      const o = k * PASSO;
      for (let e = 0; e < 3; e++) h[o / 2 + e] = limitar(Math.round(v[e] * 400), -32767, 32767);
      u[o + 6] = limitar(v[3] * 255, 0, 255);
      u[o + 7] = v[4];
      const l = Math.hypot(v[5], v[6], v[7]) || 1;
      for (let e = 0; e < 3; e++) s[o + 8 + e] = Math.round((v[5 + e] / l) * 127);
      s[o + 11] = Math.round((limitar(v[8], 0, 1) * 2 - 1) * 127);
      w[o / 2 + 6] = limitar(v[9], 0, 1) * 65535;
      w[o / 2 + 7] = limitar(v[10], 0, 1) * 65535;
      h[o / 2 + 8] = v[11] * 8000;
      h[o / 2 + 9] = v[12] * 8000;
    });
    let alt = 0, raio = 0;
    for (const v of this.v) { alt = Math.max(alt, v[1] + Math.abs(v[12]) * 0.8); raio = Math.max(raio, Math.hypot(v[0], v[2]) + Math.abs(v[11]) * 0.8); }
    return { v: b, i: new Uint16Array(this.i), n: this.v.length, alt: alt * 1.01, raio: raio * 1.01 };
  }
}

/** Galho de verdade: liga cada ramalhete ao tronco pelo caminho mais curto e engrossa conforme o que carrega. */
function esqueleto(c, ramos, grossura) {
  const topo = Math.max(...ramos.map((r) => r[1])), baixo = Math.min(...ramos.map((r) => r[1])), rnd = sorteador(91);
  const mx = ramos.reduce((t, r) => t + r[0], 0) / ramos.length, mz = ramos.reduce((t, r) => t + r[2], 0) / ramos.length, forq = Math.max(baixo * 0.85, topo * 0.2);
  const nos = [{ p: [0, -0.15, 0], pai: -1, l: 0 }, { p: [mx * 0.12 + 0.05, forq * 0.5, mz * 0.12], pai: 0, l: 0 }, { p: [mx * 0.3, forq, mz * 0.3], pai: 1, l: 0 }];
  const falta = ramos.map((r) => [r[0], r[1] - 0.15, r[2]]).sort((a, b) => Math.hypot(a[0] - nos[2].p[0], a[1] - forq, a[2] - nos[2].p[2]) - Math.hypot(b[0] - nos[2].p[0], b[1] - forq, b[2] - nos[2].p[2]));
  for (const p of falta) {
    let m = 2, cm = 1e9;
    for (let i = 2; i < nos.length; i++) { const q = nos[i], d = Math.hypot(p[0] - q.p[0], p[1] - q.p[1], p[2] - q.p[2]), k = d * (p[1] < q.p[1] - 0.1 ? 1.7 : 1) + q.l * 0.4; if (k < cm) { cm = k; m = i; } }
    const q = nos[m];
    nos.push({ p, pai: m, l: q.l + Math.hypot(p[0] - q.p[0], p[1] - q.p[1], p[2] - q.p[2]) });
  }
  const peso = nos.map(() => 0);
  for (let i = nos.length - 1; i > 0; i--) { peso[i] = Math.max(peso[i], 1); peso[nos[i].pai] += peso[i]; }
  const raio = (i) => grossura * (peso[i] / peso[0]) ** 0.6;
  nos.forEach((q, i) => {
    if (q.pai < 0) return;
    const o = nos[q.pai], vo = o.pai < 0 ? [0, 1, 0] : [0, 1, 2].map((e) => o.p[e] - nos[o.pai].p[e]), L = Math.hypot(...[0, 1, 2].map((e) => q.p[e] - o.p[e])), lv = Math.hypot(...vo), r1 = raio(i), r0 = Math.min(raio(q.pai), r1 * (q.pai < 2 ? 2 : 1.25)) * (q.pai ? 1 : 1.25), lados = r1 > 0.07 ? 7 : r1 > 0.035 ? 5 : 3, S = L > 1.2 ? 3 : 2;
    const meio = [0, 1, 2].map((e) => o.p[e] + (vo[e] / lv) * L * 0.42 + (rnd() - 0.5) * L * 0.08);
    const cd = [0, 1, 2].map((e) => Math.abs(q.p[e] - o.p[e])), ap = cd[1] > cd[0] ? [1, 0, 0] : [0, 1, 0];
    let ant = null;
    for (let s = 0; s <= S; s++) {
      const t = s / S, p = [0, 1, 2].map((e) => (1 - t) ** 2 * o.p[e] + 2 * t * (1 - t) * meio[e] + t * t * q.p[e]), d = [0, 1, 2].map((e) => 2 * (1 - t) * (meio[e] - o.p[e]) + 2 * t * (q.p[e] - meio[e])), ld = Math.hypot(...d) || 1, w = d.map((x) => x / ld);
      const u = [w[1] * ap[2] - w[2] * ap[1], w[2] * ap[0] - w[0] * ap[2], w[0] * ap[1] - w[1] * ap[0]], lu = Math.hypot(...u), U = u.map((x) => x / lu), V = [w[1] * U[2] - w[2] * U[1], w[2] * U[0] - w[0] * U[2], w[0] * U[1] - w[1] * U[0]];
      const r = r0 + (r1 - r0) * t, l = [], h = Math.max(p[1], 0) / topo;
      for (let k = 0; k <= lados; k++) { const a = (k / lados) * 6.28318, n = [0, 1, 2].map((e) => U[e] * Math.cos(a) + V[e] * Math.sin(a)); l.push(c.por([0, 1, 2].map((e) => p[e] + n[e] * r * (q.pai ? 1 : 1 + 0.5 * (1 - t) ** 3)), n, [k / lados, ((q.l + t * L) / 3) % 1], h * h * 0.3, 0, 0.85 - 0.5 * h)); }
      if (ant) for (let k = 0; k < lados; k++) c.quad(ant[k], ant[k + 1], l[k + 1], l[k]);
      ant = l;
    }
  });
}

/** Copa: um punhado de cartas com foto das folhas, todas encarando quem olha. O shader que vira elas. */
export function deCopa(d, camada, { tronco = 0.2, esc = [1, 1, 1], qtd = 999, tam = 1, so = null, densidade, andares = 0, poda = 0 } = {}) {
  const c = new Copa(), rnd = sorteador(17), lim = [0, 2].map((e) => d.cartas.reduce(([a, b], p) => [Math.min(a, p[e]), Math.max(b, p[e])], [9, -9])), cx = (lim[0][0] + lim[0][1]) / 2, cz = (lim[1][0] + lim[1][1]) / 2;
  const ymin = Math.min(...d.cartas.map((p) => p[1])) * esc[1], vao = Math.max(...d.cartas.map((p) => p[1])) * esc[1] - ymin;
  const pos = (p) => {
    const q = [(p[0] - cx) * esc[0], p[1] * esc[1], (p[2] - cz) * esc[2]];
    if (!andares) return q;
    // castanheira de praia cresce em andar, tipo pagode: galho deitado, folha em cima, vão de céu e outro galho
    const t = limitar((q[1] - ymin) / vao, 0, 0.999) * andares, k = Math.floor(t), abre = 1.16 - 0.3 * (k / andares), onda = Math.sin(Math.atan2(q[2], q[0]) * 2 + k * 2.1) * 0.12;
    return [q[0] * abre, ymin + ((k + 0.5 + (t - k - 0.5) * 0.3 + onda) / andares) * vao, q[2] * abre];
  };
  let cartas = d.cartas.slice(0, qtd).map(pos);
  // árvore de rua a prefeitura poda por baixo, senão ninguém passa na calçada
  if (poda) cartas = cartas.filter((p, i) => p[1] > poda * (0.9 + ((i * 0.618) % 1) * 0.25));
  if (so) so = [...pos(so), so[3]];
  if (so) cartas = cartas.filter((p) => Math.hypot(p[0] - so[0], p[1] - so[1], p[2] - so[2]) < so[3]).map((p) => [p[0] - so[0], Math.max(p[1] - so[1] + so[3] * 0.45, 0.15), p[2] - so[2]]);
  if (tronco) esqueleto(c, d.ramos.map(pos).filter((r) => r[1] > poda * 0.85 && cartas.filter((p) => Math.hypot(p[0] - r[0], p[1] - r[1], p[2] - r[2]) < d.raio * 1.3).length > 3), tronco);
  const n = cartas.length, meio = [0, 1, 2].map((e) => cartas.reduce((t, p) => t + p[e], 0) / n), R = Math.max(...cartas.map((p) => Math.hypot(p[0] - meio[0], (p[1] - meio[1]) * 1.3, p[2] - meio[2]))) || 1;
  for (const p of cartas) {
    const f = [p[0] - meio[0], (p[1] - meio[1]) * 1.15 + R * 0.3, p[2] - meio[2]], dist = Math.hypot(p[0] - meio[0], (p[1] - meio[1]) * 1.3, p[2] - meio[2]) / R, cel = (rnd() * 4) | 0, r = d.raio * tam * (0.82 + rnd() * 0.4), g = (rnd() - 0.5) * (andares ? 0.5 : 1.1), chato = andares ? 0.56 : 1, lado = rnd() < 0.5 ? -1 : 1, cg = Math.cos(g) * r, sg = Math.sin(g) * r;
    c.quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => c.por(p, f, [((cel % 2) + 0.5 + a * lado * 0.494) / 2, (Math.floor(cel / 2) + 0.5 - b * 0.494) / 2], 0.3 + dist * 0.7, camada, 0.4 + 0.42 * dist + 0.16 * (p[1] - meio[1]) / R, [a * cg - b * sg * chato, a * sg + b * cg * chato])));
  }
  // elipsoide que abraça a copa: é ele que faz a conta da sombra lá dentro
  const ys = cartas.map((p) => p[1]).sort((a, b) => a - b), rs = cartas.map((p) => Math.hypot(p[0], p[2])).sort((a, b) => a - b), y0 = ys[(n * 0.03) | 0] - d.raio * 0.35, y1 = ys[(n * 0.97) | 0] + d.raio * 0.45, rx = rs[(n * 0.93) | 0] + d.raio * 0.45;
  return Object.assign(c.fechar(), { miolo: [0, (y0 + y1) / 2, 0, densidade ?? 1.75 / rx], copa: [rx, (y1 - y0) / 2] });
}

/** Coqueiro (ou palmeira): estipe curvo com anel de folha caída e copa em espiral áurea. */
export function palmeira({ alt, inclina, raio, folhas, compr, larg, semente, camada, cocos = 0, liso = false, arco = 1 }) {
  const c = new Copa(), rnd = sorteador(semente), N = 7, S = 10;
  const eixo = (t) => [inclina * t ** 1.7, alt * t, inclina * 0.25 * Math.sin(t * 3)];
  let ant = null;
  for (let j = 0; j <= S; j++) {
    const t = j / S, p = eixo(t), r = raio * (liso ? 1.15 - 0.35 * t + 0.25 * Math.sin(t * 3.1) : 0.72 - 0.2 * t + 0.75 * Math.exp(-t * 14)), l = [];
    for (let i = 0; i <= N; i++) { const a = (i / N) * 6.28318, n = [Math.cos(a), 0, Math.sin(a)]; l.push(c.por([p[0] + n[0] * r, p[1], p[2] + n[2] * r], n, [i / N, (t * alt / 3) % 1.0001], t * t * 0.5, 0, 0.9 - 0.35 * t ** 6)); }
    if (ant) for (let i = 0; i < N; i++) c.quad(ant[i + 1], ant[i], l[i], l[i + 1]);
    ant = l;
  }
  const T = eixo(1);
  if (liso) { // palmito verde da imperial
    let a0 = null;
    for (let j = 0; j <= 3; j++) { const t = j / 3, r = raio * [0.92, 1.05, 0.7, 0.3][j], l = []; for (let i = 0; i <= 6; i++) { const a = (i / 6) * 6.28318, n = [Math.cos(a), 0.1, Math.sin(a)]; l.push(c.por([T[0] + n[0] * r, T[1] + t * 1.5, T[2] + n[2] * r], n, [0.985, 0.5], 0.5, camada, 0.7)); } if (a0) for (let i = 0; i < 6; i++) c.quad(a0[i + 1], a0[i], l[i], l[i + 1]); a0 = l; }
    T[1] += 1.35;
  }
  for (let f = 0; f < folhas; f++) {
    const k = f / (folhas - 1), az = f * 2.39996 + rnd() * 0.3, el = (1.32 - 1.95 * k ** 0.85) * arco + (rnd() - 0.5) * 0.16, L = compr * (0.72 + 0.34 * Math.sin((k * 0.8 + 0.2) * 3.0)) * (0.92 + rnd() * 0.16), SEG = 6, ca = Math.cos(az), sa = Math.sin(az), seca = k > 0.93 && !liso;
    let p = [T[0], T[1] - 0.12 + 0.2 * (1 - k), T[2]], ang = el, ante = null;
    const queda = (0.17 + 0.1 * k + rnd() * 0.05) * (liso ? 1.35 : 1), torce = (rnd() - 0.5) * 0.7;
    for (let s = 0; s <= SEG; s++) {
      const t = s / SEG, d = [Math.cos(ang) * ca, Math.sin(ang), Math.cos(ang) * sa], g = torce * t, l0 = [-sa, 0, ca], u0 = [-Math.sin(ang) * ca, Math.cos(ang), -Math.sin(ang) * sa], lado = l0.map((v, e) => v * Math.cos(g) + u0[e] * Math.sin(g)), up = u0.map((v, e) => v * Math.cos(g) - l0[e] * Math.sin(g));
      const w = larg * (0.35 + 0.65 * Math.sin(Math.min(1, t * 1.25 + 0.18) * 2.6)), cai = 0.3 + 0.3 * t + 0.25 * k, uv0 = seca ? 0.5 : 0, ao = (0.45 + 0.5 * t) * (seca ? 0.8 : 1);
      // folíolo não é régua: sai aberto da raque e a ponta despenca
      const q = [-1, -0.5, 0, 0.5, 1].map((b) => {
        const m = Math.abs(b), a1 = cai, a2 = cai + 0.75, f1 = Math.min(m, 0.5), f2 = Math.max(m - 0.5, 0), sg = Math.sign(b), x = sg * w * (f1 * Math.cos(a1) + f2 * Math.cos(a2)), y = -w * (f1 * Math.sin(a1) + f2 * Math.sin(a2)), an = m < 0.25 ? 0 : m < 0.75 ? (a1 + a2) / 2 : a2;
        return c.por([0, 1, 2].map((e) => p[e] + lado[e] * x + up[e] * y * 0.55 + (e === 1 ? y * 0.45 : 0)), [0, 1, 2].map((e) => up[e] * Math.cos(an) + lado[e] * sg * Math.sin(an)), [uv0 + (0.5 + b * 0.485) * 0.485, 1 - t * 0.995], 0.5 + 0.5 * t, camada, ao);
      });
      if (ante) for (let i = 0; i < 4; i++) c.quad(ante[i], ante[i + 1], q[i + 1], q[i]);
      ante = q;
      p = [0, 1, 2].map((e) => p[e] + (d[e] * L) / SEG);
      ang -= queda * (0.98 + 0.18 * t) * (0.6 + 0.4 * Math.cos(ang));
    }
  }
  for (let k = 0; k < cocos; k++) {
    const a = rnd() * 6.28, o = [T[0] + Math.cos(a) * 0.3, T[1] - 0.28 - rnd() * 0.25, T[2] + Math.sin(a) * 0.3], r = 0.125, vs = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, -1, 0]].map((n) => c.por(n.map((x, e) => o[e] + x * r), n, [0.985, 0.2 + rnd() * 0.05], 0.5, camada, 0.55));
    for (let q = 0; q < 4; q++) { const x = vs[1 + q], y = vs[1 + ((q + 1) % 4)]; c.i.push(vs[0], y, x, vs[5], x, y); }
  }
  return Object.assign(c.fechar(), { miolo: [T[0], T[1] - 0.1 * compr, T[2], 0.3], copa: [compr * 0.85, compr * 0.55] });
}

/** Folha de coqueiro pintada: raque e uns 90 folíolos de cada lado. Metade direita = folha seca. Devolve [cor, normal+sombra]. */
export function pintarFolha() {
  const [t, tn] = [0, 1].map(() => { const c = document.createElement('canvas'); c.width = c.height = 1024; return c; });
  const x = t.getContext('2d'), y = tn.getContext('2d'), rnd = sorteador(28);
  const normal = (nx, ny, s) => `rgb(${[nx * 0.5 + 0.5, ny * 0.5 + 0.5, s].map((v) => Math.round(limitar(v, 0, 1) * 255)).join()})`;
  y.fillStyle = normal(0, 0, 0.6);
  y.fillRect(0, 0, 1024, 1024);
  [[0, ['#465f22', '#5a762f', '#6c8638', '#36501c'], '#8f9150'], [512, ['#7d6237', '#94774a', '#6b5230', '#a08656'], '#6d5535']].forEach(([ox, cores, raque]) => {
    const cx = ox + 248, N = 92;
    // de baixo pra cima: o de cima tapa o de baixo, igual telha
    for (let k = 0; k < N; k++) for (const lado of rnd() < 0.5 ? [-1, 1] : [1, -1]) {
      const v = k / (N - 1), py0 = 1012 - v * 985, comp = 236 * Math.sin(Math.min(1, v * 1.3 + 0.16) * 2.5) ** 0.7 * (0.86 + rnd() * 0.18), sobe = 50 + 120 * v + rnd() * 44 - 14, w = 4.2 + rnd() * 2.6;
      if (rnd() < (ox ? 0.3 : 0.05)) continue;
      const px = cx + lado * comp, py = py0 - sobe, mx = cx + lado * comp * 0.5, my = py0 - sobe * 0.62 - 9 + (rnd() - 0.5) * 12, L = Math.hypot(px - cx, py - py0), nx = -(py - py0) / L, ny = -(px - cx) / L, s = nx * lado < 0 ? -1 : 1, giro = (rnd() - 0.5) * 0.7;
      const lamina = (ctx, a, b, estilo) => { ctx.fillStyle = estilo; ctx.beginPath(); ctx.moveTo(cx, py0 + a * w * 0.5); ctx.quadraticCurveTo(mx, my + a * w * 1.35, px, py); ctx.quadraticCurveTo(mx, my + b * w * 1.35, cx, py0 + b * w * 0.5); ctx.fill(); };
      const g = x.createLinearGradient(cx, py0, px, py);
      g.addColorStop(0, cores[(rnd() * 4) | 0]);
      g.addColorStop(0.8, cores[(rnd() * 3) | 0]);
      g.addColorStop(1, rnd() < 0.3 ? '#9a8a4c' : cores[(rnd() * 3) | 0]);
      lamina(x, -1, 1, g);
      // folíolo é dobrado em V: metade olha pra ponta, metade pra base
      const g1 = y.createLinearGradient(cx, py0, px, py), g2 = y.createLinearGradient(cx, py0, px, py);
      [[0, 0.35], [0.25, 0.8], [1, 1]].forEach(([p, l]) => { g1.addColorStop(p, normal(nx * s * (0.5 + giro), -ny * s * (0.5 + giro), l)); g2.addColorStop(p, normal(-nx * s * (0.5 - giro), ny * s * (0.5 - giro), l * 0.8)); });
      lamina(y, -1, 0, g1);
      lamina(y, 0, 1, g2);
    }
    [[x, raque], [y, normal(0, 0, 1)]].forEach(([c, e]) => { c.fillStyle = e; c.beginPath(); c.moveTo(cx - 8, 1024); c.lineTo(cx - 1, 10); c.lineTo(cx + 1, 10); c.lineTo(cx + 8, 1024); c.fill(); });
  });
  const g = x.createLinearGradient(0, 0, 0, 1024); // canto liso pra coco e palmito
  g.addColorStop(0.15, '#a8a044');
  g.addColorStop(0.5, '#6f9142');
  x.fillStyle = g;
  x.fillRect(996, 0, 28, 1024);
  y.fillStyle = normal(0, 0, 1);
  y.fillRect(990, 0, 34, 1024);
  return [t, tn];
}
// RNCWEB
