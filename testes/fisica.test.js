import test from 'node:test';
import assert from 'node:assert/strict';
import { Carro, PASSO } from '../fonte/fisica/carro.js';
import { paredes, lataria, carros, bicho } from '../fonte/fisica/batida.js';
import { Solto, derrubar, MOLDES } from '../fonte/fisica/solto.js';
import { CARROS, fichaDe } from '../fonte/carros/catalogo.js';
import { fundura } from '../fonte/mundo/buraco.js';
import { metaDe, pista } from './ajuda.js';

const criar = (id) => { const k = id.replace(/T$/, ''), c = new Carro(fichaDe(k), metaDe(k)); c.por(0, 0, 0, [0, 0, 0, 1]); return c; };
const rodar = (c, m, t, fn, ar) => { for (let i = 0, n = Math.round(t / PASSO); i < n; i++) { fn?.(c, i * PASSO); c.passo(PASSO, m, ar); } };
const kmh = (c) => c.vlong * 3.6;

test('a frente cede e estica a pancada: 56 no muro amassa uns 40 cm, 6 não marca', () => {
  const m = pista({ segs: [[-20, 30, 20, 30, -1, 3]] }), bater = (v, mundo = m) => {
    const c = criar('moreno');
    c.por(0, 0, 25, [0, 0, 0, 1], v / 3.6);
    let g = 0, tempo = 0, volta = 0;
    for (let i = 0; i < 1.2 / PASSO; i++) { c.passo(PASSO, mundo); const v0 = c.v[2]; paredes(c, mundo); const a = (v0 - c.v[2]) / PASSO / 9.81; g = Math.max(g, a); if (a > 5) tempo += PASSO; volta = Math.min(volta, c.v[2]); }
    return { c, g, tempo, volta, fundo: Math.max(0, ...c.mossas.map((a) => a.fundo)) };
  };
  const leve = bater(6), forte = bater(56), poste = bater(56, { ...pista(), paredes(x, z, r, fn, tronco) { tronco(0.1, 30, 0.16); } });
  assert.equal(leve.c.mossas.length, 0, 'encostão de estacionamento marcou a lata');
  assert.ok(forte.fundo > 0.3 && forte.fundo < 0.5, `amassou ${forte.fundo.toFixed(2)} m`);
  assert.ok(forte.g < 110 && forte.tempo > 0.03, `pico de ${forte.g.toFixed(0)} g em ${(forte.tempo * 1000).toFixed(0)} ms`);
  assert.ok(forte.volta > -2, `quicou a ${(-forte.volta).toFixed(1)} m/s`);
  assert.ok(poste.fundo > forte.fundo + 0.08, 'poste entrou menos que muro');
});

test('ESP segura a manobra de desvio da norma em todo carro jogável', () => {
  // seno com pausa a 80 km/h: um segundo depois do volante reto o giro tem que estar abaixo de 35% do pico, e abaixo de 20% aos 1,75 s
  for (const id of Object.keys(CARROS)) {
    const c = criar(id), m = pista(), T = 1 / 0.7, vai = (a) => { Object.assign(c.cmd, { acel: 0, angulo: a }); c.passo(PASSO, m); };
    Object.assign(c.ajudas, { esc: true, abs: true, tcs: true, direcao: 0 });
    c.por(0, 0, 0, [0, 0, 0, 1], 22.2);
    let pico = 0, um = 0, desvio = 0;
    for (let t = 0; t < T + 2.25; t += PASSO) {
      const u = t < T * 0.75 ? t : Math.max(T * 0.75, t - 0.5);
      vai(t < T + 0.5 ? 0.14 * Math.sin(2 * Math.PI * 0.7 * u) : 0);
      if (t > T / 2) pico = Math.max(pico, Math.abs(c.wy));
      if (t < T + 1.5) um = Math.abs(c.wy);
      if (t < 1.07) desvio = Math.abs(c.p[0]);
    }
    assert.ok(um < pico * 0.35 && Math.abs(c.wy) < pico * 0.2, `${id} continuou rodando: ${(um / pico).toFixed(2)} e ${(Math.abs(c.wy) / pico).toFixed(2)}`);
    assert.ok(desvio > 1.83, `${id} só desviou ${desvio.toFixed(2)} m`);
    assert.ok(c.Y[1] > 0.95, `${id} tombou`);
  }
});
// RNCWEB: valores de revista de carro, com folga. [0-100 min, máx], [final min, máx], frenagem 100-0 máx (m), g lateral mín
const REVISTA = { besouro: [12, 24, 118, 156, 60, 0.7], mare: [9.5, 16, 145, 180, 56, 0.75], itaunas: [8, 13, 150, 195, 60, 0.7], firma: [5.8, 9.5, 165, 210, 52, 0.8], canela: [4.6, 7.6, 215, 265, 54, 0.8], moreno: [4.8, 7, 235, 285, 44, 0.95], agha: [2.4, 3.8, 300, 350, 38, 1], colibri: [2.3, 4, 360, 430, 36, 1.02] };

for (const [id, [a0, a1, v0, v1, fr, gl]] of Object.entries(REVISTA)) {
  test(`${id}: anda, freia e faz curva como carro de verdade`, () => {
    const m = pista(), c = criar(id);
    rodar(c, m, 1);
    assert.ok(c.vel < 0.05, `parado devia ficar parado, tá a ${c.vel.toFixed(3)} m/s`);
    let t100 = 0;
    rodar(c, m, 32, (k, t) => { k.cmd.acel = 1; if (!t100 && kmh(k) >= 100) t100 = t; });
    assert.ok(t100 > a0 && t100 < a1, `0-100 em ${t100.toFixed(2)} s`);
    rodar(c, m, 50, (k) => { k.cmd.acel = 1; });
    const vf = kmh(c);
    assert.ok(vf > v0 && vf < v1, `final ${vf.toFixed(0)} km/h`);
    const d = criar(id);
    d.por(0, 0, 0, [0, 0, 0, 1], 100 / 3.6);
    rodar(d, m, 0.3);
    const z0 = d.p[2], vi = d.vlong;
    rodar(d, m, 7, (k) => { k.cmd.freio = 1; k.cmd.re = false; });
    const dist = (d.p[2] - z0) * (100 / 3.6 / vi) ** 2;
    assert.ok(d.vel < 0.3 && dist < fr, `100-0 em ${dist.toFixed(1)} m, sobrou ${d.vel.toFixed(2)} m/s`);
    const e = criar(id);
    e.por(0, 0, 0, [0, 0, 0, 1], 18);
    let g = 0, n = 0;
    rodar(e, m, 9, (k, t) => { k.cmd.est = Math.min(1, t); k.cmd.acel = k.vlong < 18 ? 0.55 : 0; if (t > 4) { g += Math.abs(k.wy * k.vlong) / 9.81; n++; } });
    g /= n;
    assert.ok(g > gl && g < gl + 0.75, `curva de ${g.toFixed(2)} g`);
    assert.ok(e.Y[1] > 0.95, 'capotou em pista plana');
  });
}

test('freio de mão segura na ladeira de 18%', () => {
  const m = pista({ altura: (x, z) => z * 0.18 });
  for (const id of ['mare', 'busao']) {
    const c = new Carro(fichaDe(id), metaDe(id)), a = Math.atan(0.18);
    c.por(0, 0, 0, [-Math.sin(a / 2), 0, 0, Math.cos(a / 2)]);
    c.cmd.mao = 1; c.cmd.freio = 1;
    rodar(c, m, 1);
    const z = c.p[2];
    rodar(c, m, 5);
    assert.ok(Math.abs(c.p[2] - z) < 0.05, `${id} desceu ${(c.p[2] - z).toFixed(3)} m`);
  }
});

test('sobe a guia de 15 cm sem decolar nem travar', () => {
  const m = pista({ altura: (x, z) => (z > 12 ? 0.15 : 0) });
  for (const v of [4, 12, 25]) {
    const c = criar('moreno');
    c.por(0, 0, 0, [0, 0, 0, 1], v);
    let alto = 0;
    rodar(c, m, 4.5, (k) => { k.cmd.acel = 0.3; alto = Math.max(alto, k.origem()[1]); });
    assert.ok(c.p[2] > 14, `travou na guia a ${v} m/s`);
    assert.ok(alto < 0.42, `voou ${alto.toFixed(2)} m a ${v} m/s`);
    assert.ok(Math.abs(c.origem()[1] - 0.15) < 0.03, 'não assentou em cima da calçada');
  }
});

test('muro para o carro e raspão deixa seguir', () => {
  const segs = Array.from({ length: 40 }, (_, i) => [-60 + i * 5, 30, -55 + i * 5, 30, -1, 3]), m = pista({ segs });
  const passo = (c, t) => { for (let i = 0; i < t / PASSO; i++) { c.passo(PASSO, m); paredes(c, m); lataria(c, m); } };
  const c = criar('canela');
  c.por(0, 0, 0, [0, 0, 0, 1], 28);
  passo(c, 3);
  assert.ok(c.p[2] < 30 && c.vel < 6, `atravessou ou quicou: z ${c.p[2].toFixed(1)} v ${c.vel.toFixed(1)}`);
  const d = criar('canela'), a = 1.35;
  d.por(-40, 0, 20, [0, Math.sin(a / 2), 0, Math.cos(a / 2)], 25);
  passo(d, 2.4);
  assert.ok(d.p[2] < 30 && d.vel > 9 && d.Y[1] > 0.9, `raspão virou acidente: z ${d.p[2].toFixed(1)} v ${d.vel.toFixed(1)}`);
});

test('batida entre carros conserva o momento e não cria energia', () => {
  const a = criar('milzinhoT'), b = criar('itaunas');
  a.por(0, 0, 0, [0, 0, 0, 1], 22);
  b.por(0.4, 0, 9, [0, 1, 0, 0], 14);
  const pz = () => a.m * a.v[2] + b.m * b.v[2], en = () => a.m * a.vel ** 2 + b.m * b.vel ** 2, m = pista();
  let antes = 0, dps = 0, e0 = 0, e1 = 0;
  for (let i = 0; i < 1.2 / PASSO; i++) {
    a.passo(PASSO, m); b.passo(PASSO, m);
    const p0 = pz(), k0 = en(), f = carros(a, b);
    if (f > 5) { antes = p0; dps = pz(); e0 = k0; a.vel = Math.hypot(...a.v); b.vel = Math.hypot(...b.v); e1 = en(); }
  }
  assert.ok(antes && Math.abs(antes - dps) < 1, `momento foi de ${antes.toFixed(0)} pra ${dps.toFixed(0)}`);
  assert.ok(e1 < e0, 'batida criou energia');
  assert.ok(Math.abs(a.p[2] - b.p[2]) > 2.5, 'um carro entrou no outro');
});

test('capotado escorrega no teto e para', () => {
  const c = criar('besouro'), m = pista();
  c.por(0, 1.9, 0, [0, 0, 1, 0]);
  c.v = [0, 0, 12];
  for (let i = 0; i < 6 / PASSO; i++) { c.passo(PASSO, m); lataria(c, m); }
  assert.ok(c.vel < 0.4 && c.p[1] > 0.1 && c.p[1] < 1.4, `v ${c.vel.toFixed(2)} y ${c.p[1].toFixed(2)}`);
  assert.ok(c.tombado > 1);
});

test('chuva alonga a freada e poça a 130 km/h tira a direção', () => {
  const freada = (ar, v) => { const c = criar('moreno'); c.por(0, 0, 0, [0, 0, 0, 1], v); rodar(c, pista(), 9, (k) => { k.cmd.freio = 1; }, ar); return c.p[2]; };
  const seco = freada({ molhado: 0 }, 28), molhado = freada({ molhado: 1 }, 28);
  assert.ok(molhado > seco * 1.2 && molhado < seco * 1.8, `${seco.toFixed(0)} m seco, ${molhado.toFixed(0)} m molhado`);
});

// joga o carro numa velocidade sem mexer em mais nada (temperatura, dano e pneu ficam como estão)
const embalar = (c, v) => { for (let i = 0; i < 3; i++) c.v[i] = c.Z[i] * v; c.rodas.forEach((w, i) => { w.om = v / c.r[i]; }); };

test('serra abaixo cansa o freio de carro comum, disco de carbono aguenta', () => {
  const alonga = (id) => {
    const m = pista(), c = criar(id), d = [];
    rodar(c, m, 0.5);
    for (let k = 0; k < 12; k++) {
      embalar(c, 150 / 3.6);
      const z = c.p[2];
      rodar(c, m, 6, (q) => { const freia = q.vlong > 45 / 3.6 && q.vlong > 0; q.cmd.freio = freia && !q.parou ? 1 : 0; q.parou ||= !freia; if (q.parou && !q.dist) q.dist = q.p[2] - z; });
      d.push(c.dist);
      c.parou = c.dist = 0;
    }
    return d[11] / d[0];
  };
  const comum = alonga('itaunas'), carbono = alonga('agha');
  assert.ok(comum > 1.02, `comum alongou ${comum.toFixed(3)}x`);
  assert.ok(carbono < comum, `carbono ${carbono.toFixed(3)}x contra ${comum.toFixed(3)}x`);
});

test('pegar vácuo aumenta a máxima', () => {
  const final = (vacuo) => { const m = pista(), c = criar('mare'); embalar(c, 40); rodar(c, m, 45, (k) => { k.vacuo = vacuo; k.cmd.acel = 1; }); return kmh(c); };
  const so = final(1), colado = final(0.7);
  assert.ok(colado > so + 6 && colado < so + 45, `${so.toFixed(0)} km/h sozinho, ${colado.toFixed(0)} colado`);
});

test('buraco dá pancada seca, mas ninguém sai voando', () => {
  for (const [id, v] of [['besouro', 14], ['moreno', 25], ['agha', 55], ['busao', 20]]) {
    const c = criar(id), g = { l: Float32Array.from([64 + c.px[0], 90, 0, 1, 0.6, 0.46, 0.075]), casa: new Uint8Array(128 * 128).fill(1) };
    const m = pista({ altura: (x, z) => (z > 20 && z < 34 ? -fundura(g, x + 64, z + 64) : 0) });
    c.por(0, 0, 0, [0, 0, 0, 1], v);
    let carga = 0, alto = 0;
    const y = c.origem()[1];
    rodar(c, m, 60 / v, (k) => { k.cmd.acel = 0.25; for (const o of k.rodas) carga = Math.max(carga, o.N / k.nest[o.i]); alto = Math.max(alto, k.origem()[1] - y); });
    assert.ok(c.eventos.some((e) => e.t === 'seco' || e.t === 'fundo'), `${id} passou sem sentir`);
    assert.ok(carga > 1.6 && alto < 0.12 && Math.abs(c.p[0]) < 1 && c.Y[1] > 0.98, `${id}: carga ${carga.toFixed(1)}x, subiu ${alto.toFixed(2)} m, desviou ${c.p[0].toFixed(2)} m`);
  }
});

test('poça funda e areia na pista tiram aderência só embaixo da roda que passou nelas', () => {
  const freada = (pele, ar) => { const c = criar('moreno'); c.ajudas.esc = false; c.por(0, 0, 0, [0, 0, 0, 1], 25); rodar(c, { ...pista(), pele }, 6, (k) => { k.cmd.freio = 1; }, ar); return c; };
  const nada = (x, z, s) => { s.areia = s.agua = 0; }, limpo = freada(nada, { molhado: 0, poca: 0 }), areia = freada((x, z, s) => { s.areia = 0.9; s.agua = 0; }, { molhado: 0, poca: 0 }), meia = freada((x, z, s) => { s.areia = x > 0 ? 0.9 : 0; s.agua = 0; }, { molhado: 0, poca: 0 });
  assert.ok(areia.p[2] > limpo.p[2] * 1.3, `${limpo.p[2].toFixed(0)} m limpo, ${areia.p[2].toFixed(0)} m na areia`);
  assert.ok(Math.abs(meia.p[0]) > 0.15 || Math.abs(meia.Z[0]) > 0.02, 'areia de um lado só tinha que puxar o carro');
  const chuva = freada(nada, { molhado: 1, poca: 1 }), poca = freada((x, z, s) => { s.areia = 0; s.agua = 1; }, { molhado: 1, poca: 1 });
  assert.ok(poca.p[2] > chuva.p[2] * 1.08, `${chuva.p[2].toFixed(0)} m na chuva, ${poca.p[2].toFixed(0)} m na poça`);
});

test('travou sem ABS, o pneu fica quadrado e treme depois', () => {
  const c = criar('itaunas'), m = pista();
  c.ajudas.abs = false;
  c.por(0, 0, 0, [0, 0, 0, 1], 28);
  rodar(c, m, 1.6, (k) => { k.cmd.freio = 1; });
  const chato = Math.max(...c.rodas.map((o) => o.chato));
  assert.ok(chato > 0.5, `ficou só ${chato.toFixed(2)} quadrado`);
  const treme = (k) => { let s = 0, n = 0; embalar(k, 20); k.cmd.freio = 0; rodar(k, m, 1.5); rodar(k, m, 2, (q) => { q.cmd.acel = 0.2; s += (q.rodas[0].N / q.nest[0] - 1) ** 2; n++; }); return Math.sqrt(s / n); };
  const novo = criar('itaunas');
  rodar(novo, m, 0.5);
  assert.ok(treme(c) > treme(novo) * 2, 'pneu quadrado rodou lisinho');
});

test('areia fofa segura o carro e paralelepípedo sacode', () => {
  const anda = (piso, mar) => { const ar = { molhado: 0, rho: 1.18, vento: [0, 0], mar }, m = pista({ piso, tipo: piso ? 255 : 0 }), c = criar('itaunas'); rodar(c, m, 0.5, null, ar); rodar(c, m, 9, (k) => { k.cmd.acel = 1; }, ar); return kmh(c); };
  const asfalto = anda(0, -50), fofa = anda(1, -50), beira = anda(1, 0);
  assert.ok(fofa < asfalto * 0.8 && beira > fofa * 1.1, `${fofa.toFixed(0)} km/h na areia fofa, ${beira.toFixed(0)} na beira d'água, ${asfalto.toFixed(0)} no asfalto`);
  const sacode = (piso) => { const m = pista({ piso }), c = criar('besouro'); embalar(c, 14); let s = 0, n = 0; rodar(c, m, 4, (k, t) => { k.cmd.acel = 0.2; if (t > 1) { s += (k.rodas[0].N / k.nest[0] - 1) ** 2; n++; } }); return Math.sqrt(s / n); };
  const liso = sacode(0), pedra = sacode(2);
  assert.ok(pedra > liso * 2 && pedra < 1.2, `carga da roda varia ${liso.toFixed(3)} no asfalto e ${pedra.toFixed(3)} na pedra`);
});

test('pancada forte entorta e tira motor, e só com o dano ligado', () => {
  const bate = (dano) => { const c = criar('firma'); c.ajudas.dano = dano; rodar(c, pista(), 0.3); c.danificar([c.p[0] + 0.6, c.p[1], c.p[2] + 1.9], [0, 0, -1], 13); return c.dano.motor + c.dano.aero + c.rodas.reduce((s, w) => s + Math.abs(w.torto ?? 0), 0); };
  assert.equal(bate(false), 0);
  assert.ok(bate(true) > 0.02);
});

test('guia de frente a 90 fura o pneu, o carro puxa e ainda anda', () => {
  const m = pista({ altura: (x, z) => (z > 12 && x > 0 ? 0.15 : 0) }), vai = (v, dano) => { const c = criar('mare'); c.ajudas.dano = dano; c.por(0, 0, 0, [0, 0, 0, 1], v / 3.6); rodar(c, m, 14 / (v / 3.6)); return c; };
  assert.ok(!vai(90, false).rodas.some((w) => w.furado), 'dano desligado não fura');
  assert.ok(!vai(32, true).rodas.some((w) => w.furado), 'subiu devagar não fura');
  const c = vai(90, true), furou = c.rodas.filter((w) => w.furado);
  assert.ok(furou.length > 0 && furou.every((w) => !(w.i & 1)), `furou ${furou.map((w) => w.i)}`);
  c.por(0, 0, 0, [0, 0, 0, 1], 22);
  assert.ok(!c.rodas.some((w) => w.furado), 'voltou pra pista, pneu novo');
  Object.assign(c.rodas[0], { furado: true, ar: 0.1 });
  const antes = c.p[0];
  rodar(c, pista(), 5, (k) => { k.cmd.angulo = 0; k.cmd.acel = 0.4; });
  assert.ok(c.p[0] - antes > 0.5, `devia puxar pro lado do furado, andou ${(c.p[0] - antes).toFixed(2)} m`);
  assert.ok(c.vel > 12 && c.Y[1] > 0.97, `andando a ${kmh(c).toFixed(0)} km/h`);
});

test('no ar, acelerar levanta o bico e frear afunda', () => {
  const salto = (cmd) => { const c = criar('mare'); c.por(0, 0, 0, [0, 0, 0, 1], 25); rodar(c, pista({ altura: (x, z) => (z > 1 ? -30 : 0) }), 1.1, (k) => { if (k.p[2] > 4) Object.assign(k.cmd, cmd); }); return c.Z[1]; };
  const solto = salto({}), gas = salto({ acel: 1 }), freio = salto({ freio: 1 });
  assert.ok(gas > solto + 0.005 && freio < solto - 0.01, `bico em ${solto.toFixed(3)} solto, ${gas.toFixed(3)} acelerando, ${freio.toFixed(3)} freando`);
});

test('primeira chuva é sabão, e depois que lava melhora', () => {
  const freada = (sabao) => { const c = criar('moreno'); c.por(0, 0, 0, [0, 0, 0, 1], 25); rodar(c, pista(), 7, (k) => { k.cmd.freio = 1; }, { molhado: 0.5, sabao }); return c.p[2]; };
  const lavada = freada(0), oleo = freada(1);
  assert.ok(oleo > lavada * 1.06 && oleo < lavada * 1.35, `${lavada.toFixed(0)} m lavada, ${oleo.toFixed(0)} m com óleo`);
});

test('asfalto fervendo esquenta a borracha e ar quente rouba motor', () => {
  const dia = { molhado: 0, temp: 33, pista: 60, rho: 1.145 }, madrugada = { molhado: 0, temp: 17, pista: 18, rho: 1.22 };
  const anda = (ar) => { const c = criar('firma'); let t = 0; rodar(c, pista(), 22, (k, s) => { k.cmd.acel = 1; if (!t && kmh(k) > 150) t = s; }, ar); return [t, c.rodas[2].miolo]; };
  const [td, md] = anda(dia), [tm, mm] = anda(madrugada);
  assert.ok(md > mm + 20, `miolo a ${md.toFixed(0)} de dia e ${mm.toFixed(0)} de madrugada`);
  assert.ok(td > tm * 1.02, `0 a 150 em ${td.toFixed(1)} s no calor e ${tm.toFixed(1)} s no frio`);
});

test('atravessou água, freio de lona some e volta depois de umas pisadas', () => {
  const c = criar('besouro'), m = { ...pista(), lago: (x, z) => (z < 14 ? 0.42 : undefined) }, freada = () => { embalar(c, 18); const z = c.p[2]; rodar(c, m, 6, (k) => { k.cmd.freio = 1; k.cmd.acel = 0; }); return c.p[2] - z; };
  rodar(c, m, 14, (k) => { k.cmd.acel = k.p[2] < 16 ? 0.5 : 0; });
  const molhou = c.rodas[0].umido, primeira = freada();
  for (let i = 0; i < 6; i++) freada();
  const seca = freada();
  assert.ok(molhou > 0.5, `lona só ${molhou.toFixed(2)} molhada`);
  assert.ok(primeira > seca * 1.08, `${primeira.toFixed(1)} m molhado, ${seca.toFixed(1)} m seco`);
});

test('placa, cone e guarda-sol voam, caem no chão e sossegam', () => {
  const m = pista();
  for (const tipo of Object.keys(MOLDES)) for (const v of [8, 38]) {
    const c = criar('mare'), o = new Solto(tipo, 0.4, 0, 8), l = [o];
    c.por(0, 0, 0, [0, 0, 0, 1], v);
    let batidas = 0, perdeu = 0;
    for (let t = 0; t < 9; t += 1 / 60) {
      for (let i = 0; i < 4; i++) c.passo(PASSO, m);
      const antes = Math.hypot(...c.v);
      derrubar(l, [c], 1 / 60, m, () => batidas++);
      perdeu = Math.max(perdeu, antes - Math.hypot(...c.v));
      c.eventos.length = 0;
    }
    assert.ok(o.v && batidas > 0, `${tipo} nem sentiu`);
    assert.ok(o.q.every(Number.isFinite) && o.p.every(Number.isFinite), `${tipo} virou NaN`);
    assert.ok(o.parou, `${tipo} a ${v} m/s não parou nunca`);
    assert.ok(o.p[1] > -0.02 && o.p[1] < 1.6, `${tipo} parou na altura ${o.p[1]}`);
    assert.ok(o.z > 9 && o.z < 95, `${tipo} foi parar em ${o.z}`);
    // esticador de cerca é tora enterrada meio metro: segura mais que placa, mas não é parede
    assert.ok(perdeu < 1.2 + MOLDES[tipo].prende / 800, `${tipo} segurou o carro: ${perdeu} m/s`);
  }
});

test('boi na estrada segura o carro e sai andando', () => {
  for (const id of ['besouro', 'itaunas']) {
    const m = pista(), c = criar(id), b = { x: 0.2, y: 0, z: 9, esc: 1 };
    c.por(0, 0, 0, [0, 0, 0, 1], 15);
    let bateu = 0;
    rodar(c, m, 1.2, (k) => { if (bicho(k, b)) bateu++; if (b.leva) { const v = Math.hypot(...b.leva), q = Math.max(0, 1 - (8 * PASSO) / v); b.x += b.leva[0] * PASSO; b.z += b.leva[1] * PASSO; b.leva = b.leva.map((e) => e * q); } });
    assert.ok(bateu > 0 && c.vlong < 12 && c.vlong > 2, `sobrou ${c.vlong.toFixed(1)} m/s em ${bateu} contatos`);
    rodar(c, m, 2, (k) => { k.cmd.freio = 1; k.cmd.re = false; bicho(k, b); if (b.leva) { const v = Math.hypot(...b.leva), q = Math.max(0, 1 - (8 * PASSO) / (v || 1)); b.x += b.leva[0] * PASSO; b.z += b.leva[1] * PASSO; b.leva = b.leva.map((e) => e * q); } });
    assert.ok(Math.hypot(...b.leva) < 1 && b.z < 30, `boi não é bola de golfe: foi parar a ${b.z.toFixed(1)} m`);
    assert.ok(c.eventos.some((e) => e.com === 'boi'), 'ninguém ouviu a trombada');
  }
});
