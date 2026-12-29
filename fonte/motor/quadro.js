// Bloco uniforme do quadro + câmera. É o único lugar que conhece a ordem dos floats do quadro.glsl. RNCWEB
import { gl } from './gl.js';
import { inverter, multiplicar, perspectiva, planosFrustum, visaoRotacao } from '../base/matematica.js';

const POS = {
  VP: 0, VPlisa: 16, VPant: 32, InvVP: 48, MSombra: 64, SombraLim: 112, Sol: 116, SolCor: 120, SH: 124, Cam: 160, Tela: 164, Clima: 168,
  Vento: 172, Luz: 176, Poste: 180, FarolP: 184, FarolD: 188, Mar: 192, Nuvem: 196, Chao: 200, Atlas: 204,
};
const TOTAL = 208;

export class Quadro {
  constructor() {
    this.d = new Float32Array(TOTAL);
    this.criar();
  }

  // um buffer pra cena, um por cascata de sombra, um pro espelho e um pro retrovisor. reescrever o msm UBO no meio do quadro faz placa de celular chorar
  criar() {
    this.ubos = Array.from({ length: 6 }, () => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.UNIFORM_BUFFER, b);
      gl.bufferData(gl.UNIFORM_BUFFER, TOTAL * 4, gl.DYNAMIC_DRAW);
      return b;
    });
    this.enviar(); // já nasce ligado: sem bloco na mesa a placa ignora o desenho calada, e a mata do Aghá sumiu inteira por isso
  }

  por(nome, a, b, c, d, desvio = 0) {
    const o = POS[nome] + desvio;
    if (typeof a === 'object') this.d.set(a, o);
    else { this.d[o] = a; this.d[o + 1] = b; this.d[o + 2] = c; this.d[o + 3] = d; }
  }

  enviar(i = 0) {
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubos[i]);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, this.d);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.ubos[i]);
  }
}

const halton = (i, b) => {
  let f = 1, r = 0;
  while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); }
  return r;
};
const JITTER = Array.from({ length: 16 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);

/** Tudo relativo à posição da câmera: o mundo tem 400 km e float32 não perdoa. */
export class Camera {
  constructor() {
    this.pos = [0, 0, 0];
    this.frente = [0, 0, -1];
    this.cima = [0, 1, 0];
    this.fov = 1.05;
    this.perto = 0.22;
    this.longe = 90000;
    this.v = new Float32Array(16);
    this.p = new Float32Array(16);
    this.vp = new Float32Array(16);
    this.vpLisa = new Float32Array(16);
    this.vpAnt = new Float32Array(16);
    this.inv = new Float32Array(16);
    this.invLisa = new Float32Array(16);
    this.planos = new Float32Array(24);
    this.jitter = [0, 0];
    this.posAnt = null;
  }

  preparar(quadro, larg, alt, tremer) {
    const primeira = !this.posAnt;
    // VP do quadro passado, corrigida pelo tanto que a câmera andou
    if (primeira) this.posAnt = [...this.pos];
    const dx = this.pos[0] - this.posAnt[0], dy = this.pos[1] - this.posAnt[1], dz = this.pos[2] - this.posAnt[2];
    this.aspecto = larg / alt;
    this.altPx = alt;
    this.salto = primeira || Math.hypot(dx, dy, dz) > 60;
    const t = this.vpLisa, a = this.vpAnt;
    a.set(t);
    for (let i = 0; i < 4; i++) a[12 + i] = t[i] * dx + t[4 + i] * dy + t[8 + i] * dz + t[12 + i];
    this.posAnt = [...this.pos];

    visaoRotacao(this.frente, this.cima, this.v);
    perspectiva(this.fov, larg / alt, this.perto, this.longe, this.p);
    multiplicar(this.p, this.v, this.vpLisa);
    if (this.salto) a.set(this.vpLisa);
    inverter(this.vpLisa, this.invLisa);
    const [jx, jy] = tremer ? JITTER[quadro % 16] : [0, 0];
    this.jitter = [jx / larg, jy / alt];
    this.p[8] += (2 * jx) / larg;
    this.p[9] += (2 * jy) / alt;
    multiplicar(this.p, this.v, this.vp);
    inverter(this.vp, this.inv);
    planosFrustum(this.vpLisa, this.planos);
  }
}
