// Litoral inteiro no bolso: baixa todos os blocos pro aparelho. Regência não tem sinal nem pra mandar zap.
const VERSAO = typeof __VERSAO__ === 'undefined' ? null : __VERSAO__;
export const megas = VERSAO?.megas ?? 0;
export const daPraGuardar = () => !!VERSAO && 'caches' in window && 'serviceWorker' in navigator;

export function registrar(leve) {
  if (daPraGuardar()) navigator.serviceWorker.register(`trabalhador.js?casca=${VERSAO.casca}&mundo=${VERSAO.mundo}&leve=${leve ? 1 : 0}`).catch(() => {});
}

/** Código novo lendo arquivo velho é tela de erro pra sempre. Some com o que é de outra versão ANTES de pedir qualquer coisa. */
export async function conferir() {
  if (!daPraGuardar()) return;
  // Safari às vezes esquece de responder o cache, e a abertura ficava esperando pra sempre
  const nomes = await Promise.race([caches.keys(), new Promise((r) => setTimeout(r, 2500, []))]), velhos = nomes.filter((n) => /^(mundo|guardado)-/.test(n) && !n.endsWith(`-${VERSAO.mundo}`));
  await Promise.race([Promise.all(velhos.map((n) => caches.delete(n))), new Promise((r) => setTimeout(r, 2500))]);
}

/** Zera tudo que tá guardado e diz se vale recarregar. Sem internet não mexe em nada: apagar aí era perder o jogo. */
export async function recomecar() {
  try {
    if (!VERSAO || sessionStorage.getItem('recomecou') > Date.now() - 60000) return false;
    if (!(await fetch(`pacote.json?${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(6000) })).ok) return false;
    sessionStorage.setItem('recomecou', Date.now());
    await Promise.all(((await navigator.serviceWorker?.getRegistrations()) ?? []).map((r) => r.unregister()));
    if ('caches' in window) await Promise.all((await caches.keys()).map((n) => caches.delete(n)));
    return true;
  } catch { return false; }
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
