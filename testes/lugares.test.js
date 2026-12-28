// Todo lugar do mapa tem que largar o carro na rua, virado pro lado prometido. O Monte Aghá já largou carro pendurado na pedra.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MundoSeco } from '../ferramentas/ensaio.mjs';
import { Rede } from '../fonte/mundo/rede.js';
import { LUGARES, INICIO } from '../fonte/jogo/lugares.js';
import { pontoDe } from '../fonte/jogo/exploracao.js';

test('lugares da exploração nascem na rua, com a vista prometida na frente', async () => {
  // RNCWEB
  for (const l of [{ id: 'inicio', ...INICIO }, ...LUGARES]) {
    const [x, z] = pontoDe(l), mundo = new MundoSeco(), rede = new Rede(mundo), s = {};
    for (const [a, b] of [[0, 0], [60, 60], [-60, 60], [60, -60], [-60, -60]]) await mundo.carregar(x + a, z + b);
    for (const b of mundo.b.values()) if (b) rede.entrou(b);
    const r = rede.renascer(x, z, l.giro);
    assert.ok(r, `${l.id}: sem rua por perto`);
    assert.ok(Math.hypot(r.x - x, r.z - z) < 8, `${l.id}: rua a ${Math.hypot(r.x - x, r.z - z).toFixed(0)} m do ponto`);
    assert.ok(Math.cos(r.giro - l.giro) > 0.94, `${l.id}: nasce virado pro lado errado`);
    mundo.chao(r.x, r.z, Number.isNaN(r.y) ? 1e4 : r.y + 2, s);
    assert.equal(s.tipo, 0, `${l.id}: nasce fora da pista (tipo ${s.tipo})`);
    assert.ok(s.ny > 0.985, `${l.id}: nasce em ladeira forte demais`);
  }
});
