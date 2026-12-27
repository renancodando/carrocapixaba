// Rádio do carro. Três estações que nunca tocam a mesma música duas vezes, porque quem compõe é o próprio jogo. Direito autoral aqui não entra.
import { sorteador } from '../base/matematica.js';

const DP = Math.PI * 2, ruido = () => Math.random() * 2 - 1, hz = (n) => 440 * 2 ** ((n - 69) / 12);
export const ESTACOES = [['Congo FM 102.8', 'Tambor, casaca e coro'], ['Rádio Restinga', 'Reggae de fim de tarde'], ['Noturna 028', 'Sintetizador e estrada vazia']];

/* ---------- instrumentos: cada um vira uma amostra na nota base e o resto é velocidade da fita ---------- */
const queda = (q) => (t) => Math.exp(-t / q);
const corda = (nota, seg, brilho, sr) => { const n = Math.round(sr / hz(nota)), l = Float32Array.from({ length: n }, ruido); let i = 0, a = 0; for (let k = 0; k < 2; k++) for (let j = 1; j < n; j++) l[j] = l[j] * brilho + l[j - 1] * (1 - brilho); return (t) => { const v = l[i], p = l[(i + 1) % n]; l[i] = (v * 0.5 + p * 0.5) * 0.9965; i = (i + 1) % n; a += (v - a) * 0.6; return a * Math.min(1, t * 900) * Math.min(1, (seg - t) * 30); }; };
/** Coro cantando ô ou ê: serrote desafinado passando por três formantes, 6 pessoas e nenhuma no tom exato */
const coro = (nota, vogal) => (sr) => {
  const F = { o: [[430, 1], [820, 0.5], [2700, 0.09]], e: [[430, 0.9], [1950, 0.32], [2650, 0.16]], a: [[720, 1], [1180, 0.6], [2600, 0.14]] }[vogal].map(([f, g]) => { const r = Math.exp((-Math.PI * f * 0.16) / sr); return { a: 2 * r * Math.cos((DP * f) / sr), b: -r * r, g: g * (1 - r) * 2, y: 0, z: 0 }; });
  const V = Array.from({ length: 6 }, (_, i) => ({ f: Math.random(), d: 1 + (i - 2.5) * 0.0042 + ruido() * 0.002, v: 4.6 + Math.random() * 1.4, o: i > 4 ? 2 : 1 }));
  return (t) => { let x = 0; for (const v of V) { v.f += (hz(nota) * v.o * v.d * (1 + 0.006 * Math.sin(DP * v.v * t) * Math.min(1, t * 2))) / sr; if (v.f > 1) v.f -= 1; x += (v.f - 0.5) / v.o; } x += ruido() * 0.12; let s = 0; for (const f of F) { const y = x * f.g + f.a * f.y + f.b * f.z; f.z = f.y; f.y = y; s += y; } return s * Math.min(1, t * 11) * Math.min(1, (1.9 - t) * 4); };
};
const serras = (nota, n, abre) => (sr) => { const f = Array.from({ length: n }, () => Math.random()); let a = 0; return (t) => { let x = 0; for (let i = 0; i < n; i++) { f[i] += (hz(nota) * (1 + (i - (n - 1) / 2) * 0.0058)) / sr; if (f[i] > 1) f[i] -= 1; x += f[i] - 0.5; } a += (x - a) * abre; return a; }; };
const pele = (f0, f1, q, tapa) => () => { let f = 0; return (t, sr) => { f += (f1 + (f0 - f1) * Math.exp(-t * 34)) / sr; return Math.sin(DP * f) * Math.exp(-t / q) + ruido() * Math.exp(-t * 190) * tapa; }; };
const chiado = (corte, q) => (sr) => { let a = 0; const k = 1 - Math.exp((-DP * corte) / sr); return (t) => { const x = ruido(); a += (x - a) * k; return (x - a) * Math.exp(-t / q); }; };
const VOZ = {
  grave: [0.6, pele(150, 78, 0.16, 0.25)], medio: [0.4, pele(260, 148, 0.09, 0.4)], tapa: [0.2, pele(520, 330, 0.03, 0.9)], bumbo: [0.4, pele(160, 47, 0.13, 0.12)],
  // casaca: ripa de bambu no corpo dentado. Instrumento mais capixaba que existe
  casaca: [0.11, () => { let y = 0, z = 0; return (t, sr) => { const p = (t * 118) % 1, x = p < 0.16 ? ruido() : 0, r = 0.962, n = x + 2 * r * Math.cos((DP * 2350) / sr) * y - r * r * z; z = y; y = n; return n * Math.sin(Math.min(1, t / 0.1) * Math.PI) * 0.5; }; }],
  caixa: [0.3, (sr) => { const c = chiado(1500, 0.075)(sr), p = pele(260, 185, 0.05, 0)(); return (t) => c(t) * 0.8 + p(t, sr) * 0.6; }], portao: [0.42, (sr) => { const c = chiado(700, 0.9)(sr), p = pele(230, 170, 0.08, 0)(); return (t) => (t < 0.2 ? c(t) * 0.7 : 0) + p(t, sr) * 0.7; }],
  aro: [0.08, () => (t) => Math.sin(DP * 1720 * t) * queda(0.012)(t) + ruido() * queda(0.004)(t) * 0.5], prato: [0.09, chiado(7000, 0.022)], aberto: [0.3, chiado(6500, 0.1)], triangulo: [0.5, () => (t) => (Math.sin(DP * 5210 * t) + Math.sin(DP * 7830 * t) * 0.6) * queda(0.14)(t) * 0.5],
  apito: [0.5, () => (t) => Math.sin(DP * 2350 * t + 9 * Math.sin(DP * 26 * t)) * Math.min(1, t * 60) * Math.min(1, (0.45 - t) * 18) * 0.5],
  baixo: [1.4, (sr) => { const c = corda(36, 1.4, 0.2, sr); let a = 0; return (t) => { a += (c(t) - a) * 0.16; return a * 2 + Math.sin(DP * hz(36) * t) * queda(0.5)(t) * 0.5; }; }, 36], violao: [1.5, (sr) => corda(55, 1.5, 0.75, sr), 55], cavaco: [0.7, (sr) => corda(69, 0.7, 0.95, sr), 69],
  oh: [1.9, coro(57, 'o'), 57], eh: [1.9, coro(57, 'e'), 57], ah: [1.9, coro(52, 'a'), 52],
  escaleta: [1.6, (sr) => { let f = 0, a = 0; const w = hz(69) / sr; return (t) => { f += w * (1 + 0.004 * Math.sin(DP * 5.4 * t) * Math.min(1, t * 3)); if (f > 1) f -= 1; a += ((f < 0.32 ? 0.7 : -0.33) - a) * 0.3; return a * Math.min(1, t * 26); }; }, 69],
  orgao: [0.35, () => (t) => (Math.sin(DP * 261.6 * t) + Math.sin(DP * 523.2 * t) * 0.6 + Math.sin(DP * 784.9 * t) * 0.35) * 0.4 * Math.min(1, t * 200) * queda(0.12)(t), 60],
  synbaixo: [0.5, serras(36, 2, 0.12), 36], arpa: [0.5, (sr) => { const s = serras(69, 2, 0.32)(sr); return (t) => s(t) * queda(0.11)(t); }, 69], colchao: [3.2, serras(57, 5, 0.075), 57], solo: [1.6, serras(69, 3, 0.2), 69],
};

export class Radio {
  constructor(ctx, saida, n = 0) {
    const alta = ctx.createBiquadFilter(), baixa = ctx.createBiquadFilter();
    alta.type = 'highpass'; alta.frequency.value = 70; baixa.type = 'lowpass'; baixa.frequency.value = 9500;
    alta.connect(baixa); baixa.connect(saida);
    Object.assign(this, { ctx, saida: alta, n, sons: new Map(), prox: 0, passo: 0 });
    this.compor();
  }

  trocar() { this.n = this.n >= ESTACOES.length - 1 ? -1 : this.n + 1; this.prox = 0; if (this.n < 0) return null; this.compor(); return ESTACOES[this.n]; }

  som(nome) {
    if (this.sons.has(nome)) return this.sons.get(nome);
    const [seg, faz] = VOZ[nome], sr = this.ctx.sampleRate, N = Math.floor(seg * sr), b = this.ctx.createBuffer(1, N, sr), d = b.getChannelData(0), f = faz(sr);
    let p = 1e-6;
    for (let i = 0; i < N; i++) { d[i] = f(i / sr, sr); p = Math.max(p, Math.abs(d[i])); }
    for (let i = 0; i < N; i++) d[i] *= (0.9 / p) * Math.min(1, (N - i) / 300);
    this.sons.set(nome, b);
    return b;
  }

  toca(nome, t, vol, nota, dura, corte) {
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), base = VOZ[nome][2];
    s.buffer = this.som(nome);
    if (base && nota) s.playbackRate.value = 2 ** ((nota - base) / 12);
    g.gain.setValueAtTime(vol, t);
    if (dura) { g.gain.setValueAtTime(vol, t + dura * 0.85); g.gain.linearRampToValueAtTime(0, t + dura); }
    if (corte) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 4; f.frequency.setValueAtTime(corte, t); f.frequency.exponentialRampToValueAtTime(Math.max(120, corte * 0.35), t + (dura ?? 0.3)); s.connect(f); f.connect(g); } else s.connect(g);
    g.connect(this.saida);
    s.start(t);
    if (dura) s.stop(t + dura + 0.02);
  }

  /** Música nova: tom, acordes e duas frases que se respondem. */
  compor() {
    const r = (this.r = sorteador(Date.now() & 0xffffff)), um = (l) => l[Math.floor(r() * l.length)], menor = this.n > 0;
    this.escala = menor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
    this.tom = um([0, 2, 5, 7, -3]) + 45;
    this.bpm = [106 + r() * 10, 73 + r() * 7, 100 + r() * 12][Math.max(0, this.n)];
    this.acordes = um([[[[0, 4, 7], [5, 9, 12], [0, 4, 7], [7, 11, 14]], [[0, 4, 7], [0, 4, 7], [5, 9, 12], [7, 11, 14]], [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]]], [[[0, 3, 7], [-2, 2, 5], [-4, 0, 3], [-2, 2, 5]], [[0, 3, 7], [5, 8, 12], [0, 3, 7], [-2, 2, 5]]], [[[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]], [[0, 3, 7], [3, 7, 10], [-2, 2, 5], [-4, 0, 3]]]][Math.max(0, this.n)]);
    const frase = (denso) => { const l = []; let g = 2 + Math.floor(r() * 3); for (let p = 0; p < 32;) { const d = um(denso ? [2, 2, 3, 4] : [3, 4, 4, 6, 8]); g = Math.max(0, Math.min(8, g + um([-2, -1, -1, 0, 1, 1, 2]))); if (r() > 0.18) l.push([p, g, Math.min(d, 32 - p)]); p += d; } if (l.length) l.at(-1)[1] = 0; return l; };
    this.frases = [frase(false), frase(true), frase(this.n === 2)];
    this.passo = 0;
    if (this.n >= 0) for (const k of [['grave', 'medio', 'tapa', 'casaca', 'triangulo', 'baixo', 'violao', 'oh', 'eh'], ['bumbo', 'aro', 'prato', 'baixo', 'orgao', 'escaleta'], ['bumbo', 'portao', 'prato', 'synbaixo', 'arpa', 'colchao', 'solo']][this.n]) this.som(k);
  }

  grau(g) { const e = this.escala; return this.tom + 12 + e[g % 5] + 12 * Math.floor(g / 5); }

  quadro() {
    if (this.n < 0) return;
    const agora = this.ctx.currentTime, d = 60 / this.bpm / 4;
    if (this.prox < agora) this.prox = agora + 0.06;
    while (this.prox < agora + 0.24) {
      const s = this.passo % 16, atraso = s % 2 ? d * [0.1, 0.16, 0][this.n] : 0;
      [this.congo, this.reggae, this.noite][this.n].call(this, s, Math.floor(this.passo / 16), this.prox + atraso, d);
      this.prox += d;
      if (++this.passo >= 16 * 72) this.compor();
    }
  }

  canta(voz, frase, c, s, t, d, vol, oit = 0) { const p = (c % 2) * 16 + s; for (const [q, g, n] of frase) if (q === p) this.toca(voz, t, vol, this.grau(g) + oit, Math.min(n * d * 0.95, 1.8)); }

  congo(s, c, t, d) {
    const parte = Math.floor(c / 8) % 9, cheio = parte > 0 && parte !== 5, A = this.acordes[Math.floor(c / 2) % 4], sai = c % 8 === 7;
    if ([1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0][s]) this.toca('grave', t, s % 8 ? 0.42 : 0.6);
    if (cheio && [0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 1][s]) this.toca('medio', t, 0.3 + Math.random() * 0.08);
    if (s === 4 || s === 12 || (sai && s > 11)) this.toca('tapa', t, 0.34);
    this.toca('casaca', t, [0.3, 0.09, 0.15, 0.26, 0.1, 0.17, 0.27, 0.1][s % 8] * (0.9 + Math.random() * 0.2), 0);
    if (cheio && s % 4 === 2) this.toca('triangulo', t, 0.08);
    if (parte > 0 && [0, 3, 6, 8, 11, 14].includes(s)) this.toca('baixo', t, 0.5, this.tom - 12 + (s === 6 || s === 14 ? A[2] : A[0]), d * 2.6);
    if (parte > 0 && [2, 3, 6, 10, 11, 14].includes(s)) A.forEach((n, i) => this.toca('violao', t + i * 0.008, 0.11, this.tom + 12 + n, d * 2.2));
    if (c % 16 === 15 && s === 8) this.toca('apito', t, 0.12);
    if (parte > 0 && parte !== 5) { const chama = c % 4 < 2; this.canta(chama ? 'eh' : 'oh', this.frases[parte % 3 === 2 ? 1 : 0], c, s, t, d, chama ? 0.24 : 0.36, chama ? 0 : -12 + 12 * (parte % 2)); }
  }

  reggae(s, c, t, d) {
    const parte = Math.floor(c / 8) % 9, A = this.acordes[c % 4], q = this.passo % 32;
    if (s === 8) { this.toca('bumbo', t, 0.7); this.toca('aro', t, 0.34); }
    if (s % 2 === 0 && parte > 0) this.toca('prato', t, s % 4 ? 0.12 : 0.2);
    if (c % 8 === 7 && s > 11) this.toca('aro', t, 0.2);
    if (s === 4 || s === 12) A.forEach((n, i) => this.toca('violao', t + i * 0.004, 0.15, this.tom + 12 + n, d * 1.15));
    if (parte > 1 && [2, 3, 6, 10, 11, 14].includes(s)) A.forEach((n) => this.toca('orgao', t, 0.06, this.tom + 12 + n));
    const b = { 0: 0, 3: 0, 6: 2, 8: 1, 11: 0, 14: 2, 18: 0, 22: 1, 24: 2, 27: 1, 30: 0 }[q];
    if (b !== undefined && parte > 0) this.toca('baixo', t, 0.72, this.tom - 12 + A[b], d * 3);
    if (parte > 1 && parte !== 5) this.canta('escaleta', this.frases[parte % 3], c, s, t, d, 0.15);
  }

  noite(s, c, t, d) {
    const parte = Math.floor(c / 8) % 9, A = this.acordes[Math.floor(c / 2) % 4], abre = 700 + 2600 * (0.5 - 0.5 * Math.cos((c / 16) * DP));
    if (parte > 0 && s % 4 === 0) this.toca('bumbo', t, 0.75);
    if (parte > 1 && (s === 4 || s === 12)) this.toca('portao', t, 0.38);
    if (parte > 0 && s % 4 === 2) this.toca('prato', t, 0.2);
    if (s % 2 === 0 || parte > 3) this.toca('synbaixo', t, s % 4 ? 0.3 : 0.4, this.tom - 12 + A[0] + (s % 8 === 6 ? 12 : 0), d * 0.9, 500 + abre * 0.3);
    if (parte !== 5) this.toca('arpa', t, 0.1, this.tom + 24 + A[[0, 1, 2, 1][s % 4]] + (s % 8 > 3 ? 12 : 0), d * 1.6, 900 + abre);
    if (s === 0 && c % 2 === 0) A.forEach((n) => this.toca('colchao', t, 0.1, this.tom + 12 + n, d * 31, 1500));
    if (parte > 2 && parte !== 5) this.canta('solo', this.frases[parte % 3], c, s, t, d, 0.16, 12);
  }
}
// RNCWEB
