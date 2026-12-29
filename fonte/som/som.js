// Mesa de som. O ronco vem da oficina (thread de áudio), o resto é amostra feita em casa; aqui só se decide volume, lado e distância.
import { amostra } from './amostras.js';
import { ESTACOES, Radio } from './radio.js';
import { fichaDe } from '../carros/catalogo.js';
import { SOLOS } from '../fisica/pneu.js';
import { limitar, misturar, saturar } from '../base/matematica.js';

const PISO = { bloquete: 'pedra', paralelepipedo: 'pedra', terra: 'cascalho', areia: 'cascalho', grama: 'cascalho', mato: 'cascalho', brejo: 'cascalho', rocha: 'pedra' };
const BUZINA = { besouro: [392, 466], itaunas: [185, 233, 277], busao: [165, 208, 247], canela: [330, 415], agha: [440, 554], colibri: [466, 587] };
/** Quanto a cabine segura o barulho da rua. Carro velho é uma lata com banco, carro de corrida tirou o forro pra emagrecer. */
const ISOLA = { besouro: 0.5, mare: 0.58, itaunas: 0.62, firma: 0.46, canela: 0.6, moreno: 1, agha: 0.5, colibri: 0.72 };
const SOM_DE = { busao: 'diesel', viatura: 'v6', sertao: 'diesel' };
const O = {};

export class Som {
  constructor(jogo) {
    Object.assign(this, { jogo, ctx: null, vozes: [null, null, null], lacos: {}, t: 0, bicho: 3, raio: 0, marFora: 0, fundoMar: 0 });
    document.addEventListener('visibilitychange', () => { if (this.ctx) document.hidden ? this.ctx.suspend() : this.ctx.resume(); });
  }

  /** Navegador só libera som depois do primeiro toque. Justo. */
  ligar() {
    this.mudo = false;
    if (this.ctx) { if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume(); return; }
    const C = window.AudioContext ?? window.webkitAudioContext;
    if (!C) return;
    const c = (this.ctx = new C({ latencyHint: 'interactive' })), no = (v, pra) => { const g = c.createGain(); g.gain.value = v; g.connect(pra); return g; };
    const teto = c.createDynamicsCompressor();
    Object.assign(teto.threshold, { value: -13 }); teto.ratio.value = 5; teto.attack.value = 0.004; teto.release.value = 0.18; teto.connect(c.destination);
    this.geral = no(0, teto);
    this.pista = no(1, this.geral); // tudo que é do mundo. Pausou, essa aqui fecha e a interface continua falando
    // lataria e vidro entre a rua e o ouvido. de fora ela é transparente, sentado no banco come agudo e devolve grave
    const filtro = (type, hz) => { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = hz; return f; };
    this.casca = { agudo: filtro('highshelf', 1050), grave: filtro('peaking', 92), corta: filtro('lowpass', 20000) };
    this.casca.agudo.connect(this.casca.grave); this.casca.grave.connect(this.casca.corta); this.casca.corta.connect(this.pista);
    this.motor = no(1, this.casca.agudo);
    this.efeito = no(1, this.casca.agudo);
    this.dentro = no(0, this.pista);
    this.tela = no(0.55, this.geral);
    this.radinho = no(0, this.pista);
    if (this.jogo.nomeNivel !== 'leve') { // eco da rua: cidade alta devolve o ronco
      const e = c.createConvolver(), n = Math.floor(c.sampleRate * 0.9), b = c.createBuffer(2, n, c.sampleRate);
      for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let a = 0; for (let i = 0; i < n; i++) { const t = i / c.sampleRate; a += ((Math.random() * 2 - 1) - a) * 0.3; d[i] = t < 0.018 ? 0 : a * Math.exp(-t * 6.2) * (Math.random() > 0.9 ? 2.4 : 0.6); } }
      e.buffer = b;
      this.eco = no(0, e); this.motor.connect(this.eco); this.efeito.connect(this.eco); e.connect(this.casca.agudo);
    }
    this.volumes();
    this.radio_ = new Radio(c, this.radinho, this.jogo.progresso.d.radio ?? 0);
    this.#oficina().catch((e) => console.warn('oficina de som não abriu', e));
    this.#sirene();
  }

  async #oficina() {
    const c = this.ctx;
    await c.audioWorklet.addModule(new URL('./oficina.js', import.meta.url));
    const n = new AudioWorkletNode(c, 'oficina', { numberOfInputs: 0, numberOfOutputs: 6, outputChannelCount: [1, 1, 1, 1, 1, 1] });
    n.connect(this.motor, 0);
    for (let i = 1; i < 6; i++) { const p = c.createStereoPanner(); n.connect(p, i); p.connect(i > 3 ? this.efeito : this.motor); if (i < 4) this.vozes[i - 1] = { pan: p.pan, quem: null }; }
    this.of = n;
    this.msg = new Float32Array(25);
    this.montado = null;
  }

  volumes() {
    if (!this.ctx) return;
    const A = this.jogo.progresso.ajustes, t = this.ctx.currentTime;
    this.geral.gain.setTargetAtTime(A.som, t, 0.05);
    this.motor.gain.setTargetAtTime(A.motor * 0.85, t, 0.05);
  }

  /** Laço contínuo com volume, tom e filtro. Só nasce quando precisa. */
  laco(nome, vol, tom = 1, corte = 20000, pan = 0, saida = this.efeito) {
    let l = this.lacos[nome];
    if (!l) {
      if (vol < 0.004) return;
      const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
      s.buffer = amostra(c, nome.split(':')[0]); s.loop = true; f.type = 'lowpass'; g.gain.value = 0;
      s.connect(f); f.connect(g); g.connect(p); p.connect(saida); s.start(0, Math.random() * s.buffer.duration);
      l = this.lacos[nome] = { s, f, g, p };
    }
    const t = this.ctx.currentTime;
    l.g.gain.setTargetAtTime(vol, t, 0.06); l.s.playbackRate.setTargetAtTime(limitar(tom, 0.2, 3), t, 0.06); l.f.frequency.setTargetAtTime(limitar(corte, 60, 20000), t, 0.06); l.p.pan.setTargetAtTime(limitar(pan, -1, 1), t, 0.06);
  }

  /** Toque avulso. */
  bate(nome, vol = 1, { tom = 1, pan = 0, corte = 0, atraso = 0, saida = this.efeito, n = 0 } = {}) {
    if (!this.ctx || vol < 0.01) return;
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner();
    s.buffer = amostra(c, nome, n); s.playbackRate.value = tom; g.gain.value = vol; p.pan.value = limitar(pan, -1, 1);
    if (corte) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = corte; s.connect(f); f.connect(g); } else s.connect(g);
    g.connect(p); p.connect(saida); s.start(c.currentTime + atraso);
  }

  tocar(nome) { this.bate(nome, nome === 'toque' ? 0.4 : 0.8, { saida: this.tela }); }
  calar() { this.mudo = true; }
  /** Desfaz o calar. Navegador só deixa ligar o áudio com toque na tela, então isso aqui nunca liga: só religa. */
  voltar() { if (this.ctx) this.ligar(); }
  /** Gira o botão do rádio e devolve [nome, o que toca] ou null se desligou. */
  tocando() { return this.radio_?.n >= 0 ? ESTACOES[this.radio_.n] : null; }
  radio() { if (!this.ctx) return null; const e = this.radio_.trocar(); this.jogo.progresso.d.radio = this.radio_.n; this.jogo.progresso.salvar(); return e; }

  /** Onde isso soa: volume pela distância e lado pela câmera. */
  onde(x, y, z, perto = 6) {
    const { pos, frente: F } = this.jogo.rend.cam, dx = x - pos[0], dy = y - pos[1], dz = z - pos[2], d = Math.hypot(dx, dy, dz) + 1e-3, l = Math.hypot(F[0], F[2]) || 1;
    O.d = d; O.vol = perto / (perto + Math.max(0, d - 2)) ** 1.15 * (perto + 0) ** 0.15; O.pan = ((-dx * F[2] + dz * F[0]) / l / d) * saturar(d / 5) * 0.85;
    return O;
  }

  evento(e) {
    if (!this.ctx || this.mudo) return;
    const p = e.p ?? e.carro?.p, meu = e.carro === this.jogo.jogador, q = p ? this.onde(...p) : { vol: 1, pan: 0 }, v = meu ? 1 : q.vol, op = { pan: meu ? q.pan * 0.6 : q.pan, corte: meu ? 0 : 9000 / (1 + q.d / 30) };
    if (e.com === 'boi') { this.bate('madeira', (0.3 + saturar(e.f / 9)) * v, { ...op, tom: 0.42, corte: 1400 }); this.muge = Math.min(this.muge ?? 1, 0.35); return; }
    if (e.t === 'batida') {
      const f = saturar(e.f / 13);
      if (e.f > 0.9 && (this.ultima ?? 0) < this.t - 0.07) { this.ultima = this.t; this.bate('batida', (0.16 + f) * v, { ...op, tom: misturar(1.5, 0.78, f) * (0.92 + Math.random() * 0.16), n: Math.floor(Math.random() * 3) }); if (e.f > 6.5) this.bate('caco', f * 0.8 * v, op); }
      if (e.raspa > 2 && meu) this.raspando = Math.max(this.raspando ?? 0, saturar(e.raspa / 22) * 0.5 + 0.06);
    } else if (e.t === 'solto') { const chapa = e.que === 'placa' || e.que === 'seta'; this.bate(chapa ? 'placa' : e.que === 'arame' ? 'arame' : e.que === 'mourao' || e.que === 'esticador' ? 'madeira' : 'cone', (0.25 + 0.6 * saturar(e.f / 9)) * v, { ...op, tom: (e.que === 'sol' ? 0.6 : e.que === 'cadeira' ? 1.3 : 0.9) + Math.random() * 0.22 }); }
    else if (e.t === 'troca' && meu) this.bate('troca', e.sobe ? 0.2 : 0.26, { tom: e.sobe ? 1.05 : 0.9 });
    else if (e.t === 'recusa' && meu) this.bate('recusa', 0.4);
    else if (e.t === 'fundo') this.bate('fundo', saturar(e.f / 5) * 0.8 * v, op);
    else if (e.t === 'furou') { this.bate('fundo', 0.9 * v, { ...op, tom: 0.7 }); this.bate('espirro', 0.8 * v, { ...op, tom: 0.62 }); }
    else if (e.t === 'lapada') this.bate('fundo', e.f * 0.16 * v, { ...op, tom: 1.7 + Math.random() * 0.2 });
    else if (e.t === 'seco') this.bate('fundo', saturar(e.f / 3) * 0.45 * v, { ...op, tom: 1.35 + Math.random() * 0.3 });
    else if (e.t === 'espirro') this.bate('espirro', 0.42 * (e.f ?? 1) * v, { ...op, tom: 0.94 + Math.random() * 0.12 });
  }

  quadro(dt) {
    const { jogo, ctx: c } = this;
    if (!c || c.state !== 'running') return;
    this.t += dt;
    const eu = jogo.jogador, est = jogo.estado, anda = est === 'dirigindo', menu = est === 'menu', aberto = (anda || menu) && !this.mudo && !jogo.coberto;
    if (this.aberto !== aberto) { this.aberto = aberto; this.pista.gain.setTargetAtTime(aberto ? 1 : 0, c.currentTime, aberto ? 0.25 : 0.06); }
    if (!aberto || !eu) return;
    this.#banco(eu);
    this.#roncos(eu, menu);
    this.#piso(eu, dt, menu);
    this.#mundo(eu, dt);
    this.#buzinas(anda);
    this.radinho.gain.setTargetAtTime(anda && this.radio_.n >= 0 ? jogo.progresso.ajustes.musica * 0.6 : 0, c.currentTime, 0.2);
    if (anda) this.radio_.quadro();
    this.eco?.gain.setTargetAtTime(0.05 + 0.3 * saturar(jogo.amb.est?.cidade ?? 0), c.currentTime, 0.5);
  }

  /** Som de quem tá no banco: rua abafada, chuva no teto de lata e a palheta trabalhando. */
  #banco(eu) {
    const { jogo } = this, on = !!eu.boneco.dentro, k = ISOLA[jogo.id] ?? 0.7, t = this.ctx.currentTime, { agudo, grave, corta } = this.casca, cab = jogo.carros.cabine, chuva = jogo.amb.clima.v.chuva;
    if (this.sentado !== on || this.qual !== jogo.id) {
      Object.assign(this, { sentado: on, qual: jogo.id });
      agudo.gain.setTargetAtTime(on ? -17 * k : 0, t, 0.09); grave.gain.setTargetAtTime(on ? 2.5 + 3 * k : 0, t, 0.09); corta.frequency.setTargetAtTime(on ? misturar(9500, 3400, k) : 20000, t, 0.09); this.dentro.gain.setTargetAtTime(on ? 1 : 0, t, 0.09);
    }
    this.laco('chuva:teto', on ? saturar(chuva / 14) ** 0.7 * (1.15 - 0.55 * k) : 0, 0.52, 2300, 0, this.dentro);
    const vai = on && cab?.ciclo && cab.t < cab.passada ? (cab.t < cab.passada / 2 ? 1 : 2) : 0;
    if (vai && vai !== this.passou) this.bate('palheta', 0.2 + 0.1 * (1 - k), { tom: (0.62 / cab.passada) * (vai === 1 ? 1 : 1.07), pan: vai === 1 ? -0.15 : 0.15, saida: this.dentro });
    this.passou = vai;
  }

  #roncos(eu, menu) {
    const { jogo, of, msg: m, vozes } = this;
    if (!of) return;
    const P = jogo.rend.cam.pos, som = fichaDe(jogo.id).som ?? 'quatro';
    if (this.montado !== som) { this.montado = som; of.port.postMessage({ monta: [0, som] }); }
    m[0] = this.sentado ? 0.3 : jogo.camera.vista === 'capo' ? 0.45 : 0;
    const carga = eu.ligado ? (eu.cortado > 0 ? 0 : eu.gas * (eu.trocando > 0 && !eu.f.cambio.casada ? 0.1 : 1)) : 0;
    m[1] = eu.ligado ? eu.rpm : 0; m[2] = carga; m[3] = eu.sopro; m[4] = eu.ligado ? (menu ? 0.16 : 0.72 + 0.28 * carga) : 0;
    // os três mais perto ganham motor de verdade, o resto da rua é vento de pneu
    const perto = [];
    for (const o of [...jogo.outros, ...jogo.transito.l]) { if (o.dormindo) continue; const q = o.pos ?? o.p, d = Math.hypot(q[0] - P[0], q[1] - P[1], q[2] - P[2]); if (d < 130) perto.push([d, o]); }
    perto.sort((a, b) => a[0] - b[0]);
    const top = perto.slice(0, 3).map((x) => x[1]), fica = perto.slice(0, 5).map((x) => x[1]);
    let chiado = 0, lado = 0;
    vozes.forEach((v, i) => {
      if (!v) return;
      if (v.quem && !fica.includes(v.quem)) v.quem = null;
      if (!v.quem) { const novo = top.find((o) => !vozes.some((w) => w?.quem === o)); if (novo) { v.quem = novo; const id = novo.boneco?.m ?? novo.m, s = SOM_DE[id] ?? fichaDe(id)?.som ?? 'quatro'; if (v.nome !== s) { v.nome = s; of.port.postMessage({ monta: [i + 1, s] }); } } }
      const k = 4 + i * 4, o = v.quem;
      if (!o) { m[k + 4] = 0; return; }
      const q = o.pos ?? o.p, w = this.onde(q[0], q[1] + 0.5, q[2], 7), V = o.v ?? [Math.sin(o.giro) * o.vel, 0, Math.cos(o.giro) * o.vel], ap = ((eu.v[0] - V[0]) * (q[0] - P[0]) + (eu.v[2] - V[2]) * (q[2] - P[2])) / w.d, dop = limitar(343 / (343 - limitar(ap, -90, 90)), 0.78, 1.3);
      m[k + 4] = Math.min(0.85, w.vol * 0.8) * (menu ? 0.4 : 1);
      if (o.rpm) { m[k + 1] = o.rpm * dop; m[k + 2] = o.cortado > 0 ? 0 : o.gas; m[k + 3] = o.sopro; } else { const g = o.vel / 9.5; m[k + 1] = (o.vel < 0.5 ? 850 : 1500 + 1900 * (g % 1) * (1 - 0.1 * Math.floor(g))) * dop; m[k + 2] = saturar((o.acel ?? 0.4) * 0.5 + 0.2); m[k + 3] = 0; }
      v.pan.setTargetAtTime(w.pan, this.ctx.currentTime, 0.05);
      const chia = w.vol * saturar(o.vel / 26) * (0.6 + 0.6 * jogo.amb.clima.molhado); if (chia > chiado) { chiado = chia; lado = w.pan; }
    });
    this.laco('asfalto:rua', chiado * 0.6, 1.2, 2600, lado);
    for (let e = 0; e < 2; e++) {
      let grita = 0, chia = 0, terra = 0, tom = 0;
      if (!menu) for (const w of [eu.rodas[e * 2], eu.rodas[e * 2 + 1]]) {
        if (!w.toca) continue;
        const so = SOLOS[w.solo][5], av = Math.abs(w.vx), derr = Math.hypot(w.om * eu.r[w.i] - w.vx, w.vy), carga = saturar(w.N / eu.nest[w.i] / 1.6), seco = 1 - 0.85 * jogo.amb.clima.molhado;
        const duro = so > 0.3 ? 0 : SOLOS[w.solo][3] > 0.004 ? 0.55 : 1;
        grita = Math.max(grita, saturar((w.esc - 0.72) / 0.75) * duro * carga * seco * saturar(derr / 1.4) * saturar((av + derr) / 6));
        chia = Math.max(chia, saturar((derr - 3.5) / 13) * duro * carga);
        terra = Math.max(terra, so * saturar(derr / 7) * 0.8);
        tom = Math.max(tom, saturar(derr / 16));
      }
      m.set([grita * 0.85, chia * 0.75, terra, tom], 17 + e * 4);
    }
    of.port.postMessage(m);
  }

  #piso(c, dt, menu) {
    const v = c.vel, w = c.rodas.find((o) => o.toca), pe = w ? PISO[w.solo] ?? 'asfalto' : null, molha = this.jogo.amb.clima.molhado, f = menu ? 0 : 1;
    for (const n of ['asfalto', 'pedra', 'cascalho']) this.laco(n, pe === n ? saturar(v / 38) ** 0.8 * (n === 'asfalto' ? 0.34 : 0.85) * f : 0, n === 'pedra' ? v / 15 : 0.55 + v / 45, n === 'asfalto' ? 700 + v * 45 : 5000);
    this.laco('chuva:pneu', w && SOLOS[w.solo][5] < 0.3 ? molha * saturar(v / 32) * 0.7 * f : 0, 0.8 + v / 80, 6500);
    this.laco('vento', saturar(v / 70) ** 1.8 * 0.95 * f, 0.7 + v / 60, 300 + v * 26);
    this.raspando = Math.max(0, (this.raspando ?? 0) - dt * 3.4);
    this.laco('raspa', this.raspando, 0.75 + v / 60, 7000);
  }

  #mundo(eu, dt) {
    const { jogo } = this, est = jogo.amb.est, cl = jogo.amb.clima.v, P = jogo.rend.cam.pos, quieto = 1 - saturar(eu.vel / 22) * 0.85;
    this.laco('chuva', saturar(cl.chuva / 9) ** 0.6 * 0.55, 1, 12000);
    // mar: procura água em volta de tempo em tempo e chega no ouvido pelo lado certo
    this.marFora -= dt;
    if (this.marFora <= 0) {
      this.marFora = 0.6;
      let melhor = 1e9, mx = 0, mz = 0, mato = 0;
      for (const R of [12, 40, 90, 170, 280]) for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6 + R, x = P[0] + Math.cos(a) * R, z = P[2] + Math.sin(a) * R, b = jogo.mundo.em(x, z), k = b?.piso?.[(Math.floor(z - b.oz) >> 3) * 128 + (Math.floor(x - b.ox) >> 3)]; if (k === 0 && R < melhor) { melhor = R; mx = x; mz = z; } if (R < 100 && (k === 3 || k === 4 || k === 9)) mato++; }
      this.praia = melhor < 1e9 ? { d: melhor, x: mx, z: mz } : null;
      this.verde = saturar(mato / 12);
    }
    if (this.praia) { const q = this.onde(this.praia.x, 0, this.praia.z, 34); this.laco('mar', Math.min(0.8, q.vol * 1.1) * (0.35 + 0.65 * quieto) * (0.6 + 0.25 * (est?.onda?.[0] ?? 1)), 0.94, 700 + 5200 * q.vol, q.pan * 0.7); } else this.laco('mar', 0);
    // raio: conta os segundos. 340 m cada um, igual o seu avô ensinou
    const raio = est?.clarao ?? 0;
    if (raio > 0.5 && this.raio <= 0.5) { const km = 0.5 + Math.random() * 3.5; this.bate('trovao', 1 / (0.75 + km * 0.42), { atraso: km / 0.34 * 0.6, corte: 5200 / (1 + km * 1.6), tom: 0.8 + Math.random() * 0.35, pan: Math.random() * 1.2 - 0.6, n: Math.floor(Math.random() * 2) }); }
    this.raio = raio;
    this.bicho -= dt;
    if (this.bicho <= 0) {
      const noite = est?.noite ?? 0, op = { pan: Math.random() * 1.6 - 0.8, corte: 5000 + Math.random() * 6000, tom: 0.93 + Math.random() * 0.14 }, v = quieto * (0.05 + 0.16 * Math.random()) * (cl.chuva > 1 ? 0.15 : 1);
      this.bicho = 1.6 + Math.random() * 6;
      if (noite > 0.6) this.bate(cl.chuva > 0.2 || Math.random() > 0.6 ? 'sapo' : 'grilo', v * (0.3 + this.verde), op); else if (this.praia?.d < 60 && Math.random() > 0.55) this.bate('gaivota', v * 0.8, op); else this.bate('bemtevi', v * (0.35 + this.verde), op);
    }
    // boi muge quando quer, e responde buzina
    const boi = jogo.gado?.perto;
    this.muge = Math.min((this.muge ?? 8) - dt, boi && jogo.comandos.buzina ? 0.9 : 60);
    if (this.muge <= 0) { this.muge = 13 + Math.random() * 34; if (boi) { const q = this.onde(boi.x, boi.y + 1, boi.z, 15); this.bate('mugido', q.vol * 0.75 * quieto, { pan: q.pan, corte: 700 + 5200 * q.vol, tom: boi.bezerro ? 1.55 : 0.84 + boi.sem * 0.3 }); } }
    this.laco('grilo', saturar((est?.noite ?? 0) * 1.6 - 0.6) * (this.verde ?? 0) * quieto * (cl.chuva > 0.3 ? 0.2 : 1) * 0.12, 1.02);
  }

  #buzinas(anda) {
    const c = this.ctx, liga = anda && this.jogo.comandos.buzina;
    if (liga && !this.bz) {
      const g = c.createGain(), f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.5; g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(0.32, c.currentTime + 0.02);
      const os = (BUZINA[this.jogo.id] ?? [415, 523]).map((hz) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz; o.connect(f); o.start(); return o; });
      f.connect(g); g.connect(this.efeito);
      this.bz = { g, os };
    } else if (!liga && this.bz) { const { g, os } = this.bz; g.gain.setTargetAtTime(0, c.currentTime, 0.02); for (const o of os) o.stop(c.currentTime + 0.15); this.bz = null; }
    // sirene: só a viatura mais perto, com o tom caindo quando ela passa
    let q = null;
    if (this.jogo.modo?.info?.tipo === 'fuga' || this.jogo.modo?.tipo === 'fuga') for (const o of this.jogo.outros) if (o.boneco?.m === 'viatura' && !o.dormindo) { const w = this.onde(o.p[0], o.p[1] + 1, o.p[2], 16); if (!q || w.d < q.d) q = { ...w, o }; }
    const S = this.sir, t = c.currentTime;
    if (!S) return;
    S.g.gain.setTargetAtTime(q && anda ? Math.min(0.34, q.vol * 0.42) : 0, t, 0.08);
    if (q) { const P = this.jogo.rend.cam.pos, eu = this.jogo.jogador, ap = ((eu.v[0] - q.o.v[0]) * (q.o.p[0] - P[0]) + (eu.v[2] - q.o.v[2]) * (q.o.p[2] - P[2])) / q.d, rapida = q.d < 28, u = (this.t * (rapida ? 3.1 : 0.24)) % 1, hz = 640 + 860 * (rapida ? 1 - Math.abs(u * 2 - 1) : Math.sin(u * Math.PI) ** 0.7); S.o.frequency.setTargetAtTime((hz * 343) / (343 - limitar(ap, -90, 90)), t, 0.015); S.p.pan.setTargetAtTime(q.pan, t, 0.05); }
  }

  #sirene() {
    const c = this.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
    o.type = 'square'; f.type = 'bandpass'; f.frequency.value = 1250; f.Q.value = 0.7; g.gain.value = 0;
    o.connect(f); f.connect(g); g.connect(p); p.connect(this.efeito); o.start();
    this.sir = { o, g, p };
  }
}
// RNCWEB
