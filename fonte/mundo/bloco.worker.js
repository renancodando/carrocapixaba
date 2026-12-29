// Tira o serviço pesado da thread principal: baixa, abre e monta o bloco. RNCWEB
import { baixarBloco, alturas, baixarGz, relevoLonge, vias } from './formato.js';
import { baixarJson } from '../base/baixar.js';
import { Grade } from './grade.js';
import { esticar } from './interdicao.js';
import { montar } from './montar.js';
import { esculpir, inventar, VOLTA } from './anel.js';

let base = '', limite = 8, existe = new Set(), longe = null;
const guardados = new Map(), regioes = new Map(), inventados = new Map();

/** Região de 16 km do relevo de longe. Quem pede quase sempre é o mar aberto, então a lista do que existe vem antes. */
function regiao(tx, ty) {
  const k = `${tx}_${ty}`;
  if (!regioes.has(k)) regioes.set(k, (longe ??= baixarJson(`${base}mapa/longe/regioes.json`).then((l) => new Set(l))).then((tem) => (tem.has(k) ? baixarGz(`${base}mapa/longe/${k}.bin`) : null)).then((u) => { if (!u) return null; const { z, c } = relevoLonge(u); return { c, ...esculpir((i) => z[i], (i) => c[i]) }; }).catch((e) => { regioes.delete(k); longe = null; throw e; }));
  return regioes.get(k);
}

/** Passou do último bloco: inventa. Guarda a promessa, que os vizinhos vão pedir o msm. */
function criar(x, y) {
  const k = `${x}_${y}`;
  if (!VOLTA.some(([i, j]) => existe.has(`${x + i}_${y + j}`))) return Promise.resolve(null);
  if (!inventados.has(k)) {
    inventados.set(k, regiao(Math.floor(x / 16), Math.floor(y / 16)).then(async (r) => r && inventar(x, y, r, limite, await Promise.all(VOLTA.map(([i, j]) => (existe.has(`${x + i}_${y + j}`) ? pegar(x + i, y + j) : null))))).catch((e) => { inventados.delete(k); throw e; }));
    if (inventados.size > 24) inventados.delete(inventados.keys().next().value);
  }
  return inventados.get(k);
}

function pegar(x, y) {
  const k = `${x}_${y}`;
  if (!existe.has(k)) return criar(x, y);
  let g = guardados.get(k);
  if (g) { guardados.delete(k); guardados.set(k, g); return g; }
  g = baixarBloco(base, x, y).then((b) => ({ ...b, alt: alturas(b.s) })).catch((e) => { guardados.delete(k); throw e; });
  guardados.set(k, g);
  if (guardados.size > 42) guardados.delete(guardados.keys().next().value);
  return g;
}

/** Na beirada do mapa as estradas cortadas esticam pelo anel antes de montar. Não dá pra morar no pegar: o anel pede este bloco aqui e um ficava esperando o outro. */
async function inteiro(x, y) {
  const b = await pegar(x, y), mapeado = (i, j) => existe.has(`${x + i}_${y + j}`);
  if (!b || b.inventado || VOLTA.every(([i, j]) => mapeado(i, j))) return b;
  return (b.esticando ??= (async () => {
    const real = (u, w) => mapeado(Math.floor(u / 1024), -Math.floor(w / 1024)), vs = (b.vias ??= vias(b));
    if (vs.every((v) => real(v.p[0], v.p[1]) && real(v.p.at(-2), v.p.at(-1)))) return b;
    const viz = new Map(await Promise.all([[0, 0], ...VOLTA].map(async ([i, j]) => [`${i}_${j}`, await pegar(x + i, y + j).catch(() => null)])));
    const outras = (no, v) => [...viz].flatMap(([k, n]) => { const [i, j] = k.split('_'); return n ? (n.vias ??= vias(n)).filter((w) => !w.extra && w !== v && (w.a === no || w.b === no)).map((w) => ({ ...w, p: w.p.map((q, e) => q + (e & 1 ? -j : +i) * 1024) })) : []; });
    esticar(vs, new Grade((i, j) => viz.get(`${i}_${j}`)?.alt), real, outras);
    return b;
  })());
}

let papel = null;
async function revelar(webp) {
  const img = await createImageBitmap(new Blob([webp.slice()], { type: 'image/webp' }), { colorSpaceConversion: 'none' });
  papel ??= new OffscreenCanvas(256, 256).getContext('2d', { willReadFrequently: true });
  papel.drawImage(img, 0, 0);
  img.close();
  return papel.getImageData(0, 0, 256, 256).data;
}

/** Bloco inventado não tem foto: a cor da beirada do vizinho escorre uns 90 m pra dentro e some. */
async function emendar(cor, viz) {
  for (const { dx, dy, cor: webp } of viz) {
    const f = await revelar(webp);
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
      const d = dx ? (dx < 0 ? i : 255 - i) : dy > 0 ? j : 255 - j;
      if (d > 23) continue;
      const o = (j * 256 + i) * 4, q = ((dy ? (dy > 0 ? 255 - d : d) : j) * 256 + (dx ? (dx < 0 ? 255 - d : d) : i)) * 4, k = 1 - d / 24;
      for (let c = 0; c < 3; c++) cor[o + c] += (f[q + c] - cor[o + c]) * k * k;
    }
  }
  return cor;
}

/** Cor da ortofoto + sombra ambiente no alfa, já com todos os mips. O atlas é um só, não dá pra pedir pra placa refazer tudo a cada bloco. */
async function pintar(foto, ceu, viz) {
  let p = viz ? await emendar(foto.slice(), viz) : await revelar(foto), l = 256;
  for (let i = 0; i < 65536; i++) p[i * 4 + 3] = ceu[i];
  const mips = [new Uint8Array(p.buffer)];
  while (l > 1) {
    const m = l >> 1, q = new Uint8Array(m * m * 4), a = mips[mips.length - 1];
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) for (let c = 0; c < 4; c++) { const o = (j * 2 * l + i * 2) * 4 + c; q[(j * m + i) * 4 + c] = (a[o] + a[o + 4] + a[o + l * 4] + a[o + l * 4 + 4] + 2) >> 2; }
    mips.push(q);
    l = m;
  }
  return mips;
}

const listar = (o, l = [], vistos = new Set()) => {
  if (o instanceof ArrayBuffer) { if (!vistos.has(o)) { vistos.add(o); l.push(o); } } else if (ArrayBuffer.isView(o)) listar(o.buffer, l, vistos);
  else if (o && typeof o === 'object') for (const v of Object.values(o)) if (v && typeof v === 'object') listar(v, l, vistos);
  return l;
};

self.onmessage = async ({ data: m }) => {
  if (m.tipo === 'inicio') {
    base = m.base;
    existe = new Set(m.blocos);
    limite = 8 / m.longe;
    return;
  }
  try {
    const t = performance.now();
    if (!(await pegar(m.bx, m.by))) { self.postMessage({ id: m.id, nada: true }); return; }
    const r = await montar(m.bx, m.by, inteiro, pintar);
    r.ms = performance.now() - t;
    self.postMessage({ id: m.id, r }, listar(r));
  } catch (e) {
    self.postMessage({ id: m.id, erro: String(e?.stack ?? e) });
  }
};
