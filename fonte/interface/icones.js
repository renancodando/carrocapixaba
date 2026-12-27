// Ícone desenhado na mão, no traço das placas do Contran: grosso, cheio e legível a 80 por hora.
const cheio = (d, v = 24) => `<svg viewBox="0 0 ${v} ${v}" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${d}"/></svg>`;
const traco = (d, l = 2.4) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${l}" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;

export const ICONES = {
  // setas de placa: haste grossa e ponta aberta, igual às do pórtico
  frente: cheio('M12 1.6 21 11h-5.4v11.4H8.4V11H3z'),
  esquerda: cheio('M1.6 12 11 3v5.4h11.4v7.2H11V21z'),
  direita: cheio('M22.4 12 13 21v-5.4H1.6V8.4H13V3z'),
  diagonal: cheio('M20.8 3.2v13.1l-3.9-3.9L7.6 21.7l-5.3-5.3 9.3-9.3L7.7 3.2z'),
  entrada: cheio('M22.4 9 14 17.4v-4.7c-2.7 0-4 1.3-4 4v5.7H2.8v-6.2c0-6.7 3.9-10.7 11.2-10.7V.6z'),
  retorno: traco('M7 21V9a5 5 0 0 1 10 0v7M12.5 12 17 16.5 21.5 12', 3),
  volta: traco('M4 12a8 8 0 1 0 2.6-5.9M4 3.5V7.5H8', 2.6),
  pausa: cheio('M5 3h5v18H5zM14 3h5v18h-5z'),
  toca: cheio('M5 2.5 21 12 5 21.5z'),
  fecha: traco('M5 5 19 19M19 5 5 19', 3),
  camera: traco('M3 8h4l2-3h6l2 3h4v11H3zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z'),
  foto: traco('M3 8h4l2-3h6l2 3h4v11H3zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z'),
  buzina: cheio('M2 9.5h5L17 4v16L7 14.5H2zM19 8.5a5 5 0 0 1 0 7zM8 16l1.5 5h3L11 16.8z'),
  mao: `<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="6.8"/><path stroke-linecap="round" d="M3.6 6a10.3 10.3 0 0 0 0 12M20.4 6a10.3 10.3 0 0 1 0 12"/></g><path fill="currentColor" d="M10.9 7.8h2.2v5.6h-2.2zM10.9 14.5h2.2v2h-2.2z"/></svg>`,
  radio: cheio('M3 8.5 17.5 2l.8 1.8L9 8h12v13H3zM7.5 18.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM14 11h5v2h-5zM14 15h5v2h-5z'),
  mapa: traco('M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20zM9 4v13.5M15 6.5V20', 2.2),
  chave: cheio('M7.5 7a5 5 0 1 1 4.7 6.7L10.5 15.5H8.5v2h-2v2H2v-4l6-6A5 5 0 0 1 7.5 7zm6.8-1.5a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z'),
  engrenagem: cheio('m10 1.5-.6 2.9-2 .8-2.5-1.6-2.3 2.3 1.6 2.5-.8 2L.5 11v3l2.9.6.8 2-1.6 2.5 2.3 2.3 2.5-1.6 2 .8.6 2.9h3.2l.6-2.9 2-.8 2.5 1.6 2.3-2.3-1.6-2.5.8-2 2.9-.6v-3l-2.9-.6-.8-2 1.6-2.5-2.3-2.3-2.5 1.6-2-.8-.6-2.9zM12 8.5a3.8 3.8 0 1 1 0 7.6 3.8 3.8 0 0 1 0-7.6z'),
  estrela: cheio('m12 1.8 3.1 6.7 7.3.9-5.4 5 1.4 7.2L12 18l-6.4 3.6L7 14.4l-5.4-5 7.3-.9z'),
  cadeado: cheio('M6 10V7.5a6 6 0 0 1 12 0V10h1.5v12h-15V10zm3 0h6V7.5a3 3 0 0 0-6 0z'),
  certo: traco('M4 12.5 10 18.5 20.5 6', 3.4),
  alvo: traco('M12 21.5S4.5 14.5 4.5 9.3a7.5 7.5 0 0 1 15 0c0 5.2-7.5 12.2-7.5 12.2zM12 12a2.7 2.7 0 1 0 0-5.4 2.7 2.7 0 0 0 0 5.4z'),
  concha: cheio('M12 21.5 9 19.5l-1.5.5-.5-2.6L2 11.5C2.6 6 6.7 2.5 12 2.5S21.4 6 22 11.5l-5 5.9-.5 2.6-1.5-.5zM12 17l.8-11.5h-1.6zM9.9 16.7 8.5 6.4 7 7.2zM14.1 16.7 17 7.2l-1.5-.8zM7.9 15.8 5 9l-1.1 1.6zM16.1 15.8l4-5.2L19 9z'),
  sol: traco('M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 1.8v2.4M12 19.8v2.4M1.8 12h2.4M19.8 12h2.4M4.8 4.8l1.7 1.7M17.5 17.5l1.7 1.7M19.2 4.8l-1.7 1.7M6.5 17.5l-1.7 1.7'),
  lua: cheio('M20.5 14.5A9 9 0 1 1 9.5 3.5a7.2 7.2 0 0 0 11 11z'),
  nuvens: cheio('M7 19a5 5 0 0 1-.6-10A6.5 6.5 0 0 1 18.8 10.5 4.3 4.3 0 0 1 18 19z'),
  nublado: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" opacity=".55" d="M10 13a4 4 0 0 1-.4-8 5 5 0 0 1 9.6 1.4A3.3 3.3 0 0 1 18.6 13z"/><path fill="currentColor" d="M6 20.5a4.3 4.3 0 0 1-.5-8.6 5.6 5.6 0 0 1 10.7 1.3 3.7 3.7 0 0 1-.7 7.3z"/></svg>`,
  chuva: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 14.5a4.5 4.5 0 0 1-.5-9 5.9 5.9 0 0 1 11.3 1.4 3.9 3.9 0 0 1-.8 7.6z"/><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="m8 17.5-1.3 3.5M12.5 17.5 11.2 21M17 17.5 15.7 21"/></svg>`,
  temporal: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 13.5a4.5 4.5 0 0 1-.5-9 5.9 5.9 0 0 1 11.3 1.4 3.9 3.9 0 0 1-.8 7.6zM13 13 8.5 18.5h3L10 23l5.5-6.5h-3.2z"/></svg>`,
  neblina: traco('M3 7h12M18.5 7H21M3 12h3M9.5 12H21M3 17h9M15.5 17H21'),
  limpo: '',
  agora: traco('M12 21.5a9.5 9.5 0 1 0 0-19 9.5 9.5 0 0 0 0 19zM12 6.5V12l3.8 2.5'),
  som: cheio('M3 8.5h4.5L14 3v18l-6.5-5.5H3zM16.5 7.5a6 6 0 0 1 0 9zM16.5 3.5a10 10 0 0 1 0 17v-2.2a8 8 0 0 0 0-12.6z'),
  troca: cheio('M7 2 1.5 7.5 7 13V9.5h13v-4H7zM17 11v3.5H4v4h13V22l5.5-5.5z'),
  atras: cheio('M2.5 6h19v9.5c-3 2.6-6.2 3.3-9.5 3.3S5.5 18.1 2.5 15.5zM5 8.5v5.7c2.2 1.5 4.6 2 7 2s4.8-.5 7-2V8.5z'),
  farol: cheio('M13 4.5C7.5 4.5 3 7.5 3 12s4.5 7.5 10 7.5c1-2.3 1.5-4.8 1.5-7.5S14 6.8 13 4.5zM17 5.5h4.5v2H17.3zM17.7 11h4.3v2h-4.3zM17.3 16.5h4.2v2H17z'),
  tela: traco('M3.5 9V3.5H9M15 3.5h5.5V9M20.5 15v5.5H15M9 20.5H3.5V15'),
  casa: cheio('M12 2.5 22 11h-3v10.5h-5.5V15h-3v6.5H5V11H2z'),
  proibido: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11.5" fill="#f7f8f5"/><circle cx="12" cy="12" r="10.6" fill="#c1121f"/><path fill="#f7f8f5" d="M4.2 9.6h15.6v4.8H4.2z"/></svg>`,
  seta: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="5" d="M7 1.5 17 12 7 22.5"/></svg>',
};
ICONES.limpo = ICONES.sol;

/** Escudo de rodovia estadual com o nosso número dentro. É a marca do jogo. */
export const escudo = (cima = 'FUGA', num = '028') => `<svg class="escudo" viewBox="0 0 120 132" role="img" aria-label="${cima} ${num}">
<path fill="#f7f8f5" d="M60 2c9 6.5 19 9 31 7.5 3-.4 6-1.2 8.8-2.5L117 24c-5.3 11-5.2 21-1.6 33 6.6 22 .8 47-22.4 60-11 6.2-22.4 8.5-33 13-10.6-4.5-22-6.8-33-13C3.8 104-2 79 4.6 57 8.2 45 8.3 35 3 24L20.2 7c2.8 1.3 5.8 2.1 8.8 2.5C41 11 51 8.5 60 2z"/>
<path fill="none" stroke="#17191b" stroke-width="4" d="M60 8.5c9 5.5 19.5 7.5 31 6 2.7-.3 5.2-.9 7.7-1.8l12.8 12.4c-4.3 10.7-3.9 21-.4 32.9 6 20.5.6 43-20.6 54.8-10 5.5-20.5 7.8-30.5 11.9-10-4.1-20.5-6.4-30.5-11.9C8.3 101 2.9 78.5 8.9 58c3.5-11.9 3.9-22.2-.4-32.9l12.8-12.4c2.5.9 5 1.5 7.7 1.8 11.5 1.5 22-.5 31-6z"/>
<path fill="#17191b" d="M10.2 46.5h99.6v4H10.2z"/>
<text x="60" y="39.5" text-anchor="middle" font-size="24" font-weight="900" letter-spacing="1.5" fill="#17191b">${cima}</text>
<text x="60" y="98" text-anchor="middle" font-size="54" font-weight="900" letter-spacing="-1.5" fill="#17191b">${num}</text></svg>`;
// RNCWEB
