// Todo barulho curto do jogo sai de conta aqui, na hora. Zero arquivo de áudio pra baixar. RNCWEB
const DP = Math.PI * 2, r = () => Math.random() * 2 - 1;
/** soma de modos: [Hz, queda em s, força] */
const modos = (l) => (t) => { let s = 0; for (const [f, q, a] of l) s += Math.sin(DP * f * t) * Math.exp(-t / q) * a; return s; };
const lixa = (hz, sr) => { const k = 1 - Math.exp((-DP * hz) / sr); let a = 0; return (x) => (a += (x - a) * k); };
const faixa = (hz, q, sr) => { const w = (DP * hz) / sr, p = Math.exp(-w / (2 * q)), a = 2 * p * Math.cos(w), b = -p * p, g = 1 - p; let y = 0, z = 0; return (x) => { const n = x * g * 2 + a * y + b * z; z = y; y = n; return n; }; };
const sino = (f) => modos([[f, 0.5, 0.5], [f * 2.01, 0.22, 0.22], [f * 3.98, 0.09, 0.14]]);
const notas = (l, passo, voz = sino) => { const v = l.map(voz); return (t) => { let s = 0; v.forEach((n, i) => { const q = t - i * passo; if (q > 0) s += n(q) * Math.min(1, q * 400); }); return s * 0.7; }; };
const estalo = (hz, q) => (t) => r() * Math.exp(-t / q) * 0.6 + Math.sin(DP * hz * t) * Math.exp(-t / (q * 1.6)) * 0.6;

const RECEITAS = {
  batida: [0.9, (sr) => {
    const m = modos(Array.from({ length: 11 }, () => [170 + Math.random() ** 2 * 2700, 0.03 + Math.random() * 0.16, 0.1 + Math.random() * 0.16])), g = [0, 0.018, 0.05, 0.09, 0.16].map((t) => [t + Math.random() * 0.02, 0.4 + Math.random() * 0.6]), f = lixa(3200, sr);
    return (t) => { let s = Math.sin(DP * (78 * t - 60 * t * t)) * Math.exp(-t * 15) * 0.9; for (const [a, k] of g) if (t > a) s += (m(t - a) * 0.5 + f(r()) * Math.exp(-(t - a) * 38) * 0.7) * k; return s; };
  }],
  caco: [0.8, () => { const g = Array.from({ length: 26 }, () => [Math.random() ** 2 * 0.55, 2600 + Math.random() * 6400, 0.006 + Math.random() * 0.03, Math.random() * 0.3]); return (t) => { let s = r() * Math.exp(-t * 60) * 0.35; for (const [a, f, q, k] of g) if (t > a) s += Math.sin(DP * f * (t - a)) * Math.exp(-(t - a) / q) * k; return s; }; }],
  raspa: [1.6, (sr) => { const a = faixa(1350, 6, sr), b = faixa(2900, 9, sr), c = faixa(520, 4, sr); let k = 1; return (t, i) => { if (i % 700 === 0) k = 0.4 + Math.random() * 0.8; const x = r() * k; return a(x) * 1.4 + b(x) * 1.1 + c(x) * 1.2; }; }, true],
  palheta: [0.62, (sr) => { const f = faixa(1150, 1.1, sr), g = lixa(260, sr); return (t) => { const x = r(), u = Math.min(1, t / 0.5); return f(x) * Math.sin(u * Math.PI) ** 1.5 * (0.7 + 0.3 * Math.sin(DP * 71 * t)) * 0.8 + (t > 0.47 ? (Math.sin(DP * 96 * (t - 0.47)) + g(x)) * Math.exp(-(t - 0.47) * 42) * 0.9 : 0); }; }],
  madeira: [0.35, () => modos([[165, 0.06, 0.6], [372, 0.035, 0.5], [690, 0.022, 0.4], [1240, 0.012, 0.3]])],
  arame: [1.4, () => modos([[318, 0.42, 0.34], [797, 0.3, 0.3], [1361, 0.22, 0.28], [2140, 0.14, 0.26], [3420, 0.08, 0.22], [5100, 0.05, 0.18]].map(([f, q, k]) => [f * (0.94 + Math.random() * 0.12), q, k]))],
  cone: [0.25, () => modos([[190, 0.05, 0.6], [410, 0.035, 0.5], [930, 0.02, 0.3]])],
  placa: [1.1, () => modos([[412, 0.2, 0.5], [873, 0.15, 0.42], [1490, 0.1, 0.3], [2310, 0.07, 0.24], [3390, 0.04, 0.2]].map(([f, q, k]) => [f * (0.96 + Math.random() * 0.08), q, k]))],
  fundo: [0.4, (sr) => { const f = lixa(900, sr); return (t) => Math.sin(DP * (62 * t - 40 * t * t)) * Math.exp(-t * 16) + f(r()) * Math.exp(-t * 60) * 0.7; }],
  troca: [0.16, (sr) => { const f = faixa(620, 2, sr); return (t) => f(r()) * Math.exp(-t * 55) * 1.3 + Math.sin(DP * 118 * t) * Math.exp(-t * 34) * 0.5; }],
  recusa: [0.3, (sr) => { const f = faixa(1500, 2.5, sr); return (t) => f(r()) * (0.5 + 0.5 * Math.sign(Math.sin(DP * 88 * t))) * Math.exp(-t * 7) * 1.6; }],
  espirro: [0.55, (sr) => { const f = faixa(2400, 1.2, sr), g = lixa(5200, sr); return (t) => f(g(r())) * (0.35 + 0.65 * Math.max(0, Math.sin(DP * (31 * t - 14 * t * t)))) * Math.exp(-t * 6.5) * Math.min(1, t * 200) * 2.2; }],
  trovao: [6.5, (sr) => { const a = lixa(95, sr), b = lixa(1400, sr), c = lixa(38, sr), g = Array.from({ length: 9 }, () => [Math.random() * 2.8, 0.4 + Math.random()]); return (t) => { const x = r(); let e = 0; for (const [q, k] of g) if (t > q) e += k * Math.exp(-(t - q) * 1.9) * Math.min(1, (t - q) * 14); return a(x) * e * 5 + c(x) * e * 6 + b(x) * Math.exp(-t * 5) * 0.55 * (0.4 + 0.6 * Math.random()); }; }],
  toque: [0.07, () => (t) => modos([[1180, 0.012, 0.5], [2210, 0.007, 0.3]])(t) + r() * Math.exp(-t * 700) * 0.25],
  porta: [0.5, (sr) => { const f = lixa(420, sr); return (t) => f(r()) * Math.exp(-t * 26) * 2.2 + Math.sin(DP * 84 * t) * Math.exp(-t * 20) * 0.8 + (t > 0.035 ? estalo(1900, 0.006)(t - 0.035) * 0.35 : 0); }],
  sinal: [0.3, () => (t) => Math.tanh(Math.sin(DP * 523 * t) * 2) * 0.4 * Math.min(1, t * 300) * Math.min(1, Math.max(0, 0.24 - t) * 40)],
  verde: [0.9, () => (t) => Math.tanh(Math.sin(DP * 1046 * t) * 2) * 0.4 * Math.min(1, t * 300) * Math.min(1, Math.max(0, 0.75 - t) * 8)],
  aviso: [0.5, () => notas([988, 784], 0.13)],
  dinheiro: [0.7, () => notas([1976, 2637], 0.075)],
  lugar: [1.8, () => notas([392, 494, 587, 784, 988], 0.11)],
  concha: [2.2, (sr) => { const n = notas([659, 784, 988, 1175, 1319, 1568], 0.085), f = lixa(1500, sr); return (t) => n(t) * 0.8 + f(r()) * Math.sin(Math.min(1, t / 1.6) * Math.PI) * 0.4; }],
  radar: [0.6, () => (t) => (t < 0.02 ? r() * 0.8 : 0) + (t > 0.07 && t < 0.09 ? r() * 0.7 : 0) + Math.sin(DP * (4200 * t + 2600 * t * t)) * 0.07 * Math.exp(-t * 4)],
  foto: [0.35, () => (t) => estalo(900, 0.01)(t) + (t > 0.09 ? estalo(620, 0.014)(t - 0.09) * 0.8 : 0)],
  volta: [0.7, (sr) => { const f = faixa(900, 1.5, sr); return (t) => f(r()) * Math.sin(Math.min(1, t / 0.65) * Math.PI) ** 2 * 1.5; }],
  perdeu: [1.6, () => notas([392, 349, 311, 262], 0.2)],
  fim: [1.6, () => notas([392, 523, 659], 0.14)],
  venceu: [2.6, () => { const n = notas([523, 659, 784, 1046, 784, 1046, 1318], 0.13), d = [0, 0.13, 0.26, 0.39, 0.52, 0.585, 0.65, 0.78]; return (t) => { let s = n(t) * 0.7; for (const q of d) if (t > q) { const u = t - q; s += Math.sin(DP * (110 * u - 60 * u * u)) * Math.exp(-u * 14) * 0.5; } return s; }; }],
  // bicho: bem-te-vi de dia, grilo e sapo de noite. Sem isso a restinga parece estacionamento
  bemtevi: [1.1, () => { const n = [[0, 0.16, 2500, 3300], [0.2, 0.1, 3300, 3500], [0.34, 0.34, 3600, 2300]]; let f = 0; return (t, i, sr) => { let s = 0; for (const [a, d, x, y] of n) if (t > a && t < a + d) { const u = (t - a) / d; f += (x + (y - x) * u + 160 * Math.sin(u * 40)) / sr; s = Math.sin(DP * f) * Math.sin(u * Math.PI) ** 0.6 * 0.5 + Math.sin(DP * f * 2) * 0.1; } return s; }; }],
  grilo: [1.3, () => (t) => Math.sin(DP * 4350 * t) * (t < 0.72 ? Math.max(0, Math.sin(DP * 27 * t)) ** 2 : 0) * 0.35, true],
  sapo: [0.5, () => (t) => (Math.sin(DP * 620 * t) + Math.sin(DP * 1240 * t) * 0.5) * Math.max(0, Math.sin(DP * 46 * t)) * Math.sin(Math.min(1, t / 0.28) * Math.PI) * 0.4],
  gaivota: [0.9, () => { let f = 0; return (t, i, sr) => { const u = t / 0.75; if (u > 1) return 0; f += (1500 + 900 * Math.sin(u * 2.6) + 70 * Math.sin(DP * 24 * t)) / sr; return (((f % 1) - 0.5) * 0.5 + Math.sin(DP * f) * 0.4) * Math.sin(u * Math.PI) * 0.5; }; }],
  // garganta de boi: dente de serra grave passando por três ressonâncias que abrem do "m" pro "u"
  mugido: [1.9, () => { let f = 0; const r = [[0, 0], [0, 0], [0, 0]]; return (t, i, sr) => {
    const u = t / 1.82, abre = Math.sin(Math.min(1, Math.max(0, (u - 0.14) / 0.72)) * Math.PI) ** 0.7;
    if (u > 1) return 0;
    f += (96 + 46 * Math.sin(Math.min(1, u * 1.12) * Math.PI) + 2.6 * Math.sin(DP * 5.4 * t)) / sr;
    const g = (f % 1) * 2 - 1 + (Math.random() - 0.5) * 0.35 * abre;
    let s = 0;
    [[250 + 320 * abre, 75, 1], [700 + 260 * abre, 120, 0.1 + 0.5 * abre], [2350, 240, 0.16 * abre]].forEach(([q, larga, a], k) => { const e = Math.exp((-Math.PI * larga) / sr), y = g * (1 - e) + 2 * e * Math.cos((DP * q) / sr) * r[k][0] - e * e * r[k][1]; r[k][1] = r[k][0]; r[k][0] = y; s += y * a; });
    return s * Math.min(1, u * 9) * Math.min(1, (1 - u) * 5) * 0.2;
  }; }],
  // pisos em laço, a velocidade da fita acompanha o carro
  asfalto: [3, (sr) => { const a = lixa(620, sr), b = faixa(190, 1.2, sr); return () => { const x = r(); return a(x) * 1.5 + b(x) * 0.9; }; }, true],
  pedra: [2.4, (sr) => { const a = lixa(420, sr); let e = 0, prox = 0; return (t, i) => { if (i >= prox) { e = 0.55 + Math.random() * 0.55; prox = i + sr * 0.018 * (0.8 + Math.random() * 0.4); } e *= 0.9975; return a(r()) * e * 3.4; }; }, true],
  cascalho: [2.8, (sr) => { const a = faixa(1700, 0.8, sr), b = lixa(300, sr); let e = 0; return () => { if (Math.random() > 0.9965) e = Math.random(); e *= 0.9935; const x = r(); return a(x) * (0.25 + e * 1.8) + b(x) * 0.7; }; }, true],
  chuva: [3.4, (sr) => { const a = lixa(7000, sr), b = lixa(900, sr); let e = 0, f = 2000; return (t) => { if (Math.random() > 0.9988) { e = 0.7 * Math.random(); f = 1200 + Math.random() * 3800; } e *= 0.985; const x = a(r()); return (x - b(x)) * 0.42 + Math.sin(DP * f * t) * e * 0.3; }; }, true],
  vento: [4.3, (sr) => { const a = lixa(900, sr), b = lixa(120, sr); return () => { const x = r(); return a(x) * 1.2 + b(x) * 2.2; }; }, true],
  mar: [9.4, (sr) => { const a = lixa(420, sr), b = lixa(2600, sr); return (t) => { const x = r(), u = (t % 4.7) / 4.7, q = u < 0.24 ? u / 0.24 : Math.exp(-(u - 0.24) * 3.6); return a(x) * (0.6 + 1.4 * q) + (b(x) - a(x)) * q * q * 0.75; }; }, true],
};

const prontas = new WeakMap();
/** Amostra pronta (e guardada) pelo nome. n escolhe uma variação, pra batida não soar carimbo. */
export function amostra(ctx, nome, n = 0) {
  if (!prontas.has(ctx)) prontas.set(ctx, new Map());
  const M = prontas.get(ctx), k = `${nome}${n}`;
  if (M.has(k)) return M.get(k);
  const [seg, faz, laco] = RECEITAS[nome], sr = ctx.sampleRate, N = Math.floor(seg * sr), emenda = laco ? Math.floor(Math.min(0.25, seg * 0.2) * sr) : 0, b = ctx.createBuffer(1, N, sr), d = b.getChannelData(0), f = faz(sr), sobra = new Float32Array(emenda);
  for (let i = 0; i < N + emenda; i++) { const v = f(i / sr, i, sr); if (i < N) d[i] = v; else sobra[i - N] = v; }
  for (let i = 0; i < emenda; i++) { const q = i / emenda; d[i] = d[i] * Math.sqrt(q) + sobra[i] * Math.sqrt(1 - q); }
  // laço nivela pela média, pancada pelo pico
  let soma = 0, pico = 1e-6;
  for (const v of d) { soma += v * v; pico = Math.max(pico, Math.abs(v)); }
  const g = laco ? 0.2 / Math.sqrt(soma / N) : 0.9 / pico;
  for (let i = 0; i < N; i++) d[i] = laco ? Math.tanh(d[i] * g) : d[i] * g;
  if (!laco) for (let i = 0, m = Math.min(N, 400); i < m; i++) d[N - 1 - i] *= i / m;
  M.set(k, b);
  return b;
}
