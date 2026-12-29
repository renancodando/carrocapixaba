// Lataria afunda onde bateu e dobra em vinco. Serve pro vértice (quanto andou) e pro pixel (pra onde a chapa virou). RNCWEB
uniform vec4 uAmasso[6]; // onde, no espaço do carro, e a fundura em metros
uniform vec4 uAmassoD[6]; // pra que lado empurrou, com comprimento 1 + meia altura da parte reta, e a meia largura dela
/** Quanto da mossa chega em p. d volta pesado, pronto pra virar gradiente. A conta é gêmea da cedido() da física: mudou aqui, muda lá. */
float mossa(int i, vec3 p, out vec3 n, out vec3 d) {
  float a = length(uAmassoD[i].xyz), f = uAmasso[i].w;
  n = uAmassoD[i].xyz / a;
  vec3 r = p - uAmasso[i].xyz, t = normalize(vec3(n.z + 1e-4, 0, -n.x));
  float q = dot(r, n);
  r -= n * q;
  r -= t * clamp(dot(r, t), -uAmassoD[i].w, uAmassoD[i].w);
  r.y -= clamp(r.y, 1. - a, a - 1.);
  q = max(q, 0.);
  // mossa funda dobra um pedaço mais comprido do carro. com alcance fixo o bico virava do avesso
  float k = min(6., 1.1 / (f * f));
  d = r * 6. + n * q * k;
  return exp(-6. * dot(r, r) - k * q * q);
}
vec3 amassado(vec3 p, vec3 n, out vec3 torto) {
  vec3 anda = vec3(0), g = vec3(0);
  for (int i = 0; i < 6; i++) {
    float f = uAmasso[i].w;
    if (f < .001) continue;
    vec3 m, d, a = vec3(3, 9.5, 4), b = vec3(8.5, 2, 9), c = vec3(5, 3, 11), k = vec3(4, 13, -6);
    // duas famílias de vinco, tortas de propósito: retinha virava colcha de matelassê
    float e = mossa(i, p, m, d), dobra = min(f, .17), x = dot(p, a) + .9 * sin(dot(p, c)), y = dot(p, b) + .8 * sin(dot(p, k)), q = .15 - .4 * abs(sin(x)) - .28 * abs(sin(y));
    anda += m * e * (f + dobra * e * q);
    vec3 dq = -.4 * cos(x) * sign(sin(x)) * (a + .9 * c * cos(dot(p, c))) - .28 * cos(y) * sign(sin(y)) * (b + .8 * k * cos(dot(p, k)));
    g += dot(m, n) * (dobra * e * e * dq - 2. * d * e * (f + 2. * dobra * e * q));
    // chapa espremida não some, sobe: capô faz barraca, para-lama vira sanfona. quem tá de frente pra pancada só vai pra trás
    float alto = .3 * f * smoothstep(.04, .16, f) * (1. - abs(dot(m, n)));
    if (alto < .002) continue;
    float w = 4. * e * (1. - e), s = dot(p - uAmasso[i].xyz, m) * 9.5 + 1.25 * sin(dot(p, c) * 1.3), gomo = 1. - abs(sin(s)), y2 = 1. - .55 * abs(sin(y)), forma = .3 + .7 * gomo * y2;
    anda += n * alto * w * forma;
    g += alto * (forma * 8. * (2. * e - 1.) * e * d + w * .7 * (gomo * -.55 * cos(y) * sign(sin(y)) * (b + .8 * k * cos(dot(p, k))) - y2 * cos(s) * sign(sin(s)) * (m * 9.5 + 1.625 * c * cos(dot(p, c) * 1.3))));
  }
  g -= n * dot(g, n);
  torto = g / (1. + length(g) * .6);
  return anda;
}
