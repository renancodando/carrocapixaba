// Baixa o carro e monta os buffers. Cada malha tem um buffer de instâncias: 40 Fuscas = 1 chamada. RNCWEB
import { gl } from '../motor/gl.js';
import { abrirPacote } from '../mundo/materiais.js';

export const PASSO = 48; // posição+escala, quatérnio, tinta, tinta2, luzes, mais

/** Monte de instâncias que cresce sozinho. */
export class Pilha {
  constructor(cabe = 16) { this.dim(cabe); this.n = 0; }

  dim(cabe) {
    const velho = this.u8, b = new ArrayBuffer(cabe * PASSO);
    this.f = new Float32Array(b);
    this.u8 = new Uint8Array(b);
    if (velho) this.u8.set(velho);
    this.cabe = cabe;
  }

  por(x, y, z, esc, q, tinta, luz, mais) {
    if (this.n === this.cabe) this.dim(this.cabe * 2);
    const o = this.n++ * 12, f = this.f, u = this.u8, b = o * 4 + 32;
    f[o] = x; f[o + 1] = y; f[o + 2] = z; f[o + 3] = esc;
    f[o + 4] = q[0]; f[o + 5] = q[1]; f[o + 6] = q[2]; f[o + 7] = q[3];
    for (let i = 0; i < 8; i++) u[b + i] = tinta[i];
    for (let i = 0; i < 4; i++) { u[b + 8 + i] = luz[i]; u[b + 12 + i] = mais[i]; }
  }
}

function vaoDe(v, i, inst) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, v);
  for (const [l, n, t, o, nor] of [[0, 3, gl.SHORT, 0], [1, 2, gl.UNSIGNED_BYTE, 6], [2, 4, gl.INT_2_10_10_10_REV, 8, true], [4, 4, gl.UNSIGNED_BYTE, 12, true]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, t, !!nor, 16, o); }
  gl.bindBuffer(gl.ARRAY_BUFFER, inst);
  for (const [l, t, o] of [[5, gl.FLOAT, 0], [6, gl.FLOAT, 16], [7, gl.UNSIGNED_BYTE, 32], [8, gl.UNSIGNED_BYTE, 36], [9, gl.UNSIGNED_BYTE, 40], [10, gl.UNSIGNED_BYTE, 44]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, t, t !== gl.FLOAT, PASSO, o); gl.vertexAttribDivisor(l, 1); }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i);
  gl.bindVertexArray(null);
  return vao;
}

function montar(pac, nome, meta) {
  const [, ni, opaco] = meta.malhas[nome], [v, i] = [gl.createBuffer(), gl.createBuffer()];
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, v);
  gl.bufferData(gl.ARRAY_BUFFER, pac[`${nome}v`].bytes, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, pac[`${nome}i`].bytes, gl.STATIC_DRAW);
  return { ...instancia(v, i), v, i, n: ni, opaco, esc: nome[0] === 'r' ? 1 : meta.esc, tipoIdx: gl.UNSIGNED_SHORT, tamIdx: 2, modo: gl.TRIANGLES };
}
function instancia(v, i) {
  const inst = gl.createBuffer();
  return { inst, vao: vaoDe(v, i, inst), pilha: new Pilha() };
}
/** Msm geometria, outro monte de instâncias (o carro do jogador e a sombra têm o deles). */
export const dividir = (m) => ({ ...m, ...instancia(m.v, m.i) });

export function subirPilha(m) {
  if (!m.pilha.n) return;
  gl.bindBuffer(gl.ARRAY_BUFFER, m.inst);
  gl.bufferData(gl.ARRAY_BUFFER, m.pilha.u8.subarray(0, m.pilha.n * PASSO), gl.DYNAMIC_DRAW);
}

export class Garagem {
  constructor(base = '', leve = false) {
    this.base = base;
    this.leve = leve;
    this.m = new Map();
    this.indo = new Map();
  }

  async baixar(id, arq, nomes) {
    const pac = await abrirPacote(`${this.base}modelos/carros/${arq}.bin`), meta = JSON.parse(new TextDecoder().decode(pac.meta.bytes));
    const g = this.m.get(id) ?? { id, meta };
    for (const n of nomes) g[n] = montar(pac, n, meta);
    if (g.c1 && !g.s1) { g.s1 = dividir(this.leve ? g.c2 : g.c1); g.sr = dividir(g.r1); g.s2 = dividir(this.leve ? g.c3 : g.c2); g.s3 = dividir(g.c3); }
    this.m.set(id, g);
    return g;
  }

  umaVez(ch, fn) {
    if (!this.indo.has(ch)) this.indo.set(ch, fn().catch((e) => { this.indo.delete(ch); throw e; }));
    return this.indo.get(ch);
  }

  rua(id) { return this.umaVez(`${id}_rua`, () => this.baixar(id, `${id}_rua`, ['c1', 'r1', 'c2', 'c3'])); }

  async completo(id) {
    await this.rua(id);
    return this.umaVez(id, () => this.baixar(id, id, ['c0', 'r0']));
  }

  /** A cabine só baixa qdo alguém senta no banco. */
  async sentar(id) {
    await this.rua(id);
    return this.umaVez(`${id}_dentro`, async () => {
      const pac = await abrirPacote(`${this.base}modelos/carros/${id}_dentro${this.leve ? '_leve' : ''}.bin`), meta = JSON.parse(new TextDecoder().decode(pac.meta.bytes));
      return (this.m.get(id).dentro = { meta, m: montar(pac, this.leve ? 'd1' : 'd0', meta) });
    });
  }

  pega(id) { return this.m.get(id); }
}
