// Relógio do painel. A arte é desenhada uma vez só, qdo vc senta; ponteiro, dígito e luz-espia são conta no sombreador, então não trava nem em celular velho.
import { criarTextura, gerarMips, preencher, recortar } from '../motor/gl.js';
import { aproximar, limitar, misturar, saturar } from '../base/matematica.js';

const L = 1024, TIRA = 920, CEL = [64, 96], GLIFOS = '0123456789RN- ', AGULHAS = 6, DIGITOS = 6, ESPIAS = 8, TAU = Math.PI * 2;
const rad = (g) => (g * Math.PI) / 180, polar = (cx, cy, r, g) => [cx + Math.sin(rad(g)) * r, cy - Math.cos(rad(g)) * r];
const letra = (x, t, px, py, tam, cor, { peso = 800, estica = 0.86, alinha = 'center' } = {}) => {
  x.save();
  x.translate(px, py);
  x.scale(estica, 1);
  x.font = `${peso} ${tam}px Overpass, "Arial Narrow", Arial, sans-serif`;
  x.textAlign = alinha;
  x.textBaseline = 'middle';
  x.fillStyle = cor;
  x.fillText(t, 0, tam * 0.06);
  x.restore();
};
const roda = (x, cx, cy, r, cor) => { x.fillStyle = cor; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill(); };
const arco = (x, cx, cy, r, a, b, grosso, cor) => { x.strokeStyle = cor; x.lineWidth = grosso; x.beginPath(); x.arc(cx, cy, r, rad(a - 90), rad(b - 90)); x.stroke(); };
const caixa = (x, a, b, l, h, r, cor) => { x.fillStyle = cor; x.beginPath(); x.roundRect(a, b, l, h, r); x.fill(); };
const ESPIA = {
  seta: (x, r) => { x.fillStyle = '#24d05a'; x.beginPath(); for (const s of [1, -1]) { x.moveTo(s * r, 0); x.lineTo(s * r * 0.35, -r * 0.6); x.lineTo(s * r * 0.35, r * 0.6); } x.fill(); },
  farol: (x, r) => { x.fillStyle = x.strokeStyle = '#2f8dff'; x.beginPath(); x.arc(r * 0.05, 0, r * 0.6, -Math.PI / 2, Math.PI / 2); x.fill(); x.lineWidth = r * 0.16; for (const k of [-0.42, 0, 0.42]) { x.beginPath(); x.moveTo(-r * 0.9, k * r); x.lineTo(-r * 0.15, k * r); x.stroke(); } },
  oleo: (x, r) => { x.fillStyle = '#ff3326'; x.fillRect(-r * 0.55, -r * 0.2, r * 1.1, r * 0.62); x.fillRect(-r * 0.2, -r * 0.5, r * 0.16, r * 0.4); x.beginPath(); x.moveTo(r * 0.5, 0); x.lineTo(r, -r * 0.42); x.lineTo(r * 0.55, r * 0.35); x.fill(); },
  bateria: (x, r) => { x.fillStyle = '#ff3326'; x.fillRect(-r * 0.8, -r * 0.35, r * 1.6, r * 0.9); x.fillRect(-r * 0.6, -r * 0.6, r * 0.35, r * 0.3); x.fillRect(r * 0.25, -r * 0.6, r * 0.35, r * 0.3); },
  mao: (x, r) => { arco(x, 0, 0, r * 0.62, 0, 360, r * 0.18, '#ff3326'); letra(x, '!', 0, 0, r * 1.05, '#ff3326', { peso: 900 }); },
  escorrega: (x, r) => { x.strokeStyle = '#ffb01c'; x.lineWidth = r * 0.17; for (const s of [-0.45, 0.45]) { x.beginPath(); x.moveTo(s * r, r * 0.8); x.bezierCurveTo(s * r - r * 0.5, r * 0.45, s * r + r * 0.5, r * 0.3, s * r, 0); x.stroke(); } x.fillStyle = '#ffb01c'; x.fillRect(-r * 0.75, -r * 0.6, r * 1.5, r * 0.45); },
};

/** Caneta de um relógio: desenha no papel e anota o que se mexe. */
class Face {
  constructor(x, d, ox, oy, l, h) { Object.assign(this, { x, d, ox, oy, l, h }); }
  fundo(c0, c1 = c0) { const { x, l, h } = this, g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, c0); g.addColorStop(1, c1); x.fillStyle = g; x.fillRect(0, 0, l, h); }
  /** escala redonda: de a0 até a1 em graus, 0 é meio-dia */
  escala(cx, cy, r, max, passo, { a0 = -126, a1 = 126, meio = 5, cor = '#f2f1ea', num = (v) => v, tam = r * 0.17, alerta = 1e9, dentro = 0.7, grosso = 1, vermelho = '#e02418', cada = 1 } = {}) {
    const { x } = this, em = (v) => a0 + ((a1 - a0) * v) / max;
    if (alerta < max) arco(x, cx, cy, r * 0.955, em(alerta), a1, r * 0.06, vermelho);
    for (let v = 0, k = 0; v <= max + 1e-6; v += passo / meio, k++) {
      const g = em(v), forte = k % meio === 0, a = polar(cx, cy, r, g), b = polar(cx, cy, r * (forte ? 0.865 : 0.93), g);
      x.strokeStyle = v >= alerta - 1e-6 ? vermelho : cor;
      x.lineWidth = r * (forte ? 0.026 : 0.012) * grosso;
      x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.stroke();
      if (forte && (k / meio) % cada === 0) { const p = polar(cx, cy, r * dentro, g); letra(x, num(Math.round(v * 100) / 100), ...p, tam, v >= alerta - 1e-6 ? vermelho : cor); }
    }
    return this;
  }
  /** ponteiro preso numa leitura de 0 a 1 */
  agulha(cx, cy, r, a0, a1, le, cor = [1, 0.16, 0.05], { grosso = 0.03, miolo = 0.13 } = {}) { this.d.agulhas.push({ x: this.ox + cx, y: this.oy + cy, r, a0, a1, le, cor, grosso: grosso * r, miolo: miolo * r }); return this; }
  numero(cx, cy, h, casas, le, vao = 0.6) { for (let k = 0; k < casas; k++) this.d.digitos.push({ x: this.ox + cx + (k - casas / 2) * h * vao, y: this.oy + cy - h / 2, h, casa: casas - 1 - k, le }); return this; }
  espia(nome, cx, cy, r, le = nome) { const { x } = this; x.save(); x.translate(cx, cy); ESPIA[nome](x, r); x.restore(); this.d.espias.push({ x: this.ox + cx, y: this.oy + cy, r: r * 1.15, le }); return this; }
  barra(a, b, l, h, le, vermelho = 2, gomos = 24) { this.d.barra = { x: this.ox + a, y: this.oy + b, l, h, le, vermelho, gomos }; return this; }
  /** sombra do capuz em cima e um tico de volume na chapa */
  capuz(f = 0.55) { const { x, l, h } = this, g = x.createLinearGradient(0, 0, 0, h * 0.42); g.addColorStop(0, `rgb(0 0 0 / ${f})`); g.addColorStop(1, 'rgb(0 0 0 / 0)'); x.fillStyle = g; x.fillRect(0, 0, l, h); }
  odometro(cx, cy, h, km, claro) {
    const t = String(Math.floor(km * 10) % 1e6).padStart(6, '0'), l = h * 0.72, { x } = this;
    x.fillStyle = '#050505'; x.fillRect(cx - l * 3 - 3, cy - h / 2 - 3, l * 6 + 6, h + 6);
    for (let k = 0; k < 6; k++) { const u = k === 5, g = x.createLinearGradient(0, cy - h / 2, 0, cy + h / 2); for (const [p, v] of [[0, 0.35], [0.5, 1], [1, 0.35]]) g.addColorStop(p, u ? `rgb(${210 * v} ${205 * v} ${190 * v})` : claro ? `rgb(${225 * v} ${222 * v} ${212 * v})` : `rgb(${36 * v} ${36 * v} ${38 * v})`); x.fillStyle = g; x.fillRect(cx - l * 3 + k * l + 1, cy - h / 2, l - 2, h); letra(x, t[k], cx - l * 3 + (k + 0.5) * l, cy, h * 0.8, u ? '#c0170e' : claro ? '#141414' : '#ecebe4'); }
    return this;
  }
}

const TANQUE = { a0: -50, a1: 50 }, temp = (v) => ['F', '', 'Q'][Math.round(v * 2)], comb = (v) => ['0', '½', '1'][Math.round(v * 2)];
const pequeno = (f, cx, cy, r, rot, le, cor, ag) => { f.escala(cx, cy, r, 1, 0.5, { ...TANQUE, meio: 2, num: rot, cor, tam: r * 0.3, dentro: 0.62, alerta: le === 'temp' ? 0.88 : 1e9, grosso: 1.8 }).agulha(cx, cy, r * 0.9, le === 'temp' ? -50 : -50, 50, le, ag, { grosso: 0.055, miolo: 0.2 }); };

/** Um desenho por relógio, na mesma ordem que o conversor pendurou. l e h já vêm na proporção da peça. */
const FACES = {
  besouro: [(f, m) => {
    const { l, x } = f, c = l / 2;
    f.fundo('#0b0b0b'); roda(x, c, c, c * 0.99, '#1b1c1c'); roda(x, c, c, c * 0.62, '#121313');
    f.escala(c, c, c * 0.95, 160, 20, { meio: 4, tam: c * 0.165, dentro: 0.72, a0: -132, a1: 132 });
    letra(x, 'km/h', c, c * 0.62, c * 0.11, '#d8d6cc', { peso: 600 }); f.odometro(c, c * 1.32, c * 0.15, m.km, true);
    f.espia('seta', c, c * 1.55, c * 0.075).espia('oleo', c * 0.72, c * 1.56, c * 0.07).espia('farol', c * 1.28, c * 1.56, c * 0.07);
    pequeno(f, c, c * 1.93, c * 0.24, comb, 'tanque', '#e8e6dc', [0.9, 0.88, 0.8]);
    f.agulha(c, c, c * 0.84, -132, 132, 'vel160', [0.92, 0.9, 0.84]);
  }],
  mare: [(f, m) => {
    const { l, h, x } = f, r = h * 0.46, y = h * 0.52, e = l * 0.2, d = l * 0.8;
    f.fundo('#0a0a0b', '#121213');
    for (const c of [e, d]) { roda(x, c, y, r * 1.03, '#2a2a2b'); roda(x, c, y, r, '#101011'); }
    f.escala(e, y, r * 0.95, 180, 20, { tam: r * 0.17, dentro: 0.7, meio: 4 }).escala(d, y, r * 0.95, 8, 1, { tam: r * 0.23, alerta: 6.7, dentro: 0.68, meio: 4 });
    letra(x, 'km/h', e, y + r * 0.42, r * 0.14, '#cfccc0', { peso: 600 }); letra(x, 'rpm x1000', d, y + r * 0.42, r * 0.13, '#cfccc0', { peso: 600 }); f.odometro(e, y + r * 0.68, r * 0.17, m.km);
    pequeno(f, l * 0.425, h * 0.42, h * 0.22, comb, 'tanque', '#f2f1ea', [1, 0.3, 0.04]); pequeno(f, l * 0.575, h * 0.42, h * 0.22, temp, 'temp', '#f2f1ea', [1, 0.3, 0.04]);
    f.espia('seta', l * 0.5, h * 0.62, h * 0.06).espia('oleo', l * 0.42, h * 0.8, h * 0.06).espia('mao', l * 0.5, h * 0.8, h * 0.07).espia('farol', l * 0.58, h * 0.8, h * 0.06);
    f.agulha(e, y, r * 0.86, -126, 126, 'vel180', [1, 0.3, 0.04]).agulha(d, y, r * 0.86, -126, 126, 'giro8', [1, 0.3, 0.04]);
    f.capuz();
  }],
  itaunas: [(f, m) => {
    const { l, h, x } = f, r = h * 0.47, y = h * 0.53, e = l * 0.29, d = l * 0.71;
    f.fundo('#101214', '#0c0d0e');
    f.escala(e, y, r * 0.95, 200, 20, { tam: r * 0.16, dentro: 0.71, meio: 4 }).escala(d, y, r * 0.95, 7, 1, { tam: r * 0.23, alerta: 5.5, dentro: 0.68, meio: 4 });
    letra(x, 'km/h', e, y + r * 0.4, r * 0.14, '#cfd2d4', { peso: 600 }); letra(x, 'rpm x1000', d, y + r * 0.4, r * 0.13, '#cfd2d4', { peso: 600 }); f.odometro(e, y + r * 0.68, r * 0.17, m.km);
    pequeno(f, l * 0.075, h * 0.62, h * 0.24, comb, 'tanque', '#f2f1ea', [1, 0.34, 0.05]); pequeno(f, l * 0.925, h * 0.62, h * 0.24, temp, 'temp', '#f2f1ea', [1, 0.34, 0.05]);
    letra(x, '4x4', l * 0.5, h * 0.2, h * 0.11, '#ffb01c', { peso: 900 });
    f.espia('seta', l * 0.5, h * 0.4, h * 0.065).espia('mao', l * 0.5, h * 0.58, h * 0.065).espia('oleo', l * 0.5, h * 0.74, h * 0.06).espia('farol', l * 0.5, h * 0.9, h * 0.055);
    f.agulha(e, y, r * 0.86, -126, 126, 'vel200', [1, 0.34, 0.05]).agulha(d, y, r * 0.86, -126, 126, 'giro7', [1, 0.34, 0.05]);
    f.capuz(0.4);
  }],
  firma: [(f, m) => {
    const { l, h, x } = f, r = h * 0.5, y = h * 0.55, e = l * 0.5, d = l * 0.83;
    f.fundo('#0d0e0f', '#131415');
    f.escala(e, y, r * 0.95, 220, 20, { tam: r * 0.155, dentro: 0.72, meio: 4, a0: -118, a1: 118 }).escala(d, y, r * 0.88, 8, 1, { tam: r * 0.2, alerta: 7, dentro: 0.68, meio: 4, a0: -118, a1: 118 });
    letra(x, 'km/h', e, y + r * 0.34, r * 0.14, '#cfd2d4', { peso: 600 }); letra(x, 'rpm x1000', d, y + r * 0.36, r * 0.12, '#cfd2d4', { peso: 600 }); f.odometro(e, y + r * 0.62, r * 0.17, m.km);
    pequeno(f, l * 0.11, h * 0.5, h * 0.27, comb, 'tanque', '#f2f1ea', [1, 0.3, 0.04]); pequeno(f, l * 0.245, h * 0.5, h * 0.27, temp, 'temp', '#f2f1ea', [1, 0.3, 0.04]);
    f.espia('mao', l * 0.08, h * 0.78, h * 0.07).espia('oleo', l * 0.145, h * 0.78, h * 0.065).espia('bateria', l * 0.21, h * 0.78, h * 0.06).espia('seta', l * 0.275, h * 0.78, h * 0.065).espia('farol', l * 0.665, h * 0.2, h * 0.055);
    f.agulha(e, y, r * 0.86, -118, 118, 'vel220', [1, 0.3, 0.04]).agulha(d, y, r * 0.8, -118, 118, 'giro8', [1, 0.3, 0.04]);
    f.capuz();
  }],
  canela: [(f, m) => {
    const { l, x } = f, c = l / 2;
    f.fundo('#0a0a0a'); f.escala(c, c, c * 0.95, 260, 20, { meio: 4, tam: c * 0.14, dentro: 0.73, cor: '#efe6c8', a0: -130, a1: 130 });
    letra(x, 'km/h', c, c * 0.62, c * 0.11, '#d6cda9', { peso: 600 }); f.odometro(c, c * 1.4, c * 0.16, m.km); f.espia('seta', c, c * 1.7, c * 0.08);
    f.agulha(c, c, c * 0.85, -130, 130, 'vel260', [0.95, 0.1, 0.03]);
  }, (f) => {
    const { l, x } = f, c = l / 2;
    f.fundo('#0a0a0a'); f.escala(c, c, c * 0.95, 7, 1, { meio: 4, tam: c * 0.2, dentro: 0.7, cor: '#efe6c8', alerta: 5.8, a0: -130, a1: 130 });
    letra(x, 'rpm x1000', c, c * 0.62, c * 0.1, '#d6cda9', { peso: 600 }); letra(x, 'V8', c, c * 1.48, c * 0.26, '#c5281a', { peso: 900 });
    f.agulha(c, c, c * 0.85, -130, 130, 'giro7', [0.95, 0.1, 0.03]);
  }, (f) => { const c = f.l / 2; f.fundo('#0a0a0a'); pequeno(f, c, c * 1.35, c * 1.05, comb, 'tanque', '#efe6c8', [0.95, 0.1, 0.03]); f.espia('oleo', c, c * 1.75, c * 0.16); },
  (f) => { const c = f.l / 2; f.fundo('#0a0a0a'); pequeno(f, c, c * 1.35, c * 1.05, temp, 'temp', '#efe6c8', [0.95, 0.1, 0.03]); f.espia('farol', c, c * 1.75, c * 0.16); }],
  moreno: [(f) => {
    const { l, h, x } = f, r = h * 0.47, y = h * 0.52, d = l * 0.27;
    f.fundo('#04070d', '#0a1424'); f.tela = 1;
    arco(x, d, y, r * 0.97, -130, 130, r * 0.05, '#17324f'); f.escala(d, y, r * 0.93, 8, 1, { tam: r * 0.22, alerta: 6.6, dentro: 0.7, meio: 4, a0: -130, a1: 130, cor: '#dfeaf5' });
    letra(x, 'x1000', d, y + r * 0.72, r * 0.13, '#7f97b0', { peso: 600 }); f.numero(d, y, r * 0.62, 1, 'marcha');
    f.numero(l * 0.66, h * 0.42, h * 0.5, 3, 'kmh'); letra(x, 'km/h', l * 0.66, h * 0.76, h * 0.11, '#9db2c8', { peso: 600 });
    pequeno(f, l * 0.92, h * 0.4, h * 0.2, comb, 'tanque', '#dfeaf5', [1, 0.2, 0.06]); pequeno(f, l * 0.92, h * 0.78, h * 0.2, temp, 'temp', '#dfeaf5', [1, 0.2, 0.06]);
    f.espia('seta', l * 0.66, h * 0.13, h * 0.055).espia('escorrega', l * 0.5, h * 0.88, h * 0.065).espia('farol', l * 0.58, h * 0.88, h * 0.055).espia('mao', l * 0.74, h * 0.88, h * 0.065);
    f.agulha(d, y, r * 0.9, -130, 130, 'giro8', [1, 0.12, 0.05], { miolo: 0 });
  }, 'multimidia'],
  agha: [(f) => {
    const { l, h, x } = f;
    f.fundo('#030303', '#0c0c0e'); f.tela = 1;
    f.barra(l * 0.05, h * 0.07, l * 0.9, h * 0.13, 'giro9', 0.88, 30);
    f.numero(l * 0.5, h * 0.62, h * 0.68, 1, 'marcha'); f.numero(l * 0.2, h * 0.56, h * 0.36, 3, 'kmh', 0.58); letra(x, 'km/h', l * 0.2, h * 0.84, h * 0.12, '#a9a9ad', { peso: 600 });
    pequeno(f, l * 0.8, h * 0.62, h * 0.3, (v) => ['', 'turbo', ''][Math.round(v * 2)], 'turbo', '#ececf0', [1, 0.72, 0.02]);
    f.espia('seta', l * 0.36, h * 0.86, h * 0.06).espia('escorrega', l * 0.64, h * 0.86, h * 0.07).espia('oleo', l * 0.8, h * 0.88, h * 0.055);
  }],
  colibri: [(f) => {
    const { l, h, x } = f;
    f.fundo('#02050a', '#060d16'); f.tela = 1;
    f.barra(l * 0.04, h * 0.08, l * 0.92, h * 0.12, 'giro9', 0.93, 40);
    for (const v of [1, 3, 5, 7, 9]) letra(x, v, l * (0.04 + 0.92 * v / 9) - h * 0.04, h * 0.28, h * 0.1, '#8fb0c4', { peso: 600 });
    f.numero(l * 0.44, h * 0.62, h * 0.5, 3, 'kmh', 0.6); letra(x, 'km/h', l * 0.655, h * 0.76, h * 0.11, '#8fb0c4', { peso: 600 });
    f.numero(l * 0.17, h * 0.62, h * 0.56, 1, 'marcha');
    pequeno(f, l * 0.86, h * 0.62, h * 0.28, (v) => ['', 'turbo', ''][Math.round(v * 2)], 'turbo', '#e4f1fa', [0.1, 0.8, 0.62]);
    f.espia('seta', l * 0.3, h * 0.9, h * 0.055).espia('escorrega', l * 0.58, h * 0.9, h * 0.065).espia('farol', l * 0.69, h * 0.9, h * 0.05);
  }, 'multimidia'],
};
const NOVO = { moreno: 1, agha: 1, colibri: 1 }, LUZ = { besouro: [1, 0.86, 0.6], mare: [0.55, 1, 0.66], itaunas: [0.6, 1, 0.75], firma: [0.55, 1, 0.6], canela: [0.62, 0.95, 1] };
export class Mostrador {
  constructor(nivel, info) {
    this.info = info ?? (() => ({}));
    this.n = nivel.sombraLeve ? 512 : L;
    this.tex = criarTextura({ formato: 'SRGB8_ALPHA8', larg: this.n, alt: this.n, niveis: 'todos', aniso: nivel.aniso });
    const c = (this.papel = document.createElement('canvas'));
    c.width = c.height = this.n;
    this.x = c.getContext('2d', { willReadFrequently: true });
    this.leitura = { tanque: 0.72, temp: 0.12, marcha: 1, boia: 0 };
    Promise.all([600, 800, 900].map((p) => document.fonts.load(`${p} 30px Overpass`))).then(() => { this.id = null; }).catch(() => {});
  }

  /** Senta em outro carro, desenha outro painel. */
  montar(id, meta) {
    const { x, n } = this, m = this.info(), d = (this.d = { agulhas: [], digitos: [], espias: [], barra: null, cantos: [], tela: 0, multi: null });
    const pra = meta.relogio.map(({ n: [a, b, c] }) => { const h = Math.hypot(a, c) || 1, u = [c / h, 0, -a / h]; return { u, v: [b * u[2], c * u[0] - a * u[2], -b * u[0]] }; });
    d.eixos = [meta.relogio.flatMap((r) => [...r.c, 1 / r.larg]), meta.relogio.flatMap((r, i) => [...pra[i].u, 1 / r.alto]), pra.flatMap((q) => [...q.v, 0])];
    this.id = id;
    x.setTransform(n / L, 0, 0, n / L, 0, 0);
    x.globalCompositeOperation = 'source-over';
    x.fillStyle = '#000';
    x.fillRect(0, 0, L, L);
    let ox = 0, oy = 0, linha = 0;
    const faces = FACES[id] ?? [], teto = TIRA - 6, total = meta.relogio.reduce((s, r) => s + (r.larg / r.alto > 1.4 ? (r.alto / r.larg) * L : 0), 0), k = Math.min(1, teto / Math.max(total, 1));
    meta.relogio.forEach((r, i) => {
      const prop = r.larg / r.alto, larga = prop > 1.4, cabe = oy + (ox ? linha + 4 : 0), l = Math.floor(larga ? L * k : Math.min(i < 2 ? 500 : 250, (teto - cabe) * prop)), h = Math.floor(l / prop);
      if (ox + l > L) { ox = 0; oy += linha + 4; linha = 0; }
      x.save(); x.translate(ox, oy); x.beginPath(); x.rect(0, 0, l, h); x.clip();
      const f = new Face(x, d, ox, oy, l, h);
      if (faces[i] === 'multimidia') { d.multi = { x: ox, y: oy, l, h }; f.fundo('#05080c'); } else faces[i]?.(f, m);
      x.restore();
      d.tela ||= f.tela ?? 0;
      d.cantos.push(ox / L, oy / L, l / L, h / L);
      ox += l + 4;
      linha = Math.max(linha, h);
    });
    [...GLIFOS].forEach((g, i) => letra(x, g, (i + 0.5) * CEL[0], TIRA + CEL[1] / 2, CEL[1] * 0.98, '#fff', { peso: 900, estica: 0.94 }));
    this.minuto = null;
    preencher(this.tex, this.papel);
    gerarMips(this.tex);
  }

  /** Tela do meio: hora certa, tempo lá fora e a rádio. Redesenha uma vez por minuto, ninguém olha mais do que isso. */
  multimidia() {
    const q = this.d.multi, m = this.info(), chave = `${m.relogio}|${m.radio}|${Math.round(m.temp)}|${m.ceu}`;
    if (!q || chave === this.minuto) return;
    this.minuto = chave;
    const { x, n } = this, k = n / L, { l, h } = q;
    x.save(); x.translate(q.x, q.y); x.beginPath(); x.rect(0, 0, l, h); x.clip();
    const g = x.createLinearGradient(0, 0, l, h); g.addColorStop(0, '#0b3f8c'); g.addColorStop(0.55, '#0a2348'); g.addColorStop(1, '#06101f'); x.fillStyle = g; x.fillRect(0, 0, l, h);
    const pe = h > l, u = pe ? l * 0.62 : h, m0 = l * 0.06, grau = `${Math.round(m.temp ?? 26)}°`;
    letra(x, m.relogio ?? '', m0, u * 0.24, u * 0.32, '#f7f8f5', { peso: 900, alinha: 'left' });
    letra(x, grau, l - m0, u * (pe ? 0.24 : 0.2), u * (pe ? 0.32 : 0.22), '#f7f8f5', { alinha: 'right' });
    letra(x, m.ceu ?? '', l - m0, u * (pe ? 0.5 : 0.4), u * 0.1, '#c4d4ea', { peso: 600, alinha: 'right' });
    caixa(x, m0 * 0.8, h * (pe ? 0.42 : 0.54), l - m0 * 1.6, h * (pe ? 0.5 : 0.38), u * 0.05, 'rgb(4 10 20 / .62)');
    letra(x, m.radio ?? 'Rádio desligado', m0 * 1.6, h * (pe ? 0.55 : 0.67), u * 0.12, '#f7f8f5', { alinha: 'left' });
    letra(x, m.lugar ?? '', m0 * 1.6, h * (pe ? 0.66 : 0.81), u * 0.09, '#f6b400', { peso: 600, alinha: 'left' });
    x.restore();
    const a = [q.x, q.y, l, h].map((v) => Math.floor(v * k));
    recortar(this.tex, 0, ...a, x.getImageData(...a).data);
    gerarMips(this.tex);
  }

  quadro(dt, boneco, meta) {
    if (this.id !== boneco.m) this.montar(boneco.m, meta);
    const c = boneco.carro, r = this.leitura, on = c.ligado ? 1 : 0, kmh = c.vel * 3.6, tu = c.f.motor.turbo;
    r.partida = (r.partida ?? 0) + dt;
    // boia do tanque balança na curva, igualzinho carro velho. o novo tem amortecedor
    r.boia = aproximar(r.boia, NOVO[boneco.m] ? 0 : limitar((c.gx + c.gz * 0.5) * 0.09, -0.12, 0.12), 2.2, dt);
    r.temp = aproximar(r.temp, on * (boneco.vapor > 0 ? 0.97 : 0.46 + 0.1 * saturar(c.gas * (c.rpm / c.f.motor.corte)) - 0.05 * saturar(c.vel / 45)), boneco.vapor > 0 ? 0.35 : 0.03, dt);
    r.giro = aproximar(r.giro ?? 0, c.rpm * on, NOVO[boneco.m] ? 30 : 14, dt);
    r.kmh = aproximar(r.kmh ?? 0, kmh, NOVO[boneco.m] ? 30 : 7, dt);
    r.turbo = aproximar(r.turbo ?? 0, tu ? saturar(c.sopro) : 0, 12, dt);
    r.numero = (r.troca = (r.troca ?? 0) - dt) < 0 ? ((r.troca = 0.09), Math.round(kmh)) : r.numero ?? 0; // dígito que muda 60x por segundo ninguém lê
    Object.assign(r, { marcha: c.marcha, on, seta: boneco.luz[2] || boneco.luz[3] ? 1 : 0, farol: boneco.alto && boneco.farol > 0.5 ? 1 : 0, oleo: c.ligado && !(boneco.vapor > 0) ? 0 : 1, bateria: on ? 0 : 1, mao: c.cmd.mao > 0.3 ? 1 : 0, escorrega: c.escAtivo || c.tcsAtivo ? 1 : 0, aceso: boneco.farol });
    if (this.d.multi) this.multimidia();
  }

  ler(q) {
    const r = this.leitura;
    if (q.startsWith('vel')) return saturar(r.kmh / +q.slice(3));
    if (q.startsWith('giro')) return saturar(r.giro / 1000 / +q.slice(4));
    if (q === 'tanque') return limitar(r.tanque * r.on + r.boia * r.on, 0.01, 1);
    return r[q] ?? 0;
  }

  glifo({ le, casa }) {
    const r = this.leitura;
    if (!r.on) return 13;
    if (le === 'marcha') return r.marcha < 0 ? 10 : r.marcha === 0 ? 11 : r.marcha;
    const v = Math.min(r.numero, 999), p = 10 ** casa;
    return casa && v < p ? 13 : Math.floor(v / p) % 10;
  }

  usar(p, meta, noite) {
    const { d, leitura: r } = this, enche = (l, n) => l.concat(Array(Math.max(0, n - l.length)).fill(0)).slice(0, n), luz = LUZ[this.id] ?? [1, 1, 1], b = d.barra;
    p.vs('uRelogioR', enche(d.cantos, 16)).vs('uRelogioC', enche(d.eixos[0], 16)).vs('uRelogioU', enche(d.eixos[1], 16)).vs('uRelogioV', enche(d.eixos[2], 16)).tex('tRelogio', this.tex);
    p.vs('uAgulha', enche(d.agulhas.flatMap((a) => [a.x, a.y, a.r, rad(misturar(a.a0, a.a1, this.ler(a.le)))]), AGULHAS * 4)).vs('uAgulhaC', enche(d.agulhas.flatMap((a) => [...a.cor, a.grosso + Math.round(a.miolo) * 100]), AGULHAS * 4));
    p.vs('uDigito', enche(d.digitos.flatMap((g) => [g.x, g.y, g.h, this.glifo(g)]), DIGITOS * 4)).vs('uEspia', enche(d.espias.flatMap((e) => [e.x, e.y, e.r, this.ler(e.le)]), ESPIAS * 4));
    p.vs('uBarra', b ? [b.x, b.y, b.l, b.h, this.ler(b.le), b.vermelho, b.gomos, r.on] : [0, 0, 0, 0, 0, 1, 1, 0]);
    // tela nova clareia sozinha de dia; lâmpada velha só aparece qdo escurece
    p.v4('uPainel', ...luz.map((v) => v * r.aceso * 9), d.tela * r.on * misturar(2300, 55, noite));
  }
}
// RNCWEB
