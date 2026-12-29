// Placa Mercosul inventada: 43 da rua + a do jogador, tudo num canvas só, e a letra da lateral dos pneus no rodapé.
import { criarTextura, gerarMips, preencher } from '../motor/gl.js';
import { sorteador } from '../base/matematica.js';

export const CHAPAS = 44;
/** 46 liga o giroflex no shader e 47 é o letreiro da porta */
export const CHAPA_SIRENE = 46;
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
/** Letra da lateral do pneu: as duas de cima são graúdas e brancas, as de baixo só relevo. */
const PNEUS = [['CAPIXABA  G/T 70', 0, 2], ['MANGUEZAL  M/T', 2, 2], ['MAREGRIP  RADIAL  165 SR 13  TUBELESS', 4, 1], ['RESTINGA  RS  245/35 ZR19  93Y  EXTRA LOAD', 5, 1]];

function pintar(x, i, texto) {
  const l = 256, a = 1024 / 12, px = (i % 4) * l, py = Math.floor(i / 4) * a;
  x.fillStyle = '#f2f3f1';
  x.fillRect(px, py, l, a);
  x.fillStyle = '#123a8c';
  x.fillRect(px, py, l, a * 0.24);
  x.fillStyle = '#fff';
  x.font = `700 ${a * 0.2}px Arial, Helvetica, sans-serif`;
  x.fillText('BRASIL', px + l / 2, py + a * 0.13);
  x.fillStyle = '#14161a';
  x.font = `700 ${a * 0.74}px "Arial Narrow", "Roboto Condensed", Arial, sans-serif`;
  const lar = x.measureText(texto).width;
  x.save();
  x.translate(px + l / 2, py + a * 0.645);
  x.scale(Math.min(1, (l * 0.9) / lar), 1);
  x.fillText(texto, 0, 0);
  x.restore();
  x.strokeStyle = '#20242a';
  x.lineWidth = 3;
  x.strokeRect(px + 2, py + 2, l - 4, a - 4);
}

export class Chapas {
  constructor(nivel, minha = 'FUG0A28') {
    const c = document.createElement('canvas'), rnd = sorteador(280028), l = () => LETRAS[Math.floor(rnd() * LETRAS.length)], n = () => Math.floor(rnd() * 10);
    c.width = c.height = 1024;
    this.x = c.getContext('2d');
    this.x.textAlign = 'center';
    this.x.textBaseline = 'middle';
    for (let i = 1; i <= CHAPAS; i++) pintar(this.x, i < CHAPAS ? i : CHAPA_SIRENE, `${l()}${l()}${l()}${n()}${l()}${n()}${n()}`);
    const a = 1024 / 12, x = this.x, px = 768, py = 11 * a;
    x.fillStyle = '#0d2f6e';
    x.fillRect(px, py, 256, a);
    x.fillStyle = '#f4f5f2';
    x.font = `800 ${a * 0.72}px "Arial Narrow", "Roboto Condensed", Arial, sans-serif`;
    x.fillText('POLÍCIA', px + 128, py + a * 0.54, 240);
    x.fillStyle = '#000';
    x.fillRect(0, py, 512, a);
    x.fillStyle = '#fff';
    for (const [t, y, k] of PNEUS) {
      x.font = `800 ${(a / 6) * k * 0.98}px "Arial Narrow", "Roboto Condensed", Arial, sans-serif`;
      x.fillText(t, 256, py + (a / 6) * (y + k * 0.54), k > 1 ? 400 : 480);
    }
    this.tex = criarTextura({ formato: 'SRGB8_ALPHA8', larg: 1024, alt: 1024, niveis: 'todos', aniso: nivel.aniso });
    this.trocar(minha);
  }

  trocar(t) {
    pintar(this.x, 0, t);
    preencher(this.tex, this.x.canvas);
    gerarMips(this.tex);
  }
}
// RNCWEB
