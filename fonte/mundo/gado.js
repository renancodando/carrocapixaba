// O rebanho. Passa o dia comendo, deita pra ruminar quando o sol aperta e levanta a cabeça pra ver quem é o doido fazendo barulho.
import { gl, programa, criarMalha, desenhar } from '../motor/gl.js';
import { abrirPacote } from './materiais.js';
import { limitar, saturar, suavizar, aproximar, aproximarAngulo, anguloCurto } from '../base/matematica.js';

const PASSO = 64, TIPOS = ['boi', 'vaca'], S = {};
const sorte = (a, b) => a + Math.random() * (b - a);

class Boi {
  constructor(b, i) {
    const g = b.gado;
    Object.assign(this, { x: g[i] + b.ox, z: g[i + 1] + b.oz, y: null, g: g[i + 2], esc: g[i + 3], tipo: g[i + 4], bezerro: g[i + 3] < 0.75, sem: Math.abs(Math.sin(g[i] * 12.9 + g[i + 1] * 78.2)), t: Math.random() * 50, vel: 0, fase: Math.random(), cama: 0, neck: 0, nuca: 0, vira: 0, ladeira: 0, falta: 0, faz: 'olha', medo: 0 });
    this.casa = [this.x, this.z];
  }

  /** O que fazer agora. Meio-dia e madrugada é hora de deitar. */
  escolher(hora) {
    const preguica = hora > 10.5 && hora < 15 ? 0.42 : hora < 5 || hora > 20 ? 0.66 : 0.16, q = Math.random();
    if (this.faz === 'deita' && q < 0.75) { this.falta = sorte(12, 40); return; }
    this.faz = q < preguica && !this.medo ? 'deita' : q < preguica + (1 - preguica) * 0.72 ? 'pasta' : q < 0.93 ? 'olha' : 'anda';
    this.falta = this.faz === 'deita' ? sorte(25, 80) : this.faz === 'pasta' ? sorte(9, 26) : this.faz === 'anda' ? sorte(4, 9) : sorte(3, 8);
    const [x, z] = this.casa;
    this.rumo = this.faz === 'anda' ? Math.atan2(x + sorte(-9, 9) - this.x, z + sorte(-9, 9) - this.z) : this.g + sorte(-0.7, 0.7);
  }

  mexer(dt, { corpos, jogador, hora, buzina }, mundo, d) {
    this.t += dt;
    const J = jogador.p, jx = J[0] - this.x, jz = J[2] - this.z, jd = Math.hypot(jx, jz);
    let quer = 0;
    /* carro no pasto: sai de lado, e sai correndo */
    let perigo = 0;
    if (d < 90) for (const c of corpos) {
      const dx = this.x - c.p[0], dz = this.z - c.p[2], v = c.vel;
      if (Math.abs(dx) > 60 || Math.abs(dz) > 60 || Math.abs(c.p[1] - this.y) > 4) continue;
      const f = v > 1 ? [c.v[0] / v, c.v[2] / v] : [c.Z[0], c.Z[2]], ao = dx * f[0] + dz * f[1], la = dx * -f[1] + dz * f[0], t = ao / Math.max(v, 2);
      if (ao < -3 || t > 2.6 || Math.abs(la) > 3.4 + v * 0.06) continue;
      const k = 2.8 - t, q = Math.sign(la) || 1;
      if (k > perigo) { perigo = k; this.rumo = Math.atan2(-f[1] * q + f[0] * 0.5, f[0] * q + f[1] * 0.5); }
    }
    if (perigo) { this.faz = 'foge'; this.falta = 1.8; this.medo = 6; }
    this.medo = Math.max(0, this.medo - dt);
    // buzina ou motor passando perto: todo mundo levanta a cabeça ao msm tempo, é até engraçado
    if (this.faz === 'pasta' && ((buzina && jd < 70) || (jd < 16 && jogador.vel > 9))) { this.faz = 'olha'; this.falta = sorte(3, 7); }
    if ((this.falta -= dt) < 0) this.escolher(hora);

    const levantado = this.cama < 0.05, faz = this.faz;
    if (faz === 'foge') quer = 6.2; else if (faz === 'anda') quer = 0.85; else if (faz === 'pasta') quer = Math.sin(this.t * 0.55 + this.sem * 40) > 0.55 ? 0.32 : 0;
    this.vel = aproximar(this.vel, levantado ? quer : 0, faz === 'foge' ? 2.6 : 3, dt);
    if (this.vel > 0.03) {
      if (this.rumo !== undefined) this.g = aproximarAngulo(this.g, this.rumo, faz === 'foge' ? 4 : 0.7, dt);
      const nx = this.x + Math.sin(this.g) * this.vel * dt, nz = this.z + Math.cos(this.g) * this.vel * dt, fora = Math.hypot(nx - this.casa[0], nz - this.casa[1]);
      const pode = mundo.chao(nx + Math.sin(this.g), nz + Math.cos(this.g), this.y + 3, S) && S.tipo === 255 && S.piso !== 0 && (faz === 'foge' || fora < 13 || fora < Math.hypot(this.x - this.casa[0], this.z - this.casa[1]));
      if (pode) { this.x = nx; this.z = nz; } else this.rumo = Math.atan2(this.casa[0] - this.x, this.casa[1] - this.z) + sorte(-0.4, 0.4);
    }
    /* último recurso, com o carro já encostando */
    for (const c of corpos) {
      const dx = this.x - c.p[0], dz = this.z - c.p[2];
      if (Math.abs(dx) > 5 || Math.abs(dz) > 5 || Math.abs(c.p[1] - this.y) > 3) continue;
      const l = Math.hypot(c.Z[0], c.Z[2]) || 1, fx = c.Z[0] / l, fz = c.Z[2] / l, ao = dx * fx + dz * fz, la = dz * fx - dx * fz, e = c.meta.larg / 2 + 0.75 * this.esc - Math.abs(la);
      if (e > 0 && Math.abs(ao) < c.meta.compr / 2 + 0.9) { const k = e * (Math.sign(la) || 1); this.x -= fz * k; this.z += fx * k; this.medo = 6; }
    }
    if (this.y === null || this.vel > 0.03 || this.medo > 5.5) {
      if (mundo.chao(this.x, this.z, (this.y ?? 1e4) + 3, S)) { this.y = this.y === null ? S.y : aproximar(this.y, S.y, 12, dt); this.ladeira = aproximar(this.ladeira, limitar(-Math.atan((S.nx * Math.sin(this.g) + S.nz * Math.cos(this.g)) / (S.ny || 1)), -0.4, 0.4), 5, dt); }
    }

    const corre = this.vel > 2, amp = corre ? 0.62 : limitar(0.16 + this.vel * 0.22, 0, 0.36) * saturar(this.vel * 9);
    this.amp = aproximar(this.amp ?? 0, amp, 8, dt);
    this.fase = (this.fase + (this.vel * dt) / Math.max(0.45, ((2 * Math.sin(Math.max(amp, 0.16)) * 0.98) / 0.62) * this.esc * (corre ? 1.5 : 1))) % 1;
    this.cama = faz === 'deita' ? Math.min(1, this.cama + dt / 2.6) : Math.max(0, this.cama - dt / 1.8);
    const come = faz === 'pasta' && levantado, mira = faz === 'olha' && jd < 70 ? limitar(anguloCurto(Math.atan2(jx, jz) - this.g), -1.15, 1.15) : Math.sin(this.t * 0.17 + this.sem * 30) * 0.3;
    this.neck = aproximar(this.neck, come ? -1.3 + Math.sin(this.t * 1.9) * 0.03 : faz === 'anda' || corre ? -0.16 + Math.sin(this.fase * 12.566) * 0.05 : faz === 'olha' ? 0.16 : 0.02, come ? 2.2 : 3.4, dt);
    this.nuca = aproximar(this.nuca, come ? 0.62 + Math.sin(this.t * 3.1) * 0.05 : faz === 'olha' ? 0.1 : Math.sin(this.t * 2.6) * 0.025, 3, dt);
    this.vira = aproximar(this.vira, come ? Math.sin(this.t * 0.8 + this.sem * 9) * 0.2 : mira, 2.4, dt);
    // rabo espantando mosca: balança de leve e de vez em quando dá a lambada
    const lambada = saturar(Math.sin(this.t * 0.6 + this.sem * 70) * 5 - 3.6);
    this.rabo = Math.sin(this.t * 1.7 + this.sem * 11) * 0.1 + Math.sin(this.t * 6.5) * 0.75 * lambada;
  }
}

export default class Gado {
  constructor(mundo, nivel) {
    this.mundo = mundo;
    this.alcance = { 420: 240, 700: 360, 1100: 520, 1600: 700 }[nivel.alcanceArv] ?? 360;
    this.corte = nivel.transito < 10 ? [0, 30] : nivel.transito < 16 ? [11, 42] : [20, 70];
    this.p = { corpo: programa('gado', nivel.sombraLeve ? { SOMBRA_LEVE: true } : {}), sombra: programa('gado', { PASSE_SOMBRA: true }) };
    this.blocos = new Map();
    this.vistos = [];
    this.f = new Float32Array((PASSO / 4) * 64);
  }

  async carregar(base = '') {
    const pac = await abrirPacote(`${base}modelos/gado.bin`);
    this.modelos = TIPOS.map((n) => [0, 1, 2].map((k) => {
      const inst = gl.createBuffer(), m = criarMalha([{ dados: pac[`${n}${k}v`].bytes, passo: 16, campos: [[0, 3, gl.SHORT, 0], [1, 2, gl.UNSIGNED_BYTE, 6], [2, 4, gl.BYTE, 8, true], [3, 4, gl.UNSIGNED_BYTE, 12, true]] }, { buffer: inst, passo: PASSO, campos: [4, 5, 6, 7].map((l, i) => [l, 4, gl.FLOAT, i * 16, false, 1]) }], new Uint16Array(pac[`${n}${k}i`].bytes.slice().buffer));
      return Object.assign(m, { inst, qtd: 0 });
    }));
  }

  entrou(b) { if (b.gado?.length) this.blocos.set(b.k, { b, l: Array.from({ length: b.gado.length / 5 }, (_, i) => new Boi(b, i * 5)) }); }
  saiu(b) { this.blocos.delete(b.k); }

  passo(dt, vida) {
    const P = vida.cam.pos;
    this.vistos.length = 0;
    this.perto = null;
    for (const { b, l } of this.blocos.values()) {
      if (this.mundo.distancia(b, P) > this.alcance) continue;
      for (const o of l) {
        const d = (o.d = Math.hypot(o.x - P[0], o.z - P[2]));
        if (d > this.alcance) continue;
        // de longe ninguém confere passada: atualiza um quadro sim, três não
        if (d > 130 && ((o.pula = ((o.pula ?? (o.sem * 4) | 0) + 1) % 4) || o.y === null) && o.y !== null) { this.vistos.push(o); continue; }
        o.mexer(d > 130 ? dt * 4 : dt, vida, this.mundo, d);
        if (o.y !== null) this.vistos.push(o);
        if (d < 80 && (!this.perto || d < this.perto.d)) this.perto = o;
      }
    }
  }

  quadro(cam) {
    if (!this.modelos) return;
    const P = cam.pos, F = cam.frente, listas = this.modelos.map(() => [[], [], []]);
    for (const o of this.vistos) {
      const dx = o.x - P[0], dz = o.z - P[2];
      if (o.d > 16 && (dx * F[0] + dz * F[2]) / o.d < 0.1) continue;
      const l = listas[o.tipo][o.d < this.corte[0] ? 0 : o.d < this.corte[1] ? 1 : 2];
      if (l.length < 64) l.push(o);
      if (o.d < 60) (this.mundo.pes ??= []).push([o.x, o.y + 0.03, o.z, 0.9, o.g, 0.3 * o.esc, (0.85 + 0.1 * o.cama) * o.esc]);
    }
    listas.forEach((t, i) => t.forEach((l, n) => {
      const m = this.modelos[i][n], f = this.f;
      m.qtd = l.length;
      if (!m.qtd) return;
      l.forEach((o, k) => f.set([o.x - P[0], o.y - P[1] + Math.abs(Math.sin(o.fase * 12.566)) * 0.025 * o.amp * 3, o.z - P[2], o.g, o.esc * suavizar(this.alcance, this.alcance * 0.94, o.d), o.sem, suavizar(0, 1, o.cama), o.rabo, o.neck, o.nuca, o.vira, o.ladeira, o.fase, o.amp, o.bezerro ? 1 : o.tipo, 0], k * 16));
      gl.bindBuffer(gl.ARRAY_BUFFER, m.inst);
      gl.bufferData(gl.ARRAY_BUFFER, f.subarray(0, m.qtd * 16), gl.DYNAMIC_DRAW);
    }));
  }

  pintar(p, desde = 0) { p.usar(); for (const t of this.modelos) for (let n = desde; n < 3; n++) if (t[n].qtd) desenhar(t[n], 0, t[n].n, t[n].qtd); }
  sombra(cam, c) { if (this.modelos && c < 2) this.pintar(this.p.sombra); }
  opaco() { if (this.modelos) this.pintar(this.p.corpo); }
}
// RNCWEB
