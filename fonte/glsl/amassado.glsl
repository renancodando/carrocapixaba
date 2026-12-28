// Lataria afunda onde bateu e dobra em vinco. Serve pro vértice (quanto andou) e pro pixel (pra onde a chapa virou). RNCWEB
uniform vec4 uAmasso[6]; // onde, no espaço do carro, e a fundura em metros
uniform vec3 uAmassoD[6];
vec3 amassado(vec3 p, vec3 n, out vec3 torto) {
  vec3 anda = vec3(0), g = vec3(0);
  for (int i = 0; i < 6; i++) {
    float f = uAmasso[i].w;
    if (f < .001) continue;
    vec3 d = p - uAmasso[i].xyz, a = vec3(3, 9.5, 4), b = vec3(8.5, 2, 9), c = vec3(5, 3, 11), k = vec3(4, 13, -6);
    // duas famílias de vinco, tortas de propósito: retinha virava colcha de matelassê
    float e = exp(-dot(d, d) * 6.), x = dot(p, a) + .9 * sin(dot(p, c)), y = dot(p, b) + .8 * sin(dot(p, k)), q = .15 - .4 * abs(sin(x)) - .28 * abs(sin(y));
    anda += uAmassoD[i] * f * e * (1. + e * q);
    vec3 dq = -.4 * cos(x) * sign(sin(x)) * (a + .9 * c * cos(dot(p, c))) - .28 * cos(y) * sign(sin(y)) * (b + .8 * k * cos(dot(p, k)));
    g += dot(uAmassoD[i], n) * f * (e * e * dq - 12. * d * e * (1. + 2. * e * q));
  }
  g -= n * dot(g, n);
  torto = g / (1. + length(g) * .6);
  return anda;
}
