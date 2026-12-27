// Tira o serviço pesado da thread principal: baixa, abre e monta o bloco. RNCWEB
import { baixarBloco, alturas } from './formato.js';
import { montar } from './montar.js';

let base = '', existe = new Set();
const guardados = new Map();

function pegar(x, y) {
  const k = `${x}_${y}`;
  if (!existe.has(k)) return Promise.resolve(null);
  let g = guardados.get(k);
  if (g) { guardados.delete(k); guardados.set(k, g); return g; }
  g = baixarBloco(base, x, y).then((b) => ({ ...b, alt: alturas(b.s) })).catch((e) => { guardados.delete(k); throw e; });
  guardados.set(k, g);
  if (guardados.size > 42) guardados.delete(guardados.keys().next().value);
  return g;
}

let papel = null;
/** Cor da ortofoto + sombra ambiente no alfa, já com todos os mips. O atlas é um só, não dá pra pedir pra placa refazer tudo a cada bloco. */
async function pintar(webp, ceu) {
  const img = await createImageBitmap(new Blob([webp.slice()], { type: 'image/webp' }), { colorSpaceConversion: 'none' });
  papel ??= new OffscreenCanvas(256, 256).getContext('2d', { willReadFrequently: true });
  papel.drawImage(img, 0, 0);
  img.close();
  let p = papel.getImageData(0, 0, 256, 256).data, l = 256;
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
    return;
  }
  try {
    const t = performance.now(), r = await montar(m.bx, m.by, pegar, pintar);
    r.ms = performance.now() - t;
    self.postMessage({ id: m.id, r }, listar(r));
  } catch (e) {
    self.postMessage({ id: m.id, erro: String(e?.stack ?? e) });
  }
};
