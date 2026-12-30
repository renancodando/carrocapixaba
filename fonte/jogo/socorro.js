// Abertura que morreu no meio deixa rastro: a próxima entra um degrau mais leve, em vez de morrer de novo no msm lugar.
import { NIVEIS } from '../motor/qualidade.js';
import { ultimaChegada } from '../base/baixar.js';

const CHAVE = 'fuga028.abertura', ORDEM = Object.keys(NIVEIS), DEMAIS = 40;
const ler = () => { try { return JSON.parse(localStorage.getItem(CHAVE)) ?? {}; } catch { return {}; } };
const gravar = (d) => { try { localStorage.setItem(CHAVE, JSON.stringify(d)); } catch { /* sem memória não tem socorro, mas abre igual */ } };

let d = {}, parado = 0, relogio = null;

/** Devolve o nível que esse aparelho aguenta. Mudou a escolha nos ajustes? Esquece o tombo. */
export function escolher(pedido, nivel) {
  const antes = ler();
  d = antes.pedido === pedido ? antes : { pedido };
  if (d.abrindo) d.teto = ORDEM[Math.max(0, ORDEM.indexOf(d.abrindo) - 1)];
  const usa = d.teto && ORDEM.indexOf(d.teto) < ORDEM.indexOf(nivel) ? d.teto : nivel;
  d.abrindo = d.usando = usa;
  gravar(d);
  return usa;
}

export const noFundo = () => d.usando === ORDEM[0];
/** RNCWEB: qualquer avanço da abertura passa aqui */
export const vivo = () => { parado = 0; };
export function abriu() { clearInterval(relogio); relogio = null; d.abrindo = null; gravar(d); }
/** Desce um degrau na próxima abertura. */
export function caiu() { clearInterval(relogio); relogio = null; d.abrindo = d.usando; gravar(d); }

/** Conta batidas e não relógio: aba escondida ou linha travada não vale como parada. */
export function vigiar(aoTravar) {
  relogio = setInterval(() => { if (performance.now() - ultimaChegada() < 1500) vivo(); if (!document.hidden && ++parado > DEMAIS) { clearInterval(relogio); aoTravar(); } }, 1000);
  // fechou ou trocou de app por vontade própria não é tombo
  const marcar = (sim) => { if (relogio) { d.abrindo = sim ? d.usando : null; gravar(d); } };
  addEventListener('pagehide', () => { if (parado < 15) marcar(false); });
  document.addEventListener('visibilitychange', () => marcar(!document.hidden));
}
