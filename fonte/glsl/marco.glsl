#incluir quadro
// convento, igreja, farol, navio, barco... tudo que se vê de longe e a pessoa fala "ó lá". RNCWEB
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in float aMat;
layout(location = 3) in vec3 aCor;
layout(location = 4) in float aQual;
layout(location = 5) in vec2 aUV;  // cm
layout(location = 6) in vec4 iPos; // posição rel. base, giro
layout(location = 7) in vec4 iEsc; // escala, fase
layout(location = 8) in vec4 iCor;
layout(location = 9) in vec4 iCor2;
uniform vec3 uBase;
uniform vec2 uBoia; // quanto sobe e quanto balança na onda
out vec3 vP;
out vec3 vN;
out vec3 vCor;
out vec2 vUV;
flat out vec3 vM; // material, fase, altura da linha d'água
void main() {
  vec3 p = aPos * iEsc.xyz, n = normalize(aNor / iEsc.xyz), lugar = iPos.xyz + uBase;
  if (uBoia.y > 0. && iPos.y > .4) { // barco puxado pra areia deita de lado, não fica em pé feito cavalete
    float r = fract(iEsc.w) > .5 ? .2 : -.2;
    p.y += p.x * r; p.x -= p.y * r;
    n = normalize(n + vec3(-n.y * r, n.x * r, 0.));
  } else if (uBoia.y > 0.) {
    float f = fract(iEsc.w) * 6.2832, w = 6.2832 / max(uMar.y, 2.5), k = .05 + uMar.x * floor(iEsc.w) * .05; // inteiro = quanto o lugar pega de onda
    float r = (sin(uTempo * w + f) + .5 * sin(uTempo * w * 1.7 + f * 3.)) * uBoia.y * k, a = sin(uTempo * w * .83 + f * 2.) * uBoia.y * .5 * k;
    p.y += p.x * r + p.z * a; p.x -= p.y * r; p.z -= p.y * a;
    n = normalize(n + vec3(-n.y * r, n.x * r + n.z * a, -n.y * a));
    lugar.y += uAtlas.w + (sin(uTempo * w + f + 1.4) + .4 * sin(uTempo * w * 1.31 + f)) * uBoia.x * k * .4;
  }
  float c = cos(iPos.w), s = sin(iPos.w);
  mat2 g = mat2(c, -s, s, c);
  p.xz = g * p.xz; n.xz = g * n.xz;
  vP = curvar(p + lugar);
  vN = n;
  vec3 e = aQual > 1.5 ? iCor2.rgb : aQual > .5 ? iCor.rgb : aCor;
  vCor = pow(e, vec3(2.2));
  vUV = aUV * .01 * vec2(length(vec2(aNor.x * iEsc.z, aNor.z * iEsc.x)) + abs(aNor.y) * iEsc.x, mix(iEsc.y, iEsc.z, aNor.y * aNor.y));
  vM = vec3(aMat, fract(iEsc.w), 0);
  gl_Position = uVP * vec4(vP, 1.);
}
//@fragmento
#ifdef PASSE_SOMBRA
void main() {}
#else
#incluir mundo
uniform float uAcesas;
in vec3 vP;
in vec3 vN;
in vec3 vCor;
in vec2 vUV;
flat in vec3 vM;
out vec4 cor;
void main() {
  int t = int(vM.x + .5);
  vec3 n = normalize(gl_FrontFacing ? vN : -vN), U = abs(n.y) > .99 ? vec3(1, 0, 0) : normalize(vec3(n.z, 0, -n.x)), V = cross(n, U), luz = vec3(0);
  float longe = length(vP), perto = smoothstep(900., 260., longe), lum = dot(vCor, vec3(.3, .6, .1));
  Material m = Material(vCor, n, .85, .04, .82 + .18 * n.y, 0.);
  vec4 d = vec4(1, .5, 0, 0);
  if (t == 0) { // caiação: escorrido de chuva embaixo da cornija e mofo no pé
    d = graudo(vUV * .4, 12.);
    float e = ruidoV(vec2(vUV.x * 2.3 + vM.y * 9., vUV.y * .16)) * .6 + ruidoV(vec2(vUV.x * 7., vUV.y * .4)) * .4, g = ruidoV(vUV * .37 + vM.y * 31.);
    m.cor *= mix(1., d.r, .3 * perto) * mix(1., .74, smoothstep(.56, .86, e) * .55) * mix(1., .86, smoothstep(.5, .8, g));
    m.rug = .92;
  } else if (t == 1) { // telha de barro com limo
    d = detalhe(vUV * .42, 11.);
    float g = ruidoV(vUV * .6 + vM.y * 13.);
    m.cor *= mix(1., d.r, .85 * perto) * (.82 + .36 * g);
    m.cor = mix(m.cor, vec3(.075, .08, .055), smoothstep(.6, .92, ruidoV(vUV * 1.7 + 7.)) * .5);
    m.rug = .88;
  } else if (t == 2) { d = graudo(vUV * .3, 13.); m.cor *= mix(1., d.r, .8 * perto) * (.86 + .28 * ruidoV(vUV * .21)); m.rug = .88; }
  else if (t == 3) { d = detalhe(vUV * .16, 8.); m.cor *= mix(1., d.r, .9) * (.8 + .4 * ruidoV(vUV * .13)); m.rug = .93; }
  else if (t == 4 || t == 9) {
    float f = ruidoV(vUV * vec2(3.1, 1.1) + vM.y * 17.) * .6 + ruidoV(vUV * 9.) * .4;
    m.cor = mix(m.cor, vec3(.16, .062, .026), smoothstep(.62, .86, f) * (t == 4 ? .7 : .35) * perto);
    if (t == 9) { float o = sin(vUV.x * 26.); d.zw = vec2(o, 0) * .5; m.f0 = .3; m.rug = .5; } else m.rug = .5;
  } else if (t == 5) {
    m.rug = .06; m.f0 = .06;
    vec2 q = floor(vUV * vec2(.35, .33)) + floor(vM.y * 97.);
    luz = vec3(1., .74, .44) * step(.62, acaso(q)) * 700. * uAcesas * uEmissao;
  } else if (t == 6) { // madeira pintada: tábua corrida e tinta cansada
    float b = vUV.y * 6., f = fract(b);
    m.cor *= mix(1., smoothstep(0., .06, f) * smoothstep(1., .94, f) * .45 + .55, perto) * (.8 + .4 * ruidoV(vec2(vUV.x * 1.4, floor(b)) + vM.y * 5.));
    m.rug = .7;
  } else if (t == 7) { luz = vCor * 3e4 * uAcesas * uEmissao; m.rug = .1; m.f0 = .08; }
  else if (t == 8) { // costado: chapa, ferrugem escorrida e o limo na linha d'água
    float f = ruidoV(vec2(vUV.x * .8, vUV.y * .09) + vM.y * 40.) * .55 + ruidoV(vec2(vUV.x * 3.3, vUV.y * .3)) * .45;
    m.cor = mix(m.cor, vec3(.19, .075, .03), smoothstep(.6, .9, f) * .55);
    m.cor *= .88 + .24 * ruidoV(vUV * .11);
    m.cor = mix(m.cor, vec3(.02, .03, .018), smoothstep(.45, .0, vUV.y) * .45);
    m.rug = .42; m.f0 = .045;
  }
  m.n = normalize(n + (U * d.z + V * d.w) * .35 * perto);
  molhar(m, vP.xz + uAtlas.xy, t < 4 ? .5 : .12, .5, max(n.y, 0.) * .5 + .2);
  float sol = (longe < 700. ? sombraMapa(vP, n) : 1.) * sombraNuvem(vP), poste = longe < 1500. ? textureLod(tLuz, atlas(vP.xz), 0.).r * smoothstep(16., 5., vUV.y) * 1.5 : 0.;
  // marco iluminado de noite: refletor de baixo pra cima, igual o Convento
  float refletor = t == 0 && lum > .3 ? uAcesas * (1. - .6 * abs(n.y)) * (.35 + .65 * abs(n.z)) * (.45 + .55 * smoothstep(9., 0., vUV.y)) * uEmissao * 17. : 0.;
  vec3 c = iluminar(m.cor, m.n, vP, m.rug, m.f0, Luzes(sol, m.oc, poste * .5)) + luz + m.cor * vec3(1., .82, .58) * refletor;
  cor = vec4(neblina(c, vP), 0.);
}
#endif
