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
  // ninguém é clone de ninguém: um mais cheio, outro mais seco, e a cabeça fica do tamanho que é
  float cheio = mod(aMat.x, 8.) > 5.5 ? 1. : .925 + .17 * fract(iCorpo.w * 37.7 + .3), larg = mix(cheio, 1., smoothstep(1.43, 1.5, p.y)), junta = uJunta.x * cheio;
  p.xz *= larg;
  if (aMat.x > 7.5) {
    if (aPeso.y > 0.) {
      dobra(p.yz, n.yz, uJunta.zw, (e ? iBraco.z : iBraco.w) * PI * aPeso.z);
      vec2 q = vec2(p.x * lado, p.z), m = vec2(n.x * lado, n.z);
      dobra(q, m, vec2(junta, -.012), -iCorpo.z * aPeso.z);
      p.x = q.x * lado; p.z = q.y; n.x = m.x * lado; n.z = m.y;
      dobra(p.yz, n.yz, vec2(uJunta.y, -.012), (e ? iBraco.x : iBraco.y) * PI * aPeso.y);
      q = vec2(p.x * lado, p.y); m = vec2(n.x * lado, n.y);
      dobra(q, m, vec2(junta, uJunta.y), -(e ? iMais.x : iMais.y) * PI * aPeso.y);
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
uniform vec3 uVeste; // calça comprida, homem, careca
out vec4 cor;
const vec3 PELE[4] = vec3[4](vec3(.6, .37, .265), vec3(.43, .25, .165), vec3(.27, .145, .09), vec3(.115, .06, .04));
const vec3 PANO[12] = vec3[12](vec3(.72), vec3(.03), vec3(.5, .03, .03), vec3(.03, .1, .36), vec3(.68, .5, .06), vec3(.03, .22, .1), vec3(.16, .17, .18), vec3(.62, .2, .28), vec3(.08, .34, .42), vec3(.55, .2, .03), vec3(.42, .36, .26), vec3(.2, .06, .22));
const vec3 JEANS[4] = vec3[4](vec3(.045, .075, .15), vec3(.1, .15, .24), vec3(.025, .027, .032), vec3(.27, .22, .14));
float sorte(float k) { return fract(sin(vS * 91.7 + k * 12.9898) * 43758.547); }
vec3 pano(float k) { return PANO[int(sorte(k) * 11.99)]; }
float crista(float x) { x = abs(fract(x) * 2. - 1.); return x * x * (3. - 2. * x); }
// pano pendurado: escorre da axila, embola na cintura, junta atrás do joelho e no tornozelo. em milímetros
float ruga(vec3 r, bool calca) {
  float a = atan(r.x, r.z + .01), torto = ruidoV(vec2(a * 2.1 + vS * 31., r.y * 7.)), h = 0.;
  vec2 q = vec2(abs(r.x), r.y);
  if (calca) {
    a = atan(q.x - .1, r.z) + (r.x > 0. ? 3.7 : 0.);
    float solta = ruidoV(vec2(a * 1.7, r.y * 9. + vS * 17.));
    h = crista(r.y * 15. + sin(a * 2.) * .5 + solta * 1.8) * (.6 * smoothstep(.13, .0, abs(r.y - .5)) + uVeste.x * .9 * smoothstep(.3, .05, r.y)) * 2.2;
    h += crista(length(q - vec2(.0, .87)) * 15. + solta) * smoothstep(.17, .05, length(q - vec2(.02, .87))) * 1.6;
    h += ruidoV(vec2(a * 2.3, r.y * 4.)) * 3.;
  } else {
    vec2 o = q - vec2(.17, 1.31);
    float d = length(o);
    h = crista(atan(o.y, -o.x) * 1.15 + torto * 1.6 + vS * 3.) * smoothstep(.27, .1, d) * smoothstep(.02, .1, d) * 2.6;
    h += crista(r.y * 8.5 + a * .5 + torto * 2.2) * smoothstep(.16, .03, abs(r.y - 1.)) * 2.4;
    h += ruidoV(vec2(a * 2.6 + r.y * 1.4, r.y * 2.6 + vS * 9.)) * 5. * smoothstep(1.4, 1.15, r.y);
    h += ruidoV(vec2(a * 4., r.y * 9.)) * 1.6;
  }
  return h * .001;
}
// a normal sai da própria altura na tela, sem depender de osso nem de uv
vec3 amassa(vec3 p, vec3 n, float h) {
  vec3 dx = dFdx(p), dy = dFdy(p), a = cross(dy, n), b = cross(n, dx);
  float d = dot(dx, a);
  return normalize(abs(d) * n - sign(d) * (dFdx(h) * a + dFdy(h) * b));
}
// distância da linha do cabelo: negativo é cabelo, positivo é testa
float raiz(vec3 r) { return max(dot(r.yz, vec2(-.559, .829)) + .8848, dot(r.yz, vec2(-.97, .2425)) + 1.505); }
float risco(float d, float px) { return 1. - smoothstep(.0012, .0012 + px, abs(d)); }
void main() {
  int t = int(vT + .5);
  vec3 n = normalize(vN), r = vR;
  float q = sorte(1.) * 3., pele = 0.;
  vec3 couro = mix(PELE[int(q)], PELE[min(int(q) + 1, 3)], fract(q));
  vec3 cabelo = sorte(2.) < .1 ? vec3(.3, .18, .075) : mix(vec3(.012, .009, .008), vec3(.06, .032, .018), sorte(3.));
  Material m = Material(vec3(.5), n, .96, .016, vOc, 0.); // algodão não brilha. com .78 a camisa preta virava saco de lixo
  float px = length(fwidth(r)) * .7, perto = smoothstep(.02, .006, px);
  if (t == 0) {
    vec3 c = couro;
    // umbigo e a sombra do peito. sem isso o cara da praia é boneco de encaixe
    if (r.z > .05 && r.y < 1.4) c *= 1. - .5 * smoothstep(.009, .003, length((r.xy - vec2(0, 1.062)) * vec2(1.3, 1.))) - .04 * smoothstep(.02, .0, abs(r.x)) * smoothstep(1.02, 1.1, r.y);
    if (r.y > 1.48) {
      vec2 e = vec2(abs(r.x), r.y);
      float cara = smoothstep(.02, .045, r.z);
      if (uVeste.z < .5) c = mix(c, cabelo + c * .25, smoothstep(.012, -.002, raiz(r) + (ruidoV(vec2(atan(r.x, r.z) * 90., r.y * 40.)) - .5) * .014) * .7);
      // barba por fazer, bochecha queimada de sol e nariz idem
      if (uVeste.y > .5) c = mix(c, cabelo + c * .28, smoothstep(.25, .75, sorte(17.)) * .62 * smoothstep(1.585, 1.558, r.y - max(e.x - .03, 0.) * .9) * smoothstep(1.505, 1.528, r.y) * smoothstep(-.02, .02, r.z) * (.75 + .5 * ruidoV(r.xy * 700.) * perto));
      c *= mix(vec3(1), vec3(1.05, .93, .9), cara * (smoothstep(.03, .008, length(e - vec2(.04, 1.583))) * .7 + smoothstep(.022, .008, length(e - vec2(0, 1.588)))));
      // de longe olho é sombra e cílio, o branco só aparece no canto. a tarja preta de antes parecia venda de refém
      vec2 o = e - vec2(.0315, 1.6105 - .06 * abs(e.x - .0315));
      float s = px + .0012, abre = smoothstep(s, -s, length(o * vec2(1., o.y > 0. ? 2.7 : 3.4)) - .0128) * cara, iris = smoothstep(s, -s, length(o - vec2(0, .0006)) - .0062);
      c *= 1. - .34 * cara * smoothstep(.021, .009, length((o - vec2(-.002, .004)) * vec2(1., 1.5)));
      c = mix(c, mix(vec3(.19, .165, .15), vec3(.022, .014, .01) + step(.9, sorte(18.)) * vec3(.04, .055, .04), iris), abre);
      c *= 1. - .75 * cara * smoothstep(s + .0014, 0., abs(length(o * vec2(1., 2.7)) - .0134)) * step(0., o.y);
      float sobra = smoothstep(s + .0015, -s, length((e - vec2(.034, 1.6315 - .16 * max(e.x - .034, 0.))) * vec2(.32, 1.)) - .0052) * cara;
      c = mix(c, cabelo * 1.3 + c * .12, sobra * (uVeste.y > .5 ? .78 : .55) * (.7 + .5 * ruidoV(e * vec2(900., 260.)) * perto));
      float boca = smoothstep(s + .003, -s, length((e - vec2(0, 1.553)) * vec2(.32, 1.)) - .0058) * cara;
      c = mix(c, c * (uVeste.y > .5 ? vec3(.8, .55, .52) : vec3(.86, .4, .4)), boca);
      c *= 1. - .5 * cara * smoothstep(s + .0008, 0., abs(r.y - 1.553 - e.x * .05)) * smoothstep(.026, .02, e.x);
    }
    m.cor = c; m.rug = .52; m.f0 = .028; pele = 1.;
  } else if (t == 1) {
    m.cor = pano(4.);
    float e = sorte(5.);
    if (e < .2) m.cor = mix(m.cor, pano(6.), smoothstep(-.08, .08, sin(r.y * 88.)));
    else if (e < .3) m.cor = mix(m.cor, vec3(.7), smoothstep(.0, .1, sin(r.x * 62. + 1.5)) * step(1., r.y));
    else if (e < .42) m.cor = mix(m.cor, pano(6.), smoothstep(.5, .56, ruidoV(r.xy * 26. + r.z * 19.)));
    else if (e < .66 && r.z > .02) {
      // estampa de loja de surf: metade da orla usa uma dessas
      vec2 u = (r.xy - vec2(e < .54 ? 0. : .062, e < .54 ? 1.27 : 1.335)) / (e < .54 ? vec2(.085, .062) : vec2(.026, .015));
      float arte = e < .48 ? step(.42, ruidoV(u * vec2(3.2, 5.) + vS * 91.)) * step(abs(u.y), .92) : step(abs(length(u * vec2(1., 1.1)) - .72), .16) + step(length(u - vec2(.1, -.1)), .4) + step(abs(u.y + .1), .13);
      m.cor = mix(m.cor, sorte(19.) < .5 ? vec3(.62, .6, .55) : pano(20.), clamp(arte, 0., 1.) * step(max(abs(u.x), abs(u.y)), 1.) * .82);
    }
    m.cor *= 1. - perto * .4 * max(risco(r.y - 1.452 - abs(r.x) * .3, px), risco(r.y - .905, px));
  } else if (t == 2) {
    float e = sorte(7.);
    // florido é coisa de bermuda. na calça comprida virava pijama de vaca
    m.cor = uVeste.x > .5 ? (e < .84 ? JEANS[int(e * 4.76)] : e < .93 ? vec3(.17) : vec3(.55, .53, .48)) : e < .5 ? JEANS[int(e * 7.99)] : pano(8.) * .8;
    if (e > .78 && uVeste.x < .5) m.cor = mix(m.cor, pano(9.), smoothstep(.52, .57, ruidoV(r.xy * 23. + r.z * 17.)));
    if (e < .5 || uVeste.x > .5 && e < .84) {
      // jeans gasta na coxa e no joelho, e guarda o azul na costura
      float gasto = smoothstep(.0, .07, r.z) * smoothstep(.5, .78, r.y) * smoothstep(.93, .84, r.y) + smoothstep(.02, .07, r.z) * smoothstep(.07, .02, abs(r.y - .5)) * .7 + smoothstep(-.06, -.12, r.z) * smoothstep(.06, .02, abs(r.y - .87)) * .5;
      m.cor = m.cor * (.8 + .4 * ruidoV(vec2(atan(abs(r.x) - .1, r.z) * 60., r.y * 900.)) * perto) + vec3(.055, .07, .09) * gasto * (.6 + .8 * ruidoV(r.xy * vec2(60., 14.)));
      vec2 b = abs(vec2(abs(r.x) - .078, r.y - .905)) - vec2(.038, .042);
      m.cor *= 1. - .5 * perto * max(risco(r.z + .008, px) * step(.11, abs(r.x)), r.z < -.04 ? risco(max(b.x, b.y), px) : risco(r.x, px) * step(.86, r.y));
    }
    if (abs(r.y - .985) < .012) m.cor *= .6;
  } else if (t == 3) {
    // fio por fio não dá, mecha por mecha dá. liso e polido era touca de natação
    float perto = smoothstep(14., 3., length(vP)), mecha = ruidoV(vec2(atan(r.x, r.z - .01) * 34., r.y * 21.)), fio = ruidoV(vec2(r.x * 420. + r.z * 260., r.y * 38. + r.z * 60.));
    m.cor = cabelo * mix(1., (.45 + .75 * mecha) * (.6 + .8 * fio), .35 + .65 * perto);
    m.n = normalize(n + (vec3(mecha, fio, mecha * fio * 2.) - .5) * vec3(1.1, .5, 1.1) * perto);
    m.rug = .74; m.f0 = .03; m.oc *= .7 + .3 * mecha;
    // na divisa da testa e da nuca o fio rareia. borda reta de recorte era peruca
    m.cor = mix(m.cor, couro * .5, smoothstep(-.008, .003, raiz(r) + (fio - .5) * .01) * .6 * step(-.09, r.z));
  }
  else if (t == 4) { m.cor = sorte(10.) < .5 ? vec3(.55) : pano(10.) * .7; m.rug = .6; m.f0 = .04; }
  else if (t == 5) m.cor = pano(11.);
  else if (t == 6) m.cor = mix(pano(12.), pano(13.), step(.5, fract(r.z * (3. + 3. * floor(sorte(14.) * 3.)) + .25)));
  else m.cor = sorte(15.) < .5 ? vec3(.016) : pano(16.) * .6;
  if ((t == 1 || t == 2) && perto > 0.) {
    float h = ruga(r, t == 2) * (sorte(21.) * .5 + .75);
    m.n = normalize(mix(n, amassa(vP, n, h), perto));
    m.oc *= 1. - .3 * perto * smoothstep(.0035, .0005, h);
  }
  molhar(m, vP.xz + uAtlas.xy, .6, .5, .35);
  float sol = sombraMapa(vP, n) * sombraNuvem(vP), poste = textureLod(tLuz, atlas(vP.xz), 0.).r * 1.7, nl = dot(n, uSol.xyz);
  // sangue embaixo da pele e sol vazando no pano: sem isso todo mundo vira boneco de cera
  vec3 passa = pele > 0. ? vec3(.5, .15, .08) * smoothstep(-.4, .15, nl) * (1. - smoothstep(.0, .55, nl)) * .55 : vec3(max(-nl, 0.) * (t > 5 ? .4 : .1));
  vec3 c = iluminar(m.cor, m.n, vP, m.rug, m.f0, Luzes(sol, m.oc, poste * .55)) + m.cor * passa * uSolCor.rgb / PI * sol;
  // penugem do algodão e pele de raspão pegam luz na beirada. sem isso o contorno é de recorte
  float rente = 1. - max(dot(m.n, -normalize(vP)), 0.);
  c += m.cor * rente * rente * rente * (t == 0 ? .16 : .34) * (harmonico(m.n) * m.oc + uSolCor.rgb / PI * max(nl + .25, 0.) * sol * .6);
  cor = vec4(neblina(c, vP), 0.);
}
#endif
// RNCWEB
