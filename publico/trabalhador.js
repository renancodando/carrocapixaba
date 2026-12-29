// Segura o jogo no aparelho: abre sem internet e não baixa o mesmo quarteirão duas vezes.
// Casca muda a cada versão, mundo só muda quando o mapa muda. Atualizar o jogo não pode custar 60 MB de 4G.
const v = new URL(location).searchParams, CASCA = `casca-${v.get('casca')}`, MUNDO = `mundo-${v.get('mundo')}`, GUARDADO = `guardado-${v.get('mundo')}`;
const LEVE = v.get('leve') === '1', LIMITE = 1400, DADO = /\/(mapa|modelos|tex|ceu)\//;
let postos = 0;

// RNCWEB
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const lista = await fetch('pacote.json', { cache: 'no-store' }).then((r) => r.json()), [casca, mundo] = await Promise.all([caches.open(CASCA), caches.open(MUNDO)]);
  // textura tem versão de celular e de pc: guarda só a que esse aparelho usa
  const minha = (u) => { const irma = u.includes('_leve.') ? u.replace('_leve.', '.') : u.replace(/\.bin$/, '_leve.bin'); return !lista.base.includes(irma) || u.includes('_leve.') === LEVE; };
  await Promise.all([casca.addAll(['./', ...lista.casca]), ...lista.base.filter(minha).map(async (u) => { if (!(await mundo.match(u))) await mundo.add(u); })]);
  await self.skipWaiting();
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (/^(casca|mundo|guardado)-/.test(n) && ![CASCA, MUNDO, GUARDADO].includes(n)) await caches.delete(n);
  await self.clients.claim();
})()));

async function podar(c) {
  const l = await c.keys(), sobra = l.length - LIMITE;
  if (sobra > 0) for (const r of l.filter((q) => q.url.includes('/mapa/b/')).slice(0, sobra)) await c.delete(r);
}

async function doMundo(pedido, e) {
  const tem = await caches.match(pedido, { ignoreSearch: true });
  if (tem) return tem;
  const r = await fetch(pedido);
  if (r.ok && r.status === 200) {
    const copia = r.clone();
    e.waitUntil(caches.open(MUNDO).then(async (c) => { await c.put(pedido, copia); if (++postos % 80 === 0) await podar(c); }).catch(() => {}));
  }
  return r;
}

/** Página: tenta a nova, mas não deixa a pessoa olhando pra parede se o sinal tá ruim. */
async function daCasca(pedido) {
  try {
    const r = await fetch(pedido, { signal: AbortSignal.timeout(3500) });
    if (r.ok) return r;
  } catch { /* sem sinal, vai a guardada */ }
  return (await caches.match('./')) ?? Response.error();
}

self.addEventListener('fetch', (e) => {
  const { request: q } = e, u = new URL(q.url);
  if (q.method !== 'GET' || u.origin !== location.origin || q.headers.has('range')) return;
  if (q.mode === 'navigate') e.respondWith(daCasca(q));
  else if (DADO.test(u.pathname)) e.respondWith(doMundo(q, e));
  else e.respondWith(caches.match(q, { ignoreSearch: true }).then((r) => r ?? fetch(q)));
});
