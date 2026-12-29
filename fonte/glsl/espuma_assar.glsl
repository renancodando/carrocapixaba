//@fragmento
// renda de espuma, assada uma vez só no carregamento. parede grossa entre bolha grande, parede fina entre bolha miúda, que estoura primeiro.
// r = quem aguenta até o fim, espalhado por igual (cobrir 30% do mar é cortar em 0,7). g = fofo. ba = inclinação do fofo
#incluir ruido
in vec2 vUV;
out vec4 cor;
float liso(vec2 uv, float n, float s) {
  vec2 p = uv * n, c = floor(p), f = p - c;
  f = f * f * (3. - 2. * f);
#define S(x, y) acaso(mod(c + vec2(x, y), n) + s * 17.3)
  return mix(mix(S(0, 0), S(1, 0), f.x), mix(S(0, 1), S(1, 1), f.x), f.y);
}
// x = distância até a parede, com o canto arredondado (bolha não tem quina). y = distância até o meio da bolha
vec2 bolha(vec2 uv, float n, float s) {
  vec2 p = uv * n, c = floor(p), f = p - c;
  float a = 9., b = 9.;
  for (int k = 0; k < 9; k++) {
    vec2 g = vec2(k % 3, k / 3) - 1., r = g + acaso2(mod(c + g, n) + s * 23.1) * .84 + .08 - f;
    float d = dot(r, r);
    if (d < a) { b = a; a = d; } else b = min(b, d);
  }
  a = sqrt(a);
  return vec2(sqrt(b) - a - .62 * max(a - .26, 0.), a);
}
float fofo(vec2 uv) {
  vec2 w = vec2(liso(uv, 9., 5.), liso(uv, 9., 6.)) * .05;
  float a = bolha(uv + w, 13., 1.).y, b = bolha(uv + w, 31., 2.).y, c = bolha(uv, 79., 3.).y;
  return 1. - .5 * a * a - .34 * b * b - .3 * c * c;
}
void main() {
  vec2 uv = vUV, w = vec2(liso(uv, 5., 1.), liso(uv, 5., 2.)) - .5, w2 = vec2(liso(uv, 17., 3.), liso(uv, 17., 4.)) - .5, q = uv + w * .09 + w2 * .024;
  float gordo = .55 + .95 * liso(uv, 6., 9.), fina = .6 + .8 * liso(uv, 9., 21.);
  vec2 g = bolha(uv, 79., 14.);
  float r = max(max(.97 - bolha(q, 4., 11.).x * 1.9 / gordo, .86 * sqrt(fina) - bolha(q, 11., 12.).x * 1.25 / gordo), max(.62 * fina - bolha(q + w2 * .004, 29., 13.).x * .8 / gordo, .34 - g.x * .4)) + (.5 - g.y) * .09;
  r = clamp((((1.2012 * r - 5.9733) * r + 9.5386) * r - 5.1629) * r * r + 1.0155 * r - .0218, 0., 1.);
  float h = fofo(uv), e = 1. / 512.;
  cor = vec4(r, h, .5 + .5 * clamp((vec2(fofo(uv + vec2(e, 0)), fofo(uv + vec2(0, e))) - h) / e * .04, -1., 1.));
}
// RNCWEB
