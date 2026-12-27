// Oficina do ronco: roda na thread de áudio e calcula a pressão dentro do escapamento, amostra por amostra. Gravação de motor é pra quem tem espaço sobrando.
const TAXA = sampleRate, PI = Math.PI;
let semente = 28028;
const acaso = () => { semente = (semente * 1664525 + 1013904223) | 0; return semente / 2147483648; };

/** Tubo com onda indo e voltando. */
class Tubo {
  constructor(m, c, sr) { this.n = Math.max(3, Math.round((m / c) * sr)); this.vai = new Float32Array(this.n); this.vem = new Float32Array(this.n); this.i = 0; }
  get fim() { return this.vai[this.i]; }
  get boca() { return this.vem[this.i]; }
  entra(a, b) { this.vai[this.i] = a; this.vem[this.i] = b; if (++this.i >= this.n) this.i = 0; }
}

/** cil, ordem dos bancos na sequência de ignição, primário (m, um por cilindro), cano, câmara [m, área], ponteira [m, área], brilho, duro, manco, tique, vento, turbo, corneta [Hz] */
const MOTORES = {
  boxer: { banco: [0, 1, 1, 0], prim: [0.42, 0.78, 0.5, 0.86], cano: 0.32, camara: [0.34, 5.5], ponta: [0.3, 0.55], brilho: 5200, duro: 0.5, manco: 0.16, tique: 0.55, vento: 0.5, corneta: [210, 640], ganho: 0.34, alto: 0.0 },
  quatro: { banco: [0, 0, 0, 0], prim: [0.4, 0.44, 0.43, 0.39], cano: 1.7, camara: [0.42, 5], ponta: [0.55, 0.8], brilho: 4200, duro: 0.45, manco: 0.09, tique: 0.3, vento: 0, corneta: [170, 520], ganho: 0.32, alto: 0.0 },
  seis: { banco: [0, 0, 0, 1, 1, 1], prim: [0.5, 0.52, 0.54, 0.5, 0.52, 0.54], cano: 2.1, camara: [0.55, 6], ponta: [0.6, 0.9], brilho: 3200, duro: 0.4, manco: 0.08, tique: 0.25, vento: 0.12, corneta: [120, 410], ganho: 0.42, alto: 2.6 },
  v8: { banco: [0, 1, 1, 0, 1, 0, 0, 1], prim: [0.46, 0.5, 0.44, 0.52, 0.48, 0.45, 0.5, 0.47], cano: 1.9, camara: [0.4, 3.2], ponta: [0.5, 1], brilho: 4600, duro: 0.9, manco: 0.2, tique: 0.2, vento: 0, corneta: [95, 330], ganho: 0.62, alto: 1.7, estala: 0.5 },
  turbo4: { banco: [0, 0, 0, 0], prim: [0.3, 0.3, 0.3, 0.3], cano: 1.5, camara: [0.3, 3], ponta: [0.45, 1.1], brilho: 4800, duro: 0.7, manco: 0.05, tique: 0.15, vento: 0, corneta: [200, 700], ganho: 0.32, alto: 0.0, turbo: 1, estala: 0.9 },
  v6: { banco: [0, 1, 0, 1, 0, 1], prim: [0.55, 0.55, 0.56, 0.56, 0.57, 0.57], cano: 1.1, camara: [0.24, 2.4], ponta: [0.4, 1.1], brilho: 7200, duro: 1.1, manco: 0.04, tique: 0.12, vento: 0, corneta: [230, 900], ganho: 0.44, alto: 1.6, turbo: 0.5, estala: 0.8 },
  v8bi: { banco: [0, 1, 0, 1, 0, 1, 0, 1], prim: [0.62, 0.62, 0.62, 0.62, 0.63, 0.63, 0.63, 0.63], cano: 0.9, camara: [0.2, 2], ponta: [0.36, 1.2], brilho: 8200, duro: 1.3, manco: 0.03, tique: 0.1, vento: 0, corneta: [260, 1100], ganho: 0.9, alto: 0.5, turbo: 0.7, estala: 0.7 },
  diesel: { banco: [0, 0, 0, 0, 0, 0], prim: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5], cano: 3.2, camara: [0.9, 9], ponta: [1.1, 0.8], brilho: 1900, duro: 0.6, manco: 0.07, tique: 1.6, vento: 0.7, corneta: [90, 260], ganho: 0.3, alto: 0.0, turbo: 0.35 },
};

class Motor {
  /** div: roda numa fração da taxa. Motor não tem agudo que justifique 48 mil contas por segundo no celular dos outros. */
  constructor(nome, div) {
    const f = (this.f = MOTORES[nome] ?? MOTORES.quatro), n = f.banco.length, sr = (this.sr = TAXA / div), lp = (hz) => 1 - Math.exp((-2 * PI * hz) / sr), k = (x) => 1 - (1 - x) ** div;
    Object.assign(this, { nome, div, n, conta: 0, ult: 0, atual: 0, kR: k(0.0035), kC: k(0.0022), kS: k(0.0006), kN: k(0.22), kD: k(0.0012), kA: k(0.02), kV: k(0.0008), kX: k(0.5), kQ: k(0.4), kT: k(0.18), kF: k(0.62), kDe: k(0.16), cai: 0.9962 ** div, fase: 0, rpm: 850, carga: 0, sopro: 0, alvo: [850, 0, 0], x1: 0, x2: 0, lp: 0, ad: 0, ruido: 0, estouro: 0, fino: 0, vol: 0, volume: 0, tq: 0, tq1: 0, vt: 0, sil: 0, sil2: 0, dc: 0 });
    this.amp = Float32Array.from({ length: n }, () => 1);
    this.base = Float32Array.from({ length: n }, () => 1 + acaso() * f.manco * 0.5);
    this.antes = new Float32Array(n);
    this.prim = f.prim.map((l) => new Tubo(l, 560, sr));
    const lados = (this.lados = f.banco.some((b) => b) ? 2 : 1);
    this.cano = Array.from({ length: lados }, (_, i) => new Tubo(f.cano * (1 + i * 0.045), 500, sr));
    this.cam = Array.from({ length: lados }, (_, i) => new Tubo(f.camara[0] * (1 + i * 0.06), 460, sr));
    this.pon = Array.from({ length: lados }, (_, i) => new Tubo(f.ponta[0] * (1 + i * 0.03), 430, sr));
    this.quantos = [0, 1].map((b) => f.banco.filter((x) => x === b).length);
    this.lpP = new Float32Array(n); this.lpC = new Float32Array(2); this.lpK = new Float32Array(2); this.lpT = new Float32Array(2);
    this.k1 = (1 - f.camara[1]) / (1 + f.camara[1]);
    this.k2 = (f.camara[1] - f.ponta[1]) / (f.camara[1] + f.ponta[1]);
    this.aP = lp(f.brilho * 1.6); this.aC = lp(f.brilho); this.aK = lp(f.brilho * 0.55); this.aT = lp(2600);
    this.res = f.corneta.map((hz) => { const r = Math.exp((-PI * hz * 0.34) / sr); return { a: 2 * r * Math.cos((2 * PI * hz) / sr), b: -r * r, g: (1 - r) * 1.6, y1: 0, y2: 0 }; });
    this.soma = [0, 0];
  }

  /** Uma amostra. dentro = 0 rua, 1 cabine. */
  toca(dentro) {
    const f = this.f, A = this.alvo;
    this.rpm += (A[0] - this.rpm) * this.kR;
    this.carga += (A[1] - this.carga) * this.kC;
    this.sopro += (A[2] - this.sopro) * this.kS;
    const cps = this.rpm / 120, carga = this.carga, passo = cps / this.sr, tau = 0.0052 + 0.00013 * cps, soma = this.soma, lento = Math.min(1, 1500 / Math.max(this.rpm, 300));
    this.fase += passo;
    if (this.fase >= 1) this.fase -= 1;
    soma[0] = soma[1] = 0;
    let suga = 0, estala = 0;
    this.ruido += (acaso() - this.ruido) * this.kN;
    if (this.estouro > 0) { this.estouro -= 1; estala = 1; }
    for (let i = 0; i < this.n; i++) {
      let x = this.fase + i / this.n;
      if (x >= 1) x -= 1;
      if (x < this.antes[i]) { // cada explosão sai um pouco diferente. É isso que separa motor de aspirador
        this.amp[i] = this.base[i] * (1 + acaso() * f.manco * (0.35 + lento));
        if (carga < 0.06 && f.estala && this.rpm > 2600 && acaso() > 1.02 - 0.16 * f.estala) { this.amp[i] *= 5.5; this.estouro = this.sr * 0.004; }
        this.tq = 1;
      }
      this.antes[i] = x;
      let e = 0, abre = 0;
      if (x < 0.31) {
        abre = Math.sin((x / 0.31) * PI);
        const q = x / tau;
        if (q < 10) e = q * Math.exp(1 - q) * this.amp[i] * (0.19 + 0.81 * carga);
        e += abre * (0.05 + 0.07 * carga) * (1 + this.ruido * 0.45) + estala * acaso() * 0.12;
      } else if (x > 0.5 && x < 0.77) { const s = Math.sin(((x - 0.5) / 0.27) * PI); suga += s * s * (1 + this.ruido * 0.3); }
      const p = this.prim[i], c = (this.lpP[i] += (p.fim * 0.985 - this.lpP[i]) * this.aP);
      soma[f.banco[i]] += c;
      this.volta = e + p.boca * (0.9 - abre * 0.72);
      p.novo = this.volta;
    }
    let saida = 0;
    for (let b = 0; b < this.lados; b++) {
      const cano = this.cano[b], cam = this.cam[b], pon = this.pon[b], ac = 1.7, pj = (2 * (soma[b] + ac * cano.boca * 0.97)) / (this.quantos[b] + ac);
      for (let i = 0; i < this.n; i++) if (f.banco[i] === b) this.prim[i].entra(this.prim[i].novo, pj - this.lpP[i]);
      // onda forte anda mais rápido que onda fraca, então o pico atropela a frente: é daí que vem o rasgado
      let c1 = (this.lpC[b] += (cano.fim * 0.975 - this.lpC[b]) * this.aC);
      c1 += f.duro * c1 * (c1 - this.x1) * 1.6; this.x1 += (c1 - this.x1) * this.kX;
      const kv = (this.lpK[b] += (cam.fim * 0.93 - this.lpK[b]) * this.aK), cb = cam.boca * 0.93, tb = pon.boca, tf = pon.fim * 0.99;
      cano.entra(pj - cano.boca * 0.97, this.k1 * c1 + (1 - this.k1) * cb);
      cam.entra((1 + this.k1) * c1 - this.k1 * cb, this.k2 * kv + (1 - this.k2) * tb);
      const rv = (this.lpT[b] += (-0.86 * tf - this.lpT[b]) * this.aT);
      pon.entra((1 + this.k2) * kv - this.k2 * tb, rv);
      saida += tf - rv;
    }
    const der = saida - this.x2; this.x2 = saida;
    let fora = (der * 5.2) / this.div + saida * 0.05;
    this.dc += (fora - this.dc) * this.kD; fora -= this.dc;
    // admissão: a corneta do carburador ronca junto quando abre a borboleta
    let boca = 0;
    const ex = (suga - this.ad) * (0.12 + 0.88 * carga); this.ad += (suga - this.ad) * this.kA;
    for (const r of this.res) { const y = ex * r.g + r.a * r.y1 + r.b * r.y2; r.y2 = r.y1; r.y1 = y; boca += y; }
    // tuchos, corrente e a ventoinha do motor a ar
    this.tq *= this.cai; const ru = acaso(); this.tq1 += (ru - this.tq1) * this.kQ;
    let mec = (ru - this.tq1) * this.tq * this.tq * f.tique * (0.05 + 0.05 * Math.min(1, this.rpm / 5000));
    if (f.vento) { this.vt += (ru - this.vt) * this.kT; mec += this.vt * f.vento * 0.16 * (this.rpm / 5000) ** 2; }
    if (f.turbo) { const s = this.sopro; this.sil += (2600 + 6400 * s) / this.sr; if (this.sil > 1) this.sil -= 1; mec += (Math.sin(this.sil * 2 * PI) + this.tq1 * 0.8) * s * s * 0.011 * f.turbo * (0.4 + carga); }
    const m = fora * (1 - 0.42 * dentro) + boca * (0.34 + 0.4 * dentro) + mec * (0.8 + 0.7 * dentro);
    this.lp += (m - this.lp) * (dentro > 0.5 ? this.kDe : this.kF);
    this.volume += (this.vol - this.volume) * this.kV;
    return Math.tanh(this.lp * f.ganho * (1.15 + 2.1 * lento * lento + f.alto * (this.rpm / 6000) ** 2)) * this.volume;
  }
}

/** Pneu cantando é borracha grudando e soltando mil vezes por segundo. */
class Canto {
  constructor(hz) { Object.assign(this, { hz, f: hz, y1: 0, y2: 0, z1: 0, z2: 0, alvo: [0, 0, 0, 0], v: [0, 0, 0, 0], passeio: 0, n: 0, dente: 0, grao: 0 }); }
  toca() {
    const v = this.v, A = this.alvo;
    for (let i = 0; i < 4; i++) v[i] += (A[i] - v[i]) * 0.0016;
    const [grita, chia, terra, tom] = v;
    if (grita + chia + terra < 0.002) return 0;
    const r = acaso();
    this.passeio += acaso() * 0.0024 - this.passeio * 0.0004;
    if ((this.n = (this.n + 1) & 15) === 0) { const f = Math.min(3000, this.hz * (0.82 + 0.4 * tom) * (1 + this.passeio * 0.5)), q = 0.9982; this.c1 = 2 * q * Math.cos((2 * PI * f) / TAXA); this.c2 = -q * q; this.d1 = 2 * 0.996 * Math.cos((2 * PI * f * 2.03) / TAXA); this.d2 = -0.996 * 0.996; this.inc = f / TAXA; }
    this.dente += this.inc ?? 0; if (this.dente > 1) this.dente -= 1;
    const ex = (r * 0.7 + (this.dente - 0.5) * 0.5) * 0.02, y = ex + (this.c1 ?? 0) * this.y1 + (this.c2 ?? 0) * this.y2, z = ex * 0.6 + (this.d1 ?? 0) * this.z1 + (this.d2 ?? 0) * this.z2;
    this.y2 = this.y1; this.y1 = y; this.z2 = this.z1; this.z1 = z;
    this.lp = (this.lp ?? 0) + (r - (this.lp ?? 0)) * 0.24; this.lq = (this.lq ?? 0) + (r - (this.lq ?? 0)) * 0.05;
    if (acaso() > 0.996) this.grao = 1; this.grao *= 0.992;
    return Math.tanh((y * 0.55 + z * 0.3) * grita) * 0.5 + (this.lp - this.lq) * chia * 0.5 + (this.lq * 1.6 + r * this.grao * 0.35) * terra;
  }
}

class Oficina extends AudioWorkletProcessor {
  constructor() {
    super();
    this.vozes = [null, null, null, null];
    this.cantos = [new Canto(930), new Canto(1080)];
    this.dentro = 0;
    this.port.onmessage = ({ data: d }) => {
      if (d.monta) { const [i, nome] = d.monta; if (this.vozes[i]?.nome !== nome) { const v = nome ? new Motor(nome, i ? 4 : 2) : null; if (v && this.vozes[i]) v.fase = this.vozes[i].fase; this.vozes[i] = v; } return; }
      if (d.fim) { this.acabou = true; return; }
      // [dentro, (rpm, carga, sopro, volume) x 4, (grita, chia, terra, tom) x 2]
      this.quer = d[0];
      for (let i = 0; i < 4; i++) { const v = this.vozes[i]; if (v) { v.alvo[0] = d[1 + i * 4]; v.alvo[1] = d[2 + i * 4]; v.alvo[2] = d[3 + i * 4]; v.vol = d[4 + i * 4]; } }
      for (let i = 0; i < 2; i++) for (let k = 0; k < 4; k++) this.cantos[i].alvo[k] = d[17 + i * 4 + k];
    };
  }

  process(_, saidas) {
    if (this.acabou) return false;
    this.dentro += ((this.quer ?? 0) - this.dentro) * 0.05;
    for (let i = 0; i < 4; i++) {
      const v = this.vozes[i], s = saidas[i]?.[0];
      if (!v || !s || (v.volume < 0.001 && v.vol === 0)) continue;
      const d = i ? 0 : this.dentro;
      for (let k = 0; k < s.length; k++) {
        if (v.conta === 0) { v.ult = v.atual; v.atual = v.toca(d); if (v.atual !== v.atual) { this.vozes[i] = new Motor(v.nome, v.div); break; } }
        s[k] = v.ult + ((v.atual - v.ult) * (v.conta + 1)) / v.div;
        v.conta = (v.conta + 1) % v.div;
      }
    }
    for (let i = 0; i < 2; i++) { const s = saidas[4 + i]?.[0]; if (s) for (let k = 0; k < s.length; k++) s[k] = this.cantos[i].toca(); }
    return true;
  }
}
registerProcessor('oficina', Oficina);
// RNCWEB
