// O mínimo de DOM que o jogo precisa. React aqui seria 40 KB pra trocar três textos. RNCWEB
const NS = 'http://www.w3.org/2000/svg';

/** el('div.placa.verde', { onclick, texto, ...atributos }, ...filhos) */
export function el(quem, props = {}, ...filhos) {
  const [nome, ...classes] = quem.split('.'), e = document.createElement(nome || 'div');
  if (classes.length) e.className = classes.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'texto') e.textContent = v;
    else if (k === 'svg') e.innerHTML = v;
    else if (k === 'estilo') for (const [p, q] of Object.entries(v)) e.style.setProperty(p, q);
    else if (k in e && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...filhos.flat().filter((f) => f != null && f !== false));
  return e;
}

export function svg(quem, props = {}, ...filhos) {
  const e = document.createElementNS(NS, quem);
  for (const [k, v] of Object.entries(props)) e.setAttribute(k, v);
  e.append(...filhos.filter(Boolean));
  return e;
}

/** Troca o texto só qdo mudou de verdade: mexer no DOM todo quadro é pedir engasgo em celular fraco. */
export function por(e, texto) { if (e.dito !== texto) { e.dito = texto; e.textContent = texto; } }
export function ver(e, sim) { if (e.visto !== sim) { e.visto = sim; e.hidden = !sim; } }
export function marcar(e, classe, sim) { const k = `c_${classe}`; if (e[k] !== sim) { e[k] = sim; e.classList.toggle(classe, sim); } }

const N0 = new Intl.NumberFormat('pt-BR'), N1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const inteiro = (v) => N0.format(Math.round(v));
export const decimal = (v) => N1.format(v);
export const reais = (v) => `R$\u00a0${N0.format(Math.round(v))}`;
export const relogio = (h) => { const m = Math.floor((((h % 24) + 24) % 24) * 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export const cronometro = (s, casas = 1) => { const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${r.toFixed(casas).padStart(casas ? 3 + casas : 2, '0').replace('.', ',')}`; };
export const distancia = (m) => (m < 950 ? `${Math.round(m / 10) * 10} m` : `${decimal(m / 1000)} km`);
