// Capim em volta da câmera. Uma chamada só, e a CPU nem fica sabendo onde cada tufo tá.
import { gl, programa, criarMalha, criarTextura, preencher, gerarMips, desenhar } from '../motor/gl.js';
import { sorteador, caixaVisivel } from '../base/matematica.js';

const PEDACOS = 8, ALTAS = 4, VARIAS = 6;
/** Anéis de cada nível: lado da grade, passo (m), quanto a touceira engorda. Perto é tufo por tufo, longe é touceira larga e espalhada: sem o segundo anel o pasto virava campo de golfe aos 20 m. */
const ANEIS = { 420: [[56, 0.92, 1.5]], 700: [[96, 0.46, 1], [88, 1.25, 1.9]], 1100: [[128, 0.38, 1], [120, 1.2, 1.9]], 1600: [[176, 0.36, 1], [160, 1.2, 1.9]] };
const aneis = (nivel) => ANEIS[nivel.alcanceArv] ?? ANEIS[700];
/** O terreno pergunta até onde vai o capim pra escurecer o chão embaixo dele. */
export const alcanceCapim = (nivel) => { const [lado, passo] = aneis(nivel).at(-1); return lado * passo * 0.5; };

/** Quatro touceiras pintadas no canvas. Lâmina por lâmina em triângulo parecia babosa e custava dez vezes mais. */
function pintarTufos() {
  const L = 256, c = document.createElement('canvas'), x = c.getContext('2d'), rnd = sorteador(28);
  c.width = L * VARIAS; c.height = 128;
  const lamina = (v, px, h, tomba, w, luz, chance) => {
    const tx = Math.min(L * (v + 1) - 5, Math.max(L * v + 5, px + tomba)), seca = rnd() < chance, cor = (k) => `rgb(${(seca ? [225, 200, 128] : [150 + rnd() * 34, 190, 74]).map((q) => Math.min(255, q * luz * k)).join()})`, g = x.createLinearGradient(0, 128, 0, 128 - h);
    g.addColorStop(0, cor(0.5)); g.addColorStop(0.45, cor(0.95)); g.addColorStop(1, cor(1.25));
    x.fillStyle = g;
    x.beginPath(); x.moveTo(px - w, 128); x.quadraticCurveTo(px - w * 0.8 + tomba * 0.18, 128 - h * 0.72, tx, 128 - h); x.quadraticCurveTo(px + w * 0.8 + tomba * 0.18, 128 - h * 0.7, px + w, 128); x.fill();
  };
  for (let v = 0; v < ALTAS; v++) for (let i = 0; i < 74; i++) {
    const fundo = i / 74, px = L * (v + 0.5 + (rnd() - 0.5) * 0.72), h = 128 * (0.34 + 0.62 * rnd() ** 0.8) * (0.55 + 0.45 * fundo + (v === 2 ? 0.05 : 0)), tomba = (rnd() - 0.5) * (v === 3 ? 150 : 84), w = 1.3 + rnd() * 1.9;
    lamina(v, px, h, tomba, w, 0.42 + 0.5 * fundo + rnd() * 0.16, 0.16);
  }
  // as duas últimas são grama de jardim: tapete baixinho de ponta a ponta. gramado sem lâmina nenhuma era carpete de escritório
  for (let v = ALTAS; v < VARIAS; v++) for (let i = 0; i < 120; i++) {
    const fundo = i / 120, p = rnd() + rnd() - 1;
    lamina(v, L * (v + 0.5 + 0.46 * p), 128 * (0.2 + 0.76 * rnd() ** 1.25) * (0.66 + 0.34 * fundo) * (1 - 0.45 * p * p), (rnd() - 0.5) * 120, 1.2 + rnd() * 1.7, 0.5 + 0.42 * fundo + rnd() * 0.2, v === ALTAS ? 0.1 : 0.26);
  }
  return c;
}

export default class Grama {
  constructor(mundo, nivel) {
    this.aneis = aneis(nivel).map(([lado, passo, gorda], k, l) => ({ lado, passo, gorda, inicio: k ? l[k - 1][0] * l[k - 1][1] * 0.5 : 0 }));
    this.mundo = mundo;
    this.p = programa('grama', { SOMBRA_LEVE: true, PEDACOS: PEDACOS * PEDACOS, ALTAS: ALTAS.toFixed(1), VARIAS: VARIAS.toFixed(1) });
    this.tex = criarTextura({ larg: 256 * VARIAS, alt: 128, niveis: 5, aniso: 2 });
    preencher(this.tex, pintarTufos());
    gerarMips(this.tex);
    const v = [];
    for (const g of [0, 1.9]) for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) v.push(a, b, g);
    this.malha = criarMalha([{ dados: new Float32Array(v), passo: 12, campos: [[0, 3, gl.FLOAT, 0]] }], null);
    this.n = v.length / 3;
    this.vistos = new Float32Array(PEDACOS * PEDACOS * 2);
  }

  opaco(cam) {
    const s = {}, chao = (this.mundo.chao(cam.pos[0], cam.pos[2], cam.pos[1] + 1, s) ? s.y : 0) - cam.pos[1];
    if (chao < -40) return;
    gl.disable(gl.CULL_FACE);
    this.p.usar().tex('tTufo', this.tex);
    for (const { lado, passo, gorda, inicio } of this.aneis) {
      const t = lado / PEDACOS, m = t * passo;
      let n = 0;
      for (let j = 0; j < PEDACOS; j++) for (let i = 0; i < PEDACOS; i++) {
        const x = (i + 0.5 - PEDACOS / 2) * m, z = (j + 0.5 - PEDACOS / 2) * m;
        if (Math.hypot(Math.abs(x) + m / 2, Math.abs(z) + m / 2) < inicio * 0.5 || !caixaVisivel(cam.planos, x, chao, z, m * 0.5 + 1, 7, m * 0.5 + 1)) continue;
        this.vistos[n++] = i * t; this.vistos[n++] = j * t;
      }
      if (!n) continue;
      this.p.v4('uGrade', lado, passo, lado * passo * 0.5, t).v2('uAnel', inicio, gorda).vs('uPedacos', this.vistos, 2);
      desenhar(this.malha, 0, this.n, t * t * (n / 2));
    }
    gl.enable(gl.CULL_FACE);
  }
}
// RNCWEB
