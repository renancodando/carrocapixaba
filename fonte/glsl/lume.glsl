#incluir quadro
// de noite a cidade é isso aqui: um pontinho por poste, a perder de vista
layout(location = 0) in vec3 aP;
#ifdef CARRO
layout(location = 1) in vec4 aC; // cor, candela
out vec3 vCor;
#define FORCA aC.w
#define TAM .16
#else
#define FORCA uForca.x
#define TAM .42
#endif
uniform vec3 uBloco;
uniform vec4 uForca; // candela, altura da tela / tan, perto, longe
out vec3 vP;
out float vL;
void main() {
  vP = curvar(aP + uBloco);
  float d = length(vP), px = clamp(TAM / d * uForca.y, 1.6, 26.), r = px * .5 / uForca.y * d;
  vL = FORCA / (3.14159 * r * r + .05) * uEmissao * smoothstep(uForca.w, uForca.w * .6, d) * smoothstep(uForca.z, uForca.z * 1.6, d);
  gl_PointSize = px;
#ifdef CARRO
  vCor = aC.rgb;
#endif
  gl_Position = vL < 1e-4 ? vec4(2, 2, 2, 1) : uVP * vec4(vP * (1. - .3 / d), 1.);
}
//@fragmento
#incluir aereo
in vec3 vP;
in float vL;
#ifdef CARRO
in vec3 vCor;
#else
const vec3 vCor = vec3(1., .82, .6);
#endif
out vec4 cor;
void main() {
  float r = length(gl_PointCoord - .5) * 2., f = exp(-r * r * 3.2) * smoothstep(1., .75, r);
  cor = vec4((neblina(vCor * min(vL, 60.), vP) - neblina(vec3(0), vP)) * f, 0.);
}
// RNCWEB
