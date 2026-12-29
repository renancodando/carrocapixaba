// Fresta de porta tem 4 mm e é a primeira coisa que some quando se enxuga a malha. Aqui ela sai da aresta solta da lataria original,
// segura os cantos na hora de enxugar e volta por cima como linha escura. Vidro colado direto na lata ganha a borracha que o modelista esqueceu.
const TOL = [0.0012, 0.003], Q = 2500, soma = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], menos = (a, b) => soma(a, b, -1), pto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vet = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norma = (a) => { const l = Math.hypot(...a) || 1e-12; return a.map((v) => v / l); };

/** Triângulo de beirada é lasca: sozinho não pega nem um pixel. O que conta é se alguém em volta daquele ponto aparece. */
function visto(m, ch, ver) {
  const r = new Map();
  for (let t = 0; t < m.idx.length; t++) { const k = ch(m.idx[t]); r.set(k, (r.get(k) ?? 0) + ver[(t / 3) | 0]); }
  return r;
}

/** Aresta que só um triângulo do grupo usa. grupo(classe) devolve um número, ou -1 pra ignorar. */
export function bordas(m, grupo, ver = null) {
  const P = (i) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]], ch = (i) => `${Math.round(m.pos[i * 3] * Q)},${Math.round(m.pos[i * 3 + 1] * Q)},${Math.round(m.pos[i * 3 + 2] * Q)}`, ar = new Map();
  for (let t = 0; t < m.idx.length; t += 3) {
    const g = grupo(m.cl[m.idx[t]]);
    if (g < 0) continue;
    const v = [m.idx[t], m.idx[t + 1], m.idx[t + 2]], c = v.map(ch);
    for (let k = 0; k < 3; k++) {
      const q = (k + 1) % 3;
      if (c[k] === c[q]) continue;
      const e = `${g}|${c[k] < c[q] ? `${c[k]}|${c[q]}` : `${c[q]}|${c[k]}`}`, o = ar.get(e);
      if (o) o.n++; else ar.set(e, { n: 1, a: v[k], b: v[q], c: v[(k + 2) % 3], ka: c[k], kb: c[q], t: t / 3, g });
    }
  }
  const l = [], vistos = ver && visto(m, ch, ver);
  for (const e of ar.values()) {
    if (e.n > 1 || (ver && (vistos.get(e.ka) ?? 0) + (vistos.get(e.kb) ?? 0) < 2)) continue;
    const a = P(e.a), b = P(e.b), d = norma(menos(b, a)), n = norma(vet(menos(b, a), menos(P(e.c), a))), f = [0, 1, 2].map((k) => m.nor[e.a * 3 + k] + m.nor[e.b * 3 + k]), N = pto(n, f) < 0 ? n.map((v) => -v) : n;
    let o = vet(d, N);
    if (pto(o, menos(P(e.c), a)) > 0) o = o.map((v) => -v);
    l.push({ ...e, pa: a, pb: b, d, nor: N, fora: o, comp: Math.hypot(...menos(b, a)) });
  }
  return l;
}

/** Emenda as arestas soltas em filas, uma por contorno. */
export function filas(l) {
  const de = new Map(), por = (k, e) => { const q = de.get(k); if (q) q.push(e); else de.set(k, [e]); };
  for (const e of l) { por(`${e.g}|${e.ka}`, e); por(`${e.g}|${e.kb}`, e); }
  const foi = new Set(), r = [], anda = (e, k) => {
    const s = [];
    for (;;) {
      const dir = k === e.kb ? e.d : e.d.map((v) => -v);
      let m = null, mm = -0.2;
      for (const q of de.get(`${e.g}|${k}`)) if (!foi.has(q)) { const d = pto(dir, q.ka === k ? q.d : q.d.map((v) => -v)); if (d > mm) { mm = d; m = q; } }
      if (!m) return s;
      foi.add(m); s.push([m, k]); k = m.ka === k ? m.kb : m.ka; e = m;
    }
  };
  for (const e of [...l].sort((a, b) => b.comp - a.comp)) {
    if (foi.has(e)) continue;
    foi.add(e);
    const pra = anda(e, e.kb), tras = anda(e, e.ka).reverse();
    // cada passo: [aresta, de onde ela sai]
    const passos = [...tras.map(([q, k]) => [q, q.ka === k ? q.kb : q.ka]), [e, e.ka], ...pra], pts = passos.map(([q, k]) => ({ p: q.ka === k ? q.pa : q.pb, i: q.ka === k ? q.a : q.b, k, e: q }));
    const [u, ku] = passos.at(-1); pts.push({ p: u.ka === ku ? u.pb : u.pa, i: u.ka === ku ? u.b : u.a, k: u.ka === ku ? u.kb : u.ka, e: u });
    r.push({ g: e.g, pts, fecha: pts[0].k === pts.at(-1).k && pts.length > 3, comp: passos.reduce((s, [q]) => s + q.comp, 0) });
  }
  return r;
}

/** Douglas-Peucker: devolve os índices que não podem sair da fila sem ela entortar mais que tol. */
export function essenciais(p, tol) {
  const fica = new Set([0, p.length - 1]), pilha = [[0, p.length - 1]];
  while (pilha.length) {
    const [a, b] = pilha.pop();
    if (b - a < 2) continue;
    const d = menos(p[b], p[a]), L = pto(d, d);
    let m = -1, dm = tol;
    for (let i = a + 1; i < b; i++) { const q = menos(p[i], p[a]), t = L < 1e-10 ? 0 : Math.max(0, Math.min(1, pto(q, d) / L)), e = Math.hypot(...menos(q, d.map((v) => v * t))); if (e > dm) { dm = e; m = i; } }
    if (m > 0) { fica.add(m); pilha.push([a, m], [m, b]); }
  }
  return [...fica].sort((a, b) => a - b);
}

/** Vizinho mais perto numa grade, pra saber o que tem do outro lado da borda. */
export function vizinhanca(pontos, G) {
  const grade = new Map(), ch = (p) => `${Math.floor(p[0] / G)},${Math.floor(p[1] / G)},${Math.floor(p[2] / G)}`;
  for (const q of pontos) { const c = ch(q.p), l = grade.get(c); if (l) l.push(q); else grade.set(c, [q]); }
  return (p, serve) => {
    let m = null, dm = G;
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const q of grade.get(`${Math.floor(p[0] / G) + x},${Math.floor(p[1] / G) + y},${Math.floor(p[2] / G) + z}`) ?? []) { const d = Math.hypot(...menos(q.p, p)); if (d < dm && serve(q, d)) { dm = d; m = q; } }
    return m && { q: m, d: dm };
  };
}

const chaveDe = (m) => (i) => `${Math.round(m.pos[i * 3] * Q)},${Math.round(m.pos[i * 3 + 1] * Q)},${Math.round(m.pos[i * 3 + 2] * Q)}`;

/** Carro moderno vem com a lataria inteiriça e a porta riscada em V, 2 mm de fundura. Acha o fundo do risco, tampa e devolve a linha. */
function taparSulcos(m, lata, ver) {
  const P = (i) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]], N = (i) => [m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]], ch = chaveDe(m), ar = new Map(), donos = new Map();
  for (let i = 0; i < m.cl.length; i++) if (lata(m.cl[i]) >= 0) { const k = ch(i), l = donos.get(k); if (l) l.push(i); else donos.set(k, [i]); }
  for (let t = 0; t < m.idx.length; t += 3) {
    if (lata(m.cl[m.idx[t]]) < 0) continue;
    const v = [m.idx[t], m.idx[t + 1], m.idx[t + 2]], c = v.map(ch);
    for (let k = 0; k < 3; k++) { const q = (k + 1) % 3; if (c[k] === c[q]) continue; const e = c[k] < c[q] ? `${c[k]}|${c[q]}` : `${c[q]}|${c[k]}`, r = { a: v[k], b: v[q], c: v[(k + 2) % 3], ka: c[k], kb: c[q], t: t / 3 }, l = ar.get(e); if (l) l.push(r); else ar.set(e, [r]); }
  }
  const l = [], sobe = new Map(), crista = new Set();
  for (const par of ar.values()) {
    if (par.length !== 2) continue;
    const [r, s] = par, a = P(r.a), b = P(r.b), d = norma(menos(b, a)), alt = (X) => { const q = menos(X, a); return soma(q, d, -pto(q, d)); }, u = alt(P(r.c)), w = alt(P(s.c)), lu = Math.hypot(...u), lw = Math.hypot(...w);
    if (Math.min(lu, lw) > 0.008 || Math.min(lu, lw) < 2e-4 || pto(u, w) / (lu * lw) < -0.77 || (ver && ver[r.t] + ver[s.t] < 1)) continue;
    const n = norma(soma(soma(norma(u), norma(w)), soma(N(r.c), N(s.c)), 0.5)), fundo = Math.max(0, Math.min(lu > 0.012 ? 1 : pto(u, n), lw > 0.012 ? 1 : pto(w, n)));
    if (pto(n, soma(N(r.a), N(s.a))) < 0 || fundo < 4e-4 || fundo > 0.03) continue;
    l.push({ g: 0, a: r.a, b: r.b, ka: r.ka, kb: r.kb, pa: a, pb: b, d, nor: n, comp: Math.hypot(...menos(b, a)), fundo });
    for (const k of [r.ka, r.kb]) { const o = sobe.get(k) ?? [0, 0, 0, 0]; for (let e = 0; e < 3; e++) o[e] += n[e] * fundo; o[3]++; sobe.set(k, o); }
    crista.add(ch(r.c)); crista.add(ch(s.c));
  }
  const linhas = filas(l).filter((f) => f.comp > 0.07).map((f) => ({ fecha: f.fecha, pts: f.pts.map((q) => ({ p: soma(q.p, q.e.nor, q.e.fundo), n: q.e.nor })) }));
  for (const [k, o] of sobe) for (const i of donos.get(k) ?? []) for (let e = 0; e < 3; e++) m.pos[i * 3 + e] += o[e] / o[3];
  // chapa tapada tem que brilhar junto com a vizinha: a normal do risco sai e entra a do painel
  const mexe = new Set([...sobe.keys(), ...crista].flatMap((k) => donos.get(k) ?? [])), novo = new Map(), lugar = (i) => `${Math.round(m.pos[i * 3] * Q)},${Math.round(m.pos[i * 3 + 1] * Q)},${Math.round(m.pos[i * 3 + 2] * Q)}`;
  for (let t = 0; t < m.idx.length; t += 3) {
    const v = [m.idx[t], m.idx[t + 1], m.idx[t + 2]];
    if (!v.some((i) => mexe.has(i))) continue;
    const g = vet(menos(P(v[1]), P(v[0])), menos(P(v[2]), P(v[0]))), s = pto(g, soma(soma(N(v[0]), N(v[1])), N(v[2]))) < 0 ? -1 : 1;
    for (const i of v) if (mexe.has(i)) { const k = lugar(i), o = novo.get(k); if (o) for (let e = 0; e < 3; e++) o[e] += g[e] * s; else novo.set(k, g.map((q) => q * s)); }
  }
  for (const i of mexe) { const o = novo.get(lugar(i)); if (o) { const n = norma(o); for (let e = 0; e < 3; e++) m.nor[i * 3 + e] = n[e]; } }
  return linhas;
}

/** Fresta de verdade sempre acaba em algum lugar: outra fresta, janela, caixa de roda. Risco boiando no meio da chapa é vinco que o modelista esqueceu de soldar. */
function ligadas(linhas, l) {
  const anda = (f) => f.pts.flatMap((q, i) => {
    if (!i) return [{ p: q.p, f }];
    const a = f.pts[i - 1].p, d = menos(q.p, a), n = Math.max(1, Math.ceil(Math.hypot(...d) / 0.012));
    return Array.from({ length: n }, (_, k) => ({ p: soma(a, d, (k + 1) / n), f }));
  });
  const beira = filas(l.filter((e) => !e.par)).filter((f) => f.comp > 0.3).flatMap(anda), comp = (f) => f.pts.reduce((s, q, i) => s + (i ? Math.hypot(...menos(q.p, f.pts[i - 1].p)) : 0), 0);
  let fica = linhas;
  for (let volta = 0; volta < 3; volta++) {
    const perto = vizinhanca([...beira, ...fica.flatMap(anda)], 0.03);
    fica = fica.filter((f) => { const n = [f.pts[0], f.pts.at(-1)].filter((q) => perto(q.p, (o) => o.f !== f)).length, c = comp(f); return f.fecha ? c > 0.15 : n > 1 || (n && c > 0.45) || c > 0.9; });
  }
  return fica;
}

/** Beirada que morre em cima da chapa vizinha em vez de encontrar a beirada dela. Só vale pra ligar dois trechos já casados: sozinha, metade é remendo de modelista. */
function encostada(m, lata, l) {
  const G = 0.007, cel = (p) => p.map((v) => Math.floor(v / G)), sonda = (e) => soma(soma(e.pa, menos(e.pb, e.pa), 0.5), e.fora, 0.006), quer = new Map(), P = (i) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]];
  for (const e of l) if (!e.par) { const c = cel(sonda(e)); for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) quer.set(`${c[0] + x},${c[1] + y},${c[2] + z}`, []); }
  for (let t = 0; t < m.idx.length; t += 3) {
    if (lata(m.cl[m.idx[t]]) < 0) continue;
    const [a, b, c] = [P(m.idx[t]), P(m.idx[t + 1]), P(m.idx[t + 2])], u = menos(b, a), v = menos(c, a), n = Math.ceil(Math.max(Math.hypot(...u), Math.hypot(...v), Math.hypot(...menos(c, b))) / 0.006), N = norma([0, 1, 2].map((e) => m.nor[m.idx[t] * 3 + e] + m.nor[m.idx[t + 1] * 3 + e] + m.nor[m.idx[t + 2] * 3 + e]));
    if (n > 400) continue;
    for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) { const p = soma(soma(a, u, i / n), v, j / n); quer.get(cel(p).join())?.push([p, N]); }
  }
  return (e) => { const s = sonda(e); const c = cel(s); for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) if (quer.get(`${c[0] + x},${c[1] + y},${c[2] + z}`)?.some(([p, n]) => Math.hypot(...menos(p, s)) < 0.0065 && pto(n, e.nor) > 0.5)) return true; return false; };
}

/** Contorno que falha no meio e volta logo adiante não acabou: foi o modelista que deixou um buraco. Preenche o vão com a média das pontas. */
function completar(l, que, vao, vale = () => false) {
  for (const f of filas(l)) {
    const e = f.pts.slice(0, -1).map((q) => q.e), n = e.length;
    if (n < 3 || !e.some((q) => q[que])) continue;
    const ini = e.findIndex((q) => q[que]);
    for (let i = ini, fim = ini + (f.fecha ? n : n - ini); i < fim; i++) {
      if (!e[i % n][que]) continue;
      let j = i + 1, comp = 0;
      while (j < i + n && (f.fecha || j < n) && !e[j % n][que]) { comp += e[j % n].comp; j++; }
      if (j === i + 1 || j >= i + n || (!f.fecha && j >= n) || (comp > vao && !Array.from({ length: j - i - 1 }, (_, k) => e[(i + 1 + k) % n]).every(vale))) continue;
      const a = e[i % n][que], b = e[j % n][que];
      for (let k = i + 1; k < j; k++) { const u = (k - i) / (j - i); e[k % n][que] = Object.fromEntries(Object.keys(a).map((c) => [c, a[c].map((v, q) => v + (b[c][q] - v) * u)])); }
      i = j - 1;
    }
  }
}

/** Porta que é peça solta: junta as duas beiradas no meio da fresta. */
function fecharFrestas(m, l, lata) {
  const VAO = 0.022, pts = [];
  for (const e of l) for (let i = 0, n = Math.max(1, Math.ceil(e.comp / 0.003)); i <= n; i++) pts.push({ p: soma(e.pa, menos(e.pb, e.pa), i / n), e });
  const perto = vizinhanca(pts, VAO);
  for (const e of l) {
    const M = soma(e.pa, menos(e.pb, e.pa), 0.5), toca = (q) => q.ka === e.ka || q.kb === e.kb || q.ka === e.kb || q.kb === e.ka;
    const r = perto(M, (q, d) => q.e !== e && !toca(q.e) && Math.abs(pto(q.e.d, e.d)) > 0.7 && (d < 8e-4 || (pto(menos(q.p, M), e.fora) > d * (d > 0.012 ? 0.7 : 0.35) && pto(q.e.fora, e.fora) < (d > 0.012 ? -0.6 : 0.3))));
    if (r) e.par = { v: menos(r.q.p, M).map((v) => v / 2), n: norma(soma(e.nor, r.q.e.nor)) };
  }
  completar(l, 'par', 0.35, encostada(m, lata, l));
  const linhas = [], feito = new Map(), G = 0.004, cel = (p) => p.map((v) => Math.floor(v / G)), ja = (p, id) => { const c = cel(p); for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) { const q = feito.get(`${c[0] + x},${c[1] + y},${c[2] + z}`); if (q !== undefined && q !== id) return true; } return false; };
  for (const [id, f] of filas(l.filter((e) => e.par)).sort((a, b) => b.comp - a.comp).entries()) {
    const n = f.pts.length, meio = f.pts.map((q, i) => { const e = [f.pts[i - 1]?.e, q.e].filter(Boolean), v = e.reduce((s, o) => soma(s, o.par.v), [0, 0, 0]).map((c) => c / e.length); return { p: soma(q.p, v), n: norma(e.reduce((s, o) => soma(s, o.par.n), [0, 0, 0])) }; });
    let atual = [];
    const solta = () => { if (atual.length > 1 && atual.reduce((s, q, i) => s + (i ? Math.hypot(...menos(q.p, atual[i - 1].p)) : 0), 0) > 0.05) linhas.push({ pts: atual, fecha: atual.length === n && f.fecha }); atual = []; };
    for (const q of meio) if (ja(q.p, id)) solta(); else atual.push(q);
    solta();
    for (let i = 1; i < n; i++) for (let k = 0, c = Math.max(1, Math.ceil(Math.hypot(...menos(meio[i].p, meio[i - 1].p)) / 0.003)); k <= c; k++) { const h = cel(soma(meio[i - 1].p, menos(meio[i].p, meio[i - 1].p), k / c)).join(); if (!feito.has(h)) feito.set(h, id); }
  }
  return linhas;
}

/**
 * Prepara a lataria pra dieta. Devolve as linhas de fresta, as borrachas de vidro e o que o enxugador não pode tirar do lugar (1 = só de perto, 2 = na rua tb).
 * Mexe na malha: tampa risco, cola beirada com beirada.
 */
export function costurar(m, C, ver) {
  const lata = (c) => (c === C.pintura || c === C.pintura2 ? 0 : -1), ch = chaveDe(m), linhas = taparSulcos(m, lata, ver), l = bordas(m, lata, ver), solta = fecharFrestas(m, l, lata);
  linhas.push(...solta);
  const vale = ligadas(linhas, l);
  const donos = new Map(), por = (k, i) => { const q = donos.get(k); if (q) q.push(i); else donos.set(k, [i]); };
  for (let i = 0; i < m.cl.length; i++) por(`${lata(m.cl[i])}|${ch(i)}`, i);
  const trava = new Uint8Array(m.cl.length), segura = (g, k, v) => { for (const i of donos.get(`${g}|${k}`) ?? []) trava[i] = Math.max(trava[i], v); };
  // cada canto da fresta puxa a beirada mais próxima de cada lado
  const beira = new Map();
  for (const e of l) if (e.par) for (const [k, p] of [[e.ka, e.pa], [e.kb, e.pb]]) if (!beira.has(k)) beira.set(k, { p, k, fora: e.fora });
  const acha = vizinhanca([...beira.values()], 0.012), cantos = [];
  for (const f of solta) { const p = f.pts.map((q) => q.p), grosso = new Set(essenciais(p, TOL[1])); for (const i of essenciais(p, TOL[0])) cantos.push([f, i, grosso.has(i) ? 2 : 1]); }
  const usado = new Set();
  for (const [f, i, v] of cantos) {
    const c = f.pts[i], t = norma(menos(f.pts[Math.min(i + 1, f.pts.length - 1)].p, f.pts[Math.max(i - 1, 0)].p)), s = vet(c.n, t);
    for (const lado of [1, -1]) {
      const r = acha(c.p, (q) => !usado.has(q.k) && pto(q.fora, s) * lado < 0);
      if (!r) continue;
      usado.add(r.q.k);
      for (const j of donos.get(`0|${r.q.k}`) ?? []) for (let e = 0; e < 3; e++) m.pos[j * 3 + e] = c.p[e];
      segura(0, r.q.k, v);
    }
  }
  // o resto das bordas (arco de roda, vão de janela, pé da porta) só não pode perder o desenho
  const vidro = (c) => (c === C.vidro ? 0 : -1), lv = bordas(m, vidro, ver);
  for (const [lista, g] of [[l.filter((e) => !e.par), 0], [lv, -1]]) for (const f of filas(lista)) if (f.comp > 0.1) { const p = f.pts.map((q) => q.p); for (const [k, tol] of [0.002, 0.005].entries()) for (const i of essenciais(p, tol)) segura(g, f.pts[i].k, k + 1); }
  return { linhas: vale, borrachas: borrachas(m, C, l, lv), trava };
}

/** Vidro que encosta direto na tinta pede borracha: sai da beirada da lata e sobe um dedo no vidro. */
function borrachas(m, C, l, lv) {
  const pts = [], P = (i) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]];
  for (const e of lv) for (let i = 0, n = Math.max(1, Math.ceil(e.comp / 0.006)); i <= n; i++) pts.push({ p: soma(e.pa, menos(e.pb, e.pa), i / n), e, vidro: true });
  for (let t = 0; t < m.idx.length; t += 3) if (m.cl[m.idx[t]] === C.preto) for (let k = 0; k < 3; k++) { const a = P(m.idx[t + k]), b = P(m.idx[t + ((k + 1) % 3)]), n = Math.min(60, Math.max(1, Math.ceil(Math.hypot(...menos(b, a)) / 0.008))); for (let i = 0; i <= n; i++) pts.push({ p: soma(a, menos(b, a), i / n) }); }
  const perto = vizinhanca(pts, 0.03), r = [];
  for (const e of l) {
    if (e.par) continue;
    const M = soma(e.pa, menos(e.pb, e.pa), 0.5), q = perto(M, () => true);
    if (q?.q.vidro) e.vidro = { fora: q.q.e.fora, n: q.q.e.nor, d: menos(q.q.p, M) };
  }
  completar(l.filter((e) => !e.par), 'vidro', 0.2);
  const feito = new Set(), G = 0.012, cel = (p, x = 0, y = 0, z = 0) => `${Math.floor(p[0] / G) + x},${Math.floor(p[1] / G) + y},${Math.floor(p[2] / G) + z}`;
  for (const f of filas(l.filter((e) => e.vidro)).sort((a, b) => b.comp - a.comp)) {
    if (f.comp < 0.12) continue;
    // moldura de porta por cima de batente: duas beiradas no msm vidro. a comprida ganha
    if (f.pts.filter((q) => { for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) if (feito.has(cel(q.p, x, y, z))) return true; return false; }).length > f.pts.length * 0.4) continue;
    for (let i = 1; i < f.pts.length; i++) for (let k = 0, n = Math.ceil(f.pts[i - 1].e.comp / 0.01) + 1; k <= n; k++) feito.add(cel(soma(f.pts[i - 1].p, menos(f.pts[i].p, f.pts[i - 1].p), k / n)));
    r.push({ fecha: f.fecha, pts: f.pts.map((q, i) => { const e = [f.pts[i - 1]?.e, q.e].filter(Boolean), md = (g) => e.reduce((s, o) => soma(s, g(o)), [0, 0, 0]).map((v) => v / e.length), n = norma(md((o) => (pto(o.vidro.n, o.nor) < 0 ? o.vidro.n.map((v) => -v) : o.vidro.n))), d = md((o) => o.vidro.d); return { p: q.p, n, vai: norma(md((o) => o.vidro.fora).map((v) => -v)), d }; }) });
  }
  return r;
}

/** Tira por cima da lataria. perfil = [[quanto pro lado, altura, inclinação da normal]…], sempre dos dois lados da linha. */
function passar(o, pts, fecha, perfil, mat) {
  const n = pts.length, filaV = pts.map((q, i) => {
    const a = pts[i ? i - 1 : fecha ? n - 2 : 0].p, b = pts[i < n - 1 ? i + 1 : fecha ? 1 : n - 1].p, t = norma(menos(b, a)), s = q.vai ?? norma(vet(q.n, t));
    return perfil.map(([x, y, k]) => o.vert(soma(soma(q.p, s, x), q.n, y + (q.sobe?.(x) ?? 0)), norma(soma(q.n, s, k)), ...mat));
  });
  for (let i = 0; i + 1 < n; i++) for (let k = 0; k + 1 < perfil.length; k++) {
    const [a, b, c, d] = [filaV[i][k], filaV[i][k + 1], filaV[i + 1][k], filaV[i + 1][k + 1]];
    for (const v of [[a, b, c], [b, d, c]]) {
      if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue;
      const P = v.map((j) => o.pos.slice(j * 3, j * 3 + 3)), g = vet(menos(P[1], P[0]), menos(P[2], P[0]));
      o.idx.push(...(pto(g, pts[i].n) < 0 ? [v[0], v[2], v[1]] : v));
    }
  }
}

/** Desenha tudo numa malha à parte. grau 0 = de perto, 1 = na rua */
export function vestirFrestas(o, C, { linhas, borrachas: b }, grau) {
  const tol = TOL[grau], larg = grau ? 0.003 : 0.0024, BREU = [C.fresta, [0.004, 0.004, 0.004], 0.95, 0], BORRACHA = [C.fresta, [0.016, 0.016, 0.017], 0.6, 0];
  const enxuga = (f) => essenciais(f.pts.map((q) => q.p), tol).map((i) => f.pts[i]);
  for (const f of linhas) passar(o, enxuga(f), f.fecha, [[-larg, 0, 0], [larg, 0, 0]], BREU);
  for (const f of b) {
    // na beirada da lata fica no nível dela, no vidro desce até ele
    const pts = enxuga(f).map((q) => { const fundo = pto(q.d, q.n), vao = Math.max(0, pto(q.d, q.vai)); return { ...q, sobe: (x) => (x <= 0 ? 0 : fundo * Math.min(1, x / Math.max(vao, 0.004))) }; });
    passar(o, pts, f.fecha, grau ? [[-0.004, 0.001, -0.5], [0.015, 0.002, 0.5]] : [[-0.004, 0.0005, -0.8], [0.003, 0.004, 0], [0.015, 0.0015, 0.7]], BORRACHA);
  }
}

/** Vidro de carro é uma curva só. Ajusta uma superfície suave em cada folha e a normal vem dela: para-brisa facetado nunca mais. */
export function alisarVidro(m, C) {
  const ch = chaveDe(m), pai = new Map(), raiz = (k) => { while (pai.get(k) !== k) { pai.set(k, pai.get(pai.get(k))); k = pai.get(k); } return k; }, folhas = new Map(), T = [];
  for (let t = 0; t < m.idx.length; t += 3) if (m.cl[m.idx[t]] === C.vidro) { const k = [0, 1, 2].map((e) => ch(m.idx[t + e])); for (const q of k) if (!pai.has(q)) pai.set(q, q); pai.set(raiz(k[1]), raiz(k[0])); pai.set(raiz(k[2]), raiz(k[0])); T.push([t, k[0]]); }
  for (const [t, k] of T) { const r = raiz(k), l = folhas.get(r); if (l) l.push(t); else folhas.set(r, [t]); }
  let feitas = 0;
  for (const l of folhas.values()) {
    const V = [...new Set(l.flatMap((t) => [m.idx[t], m.idx[t + 1], m.idx[t + 2]]))], P = V.map((i) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]]);
    if (V.length < 6) continue;
    // normal média pesada pela área: serve de eixo pra folha virar um gráfico de duas variáveis
    let N = [0, 0, 0];
    for (const t of l) { const [a, b, c] = [0, 1, 2].map((e) => m.pos.slice(m.idx[t + e] * 3, m.idx[t + e] * 3 + 3)), g = vet(menos(b, a), menos(c, a)), v = m.nor.slice(m.idx[t] * 3, m.idx[t] * 3 + 3); N = soma(N, g, pto(g, v) < 0 ? -1 : 1); }
    if (Math.hypot(...N) < 0.02) continue;
    N = norma(N);
    const U = norma(vet(Math.abs(N[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], N)), W = vet(N, U), c = P.reduce((s, p) => soma(s, p), [0, 0, 0]).map((v) => v / P.length), q = P.map((p) => { const d = menos(p, c); return [pto(d, U), pto(d, W), pto(d, N)]; }), R = Math.max(...q.map((e) => Math.max(Math.abs(e[0]), Math.abs(e[1]))));
    if (R < 0.07) continue;
    const base = (x, y) => [1, x, y, x * x, x * y, y * y, x * x * x, x * x * y, x * y * y, y * y * y], K = 10, A = Array.from({ length: K }, () => new Float64Array(K + 1));
    for (const [x, y, z] of q) { const f = base(x / R, y / R); for (let i = 0; i < K; i++) { for (let j = 0; j < K; j++) A[i][j] += f[i] * f[j]; A[i][K] += (f[i] * z) / R; } }
    for (let i = 0; i < K; i++) A[i][i] += i > 5 ? 0.02 * V.length : i > 2 ? 0.001 * V.length : 1e-6;
    for (let i = 0; i < K; i++) { let p = i; for (let j = i + 1; j < K; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j; [A[i], A[p]] = [A[p], A[i]]; for (let j = 0; j < K; j++) if (j !== i) { const f = A[j][i] / A[i][i]; for (let k = i; k <= K; k++) A[j][k] -= f * A[i][k]; } }
    const k = A.map((l, i) => l[K] / l[i]), erro = Math.sqrt(q.reduce((s, [x, y, z]) => s + (base(x / R, y / R).reduce((a, f, i) => a + f * k[i], 0) * R - z) ** 2, 0) / q.length);
    if (process.env.VIDROS) console.log('  vidro', V.length, 'vértices', `${(R * 200).toFixed(0)} cm`, `erro ${(erro * 1000).toFixed(1)} mm`, c.map((v) => v.toFixed(2)).join(' '));
    if (erro > 0.012) continue;
    feitas++;
    q.forEach(([X, Y], j) => {
      const x = X / R, y = Y / R, gx = k[1] + 2 * k[3] * x + k[4] * y + 3 * k[6] * x * x + 2 * k[7] * x * y + k[8] * y * y, gy = k[2] + k[4] * x + 2 * k[5] * y + k[7] * x * x + 2 * k[8] * x * y + 3 * k[9] * y * y, n = norma(soma(soma(N, U, -gx), W, -gy)), i = V[j], s = pto(n, m.nor.slice(i * 3, i * 3 + 3)) < 0 ? -1 : 1;
      for (let e = 0; e < 3; e++) m.nor[i * 3 + e] = n[e] * s;
    });
  }
  return feitas;
}
// RNCWEB
