// Texturas do mundo: detalhe (pacote CC0), fachada (assada na placa) e tudo que é letra pintada (canvas).
import { gl, programa, criarTextura, criarAlvo, usarAlvo, apagarAlvo, apagarTextura, telaCheia, gerarMips, preencher, amarrar, UNIDADES } from '../motor/gl.js';
import { sorteador } from '../base/matematica.js';
import { baixar } from '../base/baixar.js';

export async function abrirPacote(url) {
  let b = await (await baixar(url)).arrayBuffer();
  const m = new Uint8Array(b, 0, 2);
  if (m[0] === 0x1f && m[1] === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(b).getUint32(0, true), cab = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  return Object.fromEntries(Object.entries(cab).map(([k, [o, t, extra]]) => [k, { bytes: new Uint8Array(b, 4 + n + o, t), extra }]));
}

const LOJAS = [['PADARIA PÃO DE MEL', '#7a2418', '#ffe9b0'], ['AÇAÍ DA ORLA', '#4a1a5e', '#ffffff'], ['FARMÁCIA', '#f3f3ee', '#c01818'], ['MERCADINHO SÃO PEDRO', '#f0c419', '#a01313'], ['MOQUECA & CIA', '#1d4e6b', '#ffe7a8'], ['SALÃO DA CIDA', '#d9638f', '#ffffff'], ['AUTO PEÇAS 028', '#161616', '#ffb400'], ['BAR DO TONINHO', '#0f5132', '#ffe082'],
  ['PEIXARIA MARÉ ALTA', '#0b5a8f', '#ffffff'], ['BARBEARIA NAVALHA', '#1b1b1f', '#e8e0d0'], ['MATERIAL DE CONSTRUÇÃO', '#d95b12', '#ffffff'], ['PIZZARIA FORNO A LENHA', '#8d1f14', '#ffffff'], ['ÓTICA VISÃO', '#f4f6f8', '#134a8e'], ['PET SHOP AMIGÃO', '#2aa198', '#ffffff'], ['SORVETERIA GELATTI', '#f7c6d5', '#7b2d52'], ['DROGARIA DO POVO', '#d61f26', '#ffffff'],
  ['HORTIFRUTI', '#2e7d32', '#ffffff'], ['LANCHONETE DA ESQUINA', '#e4b10a', '#5a1a0a'], ['PAPELARIA CADERNO', '#1c3f94', '#ffffff'], ['CHAVEIRO 24H', '#ffd400', '#111111'], ['OFICINA DO GORDO', '#30363d', '#ff8a00'], ['CALÇADOS & CIA', '#5b2a86', '#ffffff'], ['ESPETINHO DO BIGODE', '#2b0f0a', '#ff7043'], ['MODA PRAIA GURIRI', '#00a6a6', '#ffffff'],
  ['CASA DE CARNES', '#a31515', '#ffffff'], ['SURF SHOP PONTAL', '#123c4a', '#7fe3ff'], ['CAFÉ CONILON', '#3b2417', '#f1ddb9'], ['LAVANDERIA', '#e9f3fb', '#0a65b5'], ['IMOBILIÁRIA BEIRA MAR', '#0c2a4d', '#ffffff'], ['RESTAURANTE SELF SERVICE', '#b3260f', '#fff3d6'], ['ALUGA-SE', '#ffffff', '#c51d1d'], ['BICICLETARIA', '#33691e', '#ffffff']];

/** Atlas 1024²: legenda de asfalto e placa à esquerda, letreiro de loja à direita. */
function pintarPlacas() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const x = c.getContext('2d');
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const texto = (t, cx, cy, l, a, peso = 900) => {
    x.save();
    x.translate(cx, cy);
    x.font = `${peso} 100px Arial, Helvetica, sans-serif`;
    x.scale(l / x.measureText(t).width, a / 74);
    x.fillText(t, 0, 6);
    x.restore();
  };
  x.fillStyle = '#fff';
  texto('PARE', 128, 128, 236, 226, 700);
  const placa = (i, fn) => { x.save(); x.translate(64 + (i % 4) * 128, 320 + Math.floor(i / 4) * 128); fn(); x.restore(); };
  const poligono = (n, r, giro) => { x.beginPath(); for (let k = 0; k < n; k++) x.lineTo(Math.cos(giro + (k / n) * 6.28319) * r, Math.sin(giro + (k / n) * 6.28319) * r); x.closePath(); x.fill(); };
  const redonda = (t) => () => { x.fillStyle = '#c4161c'; x.beginPath(); x.arc(0, 0, 60, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, 47, 0, 7); x.fill(); x.fillStyle = '#111'; texto(t, 0, t.length > 2 ? -6 : -6, t.length > 2 ? 72 : 60, 46); texto('km/h', 0, 29, 34, 14); };
  placa(0, () => { x.fillStyle = '#fff'; poligono(8, 63, Math.PI / 8); x.fillStyle = '#c4161c'; poligono(8, 58, Math.PI / 8); x.fillStyle = '#fff'; texto('PARE', 0, 0, 88, 40); });
  ['40', '60', '80', '110'].forEach((v, i) => placa(i + 1, redonda(v)));
  const losango = (fn) => () => { x.fillStyle = '#111'; poligono(4, 63, 0); x.fillStyle = '#f5b800'; poligono(4, 57, 0); x.fillStyle = '#111'; fn(); };
  placa(5, losango(() => { x.beginPath(); x.ellipse(0, 10, 26, 16, 0, Math.PI, 0); x.fill(); x.fillRect(-34, 10, 68, 5); }));
  placa(6, losango(() => { x.lineWidth = 9; x.strokeStyle = '#111'; x.beginPath(); x.moveTo(-10, 30); x.quadraticCurveTo(-12, -4, 14, -22); x.stroke(); poligono(3, 14, -0.9); }));
  placa(7, () => { x.fillStyle = '#0a6b3c'; x.fillRect(-62, -36, 124, 72); x.strokeStyle = '#fff'; x.lineWidth = 3; x.strokeRect(-57, -31, 114, 62); x.fillStyle = '#fff'; texto('PRAIA', 0, 0, 92, 34); });
  placa(8, () => { x.fillStyle = '#1456a8'; x.fillRect(-60, -60, 120, 120); x.fillStyle = '#fff'; x.fillRect(-34, -34, 68, 52); x.fillStyle = '#1456a8'; x.fillRect(-27, -26, 54, 24); x.fillStyle = '#fff'; texto('ÔNIBUS', 0, 40, 88, 22); });
  x.fillStyle = '#111'; x.fillRect(132, 516, 248, 120); x.fillStyle = '#f07800'; x.fillRect(136, 520, 240, 112); x.fillStyle = '#111';
  texto('PISTA', 256, 549, 120, 38); texto('INTERDITADA', 256, 598, 216, 42);
  LOJAS.forEach(([t, fundo, letra], i) => {
    const px = 512 + (i % 2) * 256, py = Math.floor(i / 2) * 64;
    x.fillStyle = fundo;
    x.fillRect(px, py, 256, 64);
    x.fillStyle = letra;
    texto(t, px + 128, py + 31, Math.min(236, 60 + t.length * 13), 34, 800);
  });
  // letreiro de muro: letra feita no pincel, cada uma com uma altura, igual ao do seu Zé que cobra por palavra
  const rnd = sorteador(28), cel = (px, py, l, a, fn) => { x.save(); x.beginPath(); x.rect(px + 2, py + 2, l - 4, a - 4); x.clip(); x.translate(px, py); fn(); x.restore(); };
  const pincel = (t, cy, alt, larg, cor) => {
    x.font = `italic 900 ${alt}px "Arial Black", Arial, Helvetica, sans-serif`;
    x.fillStyle = cor;
    const total = [...t].reduce((s, l) => s + x.measureText(l).width, 0), k = Math.min(1.25, larg / total);
    let p = 128 - (total * k) / 2;
    for (const l of t) { const w = x.measureText(l).width * k; x.save(); x.translate(p + w / 2, cy + rnd() * 2.4 - 1.2); x.rotate(rnd() * 0.07 - 0.035); x.scale(k, 1); x.fillText(l, 0, 0); x.restore(); p += w; }
  };
  MUROS.forEach(([a, b, c1, c2], i) => cel((i % 2) * 256, 640 + (i >> 1) * 64, 256, 64, () => { pincel(a, 20, 30, 236, c1); pincel(b, 48, 21, 200, c2); }));
  // pixo: ninguém lê, nem precisa. letra reta, comprida, uma encostada na outra
  for (let i = 0; i < 4; i++) cel((i % 2) * 256, 832 + (i >> 1) * 96, 256, 96, () => {
    x.strokeStyle = ['#0c0c0e', '#101626', '#0c0c0e', '#3a0d0d'][i];
    x.lineCap = x.lineJoin = 'round';
    x.lineWidth = 4.6 + (i & 1);
    for (let l = 0, n = 5 + (i % 3); l < n; l++) {
      const w = 220 / n, px = 20 + l * w, topo = 14 + rnd() * 10, pe = 78 + rnd() * 9;
      x.beginPath();
      x.moveTo(px, pe);
      for (let k = 0; k < 3; k++) x.lineTo(px + rnd() * w * 0.8, k & 1 ? pe - rnd() * 34 : topo + rnd() * 30);
      x.lineTo(px + w * 0.86, rnd() < 0.5 ? topo : pe);
      x.stroke();
      if (rnd() < 0.5) { x.beginPath(); x.moveTo(px - 3, topo + 26 + rnd() * 14); x.lineTo(px + w * 0.8, topo + 20 + rnd() * 14); x.stroke(); }
    }
    x.globalAlpha = 0.5;
    x.lineWidth = 1.6;
    for (let k = 0; k < 7; k++) { const px = 20 + rnd() * 216, py = 60 + rnd() * 20; x.beginPath(); x.moveTo(px, py); x.lineTo(px, py + 8 + rnd() * 18); x.stroke(); }
  });
  return c;
}

const MUROS = [['VENDE-SE', 'tratar aqui', '#b0121a', '#12307a'], ['GELO E CARVÃO', '24 horas', '#12307a', '#b0121a'], ['ALUGA-SE CASA', 'temporada', '#111418', '#b0121a'], ['FORRÓ DO MIRANTE', 'todo sábado', '#b0121a', '#111418'], ['FRETE E MUDANÇA', 'qualquer bairro', '#0c5a2c', '#111418'], ['PEIXE FRESCO', 'direto do barco', '#12307a', '#0c5a2c']];

/** Até o médio a textura já ia pra metade dps de baixar. Então desce na metade logo, que é 1,5 MB a menos de 4G. */
export const metade = (nivel) => (nivel.luzCor < 2048 ? '_leve' : '');
export const pacotesDe = (nivel) => [`tex/detalhes${metade(nivel)}.bin`, `modelos/arvores${metade(nivel)}.bin`];

export class Materiais {
  constructor(nivel) {
    const L = nivel.luzCor < 2048 ? 256 : 512;
    this.leve = !!metade(nivel);
    [this.pacote] = pacotesDe(nivel);
    this.detalhe = criarTextura({ tipo: 'lista', larg: L, alt: L, prof: 16, niveis: 'todos', borda: 'repete', aniso: nivel.aniso });
    const F = nivel.luzCor < 2048 ? 192 : 256;
    this.fachada = criarTextura({ tipo: 'lista', larg: F, alt: F, prof: 18, niveis: 'todos', aniso: Math.min(nivel.aniso, 8) });
    this.fachadaN = criarTextura({ tipo: 'lista', larg: F, alt: F, prof: 18, niveis: 'todos' });
    this.dentro = criarTextura({ tipo: 'lista', larg: F * 2, alt: F, prof: 16, niveis: 'todos', borda: 'repete', bordaV: 'prende' });
    this.placas = criarTextura({ larg: 1024, alt: 1024, niveis: 'todos', aniso: nivel.aniso });
    this.p = { detalhe: programa('detalhe_assar'), fachada: programa('fachada_assar'), loja: programa('loja_assar') };
  }

  async carregar(base = '') {
    const pac = await abrirPacote(`${base}${this.pacote}`), nomes = Object.keys(pac);
    const imgs = await Promise.all(nomes.map((k) => createImageBitmap(new Blob([pac[k].bytes], { type: 'image/webp' }), { colorSpaceConversion: 'none' })));
    const cru = criarTextura({ larg: imgs[0].width, alt: imgs[0].height });
    imgs.forEach((im, i) => {
      preencher(cru, im);
      im.close();
      const a = criarAlvo({ cor: [this.detalhe], camada: i });
      usarAlvo(a);
      this.p.detalhe.usar().tex('tCru', cru).f('uForca', 3.4 * (this.leve ? pac[nomes[i]].extra : 1));
      telaCheia();
      apagarAlvo(a);
    });
    apagarTextura(cru);
    gerarMips(this.detalhe);
    this.p.fachada.usar();
    [this.fachada, this.fachadaN].forEach((t, s) => {
      for (let i = 0; i < 18; i++) {
        const a = criarAlvo({ cor: [t], camada: i });
        usarAlvo(a);
        this.p.fachada.f('uCamada', i).f('uSaida', s);
        telaCheia();
        apagarAlvo(a);
      }
      gerarMips(t);
    });
    this.p.loja.usar();
    for (let i = 0; i < 16; i++) {
      const a = criarAlvo({ cor: [this.dentro], camada: i });
      usarAlvo(a);
      this.p.loja.f('uCamada', i);
      telaCheia();
      apagarAlvo(a);
    }
    gerarMips(this.dentro);
    preencher(this.placas, pintarPlacas());
    gerarMips(this.placas);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  amarrar() { amarrar(UNIDADES.tDetalhe, this.detalhe); }
}
// RNCWEB
