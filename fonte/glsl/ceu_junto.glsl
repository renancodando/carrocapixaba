//@fragmento
#incluir nuvem_le
uniform sampler2D tCeuLimpo;
uniform float uFatorCeu;
in vec2 vUV;
out vec4 cor;
void main() {
  vec3 d = ceuDir(vUV);
  vec4 n = nuvemEm(d);
  cor = vec4(min(textureLod(tCeuLimpo, vUV, 0.).rgb * uFatorCeu * n.a + n.rgb, 6e4), n.a);
}
// RNCWEB
