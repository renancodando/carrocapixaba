//@fragmento
#incluir atmosfera
#incluir ceu_mapa
uniform vec4 uAstro2;
uniform vec4 uAstro2Cor;
uniform vec4 uCidade; // clarão da cidade no horizonte (rgb) e altitude do olho em km
in vec2 vUV;
out vec4 cor;
void main() {
  vec3 d = ceuDir(vUV), o = vec3(0, R0 + uCidade.w, 0), T;
  float tmax = esfera(o, d, R1);
  vec3 L = espalhar(o, d, tmax, 30, uAstro.xyz, true, T).rgb * uAstroCor.rgb;
  if (uAstro2Cor.g > 0.) L += espalhar(o, d, tmax, 14, uAstro2.xyz, true, T).rgb * uAstro2Cor.rgb;
  // brilho próprio do céu noturno + poluição luminosa, que em Vitória não é pouca
  L += vec3(.55, .72, 1.) * uAstroCor.w * (1. + .8 * (1. - d.y)) + uCidade.rgb * exp(-d.y * 4.5);
  cor = vec4(min(L, 6e4), 1.);
}
// RNCWEB
