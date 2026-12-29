// Postes que a pista reflete: os mais perto na frente da câmera. É o risco comprido de luz no asfalto, que de noite conta a rua inteira.
const ALCANCE = 190;

export class LuzesPista {
  constructor(n) {
    this.n = n;
    this.v = new Float32Array(n * 4);
    this.perto = [];
    this.tique = 0;
  }

  catar(mundo, cam) {
    const [x0, , z0] = cam.pos, [fx, , fz] = cam.frente, l = [];
    for (const { b } of mundo.perto ?? []) {
      if (x0 < b.ox - ALCANCE || x0 > b.ox + 1024 + ALCANCE || z0 < b.oz - ALCANCE || z0 > b.oz + 1024 + ALCANCE) continue;
      const P = b.postes;
      for (let i = 0; i < P.length; i += 9) {
        if (!P[i + 7]) continue;
        const c = P[i + 4] ? 2.45 : 1.75, x = P[i] + b.ox + Math.sin(P[i + 3]) * c, z = P[i + 2] + b.oz + Math.cos(P[i + 3]) * c, dx = x - x0, dz = z - z0, f = dx * fx + dz * fz, d = Math.hypot(dx, dz);
        // de lado reflete pouco, atrás não reflete nada
        if (f > -4 && d < ALCANCE) l.push([d + (d - f) * 1.4, x, P[i + 1] + (P[i + 4] ? 9.2 : 7.2), z]);
      }
    }
    l.sort((a, b) => a[0] - b[0]);
    this.teto = l[this.n]?.[0] ?? ALCANCE * 1.3;
    this.perto = l.slice(0, this.n);
  }

  quadro(mundo, cam, forca) {
    this.v.fill(0);
    if (forca <= 0) return;
    if (this.tique++ % 4 === 0) this.catar(mundo, cam);
    const p = cam.pos, f = cam.frente;
    this.perto.forEach(([, x, y, z], i) => {
      const dx = x - p[0], dz = z - p[2], a = dx * f[0] + dz * f[2], d = Math.hypot(dx, dz), k = d + (d - a) * 1.4;
      // quem tá pra sair da lista já vai apagando, senão o risco pisca no asfalto
      this.v.set([dx, y - p[1], dz, forca * Math.min(1, Math.max(0, (this.teto - k) / (this.teto * 0.22))) * Math.min(1, Math.max(0, (a + 3) / 7))], i * 4);
    });
  }
}
// RNCWEB
