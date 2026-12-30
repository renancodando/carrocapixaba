// Camada fina em cima do WebGL2: contexto, programa, textura, alvo e malha.
import { blocos, fontesDe } from '../glsl/biblioteca.js';

/** @type {WebGL2RenderingContext} */
export let gl;
export const recursos = { hdr: null, anisotropia: 0, compilaParalelo: null, movel: false, gpu: '' };

export function criarContexto(tela) {
  const ctx = tela.getContext('webgl2', {
    alpha: false, antialias: false, depth: false, stencil: false,
    powerPreference: 'high-performance', preserveDrawingBuffer: false, desynchronized: false,
  });
  if (!ctx) throw new Error('sem-webgl2');
  gl = ctx;
  const flutua = gl.getExtension('EXT_color_buffer_float');
  const meia = flutua || gl.getExtension('EXT_color_buffer_half_float');
  gl.getExtension('OES_texture_float_linear');
  const an = gl.getExtension('EXT_texture_filter_anisotropic');
  recursos.anisotropia = an ? gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 0;
  recursos.compilaParalelo = gl.getExtension('KHR_parallel_shader_compile');
  recursos.movel = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  recursos.gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  recursos.hdr = meia ? 'RGBA16F' : null;
  return gl;
}

/* ---------- programas ---------- */
// sampler2D sem isso é lowp por lei: altura e profundidade em meia precisão tremem no celular e ficam lindas no pc
const CABECALHO = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp sampler2DShadow;\nprecision highp sampler2DArray;\nprecision highp sampler3D;\nprecision highp samplerCube;\n';

function expandir(fonte, vistos = new Set()) {
  return fonte.replace(/^[ \t]*#incluir[ \t]+([\w-]+)[ \t]*$/gm, (_, nome) => {
    if (vistos.has(nome)) return '';
    vistos.add(nome);
    if (!(nome in blocos)) throw new Error(`glsl: bloco "${nome}" não existe`);
    return expandir(blocos[nome], vistos);
  });
}

const fila = [];

export class Programa {
  constructor(nome, vert, frag, defs = {}) {
    this.nome = nome;
    this.locais = new Map();
    const d = Object.entries(defs).filter(([, v]) => v !== false && v != null).map(([k, v]) => `#define ${k} ${v === true ? 1 : v}\n`).join('');
    this.fontes = [CABECALHO + d + expandir(vert), CABECALHO + d + expandir(frag)];
    this.id = gl.createProgram();
    this.sombras = [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].map((t, i) => {
      const s = gl.createShader(t);
      gl.shaderSource(s, this.fontes[i]);
      gl.compileShader(s);
      gl.attachShader(this.id, s);
      return s;
    });
    gl.linkProgram(this.id);
    this.pronto = false;
    this.quente = false;
    this.livre = !!defs.ASSAR; // textura assada uma vez só não pode pular a vez
    fila.push(this);
  }

  /** Só pergunta o status aqui. Consultar logo depois do link trava a thread e joga fora o paralelo do driver. */
  finalizar() {
    if (this.pronto) return;
    if (!gl.getProgramParameter(this.id, gl.LINK_STATUS) && !gl.isContextLost()) {
      const erro = this.sombras.map((s) => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(this.id);
      const n = +(/ERROR: \d+:(\d+)/.exec(erro)?.[1] ?? 0);
      const linhas = this.fontes[/VERTEX/.test(erro) ? 0 : 1].split('\n').slice(Math.max(0, n - 4), n + 2).join('\n');
      throw new Error(`glsl ${this.nome}: ${erro}\n${linhas}`);
    }
    this.sombras.forEach((s) => gl.deleteShader(s));
    const b = gl.getUniformBlockIndex(this.id, 'Quadro');
    if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(this.id, b, 0);
    gl.useProgram(this.id);
    let un = 0;
    const total = gl.getProgramParameter(this.id, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < total; i++) {
      const u = gl.getActiveUniform(this.id, i);
      const l = gl.getUniformLocation(this.id, u.name);
      if (!l) continue;
      const nome = u.name.replace(/\[0\]$/, '');
      this.locais.set(nome, l);
      // unidade de textura fixa por nome. dá pra trocar de programa sem reamarrar metade das coisas
      if (/SAMPLER/.test(NOME_TIPO[u.type] ?? '')) {
        const fixa = UNIDADES[nome];
        const lugar = fixa ?? 11 + un++;
        gl.uniform1i(l, lugar);
        this.locais.set(`@${nome}`, lugar);
      }
    }
    this.pronto = true;
    this.fontes = null;
  }

  usar() {
    if (!this.pronto) this.finalizar();
    if (atual !== this) {
      gl.useProgram(this.id);
      atual = this;
    }
    return this;
  }

  f(n, x) { const l = this.locais.get(n); if (l) gl.uniform1f(l, x); return this; }
  i(n, x) { const l = this.locais.get(n); if (l) gl.uniform1i(l, x); return this; }
  v2(n, x, y) { const l = this.locais.get(n); if (l) gl.uniform2f(l, x, y); return this; }
  v3(n, x, y, z) { const l = this.locais.get(n); if (l) gl.uniform3f(l, x, y, z); return this; }
  v4(n, x, y, z, w) { const l = this.locais.get(n); if (l) gl.uniform4f(l, x, y, z, w); return this; }
  vs(n, a, c = 4) { const l = this.locais.get(n); if (l) gl[`uniform${c}fv`](l, a); return this; }
  m3(n, m) { const l = this.locais.get(n); if (l) gl.uniformMatrix3fv(l, false, m); return this; }
  m4(n, m) { const l = this.locais.get(n); if (l) gl.uniformMatrix4fv(l, false, m); return this; }
  tex(n, t) { const u = this.locais.get(`@${n}`); if (u !== undefined) amarrar(u, t); return this; }
}

/** Programa de um arquivo só. Ex.: programa('terreno', { SOMBRA_LEVE: true }). */
export const programa = (nome, defs) => new Programa(nome, ...fontesDe(nome), defs);

let atual = null;
const NOME_TIPO = {};
for (const k of ['SAMPLER_2D', 'SAMPLER_3D', 'SAMPLER_CUBE', 'SAMPLER_2D_SHADOW', 'SAMPLER_2D_ARRAY', 'SAMPLER_2D_ARRAY_SHADOW', 'UNSIGNED_INT_SAMPLER_2D', 'INT_SAMPLER_2D']) {
  NOME_TIPO[WebGL2RenderingContext[k]] = k;
}
// texturas globais do quadro: ficam amarradas o tempo todo
export const UNIDADES = { tSombra: 0, tAereo: 1, tCeu: 2, tDetalhe: 3, tCor: 4, tNuvemSombra: 5, tLuz: 6, tAnterior: 7, tProfAnterior: 8, tAltura: 9, tPiso: 10 };

export async function compilarTudo(aoAndar) {
  const total = fila.length;
  const ext = recursos.compilaParalelo;
  let t = performance.now();
  while (fila.length) {
    const p = fila[0];
    if (ext && performance.now() - t < 12000 && !gl.getProgramParameter(p.id, ext.COMPLETION_STATUS_KHR)) { // tem driver que nunca responde que acabou
      await new Promise((r) => setTimeout(r, 8));
      continue;
    }
    p.finalizar();
    fila.shift();
    t = performance.now();
    aoAndar?.(1 - fila.length / total);
    await new Promise((r) => setTimeout(r));
  }
  atual = null;
}
export const esquecerPrograma = () => { atual = null; };

/* ---------- texturas ---------- */
const amarradas = [];
export function amarrar(unidade, t) {
  if (amarradas[unidade] === t) return;
  amarradas[unidade] = t;
  gl.activeTexture(gl.TEXTURE0 + unidade);
  gl.bindTexture(t.alvo, t.id);
}
function editar(t) {
  gl.activeTexture(gl.TEXTURE15);
  gl.bindTexture(t.alvo, t.id);
  amarradas[15] = null;
}

const FORMATOS = {
  RGBA8: ['RGBA', 'UNSIGNED_BYTE'], SRGB8_ALPHA8: ['RGBA', 'UNSIGNED_BYTE'], RG8: ['RG', 'UNSIGNED_BYTE'], R8: ['RED', 'UNSIGNED_BYTE'], RGB8: ['RGB', 'UNSIGNED_BYTE'],
  RGBA16F: ['RGBA', 'HALF_FLOAT'], RG16F: ['RG', 'HALF_FLOAT'], R16F: ['RED', 'HALF_FLOAT'], R32F: ['RED', 'FLOAT'], RGBA32F: ['RGBA', 'FLOAT'],
  R11F_G11F_B10F: ['RGB', 'HALF_FLOAT'], DEPTH_COMPONENT24: ['DEPTH_COMPONENT', 'UNSIGNED_INT'], DEPTH_COMPONENT16: ['DEPTH_COMPONENT', 'UNSIGNED_SHORT'],
};

export function criarTextura({ formato = 'RGBA8', larg, alt, prof = 0, tipo = '2D', niveis = 1, filtro = 'linear', borda = 'prende', bordaV, dados = null, comparar = false, aniso = 0 }) {
  const alvo = tipo === '3D' ? gl.TEXTURE_3D : tipo === 'lista' ? gl.TEXTURE_2D_ARRAY : tipo === 'cubo' ? gl.TEXTURE_CUBE_MAP : gl.TEXTURE_2D;
  const t = { id: gl.createTexture(), alvo, larg, alt, prof, formato, niveis: niveis === 'todos' ? 1 + Math.floor(Math.log2(Math.max(larg, alt))) : niveis };
  editar(t);
  const [f, tp] = FORMATOS[formato];
  t.f = gl[f];
  t.tp = gl[tp];
  if (prof) gl.texStorage3D(alvo, t.niveis, gl[formato], larg, alt, prof);
  else gl.texStorage2D(alvo, t.niveis, gl[formato], larg, alt);
  const b = { prende: gl.CLAMP_TO_EDGE, repete: gl.REPEAT, espelha: gl.MIRRORED_REPEAT };
  const mip = t.niveis > 1;
  gl.texParameteri(alvo, gl.TEXTURE_MIN_FILTER, filtro === 'ponto' ? (mip ? gl.NEAREST_MIPMAP_NEAREST : gl.NEAREST) : mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(alvo, gl.TEXTURE_MAG_FILTER, filtro === 'ponto' ? gl.NEAREST : gl.LINEAR);
  gl.texParameteri(alvo, gl.TEXTURE_WRAP_S, b[borda]);
  gl.texParameteri(alvo, gl.TEXTURE_WRAP_T, b[bordaV ?? borda]);
  if (tipo === '3D') gl.texParameteri(alvo, gl.TEXTURE_WRAP_R, b[borda]);
  if (comparar) {
    gl.texParameteri(alvo, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(alvo, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  }
  if (aniso && recursos.anisotropia > 1) gl.texParameterf(alvo, 0x84fe, Math.min(aniso, recursos.anisotropia));
  if (dados) preencher(t, dados);
  return t;
}

export function preencher(t, dados, camada = 0) {
  editar(t);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const img = !ArrayBuffer.isView(dados);
  if (t.prof) {
    if (img) gl.texSubImage3D(t.alvo, 0, 0, 0, camada, t.larg, t.alt, 1, t.f, t.tp, dados);
    else gl.texSubImage3D(t.alvo, 0, 0, 0, camada, t.larg, t.alt, 1, t.f, t.tp, dados);
  } else if (img) gl.texSubImage2D(t.alvo, 0, 0, 0, t.f, t.tp, dados);
  else gl.texSubImage2D(t.alvo, 0, 0, 0, t.larg, t.alt, t.f, t.tp, dados);
  return t;
}

/** Pedaço de um nível: é assim que o bloco entra no atlas sem refazer o resto. */
export function recortar(t, nivel, x, y, l, a, dados, tipo = t.tp) {
  editar(t);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texSubImage2D(t.alvo, nivel, x, y, l, a, t.f, tipo, dados);
}

export function gerarMips(t) {
  editar(t);
  gl.generateMipmap(t.alvo);
}

export function apagarTextura(t) {
  if (!t) return;
  for (let i = 0; i < amarradas.length; i++) if (amarradas[i] === t) amarradas[i] = null;
  gl.deleteTexture(t.id);
}

/* ---------- alvos de desenho ---------- */
export function criarAlvo({ cor = [], prof = null, camada = 0, nivel = 0, face = -1 }) {
  const a = { id: gl.createFramebuffer(), cor, prof, larg: 0, alt: 0 };
  gl.bindFramebuffer(gl.FRAMEBUFFER, a.id);
  const poe = (ponto_, t) => {
    if (t.prof) gl.framebufferTextureLayer(gl.FRAMEBUFFER, ponto_, t.id, nivel, camada);
    else gl.framebufferTexture2D(gl.FRAMEBUFFER, ponto_, face >= 0 ? gl.TEXTURE_CUBE_MAP_POSITIVE_X + face : gl.TEXTURE_2D, t.id, nivel);
    a.larg = Math.max(1, t.larg >> nivel);
    a.alt = Math.max(1, t.alt >> nivel);
  };
  cor.forEach((t, i) => poe(gl.COLOR_ATTACHMENT0 + i, t));
  if (prof?.rb) {
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, prof.rb);
  } else if (prof) poe(gl.DEPTH_ATTACHMENT, prof);
  if (cor.length) gl.drawBuffers(cor.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
  else { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
  return a;
}

export function usarAlvo(a, x = 0, y = 0, l, h) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, a ? a.id : null);
  gl.viewport(x, y, l ?? (a ? a.larg : gl.drawingBufferWidth), h ?? (a ? a.alt : gl.drawingBufferHeight));
}
export function apagarAlvo(a) { if (a) gl.deleteFramebuffer(a.id); }

/** Tela cheia com um triângulo só, sem buffer. */
let vaoVazio = null;
export function telaCheia() {
  vaoVazio ??= gl.createVertexArray();
  gl.bindVertexArray(vaoVazio);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

/** Textura que a própria placa pinta, uma vez só. O programa compila junto com os outros e quem é dono chama `pintar()` no primeiro quadro. */
export function assar(nome, opcoes) {
  const t = criarTextura({ larg: 512, alt: 512, niveis: 'todos', borda: 'repete', ...opcoes });
  let p = programa(nome);
  t.pintar = () => {
    if (!p) return;
    const alvo = criarAlvo({ cor: [t] });
    for (const q of [gl.DEPTH_TEST, gl.BLEND, gl.CULL_FACE]) gl.disable(q);
    usarAlvo(alvo);
    p.usar();
    p = null;
    telaCheia();
    gerarMips(t);
    apagarAlvo(alvo);
  };
  return t;
}

/* ---------- malhas ---------- */
const TIPO_GL = new Map([[Float32Array, 5126], [Uint8Array, 5121], [Int8Array, 5120], [Uint16Array, 5123], [Int16Array, 5122], [Uint32Array, 5125], [Int32Array, 5124]]);

/**
 * @param {{dados: ArrayBufferView|ArrayBuffer, passo: number, campos: [number, number, number, number, boolean?, number?, boolean?][]}[]} fluxos
 *  campo: [local, componentes, tipoGL, deslocamento, normaliza, divisor, inteiro]
 */
export function criarMalha(fluxos, indices = null, modo = 4) {
  const m = { vao: gl.createVertexArray(), bufs: [], modo, n: 0, tipoIdx: 0, bytes: 0 };
  gl.bindVertexArray(m.vao);
  for (const f of fluxos) {
    const b = f.buffer ?? gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    if (!f.buffer) {
      gl.bufferData(gl.ARRAY_BUFFER, f.dados, f.uso ?? gl.STATIC_DRAW);
      m.bufs.push(b);
      m.bytes += f.dados.byteLength ?? f.dados;
    }
    for (const [local, n, tp, off, norm = false, div = 0, inteiro = false] of f.campos) {
      gl.enableVertexAttribArray(local);
      if (inteiro) gl.vertexAttribIPointer(local, n, tp, f.passo, off);
      else gl.vertexAttribPointer(local, n, tp, norm, f.passo, off);
      if (div) gl.vertexAttribDivisor(local, div);
    }
  }
  if (indices) {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    m.bufs.push(b);
    m.bytes += indices.byteLength;
    m.n = indices.length;
    m.tipoIdx = TIPO_GL.get(indices.constructor);
    m.tamIdx = indices.BYTES_PER_ELEMENT;
  }
  gl.bindVertexArray(null);
  return m;
}

/** Msm coisa que criarMalha, só que manda os bytes em fatias. 8 MB de uma vez é engasgo na certa. */
export function* malhaAosPoucos(fluxos, indices, modo) {
  const FATIA = 1 << 19, vazios = fluxos.map((f) => (f.buffer ? f : { ...f, dados: f.dados.byteLength }));
  const m = criarMalha(vazios, null, modo);
  let b = 0;
  for (const f of fluxos) {
    if (f.buffer) continue;
    const u = new Uint8Array(f.dados.buffer ?? f.dados), alvo = m.bufs[b++];
    for (let o = 0; o < u.length; o += FATIA) {
      gl.bindBuffer(gl.ARRAY_BUFFER, alvo);
      gl.bufferSubData(gl.ARRAY_BUFFER, o, u, o, Math.min(FATIA, u.length - o));
      yield;
    }
  }
  const ib = gl.createBuffer(), u = new Uint8Array(indices.buffer, indices.byteOffset, indices.byteLength);
  gl.bindVertexArray(m.vao);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, u.length, gl.STATIC_DRAW);
  for (let o = 0; o < u.length; o += FATIA) {
    gl.bindVertexArray(m.vao);
    gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, o, u, o, Math.min(FATIA, u.length - o));
    gl.bindVertexArray(null);
    yield;
  }
  gl.bindVertexArray(null);
  m.bufs.push(ib);
  m.bytes += u.length;
  m.n = indices.length;
  m.tipoIdx = TIPO_GL.get(indices.constructor);
  m.tamIdx = indices.BYTES_PER_ELEMENT;
  return m;
}

export const contagem = { chamadas: 0, tris: 0 };
// A placa só monta o programa de verdade no primeiro desenho dele. Com a cidade inteira estreando no msm quadro o menu nascia congelado.
// cabe: quantas estreias o quadro aguenta. so: ensaio da abertura, em que só desenha quem ainda tá frio
export const estreia = { cabe: Infinity, so: false };
export function desenhar(m, ini = 0, n = m.n, inst = 0) {
  if (!n) return;
  if (!atual?.livre) {
    if (atual?.quente) { if (estreia.so) return; } else if (estreia.cabe < 1) return;
    else { estreia.cabe--; if (atual) atual.quente = true; }
  }
  gl.bindVertexArray(m.vao);
  contagem.chamadas++;
  contagem.tris += (n / 3) * (inst || 1);
  if (m.tipoIdx) {
    if (inst) gl.drawElementsInstanced(m.modo, n, m.tipoIdx, ini * m.tamIdx, inst);
    else gl.drawElements(m.modo, n, m.tipoIdx, ini * m.tamIdx);
  } else if (inst) gl.drawArraysInstanced(m.modo, ini, n, inst);
  else gl.drawArrays(m.modo, ini, n);
}
export function apagarMalha(m) {
  if (!m) return;
  gl.deleteVertexArray(m.vao);
  m.bufs.forEach((b) => gl.deleteBuffer(b));
}

/** Estado novo depois de perder o contexto (o Safari adora fazer isso qdo a aba volta do segundo plano). */
export function zerarEstado() {
  atual = null;
  amarradas.length = 0;
  vaoVazio = null;
}
// RNCWEB
