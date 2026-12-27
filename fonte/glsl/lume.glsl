#incluir quadro
// de noite a cidade é isso aqui: um pontinho por poste, a perder de vista
layout(location = 0) in vec3 aP;
#ifdef LONGE
#incluir cheio
#endif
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
out float vK;
void main() {
  vP = curvar(aP + uBloco);
  float d = length(vP), px = clamp(TAM / d * uForca.y, 1.6, 26.), r = px * .5 / uForca.y * d;
  vL = FORCA / (3.14159 * r * r + .05) * uEmissao * smoothstep(uForca.w, uForca.w * .6, d) * smoothstep(uForca.z, uForca.z * 1.6, d);
  // o ponto carrega o clarão junto: maresia espalha a luz em volta da lâmpada
  vK = clamp(150. / px, 2., 9.);
  gl_PointSize = px * vK;
#ifdef LONGE
  if (chegou(vP.xz)) vL = 0.;
#endif
#ifdef CARRO
  vCor = aC.rgb;
#endif
  gl_Position = vL < 1e-4 ? vec4(2, 2, 2, 1) : uVP * vec4(vP * (1. - .3 / d), 1.);
}
//@fragmento
#incluir aereo
in vec3 vP;
in float vL;
in float vK;
#ifdef CARRO
in vec3 vCor;
#else
const vec3 vCor = vec3(1., .82, .6);
#endif
out vec4 cor;
void main() {
  float r = length(gl_PointCoord - .5) * 2., q = r * vK, some = max(1. - r, 0.); // sem o max, a quina do quadradinho acende de novo
  float f = exp(-q * q * 3.2) * min(vL, 60.) + min(vL, 60.) * (.0035 + .006 * uClima.y) * some * some / (.06 + r * r);
  cor = vec4((neblina(vCor * f, vP) - neblina(vec3(0), vP)), 0.);
}
// RNCWEB
