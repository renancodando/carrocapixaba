//@fragmento
// areia de praia depois que passou o domingo: cova de quem correu, pé descalço, torrãozinho. assada uma vez só no carregamento.
// cada pegada nova afunda até onde dá e a vizinha para na quina dela, por isso é mínimo e não soma. somado virava colchão de ovo
// rg = inclinação, b = altura. RNCWEB
#incluir ruido
#define LADO 4.8 // metros do azulejo. o terreno divide pelo msm número
in vec2 vUV;
out vec4 cor;
float liso(vec2 uv, float n, float s) {
  vec2 p = uv * n, c = floor(p), f = p - c;
  f = f * f * (3. - 2. * f);
#define S(x, y) acaso(mod(c + vec2(x, y), n) + s * 17.3)
  return mix(mix(S(0, 0), S(1, 0), f.x), mix(S(0, 1), S(1, 1), f.x), f.y);
}
// tam: meia largura e meio comprimento em metros. pe: quanto a frente é mais larga que o calcanhar
float cova(vec2 uv, float n, float s, vec2 tam, float fundo, float pe) {
  vec2 p = uv * n, c = floor(p);
  float baixo = 0., alto = 0.;
  for (int k = 0; k < 9; k++) {
    vec2 g = c + vec2(k % 3, k / 3) - 1., i = mod(g, n) + s * 13.7;
    vec3 h = acaso3(i);
    vec2 h2 = acaso2(i + 71.), d = (g + h.xy - p) * LADO / n;
    float a = h.z * 6.2831853;
    vec2 w = vec2(cos(a) * d.x + sin(a) * d.y, cos(a) * d.y - sin(a) * d.x) / (tam * (.75 + .5 * h2.x));
    w.x *= 1.18 - pe * clamp(w.y, -1., 1.);
    float r = dot(w, w), q = fundo * (.3 + .7 * h2.y);
    baixo = min(baixo, -q * exp(-pow(r, 1.6)));
    alto = max(alto, q * .2 * exp(-1.2 * (r - 2.1) * (r - 2.1)));
  }
  return baixo + alto;
}
float relevo(vec2 uv) {
  vec2 w = vec2(liso(uv, 9., 1.), liso(uv, 9., 2.)) - .5, w2 = vec2(liso(uv, 29., 3.), liso(uv, 29., 4.)) - .5, q = uv + w * .035 + w2 * .007;
  return cova(q, 8., 11., vec2(.16, .21), .05, .12) + cova(q + .37, 14., 12., vec2(.085, .135), .034, .22) + cova(q, 25., 13., vec2(.05, .06), .013, 0.)
    + (liso(uv, 13., 5.) - .5) * .022 + (liso(uv, 61., 6.) - .5) * .007 + (liso(uv, 150., 7.) - .5) * .003;
}
void main() {
  float h = relevo(vUV), e = 1. / 512.;
  cor = vec4(.5 + .5 * clamp((vec2(relevo(vUV + vec2(e, 0)), relevo(vUV + vec2(0, e))) - h) / (e * LADO * .9), -1., 1.), clamp((h + .11) / .16, 0., 1.), 1.);
}
