// Mar do dia: altura, período e direção vêm do boletim; maré vem da tábua. A conta das ondas é a de verdade (dispersão e tudo).
import { gl, programa, criarTextura, criarAlvo, usarAlvo, telaCheia, assar, criarMalha, desenhar, gerarMips } from '../motor/gl.js';
import { sorteador, limitar } from '../base/matematica.js';
import { baixar } from '../base/baixar.js';

const G = 9.81, SETORES = 12, ONDAS = 30;
const mod = (a, n) => ((a % n) + n) % n;

export default class Mar {
  constructor(mundo, nivel) {
    this.mundo = mundo;
    const leve = nivel.luzCor < 2048, L = leve ? 128 : 256, RAIOS = (this.raios = leve ? 92 : 160), FATIAS = leve ? 144 : 252;
    this.onda = criarTextura({ formato: 'RGBA16F', tipo: 'lista', larg: L, alt: L, prof: 3, niveis: 'todos', borda: 'repete', aniso: Math.min(nivel.aniso, 4) });
    this.alvos = [0, 1, 2].map((c) => criarAlvo({ cor: [this.onda], camada: c }));
    this.espuma = assar('espuma_assar', { aniso: Math.min(nivel.aniso, 8) });
    this.p = { onda: programa('mar_onda'), mar: programa('mar', { SSR: nivel.ssr, SOMBRA_LEVE: true }) };
    this.lados = [128, 11, 2.7];
    this.dados = this.lados.map(() => new Float32Array(ONDAS * 4));
    this.fase = 0;
    this.t = 0;
    this.abrigo = null;
    const v = new Uint16Array((RAIOS + 1) * (FATIAS + 1) * 2), idx = [];
    for (let r = 0; r <= RAIOS; r++) for (let a = 0; a <= FATIAS; a++) { const o = (r * (FATIAS + 1) + a) * 2; v[o] = Math.round((r / RAIOS) * 65535); v[o + 1] = Math.round((a / FATIAS) * 65535); }
    for (let s = 0; s < SETORES; s++) for (let r = 0; r < RAIOS; r++) for (let a = (s * FATIAS) / SETORES; a < ((s + 1) * FATIAS) / SETORES; a++) { const p = r * (FATIAS + 1) + a, q = p + FATIAS + 1; idx.push(p, p + 1, q + 1, p, q + 1, q); }
    this.malha = criarMalha([{ dados: v, passo: 4, campos: [[0, 2, gl.UNSIGNED_SHORT, 0, true]] }], new Uint16Array(idx));
    this.porSetor = idx.length / SETORES;
    this.espectro(0.8, 7, 100, 4);
  }

  /** Mapa grosso de quanto cada lugar enxerga o oceano. Baía e canal não têm onda, só marola. */
  async carregar(url = '') {
    const r = await baixar(`${url}mapa/abrigo.bin`).catch(() => null);
    if (!r) return;
    const b = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), d = new DataView(b.buffer);
    this.abrigo = { x0: d.getInt32(0, true), z0: d.getInt32(4, true), l: d.getInt32(8, true), a: d.getInt32(12, true), passo: d.getInt32(16, true) };
    this.tAbrigo = criarTextura({ formato: 'R8', larg: this.abrigo.l, alt: this.abrigo.a, dados: b.subarray(20) });
    const a = (this.mundo.abrigo = { ...this.abrigo, tex: this.tAbrigo });
    this.mundo.aberto = (x, z) => { const i = Math.floor((x - a.x0) / a.passo), j = Math.floor((z - a.z0) / a.passo); return i < 0 || j < 0 || i >= a.l || j >= a.a ? 1 : b[20 + j * a.l + i] / 255; };
  }

  /** hs em m, tp em s, dir = de onde vem a ondulação (graus), vento em m/s e de onde ele sopra */
  espectro(hs, tp, dir, vento, sopra = dir) {
    const k = `${hs.toFixed(1)}|${Math.round(tp * 2)}|${Math.round(dir / 10)}|${Math.round(vento)}|${Math.round(sopra / 15)}`;
    if (k === this.chave) return;
    this.chave = k;
    const rnd = sorteador(280), rumo = [dir, sopra].map((g) => ((g + 180) * Math.PI) / 180), wp = 6.2831853 / limitar(tp, 3, 16);
    this.hs = hs;
    this.tp = limitar(tp, 4, 14);
    [[0.42, 2.6], [2.3, 9], [8, 25]].forEach(([w0, w1], c) => {
      const L = this.lados[c], d = this.dados[c];
      let e = 0;
      for (let i = 0; i < ONDAS; i++) {
        const a = Math.log(w0), b = Math.log(w1), wa = Math.exp(a + ((b - a) * i) / ONDAS), wb = Math.exp(a + ((b - a) * (i + 1)) / ONDAS), w = Math.exp(a + ((b - a) * (i + rnd())) / ONDAS);
        const S = c ? 0 : 0.0081 * G * G * w ** -5 * Math.exp(-1.25 * (wp / w) ** 4) * 3.3 ** Math.exp(-((w - wp) ** 2) / (2 * (w > wp ? 0.09 : 0.07) ** 2 * wp * wp));
        const abre = c ? 1.5 : 0.35 + 0.35 * Math.min(w / wp, 3), ang = rumo[c ? 1 : 0] + (rnd() + rnd() + rnd() - 1.5) * abre, num = (w * w) / G;
        let kx = Math.round((num * Math.sin(ang) * L) / 6.2831853), kz = Math.round((-num * Math.cos(ang) * L) / 6.2831853);
        if (!kx && !kz) kx = 1;
        const kr = (6.2831853 * Math.hypot(kx, kz)) / L;
        // da marola pra baixo quem manda é a declividade (Cox e Munk): 40% dela mora na onda de braço, 60% no arrepio de palmo
        const amp = c ? Math.sqrt((2 * (c > 1 ? 0.6 : 0.4) * (0.003 + 0.00512 * vento)) / ONDAS) / kr : Math.sqrt(2 * S * (wb - wa));
        d.set([kx, kz, amp, rnd() * 6.2831853], i * 4);
        e += amp * amp * 0.5;
      }
      if (!c) { const f = hs / 4 / Math.sqrt(Math.max(e, 1e-6)); for (let i = 0; i < ONDAS; i++) d[i * 4 + 2] *= f; }
      this[`w${c}`] = Float32Array.from({ length: ONDAS }, (_, i) => { const k = (6.2831853 * Math.hypot(d[i * 4], d[i * 4 + 1])) / L; return Math.sqrt(G * k + 7.4e-5 * k ** 3); });
      this[`f${c}`] = Float32Array.from({ length: ONDAS }, (_, i) => d[i * 4 + 3]);
    });
  }

  quadro(cam, dt, est) {
    const c = est.clima;
    this.espectro(c.onda ?? 0.8, c.ondaT ?? 7, c.ondaDir ?? 100, c.vento ?? 4, c.direcao ?? 60);
    this.t += dt;
    this.fase = (this.fase + dt / this.tp) % 4096;
    this.espuma.pintar();
    const p = this.p.onda.usar();
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    for (let q = 0; q < 3; q++) {
      const d = this.dados[q], w = this[`w${q}`], f = this[`f${q}`];
      for (let i = 0; i < ONDAS; i++) d[i * 4 + 3] = (f[i] + w[i] * this.t) % 6.2831853;
      usarAlvo(this.alvos[q]);
      p.vs('uOnda', d).v2('uLado', this.lados[q], q ? 1 : 0);
      telaCheia();
    }
    gerarMips(this.onda);
  }

  /** Desenhado depois do chão, com transparência só na beiradinha. */
  opaco(cam) {
    const pos = cam.pos, a = this.abrigo, p = this.p.mar.usar();
    p.tex('tOnda', this.onda).tex('tEspuma', this.espuma).tex('tAbrigo', this.tAbrigo ?? (this.nada ??= criarTextura({ formato: 'R8', larg: 1, alt: 1, dados: new Uint8Array([255]) }))).v4('uPraia', this.hs, this.tp, this.fase, this.raios);
    if (a) p.v4('uAbrigoL', pos[0] - a.x0, pos[2] - a.z0, 1 / (a.l * a.passo), 1 / (a.a * a.passo)); else p.v4('uAbrigoL', 0, 0, 0, 0);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    // alpha quebrado de novo: avisa o TAA que água não para quieta, senão ele alisa a marola toda
    gl.blendColor(0, 0, 0, 0.35);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.CONSTANT_ALPHA, gl.ZERO);
    const f = Math.atan2(cam.frente[2], cam.frente[0]), abre = Math.atan(Math.tan(cam.fov / 2) * (cam.aspecto ?? 2)) + Math.PI / SETORES + 0.15, inclina = Math.abs(cam.frente[1]) > 0.75;
    for (let s = 0; s < SETORES; s++) {
      const m = ((s + 0.5) / SETORES) * 6.2831853, d = Math.abs(mod(m - f + Math.PI, 6.2831853) - Math.PI);
      if (d < abre || inclina) desenhar(this.malha, s * this.porSetor, this.porSetor);
    }
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
  }
}
// RNCWEB
