// Tudo que o jogo baixa passa aqui: começa antes da hora e, se o 4G piscar, insiste em vez de derrubar a abertura.
const vindo = new Map();
export const ultimaChegada = () => chegou;
let chegou = 0; // última vez que QUALQUER coisa desceu

/**
 * 4G ruim não cai, congela: a conexão fica aberta sem chegar nada e a tela de espera virava eternidade.
 * Só corta se a rede toda calou por 9 s. Internet lenta que ainda pinga fica em paz, até meio minuto por arquivo.
 */
async function trazer(url) {
  const corte = new AbortController(), agora = () => performance.now();
  let meu = agora();
  const vigia = setInterval(() => { if (agora() - Math.max(meu, chegou) > 9000 || agora() - meu > 30000) corte.abort(); }, 1000);
  try {
    const r = await fetch(url, { signal: corte.signal });
    if (!r.ok || !r.body) return r;
    const leitor = r.body.getReader(), pedacos = [];
    for (;;) {
      meu = chegou = agora();
      const { done, value } = await leitor.read();
      if (done) break;
      pedacos.push(value);
    }
    return new Response(new Blob(pedacos, { type: r.headers.get('content-type') ?? '' }));
  } finally { clearInterval(vigia); }
}

async function insistir(url, vezes = 4) {
  for (let n = 1; ; n++) {
    let r = null;
    try { r = await trazer(url); } catch (e) { if (n >= vezes) throw new Error(`${url}: ${e.message}`); }
    if (r?.ok) return r;
    if (r && (r.status < 500 || n >= vezes)) throw new Error(`${url}: ${r.status}`);
    await new Promise((ok) => setTimeout(ok, 450 * n));
  }
}

/** Vai precisar já já? Avisa aqui, que começa a descer enquanto a placa de vídeo compila. */
export function adiantar(...urls) {
  for (const u of urls) if (!vindo.has(u)) { const p = insistir(u); p.catch(() => {}); vindo.set(u, p); }
}

// RNCWEB
export function baixar(url) {
  const p = vindo.get(url);
  vindo.delete(url);
  return p ?? insistir(url);
}
export const baixarJson = (url) => baixar(url).then((r) => r.json());
