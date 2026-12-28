// A cabine vista do banco. Seis dos oito modelos têm painel inteiro e ninguém nunca via, era um desperdício danado.
// Sai num pacote à parte: só os triângulos que o motorista enxerga, com volante, limpador, espelho e relógio separados por classe.
import { kit, popular, esportivo } from './forracao.mjs';

const { hypot, max, min, sin, cos, PI, abs, sqrt } = Math;
export const mais = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const menos = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const vezes = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const ponto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unir = (a) => vezes(a, 1 / (hypot(...a) || 1));

/**
 * olho: onde fica a cabeça, em metros, no espaço do carro (+x é a esquerda, +z a frente).
 * volante: onde procurar (centro e raio). reto: centro e eixo na mão, pra quando a coluna veio soldada no aro. cor: borda de uma cor só. esc e vai: estica e desloca, tem modelo com volante de brinquedo.
 * tela: [x0, y0, x1, y1] na foto de 1280x720 tirada do olho. é bem mais fácil apontar o relógio na foto do que caçar em metro; o encaixe sai por raio.
 * retro: espelhos, o de dentro primeiro e depois o da esquerda. novo = [x, y, distância]: o modelo não trouxe (ou trouxe onde ninguém vê) e eu penduro um.
 * relogio: cada mostrador, na ordem do desenho em mostrador.js. limpa: [xs dos eixos, raio de dentro, raio de fora, giro em graus].
 * some: caixas [x0, y0, z0, x1, y1, z1] de peça original que sai. tom: mexe na cor do forro.
 */
const CABINE = {
  besouro: { olho: [0.31, 1.25, -0.1], volante: { c: [0.31, 1.03, 0.44], r: 0.15, cor: [0.024, 0.023, 0.022], esc: 1.24, vai: [0, -0.045, 0.012] }, limpa: [[0.26, -0.2], 0.1, 0.36, 100],
    retro: [{ c: [0, 1.384, 0.396], larg: 0.142, alto: 0.069, quina: 1 }, { c: [0.7, 1.1, 0.572], larg: 0.098, alto: 0.072, quina: 1 }], relogio: [{ c: [0.29, 1.037, 0.6165], n: [0.02, -0.01, -1], larg: 0.102, alto: 0.102, quina: 1 }] },
  mare: { olho: [0.37, 1.07, -0.12], volante: { c: [0.38, 0.8, 0.52], r: 0.19 }, limpa: [[0.5, -0.02], 0.12, 0.56, 98], some: [[-0.12, 1.19, 0.25, 0.1, 1.35, 0.37]],
    retro: [{ novo: [1050, 88, 0.62] }, { tela: [221, 387, 323, 447], quina: 0.25 }], relogio: [{ tela: [502, 426, 747, 511], quina: 0.2 }] },
  itaunas: { olho: [0.38, 1.45, -0.02], volante: { c: [0.39, 1.17, 0.58], r: 0.17 }, limpa: [[0.52, -0.06], 0.12, 0.52, 98], tom: (c) => c.map((v) => Math.min(v * 1.9 + 0.022, 0.4)),
    retro: [{ tela: [908, 137, 1134, 189], quina: 0.25 }, { tela: [130, 358, 246, 494], quina: 0.25 }], relogio: [{ tela: [516, 450, 784, 548], quina: 0.1 }] },
  firma: { olho: [0.33, 1.13, -0.2], monta: popular, limpa: [[0.1], 0.14, 0.62, 112], retro: [{ novo: [1050, 88, 0.6] }, { tela: [66, 424, 240, 498], quina: 0.6 }] },
  canela: { olho: [0.47, 1.12, -0.24], volante: { c: [0.48, 0.92, 0.53], r: 0.18, reto: [[0.48, 0.92, 0.325], [0, 0.31, -0.95], 0.172] }, limpa: [[0.42, -0.16], 0.12, 0.46, 98], tom: (c) => c.map((v) => v * 1.15 + 0.004),
    retro: [{ novo: [1040, 92, 0.6] }, { c: [1.012, 1.02, 0.382], larg: 0.066, alto: 0.066, quina: 1 }], relogio: [[0.549, 0.968, 0.4965, 0.112], [0.419, 0.968, 0.4965, 0.112], [0.648, 0.9765, 0.4905, 0.053], [0.32, 0.9765, 0.4905, 0.053]].map(([x, y, z, d]) => ({ c: [x, y, z], n: [0, 0.264, -0.965], larg: d, alto: d, quina: 1 })) },
  moreno: { olho: [0.36, 1.1, -0.16], monta: esportivo, limpa: [[0.52, -0.1], 0.12, 0.6, 96], retro: [{ novo: [1050, 80, 0.62] }, { c: [0.925, 0.962, 0.59], n: [-0.61, 0.3, -0.73], larg: 0.178, alto: 0.088, quina: 0.55 }] },
  agha: { olho: [0, 0.93, 0.12], volante: { c: [0, 0.65, 0.7], r: 0.15 }, limpa: [[0.04], 0.2, 0.62, 116], tom: (c) => (c[0] > c[1] * 2 ? c.map((v) => v * 0.8) : c.map((v) => v * 1.4 + 0.006)),
    retro: [{ novo: [640, 58, 0.56] }], relogio: [{ tela: [552, 404, 724, 466], quina: 0.1 }] },
  colibri: { olho: [0.38, 0.87, -0.14], volante: { c: [0.38, 0.61, 0.44], r: 0.2, cor: [0.026, 0.027, 0.029] }, limpa: [[0.04], 0.2, 0.66, 116], tom: (c) => c.map((v) => v * 1.2 + 0.004),
    retro: [{ tela: [923, 229, 1129, 269], quina: 0.2 }, { tela: [8, 270, 138, 322], quina: 0.5 }], relogio: [{ novo: [640, 452, 0.63], larg: 0.224, alto: 0.079 }, { c: [0, 0.387, 0.4825], n: [0, 0.791, -0.612], larg: 0.166, alto: 0.236, quina: 0.04 }] },
};
export const temCabine = (id) => !!CABINE[id];

/** Peças soltas: triângulo que divide vértice com outro é a mesma peça. */
export function pecas(m) {
  const n = m.cl.length, ch = new Map(), pai = Int32Array.from({ length: n }, (_, i) => i);
  const raiz = (i) => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; }, junta = (a, b) => { pai[raiz(a)] = raiz(b); };
  for (let i = 0; i < n; i++) { const k = `${Math.round(m.pos[i * 3] * 2000)},${Math.round(m.pos[i * 3 + 1] * 2000)},${Math.round(m.pos[i * 3 + 2] * 2000)}`; if (ch.has(k)) junta(i, ch.get(k)); else ch.set(k, i); }
  for (let k = 0; k < m.idx.length; k += 3) { junta(m.idx[k], m.idx[k + 1]); junta(m.idx[k + 1], m.idx[k + 2]); }
  const g = new Map(), dono = new Int32Array(m.idx.length / 3);
  for (let k = 0; k < m.idx.length; k += 3) {
    const r = raiz(m.idx[k]);
    let q = g.get(r);
    if (!q) g.set(r, (q = { a: [9, 9, 9], b: [-9, -9, -9], t: [], i: g.size, cl: {} }));
    q.t.push(k / 3);
    dono[k / 3] = q.i;
    const cl = m.cl[m.idx[k]];
    q.cl[cl] = (q.cl[cl] ?? 0) + 1;
    for (let v = 0; v < 3; v++) for (let e = 0; e < 3; e++) { const p = m.pos[m.idx[k + v] * 3 + e]; q.a[e] = min(q.a[e], p); q.b[e] = max(q.b[e], p); }
  }
  const l = [...g.values()];
  for (const q of l) { q.c = vezes(mais(q.a, q.b), 0.5); q.d = menos(q.b, q.a); }
  return { l, dono };
}

/** Fotografa o carro de dentro, nas seis direções, e conta os pixels de cada triângulo. Vidro não tampa ninguém, mas dele só interessa a folha de fora. */
function doBanco(m, olhos, vidro, N = 448) {
  const nt = m.idx.length / 3, P = m.pos, conta = new Float32Array(nt), folha = new Float32Array(nt), PERTO = 0.02;
  const Z = new Float32Array(N * N), D = new Int32Array(N * N), G = new Float32Array(N * N), W = new Int32Array(N * N), q = new Float32Array(9), R = new Float32Array(12);
  for (const o of olhos) for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
    const u = (a + 1) % 3, v = (a + 2) % 3, h = N / 2;
    Z.fill(0); D.fill(-1); G.fill(1e9); W.fill(-1);
    for (const passe of [0, 1]) for (let t = 0; t < nt; t++) {
      if (+(vidro(m.cl[m.idx[t * 3]])) !== passe) continue;
      let atras = 0, ex = 0, ey = 0, dx = 0, dy = 0;
      for (let k = 0; k < 3; k++) {
        const i = m.idx[t * 3 + k] * 3, x = P[i + u] - o[u], y = P[i + v] - o[v], w = (P[i + a] - o[a]) * s;
        q[k * 3] = x; q[k * 3 + 1] = y; q[k * 3 + 2] = w;
        if (w < PERTO) atras++;
        if (x > w) dx++; if (x < -w) ex++; if (y > w) dy++; if (y < -w) ey++;
      }
      if (atras === 3 || ex === 3 || ey === 3 || dx === 3 || dy === 3) continue;
      let n = 0;
      for (let k = 0; k < 3; k++) { // corta no plano de perto e já projeta
        const b = ((k + 1) % 3) * 3, c = k * 3, wa = q[c + 2], wb = q[b + 2];
        if (wa >= PERTO) { R[n * 3] = (q[c] / wa) * h + h; R[n * 3 + 1] = (q[c + 1] / wa) * h + h; R[n * 3 + 2] = 1 / wa; n++; }
        if (wa >= PERTO !== wb >= PERTO) { const f = (PERTO - wa) / (wb - wa); R[n * 3] = ((q[c] + (q[b] - q[c]) * f) / PERTO) * h + h; R[n * 3 + 1] = ((q[c + 1] + (q[b + 1] - q[c + 1]) * f) / PERTO) * h + h; R[n * 3 + 2] = 1 / PERTO; n++; }
      }
      for (let k = 2; k < n; k++) {
        const ax = R[0], ay = R[1], bx = R[k * 3 - 3], by = R[k * 3 - 2], cx = R[k * 3], cy = R[k * 3 + 1], ar = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
        if (abs(ar) < 1e-7) continue;
        const x0 = max(0, Math.ceil(min(ax, bx, cx) - 0.5)), x1 = min(N - 1, Math.floor(max(ax, bx, cx) - 0.5)), y0 = max(0, Math.ceil(min(ay, by, cy) - 0.5)), y1 = min(N - 1, Math.floor(max(ay, by, cy) - 0.5));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const X = x + 0.5 - ax, Y = y + 0.5 - ay, f = (X * (cy - ay) - (cx - ax) * Y) / ar, g = ((bx - ax) * Y - X * (by - ay)) / ar;
          if (f < 0 || g < 0 || f + g > 1) continue;
          const z = R[2] + f * (R[k * 3 - 1] - R[2]) + g * (R[k * 3 + 2] - R[2]), i = y * N + x;
          if (!passe) { if (z > Z[i]) { Z[i] = z; D[i] = t; } } else if (z > Z[i] * 0.999) { folha[t]++; if (z < G[i]) { G[i] = z; W[i] = t; } }
        }
      }
    }
    for (let i = 0; i < D.length; i++) { if (D[i] >= 0) conta[D[i]]++; if (W[i] >= 0) conta[W[i]]++; }
  }
  return { conta, folha };
}

/** Eixo de um anel: a direção em que os vértices menos se espalham. */
function eixoDe(ps) {
  const c = vezes(ps.reduce((a, b) => mais(a, b), [0, 0, 0]), 1 / ps.length), M = [0, 0, 0, 0, 0, 0];
  for (const p of ps) { const [x, y, z] = menos(p, c); M[0] += x * x; M[1] += x * y; M[2] += x * z; M[3] += y * y; M[4] += y * z; M[5] += z * z; }
  const tr = M[0] + M[3] + M[5];
  let v = [0.1, 0.4, -0.9];
  for (let k = 0; k < 200; k++) v = unir([tr * v[0] - (M[0] * v[0] + M[1] * v[1] + M[2] * v[2]), tr * v[1] - (M[1] * v[0] + M[3] * v[1] + M[4] * v[2]), tr * v[2] - (M[2] * v[0] + M[4] * v[1] + M[5] * v[2])]);
  return v[2] > 0 ? vezes(v, -1) : v;
}

export function montarCabine({ id, C, Malha, corpo, alt, lado, oclusao, reduzir, serializar, rapido, rnd }) {
  const cfg = CABINE[id], olho = cfg.olho, ehVidro = (c) => c === C.vidro;
  const { l: soltas, dono } = pecas(corpo), novo = new Map(); // triângulo -> classe nova (null some)
  // capô que veio do avesso no modelo: quem decide é quem olha de fora
  for (const q of soltas) { let s = 0; for (const t of q.t) for (let k = 0; k < 3; k++) s += lado[corpo.idx[t * 3 + k]]; q.vira = s < -40; }

  const naCaixa = (q, [x0, y0, z0, x1, y1, z1]) => q.a[0] >= x0 && q.a[1] >= y0 && q.a[2] >= z0 && q.b[0] <= x1 && q.b[1] <= y1 && q.b[2] <= z1;
  for (const c of cfg.some ?? []) for (const q of soltas) if (naCaixa(q, c)) for (const t of q.t) novo.set(t, null);

  const meta = { olho };
  if (cfg.volante) {
    const { c, r, reto } = cfg.volante, aro = soltas.filter((q) => hypot(...menos(q.c, c)) < 0.05 && max(...q.d) > r * 1.4).sort((a, b) => b.t.length - a.t.length)[0];
    if (!aro) throw new Error(`${id}: cadê o volante?`);
    const ps = aro.t.flatMap((t) => [0, 1, 2].map((k) => { const i = corpo.idx[t * 3 + k] * 3; return corpo.pos.slice(i, i + 3); }));
    let eixo = reto ? unir(reto[1]) : eixoDe(ps), cen = reto ? reto[0] : vezes(mais(aro.a, aro.b), 0.5);
    const raio = (p, o = cen) => { const d = menos(p, o); return hypot(...mais(d, eixo, -ponto(d, eixo))); };
    // só a borda do aro manda no centro e no eixo: coluna e raio torto puxavam os dois
    if (!reto) for (let v = 0; v < 3; v++) { const R = max(...ps.map((p) => raio(p))), borda = ps.filter((p) => raio(p) > R * 0.9); eixo = eixoDe(borda); const a = [9, 9, 9], b = [-9, -9, -9]; for (const p of borda) for (let e = 0; e < 3; e++) { a[e] = min(a[e], p[e]); b[e] = max(b[e], p[e]); } cen = vezes(mais(a, b), 0.5); }
    const R = reto?.[2] ?? max(...ps.map((p) => raio(p)));
    for (const q of soltas) {
      const cabe = q === aro || q.t.every((t) => [0, 1, 2].every((k) => { const i = corpo.idx[t * 3 + k] * 3, p = corpo.pos.slice(i, i + 3), h = ponto(menos(p, cen), eixo); return raio(p) < R * 1.03 && h > -0.075 && h < 0.09; }));
      if (cabe) for (const t of q.t) if (!novo.has(t)) novo.set(t, C.volante);
    }
    meta.volante = { c: cen, e: eixo, r: R };
  }

  // moldura do para-brisa: base e topo do vidro no meio do carro
  const vidroZ = (x, y) => {
    let m = -9;
    for (let k = 0; k < corpo.idx.length; k += 3) {
      if (corpo.cl[corpo.idx[k]] !== C.vidro) continue;
      const [A, B, D] = [0, 1, 2].map((q) => corpo.idx[k + q] * 3), P = corpo.pos, d = (P[B] - P[A]) * (P[D + 1] - P[A + 1]) - (P[D] - P[A]) * (P[B + 1] - P[A + 1]);
      if (abs(d) < 1e-9) continue;
      const u = ((x - P[A]) * (P[D + 1] - P[A + 1]) - (P[D] - P[A]) * (y - P[A + 1])) / d, v = ((P[B] - P[A]) * (y - P[A + 1]) - (x - P[A]) * (P[B + 1] - P[A + 1])) / d;
      if (u >= 0 && v >= 0 && u + v <= 1) m = max(m, P[A + 2] + u * (P[B + 2] - P[A + 2]) + v * (P[D + 2] - P[A + 2]));
    }
    return m;
  };
  const ys = Array.from({ length: 120 }, (_, k) => alt * (0.45 + k * 0.0045)).filter((y) => vidroZ(0.02, y) > olho[2] + 0.12);
  const y0 = min(...ys), y1 = max(...ys), b0 = [0, y0, vidroZ(0.02, y0)], b1 = [0, y1, vidroZ(0.02, y1)], sobe = unir(menos(b1, b0)), fora = cruz([1, 0, 0], sobe);
  meta.vidro = { o: b0, y: sobe, alt: hypot(...menos(b1, b0)) };

  /** Borda de baixo do vidro, do meio do para-brisa até a janela de trás. É nela que o painel e a porta feitos à mão têm que encostar. */
  function contornar() {
    const T = [];
    for (let k = 0; k < corpo.idx.length; k += 3) if (corpo.cl[corpo.idx[k]] === C.vidro) { const t = [0, 1, 2].map((q) => { const i = corpo.idx[k + q] * 3; return corpo.pos.slice(i, i + 3); }); if (t.every((p) => p[1] > alt * 0.5)) T.push(t); }
    const baixo = (e, v, serve) => {
      let m = null;
      for (const t of T) for (let k = 0; k < 3; k++) { const A = t[k], B = t[(k + 1) % 3], da = A[e] - v, db = B[e] - v; if (da * db < 0) { const p = mais(A, menos(B, A), da / (da - db)); if (serve(p) && (!m || p[1] < m[1])) m = p; } }
      return m;
    };
    const l = [[0, b0[1], b0[2]]];
    for (let x = 0.06; x < 0.9; x += 0.06) { const p = baixo(0, x, (q) => q[2] > olho[2] + 0.4); if (!p || abs(p[1] - l.at(-1)[1]) > 0.05 || (p[1] > l.at(-1)[1] + 0.006 && l.at(-1)[2] - p[2] > 0.08)) break; l.push(p); }
    const fr = l.length;
    // no pé da coluna a borda sobe de volta pelo para-brisa. isso não é janela, é bico no acabamento
    for (let z = Math.floor(l.at(-1)[2] * 20 - 1) / 20; z > -1; z -= 0.05) { const p = baixo(2, z, (q) => q[0] > l.at(-1)[0] - 0.03); if (p && abs(p[1] - l.at(-1)[1]) < 0.075 && !(l.length < fr + 5 && p[1] > l.at(-1)[1] + 0.003)) l.push(p); }
    // coluna: borda do para-brisa de um lado, começo da janela da porta do outro, degrau por degrau
    const coluna = [], jeito = T.map((t) => { const g = cruz(menos(t[1], t[0]), menos(t[2], t[0])), l = max(hypot(...menos(t[1], t[0])), hypot(...menos(t[2], t[0])), hypot(...menos(t[2], t[1]))); return hypot(...g) / l < 0.008 ? -1 : +(abs(unir(g)[0]) > 0.8); }); // beirada do vidro (-1) não é vidro
    const noVidro = (y, z) => { // x da folha de dentro da janela da porta naquele ponto
      let m = null;
      T.forEach((t, i) => { if (jeito[i] !== 1) return; const [A, B, D] = t, d = (B[2] - A[2]) * (D[1] - A[1]) - (D[2] - A[2]) * (B[1] - A[1]), u = ((z - A[2]) * (D[1] - A[1]) - (D[2] - A[2]) * (y - A[1])) / d, v = ((B[2] - A[2]) * (y - A[1]) - (z - A[2]) * (B[1] - A[1])) / d; if (u >= -0.01 && v >= -0.01 && u + v <= 1.01) { const x = A[0] + u * (B[0] - A[0]) + v * (D[0] - A[0]); if (x > 0.3 && (m === null || x < m)) m = x; } });
      return m;
    };
    for (let y = b0[1] + 0.01; y < b1[1] - 0.015; y += 0.03) {
      let a = null, b = null;
      T.forEach((t, i) => { for (let k = 0; k < 3; k++) { const A = t[k], B = t[(k + 1) % 3], da = A[1] - y, db = B[1] - y; if (da * db >= 0) continue; const p = mais(A, menos(B, A), da / (da - db)); if (p[0] < 0.3 || p[2] < olho[2] || jeito[i] < 0) continue; if (jeito[i]) { if (!b || p[2] > b[2]) b = p; } else if (!a || p[0] > a[0]) a = p; } });
      if (!a || !b || b[2] > a[2] + 0.03) continue;
      // embaixo o acabamento engorda pra trás e encosta no triângulo do retrovisor. coluna que acaba em ponta deixava ver a rua
      const z = min(b[2] - 0.008 - 0.065 * sqrt(max(0, 1 - (y - b0[1]) / 0.2)), a[2] - 0.055), x = noVidro(y, z);
      coluna.push([a, x === null ? b : [x + 0.002, y, z]]);
    }
    if (fr < 6 || l.length < fr + 5 || coluna.length < 5) throw new Error(`${id}: borda do vidro saiu pela metade (${fr}, ${l.length}, ${coluna.length})`);
    return { l, frente: l.slice(0, fr), lado: l.slice(fr - 1), coluna };
  }

  // peça original de limpador sai: a de verdade se mexe
  for (const q of soltas) if (!q.cl[C.vidro] && !q.cl[C.pintura] && max(...q.d) < 0.75 && q.d[1] < 0.15) { const d = menos(q.c, b0), f = ponto(d, fora), s = ponto(d, sobe); if (f > -0.03 && f < 0.12 && s > -0.16 && s < 0.4) for (const t of q.t) novo.set(t, null); }

  const vista = new Malha(), olhos = [[0, 0, 0], [0.05, 0, 0.05], [-0.05, 0.02, 0.05], [0, 0.05, -0.04], [0, -0.05, 0.09]].map((d) => mais(olho, d));
  const nova = { ...corpo, idx: [...corpo.idx], cl: [...corpo.cl] }, extra = new Malha(), fixo = new Malha();
  const contorno = cfg.monta && contornar();
  if (cfg.monta) cfg.monta({ m: extra, C, b0, b1, olho, meta, contorno });
  // quem some não pode tampar ninguém: vira triângulo de um ponto só
  for (const [t, c] of novo) if (c === null) nova.idx[t * 3 + 1] = nova.idx[t * 3 + 2] = nova.idx[t * 3];
  // a forração entra na foto junto: tudo que ela tampa do cofre do motor cai fora
  const base = nova.cl.length;
  nova.pos = [...corpo.pos, ...extra.pos];
  nova.cl.push(...extra.cl);
  nova.idx.push(...extra.idx.map((i) => i + base));
  const { conta, folha } = doBanco(nova, olhos, ehVidro, rapido ? 256 : 448), nt = corpo.idx.length / 3;
  // miudeza cai entre dois pixels da foto: vizinho de quem apareceu vem junto
  const chave = (i) => `${Math.round(corpo.pos[i * 3] * 2000)},${Math.round(corpo.pos[i * 3 + 1] * 2000)},${Math.round(corpo.pos[i * 3 + 2] * 2000)}`, visto = new Set();
  // carro forrado à mão: o que era do modelo e ficou embaixo do vidro, do lado de dentro, só atrapalha
  const borda = (e, v, o) => { const l = contorno.l; for (let k = 1; k < l.length; k++) { const a = l[k - 1], b = l[k], f = (v - a[e]) / (b[e] - a[e] || 1e-9); if (f >= 0 && f <= 1) return a[o] + (b[o] - a[o]) * f; } return null; };
  const porDentro = (ps) => ps.every((p) => { const x = borda(2, p[2], 0); return x !== null && abs(p[0]) < x + 0.03 && p[1] > borda(2, p[2], 1) - 0.02; });
  const atravessa = (ps) => ps.every((p) => { const x = borda(2, p[2], 0), y = borda(2, p[2], 1); return x !== null && p[2] > -1 && abs(p[0]) < x - 0.004 && p[1] < y + 0.03; });
  // idem com a tranqueira da coluna: soldinha, parafuso e chapa solta ficam embaixo do acabamento
  const naColuna = (ps) => ps.every((p) => {
    const q = [abs(p[0]), p[1], p[2]], l = contorno.coluna, k = max(0, min(l.length - 2, l.findIndex(([a]) => a[1] > q[1]) - 1)), f = max(-1.5, min(1.5, (q[1] - l[k][0][1]) / (l[k + 1][0][1] - l[k][0][1])));
    const [a, b] = [0, 1].map((e) => mais(l[k][e], menos(l[k + 1][e], l[k][e]), f)), u = menos(b, a), n = unir(cruz(u, menos(l[k + 1][0], l[k][0]))), h = ponto(menos(q, a), n) * Math.sign(ponto(menos([0, a[1], a[2] - 0.6], a), n)), t = ponto(menos(q, a), u) / ponto(u, u);
    return q[1] > l[0][0][1] - 0.09 && t * hypot(...u) > -0.028 && t < 1.12 && h > 0.001 && h < 0.07;
  });
  // vidro visto de quina: fino e comprido, brilha no talo e vira um fio solto na tela
  const farpa = (ps) => { const d = ps.map((p) => unir(menos(p, olho))), l = max(hypot(...menos(d[0], d[1])), hypot(...menos(d[1], d[2])), hypot(...menos(d[2], d[0]))); return hypot(...cruz(menos(d[1], d[0]), menos(d[2], d[0]))) / (l || 1) < 0.012 && l > 0.05; };
  const ve = (t) => (ehVidro(corpo.cl[corpo.idx[t * 3]]) ? conta[t] > folha[t] * 0.5 : conta[t] > 0);
  for (let t = 0; t < nt; t++) if (conta[t] > 0 && ve(t)) for (let k = 0; k < 3; k++) visto.add(`${dono[t]}|${chave(corpo.idx[t * 3 + k])}`);
  const P = (i) => corpo.pos.slice(i * 3, i * 3 + 3), roda = new Malha(), miolo = (p) => ponto(menos(p, b0), fora) < -0.01;
  for (let t = 0; t < nt; t++) {
    const ids = [corpo.idx[t * 3], corpo.idx[t * 3 + 1], corpo.idx[t * 3 + 2]], cl = corpo.cl[ids[0]], ps = ids.map(P), muda = novo.get(t), vid = ehVidro(cl);
    if (muda === null || (cfg.monta && !vid && (atravessa(ps) || naColuna(ps)))) continue;
    const g = cruz(menos(ps[1], ps[0]), menos(ps[2], ps[0])), miudo = max(hypot(...menos(ps[1], ps[0])), hypot(...menos(ps[2], ps[0])), hypot(...menos(ps[2], ps[1]))) < 0.05;
    if (vid && farpa(ps)) continue;
    if (muda !== C.volante && !ve(t) && (vid || !miudo || !ids.some((i) => visto.has(`${dono[t]}|${chave(i)}`)))) continue;
    // o lado que presta é o que olha pro motorista. no volante os dois, que ele gira
    const pra = ponto(g, menos(olho, ps[0])) < 0 ? vezes(g, -1) : g, N = ids.map((i) => corpo.nor.slice(i * 3, i * 3 + 3)), avesso = N.reduce((s, n) => s + ponto(n, pra), 0) * (soltas[dono[t]].vira ? -1 : 1) < 0;
    const forro = cl === C.pintura && (avesso || (cfg.monta && porDentro(ps))), alvo = muda === C.volante ? roda : vista;
    alvo.idx.push(...ids.map((i, k) => {
      const n = muda === C.volante || ponto(N[k], pra) >= 0 ? N[k] : vezes(N[k], -1);
      let cor = forro ? [0.05, 0.05, 0.053] : corpo.cor.slice(i * 3, i * 3 + 3);
      if (muda === C.volante && cfg.volante.cor && !corpo.rm[i * 2 + 1]) cor = cfg.volante.cor; else if (cfg.tom && (cl === C.interior || (cl === C.preto && miolo(ps[0])))) cor = cfg.tom(cor);
      else if (cfg.monta && cl === C.preto) cor = cor.map((_, e) => (cor[0] + cor[1] + cor[2]) / (e < 2 ? 3.1 : 3)); // plástico amarelado de sol na textura, aqui vira mostarda
      return alvo.vert(ps[k], n, muda ?? (forro ? C.interior : cl), cor, forro ? 0.85 : corpo.rm[i * 2], forro ? 0 : corpo.rm[i * 2 + 1]);
    }));
  }
  if (cfg.volante?.esc) {
    const { esc, vai = [0, 0, 0] } = cfg.volante, { c } = meta.volante, novoC = mais(c, vai);
    for (let i = 0; i < roda.pos.length; i++) roda.pos[i] = novoC[i % 3] + (roda.pos[i] - c[i % 3]) * esc;
    Object.assign(meta.volante, { c: novoC, r: meta.volante.r * esc });
  }
  // o que foi modelado à mão já nasce enxuto. vizinho de quem apareceu fica: de perfil ele some da foto e reaparece no jogo como fresta
  const perto = new Set();
  for (let t = 0; t < extra.idx.length; t += 3) if (conta[nt + t / 3] > 0) for (let k = 0; k < 3; k++) perto.add(extra.idx[t + k]);
  for (let t = 0; t < extra.idx.length; t += 3) { const v = [0, 1, 2].map((k) => extra.idx[t + k]), alvo = extra.cl[v[0]] === C.volante ? roda : fixo; if (alvo === roda || v.some((i) => perto.has(i))) alvo.idx.push(...v.map((i) => alvo.vert(extra.pos.slice(i * 3, i * 3 + 3), extra.nor.slice(i * 3, i * 3 + 3), extra.cl[i], extra.cor.slice(i * 3, i * 3 + 3), extra.rm[i * 2], extra.rm[i * 2 + 1]))); }

  // cor tirada da foto por triângulo vira mosaico a meio metro do nariz: média no vértice resolve
  {
    const g = new Map();
    for (let i = 0; i < vista.cl.length; i++) if (vista.cl[i] === C.interior || vista.cl[i] === C.brilho || vista.cl[i] === C.preto) { const k = `${vista.cl[i]}|${[0, 1, 2].map((e) => Math.round(vista.pos[i * 3 + e] * 1000))}`; let q = g.get(k); if (!q) g.set(k, (q = [])); q.push(i); }
    for (const l of g.values()) { const m = [0, 1, 2].map((e) => l.reduce((s, i) => s + sqrt(vista.cor[i * 3 + e]), 0) / l.length); for (const i of l) if ([0, 1, 2].every((e) => abs(sqrt(vista.cor[i * 3 + e]) - m[e]) < 0.09)) for (let e = 0; e < 3; e++) vista.cor[i * 3 + e] = m[e] ** 2; }
  }

  // espelho: a lâmina é um retângulo de quina redonda encostado na peça do modelo
  const chapa = (c, n, larg, alto, quina, cl, uv = -1) => {
    const u = unir(cruz([0, 1, 0], n)), v = cruz(n, u), pts = [], Q = 28, e = quina >= 1 ? 2 : 2 + (1 - quina) * 14;
    for (let k = 0; k < Q; k++) { const w = (k / Q) * PI * 2 + PI / Q, x = Math.sign(cos(w)) * abs(cos(w)) ** (2 / e), y = Math.sign(sin(w)) * abs(sin(w)) ** (2 / e); pts.push([x, y]); }
    const poe = ([x, y]) => fixo.vert(mais(mais(c, u, (x * larg) / 2), v, (y * alto) / 2), n, cl, uv >= 0 ? [((1 + x) / 2) ** 2, ((1 - y) / 2) ** 2, (uv / 8) ** 2] : [0.6, 0.6, 0.6], 0.05, 0), meio = poe([0, 0]), b = pts.map(poe);
    for (let k = 0; k < Q; k++) fixo.idx.push(meio, b[k], b[(k + 1) % Q]);
  };
  // raio que sai do olho e passa pelo ponto da foto: devolve onde bate na cabine
  const f0 = unir([0, -0.075, 1]), alem = [0, f0[2], -f0[1]], mira = (px, py) => unir(mais(mais(vezes(f0, 627.5), [-1, 0, 0], px - 640), alem, 360 - py));
  const bate = (px, py) => {
    const d = mira(px, py);
    let perto = 9;
    for (let k = 0; k < vista.idx.length; k += 3) {
      if (ehVidro(vista.cl[vista.idx[k]])) continue;
      const [A, B, D] = [0, 1, 2].map((q) => { const i = vista.idx[k + q] * 3; return vista.pos.slice(i, i + 3); }), e1 = menos(B, A), e2 = menos(D, A), h = cruz(d, e2), det = ponto(e1, h);
      if (abs(det) < 1e-12) continue;
      const s = menos(olho, A), u = ponto(s, h) / det, q = cruz(s, e1), v = ponto(d, q) / det, w = ponto(e2, q) / det;
      if (u >= 0 && v >= 0 && u + v <= 1 && w > 0.05 && w < perto) perto = w;
    }
    return perto < 9 ? mais(olho, d, perto) : null;
  };
  const naFoto = ([x0, y0, x1, y1]) => {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, dx = (x1 - x0) * 0.36, dy = (y1 - y0) * 0.36, [m, e, d, a, b] = [[cx, cy], [cx - dx, cy], [cx + dx, cy], [cx, cy - dy], [cx, cy + dy]].map(([x, y]) => bate(x, y));
    if (![m, e, d, a, b].every(Boolean)) throw new Error(`${id}: raio caiu fora em ${[x0, y0, x1, y1]}`);
    const u = menos(d, e), v = menos(a, b), n = unir(cruz(v, u)), pra = ponto(n, menos(olho, m)) < 0 ? vezes(n, -1) : n, c = [e, d, a, b].reduce((s, p) => mais(s, p, 0.25), [0, 0, 0]);
    return { c: mais(ponto(menos(m, c), pra) > 0 ? m : c, pra, 0.004), n: pra, larg: hypot(...u) / 0.72, alto: hypot(...v) / 0.72 };
  };
  const k = kit(fixo, C), QUER = [[0, -0.035, -1], [0.17, -0.04, -1], [-0.2, -0.04, -1]];
  meta.retro = (cfg.retro ?? []).map((r, i) => {
    let q = r.tela ? naFoto(r.tela) : r;
    if (r.novo) { // espelho pendurado no vidro: casquinha preta, haste e a lâmina virada pro motorista
      const c = mais(olho, mira(r.novo[0], r.novo[1]), r.novo[2]), n = unir(mais(menos(olho, c), [0, 0, -0.25])), giro = Math.atan2(-n[0], -n[2]);
      q = { c, n, larg: 0.2, alto: 0.054 };
      k.bloco(mais(c, n, -0.0185), [0.106, 0.033, 0.012], 0.012, 'fundo', { giro, inc: Math.asin(n[1]) });
      k.tubo(mais(c, n, -0.02), mais(c, [0, 0.055, 0.045]), 0.007, 0.009, 8, 'fundo', { tampa: false });
    }
    chapa(q.c, unir(q.n ?? [0, 0, -1]), q.larg, q.alto, r.quina ?? 0.35, C.espelho);
    // a lâmina do modelo aponta pra qualquer lugar. a do reflexo é a que joga a rua de trás no olho
    return { c: q.c, n: unir(mais(unir(menos(olho, q.c)), unir(QUER[i]))) };
  });
  meta.relogio = [...(cfg.relogio ?? []), ...(meta.relogio ?? [])].map((r, i) => {
    let q = r.tela ? naFoto(r.tela) : r;
    if (r.novo) {
      const c = mais(olho, mira(r.novo[0], r.novo[1]), r.novo[2]), n = unir([0, 0.3, -1]);
      q = { c, n, larg: r.larg, alto: r.alto };
      k.bloco(mais(c, n, -0.017), [r.larg / 2 + 0.012, r.alto / 2 + 0.012, 0.014], 0.012, 'brilho', { inc: Math.asin(n[1]) });
    }
    chapa(q.c, unir(q.n), q.larg, q.alto, r.quina ?? 0.12, C.relogio, i);
    return { c: q.c, n: unir(q.n), larg: q.larg, alto: q.alto };
  });

  // limpador: braço fino, palheta e a borracha deitada no vidro
  if (cfg.limpa) {
    const [xs, r0, r1, giro] = cfg.limpa;
    meta.limpa = { r0, r1, giro: (giro * PI) / 180, p: [] };
    xs.forEach((x, k) => {
      const z = vidroZ(x, y0 + 0.02), base = mais([x, y0 + 0.02, z], sobe, -0.045), em = (r, s, h) => mais(mais(mais(base, [-1, 0, 0], r), sobe, s + r * 0.05), fora, h), cl = C.limpaA + k;
      const barra = (a, b, w0, w1, h0, h1, cor) => { const q = [[a, w0], [b, w1]].flatMap(([r, w]) => [[-w, h0], [w, h0], [w, h1], [-w, h1]].map(([s, h]) => em(r, s, h))); for (const [i, j, o, p] of [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [0, 1, 2, 3], [4, 5, 6, 7]]) { const n = unir(cruz(menos(q[j], q[i]), menos(q[p], q[i]))), v = [i, j, o, p].map((t) => fixo.vert(q[t], n, cl, cor, 0.6, 0)); fixo.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); } };
      barra(-0.02, r0 + (r1 - r0) * 0.55, 0.009, 0.005, 0.018, 0.028, [0.02, 0.02, 0.021]);
      barra(r0, r1, 0.006, 0.006, 0.008, 0.018, [0.016, 0.016, 0.017]);
      barra(r0, r1, 0.002, 0.002, 0.001, 0.008, [0.012, 0.012, 0.012]);
      meta.limpa.p.push([x, ponto(menos(base, b0), sobe)]);
    });
    meta.limpa.eixo = fora;
  }

  const solta = { m: vista, idx: vista.idx }, solido = (m) => { const i = []; for (let t = 0; t < m.idx.length; t += 3) if (!ehVidro(m.cl[m.idx[t]]) && m.cl[m.idx[t]] < C.volante) i.push(m.idx[t], m.idx[t + 1], m.idx[t + 2]); return { pos: m.pos, idx: i }; };
  const solidos = [solido(vista), solido(fixo)], luz = (m, k = 1) => { if (rapido) return new Float32Array(m.cl.length).fill(0.6); const a = oclusao(m, solidos, rnd, 40, 2.3, new Float32Array(m.cl.length).fill(100)); return k === 1 ? a : a.map((v) => v * k); };
  const aoV = luz(vista), aoR = luz(roda), aoF = luz(fixo);
  // lateral do capô e do para-lama vê o céu inteiro, não é cabine
  for (let i = 0; i < vista.cl.length; i++) if (vista.cl[i] === C.pintura || vista.cl[i] === C.pintura2) { const h = ponto(menos(vista.pos.slice(i * 3, i * 3 + 3), b0), fora); if (h > -0.02 && vista.pos[i * 3 + 2] > b0[2] - 0.1) aoV[i] = max(aoV[i], 0.8); }
  // o simplificador trabalha num mundo dobrado em volta do olho: milímetro no volante vale mais que centímetro na ponta do capô
  const ida = (p) => { const d = menos(p, olho), r = hypot(...d) || 1e-6; return mais(olho, d, (Math.log(r / 0.15 + 1) * 0.6) / r); }, volta = (p) => { const d = menos(p, olho), r = hypot(...d) || 1e-6; return mais(olho, d, ((Math.exp(r / 0.6) - 1) * 0.15) / r); };
  const nivel = (n, nr) => serializar([{ ...reduzir(vista, n, { lente: [ida, volta] }), ao: aoV }, { ...reduzir(roda, nr, {}), ao: aoR }, { m: fixo, idx: fixo.idx, ao: aoF }]);
  void solta;
  const d0 = nivel(24000, 3000), d1 = nivel(7000, 1100), arr = (o) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === 'number' ? +v.toFixed(4) : v)));
  return { malhas: { d0, d1 }, meta: { ...arr(meta), esc: 1, malhas: { d0: d0.cab, d1: d1.cab } }, tris: [vista.idx.length / 3, roda.idx.length / 3, fixo.idx.length / 3] };
}
// RNCWEB
