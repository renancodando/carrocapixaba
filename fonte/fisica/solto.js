// Coisa leve que o carro leva embora: cone, placa, guarda-sol, cadeira. Corpo rígido de verdade, só que com meia dúzia de pontos no lugar da malha.
import { qEixo, qGirar, qMult, qNormalizar } from '../base/matematica.js';

const S = {}, G = 9.81;
const par = (x, y, z = 0) => [[x, y, z], [-x, y, z]], quina = (x, y, z) => [...par(x, y, z), ...par(x, y, -z)];
const aba = (r, y, n) => Array.from({ length: n }, (_, k) => [Math.cos((k / n) * 6.28318) * r, y, Math.sin((k / n) * 6.28318) * r]);

/** m = kg, cg = altura do centro, i = inércia por kg, ar = qto o vento segura, prende = tranco (N.s) pra arrancar do chão. */
export const MOLDES = {
  cone: { m: 3.4, cg: 0.17, i: [0.036, 0.024, 0.036], ar: 0.02, prende: 0, r: 0.17, quica: 0.38, pts: [...quina(0.19, 0, 0.19), [0, 0.74, 0]] },
  seta: { m: 10, cg: 1.02, i: [0.27, 0.05, 0.25], ar: 0.035, prende: 90, r: 0.24, quica: 0.2, pts: [...quina(0.2, 0, 0.03), ...quina(0.31, 0.9, 0.03), ...par(0.31, 1.66)] },
  placa: { m: 12, cg: 1.62, i: [0.75, 0.03, 0.73], ar: 0.025, prende: 150, r: 0.06, quica: 0.2, pts: [[0, 0, 0.03], [0, 0, -0.03], [0, 1, 0], ...quina(0.3, 2.15, 0.04), ...par(0.3, 2.75)] },
  sol: { m: 6.5, cg: 1.35, i: [0.62, 0.22, 0.62], ar: 0.32, prende: 22, r: 0.08, quica: 0.15, pts: [[0, 0, 0], [0.03, 1.1, 0], [0.07, 2.4, 0], ...aba(1.12, 1.82, 6)] },
  mourao: { m: 9, cg: 0.62, i: [0.24, 0.006, 0.24], ar: 0.02, prende: 260, r: 0.07, quica: 0.16, pts: [[0, 0, 0.05], [0, 0, -0.05], [0.05, 0.7, 0], ...par(0.05, 1.4)] },
  esticador: { m: 24, cg: 0.62, i: [0.26, 0.05, 0.28], ar: 0.02, prende: 620, r: 0.11, quica: 0.12, pts: [[0.08, 0, 0], [-0.08, 0, 0], [0, 0.1, 1.05], ...par(0.09, 1.5)] },
  cavalete: { m: 13, cg: 0.6, i: [0.17, 0.24, 0.36], ar: 0.05, prende: 0, r: 0.42, quica: 0.24, pts: [...quina(0.62, 0, 0.3), ...quina(0.75, 0.7, 0.05), ...par(0.75, 1.17)] },
  cadeira: { m: 2.8, cg: 0.4, i: [0.075, 0.07, 0.06], ar: 0.09, prende: 0, r: 0.3, quica: 0.3, pts: [...quina(0.25, 0, 0.25), ...par(0.26, 0.3, 0.27), ...par(0.26, 0.93, -0.34)] },
};
for (const f of Object.values(MOLDES)) f.pts = f.pts.map(([x, y, z]) => [x, y - f.cg, z]);

export class Solto {
  /** x, y, z = pé da peça, que é por onde ela é desenhada. */
  constructor(tipo, x, y, z, giro = 0, extra = {}) { Object.assign(this, { tipo, f: MOLDES[tipo], x, y, z, q: qEixo([0, 1, 0], giro), v: null, w: null, t: 0, parou: false }, extra); }

  soltar() {
    const { f, q } = this, c = qGirar(q, [0, f.cg, 0]);
    this.p = [this.x + c[0], this.y + c[1] + 0.02, this.z + c[2]];
    this.v = [0, 0, 0]; this.w = [0, 0, 0];
  }

  /** 1/massa efetiva no ponto r, empurrando em n. */
  cede(r, n) {
    const { f } = this, l = qGirar([-this.q[0], -this.q[1], -this.q[2], this.q[3]], [r[1] * n[2] - r[2] * n[1], r[2] * n[0] - r[0] * n[2], r[0] * n[1] - r[1] * n[0]]);
    return (1 + (l[0] * l[0]) / f.i[0] + (l[1] * l[1]) / f.i[1] + (l[2] * l[2]) / f.i[2]) / f.m;
  }

  empurrar(J, r) {
    const { v, w, f, q } = this, l = qGirar([-q[0], -q[1], -q[2], q[3]], [r[1] * J[2] - r[2] * J[1], r[2] * J[0] - r[0] * J[2], r[0] * J[1] - r[1] * J[0]]), a = qGirar(q, [l[0] / f.i[0] / f.m, l[1] / f.i[1] / f.m, l[2] / f.i[2] / f.m]);
    for (let k = 0; k < 3; k++) { v[k] += J[k] / f.m; w[k] += a[k]; }
  }

  /** Contato em r (a partir do centro) com alguém a u m/s. Devolve o impulso que levou, ou null se já tava indo embora. */
  choque(r, n, u, quica, atrito) {
    const { v, w } = this, d = [v[0] + w[1] * r[2] - w[2] * r[1] - u[0], v[1] + w[2] * r[0] - w[0] * r[2] - u[1], v[2] + w[0] * r[1] - w[1] * r[0] - u[2]], vn = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
    if (vn >= 0) return null;
    const jn = (-(1 + (vn < -0.8 ? quica : 0)) * vn) / this.cede(r, n), t = [d[0] - n[0] * vn, d[1] - n[1] * vn, d[2] - n[2] * vn], vt = Math.hypot(...t), J = [n[0] * jn, n[1] * jn, n[2] * jn];
    if (vt > 1e-4) { const e = [t[0] / vt, t[1] / vt, t[2] / vt], jt = Math.min(atrito * jn, vt / this.cede(r, e)); for (let k = 0; k < 3; k++) J[k] -= e[k] * jt; }
    this.empurrar(J, r);
    J.f = -vn;
    return J;
  }

  /** Ponto do corpo dentro do carro? Diz por onde sair. O capô é mais baixo que o teto, então placa passa por cima dele. */
  dentro(c, o, x, y, z, dt) {
    const dx = x - o[0], dy = y - o[1], dz = z - o[2], { X, Y, Z, meta } = c, a = dx * X[0] + dy * X[1] + dz * X[2], b = dx * Y[0] + dy * Y[1] + dz * Y[2], g = dx * Z[0] + dy * Z[1] + dz * Z[2], w = meta.larg / 2, l = meta.compr / 2;
    if (Math.abs(a) > w || Math.abs(g) > l || b < 0.05) return null;
    const k = g / l, teto = meta.alt * (k > 0.45 ? 0.64 : k > 0.1 ? 0.64 + (0.45 - k) * 1.02 : k < -0.7 ? 0.74 : 1);
    if (b > teto) return null;
    const pa = w - Math.abs(a), pg = l - Math.abs(g), pb = teto - b, corre = Math.abs(c.vlong) * dt * 1.4;
    if (pb < pa && pb < Math.max(pg - corre, 0.12)) return { n: Y, s: 1, pen: pb };
    return pa < pg - corre ? { n: X, s: Math.sign(a) || 1, pen: pa } : { n: Z, s: Math.sign(g) || 1, pen: pg };
  }

  /** Carro perto: arranca do chão se precisar e troca pancada. Devolve a força, ou 0 se nem encostou. */
  bater(c, dt) {
    const { f } = this, vivo = !!this.v, p = vivo ? this.p : [this.x, this.y + f.cg, this.z], ax = p[0] - c.p[0], az = p[2] - c.p[2], R = c.meta.compr / 2 + 1.9;
    if (ax * ax + az * az > R * R || Math.abs(p[1] - c.p[1]) > 3.5) return 0;
    const o = c.origem(), u = (x, y, z) => { const a = x - c.p[0], b = y - c.p[1], g = z - c.p[2]; return [c.v[0] + c.w[1] * g - c.w[2] * b, c.v[1] + c.w[2] * a - c.w[0] * g, c.v[2] + c.w[0] * b - c.w[1] * a]; };
    let forte = 0;
    if (!vivo) {
      // em pé: quem encosta é o parachoque, na altura do joelho
      const y = this.y + Math.min(0.5, f.cg * 1.5), dx = this.x - o[0], dz = this.z - o[2], a = dx * c.X[0] + dz * c.X[2], g = dx * c.Z[0] + dz * c.Z[2], w = c.meta.larg / 2 + f.r, l = c.meta.compr / 2 + f.r;
      if (Math.abs(a) > w || Math.abs(g) > l || c.vel < 0.4) return 0;
      const frente = l - Math.abs(g) < Math.abs(c.vlong) * dt * 1.5 + 0.25 || l - Math.abs(g) < w - Math.abs(a), s = frente ? Math.sign(g) || 1 : Math.sign(a) || 1, e = frente ? c.Z : c.X, n = [e[0] * s, e[1] * s, e[2] * s], v = u(this.x, y, this.z);
      if (v[0] * n[0] + v[2] * n[2] < 0.3) return 0;
      this.soltar();
      const r = [this.x - this.p[0], y - this.p[1], this.z - this.p[2]], J = this.choque(r, n, v, 0.3, 0.25), q = [this.x - c.p[0], y - c.p[1], this.z - c.p[2]];
      if (J) c.impulso(-J[0] - n[0] * f.prende, -J[1], -J[2] - n[2] * f.prende, ...q);
      const sai = (frente ? l - Math.abs(g) : w - Math.abs(a)) + 0.01;
      for (let k = 0; k < 3; k++) this.p[k] += n[k] * sai;
      forte = J?.f ?? 0.5;
    } else if (this.t > (this.passa ?? 0)) {
      let empurra = false;
      for (const a of f.pts) {
        const r = qGirar(this.q, a), x = p[0] + r[0], y = p[1] + r[1], z = p[2] + r[2], d = this.dentro(c, o, x, y, z, dt);
        if (!d) continue;
        const n = [d.n[0] * d.s, d.n[1] * d.s, d.n[2] * d.s], J = this.choque(r, n, u(x, y, z), 0.2, d.n === c.Y ? 0.07 : 0.3); // teto encerado: escorrega e cai, senão vira bagageiro
        for (let k = 0; k < 3; k++) p[k] += n[k] * d.pen * 0.7;
        if (!J) continue;
        c.impulso(-J[0], -J[1], -J[2], x - c.p[0], y - c.p[1], z - c.p[2]);
        this.parou = false; this.calmo = 0;
        forte = Math.max(forte, J.f);
        empurra ||= d.n === c.Z && y - o[1] < 0.45;
      }
      // coisa baixa não vai de carona no parachoque a vida toda: uma hora entra pra baixo do carro
      this.carona = empurra ? (this.carona ?? 0) + Math.max(dt, 0.07) : Math.max(0, (this.carona ?? 0) - dt * 0.05);
      if (this.carona > 0.35) { this.carona = 0; this.passa = this.t + 1 + 6 / Math.max(c.vel, 2); }
    }
    return forte;
  }

  /** Voa, quica, rola e sossega. Devolve a pancada no chão em m/s, pro som. */
  passo(dt, mundo) {
    if (!this.v || this.parou) return 0;
    const { f, p, v, w } = this, n = Math.max(1, Math.ceil(dt * 150)), h = dt / n;
    let forte = 0, pousou = false;
    this.t += dt;
    if (!mundo.chao(p[0], p[2], p[1] + 1.2, S)) { this.parou = true; return 0; }
    const N = [S.nx, S.ny, S.nz], x0 = p[0], z0 = p[2], y0 = S.y, fofo = S.tipo === 255 && S.piso === 1, at = fofo ? 0.85 : 0.6;
    for (let s = 0; s < n; s++) {
      v[1] -= G * h;
      const k = 1 / (1 + f.ar * Math.hypot(...v) * h), kw = Math.exp(-(0.35 + f.ar * 4) * h);
      for (let i = 0; i < 3; i++) { v[i] *= k; w[i] *= kw; }
      // peça comprida girando rápido demais explode a conta
      const W = Math.hypot(...w);
      if (W > 26) for (let i = 0; i < 3; i++) w[i] *= 26 / W;
      for (let i = 0; i < 3; i++) p[i] += v[i] * h;
      if (W > 1e-4) this.q = qNormalizar(qMult(qEixo(w.map((q) => q / W), Math.min(W, 26) * h), this.q));
      let fundo = 0;
      for (const a of f.pts) {
        const r = qGirar(this.q, a), pen = y0 - (N[0] * (p[0] + r[0] - x0) + N[2] * (p[2] + r[2] - z0)) / N[1] - (p[1] + r[1]);
        if (pen <= 0) continue;
        fundo = Math.max(fundo, pen);
        pousou = true;
        const J = this.choque(r, N, [0, 0, 0], fofo ? 0.05 : f.quica, at);
        if (J) forte = Math.max(forte, J.f);
      }
      if (fundo > 0.004) p[1] += (fundo - 0.004) * 0.4;
      if (fundo > 0) { const a = Math.exp(-(fofo ? 5 : 1.6) * h); for (let i = 0; i < 3; i++) w[i] *= a; }
    }
    this.calmo = Math.hypot(...v) < 0.22 && Math.hypot(...w) < 0.5 ? (this.calmo ?? 0) + dt : 0;
    if (pousou && (this.calmo > 0.35 || this.t > 25)) this.parou = true;
    const b = qGirar(this.q, [0, f.cg, 0]);
    this.x = p[0] - b[0]; this.y = p[1] - b[1]; this.z = p[2] - b[2];
    return forte;
  }
}

/** Uma rodada pra lista toda. RNCWEB */
export function derrubar(lista, corpos, dt, mundo, aviso) {
  for (const o of lista) {
    for (const c of corpos) {
      if (c.dormindo) continue;
      const f = o.bater(c, dt);
      if (f > 0.6 && (o.som ?? -1) < o.t) { o.som = o.t + 0.25; aviso?.(o, c, f); }
    }
    const q = o.passo(dt, mundo);
    if (q > 1.6 && (o.som ?? -1) < o.t) { o.som = o.t + 0.16; aviso?.(o, null, q * 0.6); }
  }
}
