// Níveis gráficos e resolução dinâmica. Celular bom roda no alto, celular véio não passa vergonha no leve.
import { recursos } from './gl.js';
import { limitar } from '../base/matematica.js';

export const NIVEIS = {
  leve: { nome: 'Leve', longe: 0.62, pixels: 0.72e6, saida: 1.1e6, sombra: 1024, cascatas: [16, 62, 210], nuvemL: 1536, colunas: 3, taaLeve: true, sombraLeve: true, borrao: 0, lente: false, luzesPista: 4, ssrLeve: false, ssr: false, contato: 0, raio: 2, grama: 0.3, arvore: 0.55, alcanceArv: 420, luzCor: 1024, reflexo: 64, espelho: null, retro: [320, 94, 3], transito: 8, aniso: 2, fachada: 95 },
  medio: { nome: 'Médio', longe: 0.8, pixels: 1.1e6, saida: 1.9e6, sombra: 1536, cascatas: [16, 74, 320], nuvemL: 2048, colunas: 5, taaLeve: true, sombraLeve: false, borrao: 7, lente: true, luzesPista: 6, ssrLeve: true, ssr: false, contato: 3, raio: 3, grama: 0.5, arvore: 0.8, alcanceArv: 700, luzCor: 2048, reflexo: 128, espelho: [64, 0.5], retro: [384, 113, 2], transito: 14, aniso: 4, fachada: 150 },
  alto: { nome: 'Alto', longe: 1, pixels: 1.9e6, saida: 3.4e6, sombra: 2048, cascatas: [17, 84, 420], nuvemL: 3072, colunas: 7, taaLeve: false, sombraLeve: false, borrao: 13, lente: true, luzesPista: 8, ssrLeve: false, ssr: true, contato: 6, raio: 3, grama: 1, arvore: 1, alcanceArv: 1100, luzCor: 2048, reflexo: 128, espelho: [128, 1], retro: [512, 151, 2], transito: 20, aniso: 8, fachada: 230 },
  ultra: { nome: 'Ultra', longe: 1.4, pixels: 3.8e6, saida: 6.5e6, sombra: 3072, cascatas: [18, 96, 560], nuvemL: 4096, colunas: 12, taaLeve: false, sombraLeve: false, borrao: 16, lente: true, luzesPista: 8, ssrLeve: false, ssr: true, contato: 6, raio: 3, grama: 1.5, arvore: 1, alcanceArv: 1600, luzCor: 2048, reflexo: 256, espelho: [224, 2], retro: [768, 226, 1], transito: 28, aniso: 16, fachada: 340 },
};

/** Chute inicial pela placa. O dinâmico corrige o resto em dois segundos. */
export function sugerirNivel() {
  const g = recursos.gpu.toLowerCase(), nucleos = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 4;
  if (/swiftshader|llvmpipe|software/.test(g)) return 'leve';
  if (recursos.movel) {
    const adreno = +(/adreno \(tm\) (\d+)/.exec(g)?.[1] ?? 0), mali = +(/mali-g(\d+)/.exec(g)?.[1] ?? 0);
    if (/apple gpu|apple a1[5-9]|apple m/.test(g)) return nucleos >= 6 ? 'alto' : 'medio';
    if (adreno >= 730 || /immortalis/.test(g) || mali >= 710) return 'alto';
    if (adreno >= 618 || mali >= 57 || (mali === 0 && adreno === 0 && mem >= 6)) return 'medio';
    return 'leve';
  }
  if (/rtx|radeon rx [67]|apple m[1-9]|arc a7/.test(g)) return 'ultra';
  if (/intel|uhd|iris|vega/.test(g)) return 'medio';
  return 'alto';
}

const DEGRAUS = [1, 0.86, 0.74, 0.64, 0.55, 0.47];

export class Dinamica {
  constructor(alvoFps = 60) {
    this.alvo = 1000 / alvoFps;
    this.i = 0;
    this.media = this.alvo;
    this.calma = 0;
    this.espera = 2;
    this.quedas = 0;
  }

  /** @returns {number|null} nova escala qdo precisa mudar */
  medir(ms, dt) {
    if (ms > 250) return null; // aba voltando do segundo plano não conta como lerdeza
    this.media += (ms - this.media) * 0.06;
    this.espera -= dt;
    if (this.espera > 0) return null;
    if (this.media > this.alvo * 1.22 && this.i < DEGRAUS.length - 1) {
      this.i++;
      this.espera = 2.2;
      this.calma = 0;
      this.quedas++;
      this.media = this.alvo;
      return DEGRAUS[this.i];
    }
    this.calma = this.media < this.alvo * 1.06 ? this.calma + dt : 0;
    // só sobe depois de um tempão folgado, senão fica naquele sobe e desce irritante
    if (this.calma > 14 + this.quedas * 12 && this.i > 0) {
      this.i--;
      this.calma = 0;
      this.espera = 3;
      return DEGRAUS[this.i];
    }
    return null;
  }

  get escala() { return DEGRAUS[limitar(this.i, 0, DEGRAUS.length - 1)]; }
}
// RNCWEB
