uniform sampler3D tForma;
uniform sampler3D tFino;
uniform vec4 uNuvA; // base (km), espessura (km), cobertura, extinção (1/km)
uniform vec4 uNuvB; // vento acumulado x,z (km), evolução, tipo (0 lençol, 1 cúmulo gordo)
float gLonge = 0.; // km até a amostra. fiapo menor que um pixel do mapa vira serrilha no horizonte, então ele some com a distância
float remapa(float v, float a, float b) { return clamp((v - a) / max(b - a, 1e-4), 0., 1.); }
float campoNuvem(vec2 xz, float h, bool fino) {
  if (h <= 0. || h >= 1.) return 0.;
  vec2 q = xz + uNuvB.xy;
  float m = textureLod(tForma, vec3(q / 43., .3), 0.).r * .55 + textureLod(tForma, vec3(q / 17. + .31, .7), 0.).g * .45;
  float c = uNuvA.z + (m - .74) * mix(.9, .3, smoothstep(.5, .95, uNuvA.z));
  if (c < .02) return 0.;
  float y = h * uNuvA.y;
  vec4 r = textureLod(tForma, vec3(q / 8.4, y / 2.1 + uNuvB.z), 0.);
  float w0 = r.g * .625 + r.b * .25 + r.a * .125, base = remapa((r.r + 1. - w0) / (2. - w0), .69, .95);
  float topo = mix(.5, 1., clamp(c * 1.3 + (r.g - .5) * .8, 0., 1.));
  float perfil = smoothstep(0., .09, h) * (1. - smoothstep(topo * mix(.55, .32, uNuvB.w), topo, h));
  float d = remapa(base * perfil, 1. - c, 1.34 - c);
  if (fino && d > 0.) {
    vec4 w = textureLod(tFino, vec3(q / 1.13, y / 1.13 + uNuvB.z * 2.), 0.), k = textureLod(tFino, vec3(q / .31 + w.g * .2, y / .31), 0.);
    float e = mix(w.r, .5, smoothstep(14., 40., gLonge)) * .68 + mix(k.r, .5, smoothstep(5., 15., gLonge)) * .32;
    d = remapa(d, mix(1. - e, e, clamp(h * 5., 0., 1.)) * .62 * (1. - d * .8), 1.);
  }
  return d * mix(.1, 1., smoothstep(0., .34, h)); // barriga é bruma, topo é couve-flor. com a msm densidade embaixo ela ficava mordida
}
// distância até uma casca esférica, sem jogar fora a precisão do float32 com o raio da Terra
float casca(float h0, float mu, float h1) {
  float b = (6360. + h0) * mu, c = (h0 - h1) * (12720. + h0 + h1), k = sqrt(max(b * b - c, 0.));
  return b >= 0. ? -c / (b + k) : k - b;
}
float altura(float h0, float mu, float t) { return h0 + t * mu + t * t * (1. - mu * mu) / 12720.; }
// RNCWEB
