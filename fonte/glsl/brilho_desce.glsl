//@fragmento
uniform sampler2D tFonte;
uniform vec4 uTx; // 1/larg, 1/alt da fonte, z = primeira passada
in vec2 vUV;
out vec4 cor;
vec3 p(vec2 o) { return textureLod(tFonte, vUV + o * uTx.xy, 0.).rgb; }
float k(vec3 c) { return 1. / (1. + max(c.r, max(c.g, c.b))); }
void main() {
  vec3 a = p(vec2(-1, -1)), b = p(vec2(1, -1)), c = p(vec2(-1, 1)), d = p(vec2(1, 1)), e = p(vec2(0));
  if (uTx.z > .5) { // média do Karis: um pixel de sol num cromado não vira pisca-pisca
    float wa = k(a), wb = k(b), wc = k(c), wd = k(d), we = k(e);
    cor = vec4((a * wa + b * wb + c * wc + d * wd + e * we) / (wa + wb + wc + wd + we), 1.);
  } else cor = vec4((a + b + c + d) * .1875 + e * .25, 1.);
}
// RNCWEB
