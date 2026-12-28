// Buraco, areia e poça na pista. O desenho é do shader, o tombo é da física, e os dois saem da mesma conta: mexeu aqui, mexe no vias.glsl.
const F = Math.fround, fr = (x) => F(x - Math.floor(x)), saturar = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x), suave = (x) => { const t = saturar(x); return t * t * (3 - 2 * t); }, degrau = (a, b, x) => suave((x - a) / (b - a));
const CELA = 9, LADO = 128; // um sorteio a cada 9 m de rua; grade de busca de 8 m
/** Chance por sorteio, da BR até o beco. Rua ruim multiplica, rua boa quase zera. */
const CHANCE = [0.002, 0.004, 0.008, 0.016, 0.022, 0.03], RUIM = 3.2, BOA = 0.45;

function mexe(n) {
  n = (Math.imul(n, 747796405) + 2891336453) >>> 0;
  n = Math.imul((n >>> ((n >>> 28) + 4)) ^ n, 277803737) >>> 0;
  return ((n >>> 22) ^ n) >>> 0;
}

/** Cada rua começa a contar de um metro diferente, senão todas têm o mesmo remendo no mesmo lugar. E umas a prefeitura esqueceu. */
export function jeitoDaRua(v) {
  const h = mexe(Math.imul(v.a, 7919) ^ v.b);
  v.desl = 100 + (h % 8000);
  v.ruim = (h >>> 12) % 100 < (v.classe <= 1 ? 6 : v.classe === 2 ? 14 : 30);
}

/** Lista [x, z, tx, tz, raio ao longo, raio de lado, fundura] e a grade pra achar rápido. */
export function buracosDe(vs, emVia) {
  const l = [], casa = new Uint8Array(LADO * LADO), r = {};
  for (const v of vs) {
    if (v.ponte || v.piso !== 0 || v.classe > 5) continue;
    const nf = Math.max(v.faixas, 1), util = (v.meia * 2) / nf, chance = CHANCE[v.classe] * (v.ruim ? RUIM : BOA);
    for (let k = Math.floor((v.t0 + v.desl) / CELA); k <= (v.t1 + v.desl) / CELA; k++) {
      let n = mexe((Math.imul(k, 7) + v.classe) >>> 0);
      if ((n & 65535) / 65536 > chance) continue;
      n = mexe(n);
      const f = ((n & 255) / 255) * 0.999 * nf, s = (k + 0.25 + (0.5 * ((n >>> 8) & 255)) / 255) * CELA - v.desl;
      if (s < v.t0 + (v.cruzA ? 3 : 0) || s > v.t1 - (v.cruzB ? 3 : 0)) continue;
      emVia(v, s, r);
      const u = -v.meia + (Math.floor(f) + 0.5) * util + (f % 1 < 0.5 ? -1 : 1) * Math.min(util * 0.25, 0.82), raio = 0.2 + (0.3 * ((n >>> 16) & 255)) / 255, x = r.x - r.tz * u, z = r.z + r.tx * u;
      if (x < 0 || z < 0 || x >= 1024 || z >= 1024 || l.length >= 7 * 254) continue;
      l.push(x, z, r.tx, r.tz, raio * 1.3, raio, 0.03 + (0.05 * (n >>> 24)) / 255);
      for (const [i, j] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) { const ci = (x + i) >> 3, cj = (z + j) >> 3; if (ci >= 0 && cj >= 0 && ci < LADO && cj < LADO) casa[cj * LADO + ci] = l.length / 7; }
    }
  }
  return l.length ? { l: Float32Array.from(l), casa } : null;
}

/** Quanto o asfalto afunda aqui, em metro. */
export function fundura(g, x, z) {
  const k = g.casa[(z >> 3) * LADO + (x >> 3)];
  if (!k) return 0;
  const l = g.l, o = (k - 1) * 7, dx = x - l[o], dz = z - l[o + 1], a = dx * l[o + 2] + dz * l[o + 3], b = dz * l[o + 2] - dx * l[o + 3], d = Math.hypot(a / l[o + 4], b / l[o + 5]);
  return d >= 1 ? 0 : l[o + 6] * suave((1 - d) / 0.28);
}

/* acaso() e ruidoV() do ruido.glsl em meia precisão de placa de vídeo. Com double sai outro sorteio e a poça vai parar do outro lado da rua */
function acaso(x, y) {
  let a = fr(F(x * F(0.1031))), b = fr(F(y * F(0.1031))), c = a;
  const d = F(F(F(a * F(b + F(33.33))) + F(b * F(c + F(33.33)))) + F(c * F(a + F(33.33))));
  a = F(a + d); b = F(b + d); c = F(c + d);
  return fr(F(F(a + b) * c));
}
function ruido(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = suave(x - i), v = suave(y - j), a = acaso(i, j), b = acaso(i, j + 1);
  return (a + (acaso(i + 1, j) - a) * u) * (1 - v) + (b + (acaso(i + 1, j + 1) - b) * u) * v;
}

/** Quanto essa beirada junta areia (0 = longe da praia). tem = mapa da areia já interpolado, 0 a 1. */
function areiaSolta(x, z, tem) {
  const q = ruido(x * 0.31, z * 0.31) * 0.46 + ruido(x * 1.3, z * 1.3) * 0.26 + 0.14 - 1.02 + tem * 0.56;
  return suave(q / 0.3) * 0.8 + suave((q + 0.3) / 0.4) * 0.16;
}

/**
 * O que tá por cima do asfalto nesse ponto: s.areia (0–1) e s.agua (0–1 de poça). x, z já no atlas de 8 km; s traz o que a
 * malha sabe da rua (u, meia, fl, guia, barro). Os ruídos miúdos do shader ficaram de fora, o pneu não percebe.
 */
export function pele(x, z, s, tem, poca, chuva) {
  const u = Math.abs(s.u), meia = s.meia, nf = Math.max(s.fl & 7, 1), util = (meia * 2) / nf, k = (s.u + meia) / util, q = Math.abs(k - Math.floor(k) - 0.5) * util, trilha = s.tipo ? 0.3 : Math.exp(-(((q - Math.min(util * 0.25, 0.82)) / 0.3) ** 2));
  s.areia = tem > 0.02 ? areiaSolta(x, z, tem * (s.tipo ? 0.16 : 0.16 * (1 - 0.7 * trilha) + (0.94 + 0.112 * trilha) * s.guia * degrau(meia - 1.5, meia - 0.05, u))) : 0;
  if (s.barro > 0.02) s.areia = Math.max(s.areia, suave((s.barro - 0.85 * (ruido(x * 0.7, z * 0.7) * 0.45 + ruido(x * 2.6, z * 2.6) * 0.33 + 0.11)) / 0.24) * (0.7 + 0.3 * degrau(0.3, 0.8, s.barro)));
  s.agua = 0;
  if (poca < 0.01) return;
  const baixo = s.tipo ? 0.5 : 0.5 + (s.fl & 8 ? 0.1 : 0.5 * (1 - degrau(0, meia * 0.5, u))) - 1.3 * degrau(meia - 1.1, meia - 0.15, u) - 0.35 * trilha, corte = 0.8 - poca * (0.17 + 0.07 * Math.min(chuva, 1.5));
  s.agua = degrau(corte, corte + 0.09 - poca * 0.04, ruido(x * 0.13, z * 0.13) * 0.55 + ruido(x * 0.47, z * 0.47) * 0.3 + (1 - baixo) * 0.15) * suave(poca / 0.12);
}
// RNCWEB
