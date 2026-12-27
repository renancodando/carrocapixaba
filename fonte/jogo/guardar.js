// Litoral inteiro no bolso: baixa todos os blocos pro aparelho. Regência não tem sinal nem pra mandar zap.
const VERSAO = typeof __VERSAO__ === 'undefined' ? null : __VERSAO__;
export const megas = VERSAO?.megas ?? 0;
export const daPraGuardar = () => !!VERSAO && 'caches' in window && 'serviceWorker' in navigator;

export function registrar() {
  if (daPraGuardar()) navigator.serviceWorker.register(`trabalhador.js?casca=${VERSAO.casca}&mundo=${VERSAO.mundo}`).catch(() => {});
}

const abrir = () => caches.open(`guardado-${VERSAO.mundo}`);

export async function jaGuardou() {
  if (!daPraGuardar()) return false;
  try { return !!(await (await abrir()).match('guardado-tudo')); } catch { return false; }
}

/** andou(fração). Se cair no meio, a próxima vez segue de onde parou. */
export async function guardar(andou, sinal) {
  await navigator.storage?.persist?.().catch(() => {});
  const { mundo } = await fetch('pacote.json').then((r) => r.json()), c = await abrir(), tem = new Set((await c.keys()).map((r) => r.url)), falta = mundo.filter((f) => !tem.has(new URL(f, location.href).href));
  let n = mundo.length - falta.length;
  const puxar = async () => {
    for (let f; (f = falta.pop()); ) {
      sinal?.throwIfAborted();
      const r = await fetch(f, { signal: sinal });
      if (!r.ok) throw new Error(`${f}: ${r.status}`);
      await c.put(f, r);
      andou(++n / mundo.length);
    }
  };
  // RNCWEB: 8 de cada vez, mais que isso o celular engasga gravando
  await Promise.all(Array.from({ length: 8 }, puxar));
  await c.put('guardado-tudo', new Response('sim'));
}

export async function soltar() { await caches.delete(`guardado-${VERSAO.mundo}`); }
