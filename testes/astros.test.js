import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from 'astronomy-engine';
import { astros, nascerPor } from '../fonte/ceu/astros.js';

const lugares = [['Piúma', -20.84, -40.73], ['Vila Velha', -20.33, -40.28], ['Itaúnas', -18.41, -39.7]];
const dif = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

test('sol, lua e planetas batem com a astronomy-engine', () => {
  let pior = { sol: 0, lua: 0, planeta: 0 };
  for (let k = 0; k < 60; k++) {
    const ms = Date.UTC(2026, 0, 1) + k * 9.37 * 86400000, dt = new Date(ms);
    const [, lat, lon] = lugares[k % 3];
    const obs = new A.Observer(lat, lon, 0), c = astros(ms, lat, lon);
    const pega = (corpo) => {
      const e = A.Equator(corpo, dt, obs, true, true);
      return A.Horizon(dt, obs, e.ra, e.dec);
    };
    for (const [nome, corpo] of [['sol', 'Sun'], ['lua', 'Moon']]) {
      const h = pega(corpo);
      const erro = Math.hypot(h.altitude - c[nome].elReal, dif(h.azimuth, c[nome].az) * Math.cos((h.altitude * Math.PI) / 180));
      pior[nome] = Math.max(pior[nome], erro);
    }
    ['Venus', 'Mars', 'Jupiter', 'Saturn'].forEach((p, i) => {
      const h = pega(p);
      pior.planeta = Math.max(pior.planeta, Math.hypot(h.altitude - c.planetas[i].el, dif(h.azimuth, c.planetas[i].az) * Math.cos((h.altitude * Math.PI) / 180)));
    });
    assert.ok(Math.abs(A.Illumination('Moon', dt).phase_fraction - c.lua.iluminada) < 0.01, 'fração iluminada da lua');
  }
  assert.ok(pior.sol < 0.03, `sol errou ${pior.sol}°`);
  assert.ok(pior.lua < 0.08, `lua errou ${pior.lua}°`);
  assert.ok(pior.planeta < 0.35, `planeta errou ${pior.planeta}°`);
});

test('nascer e pôr do sol em Vitória', () => {
  const ms = Date.UTC(2026, 11, 21, 15), r = nascerPor(ms, -20.32, -40.34), obs = new A.Observer(-20.32, -40.34, 0);
  const ini = new Date(Date.UTC(2026, 11, 21, 3));
  assert.ok(Math.abs(A.SearchRiseSet('Sun', obs, 1, ini, 1).date - r.nasce) < 120000);
  assert.ok(Math.abs(A.SearchRiseSet('Sun', obs, -1, ini, 1).date - r.poe) < 120000);
});
// RNCWEB

test('UTM vai e volta com menos de 1 mm', async () => {
  const { paraGeo, deGeo } = await import('../fonte/base/geo.js');
  // Praia da Costa e Itaúnas, conferidos no conversor do IBGE
  for (const [e, n] of [[366072, 7750538], [320768, 7694955], [426072, 7963204]]) {
    const [x, z] = [e - 360000, 7750000 - n], [la, lo] = paraGeo(x, z), [x2, z2] = deGeo(la, lo);
    assert.ok(Math.hypot(x - x2, z - z2) < 1e-3, `erro ${Math.hypot(x - x2, z - z2)}`);
    assert.ok(la < -18 && la > -21.5 && lo < -39 && lo > -41.5);
  }
});
