// Clima e mar ao vivo: Open-Meteo primeiro, MET Norway de reserva, depois o último guardado e, sem nada disso, uma estimativa honesta.
import { RAD, aproximar, limitar, saturar, sorteador } from '../base/matematica.js';
import { diasJ2000 } from './astros.js';

const CHAVE = 'fuga028.clima';
const VALIDADE = 12 * 60000;

/** Constantes harmônicas de Vitória, ajustadas em 92 dias de nível do mar horário: [°/h, amplitude (m), fase (°)] com t em horas Unix. */
const MARE = [
  [28.9841042, 0.4389, -6.69], [30, 0.2244, 171.35], [28.4397295, 0.0664, -97.23], [15.0410686, 0.0547, -166.04],
  [13.9430356, 0.1017, -16.56], [30.0821373, 0.0778, -47.3], [13.3986609, 0.0271, -139.29],
];
export function mareHarmonica(ms) {
  const h = ms / 3600000;
  return MARE.reduce((z, [v, a, f]) => z + a * Math.cos(((v * h) % 360 - f) * RAD), 0.06);
}
export function mareSubindo(ms) { return mareHarmonica(ms + 600000) > mareHarmonica(ms); }

/** Sem internet: estação do ano, hora do dia e um sorteio fixo por dia. Verão capixaba é sol de rachar com pancada no fim da tarde. */
export function estimar(ms, lat) {
  const d = Math.floor(ms / 86400000), s = sorteador(d * 7919 + Math.round(lat * 10)), hora = ((ms / 3600000 - 3) % 24 + 24) % 24;
  const verao = 0.5 + 0.5 * Math.cos(((diasJ2000(ms) - 20) / 365.25) * 2 * Math.PI);
  const humor = s(), tarde = Math.exp(-(((hora - 16) / 3) ** 2));
  const chove = s() < 0.12 + 0.2 * verao && Math.abs(hora - (13 + s() * 8)) < 1.6;
  const temp = 21.5 + 4.5 * verao + 3.6 * Math.cos(((hora - 14) / 24) * 2 * Math.PI) - (chove ? 2.5 : 0);
  return {
    temp, umid: limitar(92 - (temp - 18) * 3, 48, 96), chuva: chove ? 0.6 + 5 * s() * verao : 0, codigo: chove ? 61 : 1,
    baixa: chove ? 0.85 : saturar(humor * 0.7 + tarde * 0.2 * verao), media: chove ? 0.6 : saturar(s() * 0.6 - 0.15), alta: saturar(s() * 0.9 - 0.2),
    pressao: 1013 + 4 * (1 - verao), vento: 2.5 + 3.5 * Math.max(0, Math.sin(((hora - 8) / 14) * Math.PI)), rajada: 8, direcao: 60 + 60 * s(),
    visib: chove ? 7000 : 24000, chuvaAntes: 0,
    onda: 0.8 + 0.6 * s(), ondaDir: 80 + 40 * s(), ondaT: 6 + 4 * s(), ondulacao: 0.6, ondulacaoT: 9, ondulacaoDir: 110, agua: 22 + 4 * verao, mare: null,
    fonte: 'estimado', quando: ms,
  };
}

const pega = async (url, ms = 9000) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`clima ${r.status}`);
  return r.json();
};

async function openMeteo(lat, lon) {
  const c = 'temperature_2m,relative_humidity_2m,precipitation,weather_code,cloud_cover_low,cloud_cover_mid,cloud_cover_high,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility';
  const j = await pega(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=${c}&hourly=precipitation&past_hours=6&forecast_hours=1&wind_speed_unit=ms&timezone=UTC`);
  const a = j.current;
  return {
    temp: a.temperature_2m, umid: a.relative_humidity_2m, chuva: a.precipitation * (3600 / (a.interval || 900)), codigo: a.weather_code,
    baixa: a.cloud_cover_low / 100, media: a.cloud_cover_mid / 100, alta: a.cloud_cover_high / 100, pressao: a.pressure_msl,
    vento: a.wind_speed_10m, rajada: a.wind_gusts_10m, direcao: a.wind_direction_10m, visib: a.visibility ?? 24000,
    chuvaAntes: (j.hourly?.precipitation ?? []).reduce((s, v, i, l) => s + (v || 0) * Math.exp((i - l.length) / 1.6), 0), fonte: 'Open-Meteo',
  };
}

const SIMBOLO = [[/thunder/, 95], [/heavyrain/, 65], [/lightrain/, 61], [/rain|sleet/, 63], [/fog/, 45], [/^cloudy/, 3], [/partly/, 2], [/fair/, 1], [/clear/, 0]];
async function metNorway(lat, lon) {
  const j = await pega(`https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=${lat}&lon=${lon}`);
  const l = j.properties.timeseries, ag = Date.now();
  const t = l.reduce((m, x) => (Math.abs(Date.parse(x.time) - ag) < Math.abs(Date.parse(m.time) - ag) ? x : m), l[0]);
  const d = t.data.instant.details, h = t.data.next_1_hours ?? t.data.next_6_hours ?? { summary: { symbol_code: 'fair' }, details: {} };
  const nev = (d.fog_area_fraction ?? 0) / 100, chuva = h.details.precipitation_amount ?? 0;
  return {
    temp: d.air_temperature, umid: d.relative_humidity, chuva, codigo: SIMBOLO.find(([r]) => r.test(h.summary.symbol_code))?.[1] ?? 1,
    baixa: d.cloud_area_fraction_low / 100, media: d.cloud_area_fraction_medium / 100, alta: d.cloud_area_fraction_high / 100, pressao: d.air_pressure_at_sea_level,
    vento: d.wind_speed, rajada: d.wind_speed_of_gust ?? d.wind_speed * 1.5, direcao: d.wind_from_direction,
    visib: nev > 0.05 ? 6000 * (1 - nev) + 250 : 24000 - 2500 * Math.min(chuva, 7), chuvaAntes: chuva * 0.7, fonte: 'MET Norway',
  };
}

async function marinha(lat, lon) {
  // o ponto tem que cair na água, senão a API devolve null. uns 9 km pra dentro do mar resolve
  const j = await pega(`https://marine-api.open-meteo.com/v1/marine?latitude=${(lat - 0.03).toFixed(3)}&longitude=${(lon + 0.09).toFixed(3)}&current=wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_period,swell_wave_direction,sea_level_height_msl,sea_surface_temperature&timezone=UTC`);
  const a = j.current;
  if (a.wave_height == null) throw new Error('mar sem dado');
  return {
    onda: a.wave_height, ondaDir: a.wave_direction, ondaT: a.wave_period, ondulacao: a.swell_wave_height ?? a.wave_height * 0.6, ondulacaoT: a.swell_wave_period ?? 8,
    ondulacaoDir: a.swell_wave_direction ?? a.wave_direction, agua: a.sea_surface_temperature, mare: a.sea_level_height_msl == null ? null : a.sea_level_height_msl - mareHarmonica(Date.now()),
  };
}

const DESCRICAO = { 0: 'céu limpo', 1: 'quase limpo', 2: 'parcialmente nublado', 3: 'nublado', 45: 'neblina', 48: 'neblina', 51: 'garoa', 53: 'garoa', 55: 'garoa forte', 61: 'chuva fraca', 63: 'chuva', 65: 'chuva forte', 80: 'pancada fraca', 81: 'pancada de chuva', 82: 'pancada forte', 95: 'trovoada', 96: 'trovoada com granizo', 99: 'trovoada com granizo' };
export const descrever = (c) => (c.chuva < 0.05 && c.codigo > 48 && c.codigo < 90 ? 'chuva por perto' : DESCRICAO[c.codigo] ?? 'tempo variável');

const NUM = ['temp', 'umid', 'chuva', 'baixa', 'media', 'alta', 'pressao', 'vento', 'rajada', 'visib', 'onda', 'ondaT', 'ondulacao', 'ondulacaoT', 'agua', 'mare'];
const ANG = ['direcao', 'ondaDir', 'ondulacaoDir'];

export class Clima {
  constructor(ms, lat, lon) {
    this.pos = [lat, lon];
    this.alvo = estimar(ms, lat);
    this.manual = null;
    this.proxima = 0;
    this.raio = 0;
    this.relampago = { forca: 0, rumo: 0, semente: 0, dist: 3000, volta: 0, espera: 0, chao: true };
    this.trovoes = [];
    try {
      const g = JSON.parse(localStorage.getItem(CHAVE));
      if (g && ms - g.quando < 6 * 3600000) this.alvo = { ...this.alvo, ...g, fonte: `${g.fonte} (guardado)` };
    } catch { /* navegador em modo anônimo reclama do localStorage; vida que segue */ }
    this.v = { ...this.alvo, mare: 0 };
    this.molhado = saturar((this.alvo.chuvaAntes + this.alvo.chuva) / 0.8);
    this.poca = saturar((this.alvo.chuvaAntes + this.alvo.chuva - 0.6) / 2.5);
    this.oleo = Math.exp(-(this.alvo.chuvaAntes + this.alvo.chuva) / 0.9);
    this.primeira = true;
  }

  async buscar(lat, lon) {
    const [la, lo] = [lat.toFixed(2), lon.toFixed(2)];
    const [ar, mar] = await Promise.allSettled([openMeteo(la, lo).catch(() => metNorway(la, lo)), marinha(+la, +lo)]);
    if (ar.status === 'rejected' && mar.status === 'rejected') return false;
    const base = ar.status === 'fulfilled' ? ar.value : { ...estimar(Date.now(), lat), fonte: 'estimado' };
    this.alvo = { ...this.alvo, ...base, ...(mar.value ?? {}), quando: Date.now() };
    if (this.primeira) {
      this.primeira = false;
      Object.assign(this.v, this.alvo, { mare: this.alvo.mare ?? 0 });
      this.molhado = saturar((this.alvo.chuvaAntes + this.alvo.chuva) / 0.8);
      this.poca = saturar((this.alvo.chuvaAntes + this.alvo.chuva - 0.6) / 2.5);
      this.oleo = Math.exp(-(this.alvo.chuvaAntes + this.alvo.chuva) / 0.9);
    }
    try { localStorage.setItem(CHAVE, JSON.stringify(this.alvo)); } catch { /* idem */ }
    return ar.status === 'fulfilled';
  }

  /** Vai atrás do boletim e marca a próxima. Falhou, tenta de novo em um minuto e meio. */
  async atualizar(ms, lat, lon) {
    this.proxima = ms + VALIDADE;
    this.pos = [lat, lon];
    const ok = await this.buscar(lat, lon);
    if (!ok) this.proxima = Date.now() + 90000;
    return ok;
  }

  /** Chamado todo quadro. Busca sozinho a cada 12 min ou qdo o jogador andou uns 15 km. */
  quadro(dt, ms, lat, lon, elSol) {
    const longe = Math.hypot(lat - this.pos[0], lon - this.pos[1]) > 0.14;
    if (ms > this.proxima || longe) this.atualizar(ms, lat, lon);
    const a = this.manual ? { ...this.alvo, ...this.manual } : this.alvo, v = this.v, k = this.manual ? 0.6 : 0.05;
    for (const c of NUM) v[c] = aproximar(v[c] ?? 0, a[c] ?? 0, k, dt);
    for (const c of ANG) v[c] = (v[c] + (((a[c] - v[c] + 540) % 360) - 180) * (1 - Math.exp(-k * dt)) + 360) % 360;
    v.codigo = a.codigo;
    v.fonte = this.manual ? 'escolhido por você' : a.fonte;
    // molhar é rápido, secar depende de sol e vento. asfalto preto no meio-dia seca em minutos
    const sobe = v.chuva * 0.02, seca = (0.0006 + 0.0032 * saturar(elSol / 50) * (1 - 0.7 * v.baixa) + 0.00012 * v.vento) * (v.chuva < 0.05 ? 1 : 0);
    const pressa = this.manual ? 25 : 1;
    this.molhado = saturar(this.molhado + (sobe - seca) * dt * pressa);
    this.poca = saturar(this.poca + (Math.max(0, v.chuva - 0.8) * 0.0035 - seca * 0.45) * dt * pressa);
    // óleo e borracha que a seca juntou sobem com a primeira água. Lavou uns 2 mm, passou
    this.oleo = saturar(this.oleo + (v.chuva > 0.05 ? -(v.chuva / 3600 / 0.9) * this.oleo : 1 / 160000) * dt * pressa);
    this.trovoada(dt, a.codigo >= 95);
    return v;
  }

  /** Quanto a pista tá ensaboada: precisa de óleo juntado e de um tiquinho de água por cima. */
  get sabao() { return this.oleo * saturar(this.molhado * 3); }

  trovoada(dt, ativa) {
    const r = this.relampago;
    this.raio = Math.max(0, this.raio - dt * 6);
    // o mesmo raio repete pelo mesmo caminho, duas ou três vezes. mais que isso vira balada e faz mal pra quem tem fotossensibilidade
    if (r.volta > 0 && (r.espera -= dt) <= 0) { r.volta--; r.espera = 0.1 + Math.random() * 0.2; this.raio = r.forca * (0.45 + Math.random() * 0.4); }
    if (ativa && Math.random() < dt / 14) {
      const dist = 600 + Math.random() ** 0.7 * 9000;
      this.raio = 1.4 - dist / 9600;
      Object.assign(r, { forca: this.raio, rumo: Math.random() * Math.PI * 2, semente: Math.random() * 97, dist, volta: Math.floor(Math.random() * 2.99), espera: 0.12, chao: Math.random() < 0.6 });
      this.trovoes.push({ em: dist / 343, dist });
    }
    this.trovoes.forEach((t) => { t.em -= dt; });
    const estouro = this.trovoes.filter((t) => t.em <= 0);
    this.trovoes = this.trovoes.filter((t) => t.em > 0);
    this.estouro = estouro[0] ?? null;
  }

  nivelMar(ms) { return mareHarmonica(ms) + (this.v.mare ?? 0); }
}

export const CLIMAS = {
  limpo: { baixa: 0.08, media: 0, alta: 0.15, chuva: 0, codigo: 0, visib: 24000 },
  nuvens: { baixa: 0.45, media: 0.25, alta: 0.4, chuva: 0, codigo: 2, visib: 24000 },
  nublado: { baixa: 0.95, media: 0.7, alta: 0.6, chuva: 0, codigo: 3, visib: 18000 },
  chuva: { baixa: 0.96, media: 0.85, alta: 0.7, chuva: 5, codigo: 63, visib: 8000, vento: 7 },
  temporal: { baixa: 1, media: 1, alta: 1, chuva: 22, codigo: 95, visib: 3500, vento: 13, rajada: 22, onda: 2.6 },
  neblina: { baixa: 0.6, media: 0.2, alta: 0.2, chuva: 0, codigo: 45, visib: 420, vento: 1 },
};
// RNCWEB
