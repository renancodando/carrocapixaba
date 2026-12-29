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
layout(location = 10) in vec2 aUV;
uniform vec4 uJunta;                  // ombro x e y, cotovelo y e z
uniform vec4 uEixo;                   // ombro z, nuca y e z, camada do atlas
#ifndef PASSE_SOMBRA
out vec3 vP;
out vec3 vN;
out vec3 vR;
out vec2 vUV;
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
  vR = p; vUV = aUV; vOc = aMat.y / 255.; vT = mod(aMat.x, 8.); vS = iCorpo.w;
#endif
  // ninguém é clone de ninguém: um mais cheio, outro mais seco, e a cabeça fica do tamanho que é
  float cheio = mod(aMat.x, 8.) > 5.5 ? 1. : .925 + .17 * fract(iCorpo.w * 37.7 + .3), larg = mix(cheio, 1., smoothstep(1.43, 1.5, p.y)), junta = uJunta.x * cheio;
  p.xz *= larg;
  if (aMat.x > 7.5) {
    if (aPeso.y > 0.) {
      dobra(p.yz, n.yz, uJunta.zw, (e ? iBraco.z : iBraco.w) * PI * aPeso.z);
      vec2 q = vec2(p.x * lado, p.z), m = vec2(n.x * lado, n.z);
      dobra(q, m, vec2(junta, uEixo.x), -iCorpo.z * aPeso.z);
      p.x = q.x * lado; p.z = q.y; n.x = m.x * lado; n.z = m.y;
      dobra(p.yz, n.yz, vec2(uJunta.y, uEixo.x), (e ? iBraco.x : iBraco.y) * PI * aPeso.y);
      q = vec2(p.x * lado, p.y); m = vec2(n.x * lado, n.y);
      dobra(q, m, vec2(junta, uJunta.y), -(e ? iMais.x : iMais.y) * PI * aPeso.y);
      p.xy = vec2(q.x * lado, q.y); n.xy = vec2(m.x * lado, m.y);
    }
    dobra(p.xz, n.xz, vec2(0, uEixo.z), iMais.w * PI * aPeso.w);
    dobra(p.yz, n.yz, uEixo.yz, -iMais.z * PI * aPeso.w);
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
in vec2 vUV;
in float vOc;
flat in float vT;
flat in float vS;
uniform vec4 uEixo;
uniform vec4 uVeste; // calça comprida, homem, grisalho, relevo do pano (1 em cima, 2 embaixo)
uniform vec2 uTom;   // faixa de pele que combina com o rosto
uniform mediump sampler2DArray tGente; // pano: luz e relevo. pele: luz e tom. alfa: fio de cabelo na mecha, quanto falta de pelo na pele
out vec4 cor;
const vec3 PELE[4] = vec3[4](vec3(.6, .37, .265), vec3(.43, .25, .165), vec3(.27, .145, .09), vec3(.115, .06, .04));
const vec3 PANO[12] = vec3[12](vec3(.72), vec3(.03), vec3(.5, .03, .03), vec3(.03, .1, .36), vec3(.68, .5, .06), vec3(.03, .22, .1), vec3(.16, .17, .18), vec3(.62, .2, .28), vec3(.08, .34, .42), vec3(.55, .2, .03), vec3(.42, .36, .26), vec3(.2, .06, .22));
const vec3 BERMUDA[5] = vec3[5](vec3(.36, .29, .19), vec3(.045, .06, .1), vec3(.03), vec3(.13, .135, .09), vec3(.26, .26, .27));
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
// relevo do pano. a tangente sai da tela e economiza oito bytes por vértice
vec3 costura(vec3 n, vec2 g, float forca) {
  vec3 dx = cross(n, dFdx(vP)), dy = cross(dFdy(vP), n);
  vec2 a = dFdx(vUV), b = dFdy(vUV), q = (g * 2. - 1.) * forca;
  vec3 T = dy * a.x + dx * b.x, B = dy * a.y + dx * b.y;
  return normalize(n + (T * q.x - B * q.y) * inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)));
}
// tom guardado em dois canais: a luz fica inteira no primeiro, que é o que o olho confere
vec3 tinta(vec4 k) { vec2 c = k.gb * 2.; return pow(k.r, 2.2) * 2.2 * vec3(c.x, (1. - .3 * c.x - .1 * c.y) / .6, c.y); }
float risco(float d, float px) { return 1. - smoothstep(.0012, .0012 + px, abs(d)); }
void main() {
  int t = int(vT + .5);
  vec4 k = texture(tGente, vec3(vUV, uEixo.w));
  float longe = length(vP), luz = pow(k.r, 2.2) * 2.2;
  // fio solto: o corte treme um tico por quadro e o taa junta. corte seco dava cabelo de papel
  if (t == 3 && k.a < mix(.5, .3, smoothstep(6., 40., longe)) + (fract(dot(floor(gl_FragCoord.xy), vec2(.7548777, .5698403)) + uLuz.z * .618034) - .5) * .4) discard;
  vec3 n = normalize(vN), r = vR;
  if (!gl_FrontFacing && t != 3) n = -n;
  float pele = 0.;
  float q = min(mix(uTom.x, uTom.y, sorte(1.)), 2.999);
  vec3 couro = mix(PELE[int(q)], PELE[int(q) + 1], fract(q));
  vec3 cabelo = sorte(2.) < .1 && q < 1.6 ? vec3(.3, .18, .075) : mix(vec3(.012, .009, .008), vec3(.06, .032, .018), sorte(3.) * step(q, 2.2));
  cabelo = mix(cabelo, vec3(.3, .29, .28), uVeste.z * smoothstep(.15, .8, sorte(22.)));
  Material m = Material(vec3(.5), n, .96, .016, vOc, 0.); // algodão não brilha. com .78 a camisa preta virava saco de lixo
  float px = length(fwidth(r)) * .7, perto = smoothstep(.02, .006, px);
  if (t == 0 || t == 5) {
    vec3 c = couro * tinta(k);
    // dobra do cotovelo, atrás da orelha, entre os dedos: na sombra a pele esquenta, não acinzenta
    c *= mix(vec3(1.06, .94, .9), vec3(1), smoothstep(.35, .8, vOc));
    m.cor = mix(cabelo + c * .16, c, k.a);
    m.rug = mix(.8, .47, k.a); m.f0 = .028; pele = k.a;
    if (t == 5) { m.cor = tinta(k) / 1.6; m.rug = .1; m.f0 = .04; m.oc = max(m.oc, .55); pele = 0.; }
  } else if (t == 1) {
    m.cor = pano(4.);
    float e = sorte(5.);
    if (e < .2) m.cor = mix(m.cor, pano(6.), smoothstep(-.08, .08, sin(r.y * 88.)));
    else if (e < .3) m.cor = mix(m.cor, pano(6.), smoothstep(.15, .158, abs(r.x) + (r.y - 1.3) * .35)); // raglan: listra em pé virava borrão de lado
    else if (e < .42) m.cor = mix(m.cor, pano(6.), smoothstep(.5, .56, ruidoV(r.xy * 26. + r.z * 19.)));
    else if (e < .66 && r.z > .02) {
      // estampa de loja de surf: metade da orla usa uma dessas
      vec2 u = (r.xy - vec2(e < .54 ? 0. : .062, e < .54 ? 1.27 : 1.335)) / (e < .54 ? vec2(.085, .062) : vec2(.026, .015));
      float arte = e < .48 ? step(.42, ruidoV(u * vec2(3.2, 5.) + vS * 91.)) * step(abs(u.y), .92) : step(abs(length(u * vec2(1., 1.1)) - .72), .16) + step(length(u - vec2(.1, -.1)), .4) + step(abs(u.y + .1), .13);
      m.cor = mix(m.cor, sorte(19.) < .5 ? vec3(.62, .6, .55) : pano(20.), clamp(arte, 0., 1.) * step(max(abs(u.x), abs(u.y)), 1.) * .82);
    }
    m.cor *= luz;
  } else if (t == 2) {
    float e = sorte(7.);
    // florido é coisa de bermuda. na calça comprida virava pijama de vaca
    m.cor = uVeste.x > .5 ? (e < .84 ? JEANS[int(e * 4.76)] : e < .93 ? vec3(.17) : vec3(.55, .53, .48)) : e < .62 ? BERMUDA[int(e * 8.06)] : pano(8.) * .8;
    if (e > .82 && uVeste.x < .5) m.cor = mix(m.cor, pano(9.), smoothstep(.52, .57, ruidoV(r.xy * 23. + r.z * 17.)));
    // jeans gasta na coxa e no joelho e ali puxa pro branco, não pro preto claro
    m.cor = m.cor * min(luz, 1.) + (uVeste.x > .5 ? vec3(.17, .2, .25) : m.cor) * max(luz - 1., 0.) * .8;
  } else if (t == 3) {
    // mecha tem brilho de comprido: a normal puxa pra fora da cabeça e o fio quebra a luz
    m.cor = cabelo * min(luz, 1.35) * (.8 + .4 * ruidoV(vec2(r.x * 300. + r.z * 220., r.y * 24.)) * perto);
    m.n = n = normalize(mix(n * (dot(n, vP) > 0. ? -1. : 1.), normalize(vN + vec3(0, .25, 0)), .5));
    m.rug = .7; m.f0 = .035;
  }
  else if (t == 4) { float e = sorte(10.); m.cor = (e < .42 ? vec3(.5) : e < .66 ? vec3(.025) : e < .8 ? vec3(.13) : e < .9 ? vec3(.16, .09, .05) : pano(10.) * .5) * min(luz, 1.5); m.rug = .6; m.f0 = .04; }
  else if (t == 6) m.cor = mix(pano(12.), pano(13.), step(.5, fract(r.z * (3. + 3. * floor(sorte(14.) * 3.)) + .25)));
  else m.cor = sorte(15.) < .5 ? vec3(.016) : pano(16.) * .6;
  bool feito = t == 4 || t == 1 && mod(uVeste.w, 2.) > .5 || t == 2 && uVeste.w > 1.5;
  if (feito) m.n = costura(n, k.gb, t == 4 ? .5 : 1.);
  else if ((t == 1 || t == 2) && perto > 0.) {
    float h = ruga(r, t == 2) * (sorte(21.) * .5 + .75);
    m.n = normalize(mix(n, amassa(vP, n, h), perto));
    m.oc *= 1. - .3 * perto * smoothstep(.0035, .0005, h);
  }
  molhar(m, vP.xz + uAtlas.xy, .6, .5, .35);
  float sol = sombraMapa(vP, n) * sombraNuvem(vP), poste = textureLod(tLuz, atlas(vP.xz), 0.).r * 1.7, nl = dot(n, uSol.xyz);
  if (poste > .004) {
    // poste ilumina de cima e de um lado só. a direção sai de pra onde o mapa de luz clareia; chapado, de noite todo mundo era adesivo
    vec2 u = atlas(vP.xz), e = vec2(4. * uAtlas.z, 0.);
    vec2 g = vec2(textureLod(tLuz, u + e, 0.).r - textureLod(tLuz, u - e, 0.).r, textureLod(tLuz, u + e.yx, 0.).r - textureLod(tLuz, u - e.yx, 0.).r) * 1.7 / poste;
    float de = dot(m.n, normalize(vec3(g.x, .9, g.y)));
    poste *= .16 + 1.5 * max(de * .75 + .25, 0.) * m.oc;
  }
  // sangue embaixo da pele e sol vazando no pano: sem isso todo mundo vira boneco de cera
  vec3 passa = pele > 0. ? vec3(.5, .15, .08) * smoothstep(-.4, .15, nl) * (1. - smoothstep(.0, .55, nl)) * .55 : vec3(max(-nl, 0.) * (t > 5 ? .4 : .1));
  vec3 c = iluminar(m.cor, m.n, vP, m.rug, m.f0, Luzes(sol, m.oc, poste * .55)) + m.cor * passa * uSolCor.rgb / PI * sol;
  // penugem do algodão e pele de raspão pegam luz na beirada. sem isso o contorno é de recorte
  float rente = 1. - max(dot(m.n, -normalize(vP)), 0.);
  c += m.cor * rente * rente * rente * (t == 0 ? .16 : .34) * (harmonico(m.n) * m.oc + uSolCor.rgb / PI * max(nl + .25, 0.) * sol * .6);
  cor = vec4(neblina(c, vP), .2);
}
#endif
// RNCWEB
