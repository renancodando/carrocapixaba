#incluir quadro
layout(location = 0) in vec3 aPos;    // décimo de milímetro, parado e de cabeça em pé
layout(location = 1) in vec2 aMat;    // couro, chifre, casco, vassoura (+8 = rabo), oclusão
layout(location = 2) in vec4 aNor;
layout(location = 3) in vec4 aPeso;   // pescoço, cabeça, pata, joelho
layout(location = 4) in vec4 iPos;    // pé no mundo, giro
layout(location = 5) in vec4 iCorpo;  // escala, semente, quanto tá deitado, rabo
layout(location = 6) in vec4 iPose;   // pescoço, cabeça, olha pro lado, ladeira
layout(location = 7) in vec4 iAnda;   // fase da passada, amplitude, bezerro
#ifndef PASSE_SOMBRA
out vec3 vP;
out vec3 vN;
out vec3 vR;
out float vOc;
flat out float vT;
flat out vec2 vS;
#endif
void dobra(inout vec2 p, inout vec2 n, vec2 j, float a) { float c = cos(a), s = sin(a); mat2 m = mat2(c, -s, s, c); p = m * (p - j) + j; n = m * n; }
void main() {
  vec3 p = aPos * 1e-4, n = aNor.xyz;
  float cama = iCorpo.z;
#ifndef PASSE_SOMBRA
  vR = p; vOc = aMat.y / 255.; vT = mod(aMat.x, 8.); vS = vec2(iCorpo.y, iAnda.z);
#endif
  if (aMat.x > 7.5) dobra(p.xy, n.xy, vec2(0, 1.32), iCorpo.w * aPeso.z);
  else {
    if (aPeso.z > 0.) {
      // passo de boi: pata de trás, da frente do msm lado, e aí o outro lado. três sempre no chão
      bool f = aPos.z > 0.;
      float q = fract(iAnda.x + (f ? .75 : 0.) + (aPos.x > 0. ? 0. : .5)), u = max(q - .62, 0.) / .38, vai = q < .62 ? 1. - 2. * q / .62 : -cos(u * PI);
      dobra(p.yz, n.yz, f ? vec2(.47, .505) : vec2(.47, -.87), mix(-sin(u * PI) * iAnda.y * (f ? 2.4 : 1.5), f ? -2.62 : .4, cama) * aPeso.w);
      dobra(p.yz, n.yz, f ? vec2(.98, .47) : vec2(1., -.7), mix(vai * iAnda.y, f ? 1.08 : 1.25, cama) * aPeso.z);
    }
    if (aPeso.x > 0.) {
      dobra(p.yz, n.yz, vec2(1.36, 1.05), iPose.y * aPeso.y);
      // boi pastando estica o pescoço, senão o focinho para no joelho
      p.z += aPeso.x * .27 * smoothstep(.5, 1.2, -iPose.x);
      dobra(p.yz, n.yz, vec2(1.1, .56), iPose.x * aPeso.x);
      dobra(p.xz, n.xz, vec2(0, .56), iPose.z * aPeso.x);
    }
  }
  p.x *= 1. + .012 * sin(uTempo * 1.7 + iCorpo.y * 40.) * smoothstep(.6, .9, p.y);
  p.y -= .65 * cama;
  dobra(p.xy, n.xy, vec2(0), .12 * cama);
  dobra(p.yz, n.yz, vec2(0), iPose.w);
  dobra(p.xz, n.xz, vec2(0), iPos.w);
  p = curvar(p * iCorpo.x + iPos.xyz);
#ifndef PASSE_SOMBRA
  vP = p; vN = n;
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
in vec3 vR;
in float vOc;
flat in float vT;
flat in vec2 vS;
out vec4 cor;
float sorte(float k) { return fract(sin(vS.x * 91.7 + k * 12.9898) * 43758.547); }
void main() {
  int t = int(vT + .5);
  vec3 n = normalize(vN), r = vR;
  float raca = sorte(1.), perto = smoothstep(26., 6., length(vP));
  Material m = Material(vec3(.05), n, .9, .02, vOc, 0.);
  if (t == 0) {
    // nelore é branco que vai pro cinza no cupim, no pescoço e na canela. um ou outro sai vermelho ou malhado, que ninguém aqui cria boi de exposição
    vec2 lado = vec2(r.z, r.y);
    float cinza = smoothstep(.25, .75, r.z) * smoothstep(.7, 1.3, r.y) * .75 + smoothstep(.75, .3, r.y) * .3, mancha = ruidoV(lado * 3.1 + vS.x * 90. + step(0., r.x) * 17.) * .7 + ruidoV(lado * 8.3 + vS.x * 31.) * .3;
    vec3 c = raca < .72 ? mix(vec3(.5, .475, .425), vec3(.17, .165, .158), cinza * (.25 + .75 * sorte(2.)) * (vS.y > .5 ? .3 : 1.)) : raca < .88 ? mix(vec3(.165, .072, .036), vec3(.07, .032, .02), cinza) : mix(vec3(.5, .48, .44), raca < .94 ? vec3(.025) : vec3(.13, .056, .03), smoothstep(.47, .51, mancha));
    // focinho, volta do olho e dentro da orelha: couro preto aparecendo
    vec2 e = vec2(abs(r.x), r.y);
    float couro = max(smoothstep(1.4, 1.46, r.z), smoothstep(.055, .025, length(vec3(e - vec2(.087, 1.372), r.z - 1.195)))), olho = smoothstep(.022, .015, length(vec3((e - vec2(.092, 1.372)) * vec2(.6, 1.2), r.z - 1.2)));
    c = mix(c, vec3(.035, .03, .028), couro * (raca < .72 ? .92 : .6));
    float pelo = ruidoV(vec2(r.z * 130. + r.x * 60., r.y * 34.)), suja = smoothstep(.62, .1, r.y + (ruidoV(lado * 9.) - .5) * .35) + .5 * smoothstep(.55, .75, ruidoV(lado * 4.7 + vS.x * 13.)) * smoothstep(1.2, .7, r.y);
    c *= mix(1., .8 + .4 * pelo, perto);
    c = mix(c, c * vec3(.62, .47, .34), clamp(suja, 0., 1.) * .6);
    m.cor = c;
    // costela marcada e pele solta no pescoço. boi liso é boi de plástico
    float costela = sin(r.z * 58. - r.y * 12.) * smoothstep(-.16, .0, r.z) * smoothstep(.42, .26, r.z) * smoothstep(.76, .9, r.y) * smoothstep(1.24, 1.1, r.y), ruga = sin(r.z * 44. + r.y * 30.) * smoothstep(.62, .75, r.z) * smoothstep(1.2, 1.05, r.y);
    m.n = normalize(n + (vec3(0, .25, 1.) * (costela * .13 + ruga * .16) + (vec3(pelo, ruidoV(r.zy * 90.), pelo) - .5) * .22) * perto);
    m.rug = mix(.78, .4, max(couro, olho)); m.oc *= 1. - .16 * max(costela, 0.) * perto;
    if (olho > .5) { m.cor = vec3(.008); m.rug = .08; m.f0 = .04; m.n = n; }
  } else if (t == 1) { m.cor = mix(vec3(.2, .17, .13), vec3(.02), smoothstep(1.52, 1.6, r.y)); m.rug = .45; m.f0 = .04; }
  else if (t == 2) { m.cor = vec3(.03, .027, .024); m.rug = .6; }
  else m.cor = (raca < .72 ? vec3(.025, .022, .02) : vec3(.1, .05, .03)) * (.6 + .8 * ruidoV(vec2(r.x * 260., r.y * 14.)));
  molhar(m, vP.xz + uAtlas.xy, .5, .5, .3);
  float sol = sombraMapa(vP, n) * sombraNuvem(vP), nl = dot(n, uSol.xyz);
  // pelo claro segura luz na beirada, e a orelha contra o sol acende
  float orelha = smoothstep(.1, .13, abs(r.x)) * smoothstep(.98, 1.02, r.z) * float(t == 0);
  vec3 c = iluminar(m.cor, m.n, vP, m.rug, m.f0, Luzes(sol, m.oc, textureLod(tLuz, atlas(vP.xz), 0.).r)) + (m.cor * smoothstep(-.35, .1, nl) * (1. - smoothstep(.0, .4, nl)) * .16 + vec3(.07, .028, .018) * orelha * max(-nl, 0.)) * uSolCor.rgb / PI * sol;
  cor = vec4(neblina(c, vP), 0.);
}
#endif
// RNCWEB
