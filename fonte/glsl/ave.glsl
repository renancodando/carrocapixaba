#incluir quadro
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec4 aCor;   // cor, ponto da asa (0 = corpo, 1 = ponta, -1 = pata)
layout(location = 3) in vec4 iPos;   // posição, giro
layout(location = 4) in vec4 iVoo;   // sobe, inclina, batida, asa fechada
#ifndef PASSE_SOMBRA
out vec3 vP;
out vec3 vN;
out vec3 vCor;
#endif
vec2 roda(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
void main() {
  vec3 p = aPos, n = aNor;
  float s = aCor.a, lado = sign(p.x);
  if (s > 0.) {
    float x = abs(p.x), a = iVoo.z * (.55 + .45 * s) - max(iVoo.z, 0.) * s * s * .5;
    x *= mix(1., .2, iVoo.w); p.z -= iVoo.w * s * .06;
    p.x = lado * x * cos(a); p.y += x * sin(a) - iVoo.w * .02;
    n.xy = roda(n.xy, a * lado);
  }
  if (s < -.5) p *= iVoo.w; // voando, recolhe o trem de pouso
  else {
    p.xy = roda(p.xy, iVoo.y); n.xy = roda(n.xy, iVoo.y);
    p.zy = roda(p.zy, iVoo.x); n.zy = roda(n.zy, iVoo.x);
  }
  p.xz = roda(p.xz, -iPos.w); n.xz = roda(n.xz, -iPos.w);
  p = curvar(p + iPos.xyz);
#ifndef PASSE_SOMBRA
  vP = p; vN = n; vCor = aCor.rgb * aCor.rgb;
#endif
  gl_Position = uVP * vec4(p, 1.);
}
//@fragmento
#ifdef PASSE_SOMBRA
void main() {}
#else
#incluir mundo
in vec3 vP;
in vec3 vN;
in vec3 vCor;
out vec4 cor;
void main() {
  vec3 n = normalize(gl_FrontFacing ? vN : -vN);
  // pena é fina: contra o sol a asa acende
  float sol = sombraMapa(vP, n) * sombraNuvem(vP);
  vec3 c = iluminar(vCor, n, vP, .6, .04, Luzes(sol, .9, 0.)) + vCor * uSolCor.rgb / PI * max(dot(-n, uSol.xyz), 0.) * .3 * sol;
  cor = vec4(neblina(c, vP), 0.);
}
#endif
// RNCWEB
