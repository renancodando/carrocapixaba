// Batida: parede, tronco, outro carro e teto no asfalto. Encostão é impulso seco; pancada de verdade a lata cede primeiro e quase não quica depois.
import { afundar, aguenta, cedido, dentro } from './mossa.js';

const S = {}, PASSO = 1 / 240;
let cedeu = false; // o último contato passou do que a chapa segura?

/** Resolve um contato. n aponta pra fora do obstáculo (empurra c). d = outro corpo ou null. teto = impulso que a lata aguenta nesse passo. Devolve a pancada em m/s. */
function contato(c, d, px, py, pz, nx, ny, nz, atrito, quica, teto = Infinity) {
  cedeu = false;
  const rx = px - c.p[0], ry = py - c.p[1], rz = pz - c.p[2];
  let vx = c.v[0] + c.w[1] * rz - c.w[2] * ry, vy = c.v[1] + c.w[2] * rx - c.w[0] * rz, vz = c.v[2] + c.w[0] * ry - c.w[1] * rx, sx = 0, sy = 0, sz = 0;
  if (d) {
    sx = px - d.p[0]; sy = py - d.p[1]; sz = pz - d.p[2];
    vx -= d.v[0] + d.w[1] * sz - d.w[2] * sy; vy -= d.v[1] + d.w[2] * sx - d.w[0] * sz; vz -= d.v[2] + d.w[0] * sy - d.w[1] * sx;
  }
  const vn = vx * nx + vy * ny + vz * nz;
  if (vn >= 0) return 0;
  const mole = c.cede(rx, ry, rz, nx, ny, nz) + (d ? d.cede(sx, sy, sz, nx, ny, nz) : 0), volta = c.tempo - (c.dobra?.t ?? -1) < 0.03 ? 0.09 * Math.min(c.dobra.v, 18) : vn < -1.5 ? -quica * vn : 0;
  let jn = -vn / mole;
  cedeu = vn < -1.6 && jn > teto;
  if (cedeu) { jn = teto; c.dobra = { t: c.tempo, v: Math.max(-vn, c.tempo - (c.dobra?.t ?? -1) < 0.03 ? c.dobra.v : 0) }; } else jn += volta / mole; // chapa dobrada ainda devolve uns 9%, é o tranquinho pra trás no fim
  let tx = vx - nx * vn, ty = vy - ny * vn, tz = vz - nz * vn, jt = 0;
  const vt = Math.hypot(tx, ty, tz);
  if (vt > 1e-4) { tx /= vt; ty /= vt; tz /= vt; jt = -Math.min(atrito * jn, vt / (c.cede(rx, ry, rz, tx, ty, tz) + (d ? d.cede(sx, sy, sz, tx, ty, tz) : 0))); }
  const jx = nx * jn + tx * jt, jy = ny * jn + ty * jt, jz = nz * jn + tz * jt;
  c.impulso(jx, jy, jz, rx, ry, rz);
  d?.impulso(-jx, -jy, -jz, sx, sy, sz);
  return -vn;
}

/** Avisa o resto do jogo. Pancada que dura vários passos é uma só: do segundo em diante só o raspão interessa. */
function anotar(c, forca, vt, px, py, pz, nx, ny, nz, com) {
  const u = c.pancada, nova = !u || c.tempo - u.t > 0.3 || c.tempo < u.t || forca > u.f * 1.2 + 0.5;
  if (nova) c.pancada = { t: c.tempo, f: forca };
  if (nova && forca > 1.6 && (com === 'boi' || com === 'chao')) { const o = c.origem(); afundar(c, dentro(c, px - o[0], py - o[1], pz - o[2]), dentro(c, nx, ny, nz), Math.min(0.2, 0.018 * forca)); }
  c.eventos.push({ t: 'batida', f: nova ? forca : 0, raspa: vt, p: [px, py, pz], n: [nx, ny, nz], com });
}

/** Retângulo do carro no chão: centro, frente e lado, meio comprimento e meia largura. */
function planta(c) {
  const o = c.origem(), l = Math.hypot(c.Z[0], c.Z[2]) || 1, fx = c.Z[0] / l, fz = c.Z[2] / l;
  return { x: o[0], z: o[2], y0: o[1] + 0.16, y1: o[1] + c.meta.alt * Math.max(c.Y[1], 0.5), fx, fz, sx: fz, sz: -fx, w: c.meta.larg / 2 - 0.04, l: (c.meta.compr / 2) * (0.35 + 0.65 * l) };
}

export function paredes(c, mundo, dt = PASSO) {
  if (c.vel < 0.02 && !c.empurrado) return;
  const P = planta(c), raio = P.l + 0.9, o = c.origem(), fila = [];
  const la = (x, z) => (x - P.x) * P.sx + (z - P.z) * P.sz, ao = (x, z) => (x - P.x) * P.fx + (z - P.z) * P.fz;
  // quanto falta descontar: a chapa que já foi pra dentro não bate de novo
  const bate = (x, z, pen, nx, nz, y0, y1, atr, quica, com, larg, parte = 0.5) => {
    const y = (Math.max(y0, P.y0) + Math.min(y1, P.y1)) / 2, l = dentro(c, x - o[0], y - o[1], z - o[2]), n = dentro(c, nx, 0, nz), ja = cedido(c, l, n);
    return { x, z, falta: pen - ja, ja, nx, nz, y0, y1, atr, quica, com, l, n, larg, parte, altu: Math.max(0, (Math.min(y1, P.y1) - Math.max(y0, P.y0)) / 2 - 0.1) };
  };
  /** Coisa fina que entrou no retângulo: sai pelo lado em que falta menos, já contando a lata dobrada. Sem isso poste no meio do capô cuspia o carro de lado. */
  const espeto = (x, z, r, s, f, y0, y1, atr, quica, com) => {
    const ks = -Math.sign(s) || 1, kf = -Math.sign(f) || 1, a = bate(P.x + P.fx * f - P.sx * P.w * ks, P.z + P.fz * f - P.sz * P.w * ks, P.w - Math.abs(s) + r, P.sx * ks, P.sz * ks, y0, y1, atr, quica, com, r, 0.36), b = bate(P.x + P.sx * s - P.fx * P.l * kf, P.z + P.sz * s - P.fz * P.l * kf, P.l - Math.abs(f) + r, P.fx * kf, P.fz * kf, y0, y1, atr, quica, com, r, 0.42);
    const q = a.falta < b.falta ? a : b;
    if (q.falta > 0) fila.push(q);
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
    const l0 = la(ax, az), l1 = la(bx, bz), f0 = ao(ax, az), f1 = ao(bx, bz);
    if (Math.min(l0, l1) > P.w || Math.max(l0, l1) < -P.w || Math.min(f0, f1) > P.l || Math.max(f0, f1) < -P.l) return;
    let achou = false;
    for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const x = P.x + P.fx * P.l * i + P.sx * P.w * j, z = P.z + P.fz * P.l * i + P.sz * P.w * j, pen = -((x - ax) * nx + (z - az) * nz), t = ((x - ax) * dx + (z - az) * dz) / L;
      if (pen > 0 && pen < 2.2 && t > -0.05 && t < L + 0.05) { achou = true; const q = bate(x, z, pen, nx, nz, y0, y1, 0.3, 0.12, 'parede', 0.12); if (q.falta > 0) fila.push(q); }
    }
    if (achou) return;
    // quina do muro entrando na lateral do carro
    for (const [x, z, s, f] of [[ax, az, l0, f0], [bx, bz, l1, f1]]) if (Math.abs(s) < P.w && Math.abs(f) < P.l) { espeto(x, z, 0, s, f, y0, y1, 0.3, 0.12, 'parede'); return; }
  }, (tx, tz, r) => {
    const s = la(tx, tz), f = ao(tx, tz), cs = Math.min(Math.max(s, -P.w), P.w), cf = Math.min(Math.max(f, -P.l), P.l), ds = cs - s, df = cf - f, d = Math.hypot(ds, df);
    if (d >= r) return;
    if (d < 0.02 || !ds || !df) { espeto(tx, tz, r, s, f, P.y0, P.y1, 0.35, 0.08, 'tronco'); return; }
    const q = bate(P.x + P.sx * cs + P.fx * cf, P.z + P.sz * cs + P.fz * cf, r - d, (P.sx * ds + P.fx * df) / d, (P.sz * ds + P.fz * df) / d, P.y0, P.y1, 0.35, 0.08, 'tronco', r, 0.42);
    if (q.falta > 0) fila.push(q);
  });
  if (!fila.length) return;
  const alvo = c.p[1];
  let forte = -1, quem = null;
  const resolve = (q) => {
    const { x, z, nx, nz } = q, py = Math.min(Math.max(alvo - 0.1, q.y0), q.y1 - 0.05, alvo + 0.15), rx = x - c.p[0], rz = z - c.p[2];
    const vt = Math.abs((c.v[0] + c.w[1] * rz) * -nz + (c.v[2] - c.w[1] * rx) * nx), f = contato(c, null, x, py, z, nx, 0, nz, q.atr, q.quica, aguenta(q.n, q.ja + q.falta / 2) * c.m * q.parte * dt);
    if (f + vt * 0.04 > forte) { forte = f + vt * 0.04; quem = [f, vt, x, py, z, nx, 0, nz, q.com]; }
    if (cedeu) afundar(c, q.l, q.n, q.falta, q.larg, q.altu);
    return cedeu;
  };
  while (fila.length) {
    const a = fila.shift(), i = fila.findIndex((b) => a.nx * b.nx + a.nz * b.nz > 0.995), b = i < 0 ? null : fila.splice(i, 1)[0];
    if (b) { // duas quinas no mesmo muro é a frente inteira: resolve o meio primeiro. uma de cada vez o carro levava um coice que não existe
      const k = b.falta / (a.falta + b.falta), meio = (u, v) => u + (v - u) * k;
      if (resolve({ ...a, x: meio(a.x, b.x), z: meio(a.z, b.z), falta: (a.falta + b.falta) / 2, ja: (a.ja + b.ja) / 2, l: a.l.map((v, j) => (v + b.l[j]) / 2), larg: Math.hypot(a.l[0] - b.l[0], a.l[2] - b.l[2]) * 0.48, parte: 1 })) continue;
    }
    for (const q of b ? [a, b] : [a]) if (!resolve(q)) { const k = Math.max(0, q.falta - 0.004) * 0.4; c.p[0] += q.nx * k; c.p[2] += q.nz * k; }
  }
  anotar(c, ...quem);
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

/** Dois carros. Eixo separador nos 4 lados, contato na média das quinas que entraram. Quem tem a lata mais mole dobra mais. */
export function carros(a, b, dt = PASSO) {
  const dx = a.p[0] - b.p[0], dz = a.p[2] - b.p[2], R = (a.meta.compr + b.meta.compr) / 2 + 0.6;
  if (dx * dx + dz * dz > R * R) return 0;
  const A = planta(a), B = planta(b);
  if (A.y0 > B.y1 || B.y0 > A.y1) return 0;
  const cx = A.x - B.x, cz = A.z - B.z, eixos = [];
  for (const [ex, ez] of [[A.fx, A.fz], [A.sx, A.sz], [B.fx, B.fz], [B.sx, B.sz]]) {
    const ra = A.l * Math.abs(A.fx * ex + A.fz * ez) + A.w * Math.abs(A.sx * ex + A.sz * ez), rb = B.l * Math.abs(B.fx * ex + B.fz * ez) + B.w * Math.abs(B.sx * ex + B.sz * ez), d = cx * ex + cz * ez, pen = ra + rb - Math.abs(d), s = d < 0 ? -1 : 1;
    if (pen <= 0) return 0;
    eixos.push([ex * s, ez * s, pen, ra, rb]);
  }
  let px = 0, pz = 0, k = 0;
  for (const [P, Q] of [[A, B], [B, A]]) for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const x = P.x + P.fx * P.l * i + P.sx * P.w * j, z = P.z + P.fz * P.l * i + P.sz * P.w * j, u = x - Q.x, w = z - Q.z;
    if (Math.abs(u * Q.fx + w * Q.fz) <= Q.l + 0.02 && Math.abs(u * Q.sx + w * Q.sz) <= Q.w + 0.02) { px += x; pz += z; k++; }
  }
  if (k) { px /= k; pz /= k; } else { px = (A.x + B.x) / 2; pz = (A.z + B.z) / 2; }
  const oa = a.origem(), ob = b.origem(), y0 = Math.max(A.y0, B.y0), y1 = Math.min(A.y1, B.y1), ym = (y0 + y1) / 2;
  let q = null;
  for (const [nx, nz, pen, ra, rb] of eixos) {
    // onde o contato cai na face de cada um
    const ka = (px - A.x) * nx + (pz - A.z) * nz + ra, kb = (px - B.x) * nx + (pz - B.z) * nz - rb;
    const la = dentro(a, px - nx * ka - oa[0], ym - oa[1], pz - nz * ka - oa[2]), lb = dentro(b, px - nx * kb - ob[0], ym - ob[1], pz - nz * kb - ob[2]), na = dentro(a, nx, 0, nz), nb = dentro(b, -nx, 0, -nz), ja = cedido(a, la, na), jb = cedido(b, lb, nb), falta = pen - ja - jb;
    if (falta <= 0) return 0;
    if (!q || falta < q.falta) q = { nx, nz, falta, la, lb, na, nb, ja, jb };
  }
  const { nx, nz, falta, la, lb, na, nb, ja, jb } = q, meia = (P) => P.l * Math.abs(P.fx * -nz + P.fz * nx) + P.w * Math.abs(P.sx * -nz + P.sz * nx), ha = meia(A), hb = meia(B), ta = A.x * -nz + A.z * nx, tb = B.x * -nz + B.z * nx;
  const larg = Math.max(0.05, (Math.min(ta + ha, tb + hb) - Math.max(ta - ha, tb - hb)) / 2), altu = Math.max(0, (y1 - y0) / 2 - 0.1), fa = aguenta(na, ja + falta / 4) * a.m, fb = aguenta(nb, jb + falta / 4) * b.m;
  const py = (a.p[1] + b.p[1]) / 2 - 0.05, vt = Math.abs((a.v[0] - b.v[0]) * -nz + (a.v[2] - b.v[2]) * nx), f = contato(a, b, px, py, pz, nx, 0, nz, 0.28, 0.16, Math.min(fa, fb) * Math.min(1, 0.35 + larg) * dt), t = a.m + b.m;
  if (cedeu) {
    const mole = fa === Infinity ? 0 : fb === Infinity ? 1 : fb / (fa + fb);
    if (mole > 0) afundar(a, la, na, falta * mole, larg, altu);
    if (mole < 1) afundar(b, lb, nb, falta * (1 - mole), larg, altu);
  } else {
    const k = Math.max(0, falta - 0.01) * 0.45;
    a.p[0] += (nx * k * b.m) / t; a.p[2] += (nz * k * b.m) / t;
    b.p[0] -= (nx * k * a.m) / t; b.p[2] -= (nz * k * a.m) / t;
  }
  if (f > 0.05 || vt > 1) { anotar(a, (f * 2 * b.m) / t, vt, px, py, pz, nx, 0, nz, b); anotar(b, (f * 2 * a.m) / t, vt, px, py, pz, -nx, 0, -nz, a); }
  return f;
}
// RNCWEB
