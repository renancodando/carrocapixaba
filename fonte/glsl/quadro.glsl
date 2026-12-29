// tudo que o quadro inteiro precisa saber. RNCWEB
layout(std140) uniform Quadro {
  mat4 uVP;
  mat4 uVPlisa;
  mat4 uVPant;
  mat4 uInvVP;
  mat4 uMSombra[3];
  vec4 uSombraLim;
  vec4 uSol;
  vec4 uSolCor;
  vec4 uSH[9];
  vec4 uCam;
  vec4 uTela;
  vec4 uClima;
  vec4 uVento;
  vec4 uLuz;
  vec4 uPoste;
  vec4 uFarolP;
  vec4 uFarolD;
  vec4 uMar;
  vec4 uNuvem;
  vec4 uChao;
  vec4 uAtlas;
};
#ifndef PI
#define PI 3.14159265
#endif
#define uTempo uCam.w
#define uMolhado uClima.x
#define uChuva uClima.y
#define uPoca uClima.z
#define uNoite uLuz.x
#define uExpo uLuz.y
#define uQuadroN uLuz.z
#define uLanterna uLuz.w
#define uEmissao uClima.w
#define uAltCam uVento.w
#define uQuente uMar.w
// a Terra é redonda (sério): a 20 km o pé do morro já afundou 30 m
vec3 curvar(vec3 p) { p.y -= dot(p.xz, p.xz) * 7.85e-8; return p; }
