//@fragmento
uniform sampler2D tFonte;
uniform vec4 uTx;
in vec2 vUV;
out vec4 cor;
vec3 p(vec2 o) { return textureLod(tFonte, vUV + o * uTx.xy, 0.).rgb; }
void main() {
  vec3 s = p(vec2(0)) * 4. + (p(vec2(1, 0)) + p(vec2(-1, 0)) + p(vec2(0, 1)) + p(vec2(0, -1))) * 2. + p(vec2(1, 1)) + p(vec2(-1, 1)) + p(vec2(1, -1)) + p(vec2(-1, -1));
  cor = vec4(s / 16. * uTx.z, 1.);
}
// RNCWEB
