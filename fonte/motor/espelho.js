// Seis fotos pequenas da rua tiradas de dentro do carro. É isso que separa pintura de plástico.
import { gl, criarTextura, criarAlvo, usarAlvo, apagarAlvo, apagarTextura, gerarMips } from './gl.js';
import { multiplicar, perspectiva, planosFrustum, visaoRotacao } from '../base/matematica.js';

const FACES = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]];
// os quatro lados giram rápido. teto e chão quase não mudam, vão na carona
const VEZ = [0, 4, 1, 5, 3, 0, 4, 1, 5, 2];

export class Espelho {
  /** nivel.espelho = [lado em pixels, quantas faces por quadro (0.5 = uma a cada dois)] */
  constructor([lado, faces]) {
    this.lado = lado;
    this.faces = faces;
    this.cubo = criarTextura({ formato: 'RGBA16F', tipo: 'cubo', larg: lado, alt: lado, niveis: 6 });
    const rb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, lado, lado); // igual à cena: com 16 bits a placa montava todo programa de novo só pro espelho
    this.rb = rb;
    this.alvos = FACES.map((_, face) => criarAlvo({ cor: [this.cubo], prof: { rb }, face }));
    this.fotos = FACES.map(() => null);
    this.centros = new Float32Array(24);
    this.lente = perspectiva(Math.PI / 2, 1, 0.7, 340);
    this.n = this.sobra = 0;
  }

  /** centro: de onde a foto é tirada, no mundo. desenhar(cam): só o grosso do cenário. */
  quadro(q, cam, centro, expo, desenhar) {
    const P = cam.pos, pulou = this.fotos.some((f) => !f || Math.hypot(f[0] - centro[0], f[2] - centro[2]) > 60);
    let quantas = pulou ? 6 : 0;
    if (!pulou) { this.sobra += this.faces; quantas = Math.floor(this.sobra); this.sobra -= quantas; }
    if (quantas) {
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.enable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      for (let k = 0; k < quantas; k++) {
        const face = pulou ? k : VEZ[this.n++ % VEZ.length], [frente, cima] = FACES[face], v = visaoRotacao(frente, cima), c = [centro[0] - P[0], centro[1] - P[1], centro[2] - P[2]];
        for (let i = 0; i < 3; i++) v[12 + i] = -(v[i] * c[0] + v[4 + i] * c[1] + v[8 + i] * c[2]);
        const vp = multiplicar(this.lente, v);
        usarAlvo(this.alvos[face]);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        q.por('VP', vp);
        q.enviar(4);
        desenhar({ pos: P, frente, cima, fov: Math.PI / 2, aspecto: 1, altPx: this.lado, planos: planosFrustum(vp) });
        this.fotos[face] = [...centro, expo];
      }
      gerarMips(this.cubo);
      gl.clearColor(0, 0, 0, 0);
    }
    // cada face lembra de onde e com que exposição foi tirada: o carro anda, a foto não
    this.fotos.forEach((f, i) => { for (let e = 0; e < 3; e++) this.centros[i * 4 + e] = f[e] - P[e]; this.centros[i * 4 + 3] = expo / f[3]; });
  }

  apagar() { this.alvos.forEach(apagarAlvo); apagarTextura(this.cubo); gl.deleteRenderbuffer(this.rb); }
}
// RNCWEB
