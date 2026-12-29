import test from 'node:test';
import assert from 'node:assert/strict';
import * as modulo from 'node:module';
import { Rede } from '../fonte/mundo/rede.js';
import { metaDe, pista } from './ajuda.js';

// o trânsito puxa o desenhista, que puxa shader, que só existe dentro do Vite. Aqui ele vira papel em branco
modulo.registerHooks?.({ load: (u, c, segue) => (u.endsWith('/glsl/biblioteca.js') ? { format: 'module', shortCircuit: true, source: 'export const blocos = {}, fontesDe = () => ["", ""];' } : segue(u, c)) });
globalThis.WebGL2RenderingContext ??= {};
const { Transito, Motorista } = (modulo.registerHooks && await import('../fonte/jogo/transito.js')) || {}, skip = !Transito && 'precisa do Node 22.15';

/** Um bloco de mentira com as ruas em linha reta. RNCWEB */
function cena(ruas) {
  const pts = new Float32Array(ruas.reduce((t, r) => t + r.p.length * 4, 0)), chao = pista();
  let k = 0;
  const vias = ruas.map(({ p, ...r }) => { const i0 = k; let c = 0; p.forEach(([x, z], i) => { if (i) c += Math.hypot(x - p[i - 1][0], z - p[i - 1][1]); pts.set([x, z, c, NaN], k++ * 4); }); return { i0, i1: k, classe: 4, piso: 0, faixas: 2, mao: false, meia: 3.5, vmax: 40, t0: 0, t1: c, L: c, ...r }; });
  const b = { ox: 0, oz: 0, rede: { pts, vias }, min: 0, sinais: [] }, mundo = { em: () => b, ouvintes: [], chao: chao.chao, distancia: () => 1e9 }, meta = metaDe('mare');
  const jogo = { mundo, jogador: { p: [0, 0, -30], v: [0, 0, 0], meta, vlong: 0, Z: [0, 0, 1] }, outros: [], rend: { cam: { frente: [0, 0, 1] } }, nivel: { transito: 0 }, amb: { hora: 12, ar: { molhado: 0, poca: 0 } }, carros: { garagem: { pega: () => ({ meta }) }, parados: new Map() }, estado: 'dirigindo' };
  jogo.rede = new Rede(mundo); jogo.rede.entrou(b); jogo.transito = new Transito(jogo); jogo.criar = () => assert.fail('bateu');
  return { jogo, vias, T: jogo.transito };
}
const andar = (T, t, fn) => { for (let i = 0; i < t * 30; i++) { T.t += 1 / 30; T.vestir(null, 1 / 30, { tempo: i / 30, acesas: 0, chuva: 0 }); if (T.l[0]) fn(T.l[0], i / 30); } };
const pegar = (jogo, v, s) => { const c = new Motorista(jogo, 'mare', v, 1, s); c.n = 0; jogo.transito.l.push(c); return c; };

test('rua sem saída: manobra em três tempos e volta pela outra mão', { skip }, () => {
  const { jogo, vias, T } = cena([{ a: 1, b: 2, p: [[0, 0], [0, 120]] }]), c = pegar(jogo, vias[0], 20);
  jogo.jogador.p[0] = 40;
  let ant = [...c.pos], giro = c.giro, re = 0, pulo = 0, lado = 0, longe = 0, quina = 0, voltou = 0;
  andar(T, 45, (m) => {
    pulo = Math.max(pulo, Math.hypot(m.pos[0] - ant[0], m.pos[2] - ant[2]) - Math.abs(m.vel) / 30 * 1.6);
    const q = Math.abs(((m.giro - giro + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (Math.abs(m.vel) < 0.05) quina = Math.max(quina, q);
    ant = [...m.pos]; giro = m.giro; re += m.vel < -0.3 ? 1 / 30 : 0; lado = Math.max(lado, Math.abs(m.pos[0])); longe = Math.max(longe, m.pos[2]);
    if (m.sentido < 0 && !m.curva && m.pos[2] < 90) voltou = m.pos[0];
  });
  assert.ok(re > 0.8, `quase não deu ré: ${re.toFixed(2)} s`);
  assert.ok(pulo < 0.05 && quina < 0.02, `pulou ${pulo.toFixed(3)} m, girou parado ${quina.toFixed(3)} rad`);
  assert.ok(lado < 3.4 && longe < 119, `saiu da rua: ${lado.toFixed(1)} m de lado, foi até ${longe.toFixed(1)}`);
  assert.ok(voltou > 0.8 && voltou < 1.8, `voltou na faixa errada: ${voltou}`);
});

test('rodovia de mão única fechada: para antes da barreira, liga o alerta e some quando ninguém tá olhando', { skip }, () => {
  const { jogo, vias, T } = cena([{ a: 1, b: 2, mao: true, classe: 0, vmax: 80, p: [[0, 0], [0, 300]], fecha: { b: 290 }, t1: 279 }]), c = pegar(jogo, vias[0], 40);
  jogo.jogador.p = [-20, 0, 240];
  andar(T, 30, () => {});
  assert.ok(c.pos[2] > 268 && c.pos[2] < 279 && Math.abs(c.vel) < 0.05, `parou em ${c.pos[2].toFixed(1)}`);
  assert.ok(c.espera > 7 && T.l.length === 1, 'sumiu na cara do jogador');
  jogo.rend.cam.frente = [0, 0, -1];
  andar(T, 0.2, () => {});
  assert.equal(T.l.length, 0);
});
