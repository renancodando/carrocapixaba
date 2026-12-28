// As plantas dos marcos. Medida de verdade onde tem (Convento pela planta do OSM, farol pela lista da Marinha), olho no resto. n = 1 é a versão de longe.
import { Obra, MAT as M } from './obra.js';

const CAL = [238, 235, 227], PEDRA = [188, 184, 174], TELHA = [170, 94, 64], FOLHA = [58, 74, 62], PORTA = [84, 58, 40], BRANCO = [240, 240, 236], VERM = [186, 34, 28], ZINCADO = [168, 172, 174], CONCRETO = [186, 182, 172], ESCURO = [26, 30, 34];
const fileira = (de, ate, n, fn) => { for (let k = 0; k < n; k++) fn(de + ((ate - de) * (k + 0.5)) / n, k); };

/** Torre sineira: caixa, vão do sino nos quatro lados, cornija e coruchéu. */
function sineira(o, x, z, l, y0, y1, ponta, { n = 0, tampa = TELHA, qual = 0, bulbo = false } = {}) {
  const m = l / 2, vao = l * 0.42, ys = y1 - l * 0.95;
  o.caixa(x - m, y0, z - m, x + m, y1, z + m, M.cal, CAL, 'xXzZY', qual);
  if (!n) for (const y of [y1 - 0.25, ys - 0.5]) o.caixa(x - m - 0.18, y, z - m - 0.18, x + m + 0.18, y + 0.3, z + m + 0.18, M.cal, PEDRA);
  for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) o.vao(x + a * m, ys, z + b * m, a, b, vao, l * 0.72, { arco: true, cor: ESCURO, moldura: PEDRA, borda: n ? 0 : 0.14 });
  if (bulbo) o.torno(x, z, [[m * 0.98, y1], [m * 0.86, y1 + ponta * 0.22], [m * 0.5, y1 + ponta * 0.5], [m * 0.16, y1 + ponta * 0.72], [m * 0.1, y1 + ponta]], n ? 8 : 14, M.cal, CAL, { qual });
  else o.torno(x, z, [[m * 1.42, y1], [0.02, y1 + ponta]], 4, M.telha, tampa, { duro: true, giro: Math.PI / 4 });
  o.cruzeiro(x, y1 + ponta - 0.1, z, l * 0.4, 0.05);
}

/** Convento da Penha: bloco do claustro no sul, igreja no norte, tudo em cima de muralha caiada que desce rocha abaixo. Frente (+z) pro oeste, +x é o sul. */
function convento(n) {
  const o = new Obra(), vidro = { moldura: [150, 154, 156], borda: 0.16, cor: [44, 52, 56], div: 2 };
  const jan = (x, y, z, nx, nz, l = 1.1, a = 1.7, e = {}) => o.vao(x, y, z, nx, nz, l, a, { ...vidro, ...(n ? { borda: 0, div: 1 } : {}), ...e });
  // muralha: três degraus abrindo, com contraforte
  o.prisma([[-23.6, 3.6], [-23.6, -15.6], [-6.6, -15.6], [-6.6, -9.4], [20.8, -9.4], [20.8, 1.6], [26.8, 1.6], [26.8, 13.4], [-8.6, 13.4], [-8.6, 3.6]], -13, -0.05, M.cal, [226, 222, 212], M.pedra);
  o.prisma([[-25.4, 5.4], [-25.4, -17], [28.6, -17], [28.6, 15.4], [-10, 15.4], [-10, 5.4]], -26, -6.4, M.pedra, [150, 144, 134], M.pedra);
  if (!n) fileira(-7, 26, 6, (x) => o.poli([[x - 0.7, -13, 15.4], [x + 0.7, -13, 15.4], [x + 0.6, -1.4, 13.42], [x - 0.6, -1.4, 13.42]], M.cal, CAL).caixa(x - 0.7, -13, 13.4, x - 0.6, -2, 14.4, M.cal, CAL, 'x').caixa(x + 0.6, -13, 13.4, x + 0.7, -2, 14.4, M.cal, CAL, 'X'));
  // parapeito do adro
  for (const [a, b, c, d] of [[-8.6, 13.1, 26.8, 13.4], [-23.6, 3.3, -8.6, 3.6], [-8.9, 3.6, -8.6, 13.4]]) o.caixa(a, -0.05, b, c, 0.95, d, M.cal, CAL, 'xXYzZ');
  // claustro
  o.caixa(-7.5, 0, -8.3, 19.7, 9.4, 9.7, M.cal, CAL, 'xXzZ').telhado(-7.5, -8.3, 19.7, 9.7, 9.4, 0.01, { aguas: 4 });
  o.l.length; // o telhado do claustro corre no sentido do prédio, então vai girado
  o.em(6.1, 0, 0.7, Math.PI / 2, (q) => q.telhado(-9, -13.6, 9, 13.6, 9.4, 3.3, { aguas: 4, beiral: 0.7, cor: TELHA }));
  o.caixa(19.7, 0, 2.2, 25.6, 6.6, 9.7, M.cal, CAL, 'XzZ').telhado(19.7, 2.2, 25.6, 9.7, 6.6, 1.5, { aguas: 4, cor: TELHA });
  o.caixa(7.9, 0, 9.7, 12.6, 5.2, 11.8, M.cal, CAL, 'xXZ').telhado(7.9, 9.7, 12.6, 11.8, 5.2, 1.1, { aguas: 4, beiral: 0.3, cor: TELHA });
  o.vao(10.25, 0, 11.8, 0, 1, 2, 3.4, { arco: true, mat: M.madeira, cor: PORTA, moldura: PEDRA, borda: 0.3 });
  fileira(-7.2, 19.4, 8, (x, k) => { jan(x, 5.7, 9.7, 0, 1); if (k < 4 || k > 5) jan(x, 1.4, 9.7, 0, 1); jan(x, 5.7, -8.3, 0, -1); jan(x, 1.4, -8.3, 0, -1); });
  fileira(-8, 9.4, 5, (z) => { jan(19.7, 7.2, z, 1, 0, 0.9, 1.2); if (z < 2) jan(19.7, 2, z, 1, 0); });
  fileira(2.6, 9.3, 2, (z) => jan(25.6, 3, z, 1, 0));
  fileira(-6.8, 26, 9, (x) => jan(x, -4.6, 13.4, 0, 1, 0.8, 1));
  // ligação e igreja, com a empena olhando pro oeste
  o.caixa(-12.5, 0, -11.5, -7.5, 8.6, 3.4, M.cal, CAL, 'xXzZ').telhado(-12.5, -11.5, -7.5, 3.4, 8.6, 1.6, { cor: TELHA });
  jan(-10, 5.4, 3.4, 0, 1); o.vao(-10, 0, 3.4, 0, 1, 1.3, 2.6, { arco: true, mat: M.madeira, cor: PORTA });
  o.caixa(-22.6, 0, -14.6, -12.5, 11, 1.7, M.cal, CAL, 'xXzZ').telhado(-22.6, -14.6, -12.5, 1.7, 11, 3.7, { cor: TELHA, parede: CAL });
  o.vao(-17.55, 0, 1.7, 0, 1, 2.3, 4.1, { arco: true, mat: M.madeira, cor: PORTA, borda: 0.32, moldura: PEDRA });
  for (const x of [-20.4, -17.55, -14.7]) jan(x, 6.2, 1.7, 0, 1, 1.2, 2.2, { arco: true });
  o.torno(-17.55, 0, [[0.01, 0]], 3, M.cal, CAL);
  o.em(-17.55, 12.4, 1.72, 0, (q) => q.vao(0, -0.6, 0, 0, 1, 1.1, 1.1, { ...vidro, arco: true, div: 1 }));
  if (!n) { for (const y of [5.1, 10.7]) o.caixa(-22.8, y, 1.7, -12.3, y + 0.32, 1.95, M.cal, PEDRA, 'xXyYZ'); for (const x of [-22.6, -12.5]) o.caixa(x - 0.35, 0, 1.6, x + 0.35, 11, 1.9, M.cal, PEDRA, 'xXZ'); }
  fileira(-14, 1, 4, (z) => jan(-22.6, 6.4, z, -1, 0, 1, 2, { arco: true }));
  sineira(o, -10.7, 1.4, 3.3, 8, 16.4, 3.4, { n, bulbo: true });
  o.cruzeiro(-17.55, 14.8, 1.6, 1.8, 0.08);
  return o;
}

/** Santuário de Anchieta, 1579: residência em U na esquerda, igreja de três naves no meio e a sineira na direita. Frente (+z) pro sudeste, planta do OSM. */
function santuario(n) {
  const o = new Obra(), L = n ? 0 : 0.14, vidro = { moldura: PEDRA, borda: L, cor: [44, 50, 52], div: n ? 1 : 2 }, jan = (x, y, z, nx, nz, l = 1.15, a = 1.6) => o.vao(x, y, z, nx, nz, l, a, vidro);
  const porta = (x, z, l, a, b = 0.24) => o.vao(x, 0, z, 0, 1, l, a, { mat: M.madeira, cor: PORTA, moldura: PEDRA, borda: n ? 0 : b });
  o.prisma([[-22.6, 21.7], [22.4, 21.7], [22.4, 12.2], [18.7, 12.2], [18.7, -21.8], [-0.5, -21.8], [-0.5, -13.9], [-6.4, -13.9], [-6.4, -4.1], [-10.3, -4.1], [-10.3, -5.9], [-20.9, -5.9], [-20.9, 10.9], [-22.6, 10.9]], -6, -0.02, M.pedra, [176, 170, 158], M.concreto);
  // igreja: telhado de duas águas cobrindo as três naves, e a empena é a fachada inteira
  o.caixa(-0.6, 0, -13.5, 18.3, 6.3, 21, M.cal, CAL, 'xXz').telhado(-0.6, -13.5, 18.3, 20.7, 6.3, 5.9, { parede: CAL, cor: TELHA });
  o.poli([[-0.9, 0, 21.4], [18.6, 0, 21.4], [18.6, 7, 21.4], [8.85, 13.4, 21.4], [-0.9, 7, 21.4]], M.cal, CAL).poli([[18.6, 6, 20.8], [-0.9, 6, 20.8], [-0.9, 7, 20.8], [8.85, 13.4, 20.8], [18.6, 7, 20.8]], M.cal, CAL).caixa(-0.9, 0, 20.8, 18.6, 7, 21.4, M.cal, CAL, 'xX');
  for (const [x0, x1] of [[-0.9, 8.85], [8.85, 18.6]]) { const y0 = x0 < 0 ? 7 : 13.4, y1 = x0 < 0 ? 13.4 : 7; o.poli([[x0, y0, 21.62], [x1, y1, 21.62], [x1, y1, 20.7], [x0, y0, 20.7]], M.cal, PEDRA); if (!n) o.poli([[x0, y0 - 0.42, 21.62], [x1, y1 - 0.42, 21.62], [x1, y1, 21.62], [x0, y0, 21.62]], M.cal, PEDRA); }
  porta(8.85, 21.4, 2.3, 4.2, 0.32);
  for (const x of [4.4, 13.3]) jan(x, 5.1, 21.4, 0, 1, 1.3, 2.1);
  o.vao(8.85, 8.6, 21.4, 0, 1, 1.3, 1.3, { arco: true, cor: ESCURO, moldura: PEDRA, borda: L });
  if (!n) { for (const x of [-0.9, 18.1]) o.caixa(x, 0, 21.4, x + 0.5, 6.6, 21.5, M.cal, PEDRA, 'xXZY'); o.caixa(-0.9, 6.55, 21.4, 18.6, 6.9, 21.58, M.cal, PEDRA, 'yYZ'); }
  o.cruzeiro(8.85, 13.3, 21.1, 1.5, 0.07);
  fileira(-12.5, 12, 6, (z) => jan(18.3, 3.2, z, 1, 0, 1, 1.7));
  // sacristia e o puxado atrás
  o.caixa(-0.1, 0, -21.4, 18.3, 4.6, -13.5, M.cal, CAL, 'xXz').telhado(-0.1, -21.4, 18.3, -13.2, 4.6, 2.4, { aguas: 4, cor: TELHA }).caixa(-5.9, 0, -13.5, -0.6, 4.2, -4.5, M.cal, CAL, 'xzZ').telhado(-5.9, -13.5, -0.6, -4.5, 4.2, 1.3, { aguas: 4, cor: TELHA });
  fileira(1, 17, 4, (x) => jan(x, 1.4, -21.4, 0, -1, 1, 1.4));
  // sineira com o quartinho da escada
  o.caixa(18.3, 0, 12.6, 22, 5.4, 17, M.cal, CAL, 'Xz').telhado(18.3, 12.6, 22, 17, 5.4, 0.9, { aguas: 4, beiral: 0.3, cor: TELHA });
  sineira(o, 20.2, 19.2, 4.4, 0, 12.8, 2.9, { n, bulbo: true });
  jan(20.2, 4.6, 21.4, 0, 1, 0.8, 1.3); jan(22.4, 4.6, 19.2, 1, 0, 0.8, 1.3);
  // residência: dois andares, janela em cima de janela
  o.caixa(-22.2, 0, 11.3, -0.9, 6.9, 21.3, M.cal, CAL, 'xXzZ').em(-11.55, 0, 16.3, Math.PI / 2, (q) => q.telhado(-5, -10.65, 5, 10.65, 6.9, 2.9, { aguas: 4, beiral: 0.7, cor: TELHA }));
  o.caixa(-20.5, 0, -5.5, -10.7, 6.7, 11.3, M.cal, CAL, 'xXz').telhado(-20.5, -5.5, -10.7, 13, 6.7, 2.7, { aguas: 4, beiral: 0.7, cor: TELHA });
  fileira(-21.8, -1.4, 7, (x, k) => { jan(x, 4, 21.3, 0, 1); if (k === 1 || k === 5) porta(x, 21.3, 1.5, 2.7); else jan(x, 1.1, 21.3, 0, 1); if (k > 3) jan(x, 4, 11.3, 0, -1); });
  fileira(-5, 20.6, 7, (z) => { const x = z > 11 ? -22.2 : -20.5; jan(x, 4, z, -1, 0); jan(x, 1.1, z, -1, 0); });
  fileira(-5, 10.6, 4, (z) => { jan(-10.7, 4, z, 1, 0); jan(-10.7, 1.1, z, 1, 0); });
  return o;
}

/** Igrejinha: base de 10×22 m, 6,5 de parede. A frente (+z) tem frontão recortado e a sineira espadaña. */
function capela(n) {
  const o = new Obra(), op = { arco: true, moldura: PEDRA, borda: n ? 0 : 0.13, cor: [40, 46, 52] };
  o.caixa(-5, -1.5, -11, 5, 6.5, 11, M.cal, CAL, 'xXz', 1).telhado(-5, -11, 5, 10.8, 6.5, 3.1, { parede: CAL, qual: 1 });
  const f = [[0, -1.5], [5.25, -1.5], [5.25, 7], [4.3, 7.4], [3.4, 8.7], [1.7, 9.7], [1.25, 11.9], [-1.25, 11.9], [-1.7, 9.7], [-3.4, 8.7], [-4.3, 7.4], [-5.25, 7], [-5.25, -1.5]]; // começa no pé da porta: de lá o leque enxerga a empena recortada inteira
  o.poli(f.map(([x, y]) => [x, y, 11.3]), M.cal, CAL, 1).poli([f[0], ...f.slice(1).reverse()].map(([x, y]) => [x, y, 10.9]), M.cal, CAL, 1);
  f.forEach((a, k) => { const b = f[(k + 1) % f.length]; if (k && k < f.length - 1) o.poli([[a[0], a[1], 11.3], [a[0], a[1], 10.9], [b[0], b[1], 10.9], [b[0], b[1], 11.3]], M.cal, PEDRA, 2); });
  o.vao(0, 0, 11.3, 0, 1, 1.9, 3.3, { ...op, mat: M.madeira, cor: PORTA, borda: 0.2 }).vao(0, 9.7, 11.3, 0, 1, 1.1, 1.7, op).vao(0, 9.7, 10.9, 0, -1, 1.1, 1.7, op);
  for (const x of [-3, 3]) o.vao(x, 3.9, 11.3, 0, 1, 0.9, 1.8, op);
  if (!n) o.vao(0, 5.4, 11.3, 0, 1, 1.3, 1.3, op).caixa(-5.35, 6.7, 11.3, 5.35, 7, 11.5, M.cal, PEDRA, 'xXyYZ', 2).caixa(-5.35, -1.5, 11.3, 5.35, 0.7, 11.36, M.cal, PEDRA, 'xXYZ', 2);
  for (const s of [1, -1]) { fileira(-10.4, 10, 5, (z) => o.vao(5 * s, 2.4, z, s, 0, 0.9, 2.3, op)); if (!n) o.caixa(s > 0 ? 5 : -5.06, -1.5, -11, s > 0 ? 5.06 : -5, 0.8, 11, M.cal, PEDRA, 'xXY', 2); }
  o.cruzeiro(0, 11.8, 11.1, 1.7, 0.07);
  if (!n) fileira(0, 0.9, 3, (y, k) => o.caixa(-2.4 + k * 0.4, -1.5, 11.3, 2.4 - k * 0.4, -0.45 + k * 0.16, 12.9 - k * 0.45, M.concreto, CONCRETO, 'xXYZ'));
  return o;
}

/** Matriz de cidade do interior: torre única no eixo, nave alta. Base 14×34, 9 de parede. */
function matriz(n) {
  const o = new Obra(), op = { arco: true, moldura: PEDRA, borda: n ? 0 : 0.16, cor: [40, 46, 52] };
  o.caixa(-7, -1.5, -17, 7, 9, 15, M.cal, CAL, 'xXz', 1).telhado(-7, -17, 7, 14.8, 9, 4, { parede: CAL, qual: 1 });
  o.caixa(-7.3, -1.5, 14.8, 7.3, 10, 15.4, M.cal, CAL, 'xXYZz', 1);
  for (const s of [1, -1]) {
    o.poli(s > 0 ? [[2.4, 10, 15.4], [7.3, 10, 15.4], [6.8, 10.8, 15.4], [4.4, 11.9, 15.4], [2.4, 14.2, 15.4]] : [[-2.4, 10, 15.4], [-2.4, 14.2, 15.4], [-4.4, 11.9, 15.4], [-6.8, 10.8, 15.4], [-7.3, 10, 15.4]], M.cal, CAL, 1);
    o.vao(4.8 * s, 0, 15.4, 0, 1, 1.5, 3, { ...op, mat: M.madeira, cor: PORTA }).vao(4.8 * s, 5, 15.4, 0, 1, 1.2, 2.7, op);
    fileira(-16, 14, 6, (z) => o.vao(7 * s, 3.4, z, s, 0, 1.2, 3.4, op));
    if (!n) fileira(-17, 15, 7, (z) => o.caixa(s > 0 ? 7 : -7.35, -1.5, z - 0.3 + 2.3, s > 0 ? 7.35 : -7, 8.4, z + 0.3 + 2.3, M.cal, PEDRA, 'xXYzZ', 2));
    if (!n) o.torno(6.9 * s, 15.1, [[0.4, 10], [0.4, 10.7], [0.12, 12.4], [0.01, 12.6]], 8, M.cal, PEDRA, { qual: 2 });
  }
  sineira(o, 0, 14.6, 4.8, -1.5, 19.5, 6.4, { n, qual: 1, tampa: [150, 146, 140] });
  o.vao(0, 0, 17, 0, 1, 2.2, 4.2, { ...op, mat: M.madeira, cor: PORTA, borda: 0.26 }).vao(0, 6.4, 17, 0, 1, 1.5, 3.2, op);
  if (!n) { o.em(0, 12.6, 17.05, 0, (q) => q.torno(0, 0, [[0.01, 0]], 3, M.cal, CAL)); o.vao(0, 11.6, 17, 0, 1, 1.7, 1.7, { ...op, mat: M.cal, cor: [236, 236, 230] }); for (const y of [5.4, 10.6]) o.caixa(-2.6, y, 12, 2.6, y + 0.3, 17.2, M.cal, PEDRA, 'xXyYZ', 2); o.caixa(-7.5, 9.7, 14.7, 7.5, 10.1, 15.65, M.cal, PEDRA, 'xXyYZ', 2); fileira(0, 0.9, 4, (y, k) => o.caixa(-4 + k * 0.4, -1.5, 15.4, 4 - k * 0.4, -0.6 + k * 0.16, 20 - k * 0.5, M.concreto, CONCRETO, 'xXYZ')); }
  return o;
}

/** Catedral de Vitória: neogótica, duas torres com agulha. Base 28×62. */
function catedral(n) {
  const o = new Obra(), op = { arco: true, moldura: [206, 200, 186], borda: n ? 0 : 0.2, cor: [36, 40, 50] }, C = [224, 219, 204];
  o.caixa(-7, 0, -30, 7, 17, 26, M.cal, C, 'xXz').telhado(-7, -30, 7, 26, 17, 6.5, { cor: [128, 88, 70], parede: C });
  for (const s of [1, -1]) {
    o.caixa(s > 0 ? 7 : -12.5, 0, -24, s > 0 ? 12.5 : -7, 9, 22, M.cal, C, 'xXzZ').poli((s > 0 ? [[12.9, 9, 22], [12.9, 9, -24], [7, 11.6, -24], [7, 11.6, 22]] : [[-12.9, 9, -24], [-12.9, 9, 22], [-7, 11.6, 22], [-7, 11.6, -24]]), M.telha, [128, 88, 70]);
    fileira(-23, 21, 7, (z) => { o.vao(12.5 * s, 2.4, z, s, 0, 1.6, 4.8, op).vao(7 * s, 12.2, z, s, 0, 1.4, 3.8, op); if (!n) o.caixa(s > 0 ? 12.5 : -13.5, 0, z + 2.8, s > 0 ? 13.5 : -12.5, 9.8, z + 3.5, M.cal, C, 'xXYzZ').torno(13 * s, z + 3.15, [[0.42, 9.8], [0.42, 11], [0.01, 13]], 4, M.cal, C, { duro: true, giro: 0.785 }); });
    const x = 9.2 * s;
    o.caixa(x - 3.4, 0, 22.4, x + 3.4, 28, 29.2, M.cal, C, 'xXzZY');
    for (const [y, a] of [[2, 4.6], [9.6, 5], [18.6, 7.2]]) for (const [p, q] of [[0, 1], [s, 0], [0, -1], [-s, 0]]) if (y > 17 || q === 1 || p) o.vao(x + p * 3.4, y, 25.8 + q * 3.4, p, q, y > 17 ? 2.1 : 1.5, a, op);
    o.torno(x, 25.8, [[4.3, 28], [0.02, 46]], 8, M.cal, [196, 190, 176], { duro: true, giro: 0.3927 }).cruzeiro(x, 45.6, 25.8, 2, 0.09);
    if (!n) { for (const [p, q] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) o.torno(x + p * 3.2, 25.8 + q * 3.2, [[0.5, 27.4], [0.5, 29.6], [0.02, 33.4]], 4, M.cal, C, { duro: true, giro: 0.785 }); for (const y of [8.6, 16.6, 27.6]) o.caixa(x - 3.6, y, 22.2, x + 3.6, y + 0.4, 29.4, M.cal, [206, 200, 186], 'xXyYzZ'); }
  }
  o.caixa(-5.8, 0, 26, 5.8, 20.5, 28.4, M.cal, C, 'xXZ').poli([[-5.8, 20.5, 28.4], [5.8, 20.5, 28.4], [0, 27, 28.4]], M.cal, C);
  o.vao(0, 0.6, 28.4, 0, 1, 3, 6.4, { ...op, mat: M.madeira, cor: PORTA, borda: 0.4 }).vao(0, 11, 28.4, 0, 1, 5, 5.2, op);
  o.caixa(-10, -3, 26, 10, 0.4, 33, M.concreto, CONCRETO, 'xXYZ');
  return o;
}

/** Lanterna de farol: varanda, vidro e cúpula. r é o raio do vidro. */
function lanterna(o, x, y, z, r, n, cor = [70, 74, 76]) {
  o.torno(x, z, [[r * 0.8, y - 0.5], [r * 1.75, y], [r * 1.75, y + 0.14], [r * 0.9, y + 0.16]], n ? 8 : 16, M.metal, BRANCO);
  if (!n) { for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.2832, p = [x + Math.sin(a) * r * 1.68, y + 0.1, z + Math.cos(a) * r * 1.68]; o.barra(p, [p[0], y + 1.15, p[2]], 0.035, M.metal, cor); } for (const h of [0.62, 1.15]) o.torno(x, z, [[r * 1.68, y + h - 0.02], [r * 1.7, y + h + 0.02]], 16, M.metal, cor); }
  o.torno(x, z, [[r, y + 0.15], [r, y + 0.7]], 10, M.metal, BRANCO).torno(x, z, [[r * 0.95, y + 0.7], [r * 0.95, y + 2.1]], 10, M.vidro, [120, 132, 138]).torno(x, z, [[r * 1.12, y + 2.1], [r * 0.95, y + 2.5], [r * 0.5, y + 2.95], [r * 0.12, y + 3.15], [0.03, y + 3.8]], 10, M.metal, cor);
  o.torno(x, z, [[0.02, y + 0.9], [r * 0.36, y + 1.1], [r * 0.36, y + 1.7], [0.02, y + 1.9]], 8, M.luz, [255, 244, 220]);
  return o;
}

/** Santa Luzia, 1871: ferro fundido escocês, oitavado, 12 m até a varanda. */
function farolFerro(n) {
  const o = new Obra();
  o.torno(0, 0, [[3.4, -1], [3.4, 0.7], [2.5, 0.9]], 8, M.concreto, CONCRETO, { duro: true }).torno(0, 0, [[2.2, 0.7], [2, 1.6], [1.45, 9.8], [1.75, 10.3]], 8, M.metal, BRANCO, { duro: true });
  for (const [y, r] of [[1.6, 2.06], [4.4, 1.86], [7.2, 1.68], [9.8, 1.52]]) if (!n) o.torno(0, 0, [[r, y - 0.1], [r, y + 0.1]], 8, M.metal, [214, 216, 214], { duro: true });
  o.vao(0, 0.9, 1.98, 0, 1, 0.9, 2.1, { mat: M.madeira, cor: [70, 74, 76], borda: 0.08 });
  for (const y of [4.8, 7.6]) o.vao(0, y, 1.72 - (y - 4.8) * 0.07, 0, 1, 0.5, 0.9, { borda: 0.06 });
  lanterna(o, 0, 10.4, 0, 1.15, n);
  o.caixa(-9.5, -1, -7, -1.5, 3.2, -1.5, M.cal, CAL, 'xXzZ').telhado(-9.5, -7, -1.5, -1.5, 3.2, 1.5, { aguas: 4, cor: TELHA });
  fileira(-9, -2, 3, (x) => o.vao(x, 1, -1.5, 0, 1, 0.9, 1.2, {}));
  return o;
}

/** Torre redonda de 20 m com faixas na cor 1. */
function farolTorre(n) {
  const o = new Obra(), f = [[2.6, -1], [2.45, 2.5], [2.28, 5.6], [2.1, 8.8], [1.92, 12], [1.74, 15.2], [1.6, 16.6]];
  o.torno(0, 0, f, n ? 10 : 22, M.cal, BRANCO, { qual: (k) => (k % 2 ? 1 : 0) }).vao(0, 0, 2.5, 0, 1, 1, 2.2, { mat: M.madeira, cor: PORTA });
  if (!n) for (const [y, r] of [[6.4, 2.24], [11.4, 1.95]]) o.vao(0, y, r, 0, 1, 0.6, 1.1, {});
  return lanterna(o, 0, 16.9, 0, 1.25, n);
}

function farolTrelica(n) {
  const o = new Obra();
  o.trelica(0, 0, 2.7, 0.9, 0, 16.4, n ? 5 : 9, n ? 0.26 : 0.15, () => BRANCO, (m) => (m % 2 ? 0 : 1)).torno(0, 0, [[0.5, 0], [0.5, 16.4]], 8, M.metal, BRANCO).caixa(-3, -0.8, -3, 3, 0.3, 3, M.concreto, CONCRETO, 'xXYzZ');
  return lanterna(o, 0, 16.7, 0, 0.95, n);
}

/** Torre de celular de 45 m, das que brotam atrás de todo bairro. */
function torre(n) {
  const o = new Obra(), faixa = (m, t) => (Math.floor((m / t) * 7) % 2 ? 0 : 1);
  if (n > 1) { for (let k = 0; k < 7; k++) { const r = (y) => 0.62 - y * 0.0098; o.torno(0, 0, [[r((k * 45) / 7), (k * 45) / 7], [r(((k + 1) * 45) / 7), ((k + 1) * 45) / 7]], 3, M.metal, [226, 226, 222], { qual: () => (k % 2 ? 0 : 1) }); } return o.caixa(-0.9, 40, -0.9, 0.9, 42.2, 0.9, M.metal, [214, 214, 210], 'xXzZ'); }
  o.trelica(0, 0, 1.9, 0.42, 0, 45, n ? 9 : 17, n ? 0.17 : 0.1, () => [226, 226, 222], faixa);
  for (const y of n ? [41] : [36.5, 41]) for (let k = 0; k < 3; k++) o.em(0, y, 0, k * 2.094, (q) => { q.barra([-1.1, 0, 0.95], [1.1, 0, 0.95], 0.08, M.metal, ZINCADO); for (const x of [-0.9, 0, 0.9]) q.caixa(x - 0.15, -1, 1, x + 0.15, 1.1, 1.16, M.metal, [232, 232, 228]); });
  if (!n) o.em(0.5, 31, 0.6, 0.6, (q) => q.torno(0, 0, [[0.01, 0], [0.55, 0.2], [0.6, 0.55]], 12, M.metal, BRANCO)).caixa(-2.8, 0, -2.8, -0.9, 2.1, -1.4, M.metal, [196, 198, 194], 'xXYzZ');
  o.barra([0, 45, 0], [0, 47.4, 0], 0.05, M.metal, ZINCADO).torno(0, 0, [[0.02, 45], [0.16, 45.1], [0.16, 45.4], [0.02, 45.5]], 6, M.luz, [255, 40, 24]);
  return o;
}

/** Caixa d'água de taça, metálica. */
function caixaDagua(n) {
  const o = new Obra();
  o.torno(0, 0, [[1.9, -0.5], [1.9, 0.4], [1.05, 0.5], [1, 10.4], [1.5, 11.4], [3.1, 13.2], [3.15, 17.6], [0.3, 18.7], [0.3, 18.95]], n ? 10 : 22, M.metal, BRANCO, { qual: (k) => (k > 3 && k < 6 ? 1 : 0) });
  if (!n) { o.barra([0, 0.4, 1.35], [0, 11.6, 1.45], 0.06, M.metal, ZINCADO).barra([0.36, 0.4, 1.35], [0.36, 11.6, 1.45], 0.06, M.metal, ZINCADO); fileira(0.8, 11.4, 22, (y) => o.barra([0, y, 1.4], [0.36, y, 1.4], 0.035, M.metal, ZINCADO)); }
  return o;
}

/** Chaminé de siderúrgica: 85 m de concreto com a ponta pintada pro avião ver. */
function chamine(n) {
  const o = new Obra(), k = [[4.2, 0], [3.7, 18], [3.2, 40], [2.95, 54], [2.85, 60], [2.75, 66], [2.65, 72], [2.55, 78], [2.45, 85], [2.1, 85], [2, 80]];
  o.torno(0, 0, k, n ? 10 : 24, M.concreto, (e) => (e < 3 || e > 7 ? [168, 164, 156] : e % 2 ? VERM : BRANCO));
  for (const y of [54, 82]) o.torno(0, 0, [[3, y], [3.7, y + 0.1], [3.7, y + 0.35], [2.6, y + 0.4]], n ? 8 : 16, M.metal, ZINCADO);
  o.caixa(-9, 0, -14, 9, 11, -3.4, M.zinco, [150, 156, 158], 'xXYzZ');
  return o;
}

/** Portêiner: pernas, viga e lança pra água (+z). */
function guindaste(n) {
  const o = new Obra(), e = n ? 1.6 : 1.3, C = [40, 92, 150], q = 1, y = 34;
  for (const x of [-8.5, 8.5]) for (const z of [-15, 12]) o.barra([x, 0, z], [x, y, z], e, M.metal, C, q).caixa(x - 1.6, 0, z - 1.2, x + 1.6, 1.8, z + 1.2, M.metal, [60, 62, 64]);
  for (const x of [-8.5, 8.5]) { o.barra([x, 14, -15], [x, 14, 12], e * 0.8, M.metal, C, q).barra([x, y, -15], [x, y, 12], e, M.metal, C, q).barra([x, 14, -15], [x, y, 12], e * 0.5, M.metal, C, q).barra([x, y, 12], [0, 58, 8], e * 0.8, M.metal, C, q).barra([x, y, -15], [0, 58, 8], e * 0.5, M.metal, C, q); }
  for (const z of [-15, 12]) o.barra([-8.5, y, z], [8.5, y, z], e, M.metal, C, q).barra([-8.5, 5, z], [8.5, 5, z], e * 0.8, M.metal, C, q);
  o.lanca([0, y + 1.4, -27], [0, y + 1.4, 52], 5, 2.4, n ? 9 : 22, n ? 0.5 : 0.34, C, q);
  for (const z of [30, 50]) o.barra([0, 58, 8], [0, y + 2.6, z], 0.32, M.metal, C, q);
  o.barra([0, 58, 8], [0, y + 2.6, -26], 0.32, M.metal, C, q).caixa(-4, y + 2.6, -22, 4, y + 7.6, -9, M.zinco, [214, 214, 208]).caixa(1.2, y - 3.6, 17, 3.6, y - 0.4, 20, M.vidro, [60, 72, 78]);
  return o;
}

/** Tanque e silo saem com raio 1 e altura 1; a escala faz o resto. */
function tanque(n) {
  const o = new Obra();
  o.torno(0, 0, [[1, -0.1], [1, 1], [0.985, 1.012], [0.02, 1.075]], n ? 14 : 36, M.zinco, BRANCO, { qual: 1 });
  return o;
}
function silo(n) {
  const o = new Obra();
  o.torno(0, 0, [[1, -0.1], [1, 0.86], [1.03, 0.862], [0.12, 1], [0.12, 1.03], [0.02, 1.035]], n ? 12 : 32, M.zinco, [206, 208, 206]);
  if (!n) o.caixa(-0.16, 1, -0.16, 0.16, 1.09, 0.16, M.zinco, [186, 188, 188]);
  return o;
}

/** Castelo de popa de navio: conveses recuando, passadiço com asa, chaminé e mastro. */
function castelo(o, z, y, l, n, qual) {
  const an = 5, h = 2.9, topo = y + an * h;
  for (let k = 0; k < an; k++) {
    const m = l / 2 - k * 0.25, f = z + 7.2 - k * 0.7;
    o.caixa(-m, y + k * h, z - 7, m, y + (k + 1) * h, f, M.metal, BRANCO, 'xXYzZ');
    if (!n) { fileira(-m + 1, m - 1, 9, (x) => o.vao(x, y + k * h + 1.1, f, 0, 1, 0.9, 0.9, { borda: 0, fora: 0.06 })); o.caixa(-m - 0.9, y + (k + 1) * h - 0.12, z - 7.6, m + 0.9, y + (k + 1) * h, f + 0.8, M.metal, [206, 208, 206]); }
  }
  o.caixa(-l / 2 - 1.5, topo, z - 2.6, l / 2 + 1.5, topo + 2.8, z + 3.6, M.metal, BRANCO, 'xXYzZ');
  o.poli([[-l / 2 - 1.2, topo + 1.1, z + 3.66], [l / 2 + 1.2, topo + 1.1, z + 3.66], [l / 2 + 1.2, topo + 2.2, z + 3.66], [-l / 2 - 1.2, topo + 2.2, z + 3.66]], M.vidro, ESCURO);
  o.barra([0, topo + 2.8, z], [0, topo + 10, z], 0.4, M.metal, BRANCO).barra([-2.4, topo + 6.6, z], [2.4, topo + 6.6, z], 0.2, M.metal, BRANCO);
  o.caixa(-3, y, z - 14.5, 3, topo - 1, z - 8.2, M.metal, BRANCO, 'xXYzZ', qual).caixa(-3.05, topo - 5.4, z - 14.55, 3.05, topo - 3, z - 8.15, M.metal, BRANCO, 'xXzZ', 2);
  o.caixa(-1.4, topo - 1, z - 13, 1.4, topo + 0.8, z - 10, M.metal, [40, 42, 44], 'xXYzZ');
  // baleeira laranja, que é o que se enxerga de longe
  for (const s of [1, -1]) o.em((l / 2 + 0.4) * s, y + 7, z - 3, 0, (q) => q.torno(0, 0, [[0.05, -1.1], [1.2, -0.5], [1.3, 0.3], [0.7, 1.2], [0.05, 1.3]], 8, M.metal, [226, 96, 24]));
}

function navio(tipo) {
  return (n) => {
    const o = new Obra(), L = tipo === 1 ? 236 : tipo === 2 ? 262 : 225, B = tipo === 2 ? 35 : 32.3, D = tipo === 2 ? 13 : 12.5;
    o.casco({ L, B, D, C: 7, proa: 0.15, popa: 0.12, espelho: 0.9, sobe: 3.4, lanca: 0.035, faixa: 4.2, n: n ? 12 : 26, fundo: [112, 36, 28], lado: [40, 42, 46], qLado: 1, conves: [112, 58, 44] });
    const re = -L / 2;
    if (tipo === 0) { // graneleiro: porão atrás de porão e quatro guindastes
      const p = 7, a = re + 34, b = L / 2 - 24;
      fileira(a, b, p, (z, k) => { const m = (b - a) / p / 2 - 3; o.caixa(-8.4, D, z - m, 8.4, D + 2.5, z + m, M.metal, [104, 70, 54], 'xXYzZ', 2); if (!n) for (const x of [-8.6, 8.6]) o.caixa(x - 0.3, D, z - m, x + 0.3, D + 1.5, z + m, M.metal, [90, 60, 48]); if (k < p - 1 && k % 2 === 0) { const q = z + (b - a) / p / 2; o.barra([0, D, q], [0, D + 13, q], 2.6, M.metal, [220, 206, 160]).caixa(-2, D + 13, q - 2, 2, D + 16.5, q + 2, M.metal, [220, 206, 160]).barra([0, D + 14.5, q + 1], [1.4, D + 15.6, q + 25], 1.1, M.metal, [220, 206, 160]); } });
    } else if (tipo === 1) { // petroleiro: convés limpo com a tubulação no meio
      for (const x of [-2, -1, 0, 1, 2]) o.barra([x * 1.1, D + 1.2, re + 34], [x * 1.1, D + 1.2, L / 2 - 26], 0.5, M.metal, [150, 86, 66]);
      o.caixa(-15, D, 8, 15, D + 1.4, 12, M.metal, [150, 86, 66]).barra([8, D, 10], [8, D + 15, 10], 1.4, M.metal, [224, 214, 180]).barra([-8, D, 10], [-8, D + 15, 10], 1.4, M.metal, [224, 214, 180]).barra([0, D, L / 2 - 26], [0, D + 14, L / 2 - 26], 0.9, M.metal, [224, 214, 180]);
      if (!n) fileira(re + 40, L / 2 - 30, 12, (z) => o.barra([-13, D + 0.7, z], [13, D + 0.7, z], 0.5, M.metal, [150, 86, 66]));
    } else { // porta-contêiner: parede de caixa colorida
      const T = [[176, 54, 38], [34, 84, 138], [214, 214, 208], [48, 104, 72], [206, 124, 38], [96, 100, 104], [120, 36, 40]];
      let s = 7;
      const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      fileira(re + 40, L / 2 - 20, 13, (z, k) => { const h = 4 + Math.floor(r() * 3); for (let x = -6; x < 6; x += n ? 4 : 2) for (let a = 0; a < h; a += n ? 2 : 1) { if (r() < 0.06 && a === h - 1) continue; o.caixa(x * 2.6 + 0.05, D + 1 + a * 2.6, z - 6.1, (x + (n ? 4 : 2)) * 2.6 - 0.05, D + 1 + (a + (n ? 2 : 1)) * 2.6 - 0.05, z + 6.1, M.zinco, T[Math.floor(r() * T.length)], 'xXYzZ'); } });
    }
    castelo(o, re + 20, D, B - 3, n, 1);
    o.barra([0, D + 3, L / 2 - 9], [0, D + 14, L / 2 - 9], 0.7, M.metal, [224, 214, 180]);
    if (!n) for (const s of [1, -1]) o.barra([4 * s, D + 2, L / 2 - 12], [5.6 * s, 4, L / 2 - 4], 0.5, M.metal, [60, 56, 54]);
    return o;
  };
}

/** Barco de pesca de madeira. grande = atuneiro de Itaipava, com casaria e vara. */
function pesqueiro(grande) {
  return (n) => {
    const o = new Obra(), L = grande ? 15.5 : 10.2, B = grande ? 4.4 : 3, D = grande ? 1.35 : 0.95;
    o.casco({ L, B, D, C: 0.75, proa: 0.42, popa: 0.2, espelho: 0.74, sobe: grande ? 1.35 : 0.95, sobeRe: 0.25, lanca: 0.09, faixa: 0.14, borda: 0.42, n: n ? 7 : 14, fundo: [128, 40, 32], lado: [240, 240, 236], qLado: 1, qFaixa: 2, friso: grande ? 0.34 : 0.26, conves: [168, 138, 100] });
    const y = D - 0.42, z = grande ? -1.6 : -1.1, l = B * 0.31, c = grande ? 2.5 : 1.35, h = grande ? 2.15 : 1.85;
    o.caixa(-l, y, z - c, l, y + h, z + c, M.madeira, BRANCO, 'xXzZ').caixa(-l - 0.22, y + h, z - c - (grande ? 1.9 : 1.1), l + 0.22, y + h + 0.1, z + c + 0.3, M.madeira, BRANCO, 'xXyYzZ', 2);
    o.vao(0, y + h * 0.52, z + c, 0, 1, l * 1.7, h * 0.34, { borda: 0.05, div: 3, fora: 0.03 });
    for (const s of [1, -1]) { fileira(z - c + 0.2, z + c - 0.2, grande ? 3 : 2, (q) => o.vao(l * s, y + h * 0.5, q, s, 0, 0.55, h * 0.32, { borda: 0.04, fora: 0.03 })); o.barra([(l + 0.1) * s, y, z - c - (grande ? 1.7 : 1)], [(l + 0.1) * s, y + h, z - c - (grande ? 1.7 : 1)], 0.07, M.madeira, BRANCO); }
    const m = grande ? 6.4 : 3.6;
    o.barra([0, y + h, z], [0, y + h + m * 0.5, z], 0.09, M.madeira, [150, 116, 78]).barra([0, y, L * 0.2], [0, y + m, L * 0.2], 0.1, M.madeira, [150, 116, 78]);
    if (!n) { o.barra([0, y + m, L * 0.2], [0, D + (grande ? 1.2 : 0.8), L * 0.47], 0.025, M.metal, ESCURO).barra([0, y + m, L * 0.2], [0, y + h + 0.1, z], 0.025, M.metal, ESCURO); if (grande) for (const s of [1, -1]) o.barra([1.1 * s, y + 1, L * 0.1], [2.6 * s, y + 6.6, L * 0.02], 0.06, M.madeira, [196, 170, 110]); o.caixa(-0.5, y, L * 0.08, 0.5, y + 0.55, L * 0.16, M.metal, [226, 226, 220]).torno(B * 0.24, -L * 0.34, [[0.3, y], [0.3, y + 0.35], [0.05, y + 0.4]], 8, M.madeira, [40, 86, 140]); }
    return o;
  };
}

function bote(n) {
  const o = new Obra();
  o.casco({ L: 5.6, B: 1.65, D: 0.46, C: 0.22, proa: 0.5, popa: 0.2, espelho: 0.8, sobe: 0.34, lanca: 0.07, faixa: 0.06, borda: 0.34, n: n ? 5 : 11, fundo: [240, 240, 236], lado: BRANCO, qLado: 1, qFaixa: 2, friso: 0.12, conves: [156, 126, 92] });
  for (const z of [-1.4, -0.1, 1.1]) o.caixa(-0.66, 0.3, z - 0.13, 0.66, 0.34, z + 0.13, M.madeira, [176, 146, 104]);
  // motor de popa: pescoço, capô e a alavanca do leme. era um caixote só, parecia caixa de som amarrada no barco
  if (!n) o.caixa(-0.09, 0.22, -2.98, 0.09, 0.5, -2.76, M.metal, [92, 96, 100]).caixa(-0.15, 0.5, -3.1, 0.15, 0.68, -2.66, M.metal, [44, 48, 54]).caixa(-0.155, 0.68, -3.11, 0.155, 0.72, -2.65, M.metal, [206, 208, 210]).caixa(-0.13, 0.72, -3.07, 0.13, 0.8, -2.7, M.metal, [44, 48, 54]).barra([0, 0.3, -2.9], [0, -0.4, -2.95], 0.09, M.metal, [120, 122, 124]).barra([0.03, 0.56, -2.68], [0.16, 0.66, -2.2], 0.03, M.metal, [40, 42, 46]);
  return o;
}

function lancha(n) {
  const o = new Obra();
  o.casco({ L: 8.6, B: 2.8, D: 0.95, C: 0.35, proa: 0.5, popa: 0.1, espelho: 0.94, sobe: 0.4, lanca: 0.12, faixa: 0.1, borda: 0.12, n: n ? 6 : 13, fundo: [30, 40, 60], lado: BRANCO, qFaixa: 2, friso: 0.2, conves: [226, 224, 216] });
  o.poli([[-0.98, 0.9, 1.7], [0.98, 0.9, 1.7], [0.82, 1.55, 0.7], [-0.82, 1.55, 0.7]], M.vidro, ESCURO).caixa(-1, 0.8, -0.9, 1, 1.25, 0.6, M.metal, [236, 234, 226], 'xXYzZ');
  for (const x of [-1, 1]) o.barra([x, 0.9, -1], [x, 2.15, -0.9], 0.06, M.metal, ZINCADO).barra([x, 0.9, 0.5], [x, 2.15, 0.2], 0.06, M.metal, ZINCADO);
  o.caixa(-1.15, 2.15, -1.5, 1.15, 2.22, 0.5, M.madeira, BRANCO, 'xXyYzZ', 2);
  if (!n) o.caixa(-0.5, 0.5, -4.7, 0.5, 1.35, -4.2, M.metal, [226, 226, 224]);
  return o;
}

function veleiro(n) {
  const o = new Obra(), A = [206, 208, 206];
  o.casco({ L: 10.4, B: 3.1, D: 1, C: 0.4, proa: 0.55, popa: 0.35, espelho: 0.6, sobe: 0.2, lanca: 0.1, faixa: 0.12, n: n ? 7 : 14, fundo: [34, 58, 96], lado: BRANCO, qFaixa: 2, friso: 0.16, conves: [226, 222, 208] });
  o.caixa(-0.85, 0.95, -1.6, 0.85, 1.4, 1.9, M.metal, BRANCO, 'xXYzZ').barra([0, 1, 1], [0, 13.4, 0.9], 0.13, M.metal, A).barra([0, 1.9, 0.9], [0, 1.9, -3.6], 0.1, M.metal, A);
  o.em(0, 2.05, -1.3, 0, (q) => q.barra([0, 0, 2.1], [0, 0, -2.2], 0.3, M.madeira, [38, 84, 146], 2));
  for (const s of [1, -1]) { o.vao(0.85 * s, 1.08, 0.2, s, 0, 2.2, 0.2, { borda: 0, fora: 0.02 }); if (!n) o.barra([0, 13.2, 0.9], [1.45 * s, 1, 0.7], 0.02, M.metal, A).barra([0, 8.4, 0.95], [1 * s, 8.4, 0.95], 0.05, M.metal, A); }
  if (!n) o.barra([0, 13.2, 0.9], [0, 1.2, 5.4], 0.05, M.metal, [226, 226, 222]).barra([0, 13.2, 0.9], [0, 1.1, -4.4], 0.02, M.metal, A);
  return o;
}

function escuna(n) {
  const o = new Obra(), T = [118, 76, 46];
  o.casco({ L: 18.5, B: 5, D: 1.6, C: 0.9, proa: 0.42, popa: 0.22, espelho: 0.8, sobe: 1.1, sobeRe: 0.5, lanca: 0.1, faixa: 0.2, borda: 0.5, n: n ? 8 : 16, fundo: [60, 30, 26], lado: T, qFaixa: 2, friso: 0.36, conves: [176, 132, 86] });
  o.barra([0, 1.9, 8.8], [0, 3.4, 13.4], 0.22, M.madeira, T);
  for (const [z, h] of [[3.6, 14], [-2.8, 15.4]]) { o.barra([0, 1.1, z], [0, h, z - 0.3], 0.26, M.madeira, [160, 110, 66]).barra([0, 3.6, z], [0, 3.6, z - 5], 0.16, M.madeira, [160, 110, 66]).barra([0, 3.86, z - 0.4], [0, 3.86, z - 4.8], 0.36, M.madeira, [232, 226, 208]); if (!n) for (const s of [1, -1]) o.barra([0, h - 1, z - 0.3], [2.4 * s, 1.7, z - 0.6], 0.04, M.madeira, ESCURO); }
  o.caixa(-2.3, 3.3, -7.6, 2.3, 3.4, 2.4, M.madeira, [236, 232, 218], 'xXyYzZ', 1).caixa(-1.4, 1.1, -7, 1.4, 2.6, -4.6, M.madeira, T, 'xXYzZ');
  for (const s of [1, -1]) for (const z of [-7.4, -2.6, 2.2]) o.barra([2.15 * s, 1.1, z], [2.15 * s, 3.3, z], 0.07, M.madeira, T);
  return o;
}

export const MODELOS = {
  convento, santuario, capela, matriz, catedral, farol_ferro: farolFerro, farol_torre: farolTorre, farol_trelica: farolTrelica, torre, caixa: caixaDagua, chamine, guindaste, tanque, silo,
  graneleiro: navio(0), petroleiro: navio(1), conteiner: navio(2), traineira: pesqueiro(false), atuneiro: pesqueiro(true), bote, lancha, veleiro, escuna,
};
// RNCWEB
