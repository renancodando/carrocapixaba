//@fragmento
#incluir atmosfera
uniform vec4 uAstro2;
uniform vec4 uAstro2Cor;
uniform vec4 uCidade;
uniform float uFatia;
in vec2 vUV;
out vec4 cor;
void main() {
  // inverso exato do aereoUV
  vec2 q = clamp((vUV * 32. - .5) / 31., 0., 1.);
  float c = 1. - 2. * q.x * q.x, y = (q.y - .5) * 2.;
  y = sign(y) * y * y;
  float w = clamp((uFatia * 24. - .5) / 23., 0., 1.), dist = max(w * w * 60., .002);
  vec2 sh = normalize(uAstro.xz + 1e-5);
  vec2 lat = vec2(-sh.y, sh.x);
  float r = sqrt(1. - y * y);
  vec2 xz = (sh * c + lat * sqrt(max(1. - c * c, 0.))) * r;
  vec3 d = vec3(xz.x, y, xz.y), o = vec3(0, R0 + uCidade.w, 0), T, T2;
  float chao = esfera(o, d, R0 - .02);
  if (chao > 0.) dist = min(dist, chao);
  vec4 L = espalhar(o, d, dist, 14, uAstro.xyz, true, T);
  L.rgb *= uAstroCor.rgb;
  if (uAstro2Cor.g > 0.) L.rgb += espalhar(o, d, dist, 6, uAstro2.xyz, true, T2).rgb * uAstro2Cor.rgb;
  L.rgb += uCidade.rgb * (1. - L.a) * .8;
  cor = vec4(min(L.rgb, 6e4), L.a);
}
// RNCWEB
