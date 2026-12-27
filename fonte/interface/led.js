// Matriz de LED igual à da lombada eletrônica e do relógio de rua: bolinha acesa, bolinha apagada, nada de fonte digital baixada da internet.
const G = {
  0: '0e11111111110e', 1: '040c040404040e', 2: '0e11010204081f', 3: '1f02040201110e', 4: '02060a121f0202', 5: '1f101e0101110e', 6: '0608101e11110e', 7: '1f010204080808', 8: '0e11110e11110e', 9: '0e11110f01020c',
  R: '1e11111e141211', N: '11191513111111', '-': '0000001f000000', ' ': '00000000000000', ':': '00040400040400', '°': '0c12120c000000', C: '0e11101010110e', '.': '00000000000c0c',
};
const LARG = { ':': 3, '°': 4 }, DESLOC = { ':': 1, '°': 1 };

export class Led {
  /** linhas = altura em bolinhas (7 da letra + barra de giro em cima, se tiver). */
  constructor(tela, { colunas, linhas = 7, cor = '#ffb21a', apagada = '#241a08' }) {
    Object.assign(this, { tela, colunas, linhas, cor, apagada, ctx: tela.getContext('2d'), antes: '' });
    this.medir();
  }

  medir() {
    const d = Math.min(devicePixelRatio || 1, 3), w = this.tela.clientWidth || this.colunas * 3;
    this.p = Math.max(2, Math.round((w * d) / this.colunas));
    this.tela.width = this.p * this.colunas;
    this.tela.height = this.p * this.linhas;
    this.bola = {};
    this.antes = '';
  }

  /** Bolinha pronta com o brilho vazando, senão vira desenho de caderno. */
  ponto(cor) {
    if (this.bola[cor]) return this.bola[cor];
    const p = this.p, c = document.createElement('canvas'), k = c.getContext('2d');
    c.width = c.height = p;
    if (cor === this.apagada) { k.fillStyle = cor; } else { const g = k.createRadialGradient(p / 2, p / 2, 0, p / 2, p / 2, p * 0.5); g.addColorStop(0, '#fff6dd'); g.addColorStop(0.38, cor); g.addColorStop(1, cor); k.fillStyle = g; }
    k.beginPath(); k.arc(p / 2, p / 2, p * 0.42, 0, 7); k.fill();
    return (this.bola[cor] = c);
  }

  static largura(t) { let n = 0; for (const c of t) n += (LARG[c] ?? 5) + 1; return n - 1; }

  /** pecas: [{ t, x, y, cor }] em bolinhas; barra: { n, de, vermelha } enche a primeira linha. */
  mostrar(pecas, barra) {
    const chave = pecas.map((q) => q.t + q.x + q.cor).join('|') + (barra ? `${barra.n}/${barra.corte}` : '');
    if (chave === this.antes) return;
    this.antes = chave;
    const { ctx, p, colunas: C, linhas: L } = this, m = (this.mapa ??= new Array(C * L)).fill(null);
    for (const q of pecas) {
      let x = q.x;
      for (const c of q.t) {
        const g = G[c] ?? G[' '], w = LARG[c] ?? 5, d = DESLOC[c] ?? 0;
        for (let l = 0; l < 7; l++) { const b = parseInt(g.substr(l * 2, 2), 16); for (let k = 0; k < w; k++) if (b & (1 << (4 - k - d))) { const cx = x + k, cy = (q.y ?? 0) + l; if (cx >= 0 && cx < C && cy < L) m[cy * C + cx] = q.cor ?? this.cor; } }
        x += w + 1;
      }
    }
    if (barra) for (let k = 0; k < C; k++) if (k < barra.n) m[k] = k >= barra.corte ? '#ff3a22' : this.cor;
    ctx.clearRect(0, 0, C * p, L * p);
    for (let i = 0; i < C * L; i++) if (!(barra && i >= C && i < C * 2)) ctx.drawImage(this.ponto(m[i] ?? this.apagada), (i % C) * p, Math.floor(i / C) * p);
  }
}
// RNCWEB
