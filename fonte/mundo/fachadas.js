// Sacada, beiral, toldo e ar-condicionado de verdade em volta da câmera. De longe quem faz esse papel é o desenho da parede.
import { gl, programa, criarMalha, desenhar } from '../motor/gl.js';
import { MIUDO } from './malha_predios.js';

const N = MIUDO.n, ANDA = 10;
// 0 pintura, 1 vidro, 2 alumínio, 3 lona, 4 ar-condicionado, 5 forro
const face = (l, a, b, c, d, n, mat) => { const k = l.v.length / 7; for (const p of [a, b, c, d]) l.v.push(...p, ...n, mat); l.i.push(k, k + 1, k + 2, k, k + 2, k + 3); };

/** Caixa aberta atrás: frente, lados, fundo e tampa. x em fração da largura, y em metros, z em fração da profundidade. */
function caixa(l, y0, y1, mat, { x = 0.5, z0 = 0, z1 = 1, baixo = mat, cima = mat, lados = true } = {}) {
  const A = [-x, y0, z1], B = [x, y0, z1], C = [x, y1, z1], D = [-x, y1, z1], a = [-x, y0, z0], b = [x, y0, z0], c = [x, y1, z0], d = [-x, y1, z0];
  face(l, A, B, C, D, [0, 0, 1], mat);
  if (lados) { face(l, B, b, c, C, [1, 0, 0], mat); face(l, a, A, D, d, [-1, 0, 0], mat); }
  if (baixo !== null) face(l, a, b, B, A, [0, -1, 0], baixo);
  if (cima !== null) face(l, D, C, c, d, [0, 1, 0], cima);
}

function moldes() {
  const l = Array.from({ length: 5 }, () => ({ v: [], i: [] })), [vidro, alv, ar, toldo, beiral] = l;
  caixa(vidro, -0.19, 0, 0);
  caixa(vidro, 0.05, 1.04, 1, { x: 0.492, z1: 0.96, baixo: null, cima: null });
  caixa(vidro, 1.04, 1.1, 2, { x: 0.496, z0: 0.9, z1: 0.98 });
  caixa(alv, -0.19, 1.02, 0, { cima: null });
  face(alv, [-0.5, 1.02, 1], [0.5, 1.02, 1], [0.5, 1.02, 0.88], [-0.5, 1.02, 0.88], [0, 1, 0], 2);
  caixa(ar, 0, 0.58, 4);
  face(toldo, [-0.5, -0.5, 1], [0.5, -0.5, 1], [0.5, 0, 0], [-0.5, 0, 0], [0, 0.88, 0.47], 3);
  face(toldo, [-0.5, -0.72, 1], [0.5, -0.72, 1], [0.5, -0.5, 1], [-0.5, -0.5, 1], [0, 0, 1], 3);
  caixa(beiral, -0.18, -0.015, 0, { z0: -1, z1: 0, baixo: 5, cima: null });
  return l;
}

export default class Fachadas {
  constructor(mundo, nivel) {
    Object.assign(this, { mundo, raio: nivel.fachada });
    this.p = { cor: programa('fachadas', { SSR: nivel.ssr, CONTATO: nivel.contato || false, SOMBRA_LEVE: true }), sombra: programa('fachadas', { PASSE_SOMBRA: true }) };
    this.tipos = moldes().map(({ v, i }) => {
      const inst = gl.createBuffer();
      return Object.assign(criarMalha([{ dados: new Float32Array(v), passo: 28, campos: [[0, 3, gl.FLOAT, 0], [1, 3, gl.FLOAT, 12], [2, 1, gl.FLOAT, 24]] }, { buffer: inst, passo: 32, campos: [[3, 4, gl.FLOAT, 0, false, 1], [4, 4, gl.FLOAT, 16, false, 1]] }], new Uint16Array(i)), { inst, qtd: 0, perto: 0 });
    });
    this.base = null;
  }

  entrou() { this.base = null; }
  saiu() { this.base = null; }

  /** Refaz a lista a cada tanto andado. O que tá mais perto vai na frente: a sombra só usa esse começo. */
  quadro(cam) {
    const p = cam.pos;
    if (this.base && Math.hypot(p[0] - this.base[0], p[2] - this.base[2]) < ANDA) return;
    this.base = [...p];
    const R = this.raio + ANDA, l = this.tipos.map(() => [[], []]);
    for (const b of this.mundo.blocos.values()) {
      const x = p[0] - b.ox, z = p[2] - b.oz, a = b.miudos;
      if (!a?.length || x < -R || z < -R || x > 1024 + R || z > 1024 + R) continue;
      for (let i = 0; i < a.length; i += N) {
        const dx = a[i] - x, dz = a[i + 2] - z, d = dx * dx + dz * dz;
        if (d < R * R) l[a[i + 6]][d < 10000 ? 0 : 1].push(dx, a[i + 1] - p[1], dz, a[i + 3], a[i + 4], a[i + 5], a[i + 7], a[i + 8]);
      }
    }
    l.forEach(([a, b], i) => {
      const t = this.tipos[i];
      t.perto = a.length / 8;
      t.qtd = t.perto + b.length / 8;
      if (!t.qtd) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, t.inst);
      gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from(a.concat(b)), gl.DYNAMIC_DRAW);
    });
  }

  todos(p, cam, qual) {
    p.v4('uBase', this.base[0] - cam.pos[0], this.base[1] - cam.pos[1], this.base[2] - cam.pos[2], this.raio);
    gl.disable(gl.CULL_FACE);
    for (const t of this.tipos) if (t[qual]) desenhar(t, 0, t.n, t[qual]);
    gl.enable(gl.CULL_FACE);
  }

  sombra(cam, c) { if (this.base && c < 2) this.todos(this.p.sombra.usar(), cam, 'perto'); }
  opaco(cam) { if (this.base) this.todos(this.p.cor.usar(), cam, 'qtd'); }
}
// RNCWEB
