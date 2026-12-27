// Capim em volta da câmera. Uma chamada só, e a CPU nem fica sabendo onde cada tufo tá.
import { gl, programa, criarMalha, desenhar } from '../motor/gl.js';
import { sorteador } from '../base/matematica.js';

export default class Grama {
  constructor(mundo, nivel) {
    this.lado = { 420: 0, 700: 64, 1100: 104, 1600: 144 }[nivel.alcanceArv] ?? 64;
    this.passo = 0.42;
    if (!this.lado) return;
    this.p = programa('grama', { SOMBRA_LEVE: true });
    const v = [], rnd = sorteador(3), LAM = 7;
    for (let i = 0; i < LAM; i++) { // cada tufo: 7 lâminas tortas
      const x = (rnd() - 0.5) * 0.34, z = (rnd() - 0.5) * 0.34, w = 0.012 + rnd() * 0.012, h = 0.55 + rnd() * 0.45, t = (rnd() - 0.5) * 0.9;
      v.push(x - w, 0, z, x + w, 0, z, x + t * 0.3 - w * 0.7, h * 0.6, z + t * 0.2, x + w, 0, z, x + t * 0.3 + w * 0.7, h * 0.6, z + t * 0.2, x + t * 0.3 - w * 0.7, h * 0.6, z + t * 0.2, x + t * 0.3 - w * 0.7, h * 0.6, z + t * 0.2, x + t * 0.3 + w * 0.7, h * 0.6, z + t * 0.2, x + t * 0.85, h, z + t * 0.55);
    }
    this.malha = criarMalha([{ dados: new Float32Array(v), passo: 12, campos: [[0, 3, gl.FLOAT, 0]] }], null);
    this.n = v.length / 3;
  }

  opaco() {
    if (!this.lado) return;
    gl.disable(gl.CULL_FACE);
    this.p.usar().v4('uGrade', this.lado, this.passo, this.lado * this.passo * 0.5, 0);
    desenhar(this.malha, 0, this.n, this.lado * this.lado);
    gl.enable(gl.CULL_FACE);
  }
}
// RNCWEB
