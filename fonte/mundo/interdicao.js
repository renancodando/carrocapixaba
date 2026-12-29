// Onde o mapa acaba a estrada continua na vida real, então ela fecha do jeito que fecharia de verdade:
// asfalto ganha barreira e placa de interditado, estrada de chão ganha porteira. Parede invisível é preguiça.
import { emVia } from './malha_vias.js';

export const FECHO = ['jersey', 'cavalete', 'aviso', 'porteira', 'esticador', 'mourao'];
const [JERSEY, CAVALETE, AVISO, PORTEIRA, ESTICADOR, MOURAO] = FECHO.map((_, k) => k), PECA = 2.02, FOLHA = 3, VAO = 2.6;

const PASSO = 12, SOME = 330;

/**
 * Estrada que o mapa corta no meio ganha mais uns 300 m no quilômetro inventado, virando pra onde o morro deixa, até sumir da vista.
 * Sem isto ela acabava reta 40 m atrás da barreira, igual pista de autorama. Acrescenta em vs; outras(no, v) são as ruas do msm nó, já no canto deste bloco.
 */
export function esticar(vs, H, real, outras) {
  for (const v of [...vs]) for (const s of [1, -1]) {
    const f = s > 0 ? v.c.length - 1 : 0, q = s > 0 ? f - 1 : 1, no = s > 0 ? v.b : v.a;
    let x = v.p[f * 2], z = v.p[f * 2 + 1], h = Math.atan2(x - v.p[q * 2], z - v.p[q * 2 + 1]), g = 0, L = 0;
    if (v.ponte || v.L < 9 || real(x, z)) continue;
    // tem outra rua ali: só rodovia que ia seguir reto continua, e a barreira vem pra dps da esquina
    const l = outras(no, v), segue = (w) => { const i = w.a === no ? 0 : w.c.length - 1, k = w.a === no ? 1 : i - 1, a = w.p[k * 2] - w.p[i * 2], b = w.p[k * 2 + 1] - w.p[i * 2 + 1]; return (a * Math.sin(h) + b * Math.cos(h)) / (Math.hypot(a, b) || 1) > 0.5; };
    if (l.length && (v.classe > 2 || v.piso > 3 || l.some((w) => w.classe <= v.classe || segue(w)))) continue;
    const p = [x, z], c = [0];
    let y = H.em(x, z);
    while (L < SOME) {
      let m = null;
      for (let k = -4; k <= 4; k++) {
        const e = Math.min(Math.max(g * 0.7 + k * 0.022, -0.1), 0.1), a = h + e, nx = x + Math.sin(a) * PASSO, nz = z + Math.cos(a) * PASSO, ny = H.em(nx, nz), b = a + e * 2;
        const custo = Math.abs(ny - y) / PASSO + (Math.abs(H.em(nx + Math.sin(b) * 40, nz + Math.cos(b) * 40) - y) / 52) * 0.8 + Math.abs(e) * 0.4 + Math.abs(k) * 0.004;
        if (!m || custo < m.custo) m = { custo, e, a, nx, nz, ny };
      }
      if (real(m.nx, m.nz) || Math.max(Math.abs(m.nx - 512), Math.abs(m.nz - 512)) > 1500 || m.ny < 0.9 || Math.abs(m.ny - y) > PASSO * 0.17) break;
      x = m.nx; z = m.nz; y = m.ny; h = m.a; g = m.e; L += PASSO;
      p.push(x, z); c.push(L);
    }
    if (c.length < 4) continue;
    vs.push({ ...v, p: Float32Array.from(p), c: Float32Array.from(c), L, z: null, a: no, b: -1 - vs.length, t0: s > 0 ? v.L - v.t1 : v.t0, t1: L, cruzA: false, cruzB: false, cedeA: false, cedeB: false, urbana: false, extra: true, fechar: l.length > 0 });
  }
  return vs;
}

/**
 * vs: ruas do bloco. ligadas(no, v): tem outra rua saindo desse nó? real(x, z): ainda é mapa de verdade?
 * Devolve peças [tipo, x, y, z, giro, tom ou placa] e muros [x0, z0, x1, z1, base, topo]; marca em v.fecha até onde dá pra andar.
 */
export function interditar(vs, H, real, ligadas) {
  const pecas = [], muros = [], r = {};
  vs.forEach((v, qual) => {
    delete v.fecha;
    for (const s of [1, -1]) {
      const n = v.p.length, fim = s > 0 ? n - 2 : 0;
      if (v.extra && (!v.fechar || s < 0)) continue;
      if (v.L < 9 || real(v.p[fim], v.p[fim + 1]) || ligadas(s > 0 ? v.b : v.a, v)) continue;
      // da ponta pra dentro até pisar em chão mapeado. a barreira fica um pouco depois da divisa, com a estrada seguindo atrás dela
      let q = 0;
      for (const de = (d) => emVia(v, s > 0 ? v.L - d : d, r); q < v.L && !real(de(q).x, r.z); q += 4);
      const d = v.extra ? v.L - Math.min(v.t0 + 14, v.L * 0.5) : Math.min(Math.max(q - 20, Math.min(10, v.L * 0.3)), v.L * 0.6), onde = s > 0 ? v.L - d : d;
      emVia(v, onde, r);
      const { x, z, tx, tz } = r, y = (a, b) => (v.ponte ? r.y : H.em(a, b)), giro = Math.atan2(-tx * s, -tz * s), em = (lado, frente) => [x - tz * lado - tx * s * frente, z + tx * lado - tz * s * frente];
      const por = (tipo, lado, frente, g, tom, eixo = lado) => { const [a, b] = em(lado, frente); pecas.push(tipo, a, y(...em(eixo, frente)), b, giro + g, tom); }, torto = (k, m) => Math.sin(qual * 12.9 + k * 78.2 + onde) * m;
      const parede = (a, b, alt) => { const [x0, z0] = em(a, 0), [x1, z1] = em(b, 0); muros.push(x0, z0, x1, z1, y((x0 + x1) / 2, (z0 + z1) / 2) - 0.6, y((x0 + x1) / 2, (z0 + z1) / 2) + alt); };
      if (v.piso < 4) {
        const c = Math.ceil((v.meia + (v.urbana ? 1.6 : 2.4)) * 2 / PECA), l = (c * PECA) / 2;
        for (let k = 0; k < c; k++) por(JERSEY, k * PECA + PECA / 2 - l, torto(k, 0.05), torto(k + 9, 0.035), k & 1 ? 0.9 : 0.1);
        for (const k of v.meia > 2.4 ? [-1, 1] : [0]) por(CAVALETE, k * v.meia * 0.52 + torto(k, 0.2), 3.6 + torto(k + 4, 0.5), torto(k + 2, 0.14), 0);
        // placa em duas metades, que cada quadradinho do atlas só dá 128 pixels
        por(AVISO, -s * 0.475, -0.75, 0, 9, 0);
        por(AVISO, s * 0.475, -0.75, 0, 10, 0);
        parede(-l, l, 0.95);
      } else {
        const c = Math.max(1, Math.round((v.meia * 2 - 1) / FOLHA)), l = (c * FOLHA) / 2;
        for (let k = 0; k < c; k++) por(PORTEIRA, k * FOLHA + FOLHA / 2 - l, 0, 0, (k * 0.37 + Math.abs(torto(1, 1))) % 1);
        for (const k of [-1, 1]) { por(ESTICADOR, k * (l + 0.12), 0, 0, 0.5); for (let e = 1; e < 6; e++) por(MOURAO, k * (l + 0.12 + e * VAO), torto(e, 0.08), 0, 0.3); }
        parede(-l, l, 1.25);
      }
      v.fecha = { ...v.fecha, [s > 0 ? 'b' : 'a']: onde };
    }
  });
  return { fecho: Float32Array.from(pecas), muros };
}
// RNCWEB
