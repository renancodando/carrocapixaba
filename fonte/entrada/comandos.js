// Junta teclado, controle, toque e giroscópio num comando só. Quem mexeu por último manda.
import { limitar, saturar } from '../base/matematica.js';
import { SOLOS } from '../fisica/pneu.js';

const TECLAS = {
  KeyW: 'acel', ArrowUp: 'acel', KeyS: 'freio', ArrowDown: 'freio', KeyA: 'esq', ArrowLeft: 'esq', KeyD: 'dir', ArrowRight: 'dir', Space: 'mao',
  KeyE: 'sobe', PageUp: 'sobe', KeyQ: 'desce', PageDown: 'desce', KeyC: 'camera', KeyR: 'volta', KeyH: 'buzina', KeyL: 'farol', KeyM: 'mapa', KeyV: 'atras', ShiftLeft: 'nitro', ShiftRight: 'nitro', KeyP: 'pausa', Escape: 'pausa', KeyF: 'foto', KeyN: 'radio',
};
const PULSO = ['sobe', 'desce', 'camera', 'volta', 'farol', 'mapa', 'pausa', 'foto', 'radio'];
const BOTOES = { 0: 'mao', 1: 'nitro', 2: 'buzina', 3: 'camera', 4: 'desce', 5: 'sobe', 8: 'mapa', 9: 'pausa', 10: 'atras', 12: 'farol', 13: 'volta' };

export class Comandos {
  constructor(ajustes) {
    this.aj = ajustes;
    this.t = {};
    this.toque = { est: 0, acel: 0, freio: 0, mao: 0, nitro: 0, atras: 0, buzina: 0 };
    this.fila = new Set();
    this.fonte = 'ontouchstart' in window && matchMedia('(pointer: coarse)').matches ? 'toque' : 'teclado';
    this.est = 0;
    this.gas = 0;
    this.fre = 0;
    this.re = false;
    this.olhar = [0, 0];
    this.antes = {};
    this.zeroGiro = null;
    this.giro = 0;
    this.aoTrocar = null;
    addEventListener('keydown', (e) => this.tecla(e, true));
    addEventListener('keyup', (e) => this.tecla(e, false));
    addEventListener('blur', () => { this.t = {}; });
    addEventListener('deviceorientation', (e) => this.inclinar(e));
  }

  mudar(f) { if (this.fonte !== f) { this.fonte = f; this.aoTrocar?.(f); } }

  tecla(e, baixo) {
    const a = TECLAS[e.code];
    if (!a || e.ctrlKey || e.metaKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    if (this.ativo) e.preventDefault();
    if (baixo && !e.repeat) { this.mudar('teclado'); if (PULSO.includes(a)) this.fila.add(a); }
    this.t[a] = baixo;
  }

  /** Celular deitado pra um lado ou pro outro inverte o eixo. Descobri isso virando o carro no poste. */
  inclinar(e) {
    if (e.gamma == null) return;
    const a = screen.orientation?.angle ?? window.orientation ?? 0, r = Math.PI / 180, b = e.beta * r, g = e.gamma * r;
    const gx = -Math.cos(b) * Math.sin(g), gy = Math.sin(b), t = (-a * Math.PI) / 180, x = gx * Math.cos(t) - gy * Math.sin(t), y = gx * Math.sin(t) + gy * Math.cos(t);
    this.giro = Math.atan2(x, Math.hypot(y, Math.cos(b) * Math.cos(g)));
    this.temGiro = true;
  }
  centrar() { this.zeroGiro = this.giro; }
  async pedirGiro() {
    if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) return (await DeviceOrientationEvent.requestPermission().catch(() => 'denied')) === 'granted';
    return true;
  }

  pulso(a) { return this.fila.delete(a); }
  soltar() { this.t = {}; this.fila.clear(); for (const k in this.toque) this.toque[k] = 0; this.est = this.gas = this.fre = 0; }

  controle() {
    const g = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected && p.axes.length > 1);
    if (!g) return null;
    const morto = (v, z = 0.09) => (Math.abs(v) < z ? 0 : (Math.abs(v) - z) / (1 - z) * Math.sign(v)), b = (i) => g.buttons[i]?.value ?? 0, e = morto(g.axes[0]);
    const r = { est: -Math.sign(e) * Math.abs(e) ** 1.6, acel: b(7), freio: b(6), g };
    this.olhar = [morto(g.axes[2] ?? 0, 0.14), morto(g.axes[3] ?? 0, 0.14)];
    if (Math.abs(e) > 0.2 || r.acel > 0.1 || r.freio > 0.1 || g.buttons.some((q) => q.pressed)) this.mudar('controle');
    for (const [i, a] of Object.entries(BOTOES)) { const p = !!g.buttons[i]?.pressed; if (p && !this.antes[i] && PULSO.includes(a)) this.fila.add(a); this.antes[i] = p; r[a] = p; }
    return r;
  }

  tremer(forte, fraco, ms) {
    if (this.aj.vibrar === false) return;
    const g = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected);
    if (this.fonte === 'controle') g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: saturar(forte), weakMagnitude: saturar(fraco) }).catch(() => {});
    else if (this.fonte === 'toque' && forte > 0.3) navigator.vibrate?.(Math.min(ms, 60));
  }

  /** O carro contando na mão o que tá rolando: piso áspero, guia, ABS batendo e pneu pedindo arrego. Tela sozinha não passa isso. */
  sentir(dt, c) {
    if (this.aj.vibrar === false || (this.fonte !== 'controle' && this.fonte !== 'toque') || (this.pausaTremida = (this.pausaTremida ?? 0) - dt) > 0) return;
    let piso = 0, pancada = 0, limite = 0, abs = 0;
    for (const w of c.rodas) {
      if (!w.toca) continue;
      piso = Math.max(piso, SOLOS[w.solo][3]);
      pancada = Math.max(pancada, Math.abs(w.velc) - 0.4);
      limite = Math.max(limite, w.esc - 0.95);
      abs = Math.max(abs, 1 - w.abs);
    }
    const v = saturar(c.vel / 16), forte = saturar(pancada / 1.8), fraco = Math.max(saturar(piso / 0.022) * v * 0.45, saturar(limite) * v * 0.5, abs > 0.15 && c.freando > 0.2 ? 0.6 * v : 0);
    if (this.fonte === 'controle') { if (forte + fraco > 0.04) this.tremer(forte, fraco, 110); this.pausaTremida = 0.09; return; }
    // motorzinho de celular não faz meia força: é pulso curto ou nada
    const ms = forte > 0.25 ? 14 + 26 * forte : abs > 0.3 && c.vel > 4 ? 12 : limite > 0.15 && c.vel > 7 ? 9 : 0;
    if (ms) { navigator.vibrate?.(ms); this.pausaTremida = forte > 0.25 ? 0.12 : 0.1; }
  }

  /** Preenche carro.cmd. */
  quadro(dt, carro) {
    const c = this.controle(), t = this.t, q = this.toque, v = Math.abs(carro.vlong), sens = this.aj.sensibilidade ?? 1;
    let alvo = 0, acel = 0, freio = 0;
    if (this.fonte === 'controle' && c) { this.est = c.est; acel = c.acel; freio = c.freio; } else if (this.fonte === 'toque') {
      if (this.aj.direcao === 'inclinar' && this.temGiro) { this.zeroGiro ??= this.giro; const g = -(this.giro - this.zeroGiro) * 2.4 * sens; alvo = limitar(Math.sign(g) * Math.max(0, Math.abs(g) - 0.03) ** 1.15, -1, 1); this.est += (alvo - this.est) * Math.min(1, dt * 14); } else if (this.aj.direcao === 'setas') { alvo = q.est; this.rampa(alvo, v, dt, sens); } else this.est += (q.est - this.est) * Math.min(1, dt * 22);
      acel = q.acel || (this.aj.gasSozinho && !q.freio && !q.mao ? 1 : 0); freio = q.freio;
    } else { alvo = (t.esq ? 1 : 0) - (t.dir ? 1 : 0); this.rampa(alvo, v, dt, sens); acel = t.acel ? 1 : 0; freio = t.freio ? 1 : 0; }
    this.gas += limitar(acel - this.gas, -dt * 9, dt * (this.fonte === 'controle' ? 30 : 6));
    this.fre += limitar(freio - this.fre, -dt * 12, dt * (this.fonte === 'controle' ? 30 : 6.5));
    // parou com o freio no fundo? então quer ré
    this.parou = carro.vlong < 0.7 && carro.vlong > -0.7 && !this.re && this.fre > 0.5 ? (this.parou ?? 0) + dt : this.re && this.gas > 0.4 && carro.vlong > -0.8 ? (this.parou ?? 0) + dt : 0;
    if (carro.ajudas.cambio && this.parou > (this.re ? 0.02 : 0.22)) { this.re = !this.re; this.parou = 0; }
    if (!carro.ajudas.cambio) this.re = false;
    const k = carro.cmd;
    k.est = this.est;
    k.acel = this.re ? this.fre : this.gas;
    k.freio = this.re ? this.gas : this.fre;
    k.re = this.re;
    k.mao = (t.mao || q.mao || c?.mao) ? 1 : 0;
    k.nitro = (t.nitro || q.nitro || c?.nitro) ? 1 : 0;
    k.sobe = k.sobe || this.pulso('sobe');
    k.desce = k.desce || this.pulso('desce');
    this.buzina = !!(t.buzina || q.buzina || c?.buzina);
    this.atras = !!(t.atras || q.atras || c?.atras);
  }

  /** Tecla é tudo ou nada, volante não. Vai enchendo, e mais devagar qto mais rápido o carro. */
  rampa(alvo, v, dt, sens) {
    const vai = (4.6 - 2.5 * saturar(v / 45)) * sens, volta = 6.5, taxa = alvo === 0 || alvo * this.est < 0 ? volta : vai;
    this.est += limitar(alvo - this.est, -taxa * dt, taxa * dt);
  }
}
// RNCWEB
