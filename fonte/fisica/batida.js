// Batida por impulso: parede, tronco, outro carro e teto no asfalto. Carro amassa, não quica, então restituição é quase nada.
const S = {};

/** Resolve um contato. n aponta pra fora do obstáculo (empurra c). d = outro corpo ou null. Devolve a pancada em m/s. */
function contato(c, d, px, py, pz, nx, ny, nz, atrito, quica) {
  const rx = px - c.p[0], ry = py - c.p[1], rz = pz - c.p[2];
  let vx = c.v[0] + c.w[1] * rz - c.w[2] * ry, vy = c.v[1] + c.w[2] * rx - c.w[0] * rz, vz = c.v[2] + c.w[0] * ry - c.w[1] * rx, sx = 0, sy = 0, sz = 0;
  if (d) {
    sx = px - d.p[0]; sy = py - d.p[1]; sz = pz - d.p[2];
    vx -= d.v[0] + d.w[1] * sz - d.w[2] * sy; vy -= d.v[1] + d.w[2] * sx - d.w[0] * sz; vz -= d.v[2] + d.w[0] * sy - d.w[1] * sx;
  }
  const vn = vx * nx + vy * ny + vz * nz;
  if (vn >= 0) return 0;
  const jn = (-(1 + (vn < -1.5 ? quica : 0)) * vn) / (c.cede(rx, ry, rz, nx, ny, nz) + (d ? d.cede(sx, sy, sz, nx, ny, nz) : 0));
  let tx = vx - nx * vn, ty = vy - ny * vn, tz = vz - nz * vn, jt = 0;
  const vt = Math.hypot(tx, ty, tz);
  if (vt > 1e-4) { tx /= vt; ty /= vt; tz /= vt; jt = -Math.min(atrito * jn, vt / (c.cede(rx, ry, rz, tx, ty, tz) + (d ? d.cede(sx, sy, sz, tx, ty, tz) : 0))); }
  const jx = nx * jn + tx * jt, jy = ny * jn + ty * jt, jz = nz * jn + tz * jt;
  c.impulso(jx, jy, jz, rx, ry, rz);
  d?.impulso(-jx, -jy, -jz, sx, sy, sz);
  return -vn;
}

function anotar(c, forca, vt, px, py, pz, nx, ny, nz, com) {
  c.eventos.push({ t: 'batida', f: forca, raspa: vt, p: [px, py, pz], n: [nx, ny, nz], com });
}

/** Retângulo do carro no chão: centro, frente e lado, meio comprimento e meia largura. */
function planta(c) {
  const o = c.origem(), l = Math.hypot(c.Z[0], c.Z[2]) || 1, fx = c.Z[0] / l, fz = c.Z[2] / l;
  return { x: o[0], z: o[2], y0: o[1] + 0.16, y1: o[1] + c.meta.alt * Math.max(c.Y[1], 0.5), fx, fz, sx: fz, sz: -fx, w: c.meta.larg / 2 - 0.04, l: (c.meta.compr / 2) * (0.35 + 0.65 * l) };
}

export function paredes(c, mundo) {
  if (c.vel < 0.02 && !c.empurrado) return;
  const P = planta(c), raio = P.l + 0.9, alvo = c.p[1];
  let forte = 0, quem = null;
  const bate = (px, pz, pen, nx, nz, y0, y1, atr, quica, com) => {
    const py = Math.min(Math.max(alvo - 0.1, y0), y1 - 0.05, alvo + 0.15), rx = px - c.p[0], rz = pz - c.p[2];
    const tx = -nz, tz = nx, vt = Math.abs((c.v[0] + c.w[1] * rz) * tx + (c.v[2] - c.w[1] * rx) * tz), f = contato(c, null, px, py, pz, nx, 0, nz, atr, quica), k = Math.max(0, pen - 0.004) * 0.4;
    c.p[0] += nx * k; c.p[2] += nz * k;
    if (f + vt * 0.04 > forte) { forte = f + vt * 0.04; quem = [f, vt, px, py, pz, nx, 0, nz, com]; }
  };
  mundo.paredes(P.x, P.z, raio, (ax, az, bx, bz, y0, y1) => {
    if (y1 < P.y0 + 0.22 || y0 > P.y1) return;
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
    if (L < 0.05) return;
    let nx = -dz / L, nz = dx / L, d = (P.x - ax) * nx + (P.z - az) * nz;
    if (d < 0) { nx = -nx; nz = -nz; d = -d; }
    const alc = P.w * Math.abs(nx * P.sx + nz * P.sz) + P.l * Math.abs(nx * P.fx + nz * P.fz);
    if (d >= alc) return;
    // separação pelos lados do carro: se o muro não chega nele, nada feito
    const la = (ax - P.x) * P.sx + (az - P.z) * P.sz, lb = (bx - P.x) * P.sx + (bz - P.z) * P.sz, fa = (ax - P.x) * P.fx + (az - P.z) * P.fz, fb = (bx - P.x) * P.fx + (bz - P.z) * P.fz;
    if (Math.min(la, lb) > P.w || Math.max(la, lb) < -P.w || Math.min(fa, fb) > P.l || Math.max(fa, fb) < -P.l) return;
    let achou = false;
    for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const x = P.x + P.fx * P.l * i + P.sx * P.w * j, z = P.z + P.fz * P.l * i + P.sz * P.w * j, pen = -((x - ax) * nx + (z - az) * nz), t = ((x - ax) * dx + (z - az) * dz) / L;
      if (pen > 0 && pen < 2.2 && t > -0.05 && t < L + 0.05) { achou = true; bate(x, z, pen, nx, nz, y0, y1, 0.3, 0.12, 'parede'); }
    }
    if (achou) return;
    // quina do muro entrando na lateral do carro
    for (const [x, z, s, f] of [[ax, az, la, fa], [bx, bz, lb, fb]]) {
      const ps = P.w - Math.abs(s), pf = P.l - Math.abs(f);
      if (ps <= 0 || pf <= 0) continue;
      const lado = ps < pf, k = lado ? -Math.sign(s) : -Math.sign(f);
      bate(x, z, Math.min(ps, pf), lado ? P.sx * k : P.fx * k, lado ? P.sz * k : P.fz * k, y0, y1, 0.3, 0.12, 'parede');
      return;
    }
  }, (tx, tz, r) => {
    const s = (tx - P.x) * P.sx + (tz - P.z) * P.sz, f = (tx - P.x) * P.fx + (tz - P.z) * P.fz, cs = Math.min(Math.max(s, -P.w), P.w), cf = Math.min(Math.max(f, -P.l), P.l);
    let ds = cs - s, df = cf - f, d = Math.hypot(ds, df);
    if (d >= r) return;
    if (d < 1e-4) { const ps = P.w - Math.abs(s), pf = P.l - Math.abs(f); if (ps < pf) { ds = -Math.sign(s) || 1; df = 0; d = -ps; } else { ds = 0; df = -Math.sign(f) || 1; d = -pf; } } else { ds /= d; df /= d; }
    bate(P.x + P.sx * cs + P.fx * cf, P.z + P.sz * cs + P.fz * cf, r - d, P.sx * ds + P.fx * df, P.sz * ds + P.fz * df, P.y0, P.y1, 0.35, 0.08, 'tronco');
  });
  if (quem) anotar(c, ...quem);
}

/** Lataria no chão: só entra na conta qdo o carro tá torto, voando ou no fim de curso. */
export function lataria(c, mundo) {
  let calmo = c.Y[1] > 0.93;
  for (const o of c.rodas) if (!o.toca || o.comp > c.sag[o.i] + c.f.susp.curso) calmo = false;
  if (calmo) return;
  const { p, X, Y, Z } = c;
  let sobe = 0, forte = 0, onde = null;
  for (const a of c.cantos) {
    const x = p[0] + X[0] * a[0] + Y[0] * a[1] + Z[0] * a[2], y = p[1] + X[1] * a[0] + Y[1] * a[1] + Z[1] * a[2], z = p[2] + X[2] * a[0] + Y[2] * a[1] + Z[2] * a[2];
    if (!mundo.chao(x, z, y + 0.9, S)) continue;
    const pen = S.y - y;
    if (pen <= 0) continue;
    const vt = Math.hypot(c.v[0], c.v[2]), f = contato(c, null, x, y, z, S.nx, S.ny, S.nz, 0.42, 0.1);
    sobe = Math.max(sobe, pen);
    if (f > forte || (f > 0 && !onde)) { forte = f; onde = [f, vt, x, y, z, S.nx, S.ny, S.nz, 'chao']; }
  }
  if (sobe > 0.01) p[1] += (sobe - 0.01) * 0.3;
  if (onde) anotar(c, ...onde);
}

/** Boi no caminho: meia tonelada que cede. O carro para como em barranco mole, o bicho dá uns passos pro lado e vai embora inteiro. b = { x, y, z, esc, leva }; devolve pra que lado ele saiu. */
export function bicho(c, b) {
  const dx = b.x - c.p[0], dz = b.z - c.p[2];
  if (Math.abs(dx) > 5 || Math.abs(dz) > 5 || Math.abs(c.p[1] - b.y) > 3) return null;
  const P = planta(c), gordo = 0.6 * b.esc, ao = (b.x - P.x) * P.fx + (b.z - P.z) * P.fz, la = (b.x - P.x) * P.sx + (b.z - P.z) * P.sz, pf = P.l + gordo - Math.abs(ao), pl = P.w + gordo - Math.abs(la);
  if (pf <= 0 || pl <= 0) return null;
  const s = pf < pl ? Math.sign(ao) || 1 : Math.sign(la) || 1, nx = (pf < pl ? P.fx : P.sx) * s, nz = (pf < pl ? P.fz : P.sz) * s, fundo = Math.min(pf, pl), py = b.y + 0.75, px = b.x - nx * gordo, pz = b.z - nz * gordo;
  const m = 480 * b.esc ** 3, rx = px - c.p[0], ry = py - c.p[1], rz = pz - c.p[2], v = b.leva ?? [0, 0], vn = (c.v[0] + c.w[1] * rz - v[0]) * nx + (c.v[2] - c.w[1] * rx - v[1]) * nz;
  b.x += nx * fundo; b.z += nz * fundo;
  if (vn > 0.25) {
    const J = vn / (c.cede(rx, ry, rz, nx, 0, nz) + 1 / m), l = Math.sign(la) || 1, q = l * Math.max(0, 2.2 - l * (v[0] * P.sx + v[1] * P.sz)), lx = v[0] + (nx * J) / m + P.sx * q, lz = v[1] + (nz * J) / m + P.sz * q, k = Math.min(1, 13 / Math.hypot(lx, lz)); // escorre pela lateral, senão vai de carona no capô
    c.impulso(-nx * J, 0, -nz * J, rx, ry, rz);
    b.leva = [lx * k, lz * k];
    anotar(c, vn * 0.55, 0, px, py, pz, -nx, 0, -nz, 'boi');
  }
  return [nx, nz];
}

/** Dois carros. Eixo separador nos 4 lados, contato na média das quinas que entraram. */
export function carros(a, b) {
  const dx = a.p[0] - b.p[0], dz = a.p[2] - b.p[2], R = (a.meta.compr + b.meta.compr) / 2 + 0.6;
  if (dx * dx + dz * dz > R * R) return 0;
  const A = planta(a), B = planta(b);
  if (A.y0 > B.y1 || B.y0 > A.y1) return 0;
  const cx = A.x - B.x, cz = A.z - B.z;
  let melhor = 1e9, nx = 0, nz = 0;
  for (const [ex, ez] of [[A.fx, A.fz], [A.sx, A.sz], [B.fx, B.fz], [B.sx, B.sz]]) {
    const ra = A.l * Math.abs(A.fx * ex + A.fz * ez) + A.w * Math.abs(A.sx * ex + A.sz * ez), rb = B.l * Math.abs(B.fx * ex + B.fz * ez) + B.w * Math.abs(B.sx * ex + B.sz * ez), d = cx * ex + cz * ez, pen = ra + rb - Math.abs(d);
    if (pen <= 0) return 0;
    if (pen < melhor) { melhor = pen; const s = d < 0 ? -1 : 1; nx = ex * s; nz = ez * s; }
  }
  let px = 0, pz = 0, n = 0;
  for (const [P, Q] of [[A, B], [B, A]]) for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const x = P.x + P.fx * P.l * i + P.sx * P.w * j, z = P.z + P.fz * P.l * i + P.sz * P.w * j, u = x - Q.x, w = z - Q.z;
    if (Math.abs(u * Q.fx + w * Q.fz) <= Q.l + 0.02 && Math.abs(u * Q.sx + w * Q.sz) <= Q.w + 0.02) { px += x; pz += z; n++; }
  }
  if (!n) { px = (A.x + B.x) / 2; pz = (A.z + B.z) / 2; n = 1; }
  px /= n; pz /= n;
  const py = (a.p[1] + b.p[1]) / 2 - 0.05, vt = Math.abs((a.v[0] - b.v[0]) * -nz + (a.v[2] - b.v[2]) * nx), f = contato(a, b, px, py, pz, nx, 0, nz, 0.28, 0.16), t = a.m + b.m, k = Math.max(0, melhor - 0.01) * 0.45;
  a.p[0] += (nx * k * b.m) / t; a.p[2] += (nz * k * b.m) / t;
  b.p[0] -= (nx * k * a.m) / t; b.p[2] -= (nz * k * a.m) / t;
  if (f > 0.05 || vt > 1) { const q = (f * 2 * b.m) / t, r = (f * 2 * a.m) / t; anotar(a, q, vt, px, py, pz, nx, 0, nz, b); anotar(b, r, vt, px, py, pz, -nx, 0, -nz, a); }
  return f;
}
// RNCWEB
