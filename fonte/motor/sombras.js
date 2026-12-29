// Três cascatas estáveis num atlas só. A de perto atualiza sempre, as outras se revezam. RNCWEB
import { gl, criarTextura, criarAlvo, usarAlvo, amarrar, UNIDADES } from './gl.js';
import { cruz, normalizar, ponto, planosFrustum } from '../base/matematica.js';

const LUGAR = [[0, 0], [0.5, 0], [0, 0.5]];
const RITMO = [1, 2, 5];

export class Sombras {
  constructor(nivel) {
    this.tam = nivel.sombra;
    this.limites = nivel.cascatas;
    this.tex = criarTextura({ formato: 'DEPTH_COMPONENT24', larg: this.tam, alt: this.tam, comparar: true });
    this.alvo = criarAlvo({ prof: this.tex });
    this.c = this.limites.map(() => ({ centro: null, m: new Float32Array(16), vp: new Float32Array(16), planos: new Float32Array(24) }));
    this.n = 0;
    usarAlvo(this.alvo);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
  }

  /** pinta(cascata, planos) desenha quem faz sombra. */
  quadro(cam, dir, q, ativa, pinta) {
    this.n++;
    const z = normalizar(dir), x = normalizar(cruz(Math.abs(z[1]) > 0.99 ? [1, 0, 0] : [0, 1, 0], z)), y = cruz(z, x);
    const vira = !this.eixo || ponto(this.eixo, z) < 0.99999;
    if (vira) this.eixo = z;
    const meia = this.tam / 2;
    let ligou = false;
    this.limites.forEach((longe, i) => {
      const c = this.c[i], perto = i ? this.limites[i - 1] * 0.8 : 0;
      const novo = ativa && (!c.centro || (this.n + i) % RITMO[i] === 0);
      if (novo) {
        // esfera que engloba a fatia: tamanho constante, sombra não ferve qdo a câmera gira
        const t = Math.tan(cam.fov / 2) * 1.35, meio = Math.min((perto + longe) / 2 * (1 + t * t * 0.55), longe), raio = Math.max(Math.hypot(longe - meio, longe * t), meio - perto);
        c.raio = Math.min(raio, longe * 1.02);
        const passo = (c.raio * 2) / (meia - 8), k = Math.min(meio, longe * 0.62);
        const alvo = cam.pos.map((p, a) => p + cam.frente[a] * k);
        const u = Math.round(ponto(alvo, x) / passo) * passo, v = Math.round(ponto(alvo, y) / passo) * passo, w = ponto(alvo, z);
        c.centro = [u, v, w];
        c.eixos = [x, y, z];
        c.fundo = c.raio + 90;
        c.frente = i === 2 ? 700 : 260;
      }
      if (!c.centro) return;
      const [u, v, w] = c.centro, e = c.eixos, r = c.raio, m = c.vp, tot = c.fundo + c.frente;
      // relativo à câmera de agora, senão a cascata velha escorrega
      const tx = ponto(cam.pos, e[0]) - u, ty = ponto(cam.pos, e[1]) - v, tz = ponto(cam.pos, e[2]) - w;
      for (let a = 0; a < 3; a++) {
        m[a * 4] = e[0][a] / r;
        m[a * 4 + 1] = e[1][a] / r;
        m[a * 4 + 2] = (-2 * e[2][a]) / tot;
        m[a * 4 + 3] = 0;
      }
      m[12] = tx / r;
      m[13] = ty / r;
      m[14] = 1 - (2 * (tz + c.fundo)) / tot;
      m[15] = 1;
      const s = c.m, [ox, oy] = LUGAR[i], esc = 0.25 * (1 - 16 / this.tam);
      for (let a = 0; a < 4; a++) {
        const h = a === 3 ? 1 : 0;
        s[a * 4] = m[a * 4] * esc + h * (ox + 0.25);
        s[a * 4 + 1] = m[a * 4 + 1] * esc + h * (oy + 0.25);
        s[a * 4 + 2] = m[a * 4 + 2] * 0.5 + h * 0.5;
        s[a * 4 + 3] = m[a * 4 + 3];
      }
      if (!novo) return;
      if (!ligou) {
        ligou = true;
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.alvo.id);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.enable(gl.SCISSOR_TEST);
        gl.enable(gl.POLYGON_OFFSET_FILL);
      }
      const px = Math.round(ox * this.tam), py = Math.round(oy * this.tam), b = 4;
      gl.viewport(px + b, py + b, meia - 2 * b, meia - 2 * b);
      gl.scissor(px, py, meia, meia);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.polygonOffset(1.6, 2);
      planosFrustum(m, c.planos);
      c.planos[4 * 4 + 3] = c.planos[5 * 4 + 3] = 1e6; // pancaking: quem tá atrás do plano da luz também conta
      q.por('VP', m);
      q.por('Luz', i, 0, 0, 0);
      q.enviar(1 + i);
      pinta(i, c.planos, r);
    });
    if (ligou) {
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    this.c.forEach((c, i) => q.por('MSombra', c.m, 0, 0, 0, i * 16));
    q.por('SombraLim', ativa ? this.limites[0] : 0, ativa ? this.limites[1] : 0, ativa ? this.limites[2] : 0, 1 / this.tam);
  }

  amarrar() { amarrar(UNIDADES.tSombra, this.tex); }
  esquecer() { for (const c of this.c) c.centro = null; }
}
