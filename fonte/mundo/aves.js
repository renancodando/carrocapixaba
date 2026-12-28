// Bicho de pena. Praia sem urubu rodando lá em cima e sem pombo folgado no calçadão não é Espírito Santo.
import { gl, programa, criarMalha, desenhar } from '../motor/gl.js';
import { limitar, aproximar, aproximarAngulo, saturar } from '../base/matematica.js';

/** Bicho por seção: corpo torneado + duas asas de três pedaços + cauda. medidas em metro. */
function bicho({ env, corda, corpo, gordo, cabeca, bico, cauda, perna = 0, pata = 0, dorso, asa, ponta, cara, dedo = 0 }) {
  const v = [], i = [], por = (x, y, z, nx, ny, nz, c, s = 0) => v.push(x, y, z, nx, ny, nz, Math.sqrt(c[0]), Math.sqrt(c[1]), Math.sqrt(c[2]), s) / 10 - 1;
  const aneis = [[-corpo * 0.55, 0.12, 0], [-corpo * 0.3, 0.62, 0], [0, 1, 0], [corpo * 0.28, 0.8, 0.01], [corpo * 0.42, 0.44, 0.03], [corpo * 0.42 + cabeca, 0.42, 0.035], [corpo * 0.42 + cabeca * 1.8, 0.1, 0.03], [corpo * 0.42 + cabeca * 1.8 + bico, 0.015, 0.015]];
  aneis.forEach(([z, r, y], k) => { for (let a = 0; a < 6; a++) { const t = (a / 6) * 6.2832; por(Math.cos(t) * r * gordo, y + Math.sin(t) * r * gordo * 0.9, z, Math.cos(t), Math.sin(t), 0, k > 5 ? [0.35, 0.2, 0.04] : k > 3 ? cara : dorso); } });
  for (let k = 0; k < aneis.length - 1; k++) for (let a = 0; a < 6; a++) { const p = k * 6 + a, q = k * 6 + ((a + 1) % 6); i.push(p, q, p + 6, q, q + 6, p + 6); }
  const m = env / 2, perfil = [[gordo * 0.5, 0.5, -0.55, 0], [m * 0.36, 0.56, -0.5, 0.36], [m * 0.7, 0.4 - dedo * 0.05, -0.46, 0.7], [m, 0.02 - dedo * 0.12, -0.3 - dedo * 0.12, 1]];
  for (const l of [1, -1]) {
    const o = v.length / 10;
    for (const [x, f, t, s] of perfil) { const c = s > 0.68 ? ponta : asa; por(x * l, 0.02, f * corda, 0, 1, 0, c, Math.max(s, 0.02)); por(x * l, 0.015, t * corda, 0, 1, 0, c, Math.max(s, 0.02)); }
    for (let k = 0; k < 3; k++) { const a = o + k * 2; if (l > 0) i.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); else i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    if (dedo) for (let k = 0; k < 4; k++) { const x0 = m * (0.86 + k * 0.03), z = corda * (0.2 - k * 0.2), a = por(x0 * l, 0.018, z, 0, 1, 0, ponta, 0.9), b = por(x0 * l, 0.018, z - corda * 0.12, 0, 1, 0, ponta, 0.9), c = por((m + 0.12 - k * 0.02) * l, 0.03, z + corda * (0.12 - k * 0.1), 0, 1, 0, ponta, 1); i.push(a, b, c); }
  }
  const q = [por(-gordo * 0.35, 0.01, -corpo * 0.42, 0, 1, 0, dorso), por(gordo * 0.35, 0.01, -corpo * 0.42, 0, 1, 0, dorso), por(-cauda[0] / 2, 0, -corpo * 0.5 - cauda[1], 0, 1, 0, dorso), por(cauda[0] / 2, 0, -corpo * 0.5 - cauda[1], 0, 1, 0, dorso)];
  i.push(q[0], q[1], q[2], q[1], q[3], q[2]);
  if (perna) { const p = [por(-0.012, -0.01, -corpo * 0.4, 0, 1, 0, [0.02, 0.02, 0.02]), por(0.012, -0.01, -corpo * 0.4, 0, 1, 0, [0.02, 0.02, 0.02]), por(0, -0.02, -corpo * 0.5 - perna, 0, 1, 0, [0.02, 0.02, 0.02])]; i.push(p[0], p[1], p[2]); }
  // pata de quem pousa: s negativo avisa o shader pra ela ficar em pé enquanto o corpo se abaixa pra bicar
  const ROSA = [0.36, 0.1, 0.08];
  if (pata) for (const l of [1, -1]) for (const [x, z] of [[0.004, 0], [0, 0.004]]) {
    const X = l * gordo * 0.42, p = [[-x, 0, -z], [x, 0, z], [-x, -pata, -z], [x, -pata, z]].map(([a, y, b]) => por(X + a, y, b, l, 0.3, 0, ROSA, -1)), d = [por(X - 0.012, -pata + 0.003, 0.026, 0, 1, 0, ROSA, -1), por(X + 0.012, -pata + 0.003, 0.026, 0, 1, 0, ROSA, -1), por(X, -pata + 0.003, -0.012, 0, 1, 0, ROSA, -1)];
    i.push(p[0], p[1], p[2], p[1], p[3], p[2], ...d);
  }
  return { v: Float32Array.from(v), i: Uint16Array.from(i) };
}
const PRETO = [0.012, 0.012, 0.013], BRANCO = [0.72, 0.72, 0.7], CINZA = [0.24, 0.27, 0.31];
const ESPECIES = {
  urubu: bicho({ env: 1.45, corda: 0.34, corpo: 0.5, gordo: 0.085, cabeca: 0.05, bico: 0.03, cauda: [0.2, 0.1], dorso: PRETO, asa: PRETO, ponta: [0.12, 0.115, 0.105], cara: [0.05, 0.045, 0.045], dedo: 1 }),
  gaivota: bicho({ env: 1.02, corda: 0.17, corpo: 0.36, gordo: 0.05, cabeca: 0.035, bico: 0.045, cauda: [0.1, 0.09], dorso: [0.55, 0.56, 0.57], asa: [0.4, 0.42, 0.45], ponta: [0.12, 0.12, 0.13], cara: BRANCO }),
  garca: bicho({ env: 1.4, corda: 0.3, corpo: 0.55, gordo: 0.07, cabeca: 0.07, bico: 0.1, cauda: [0.1, 0.08], perna: 0.36, dorso: BRANCO, asa: BRANCO, ponta: BRANCO, cara: BRANCO }),
  pombo: bicho({ env: 0.62, corda: 0.15, corpo: 0.26, gordo: 0.052, cabeca: 0.024, bico: 0.016, cauda: [0.09, 0.08], pata: 0.1, dorso: CINZA, asa: [0.3, 0.33, 0.37], ponta: [0.1, 0.11, 0.13], cara: [0.08, 0.13, 0.13] }),
};
const sorte = (a, b) => a + Math.random() * (b - a);

export default class Aves {
  constructor(mundo, nivel) {
    this.mundo = mundo;
    this.meta = { urubu: 5, gaivota: 5, garca: 2, pombo: nivel.transito < 10 ? 7 : 12 };
    this.p = programa('ave');
    this.ps = programa('ave', { PASSE_SOMBRA: true });
    this.l = [];
    this.m = {};
    this.vaga = 0;
    this.f = new Float32Array(8 * 32);
  }

  carregar() {
    for (const [n, g] of Object.entries(ESPECIES)) {
      const inst = gl.createBuffer();
      this.m[n] = Object.assign(criarMalha([{ dados: g.v, passo: 40, campos: [[0, 3, gl.FLOAT, 0], [1, 3, gl.FLOAT, 12], [2, 4, gl.FLOAT, 24]] }, { buffer: inst, passo: 32, campos: [[3, 4, gl.FLOAT, 0, false, 1], [4, 4, gl.FLOAT, 16, false, 1]] }], g.i), { inst, qtd: 0 });
    }
  }

  /** Um bando novo de cada vez, sempre longe o bastante pra ninguém ver chegando. */
  chegar(cam, mar) {
    const conta = (e) => this.l.reduce((n, a) => n + (a.e === e ? 1 : 0), 0), P = cam.pos, s = {}, giro = sorte(0, 6.2832), longe = (d) => [P[0] + Math.sin(giro) * d, P[2] + Math.cos(giro) * d];
    if (conta('urubu') < this.meta.urubu) {
      const [x, z] = longe(sorte(90, 330));
      if (this.mundo.chao(x, z, 1e4, s)) { const n = 1 + Math.floor(sorte(1, 4)), h = Math.max(s.y, 0) + sorte(38, 130), sent = Math.random() < 0.5 ? 1 : -1; for (let k = 0; k < n; k++) this.l.push({ e: 'urubu', cx: x, cz: z, h: h + sorte(-14, 14), r: sorte(15, 42), a: sorte(0, 6.28), v: sorte(8.5, 11) * sent, t: sorte(0, 50), esc: sorte(0.92, 1.1) }); }
    }
    for (const e of ['gaivota', 'garca']) if (conta(e) < this.meta[e]) {
      const [x, z] = longe(sorte(60, 220));
      if (!this.mundo.chao(x, z, 1e4, s) || s.y > mar + (e === 'garca' ? 0.6 : 0.9)) continue;
      const g = sorte(0, 6.28), n = e === 'garca' ? 1 : Math.floor(sorte(2, 4.9));
      for (let k = 0; k < n; k++) this.l.push({ e, x: x + sorte(-9, 9), z: z + sorte(-9, 9), y: mar + sorte(4, 15), h: mar + (e === 'garca' ? sorte(9, 22) : sorte(4, 13)), g: g + sorte(-0.3, 0.3), curva: 0, v: sorte(7, 9.5), t: sorte(0, 50), esc: sorte(0.92, 1.08) });
    }
    if (conta('pombo') < 3) {
      const [x, z] = longe(sorte(34, 95));
      if (this.mundo.chao(x, z, 1e4, s) && (s.tipo === 2 || (s.tipo === 255 && (s.piso === 7 || s.piso === 1)) && s.y > mar + 1.2)) for (let k = 0; k < this.meta.pombo; k++) {
        const a = x + sorte(-2.6, 2.6), b = z + sorte(-2.6, 2.6);
        if (this.mundo.chao(a, b, s.y + 1, s)) this.l.push({ e: 'pombo', x: a, z: b, y: s.y + 0.1, piso: s.y + 0.1, g: sorte(0, 6.28), v: 0, t: sorte(0, 50), chao: true, esc: sorte(0.92, 1.08) });
      }
    }
  }

  passo(dt, { cam, corpos, sol, chuva, mar }) {
    const P = cam.pos, dia = sol > -3 && chuva < 2.5;
    if ((this.vaga -= dt) < 0 && dia) { this.vaga = 0.5; this.chegar(cam, mar); }
    this.l = this.l.filter((a) => {
      a.t += dt;
      if (a.e === 'urubu') { // plana em roda, asa em V, batendo só qdo perde a térmica
        a.a += (a.v / a.r) * dt;
        a.x = a.cx + Math.cos(a.a) * a.r; a.z = a.cz + Math.sin(a.a) * a.r;
        a.y = a.h + Math.sin(a.t * 0.11) * 9;
        const s = Math.sign(a.v);
        a.g = Math.atan2(-Math.sin(a.a) * s, Math.cos(a.a) * s);
        a.incl = -s * Math.atan((a.v * a.v) / (9.81 * a.r)) + Math.sin(a.t * 1.7) * 0.06;
        const bate = saturar(Math.sin(a.t * 0.37 + a.r) * 8 - 7);
        a.asa = 0.2 + Math.sin(a.t * 17) * 0.55 * bate + Math.sin(a.t * 2.3) * 0.03; a.sobe = 0.04; a.fecha = 0;
        return Math.hypot(a.cx - P[0], a.cz - P[2]) < 520 && dia;
      }
      if (a.chao) { // pombo só trabalha andando em círculo e bicando
        const perto = corpos.some((c) => Math.hypot(c.p[0] - a.x, c.p[2] - a.z) < 5 + c.vel * 0.55 && c.vel > 1.5);
        if (perto) { const c = corpos[0]; a.chao = false; a.g = Math.atan2(a.x - c.p[0], a.z - c.p[2]) + sorte(-0.7, 0.7); a.v = 3; a.h = a.y + sorte(7, 16); a.t = sorte(0, 1); a.fuga = 0; }
        else {
          const anda = Math.sin(a.t * 0.8 + a.esc * 40) > 0.1;
          if (anda) { a.x += Math.sin(a.g) * 0.28 * dt; a.z += Math.cos(a.g) * 0.28 * dt; a.g += Math.sin(a.t * 0.6 + a.esc * 90) * dt * 1.4; }
          a.sobe = anda ? 0.15 : -0.5 - Math.max(0, Math.sin(a.t * 9)) * 0.3; a.incl = 0; a.asa = 0; a.fecha = 1;
        }
        return Math.hypot(a.x - P[0], a.z - P[2]) < 130 && dia;
      }
      const pombo = a.e === 'pombo', garca = a.e === 'garca';
      if (pombo) { a.fuga += dt; a.v = aproximar(a.v, 12, 1.6, dt); a.fecha = aproximar(a.fecha ?? 1, 0, 14, dt); }
      a.curva = aproximar(a.curva ?? 0, Math.sin(a.t * 0.23 + a.esc * 60) * (garca ? 0.1 : pombo ? 0.25 : 0.4), 1, dt);
      a.g += a.curva * dt;
      const sobe = limitar((a.h + Math.sin(a.t * 0.5) * (garca ? 1 : 2) - a.y) * 0.5, -1.6, pombo ? 5.5 : 1.8), bate = pombo || garca ? 1 : saturar(Math.sin(a.t * 0.9 + a.esc * 30) * 4 + 1.5);
      a.x += Math.sin(a.g) * a.v * dt; a.z += Math.cos(a.g) * a.v * dt; a.y += sobe * dt;
      a.sobe = aproximar(a.sobe ?? 0, Math.atan2(sobe, a.v), 5, dt);
      a.incl = aproximarAngulo(a.incl ?? 0, -a.curva * 1.1, 3, dt);
      a.asa = Math.sin(a.t * (pombo ? 46 : garca ? 13 : 19)) * (pombo ? 0.95 : 0.6) * bate + (garca ? 0.05 : 0.14);
      return Math.hypot(a.x - P[0], a.z - P[2]) < (pombo ? 150 : 330) && !(pombo && a.fuga > 14) && dia;
    });
  }

  quadro(cam) {
    const P = cam.pos, F = cam.frente;
    for (const [n, m] of Object.entries(this.m)) {
      let q = 0;
      for (const a of this.l) {
        if (a.e !== n || q > 31) continue;
        const x = a.x - P[0], y = a.y - P[1], z = a.z - P[2], d = Math.hypot(x, y, z);
        if (d > 8 && (x * F[0] + y * F[1] + z * F[2]) / d < 0.2) continue;
        this.f.set([x, y, z, a.g, a.sobe ?? 0, a.incl ?? 0, a.asa ?? 0, a.fecha ?? 0], q++ * 8);
      }
      m.qtd = q;
      if (!q) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, m.inst);
      gl.bufferData(gl.ARRAY_BUFFER, this.f.subarray(0, q * 8), gl.DYNAMIC_DRAW);
    }
  }

  pintar(p, l) {
    if (!l.some((m) => m.qtd)) return;
    gl.disable(gl.CULL_FACE);
    p.usar();
    for (const m of l) if (m.qtd) desenhar(m, 0, m.n, m.qtd);
    gl.enable(gl.CULL_FACE);
  }

  // urubu fica de fora: a 100 m de altura o sol borra a sombra dele inteira
  sombra(cam, c) { if (!c && this.m.pombo) this.pintar(this.ps, [this.m.pombo, this.m.gaivota, this.m.garca]); }
  opaco() { this.pintar(this.p, Object.values(this.m)); }
}
// RNCWEB
