//@fragmento
// cinza duplo (luz | altura) → luz, altura e normal, tudo numa textura só. RNCWEB
uniform sampler2D tCru;
uniform float uForca;
in vec2 vUV;
out vec4 cor;
float h(vec2 p) { p = fract(p); return textureLod(tCru, vec2(.5 + clamp(p.x, .0015, .9985) * .5, p.y), 0.).r; }
void main() {
  const float e = 1. / 512.;
  vec2 g = vec2(h(vUV - vec2(e, 0)) - h(vUV + vec2(e, 0)), h(vUV - vec2(0, e)) - h(vUV + vec2(0, e))) * uForca;
  g /= sqrt(1. + dot(g, g));
  cor = vec4(textureLod(tCru, vec2(clamp(vUV.x, .0015, .9985) * .5, vUV.y), 0.).r, h(vUV), g * .5 + .5);
}
