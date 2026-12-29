/*
 * Nelore. O boi branco de cupim que tem em todo pasto do Espírito Santo, esculpido por conta igual a gente.
 * uso: node ferramentas/modelos/gado.mjs [saida.bin]
 */
import { assar, caps, corta, elip, gravar, medir, suave } from './implicito.mjs';

const saida = process.argv[2] ?? new URL('../../publico/modelos/gado.bin', import.meta.url).pathname;
const M = { couro: 0, chifre: 1, casco: 2, vassoura: 3 };

/** elipsoide deitado: gira em volta do eixo x (graus), que é como costela, coxa e focinho se inclinam */
const tomba = (c, r, graus, k = 0.03) => {
  const a = (graus * Math.PI) / 180, s = Math.sin(a), q = Math.cos(a), e = elip([0, 0, 0], r, k);
  return { k, f: (x, y, z) => { const v = y - c[1], w = z - c[2]; return e.f(x - c[0], q * v + s * w, q * w - s * v); } };
};

function montar(q) {
  const B = q.barriga, tronco = [
    tomba([0, 1.0, 0.26], [0.245, 0.35, 0.46], 4), elip([0, 0.94 - B * 0.3, -0.16], [0.285 + B, 0.335 + B * 0.6, 0.5], 0.08), tomba([0, 1.13, -0.56], [0.2, 0.235, 0.34], -6, 0.08),
    caps([0, 1.3, 0.28], [0, 1.315, -0.62], 0.075, 0.07, 0.09), elip([0.15, 1.262, -0.56], [0.07, 0.058, 0.13], 0.1), tomba([0.075, 1.12, -0.83], [0.115, 0.2, 0.16], 14, 0.07), elip([0, 1.33, -0.86], [0.045, 0.04, 0.1], 0.06),
    tomba([0.135, 1.1, 0.5], [0.105, 0.3, 0.17], -14, 0.07), elip([0, 0.84, 0.62], [0.115, 0.2, 0.17], 0.08), tomba([0, 1.415, 0.43], [0.088, 0.185, 0.185], 20, 0.06),
    // barbela: a pele solta que balança do queixo até o peito
    tomba([0, 0.83, 0.75], [0.022, 0.25, 0.17], 24, 0.05), tomba([0, 1.02, 0.93], [0.016, 0.16, 0.17], 38, 0.05),
  ];
  const pescoco = [caps([0, 1.17, 0.6], [0, 1.33, 1.0], 0.165, 0.105, 0.1), caps([0, 1.3, 0.62], [0, 1.4, 0.98], 0.085, 0.07, 0.08), tomba([0, 1.13, 0.98], [0.017, 0.12, 0.15], 30, 0.05)];
  const cabeca = [
    tomba([0, 1.37, 1.12], [0.098, 0.115, 0.13], 0, 0.05), caps([0, 1.37, 1.16], [0, 1.2, 1.44], 0.082, 0.056, 0.05), elip([0, 1.18, 1.465], [0.062, 0.052, 0.05], 0.035), tomba([0.045, 1.27, 1.2], [0.046, 0.105, 0.1], -30, 0.05),
    elip([0.083, 1.372, 1.19], [0.025, 0.024, 0.036], 0.03), caps([0, 1.17, 1.4], [0, 1.2, 1.24], 0.035, 0.045, 0.05), elip([0, 1.47, 1.07], [0.06, 0.04, 0.05], 0.05),
    // orelha comprida e caída
    { k: 0.02, f: orelha([0.09, 1.415, 1.08], [0.272, 1.29, 1.07]) },
  ];
  const mao = [caps([0.15, 1.0, 0.47], [0.142, 0.66, 0.5], 0.092, 0.058, 0.06), caps([0.142, 0.66, 0.5], [0.138, 0.47, 0.505], 0.055, 0.044, 0.04), elip([0.138, 0.455, 0.512], [0.045, 0.06, 0.048], 0.03), caps([0.138, 0.44, 0.507], [0.138, 0.16, 0.505], 0.034, 0.03, 0.03), elip([0.138, 0.135, 0.505], [0.04, 0.045, 0.045], 0.03), caps([0.138, 0.12, 0.51], [0.138, 0.06, 0.535], 0.034, 0.038, 0.02)];
  const pe = [tomba([0.15, 0.92, -0.72], [0.1, 0.3, 0.2], 10, 0.08), caps([0.155, 0.82, -0.68], [0.15, 0.6, -0.76], 0.1, 0.06, 0.07), caps([0.15, 0.6, -0.76], [0.142, 0.47, -0.865], 0.056, 0.042, 0.04), elip([0.142, 0.46, -0.885], [0.036, 0.06, 0.05], 0.03), caps([0.142, 0.44, -0.875], [0.14, 0.16, -0.845], 0.034, 0.031, 0.03), elip([0.14, 0.135, -0.845], [0.04, 0.045, 0.046], 0.03), caps([0.14, 0.12, -0.84], [0.14, 0.06, -0.815], 0.034, 0.038, 0.02)];
  const rabo = [caps([0, 1.33, -0.95], [0, 1.2, -1.03], 0.032, 0.024, 0.04), caps([0, 1.2, -1.03], [0, 0.62, -1.035], 0.021, 0.015, 0.02)], sola = corta([0, -1, 0], -0.055);
  if (q.ubere) tronco.push(elip([0.055, 0.66, -0.5], [0.085, 0.1, 0.13], 0.07));
  else tronco.push(caps([0, 0.66, -0.12], [0, 0.63, -0.2], 0.035, 0.03, 0.06));
  const casco = (z) => ({ n: z > 0 ? 'mao' : 'pe', l: [caps([0.139, 0.07, z], [0.14, 0.02, z + 0.035], 0.042, 0.05, 0.01), corta([0, -1, 0], 0), corta([0, 1, -0.25], 0.068 - 0.25 * z)] });
  return { l: [
    { mat: M.couro, k: 0.06, p: [{ n: 'tronco', l: tronco }, { n: 'pescoco', l: pescoco }, { n: 'cabeca', l: cabeca }, { n: 'mao', l: [...mao, sola] }, { n: 'pe', l: [...pe, sola] }, { n: 'rabo', l: rabo }] },
    { mat: M.casco, k: 0.01, p: [casco(0.53), casco(-0.82)] },
    { mat: M.vassoura, k: 0.02, p: [{ n: 'rabo', l: [caps([0, 0.66, -1.036], [0, 0.5, -1.04], 0.022, 0.042, 0.02), caps([0, 0.5, -1.04], [0, 0.33, -1.035], 0.042, 0.016, 0.02)] }] },
    ...(q.chifre ? [{ mat: M.chifre, k: 0.01, p: [{ n: 'cabeca', l: [caps([0.062, 1.47, 1.06], [0.115, 1.55, 1.03], 0.026, 0.02, 0.02), caps([0.115, 1.55, 1.03], [0.125, 1.55 + q.chifre, 1.01], 0.02, 0.008, 0.02)] }] }] : []),
  ] };
}
/** Folha oval entre a e b, chata, com a boca da orelha virada pra frente. */
function orelha(a, b) {
  const d = b.map((x, i) => x - a[i]), L = Math.hypot(...d);
  return (x, y, z) => {
    const p = [x - a[0], y - a[1], z - a[2]], t = Math.min(1, Math.max(0, (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / (L * L))), o = p.map((v, i) => v - d[i] * t), larga = 0.032 + 0.06 * Math.sin(Math.min(1, t * 1.05 + 0.12) * Math.PI) ** 0.8;
    return (Math.hypot(Math.hypot(o[0], o[1]) / larga, (o[2] + 0.02 * Math.sin(t * 3)) / 0.013) - 1) * 0.013;
  };
}

/** [cauda?, pescoço, cabeça, balanço da pata, joelho]. Quem manda é a parte mais perto: pela altura só, a barriga ia junto com a pata qdo ele deitava. */
function pesos(c, g, x, y, z) {
  if (z < -0.93 && Math.abs(x) < 0.075 && y > 0.25) return [1, 0, 0, suave(1.32, 0.45, y), 0];
  const d = { tronco: 1, pescoco: 1, cabeca: 1, mao: 1, pe: 1 }, a = Math.abs(x);
  for (const p of g.p) d[p.n] = Math.min(d[p.n], medir(p.l, a, y, z));
  const frente = z > 0, perna = frente ? d.mao : d.pe, corpo = Math.min(d.tronco, d.pescoco, d.cabeca), pata = suave(-0.05, 0.035, corpo - perna) * suave(1.12, 0.86, y);
  const s = (z - 0.6) * 0.93 + (y - 1.2) * 0.37;
  return [0, frente && y > 0.55 ? suave(-0.06, 0.34, s) * (1 - pata) : 0, frente && y > 0.9 ? suave(0.37, 0.52, s) : 0, pata, suave(frente ? 0.5 : 0.52, 0.42, y) * suave(0.5, 0.9, pata)];
}

const especies = { boi: { barriga: 0.02, chifre: 0.09 }, vaca: { barriga: 0.045, ubere: true, chifre: 0.05 } }, feitos = {};
for (const [n, q] of Object.entries(especies)) feitos[n] = { partes: assar(n, montar(q), { caixa: { x: 0.36, y: 1.78, z: 2.72, oy: -0.02, oz: -1.12, cel: 0.0125 }, pesos, tris: [1500, 460, 130], erro: [0.05, 0.08, 0.25], alcance: [0.03, 0.08, 0.17, 0.32] }), extra: { nome: n } };
gravar(saida, feitos);
// RNCWEB
