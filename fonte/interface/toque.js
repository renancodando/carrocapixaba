// Volante, pedal e botão pra dedão. Tudo por ponteiro, então dá pra virar, frear e buzinar ao mesmo tempo.
import { el, marcar } from './dom.js';
import { ICONES } from './icones.js';
import { limitar } from '../base/matematica.js';

const ARO = '<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="51" fill="none" stroke="#15171a" stroke-width="13"/><circle cx="60" cy="60" r="51" fill="none" stroke="#f7f8f5" stroke-opacity=".35" stroke-width="1.5"/><path fill="#15171a" d="M13 52c18 3 28 0 34-6 7-6 19-6 26 0 6 6 16 9 34 6v17c-13-1-22 3-27 11-4 7-8 17-10 28H50c-2-11-6-21-10-28-5-8-14-12-27-11z"/><circle cx="60" cy="61" r="9" fill="#2b2e31" stroke="#f7f8f5" stroke-opacity=".5"/><path fill="#f283ae" d="M57 3h6v13h-6z"/></svg>';

export class Toque {
  constructor(jogo) {
    this.jogo = jogo;
    const q = (this.q = jogo.comandos.toque), aj = jogo.progresso.ajustes;
    this.aro = el('div.aro', { svg: ARO });
    this.volante = el('div.zona-volante', { 'aria-label': 'Volante: arraste pros lados' }, this.aro);
    this.setas = el('div.setas', {}, this.segura('seta-e', ICONES.esquerda, 'Virar à esquerda', (s) => { q.est = s ? 1 : q.est > 0 ? 0 : q.est; }), this.segura('seta-d', ICONES.direita, 'Virar à direita', (s) => { q.est = s ? -1 : q.est < 0 ? 0 : q.est; }));
    const troca = (q, nome, txt) => this.segura('miudo.marcha', `<b>${txt}</b>`, nome, (s) => { if (s) jogo.comandos.fila.add(q); });
    this.marchas = el('div.marchas', {}, troca('sobe', 'Subir marcha', '+'), troca('desce', 'Descer marcha', '−'));
    this.pedais = el('div.pedais', {}, this.marchas,
      this.segura('pedal.freio', '<i></i>', 'Freio e ré', (s) => { q.freio = s; }),
      (this.gas = this.segura('pedal.gas', '<i></i>', 'Acelerador', (s) => { q.acel = s; })));
    this.extras = el('div.extras', {}, this.segura('miudo', ICONES.mao, 'Freio de mão', (s) => { q.mao = s; }), this.segura('miudo', ICONES.buzina, 'Buzina', (s) => { q.buzina = s; }), this.segura('miudo', ICONES.atras, 'Olhar pra trás', (s) => { q.atras = s; }));
    this.raiz = el('div.toque', { hidden: true }, this.volante, this.setas, this.pedais, this.extras);
    this.dedo = null;
    const v = this.volante;
    v.addEventListener('pointerdown', (e) => { if (this.dedo != null) return; e.preventDefault(); v.setPointerCapture(e.pointerId); this.dedo = e.pointerId; this.x0 = e.clientX; });
    v.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.dedo) return;
      const R = this.alcance ?? 80;
      let d = e.clientX - this.x0;
      // passou do batente? a origem vem junto, assim voltar responde na hora
      if (d > R) { this.x0 += d - R; d = R; } else if (d < -R) { this.x0 += d + R; d = -R; }
      q.est = -Math.sign(d) * Math.abs(d / R) ** 1.3;
    });
    const solta = (e) => { if (e.pointerId === this.dedo) { this.dedo = null; q.est = 0; } };
    v.addEventListener('pointerup', solta);
    v.addEventListener('pointercancel', solta);
    this.raiz.addEventListener('contextmenu', (e) => e.preventDefault());
    this.ajustar(aj);
  }

  segura(classe, icone, nome, fn) {
    const b = el(`button.${classe}`, { type: 'button', 'aria-label': nome, svg: icone, tabindex: '-1' });
    const vai = (s) => (e) => { e.preventDefault(); if (s) { b.setPointerCapture(e.pointerId); this.jogo.comandos.mudar('toque'); } marcar(b, 'apertado', !!s); fn(s); };
    b.addEventListener('pointerdown', vai(1));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, vai(0));
    return b;
  }

  ajustar(aj) {
    this.volante.hidden = aj.direcao !== 'volante';
    this.setas.hidden = aj.direcao !== 'setas';
    this.gas.hidden = !!aj.gasSozinho;
    this.marchas.hidden = aj.cambio !== 'manual'; // sem isso, câmbio manual no celular era primeira marcha até Piúma
    this.alcance = limitar(innerWidth * 0.13, 58, 96) / (aj.sensibilidade || 1);
  }

  quadro() {
    const g = Math.round(-this.jogo.comandos.est * 105);
    if (g !== this.giro) { this.giro = g; this.aro.style.transform = `rotate(${g}deg)`; }
  }
  soltar() { this.dedo = null; for (const b of this.raiz.querySelectorAll('.apertado')) marcar(b, 'apertado', false); }
}
// RNCWEB
