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
