#incluir quadro
layout(location = 0) in vec3 aPos;    // décimo de milímetro, de pé e com o braço solto
layout(location = 1) in vec2 aMat;    // tecido (+8 = da cintura pra cima), oclusão
layout(location = 2) in vec4 aNor;
layout(location = 3) in vec4 aPeso;   // quanto cada junta puxa
layout(location = 4) in vec4 iPos;    // quadril no mundo, giro
layout(location = 5) in vec4 iCorpo;  // escala, tombo, fecha o antebraço, semente
layout(location = 6) in vec4 iPerna;  // coxas, joelhos
layout(location = 7) in vec4 iTronco; // tornozelos, inclina, torce
layout(location = 8) in vec4 iBraco;  // ombros, cotovelos
layout(location = 9) in vec4 iMais;   // abre os braços, cabeça
uniform vec4 uJunta;                  // ombro x e y, cotovelo y e z
#ifndef PASSE_SOMBRA
out vec3 vP;
out vec3 vN;
out vec3 vR;
out float vOc;
flat out float vT;
flat out float vS;
#endif
const float Q = .925;
void dobra(inout vec2 p, inout vec2 n, vec2 j, float a) { float c = cos(a), s = sin(a); mat2 m = mat2(c, -s, s, c); p = m * (p - j) + j; n = m * n; }
void main() {
  vec3 p = aPos * 1e-4, n = aNor.xyz;
  bool e = p.x > 0.;
  float lado = e ? 1. : -1.;
#ifndef PASSE_SOMBRA
  vR = p; vOc = aMat.y / 255.; vT = mod(aMat.x, 8.); vS = iCorpo.w;
#endif
  if (aMat.x > 7.5) {
    if (aPeso.y > 0.) {
      dobra(p.yz, n.yz, uJunta.zw, (e ? iBraco.z : iBraco.w) * PI * aPeso.z);
      vec2 q = vec2(p.x * lado, p.z), m = vec2(n.x * lado, n.z);
      dobra(q, m, vec2(uJunta.x, -.012), -iCorpo.z * aPeso.z);
      p.x = q.x * lado; p.z = q.y; n.x = m.x * lado; n.z = m.y;
      dobra(p.yz, n.yz, vec2(uJunta.y, -.012), (e ? iBraco.x : iBraco.y) * PI * aPeso.y);
      q = vec2(p.x * lado, p.y); m = vec2(n.x * lado, n.y);
      dobra(q, m, uJunta.xy, -(e ? iMais.x : iMais.y) * PI * aPeso.y);
      p.xy = vec2(q.x * lado, q.y); n.xy = vec2(m.x * lado, m.y);
    }
    dobra(p.xz, n.xz, vec2(0, -.01), iMais.w * PI * aPeso.w);
    dobra(p.yz, n.yz, vec2(1.5, -.012), -iMais.z * PI * aPeso.w);
    dobra(p.xz, n.xz, vec2(0), iTronco.w * PI * aPeso.x);
    dobra(p.yz, n.yz, vec2(1., 0), -iTronco.z * PI * aPeso.x);
  } else {
    dobra(p.yz, n.yz, vec2(.085, -.028), (e ? iTronco.x : iTronco.y) * PI * aPeso.w);
    dobra(p.yz, n.yz, vec2(.505, .006), -(e ? iPerna.z : iPerna.w) * PI * aPeso.z);
    dobra(p.yz, n.yz, vec2(Q, 0), (iPerna.x * aPeso.x + iPerna.y * aPeso.y) * PI);
  }
  p.y -= Q;
  dobra(p.yz, n.yz, vec2(0), iCorpo.y);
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
flat in float vS;
uniform float uCalca;
out vec4 cor;
const vec3 PELE[4] = vec3[4](vec3(.6, .37, .265), vec3(.43, .25, .165), vec3(.27, .145, .09), vec3(.115, .06, .04));
const vec3 PANO[12] = vec3[12](vec3(.72), vec3(.03), vec3(.5, .03, .03), vec3(.03, .1, .36), vec3(.68, .5, .06), vec3(.03, .22, .1), vec3(.16, .17, .18), vec3(.62, .2, .28), vec3(.08, .34, .42), vec3(.55, .2, .03), vec3(.42, .36, .26), vec3(.2, .06, .22));
const vec3 JEANS[4] = vec3[4](vec3(.045, .075, .15), vec3(.1, .15, .24), vec3(.025, .027, .032), vec3(.27, .22, .14));
float sorte(float k) { return fract(sin(vS * 91.7 + k * 12.9898) * 43758.547); }
vec3 pano(float k) { return PANO[int(sorte(k) * 11.99)]; }
void main() {
  int t = int(vT + .5);
  vec3 n = normalize(vN), r = vR;
  float q = sorte(1.) * 3., pele = 0.;
  vec3 cabelo = sorte(2.) < .1 ? vec3(.3, .18, .075) : mix(vec3(.012, .009, .008), vec3(.06, .032, .018), sorte(3.));
  Material m = Material(vec3(.5), n, .96, .016, vOc, 0.); // algodão não brilha. com .78 a camisa preta virava saco de lixo
  if (t == 0) {
    vec3 c = mix(PELE[int(q)], PELE[min(int(q) + 1, 3)], fract(q));
    if (r.y > 1.5 && r.z > .03) {
      vec2 e = vec2(abs(r.x), r.y);
      float olho = smoothstep(1.25, .7, length((e - vec2(.031, 1.611)) / vec2(.0125, .006))), sobra = smoothstep(1.3, .6, length((e - vec2(.033, 1.6325 - .1 * max(e.x - .033, 0.))) / vec2(.018, .005)));
      c = mix(c, vec3(.03, .02, .016), olho * .9);
      c = mix(c, cabelo + .01, sobra * .75);
      c = mix(c, c * vec3(.62, .36, .36), smoothstep(1.2, .7, length((e - vec2(0, 1.553)) / vec2(.022, .0055))));
    }
    m.cor = c; m.rug = .52; m.f0 = .028; pele = 1.;
  } else if (t == 1) {
    m.cor = pano(4.);
    float e = sorte(5.);
    if (e < .2) m.cor = mix(m.cor, pano(6.), smoothstep(-.08, .08, sin(r.y * 88.)));
    else if (e < .3) m.cor = mix(m.cor, vec3(.7), smoothstep(.0, .1, sin(r.x * 62. + 1.5)) * step(1., r.y));
    else if (e < .42) m.cor = mix(m.cor, pano(6.), smoothstep(.5, .56, ruidoV(r.xy * 26. + r.z * 19.)));
  } else if (t == 2) {
    float e = sorte(7.);
    // florido é coisa de bermuda. na calça comprida virava pijama de vaca
    m.cor = uCalca > .5 ? (e < .84 ? JEANS[int(e * 4.76)] : e < .93 ? vec3(.17) : vec3(.55, .53, .48)) : e < .5 ? JEANS[int(e * 7.99)] : pano(8.) * .8;
    if (e > .78 && uCalca < .5) m.cor = mix(m.cor, pano(9.), smoothstep(.52, .57, ruidoV(r.xy * 23. + r.z * 17.)));
    if (abs(r.y - .985) < .012) m.cor *= .6;
  } else if (t == 3) {
    // fio por fio não dá, mecha por mecha dá. liso e polido era touca de natação
    float perto = smoothstep(14., 3., length(vP)), mecha = ruidoV(vec2(atan(r.x, r.z - .01) * 34., r.y * 21.)), fio = ruidoV(vec2(r.x * 420. + r.z * 260., r.y * 38. + r.z * 60.));
    m.cor = cabelo * mix(1., (.45 + .75 * mecha) * (.6 + .8 * fio), .35 + .65 * perto);
    m.n = normalize(n + (vec3(mecha, fio, mecha * fio * 2.) - .5) * vec3(1.1, .5, 1.1) * perto);
    m.rug = .74; m.f0 = .03; m.oc *= .7 + .3 * mecha;
  }
  else if (t == 4) { m.cor = sorte(10.) < .5 ? vec3(.55) : pano(10.) * .7; m.rug = .6; m.f0 = .04; }
  else if (t == 5) m.cor = pano(11.);
  else if (t == 6) m.cor = mix(pano(12.), pano(13.), step(.5, fract(r.z * (3. + 3. * floor(sorte(14.) * 3.)) + .25)));
  else m.cor = sorte(15.) < .5 ? vec3(.016) : pano(16.) * .6;
  if (t == 1 || t == 2) m.n = normalize(n + vec3(sin(r.y * 41. + sin(r.x * 27.) * 2.2 + r.z * 13.), cos(r.x * 33. + r.y * 17.), cos(r.y * 37. + r.x * 19. + r.z * 23.)) * .1);
  molhar(m, vP.xz + uAtlas.xy, .6, .5, .35);
  float sol = sombraMapa(vP, n) * sombraNuvem(vP), poste = textureLod(tLuz, atlas(vP.xz), 0.).r * 1.7, nl = dot(n, uSol.xyz);
  // sangue embaixo da pele e sol vazando no pano: sem isso todo mundo vira boneco de cera
  vec3 passa = pele > 0. ? vec3(.5, .15, .08) * smoothstep(-.4, .15, nl) * (1. - smoothstep(.0, .55, nl)) * .55 : vec3(max(-nl, 0.) * (t > 5 ? .4 : .1));
  vec3 c = iluminar(m.cor, m.n, vP, m.rug, m.f0, Luzes(sol, m.oc, poste * .55)) + m.cor * passa * uSolCor.rgb / PI * sol;
  cor = vec4(neblina(c, vP), 0.);
}
#endif
// RNCWEB
