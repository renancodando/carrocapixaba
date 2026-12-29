// Câmera com peso: atrasa na arrancada, abre na velocidade, treme na pancada. Câmera grudada no carro deixa 200 km/h parecendo 60.
import { aproximar, aproximarAngulo, limitar, misturar, normalizar, qGirar, saturar } from '../base/matematica.js';

export const VISTAS = ['perto', 'longe', 'dentro', 'capo', 'parachoque'];
const S = {};

export class CameraJogo {
  constructor(cam, mundo, vista) {
    this.cam = cam;
    this.mundo = mundo;
    this.vista = VISTAS.includes(vista) ? vista : 'perto';
    this.giro = 0;
    this.subida = 0.2;
    this.dist = 6;
    this.tranco = 0;
    this.livre = [0, 0];
    this.t = 0;
    this.fovBase = 1;
    this.y = null;
    this.ondas = [0, 0, 0];
  }

  proxima() { this.vista = VISTAS[(VISTAS.indexOf(this.vista) + 1) % VISTAS.length]; this.y = null; return this.vista; }
  sacudir(f) { this.tranco = Math.min(1, Math.max(this.tranco, f)); }
  /** Dedo arrastando a tela: olha em volta e volta sozinha. */
  arrastar(dx, dy) { this.livre[0] = limitar(this.livre[0] + dx, -Math.PI, Math.PI); this.livre[1] = limitar(this.livre[1] + dy, -0.25, 1.1); this.solta = 1.6; }

  tremor(dt, vel, piso) {
    this.t += dt;
    this.tranco = Math.max(0, this.tranco - dt * 2.2);
    const a = this.tranco ** 2 * 0.055 + piso, t = this.t, k = this.ondas;
    k[0] = (Math.sin(t * 47) + Math.sin(t * 71.3 + 1) * 0.6) * a; k[1] = (Math.sin(t * 53.7 + 2) + Math.sin(t * 83 + 4) * 0.5) * a; k[2] = Math.sin(t * 39 + 1) * a * 0.6;
    void vel;
  }

  altura(x, z, y) { return this.mundo.chao(x, z, y, S) ? S.y : -1e3; }

  /** pose = { pos, q, compr, alt } já interpolada; c = carro da física. */
  seguir(pose, c, dt, { atras = false, olhar = [0, 0] } = {}) {
    this.mar = undefined;
    const { cam } = this, F = qGirar(pose.q, [0, 0, 1]), U = qGirar(pose.q, [0, 1, 0]), v = c.vel, banco = this.vista === 'dentro' ? pose.banco : null, dentro = this.vista !== 'perto' && this.vista !== 'longe';
    const aspecto = (cam.aspecto ?? 1.7), pe = aspecto < 1 ? 1 : 0;
    if (Math.abs(olhar[0]) + Math.abs(olhar[1]) > 0.02) { this.livre = [aproximar(this.livre[0], olhar[0] * 2.4, 9, dt), aproximar(this.livre[1], olhar[1] * 0.5, 9, dt)]; this.solta = 0.15; }
    this.solta = Math.max(0, (this.solta ?? 0) - dt);
    if (!this.solta) this.livre = [aproximarAngulo(this.livre[0], 0, 5, dt), aproximar(this.livre[1], 0, 5, dt)];
    let sujo = 0;
    for (const w of c.rodas) if (w.toca) sujo += Math.abs(w.velc) * 0.0016;
    this.tremor(dt, v, Math.min(sujo, 0.004) * (dentro ? 1 : 0.35) + saturar((v - 45) / 60) * 0.0009);
    const [tx, ty, tz] = this.ondas;
    if (banco) {
      const h = banco.cabine.cabeca(dt, pose, c, banco.olho), g = this.livre[0] + h.vira + (atras ? Math.PI : 0), s = Math.sin(g), k = Math.cos(g), X = qGirar(pose.q, [1, 0, 0]);
      cam.pos = h.pos;
      // pescoço segura parte do balanço: o painel balança, o horizonte nem tanto
      cam.frente = normalizar([F[0] * k + X[0] * s + tx * 0.7, (F[1] * k + X[1] * s) * 0.72 - this.livre[1] - 0.075 + ty * 0.7, F[2] * k + X[2] * s + tz * 0.7]);
      cam.cima = normalizar([U[0] * 0.7 + X[0] * h.tomba * 0.4, U[1] * 0.7 + 0.3, U[2] * 0.7 + X[2] * h.tomba * 0.4]);
      cam.fov = aproximar(cam.fov, limitar(2 * Math.atan(1.02 / aspecto), 0.94, 1.36) + 0.1 * saturar(v / 90), 6, dt);
      this.giro = Math.atan2(F[0], F[2]);
      this.y = null;
      return;
    }
    if (dentro) {
      const o = this.vista !== 'parachoque' ? [0, pose.alt * 0.86, pose.compr * 0.1] : [0, 0.62, pose.compr * 0.47], p = qGirar(pose.q, o);
      cam.pos = [pose.pos[0] + p[0], pose.pos[1] + p[1], pose.pos[2] + p[2]];
      const g = this.livre[0] + (atras ? Math.PI : 0), s = Math.sin(g), k = Math.cos(g), X = qGirar(pose.q, [1, 0, 0]);
      cam.frente = normalizar([F[0] * k + X[0] * s + tx, F[1] * k + X[1] * s - this.livre[1] - 0.045 + ty, F[2] * k + X[2] * s + tz]);
      cam.cima = normalizar([U[0] * 0.75, U[1] * 0.75 + 0.25, U[2] * 0.75]);
      cam.fov = aproximar(cam.fov, (pe ? 1.35 : 1.02) + 0.2 * saturar(v / 90), 6, dt);
      this.giro = Math.atan2(F[0], F[2]);
      this.y = null;
      return;
    }
    const longe = this.vista === 'longe', D = (longe ? 1.72 : 1.18) * pose.compr + (longe ? 1.4 : 0.75) + pe * 1.6, H = (longe ? 0.62 : 0.42) * pose.alt + pose.alt;
    // acompanha pra onde o carro VAI, não só pra onde aponta: derrapagem fica de lado na tela, que é onde ela é bonita
    const vh = Math.hypot(c.v[0], c.v[2]), gv = Math.atan2(c.v[0], c.v[2]), gf = Math.atan2(F[0], F[2]), peso = saturar((vh - 4) / 8) * (c.vlong > 0 ? 0.62 : 0);
    let dif = ((gv - gf + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    dif = limitar(dif, -0.9, 0.9);
    const alvo = gf + dif * peso + (c.vlong < -3 && c.marcha < 0 ? 0 : 0);
    if (this.y === null) { this.giro = alvo; this.dist = D; this.y = pose.pos[1]; }
    this.giro = aproximarAngulo(this.giro, alvo, misturar(3.2, 7.5, saturar(v / 30)), dt);
    this.dist = aproximar(this.dist, D * (1 + 0.1 * saturar(v / 70)) + limitar(c.gz, -1, 1) * 0.42, 4.5, dt);
    this.y = aproximar(this.y, pose.pos[1], 14, dt);
    const g = this.giro + this.livre[0] + (atras ? Math.PI : 0), sobe = Math.atan2(H - pose.alt * 0.62, D) + this.livre[1], d = this.dist * Math.cos(sobe);
    const mx = pose.pos[0], my = this.y + pose.alt * 0.66, mz = pose.pos[2];
    let px = mx - Math.sin(g) * d, py = my + Math.sin(sobe) * this.dist, pz = mz - Math.cos(g) * d;
    // muro entre a câmera e o carro? chega mais perto
    let k = 1;
    this.mundo.paredes((mx + px) / 2, (mz + pz) / 2, this.dist * 0.7, (ax, az, bx, bz, y0, y1) => {
      if (y1 < my - 0.2 || y0 > py) return;
      const rx = px - mx, rz = pz - mz, sx = bx - ax, sz = bz - az, den = rx * sz - rz * sx;
      if (Math.abs(den) < 1e-6) return;
      const t = ((ax - mx) * sz - (az - mz) * sx) / den, u = ((ax - mx) * rz - (az - mz) * rx) / den;
      if (t > 0.12 && t < k && u >= 0 && u <= 1 && y1 > my + (py - my) * t) k = t;
    }, () => {});
    this.corta = Math.min(aproximar(this.corta ?? 1, k, 3, dt), k);
    if (this.corta < 0.995) { const q = Math.max(this.corta - 0.06, 0.12); px = mx + (px - mx) * q; pz = mz + (pz - mz) * q; py = my + (py - my) * q + (1 - q) * 0.5; }
    py = Math.max(py, this.altura(px, pz, py + 3) + 0.42);
    const ax = mx + F[0] * (atras ? 0 : 1.5) * saturar(v / 14), ay = my + 0.14 + pe * 0.35, az = mz + F[2] * (atras ? 0 : 1.5) * saturar(v / 14), f = normalizar([ax - px, ay - py - Math.hypot(ax - px, az - pz) * Math.tan((this.desce ?? 0) * cam.fov), az - pz]);
    cam.pos = [px, py, pz];
    cam.frente = normalizar([f[0] + tx, f[1] + ty, f[2] + tz]);
    this.rolar = aproximar(this.rolar ?? 0, limitar(-c.gx * 0.022, -0.035, 0.035), 4, dt);
    const l = [f[2], 0, -f[0]];
    cam.cima = normalizar([l[0] * this.rolar, 1, l[2] * this.rolar]);
    cam.fov = aproximar(cam.fov, (pe ? 1.18 : 0.88) + 0.26 * saturar(v / 80) + (c.nitroOn ? 0.09 : 0), 5, dt);
  }

  /** Volta devagar em torno do carro parado (menu, garagem). Com mar por perto ela vai e volta com ele no fundo: rodando a esmo, metade do tempo o menu mostrava muro. */
  orbitar(pose, dt, { vel = 0.09, dist = 6.2, sobe = 0.18, alvo = 0.5, fov = 0.72, lado = 0, vao = null } = {}) {
    const { cam } = this, abre = Math.tan(fov / 2) * (cam.aspecto ?? 1.7);
    if (vao) { lado = (1 - vao[0] - vao[1]) * abre; dist = Math.max(dist, 2.5 / (Math.max(vao[1] - vao[0], 0.2) * abre)); }
    if (this.mar === undefined) {
      this.mar = this.mundo.rumoDoMar(pose.pos[0], pose.pos[2]);
      if (this.mar !== null) {
        const F = qGirar(pose.q, [0, 0, 1]), costas = this.mar + Math.PI, frente = Math.atan2(F[0], F[2]) - costas;
        this.mar = costas + 0.35 * Math.sign(Math.sin(frente));
        this.vai = Math.sign(Math.sin(frente)) || 1;
        this.fase = this.solto = 0;
      }
    }
    if (this.mar === null) this.orb = (this.orb ?? 0.7) + dt * vel + this.livre[0];
    else {
      this.fase += dt * vel * 1.5;
      this.solto += this.livre[0];
      this.orb = this.mar + this.solto + 0.7 * this.vai * Math.cos(this.fase);
    }
    this.orbS = limitar((this.orbS ?? sobe) + this.livre[1], 0.02, 1.1);
    this.livre = [this.livre[0] * Math.exp(-dt * 7), this.livre[1] * Math.exp(-dt * 7)];
    const pe = (cam.aspecto ?? 1.7) < 1 ? 1.42 : 1, d = dist * pe, g = this.orb, my = pose.pos[1] + alvo, h = Math.sin(this.orbS) * d, r = Math.cos(this.orbS) * d;
    const px = pose.pos[0] + Math.sin(g) * r, pz = pose.pos[2] + Math.cos(g) * r, py = Math.max(my + h, this.altura(px, pz, my + 4) + 0.35), f = normalizar([pose.pos[0] - px, my - py, pose.pos[2] - pz]);
    cam.pos = [px, py, pz];
    cam.frente = normalizar([f[0] - f[2] * lado, f[1], f[2] + f[0] * lado]);
    cam.cima = [0, 1, 0];
    cam.fov = fov;
    this.y = null;
  }
}
// RNCWEB
