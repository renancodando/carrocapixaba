//@fragmento
#incluir nuvem_campo
uniform vec4 uAstro;
uniform vec4 uOlho;
uniform vec4 uMedia;
uniform float uLadoKm;
in vec2 vUV;
out vec4 cor;
void main() {
  vec2 xz = (vUV - .5) * uLadoKm + uOlho.xy;
  float y = max(uAstro.y, .1), od = 0.;
  for (int i = 0; i < 7; i++) {
    float h = (float(i) + .5) / 7., t = (uNuvA.x + h * uNuvA.y) / y;
    od += campoNuvem(xz + uAstro.xz * t, h, false);
  }
  od *= uNuvA.w * uNuvA.y / 7. / y;
  // nuvem grossa não apaga o dia: parte da luz atravessa espalhada e o SH já conta essa história
  cor = vec4(exp(-od * .55) * (1. - uMedia.x * .55) * (1. - uMedia.y * .18), 0, 0, 1);
}
// RNCWEB
