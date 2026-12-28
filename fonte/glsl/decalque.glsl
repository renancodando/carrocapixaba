#incluir quadro
layout(location = 0) in vec2 aG;     // -1..1, 0..1
#ifdef FACHO
#define PUXA .32
layout(location = 5) in vec4 iPos;   // nariz do carro, giro
layout(location = 6) in vec4 iH;     // altura do chão em 4 pontos à frente
layout(location = 7) in float iF;
const float DIST[5] = float[5](-.6, 4., 10., 19., 32.);
#else
#define PUXA .18
layout(location = 5) in vec4 iPos;   // centro no chão, força
layout(location = 6) in vec4 iQ;
layout(location = 7) in vec2 iM;     // meia largura, meio comprimento
#endif
out vec2 vU;
out vec3 vP;
flat out vec3 vM;
void main() {
#ifdef FACHO
  float t = aG.y * 4., z = DIST[int(t)], w = 2.6 + max(z, 0.) * .3, h = t < .5 ? 0. : t < 1.5 ? iH.x : t < 2.5 ? iH.y : t < 3.5 ? iH.z : iH.w;
  vU = vec2(aG.x * w, z);
  vec3 p = vec3(aG.x * w, h + .05 + z * .003, z);
  p.xz = mat2(cos(iPos.w), -sin(iPos.w), sin(iPos.w), cos(iPos.w)) * p.xz;
  vM = vec3(iF, 0, 0);
#else
  vec2 m = iM + .7;
  vU = vec2(aG.x, aG.y * 2. - 1.) * m;
  vec3 p = vec3(vU.x, .035, vU.y);
  p += 2. * cross(iQ.xyz, cross(iQ.xyz, p) + iQ.w * p);
  vM = vec3(iM, iPos.w);
#endif
  vP = curvar(p + iPos.xyz);
  gl_Position = uVP * vec4(vP, 1.);
  // a rua é abaulada e a placa é reta: o meio da pista furava a sombra. na conta da profundidade ela chega um palmo pra perto do olho
  vec4 perto = uVP * vec4(vP * (1. - min(PUXA / max(length(vP), .1), .25)), 1.);
  gl_Position.z = perto.z / perto.w * gl_Position.w;
}
//@fragmento
#incluir mundo
in vec2 vU;
in vec3 vP;
flat in vec3 vM;
out vec4 cor;
void main() {
#ifdef FACHO
  // mancha do farol dos outros na pista: dois lóbulos e o corte lá na frente
  float z = vU.y, l = 1. + max(z, 0.) * .13;
  vec2 q = (vec2(vU.x - .55, vU.x + .55)) / l;
  float e = (exp(-q.x * q.x * 1.5) + exp(-q.y * q.y * 1.5)) * smoothstep(-.4, 3., z) * smoothstep(32., 14., z) / (1. + z * z * .028);
  vec3 a = vec3(.1, .098, .093); // foto aérea aqui não: em cima da ponte o farol saía verde
  cor = vec4(neblina(a * vec3(1., .94, .84) * e * vM.x * uEmissao, vP) - neblina(vec3(0), vP), 0.);
#else
  // embaixo do carro é escuro, até de noite. sem isso ele flutua
  vec2 d = abs(vU) - vM.xy + .22;
  float s = length(max(d, 0.)) + min(max(d.x, d.y), 0.);
  cor = vec4(0, 0, 0, vM.z * (.3 * smoothstep(.85, .1, s) + .62 * smoothstep(.34, -.42, s)));
#endif
}
// RNCWEB
