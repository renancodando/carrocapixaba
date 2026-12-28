// Memória do jogador: dinheiro, garagem, recordes e ajustes. Fica só no aparelho dele.
import { CARROS } from '../carros/catalogo.js';

const CHAVE = 'fuga028.jogo', VERSAO = 1;
const NOVO = () => ({
  v: VERSAO, dinheiro: 2500, carro: 'besouro', placa: 'FUG0A28', garagem: { besouro: { cor: 0 } }, recordes: {}, vencidas: {}, lugares: [], km: 0, tempo: 0, moedas: [], maior: 0, tutorial: false,
  ajustes: { nivel: 'auto', dinamica: true, fps: 60, borrao: true, direcao: 'volante', gasSozinho: false, sensibilidade: 1, vibrar: true, unidade: 'km/h', som: 0.8, motor: 0.9, musica: 0.5, dificuldade: 'normal', cambio: 'auto', abs: true, tcs: true, esc: true, dano: true, ajudaDirecao: 1, transito: 1, tracado: true, camera: 'perto' },
});
/** quem quer sofrer desliga tudo */
export const DIFICULDADES = { tranquilo: { nome: 'Tranquilo', ritmo: 0.86, premio: 0.8 }, normal: { nome: 'Normal', ritmo: 0.94, premio: 1 }, brabo: { nome: 'Brabo', ritmo: 1.01, premio: 1.35 } };

export class Progresso {
  constructor() {
    let g = null;
    try { g = JSON.parse(localStorage.getItem(CHAVE)); } catch { /* sem localStorage a gente joga do msm jeito, só não lembra dps */ }
    const n = NOVO();
    this.d = g?.v === VERSAO ? { ...n, ...g, ajustes: { ...n.ajustes, ...g.ajustes } } : n;
    if (!CARROS[this.d.carro]) this.d.carro = 'besouro';
  }

  get ajustes() { return this.d.ajustes; }
  get carro() { return this.d.carro; }
  get placa() { return this.d.placa; }
  get dinheiro() { return this.d.dinheiro; }

  salvar() { clearTimeout(this.t); this.t = setTimeout(() => this.gravar(), 400); }
  gravar() { try { localStorage.setItem(CHAVE, JSON.stringify(this.d)); } catch { /* cheio ou bloqueado */ } }

  garagem(id) { return this.d.garagem[id] ?? { cor: 0 }; }
  tem(id) { return !!this.d.garagem[id]; }
  comprar(id) {
    const p = CARROS[id].preco;
    if (this.tem(id) || p > this.d.dinheiro) return false;
    this.d.dinheiro -= p;
    this.d.garagem[id] = { cor: 0 };
    this.salvar();
    return true;
  }
  escolher(id, cor) { this.d.carro = id; if (cor != null) this.d.garagem[id] = { ...this.d.garagem[id], cor }; this.salvar(); }
  ganhar(v) { this.d.dinheiro += Math.round(v); this.salvar(); }

  /** Devolve true se bateu o próprio recorde. */
  recorde(prova, tempo, carro) {
    const a = this.d.recordes[prova];
    if (a && a.t <= tempo) return false;
    this.d.recordes[prova] = { t: tempo, carro, em: Date.now() };
    this.salvar();
    return true;
  }
  vencer(prova, pos) { const a = this.d.vencidas[prova]; if (!a || pos < a) { this.d.vencidas[prova] = pos; this.salvar(); } return a; }

  ajudas() { const a = this.ajustes; return { abs: a.abs, tcs: a.tcs, esc: a.esc, cambio: a.cambio !== 'manual', direcao: a.ajudaDirecao, dano: a.dano }; }
  apagar() { this.d = NOVO(); this.gravar(); }
}
// RNCWEB
