// Malha das árvores: castanheira e oiti saem do pacote assado, coqueiro e palmeira nascem aqui na unha.
import { sorteador, limitar, suavizar } from '../base/matematica.js';

export const PASSO = 24;
// metros de casca por volta da textura (o shader multiplica por 8). com volta curta ela recomeçava no meio do tronco e aparecia a emenda
const CASCA = 24;

// 26 rumos espalhados por igual na esfera: em cada um conta quanto de folha tem no caminho
const RUMOS = Array.from({ length: 26 }, (_, i) => { const y = 1 - (2 * i + 1) / 26, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
/** Por onde a luz entra: média e direção (harmônico de 1ª ordem) da transmissão, já somando todos os rumos. */
function banho(caminho) {
  const s = [0, 0, 0, 0];
  for (const d of RUMOS) { const t = Math.exp(-caminho(d)) / RUMOS.length; s[0] += t; for (let e = 0; e < 3; e++) s[e + 1] += 3 * t * d[e]; }
  return s;
}

class Copa {
  constructor() { this.v = []; this.i = []; }

  /** p em metros; balança 0–1; camada 0 = casca, 1.. = textura de folha; luz = [média, x, y, z] do banho; broto = folha nova, mais clara */
  por(p, n, uv, balanca, camada, ao, abre = [0, 0], luz = null, broto = 0) { this.v.push([...p, balanca, camada, ...n, luz ? luz[0] : ao, ...uv, ...abre, ...(luz ? luz.slice(1) : n.map((x) => x * 0.45)), broto]); return this.v.length - 1; }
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
      for (let e = 0; e < 3; e++) s[o + 20 + e] = Math.round(limitar(v[13 + e], -1, 1) * 127);
      s[o + 23] = Math.round(limitar(v[16], -1, 1) * 127);
    });
    let alt = 0, raio = 0;
    for (const v of this.v) { alt = Math.max(alt, v[1] + Math.abs(v[12]) * 0.8); raio = Math.max(raio, Math.hypot(v[0], v[2]) + Math.abs(v[11]) * 0.8); }
    return { v: b, i: new Uint16Array(this.i), n: this.v.length, alt: alt * 1.01, raio: raio * 1.01 };
  }
}

const V = (a, b, k = 1) => a.map((x, e) => x + b[e] * k), tam = (v) => Math.hypot(...v) || 1, un = (v) => v.map((x) => x / tam(v)), pt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Galho de verdade: liga cada ramalhete ao tronco pelo caminho mais curto e engrossa conforme o que carrega. */
function esqueleto(c, ramos, grossura, mastro) {
  const topo = Math.max(...ramos.map((r) => r[1])), baixo = Math.min(...ramos.map((r) => r[1])), rnd = sorteador(91);
  const mx = ramos.reduce((t, r) => t + r[0], 0) / ramos.length, mz = ramos.reduce((t, r) => t + r[2], 0) / ramos.length, forq = Math.max(baixo * 0.85, topo * 0.2);
  const nos = [{ p: [0, -0.3, 0], pai: -1, l: 0 }, { p: [mx * 0.12 + 0.05, forq * 0.5, mz * 0.12], pai: 0, l: forq * 0.5 + 0.3 }, { p: [mx * 0.3, forq, mz * 0.3], pai: 1, l: forq + 0.3 }];
  // eucalipto e casuarina têm um tronco só até a ponta, galho sai dele. sem isso o caminho mais curto fazia o tronco em zigue-zague
  if (mastro) { nos.length = 1; mastro.forEach((p, i) => nos.push({ p, pai: i, l: p[1] })); }
  const falta = ramos.map((r) => [r[0], r[1] - 0.15, r[2]]).sort((a, b) => Math.hypot(a[0] - nos[2].p[0], a[1] - forq, a[2] - nos[2].p[2]) - Math.hypot(b[0] - nos[2].p[0], b[1] - forq, b[2] - nos[2].p[2]));
  for (const p of falta) {
    let m = 2, cm = 1e9;
    for (let i = 2; i < nos.length; i++) { const q = nos[i], d = Math.hypot(p[0] - q.p[0], p[1] - q.p[1], p[2] - q.p[2]), k = d * (p[1] < q.p[1] - 0.1 ? 1.7 : 1) + q.l * 0.4; if (k < cm) { cm = k; m = i; } }
    const q = nos[m];
    nos.push({ p, pai: m, l: q.l + Math.hypot(p[0] - q.p[0], p[1] - q.p[1], p[2] - q.p[2]) });
  }
  const peso = nos.map(() => 0);
  for (let i = nos.length - 1; i > 0; i--) { peso[i] = Math.max(peso[i], 1); peso[nos[i].pai] += peso[i]; }
  const raio = (i) => grossura * (peso[i] / peso[0]) ** 0.6, filhos = nos.map(() => []), nota = (a, b) => peso[b] - peso[a];
  for (let i = 1; i < nos.length; i++) filhos[nos[i].pai].push(i);
  const fila = [[0]];
  // cada pernada é um tubo só, do pé até a ponta. era um tubo por pedaço e aparecia fresta de céu no meio do tronco
  while (fila.length) {
    const l = fila.pop();
    for (let i = l.at(-1); filhos[i].length; l.push(i)) {
      const [vai, ...sai] = filhos[i].sort(nota);
      for (const f of sai) fila.push([i, f]);
      i = vai;
    }
    if (l.length < 2) continue;
    const P = l.map((i) => nos[i].p), pe = l[0] === 0, r = l.map(raio), de = nos[l[0]].pai;
    r[0] = pe ? r[0] * 1.08 : Math.min(r[0], r[1] * 1.25);
    // galho sai no embalo de quem carrega ele e só depois toma o rumo dele
    const tg = P.map((q, k) => (k === 0 ? (pe ? [0, tam(V(P[1], q, -1)), 0] : V(V(P[1], q, -1), un(V(q, nos[Math.max(de, 0)].p, -1)), tam(V(P[1], q, -1)) * 0.7).map((x) => x * 0.6)) : k === P.length - 1 ? V(q, P[k - 1], -1) : V(P[k + 1], P[k - 1], -1).map((x) => x * 0.5)));
    let U = null, ant = null;
    for (let k = 0; k < P.length - 1; k++) {
      const L = tam(V(P[k + 1], P[k], -1)), S = L > 1.2 ? 3 : 2, passos = pe && k === 0 ? [0, 0.3, 0.42, 0.62, 0.95, 1.5].map((h) => h / L).filter((x) => x < 0.85).concat(1) : Array.from({ length: S + (k ? 0 : 1) }, (_, s) => (s + (k ? 1 : 0)) / S);
      for (const s of passos) {
        const s2 = s * s, s3 = s2 * s, h1 = 2 * s3 - 3 * s2 + 1, h2 = s3 - 2 * s2 + s, h3 = 3 * s2 - 2 * s3, h4 = s3 - s2;
        const c0 = [0, 1, 2].map((e) => h1 * P[k][e] + h2 * tg[k][e] + h3 * P[k + 1][e] + h4 * tg[k + 1][e]), w = un([0, 1, 2].map((e) => (6 * s2 - 6 * s) * (P[k][e] - P[k + 1][e]) + (3 * s2 - 4 * s + 1) * tg[k][e] + (3 * s2 - 2 * s) * tg[k + 1][e]));
        U ??= Math.abs(w[1]) > 0.7 ? [1, 0, 0] : [0, 1, 0];
        U = un(V(U, w, -pt(U, w)));
        const T = [w[1] * U[2] - w[2] * U[1], w[2] * U[0] - w[0] * U[2], w[0] * U[1] - w[1] * U[0]], R = r[k] + (r[k + 1] - r[k]) * s, alto = Math.max(c0[1], 0) / topo, abre = pe ? Math.exp(-Math.max(c0[1], 0) / 0.26) : 0;
        const lados = abre > 0.2 ? 13 : R > 0.11 ? 9 : R > 0.06 ? 7 : R > 0.03 ? 5 : 3, anel = [];
        for (let q = 0; q <= lados; q++) {
          const g = ((q % lados) / lados) * 6.28318, n = [0, 1, 2].map((e) => U[e] * Math.cos(g) + T[e] * Math.sin(g)), raiz = Math.max(Math.cos(g * 4 + 0.9 * Math.sin(g * 2 + 1)), 0) ** 1.4;
          const f = 1 + abre * (0.22 + 0.62 * raiz) + (R > 0.07 ? 0.06 * Math.sin(c0[1] * 2.7 + g * 2) + 0.04 * Math.sin(c0[1] * 5.3 - g * 3) : 0);
          anel.push(c.por(V(c0, n, R * f), [n[0], n[1] + abre * 0.7, n[2]], [q / lados, (nos[l[k]].l + s * L) / CASCA], alto * alto * 0.3, 0, (0.85 - 0.5 * alto) * (1 - 0.4 * abre)));
        }
        // anel de cima pode ter menos lado que o de baixo: costura andando nos dois ao msm tempo
        if (ant) for (let i = 0, j = 0, A = ant.length - 1, B = lados; i < A || j < B;) if (j >= B || (i < A && (i + 1) * B <= (j + 1) * A)) c.i.push(ant[i], ant[++i], anel[j]); else c.i.push(ant[i], anel[j + 1], anel[j++]);
        ant = anel;
      }
    }
  }
}

/** Copa: um punhado de cartas com foto das folhas, todas encarando quem olha. O shader que vira elas. */
export function deCopa(d, camada, { tronco = 0.2, esc = [1, 1, 1], qtd = 999, tam = 1, so = null, densidade = 2.4, andares = 0, poda = 0, celas = [0, 1, 2, 3], gira = 1.1, acende = 1, rasga = 0, semente = 3 } = {}) {
  const c = new Copa(), rnd = sorteador(17), lim = [0, 2].map((e) => d.cartas.reduce(([a, b], p) => [Math.min(a, p[e]), Math.max(b, p[e])], [9, -9])), cx = (lim[0][0] + lim[0][1]) / 2, cz = (lim[1][0] + lim[1][1]) / 2;
  const ymin = Math.min(...d.cartas.map((p) => p[1])) * esc[1], vao = Math.max(...d.cartas.map((p) => p[1])) * esc[1] - ymin;
  const pos = (p) => {
    const q = [(p[0] - cx) * esc[0], p[1] * esc[1], (p[2] - cz) * esc[2], p[3] ?? 1];
    if (!andares) return q;
    // castanheira de praia cresce em andar, tipo pagode: galho deitado, folha em cima, vão de céu e outro galho
    const t = limitar((q[1] - ymin) / vao, 0, 0.999) * andares, k = Math.floor(t), az = Math.atan2(q[2], q[0]), longe = Math.min(1, Math.hypot(q[0], q[2]) / 3.2);
    // cada lado do andar sobe ou cai por conta própria. com o disco inteiro na mesma altura, de longe virava bandeja de garçom
    const onda = (Math.sin(az * 2 + k * 2.1) * 0.24 + Math.sin(az * 3 - k * 1.7 + 0.8) * 0.2) * longe, abre = (1.16 - 0.3 * (k / andares)) * (1 + 0.16 * Math.sin(az * 3 + k * 2.6) * longe);
    return [q[0] * abre, ymin + ((k + 0.5 + (t - k - 0.5) * (0.42 + 0.3 * (1 - longe)) + onda) / andares) * vao, q[2] * abre];
  };
  let cartas = d.cartas.slice(0, qtd).map(pos);
  // árvore do mato briga por luz com a vizinha: um lado estica, outro falha, e sempre tem raminho furando o contorno. sem isso a mata era um saco de brócolis
  const eixo = [0, 1, 2].map((e) => cartas.reduce((t, p) => t + p[e], 0) / cartas.length), longe = Math.max(...cartas.map((p) => Math.hypot(...eixo.map((c, e) => p[e] - c)))), onda = (x, y, z, k) => Math.sin(x * k + semente) * Math.sin(y * k * 1.2 + semente * 1.7 + 0.6) + Math.sin(z * k * 1.1 + semente * 0.7 + 2) * Math.cos(x * k * 0.7 - y * k * 0.8 + semente);
  const estica = (p) => {
    if (!rasga) return p;
    const v = eixo.map((c, e) => p[e] - c), l = Math.hypot(...v) || 1, u = v.map((x) => x / l), f = 1 + rasga * onda(u[0], u[1], u[2], 2.9) * Math.min(1, l / longe + 0.25);
    return [...eixo.map((c, e) => c + v[e] * (e === 1 ? 1 + (f - 1) * 0.8 : f)), ...p.slice(3)];
  };
  if (rasga) {
    cartas = cartas.map(estica).filter((p) => onda(p[0] * 0.9, p[1] * 0.9, p[2] * 0.9, 1) > -0.95 || Math.hypot(...eixo.map((c, e) => p[e] - c)) < longe * 0.35);
    const fora = cartas.filter((p) => Math.hypot(...eixo.map((c, e) => p[e] - c)) > longe * 0.6);
    for (const p of fora) if (rnd() < 0.62) { const v = eixo.map((c, e) => p[e] - c + (rnd() - 0.5) * longe * 0.7), l = Math.hypot(...v), s = d.raio * (0.75 + rnd() * 0.75) * (1 - 0.5 * Math.max(v[1] / l, 0) ** 3); cartas.push([p[0] + (v[0] / l) * s, p[1] + (Math.abs(v[1]) / l) * s * 0.9 + 0.1, p[2] + (v[2] / l) * s, 0.42 + rnd() * 0.24]); }
  }
  // árvore de rua a prefeitura poda por baixo, senão ninguém passa na calçada
  if (poda) cartas = cartas.filter((p, i) => p[1] > poda * (0.9 + ((i * 0.618) % 1) * 0.25));
  if (so) so = [...pos(so), so[3]];
  if (so) cartas = cartas.filter((p) => Math.hypot(p[0] - so[0], p[1] - so[1], p[2] - so[2]) < so[3]).map((p) => [p[0] - so[0], Math.max(p[1] - so[1] + so[3] * 0.45, 0.15), p[2] - so[2]]);
  if (d.corpo) d.corpo(c);
  else if (d.mastro) esqueleto(c, d.ramos.map(pos), tronco, d.mastro.map(pos));
  else if (tronco) esqueleto(c, d.ramos.map(pos).map(estica).filter((r) => r[1] > poda * 0.85 && cartas.filter((p) => Math.hypot(p[0] - r[0], p[1] - r[1], p[2] - r[2]) < d.raio * 1.3).length > 3), tronco);
  const n = cartas.length, meio = [0, 1, 2].map((e) => cartas.reduce((t, p) => t + p[e], 0) / n), R = Math.max(...cartas.map((p) => Math.hypot(p[0] - meio[0], (p[1] - meio[1]) * 1.3, p[2] - meio[2]))) || 1;
  const lista = cartas.map(([x, y, z, k = 1]) => ({ p: [x, y, z], cel: celas[(rnd() * celas.length) | 0], r: d.raio * tam * k * (0.82 + rnd() * 0.4), g: (rnd() - 0.5) * (andares ? 0.5 : gira), lado: rnd() < 0.5 ? -1 : 1, broto: rnd() })), chato = andares ? 0.56 : 1;
  // cada ramalhete é uma bola de folha que tapa os outros: sai daí o ramo aceso em cima e o vão escuro embaixo, que bola lisa não tem
  const bolas = new Float32Array(n * 4);
  lista.forEach(({ p, r }, k) => bolas.set([p[0], p[1] / chato, p[2], r * 0.62], k * 4));
  const corda = (q, w) => {
    const y = q[1] / chato, dy = w[1] / chato, a = w[0] * w[0] + dy * dy + w[2] * w[2];
    let L = 0;
    for (let k = 0; k < bolas.length; k += 4) {
      const x = q[0] - bolas[k], h = y - bolas[k + 1], z = q[2] - bolas[k + 2], b = x * w[0] + h * dy + z * w[2], D = b * b - a * (x * x + h * h + z * z - bolas[k + 3] * bolas[k + 3]);
      if (D <= 0) continue;
      const e = Math.sqrt(D), fim = (e - b) / a;
      if (fim > 0) L += fim - Math.max((-e - b) / a, 0);
    }
    return L;
  };
  const folha = densidade / (RUMOS.reduce((t, w) => t + corda(meio, w), 0) / RUMOS.length || 1);
  for (const { p, cel, r, g, lado, broto } of lista) {
    const f = [p[0] - meio[0], (p[1] - meio[1]) * 1.15 + R * 0.3, p[2] - meio[2]], dist = Math.hypot(p[0] - meio[0], (p[1] - meio[1]) * 1.3, p[2] - meio[2]) / R, cg = Math.cos(g) * r, sg = Math.sin(g) * r;
    const luz = [-1, 1].map((b) => { const q = [p[0], p[1] + b * r * 0.5 * chato, p[2]]; return banho((w) => corda(q, w) * folha); });
    c.quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => c.por(p, f, [((cel % 2) + 0.5 + a * lado * 0.494) / 2, (Math.floor(cel / 2) + 0.5 - b * 0.494) / 2], 0.3 + dist * 0.7, camada, 0, [a * cg - b * sg * chato, a * sg + b * cg * chato], luz[b > 0 ? 1 : 0], broto * 1.2 - 0.75 + luz[1][0] * 0.5)));
  }
  const grosso = c.i.length;
  d.raizes?.(c);
  // elipsoide que abraça a copa: diz onde o raio de sol sai dela, pra sombra do prédio do lado entrar na conta
  const ys = cartas.map((p) => p[1]).sort((a, b) => a - b), rs = cartas.map((p) => Math.hypot(p[0], p[2])).sort((a, b) => a - b), y0 = ys[(n * 0.03) | 0] - d.raio * 0.35, y1 = ys[(n * 0.97) | 0] + d.raio * 0.45, rx = rs[(n * 0.93) | 0] + d.raio * 0.45;
  return Object.assign(c.fechar(), { miolo: [0, (y0 + y1) / 2, 0, acende], copa: [rx, (y1 - y0) / 2], grosso });
}

const juntas = (rnd, centro, raio, n, chato = 0.7) => Array.from({ length: n }, () => { const a = rnd() * 6.2832, h = rnd() * 2 - 1, r = raio * Math.cbrt(rnd()), s = Math.sqrt(1 - h * h); return [centro[0] + Math.cos(a) * s * r, centro[1] + h * r * chato, centro[2] + Math.sin(a) * s * r]; });

/** Árvore de tronco único que o scanner não trouxe: galho em espiral subindo o mastro e ramalhete na ponta. forma(t) = quanto a copa abre em cada altura dela. */
export function deMastro({ semente, alt, saia, raio, galhos, cheio, sobe, torto, forma, espalha, plumas = null, ponta = cheio + 2, solto = 0.65 }) {
  const rnd = sorteador(semente), cartas = [], ramos = [], mastro = [], eixo = (t) => [Math.sin(t * 2.9) * torto * t, alt * t, (Math.cos(t * 2.1 + 1) - 0.54) * torto * t];
  for (let k = 0; k <= 7; k++) mastro.push(eixo(k ? saia * 0.7 + (0.97 - saia * 0.7) * (k / 7) : saia * 0.35));
  for (let g = 0; g < galhos; g++) {
    const t = (g + 0.2 + rnd() * 0.6) / galhos, R = forma(t) * (1.25 - solto + rnd() * solto), az = g * 2.39996 + rnd() * 0.7, o = eixo(saia + (1 - saia) * t), p = [o[0] + Math.cos(az) * R, o[1] + (R * sobe - 0.4) * (0.6 + rnd() * 0.6), o[2] + Math.sin(az) * R];
    ramos.push([o[0] + (p[0] - o[0]) * 0.86, o[1] + (p[1] - o[1]) * 0.86, o[2] + (p[2] - o[2]) * 0.86]);
    // pluma vai afinando pra ponta do galho e pra ponta da árvore: 4º número é o tamanho dela
    if (plumas) { for (const [k, quantas, cai, tam = 1] of plumas) if (k > 0.9 || R * k > 0.5) cartas.push(...juntas(rnd, [0, 1, 2].map((e) => o[e] + (p[e] - o[e]) * k - (e === 1 ? cai : 0)), espalha * (0.6 + 0.4 * k), quantas).map((c) => [...c, tam * (1.15 - 0.5 * t)])); continue; }
    cartas.push(...juntas(rnd, p, espalha, cheio));
    if (R > 1.9) cartas.push(...juntas(rnd, [(o[0] + p[0]) / 2, (o[1] + p[1]) / 2, (o[2] + p[2]) / 2], espalha * 0.7, cheio >> 1));
  }
  cartas.push(...juntas(rnd, eixo(1), espalha, ponta));
  return { cartas, ramos, mastro, raio };
}

/** Flamboyant e sibipiruna: guarda-chuva largo e ralo, com céu aparecendo entre um galho e outro. */
export function deGuardaChuva({ semente, alt, larg, raio, galhos, cheio }) {
  const rnd = sorteador(semente), cartas = [], ramos = [];
  for (let g = 0; g < galhos; g++) {
    const k = Math.sqrt((g + 0.5) / galhos), az = g * 2.39996 + rnd() * 0.5, r = larg * k * (0.86 + rnd() * 0.26), y = alt - 3.1 * k ** 2.4 - rnd() * 1.1, p = [Math.cos(az) * r, y, Math.sin(az) * r];
    ramos.push([p[0] * 0.93, y - 0.35, p[2] * 0.93]);
    cartas.push(...juntas(rnd, p, 0.95, cheio, 0.42));
  }
  return { cartas, ramos, raio };
}

/** Árvore moça de calçada (aroeira, quaresmeira): pernada pra todo lado, copa torta e buraco de céu. A do scanner, encolhida, virava pirulito. */
export function deCopaSolta({ semente, alt, larg, raio, pernadas, cheio }) {
  const rnd = sorteador(semente), cartas = [], ramos = [];
  for (let p = 0; p < pernadas; p++) {
    const az = p * 2.39996 + rnd() * 1.1, k = (p + 0.5) / pernadas, abre = larg * (0.25 + 0.75 * Math.sqrt(k)) * (0.75 + rnd() * 0.45), topo = alt * (1 - 0.5 * k ** 1.3) * (0.88 + rnd() * 0.2);
    for (let g = 0; g < 2; g++) {
      const a = az + (g ? (rnd() - 0.5) * 1.6 : 0), r = abre * (g ? 0.35 + rnd() * 0.45 : 1), o = [Math.cos(a) * r, topo - g * (0.35 + rnd() * 0.7), Math.sin(a) * r];
      ramos.push([o[0] * 0.92, o[1] - 0.2, o[2] * 0.92]);
      cartas.push(...juntas(rnd, o, raio * (0.9 + rnd() * 0.8), cheio - ((rnd() * 5) | 0), 0.6), ...juntas(rnd, [o[0] * 0.5, o[1] - 0.3, o[2] * 0.5], raio * 1.6, 1));
    }
  }
  return { cartas, ramos, raio };
}

/** Cano simples que segue os pontos: raiz de mangue não carrega ninguém, dispensa o esqueleto. */
function cano(c, P, raio, lados, luz) {
  let ant = null, U = [1, 0, 0];
  P.forEach((p, k) => {
    const w = un(V(P[Math.min(k + 1, P.length - 1)], P[Math.max(k - 1, 0)], -1));
    U = un(V(U, w, -pt(U, w)));
    const T = [w[1] * U[2] - w[2] * U[1], w[2] * U[0] - w[0] * U[2], w[0] * U[1] - w[1] * U[0]];
    const anel = Array.from({ length: lados + 1 }, (_, q) => { const g = ((q % lados) / lados) * 6.28318, n = [0, 1, 2].map((e) => U[e] * Math.cos(g) + T[e] * Math.sin(g)); return c.por(V(p, n, raio(k / (P.length - 1))), n, [q / lados, (k * 0.4) / CASCA], 0, 0, luz(p[1])); });
    if (ant) for (let q = 0; q < lados; q++) c.quad(ant[q], ant[q + 1], anel[q + 1], anel[q]);
    ant = anel;
  });
}

/** Mangue-vermelho: tronco fino que nem encosta na lama, em pé numa gaiola de raiz arqueada. Vem a touceira inteira de uma vez, senão fechar a copa custava o quádruplo de árvore. */
export function deMangue({ semente, alt, larg, raio, pes, galhos, cheio }) {
  const rnd = sorteador(semente), cartas = [], troncos = [];
  for (let p = 0; p < pes; p++) {
    const k = Math.sqrt((p + 0.3) / pes), az = p * 2.39996 + rnd() * 0.7, o = [Math.cos(az) * larg * k * 0.74, 0, Math.sin(az) * larg * k * 0.74], topo = alt * (1 - 0.3 * k * k) * (0.88 + rnd() * 0.2), ramos = [];
    for (let g = 0; g < galhos; g++) {
      const a = g * 2.39996 + rnd() * 1.2, r = larg * 0.5 * Math.sqrt((g + 0.3) / galhos) * (0.8 + rnd() * 0.4), q = [o[0] + Math.cos(a) * r, topo - 0.5 - r * r * 0.12 - rnd() * 0.8, o[2] + Math.sin(a) * r];
      ramos.push(V(q, [o[0], 1.05, o[2]], -1));
      cartas.push(...juntas(rnd, q, 0.95, cheio, 0.55));
    }
    troncos.push({ o, ramos });
  }
  const escuro = (y) => 0.2 + 0.22 * limitar(y / 1.6, 0, 1), claro = () => 0.3;
  const corpo = (c) => {
    for (const { o, ramos } of troncos) {
      const g = 0.085 + rnd() * 0.03, alto = Math.min(...ramos.map((r) => r[1])) + 1.05, forq = [o[0] + (rnd() - 0.5) * 0.5, alto * 0.72, o[2] + (rnd() - 0.5) * 0.5], meio = [(o[0] + forq[0]) / 2 + (rnd() - 0.5) * 0.25, (0.8 + forq[1]) / 2, (o[2] + forq[2]) / 2 + (rnd() - 0.5) * 0.25];
      cano(c, [[o[0], 0.72, o[2]], [o[0], 1.15, o[2]], meio, forq], (s) => g * (1 - 0.35 * s) * (s < 0.1 ? 0.7 : 1), 6, claro);
      for (const r of ramos) { const p = [o[0] + r[0] * 0.92, r[1] + 1.0, o[2] + r[2] * 0.92]; cano(c, [V(forq, [0, -0.1, 0]), [forq[0] * 0.45 + p[0] * 0.55, forq[1] * 0.62 + p[1] * 0.38, forq[2] * 0.45 + p[2] * 0.55], p], (s) => g * (0.6 - 0.42 * s), 4, claro); }
    }
  };
  /* raiz vem por último na lista de triângulos: a sombra de longe corta ela fora e ninguém dá falta */
  const raizes = (c) => {
    for (const { o, ramos } of troncos) {
      const n = 6 + ((rnd() * 3) | 0);
      for (let i = 0; i < n; i++) {
        // sai quase deitada do tronco, faz o arco e finca de pé na lama. a mais alta vai mais longe
        const a = (i / n) * 6.28318 + rnd() * 0.5, h = 0.8 + (i % 3) * 0.42 + rnd() * 0.25, longe = 0.45 + h * 0.62 + rnd() * 0.4, gr = 0.028 + rnd() * 0.014, arco = (l, y, b, x, z) => (s) => [x + Math.cos(b) * l * Math.sin(s * 1.5708), y * Math.max(Math.cos(s * 1.5708), 0) ** 0.85 - 0.22 * s, z + Math.sin(b) * l * Math.sin(s * 1.5708)], ponto = arco(longe, h, a, o[0], o[2]);
        cano(c, [0, 0.25, 0.5, 0.75, 1].map(ponto), (s) => gr * (1.25 - 0.45 * s), 3, escuro);
        // e a raiz solta outra raiz no meio do caminho
        if (rnd() < 0.55) { const m = ponto(0.45); cano(c, [0, 0.45, 1].map(arco(0.35 + rnd() * 0.45, m[1], a + (rnd() - 0.5) * 1.3, m[0], m[2])), (s) => gr * (0.85 - 0.25 * s), 3, escuro); }
      }
      // as que descem direto do galho, feito corda
      for (let i = 0; i < 2; i++) { const r = ramos[(rnd() * ramos.length) | 0], x = o[0] + r[0] * 0.6, z = o[2] + r[2] * 0.6, y = 1.05 + r[1] * 0.62; cano(c, [[x, y, z], [x + 0.09, y * 0.55, z - 0.07], [x + 0.02, -0.2, z]], () => 0.01, 3, escuro); }
    }
  };
  return { cartas, ramos: [], corpo, raizes, raio };
}

/** Coqueiro (ou palmeira): estipe curvo com anel de folha caída e copa em espiral áurea. */
export function palmeira({ alt, inclina, raio, folhas, compr, larg, semente, camada, cocos = 0, liso = false, arco = 1 }) {
  const c = new Copa(), rnd = sorteador(semente), N = 9, S = 10;
  const eixo = (t) => [inclina * t ** 1.7, alt * t, inclina * 0.25 * Math.sin(t * 3)];
  let ant = null;
  for (let j = 0; j <= S; j++) {
    const t = j / S, p = eixo(t), r = raio * (liso ? 1.15 - 0.35 * t + 0.25 * Math.sin(t * 3.1) : 0.72 - 0.2 * t + 0.75 * Math.exp(-t * 14)), l = [];
    for (let i = 0; i <= N; i++) { const a = (i / N) * 6.28318, n = [Math.cos(a), 0, Math.sin(a)]; l.push(c.por([p[0] + n[0] * r, p[1], p[2] + n[2] * r], n, [i / N, (t * alt) / CASCA], t * t * 0.5, 0, 0.9 - 0.35 * t ** 6)); }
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
    const k = f / (folhas - 1), az = f * 2.39996 + rnd() * 0.3, el = (1.32 - 1.95 * k ** 0.85) * arco + (rnd() - 0.5) * 0.16, L = compr * (0.72 + 0.34 * Math.sin((k * 0.8 + 0.2) * 3.0)) * (0.92 + rnd() * 0.16), SEG = 7, flecha = f === 0 && !liso, ca = Math.cos(az), sa = Math.sin(az), seca = k > 0.93 && !liso;
    let p = [T[0], T[1] - 0.12 + 0.2 * (1 - k), T[2]], ang = flecha ? 1.52 : el, ante = null;
    const queda = flecha ? 0.02 : (0.15 + 0.085 * k + rnd() * 0.045) * (liso ? 1.35 : 1), torce = (rnd() - 0.5) * 0.7;
    for (let s = 0; s <= SEG; s++) {
      const t = s / SEG, d = [Math.cos(ang) * ca, Math.sin(ang), Math.cos(ang) * sa], g = torce * t, l0 = [-sa, 0, ca], u0 = [-Math.sin(ang) * ca, Math.cos(ang), -Math.sin(ang) * sa], lado = l0.map((v, e) => v * Math.cos(g) + u0[e] * Math.sin(g)), up = u0.map((v, e) => v * Math.cos(g) - l0[e] * Math.sin(g));
      // larga no meio e fina na ponta. a primeira terminava quadrada e o coqueiro parecia espanador
      const w = larg * (0.5 + 0.5 * suavizar(0, 0.32, t)) * (1 - 0.62 * suavizar(0.5, 1, t)) * (flecha ? 0.22 : 1), cai = 0.2 + 0.25 * t + 0.42 * k, uv0 = seca ? 0.5 : 0, ao = (0.45 + 0.5 * t) * (seca ? 0.8 : 1);
      // folíolo não é régua: sai aberto da raque e a ponta despenca
      const q = [-1, -0.5, 0, 0.5, 1].map((b) => {
        const m = Math.abs(b), a1 = cai, a2 = cai + (liso ? 0.75 : 0.95), f1 = Math.min(m, 0.5), f2 = Math.max(m - 0.5, 0), sg = Math.sign(b), x = sg * w * (f1 * Math.cos(a1) + f2 * Math.cos(a2)), y = -w * (f1 * Math.sin(a1) + f2 * Math.sin(a2)), an = m < 0.25 ? 0 : m < 0.75 ? (a1 + a2) / 2 : a2;
        return c.por([0, 1, 2].map((e) => p[e] + lado[e] * x + up[e] * y * 0.55 + (e === 1 ? y * 0.45 : 0)), [0, 1, 2].map((e) => up[e] * Math.cos(an) + lado[e] * sg * Math.sin(an)), [uv0 + (0.5 + b * 0.485) * 0.485, 1 - t * 0.995], 0.5 + 0.5 * t, camada, ao);
      });
      if (ante) for (let i = 0; i < 4; i++) c.quad(ante[i], ante[i + 1], q[i + 1], q[i]);
      ante = q;
      p = [0, 1, 2].map((e) => p[e] + (d[e] * L) / SEG);
      ang -= queda * (0.98 + 0.18 * t) * (0.6 + 0.4 * Math.cos(ang));
    }
  }
  for (let k = 0; k < cocos; k++) {
    const cacho = (k % 3) * 2.09 + 0.4, a = cacho + (rnd() - 0.5) * 0.75, longe = 0.27 + rnd() * 0.16, r = 0.105 + rnd() * 0.03, tom = 0.12 + 0.5 * rnd(), G = 6;
    const o = [T[0] + Math.cos(a) * longe, T[1] - 0.24 - rnd() * 0.42, T[2] + Math.sin(a) * longe], de = (n) => c.por(n.map((x, e) => o[e] + x * r * (e === 1 ? 1.18 : 1)), n, [0.985, tom], 0.5, camada, 0.5 - 0.2 * n[1]);
    const topo = de([0, 1, 0]), pe = de([0, -1, 0]), [al, ba] = [0.5, -0.5].map((h) => Array.from({ length: G }, (_, q) => de([Math.cos((q / G) * 6.2832) * 0.866, h, Math.sin((q / G) * 6.2832) * 0.866])));
    for (let q = 0; q < G; q++) { const z = (q + 1) % G; c.i.push(topo, al[z], al[q], pe, ba[q], ba[z], al[q], al[z], ba[q], al[z], ba[z], ba[q]); }
  }
  // palma é rala: vale o elipsoide inteiro com pouca folha dentro
  const eixos = [compr * 0.85, compr * 0.55, compr * 0.85], o = [T[0], T[1] - 0.1 * compr, T[2]];
  for (const v of c.v) if (v[4]) {
    const q = [0, 1, 2].map((e) => (v[e] - o[e]) / eixos[e]), ao = v[8], l = banho((w) => {
      const u = w.map((x, e) => x / eixos[e]), a = u[0] ** 2 + u[1] ** 2 + u[2] ** 2, b = q[0] * u[0] + q[1] * u[1] + q[2] * u[2], D = b * b - a * (q[0] ** 2 + q[1] ** 2 + q[2] ** 2 - 1);
      return D <= 0 ? 0 : Math.max((Math.sqrt(D) - b) / a - Math.max((-Math.sqrt(D) - b) / a, 0), 0) * 0.3;
    });
    v[8] = l[0] * (0.62 + 0.38 * ao);
    for (let e = 0; e < 3; e++) v[13 + e] = l[e + 1];
  }
  return Object.assign(c.fechar(), { miolo: [...o, 1], copa: [compr * 0.85, compr * 0.55] });
}

const normalCor = (nx, ny, s) => `rgb(${[nx * 0.5 + 0.5, ny * 0.5 + 0.5, s].map((v) => Math.round(limitar(v, 0, 1) * 255)).join()})`;

/** Ramalhete pintado na mão, um em cada quarto: eucalipto, casuarina e dois de folha de pena (flamboyant). Três camadas, do fundo escuro pra frente clara. */
export function pintarRamos() {
  const [t, tn] = [0, 1].map(() => { const c = document.createElement('canvas'); c.width = c.height = 1024; return c; });
  const x = t.getContext('2d'), y = tn.getContext('2d'), rnd = sorteador(610), duplo = (fn) => { fn(x, 0); fn(y, 1); }, um = (l) => l[(rnd() * l.length) | 0];
  y.fillStyle = normalCor(0, 0, 0.6);
  y.fillRect(0, 0, 1024, 1024);
  const LUZ = [0.34, 0.68, 1];
  const quarto = (ox, oy, fn) => { duplo((k) => { k.save(); k.beginPath(); k.rect(ox + 3, oy + 3, 506, 506); k.clip(); k.translate(ox + 256, oy + 256); }); fn(); duplo((k) => k.restore()); };
  const risco = (pts, larg, cor, n) => duplo((k, b) => { k.strokeStyle = b ? n : cor; k.lineWidth = larg; k.lineCap = 'round'; k.beginPath(); k.moveTo(pts[0], pts[1]); k.quadraticCurveTo(...pts.slice(2)); k.stroke(); });
  const lanca = (px, py, ang, c, l, cor, luz) => {
    const dx = Math.cos(ang), dy = Math.sin(ang), g = rnd() * 1.6 - 0.8, cv = (rnd() - 0.5) * c * 0.3, nx = -dy, ny = dx, m = [px + dx * c * 0.45 + nx * cv, py + dy * c * 0.45 + ny * cv];
    duplo((k, b) => { k.fillStyle = b ? normalCor(nx * g, -ny * g, luz) : cor; k.beginPath(); k.moveTo(px, py); k.quadraticCurveTo(m[0] + nx * l, m[1] + ny * l, px + dx * c, py + dy * c); k.quadraticCurveTo(m[0] - nx * l, m[1] - ny * l, px, py); k.fill(); });
  };
  quarto(0, 0, () => [['#38452c', '#414f33', '#4a5636'], ['#5b6e45', '#64784d', '#6d7a4c'], ['#7c9063', '#8b9c72', '#748a58', '#96a37a']].forEach((cores, a) => {
    for (let r = 0; r < 15; r++) {
      const px = (rnd() - 0.5) * 200, py = -150 + rnd() * 190 - a * 14, ang = Math.PI / 2 + (rnd() - 0.5) * 3, c = 90 + rnd() * 110, fx = px + Math.cos(ang) * c, fy = py + Math.sin(ang) * c * 0.6 + 45, mx = px + Math.cos(ang) * c * 0.6, my = py + Math.sin(ang) * c * 0.3 - 14;
      risco([px, py, mx, my, fx, fy], 2.4, '#7d6a50', normalCor(0, 0, LUZ[a]));
      for (let q = 0; q < 15; q++) { const u = 0.1 + (q / 14) * 0.9, w = 1 - u; lanca(w * w * px + 2 * u * w * mx + u * u * fx, w * w * py + 2 * u * w * my + u * u * fy, Math.PI / 2 + (rnd() - 0.5) * 1.5, 48 + rnd() * 30, 5.5 + rnd() * 3, rnd() < 0.03 ? '#8d6f4c' : um(cores), LUZ[a] * (0.85 + rnd() * 0.15)); }
    }
  }));
  // casuarina não tem folha, tem fiapo. pendurado reto virava guarda-chuva, em leque virava pinheiro de Natal: o raminho sobe, abre, e só a ponta tomba
  quarto(512, 0, () => [['#343d28', '#3d4629'], ['#49542f', '#525d35', '#414b2b'], ['#6b7549', '#778150', '#5f6a41', '#838755']].forEach((cores, a) => {
    for (let r = 0; r < 7; r++) {
      const rumo = ((r + rnd()) / 7 - 0.5) * 3, c = 118 + rnd() * 74, px = (rnd() - 0.5) * 60, py = 78 + rnd() * 62 - a * 10, fx = px + Math.sin(rumo) * c, fy = py - Math.cos(rumo) * c * 0.92 + Math.abs(Math.sin(rumo)) * 30, mx = px + Math.sin(rumo) * c * 0.36, my = py - (0.35 + 0.5 * Math.cos(rumo)) * c * 0.8;
      risco([px, py, mx, my, fx, fy], 1.9, '#5d5342', normalCor(0, 0, LUZ[a] * 0.8));
      for (let q = 0; q < 15; q++) {
        const u = 0.1 + (q / 14) * 0.9, w = 1 - u, bx = w * w * px + 2 * u * w * mx + u * u * fx, by = w * w * py + 2 * u * w * my + u * u * fy, vai = Math.atan2(2 * w * (my - py) + 2 * u * (fy - my), 2 * w * (mx - px) + 2 * u * (fx - mx)), cor = um(cores), l = 74 - 26 * u;
        for (let f = 0; f < 5; f++) { const g = vai + (rnd() - 0.5) * 1.5, k = l * (0.55 + rnd() * 0.6), n = rnd() * 1.4 - 0.7, dx = Math.cos(g) * k, dy = Math.sin(g) * k; risco([bx, by, bx + dx * 0.62, by + dy * 0.62, bx + dx * 0.95, by + dy * 0.8 + k * 0.46], 1.1 + rnd() * 0.6, rnd() < 0.2 ? um(cores) : cor, normalCor(n, Math.cos(g) * 0.3, LUZ[a] * (0.85 + rnd() * 0.15))); }
      }
    }
  }));
  // e fiapo quase não deixa a luz passar, diferente de folha larga: o alfa do mapa de jeito é quanto ela acende contra o sol
  y.save(); y.beginPath(); y.rect(512, 0, 512, 512); y.clip(); y.globalCompositeOperation = 'destination-in'; y.fillStyle = 'rgba(0,0,0,.4)'; y.fillRect(512, 0, 512, 512); y.restore();
  // flamboyant é raminho comprido com folha de pena dos dois lados. em roseta ficava igual samambaia de plástico
  for (const ox of [0, 512]) quarto(ox, 512, () => [['#2a3b17', '#324619', '#26361a'], ['#41591f', '#4a6826', '#3a5320', '#526f2b'], ['#567530', '#64843a', '#4d6c2a', '#6f8c42', '#5d7b2f']].forEach((cores, a) => {
    for (let g = 0; g < 9; g++) {
      const rumo = (g + rnd() * 0.9) * 0.698 + a * 0.3, sai = rnd() * 50, gl = 95 + rnd() * 65, ix = Math.cos(rumo) * sai, iy = Math.sin(rumo) * sai - 14, jx = ix + Math.cos(rumo) * gl, jy = iy + Math.sin(rumo) * gl * 0.85 + 16;
      risco([ix, iy, (ix + jx) / 2, (iy + jy) / 2 - 14, jx, jy], 2.6, '#6b6145', normalCor(0, 0, LUZ[a] * 0.8));
      for (let r = 0; r < 8; r++) {
        const k = 0.1 + (r / 7) * 0.9, px = ix + (jx - ix) * k, py = iy + (jy - iy) * k - 28 * k * (1 - k), ang = rumo + (r === 7 ? 0 : r & 1 ? 0.95 : -0.95) + (rnd() - 0.5) * 0.7, c = 66 + rnd() * 42, cor = um(cores), mx = px + Math.cos(ang) * c * 0.5, my = py + Math.sin(ang) * c * 0.5 - 9, fx = px + Math.cos(ang) * c, fy = py + Math.sin(ang) * c + 6 + rnd() * 22, tomba = rnd() * 1.1 - 0.55;
        for (let q = 0; q < 12; q++) for (const lado of [-1, 1]) {
          const u = 0.1 + (q / 11) * 0.9, w = 1 - u, bx = w * w * px + 2 * u * w * mx + u * u * fx, by = w * w * py + 2 * u * w * my + u * u * fy, r2 = Math.atan2(2 * w * (my - py) + 2 * u * (fy - my), 2 * w * (mx - px) + 2 * u * (fx - mx)) + lado * (1.15 - 0.45 * u), l = 17.5 * Math.sin(0.5 + u * 2.3) * (0.8 + rnd() * 0.35), n = 0.3 * lado + tomba;
          // folíolo em par sai de graça: é só tracejar um risco gordo
          duplo((x2, b) => { x2.setLineDash([2.3, 1]); x2.lineCap = 'butt'; x2.strokeStyle = b ? normalCor(-Math.sin(r2) * n, -Math.cos(r2) * n, LUZ[a]) : rnd() < 0.3 ? um(cores) : cor; x2.lineWidth = 5; x2.beginPath(); x2.moveTo(bx, by); x2.quadraticCurveTo(bx + Math.cos(r2) * l * 0.5, by + Math.sin(r2) * l * 0.5, bx + Math.cos(r2) * l, by + Math.sin(r2) * l + 4); x2.stroke(); x2.setLineDash([]); });
        }
        risco([px, py, mx, my, fx, fy], 1.3, '#6f7345', normalCor(0, 0, LUZ[a]));
      }
    }
  }));
  return [t, tn];
}

/** Folha de coqueiro pintada: raque e uns 90 folíolos de cada lado. Metade direita = folha seca. Devolve [cor, normal+sombra]. */
export function pintarFolha() {
  const [t, tn] = [0, 1].map(() => { const c = document.createElement('canvas'); c.width = c.height = 1024; return c; });
  const x = t.getContext('2d'), y = tn.getContext('2d'), rnd = sorteador(28);
  const normal = normalCor;
  y.fillStyle = normal(0, 0, 0.6);
  y.fillRect(0, 0, 1024, 1024);
  [[0, ['#465f22', '#5a762f', '#6c8638', '#36501c'], '#8f9150'], [512, ['#7d6237', '#94774a', '#6b5230', '#a08656'], '#6d5535']].forEach(([ox, cores, raque]) => {
    const cx = ox + 248, N = 92;
    // de baixo pra cima: o de cima tapa o de baixo, igual telha
    for (let k = 0; k < N; k++) for (const lado of rnd() < 0.5 ? [-1, 1] : [1, -1]) {
      const v = k / (N - 1), py0 = 1012 - v * 850, comp = 240 * (0.6 + 0.4 * suavizar(0, 0.25, v)) * (1 - 0.72 * suavizar(0.55, 1, v)) * (0.82 + rnd() * 0.18), sobe = 44 + 96 * v + 40 * v ** 4 + rnd() * 52 - 20, w = 3.5 + rnd() * 2.1;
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
    [[x, raque], [y, normal(0, 0, 1)]].forEach(([c, e]) => { c.fillStyle = e; c.beginPath(); c.moveTo(cx - 8, 1024); c.lineTo(cx - 1, 130); c.lineTo(cx + 1, 130); c.lineTo(cx + 8, 1024); c.fill(); });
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
