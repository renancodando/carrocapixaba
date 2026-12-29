// Retrovisor de verdade: uma câmera na traseira olhando pra trás. A foto é pequena e não sai todo quadro, ninguém percebe.
import { gl, criarTextura, criarAlvo, usarAlvo, apagarAlvo, apagarTextura } from './gl.js';
import { multiplicar, perspectiva, planosFrustum, visaoRotacao, qGirar } from '../base/matematica.js';

const TAN = [0.68, 0.2];

export class Retrovisor {
  /** nivel.retro = [largura, altura, de quantos em quantos quadros] */
  constructor([larg, alt, cada]) {
    Object.assign(this, { larg, alt, cada, n: 0, expo: 0, lente: [1 / TAN[0], 1 / TAN[1], 1, 1] });
    this.tex = criarTextura({ formato: 'RGBA16F', larg, alt });
    this.rb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, larg, alt);
    this.alvo = criarAlvo({ cor: [this.tex], prof: { rb: this.rb } });
    this.p = perspectiva(2 * Math.atan(TAN[1]), TAN[0] / TAN[1], 0.6, 420);
  }

  /** de: { p, q, compr, alt } do carro. desenhar(cam) pinta o cenário magro e quem vem atrás. */
  quadro(q, cam, de, expo, desenhar) {
    if (this.expo && this.n++ % this.cada) { this.lente[2] = expo / this.expo; return; }
    const o = qGirar(de.q, [0, de.alt * 0.78, -de.compr * 0.42]), frente = qGirar(de.q, [0, 0, -1]), cima = qGirar(de.q, [0, 1, 0]), v = visaoRotacao(frente, cima), P = cam.pos, c = [de.p[0] + o[0] - P[0], de.p[1] + o[1] - P[1], de.p[2] + o[2] - P[2]];
    for (let i = 0; i < 3; i++) v[12 + i] = -(v[i] * c[0] + v[4 + i] * c[1] + v[8 + i] * c[2]);
    const vp = multiplicar(this.p, v);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    usarAlvo(this.alvo);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    q.por('VP', vp);
    q.enviar(5);
    desenhar({ pos: P, olho: c, frente, cima, fov: 2 * Math.atan(TAN[1]), aspecto: TAN[0] / TAN[1], altPx: this.alt, planos: planosFrustum(vp) });
    gl.clearColor(0, 0, 0, 0);
    this.expo = expo;
    this.lente[2] = 1;
  }

  apagar() { apagarAlvo(this.alvo); apagarTextura(this.tex); gl.deleteRenderbuffer(this.rb); }
}
// RNCWEB
