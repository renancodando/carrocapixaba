//@fragmento
// junta os 4 quadrantes cinza do webp numa textura só: normal x, normal y, sombra entre folhas, máscara de folha. RNCWEB
uniform sampler2D tCru;
in vec2 vUV;
out vec4 cor;
void main() {
  vec2 q = clamp(vUV, .001, .999) * .5;
  cor = vec4(texture(tCru, q).r, texture(tCru, q + vec2(.5, 0.)).r, texture(tCru, q + vec2(0., .5)).r, texture(tCru, q + .5).r);
}
