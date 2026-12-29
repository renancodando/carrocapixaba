/*
 * Quem tá dentro do carro, visto da rua: motorista com a mão no volante, banco, painel e o casco escuro.
 * Interior de modelo da internet enxugado vira um monte de caco atrás do vidro. Isto aqui gasta menos e tem cara de gente dirigindo.
 */
import { MeshoptSimplifier } from 'meshoptimizer';
import { caps, corta, elip, esculpir, veste } from './implicito.mjs';
import { BONE, cabeca, CABELO, pescoco } from './cabeca.mjs';

// origem no quadril. volante fica sempre no msm lugar em relação a ele: quem se ajeita é o banco
export const BRACO = [0, 0.375, 0.46];
const INC = 0.42, R = 0.182;
const move = (l, o) => l.map((s) => ({ ...s, f: (x, y, z) => s.f(x - o[0], y - o[1], z - o[2]) }));
const bloco = (c, b, r, inc = 0, k = 0.02) => { const s = Math.sin(inc), q = Math.cos(inc); return { k, f: (x, y, z) => { const dy = y - c[1], dz = z - c[2], u = Math.abs(x - c[0]) - b[0] + r, v = Math.abs(dy * q - dz * s) - b[1] + r, w = Math.abs(dy * s + dz * q) - b[2] + r; return Math.hypot(Math.max(u, 0), Math.max(v, 0), Math.max(w, 0)) + Math.min(Math.max(u, v, w), 0) - r; } }; };
const parte = (mat, k, ...l) => ({ mat, k, p: l.map((e) => ({ l: e })) });

function motorista() {
  const topo = [0, -0.945, -0.08], om = [0.178, 0.45, -0.09], cot = [0.222, 0.345, 0.18], pul = [0.192, 0.392, 0.4], ao = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const tronco = [elip([0, 0.005, 0], [0.155, 0.115, 0.125]), elip([0, 0.14, -0.018], [0.143, 0.15, 0.112]), elip([0, 0.335, -0.075], [0.168, 0.17, 0.112], 0.05), caps([0, 0.457, -0.1], [0.143, 0.455, -0.1], 0.054, 0.056, 0.05), caps([0.108, 0.48, -0.108], [0.028, 0.545, -0.1], 0.042, 0.044, 0.04)];
  const braco = [elip([0.184, 0.433, -0.088], [0.055, 0.068, 0.056], 0.05), caps(om, cot, 0.048, 0.037, 0.03), elip(ao(om, cot, 0.5), [0.045, 0.047, 0.09], 0.04), caps(cot, pul, 0.038, 0.025, 0.03), elip(ao(cot, pul, 0.3), [0.041, 0.043, 0.08], 0.04)];
  const mao = [caps([0.19, 0.4, 0.42], [0.186, 0.412, 0.468], 0.026, 0.029, 0.025), caps([0.164, 0.432, 0.492], [0.166, 0.388, 0.486], 0.017, 0.015, 0.02), caps([0.186, 0.43, 0.488], [0.188, 0.386, 0.482], 0.015, 0.014, 0.014)];
  const coxa = [caps([0.09, 0, 0.03], [0.125, 0.112, 0.42], 0.083, 0.058, 0.04), caps([0.125, 0.112, 0.42], [0.12, -0.16, 0.62], 0.052, 0.038, 0.03)], fim = ao(om, cot, 0.56), d = cot.map((v, i) => v - om[i]);
  const pano = [veste(tronco, 0.01), elip([0, 0.13, -0.012], [0.158, 0.2, 0.127], 0.05), caps([0.108, 0.475, -0.11], [0.05, 0.517, -0.098], 0.054, 0.05, 0.04), corta([0, -1, 0], 0.03), corta([0, 1, 0.42], 0.483)];
  const manga = [veste(braco, 0.009), caps(om, fim, 0.066, 0.071, 0.05), corta(d, d.reduce((s, v, i) => s + v * fim[i], 0))];
  return { l: [parte(0, 0.035, [...tronco, ...move([...pescoco(), ...cabeca()], topo)], [...braco, ...mao]), parte(1, 0.045, pano, manga), parte(2, 0.03, [...coxa.map((c) => veste([c], 0.012)), elip([0, -0.03, 0.02], [0.172, 0.105, 0.15], 0.05)]), parte(3, 0.01, move(CABELO.curto, topo))], topo };
}
const banco = () => ({ l: [parte(0, 0.03, [bloco([0, 0.22, -0.262], [0.245, 0.33, 0.06], 0.05, 0.24), bloco([0.2, 0.2, -0.235], [0.05, 0.27, 0.06], 0.045, 0.24, 0.03), bloco([0, 0.665, -0.33], [0.135, 0.09, 0.045], 0.04, 0.2, 0.004)], [bloco([0, -0.15, 0.08], [0.25, 0.075, 0.26], 0.05, -0.1)])] });
const encosto = () => ({ l: [parte(0, 0.03, [bloco([0, 0.2, -0.23], [0.6, 0.3, 0.07], 0.05, 0.3), bloco([0.36, 0.55, -0.325], [0.13, 0.075, 0.045], 0.035, 0.3, 0.004)], [bloco([0, -0.14, 0.06], [0.61, 0.08, 0.24], 0.05, -0.08)])] });

const guardado = new Map();
/** Esculpe uma vez por execução e enxuga em quantos tamanhos pedirem. */
function peca(nome, fn, caixa, tris) {
  let c = guardado.get(nome);
  if (!c) guardado.set(nome, (c = esculpir(fn(), caixa)));
  const N = c.donos.length, at = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) at.set([c.nor[i * 3], c.nor[i * 3 + 1], c.nor[i * 3 + 2], c.oc[i]], i * 4);
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(c.idx), c.p, 3, at, 4, [0.35, 0.35, 0.35, 0.05], null, tris * 3, 0.3, []);
  return { ...c, idx };
}

/** Tira da própria lataria a altura do peitoril, a largura que sobra entre as portas e até onde vão os vidros da frente e de trás. */
export function medirCabine(m, C, [, , vz]) {
  const lado = [], centro = [];
  for (let t = 0; t < m.idx.length; t++) { const i = m.idx[t]; if (m.cl[i] !== C.vidro) continue; const p = [Math.abs(m.pos[i * 3]), m.pos[i * 3 + 1], m.pos[i * 3 + 2]]; if (Math.abs(m.nor[i * 3]) > 0.6 && Math.abs(p[2] - vz + 0.5) < 0.6) lado.push(p); else if (p[0] < 0.35) centro.push(p); }
  const sol = Math.min(...lado.map((p) => p[1])), pe = (l) => l.reduce((a, p) => (p[1] < a[1] ? p : a), [0, 9, 0])[2];
  return { sol, largura: Math.min(...lado.filter((p) => p[1] < sol + 0.05).map((p) => p[0])) - 0.07, frente: pe(centro.filter((p) => p[2] > vz)), fundo: pe(centro.filter((p) => p[2] < vz - 0.8)) + 0.06 };
}

/**
 * o = Malha que recebe, C = classes. Devolve a oclusão de cada vértice posto.
 * d = { volante, um (só um banco), atras (z do banco de trás), piso, sol: altura do peitoril, largura: meia largura livre, frente e fundo: pé do para-brisa e do vidro de trás }
 * so = só a pessoa: o interior original presta e fica. d.povo = quadril de cada passageiro
 */
export function ocupar(o, C, d, grau, so = false) {
  const [vx, vy, vz] = d.volante, H = [vx, vy - BRACO[1], vz - BRACO[2]], ao = [], escuro = d.pano ?? [0.03, 0.03, 0.033];
  const soltar = (p, desl, tinta, s = 1) => {
    const de = new Map();
    for (const i of p.idx) {
      let j = de.get(i);
      if (j === undefined) { const [cl, cor, rug] = tinta(p.donos[i]); j = o.vert([p.p[i * 3] * s + desl[0], p.p[i * 3 + 1] * s + desl[1], p.p[i * 3 + 2] * s + desl[2]], [p.nor[i * 3], p.nor[i * 3 + 1], p.nor[i * 3 + 2]], cl, cor, rug, 0); de.set(i, j); ao[j] = p.oc[i]; }
      o.idx.push(j);
    }
  };
  const t = (...n) => n[grau], CX = { x: 0.32, y: 1.12, z: 1.1, oy: -0.3, oz: -0.3, cel: 0.009 }, gente = motorista(), [, dy, dz] = gente.topo;
  // cor quem escolhe é o shader: aqui vai só o número do sorteio, e se aquilo é calça ou cabelo
  const veste = (n) => (g) => [[C.pele, [n * n, 0, 0], 0.6], [C.camisa, [n * n, 0, 0], 0.9], [C.calca, [n * n, 1, 0], 0.9], [C.calca, [n * n, 0, 0], 0.7]][g];
  soltar(peca('motorista', () => gente, CX, t(1500, 460, 190)), H, veste(0));
  (d.povo ?? []).forEach((p, k, l) => soltar(peca('motorista', () => gente, CX, t(460, 190, 110)), p, veste((k + 1) / l.length)));
  if (grau < 2) {
    const caixa = { x: 0.14, y: 0.5, z: 0.32, oy: 0.36, oz: -0.26, cel: 0.007 };
    soltar(peca('cabelao', () => ({ l: [parte(0, 0.01, move(CABELO.longo, [0, dy, dz]))] }), caixa, t(260, 70)), H, () => [C.cabelao, [0, 0, 0], 0.7]);
    soltar(peca('bone', () => ({ l: [parte(0, 0.01, move(BONE, [0, dy, dz]))] }), { ...caixa, z: 0.4 }, t(220, 60)), H, () => [C.bone, [0, 0, 0], 0.9]);
  }
  if (so) return ao;
  const forro = (cor, rug = 0.9) => () => [C.interior, cor, rug], B = { x: 0.32, y: 1.12, z: 0.8, oy: -0.27, oz: -0.45, cel: 0.012 };
  for (const x of d.um ? [vx] : [vx, -vx]) soltar(peca('banco', banco, B, t(420, 120, 40)), [x, H[1], H[2]], forro(escuro));
  if (d.atras !== undefined) soltar(peca('encosto', encosto, { x: 0.68, y: 1, z: 0.82, oy: -0.28, oz: -0.46, cel: 0.014 }, t(420, 110, 40)), [0, H[1] + 0.02, d.atras], forro(escuro), d.largura / 0.66);
  if (grau < 2) {
    // painel, com o capuz do relógio na frente do motorista, e o volante
    const L = d.largura, zp = Math.min(vz, d.frente - 0.45);
    soltar(peca(`painel${L}${vx}`, () => ({ l: [parte(0, 0.03, [bloco([0, -0.06, 0.27], [L, 0.1, 0.17], 0.07, 0.12), bloco([Math.abs(vx), 0.045, 0.2], [0.17, 0.05, 0.1], 0.045, 0.1, 0.03)])] }), { x: L + 0.03, y: 0.36, z: 0.46, oy: -0.2, oz: 0.05, cel: 0.014 }, t(240, 70)), [0, vy, zp], forro([0.022, 0.022, 0.024], 0.7));
    const n = t(28, 14), q = t(8, 4), e = [0, Math.cos(INC), Math.sin(INC)], f = [0, Math.sin(INC), -Math.cos(INC)], anel = [];
    const ponha = (p, N) => { const j = o.vert(p.map((v, k) => v + [vx, vy, vz][k]), N, C.interior, [0.014, 0.014, 0.015], 0.6, 0); ao[j] = 0.8; return j; };
    for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI, r = [Math.sin(a), Math.cos(a) * e[1], Math.cos(a) * e[2]]; for (let k = 0; k < q; k++) { const w = (k / q) * 2 * Math.PI, N = r.map((v, c) => v * Math.cos(w) + f[c] * Math.sin(w)); anel.push(ponha(r.map((v, c) => v * R + N[c] * 0.0145), N)); } }
    for (let i = 0; i < n; i++) for (let k = 0; k < q; k++) { const a = i * q + k, b = ((i + 1) % n) * q + k, c = i * q + ((k + 1) % q), g = ((i + 1) % n) * q + ((k + 1) % q); o.idx.push(anel[a], anel[c], anel[b], anel[b], anel[c], anel[g]); }
    // miolo e raios: três ripas dos dois lados
    const ripa = (a, b, l0, l1) => { const m = [b[0] - a[0], b[1] - a[1]], c = Math.hypot(...m), s = [-m[1] / c, m[0] / c], q4 = [[a, l0], [a, -l0], [b, -l1], [b, l1]].map(([p, l]) => { const x = p[0] + s[0] * l, y = p[1] + s[1] * l; return [x + f[0] * 0.006, y * e[1] + f[1] * 0.006, y * e[2] + f[2] * 0.006]; }), v = q4.map((p) => ponha(p, f)); o.idx.push(v[0], v[1], v[2], v[0], v[2], v[3], v[0], v[2], v[1], v[0], v[3], v[2]); };
    ripa([0, 0.045], [0, -0.062], 0.066, 0.05); ripa([0.05, 0], [R, 0.02], 0.024, 0.013); ripa([-0.05, 0], [-R, 0.02], 0.024, 0.013); ripa([0, -0.05], [0, -R], 0.026, 0.017);
  }
  // casco: assoalho, laterais e tampão. sem ele dava pra ver a roda do outro lado por dentro do carro
  const X = d.largura, y0 = d.piso ?? 0.3, y1 = d.sol, z1 = Math.min(vz + 0.36, d.frente - 0.05), z0 = (d.atras ?? H[2]) - 0.42, zt = d.fundo ?? z0;
  const face = (N, ...p) => { const v = p.map((c) => { const j = o.vert(c, N, C.interior, [0.012, 0.012, 0.013], 0.9, 0); ao[j] = 0.6; return j; }); o.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); };
  face([0, 1, 0], [X, y0, z0], [X, y0, z1], [-X, y0, z1], [-X, y0, z0]);
  for (const s of [1, -1]) { const p = [[s * X, y0, z0], [s * X, y1, z0], [s * X, y1, z1], [s * X, y0, z1]]; face([-s, 0, 0], ...(s > 0 ? p.reverse() : p)); }
  if (zt < z0 - 0.05) face([0, 1, 0], [X * 0.84, y1 - 0.02, zt], [X * 0.84, y1 - 0.02, z0 + 0.05], [-X * 0.84, y1 - 0.02, z0 + 0.05], [-X * 0.84, y1 - 0.02, zt]);
  return ao;
}
// RNCWEB
