#incluir quadro
#incluir ruido
layout(location = 0) in vec3 aPos;   // /400 = metros
layout(location = 1) in vec2 aMexe;  // balanço, camada
layout(location = 2) in vec4 aNor;   // normal, luz que chega lá dentro da copa
layout(location = 3) in vec2 aUV;
layout(location = 4) in vec4 iPos;   // posição relativa à base, escala
layout(location = 5) in vec2 iGira;  // giro, tom
layout(location = 6) in vec2 aAbre;  // quanto a carta abre a partir do centro, /8000 = metros
layout(location = 7) in vec4 aBanho; // de que lado a luz entra, folha nova
uniform vec3 uBase;
uniform vec4 uAssar;  // meia largura, altura, giro da vista, quanto a folha é fiapo
uniform vec4 uMiolo;  // centro da copa
uniform vec2 uCopa;   // raio, meia altura
out vec3 vP;
out vec3 vN;
out vec2 vUV;
flat out vec3 vQ;     // camada, tom, sumiço
out float vAO;
out vec2 vSol;        // quanto o sol atravessa, onde ele sai
out vec4 vBanho;
uniform vec4 uLimite; // onde a malha vira cartaz
#incluir copa
void main() {
  vec3 p = aPos * .0025, n = aNor.xyz;
  vUV = aUV; vAO = aNor.w * .5 + .5; vBanho = aBanho; vSol = vec2(p.y, 0.); // no tronco isso é a altura
  float mexe = aMexe.x / 255.;
  vQ = vec3(aMexe.y, iGira.y, 1.);
#ifdef ASSAR
  if (aMexe.y < .5) vBanho = vec4(n, 0.); // no tronco o cartaz guarda pra que lado a casca olha
  float c0 = cos(uAssar.z), s0 = sin(uAssar.z);
  p.xz = mat2(c0, -s0, s0, c0) * p.xz;
  n.xz = mat2(c0, -s0, s0, c0) * n.xz;
  p += vec3(aAbre / 8000., 0.);
  vN = normalize(n) + vec3(aAbre / 8000., 0.) * .7; vP = p;
  gl_Position = vec4(p.x / uAssar.x, p.y / uAssar.y * 2. - 1., -p.z / (uAssar.x * 2.5), 1.);
#else
  // duas árvores da msm espécie nunca têm o msm porte: uma mais gorda, outra mais espichada. cartaz.glsl faz a msm conta
  vec2 porte = vec2(1. + .15 * sin(iGira.y * 41.), 1. + .13 * sin(iGira.y * 73. + 1.));
  p *= porte.xyx;
  float c = cos(iGira.x), s = sin(iGira.x);
  mat2 gira = mat2(c, -s, s, c);
  p.xz = gira * p.xz; n.xz = gira * n.xz;
  vec3 pe = iPos.xyz + uBase;
  p *= iPos.w;
#ifndef PASSE_SOMBRA
  // só começa a sumir com o cartaz já inteiro atrás, e some folha por folha. pontilhando a copa toda sobrava um fantasma em volta da árvore
  vQ.z = 1. - smoothstep(uLimite.x - uLimite.y * .5, uLimite.x, length(pe.xz));
#endif
  if (aAbre != vec2(0)) {
#ifdef PASSE_SOMBRA
    vec3 olho = uSol.xyz;
#else
    vec3 olho = -normalize(p + pe);
#endif
    vec3 dir = normalize(vec3(olho.z, 0., -olho.x) + vec3(1e-5, 0, 0)), cima = cross(olho, dir);
    vec3 abre = (dir * aAbre.x + cima * aAbre.y) * iPos.w / 8000.;
#ifndef PASSE_SOMBRA
    abre *= clamp((vQ.z * 1.25 - acaso(aPos.xz * .37 + aPos.y)) * 4., 0., 1.);
    vQ.z = 1.;
#endif
    p += abre;
    n = normalize(n) + abre * .7;
  }
#ifndef PASSE_SOMBRA
  if (aMexe.y > .5) {
    vec3 m = uMiolo.xyz * porte.xyx * iPos.w;
    m.xz = gira * m.xz;
    vBanho.xz = gira * vBanho.xz;
    vSol = vec2(clamp(vAO + dot(vBanho.xyz, uSol.xyz), 0., 1.), atravessa(p - m, uSol.xyz, uCopa * porte * iPos.w).y);
  }
#endif
  // vento: a copa inteira cede e a folha treme por cima
  float forca = uVento.z * .012, f = dot(pe.xz + uAtlas.xy, vec2(.13, .17));
  p.xz += uVento.xy * mexe * p.y * forca * (.55 + .45 * sin(uTempo * 1.1 + f)) * .11;
  p += vec3(sin(uTempo * 3.1 + f + aPos.x * .02), sin(uTempo * 3.7 + aPos.z * .02), cos(uTempo * 2.7 + f + aPos.y * .02)) * mexe * (.008 + forca * .07);
  vP = curvar(p + pe);
  vN = n;
  gl_Position = uVP * vec4(vP, 1.);
#endif
}
//@fragmento
uniform sampler2DArray tFolha;
in vec3 vP;
in vec3 vN;
in vec2 vUV;
flat in vec3 vQ;
in float vAO;
in vec2 vSol;
in vec4 vBanho;
#ifdef PASSE_SOMBRA
void main() { if (vQ.x > .5 && texture(tFolha, vec3(vUV, vQ.x - 1.)).a < .4) discard; }
#else
#incluir mundo
#incluir folhagem
uniform sampler2DArray tFolhaN;
uniform vec3 uCasca;
uniform float uFibra; // 0 = estipe de palmeira, .6 = mangue, .7 = tronco liso, 1 = casca rachada
uniform vec4 uMiolo;
uniform vec4 uTinta;  // cor média da folha da espécie, flor da época
uniform vec4 uFlor;   // cor da flor, folha velha espalhada na copa
#ifdef ASSAR
#define BORRA uBorra
uniform float uBorra; // na foto a folha rala sai com o borrão que ela tem a 70 m, senão de longe a copa fecha
uniform vec4 uAssar;
layout(location = 0) out vec4 cor;
layout(location = 1) out vec4 nor;
#else
#define BORRA -1.
out vec4 cor;
#endif
void main() {
  bool folha = vQ.x > .5;
  vec3 c, redonda = normalize(vN), n = redonda;
  vec4 j = vec4(.5, .5, 1., 1.);
  float a = 1.;
  // base da carta tirada da derivada: vale pra carta girada, espelhada e pra folha de coqueiro
  vec3 dx = dFdx(vP), dy = dFdy(vP), geo = cross(dx, dy);
  if (folha) {
    vec4 t = texture(tFolha, vec3(vUV, vQ.x - 1.), BORRA);
    a = t.a;
    c = vQ.x > 2.5 && vQ.x < 3.5 ? t.rgb / max(a, .1) : t.rgb; // folha pintada tem preto em volta, que vaza no mip
    c *= c;
#ifndef ASSAR
    // recorte com grão: com o TAA junto, a folha fina não some de longe
    float g = grao(gl_FragCoord.xy + 5.588 * mod(uQuadroN, 8.));
    // fiapo de casuarina nunca enche um pixel: vale a cobertura, sorteada. com corte seco sobrava só o talo e ela virava bordo canadense
    if (uMiolo.w < .6 ? a < .03 + .62 * g : a < mix(.42, .15 + .7 * g, .7)) discard;
    if (length(vP) < 1.2 * g + .3) discard; // passou raspando na câmera
#endif
    j = texture(tFolhaN, vec3(vUV, vQ.x - 1.), -.7);
    vec2 u1 = dFdx(vUV), u2 = dFdy(vUV), w = j.xy * 2. - 1.;
    vec3 p2 = cross(dy, geo), p1 = cross(geo, dx), T = p2 * u1.x + p1 * u2.x, B = p2 * u1.y + p1 * u2.y;
    float m = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
    n = normalize((T * w.x - B * w.y) * m + normalize(geo) * sqrt(max(1. - dot(w, w), .04)) + redonda * .22);
    c *= uTinta.rgb;
#ifndef ASSAR
    c *= tomDoPe(vQ.y); // tom de cada pé. no assado não, que o cartaz já faz o dele
#endif
    float qual = acaso(floor(j.xy * 23.) + floor(vUV * 7.));
    c *= (.8 + .42 * qual) * mix(vec3(1), vec3(1.42, 1.3, .92), clamp(vBanho.w, 0., 1.)) * (1. + .3 * min(vBanho.w, 0.));
    c = mix(c, vec3(.3, .085, .02) * (.6 + qual), step(fract(qual * 7.7), uFlor.a) * j.a);
  } else {
    // casca rachada é foto de pedra esticada em pé. ninguém percebe, juro
    vec2 tv = vUV * vec2(1., 8.);
    vec4 d = uFibra > .5 ? detalhe(vec2(tv.x, tv.y * .5), 8.) : detalhe(tv * vec2(1., 2.), 14.);
    vec3 tx = normalize(cross(vec3(0, 1, 0), redonda) + 1e-4);
    n = normalize(redonda + (tx * d.z + cross(redonda, tx) * d.w) * .8);
    float rude = uFibra > .9 ? 1.35 : uFibra > .5 ? .35 : 1.;
    n = normalize(mix(redonda, n, min(rude, 1.)));
    c = uCasca * mix(1., d.x, rude) * (.7 + .5 * ruidoV(tv * 3.));
    bool mangue = uFibra > .5 && uFibra < .65;
    if (rude < .9) c *= mix(vec3(1), vec3(.62, .5, .4), smoothstep(.55, .75, ruidoV(tv * vec2(3., 1.7) + 5.)) * .8); // eucalipto solta a casca em tira
    // líquen: roda clara de borda roída que todo tronco de beira-mar tem. de ruído puro ele saía quadriculado
    vec2 lp = tv * vec2(6., 24.) + vec2(ruidoV(tv * vec2(34., 130.)), ruidoV(tv.yx * vec2(130., 34.) + 7.)) * .55, lc = floor(lp);
    float l = 0.;
    for (int k = 0; k < 9; k++) {
      vec2 g = lc + vec2(k % 3, k / 3) - 1.;
      vec3 h = acaso3(vec2(mod(g.x, 6.), g.y) + 3.);
      float r = .7 * h.z * h.z;
      l = max(l, smoothstep(r, r * .6, length(g + h.xy - lp)) * (.5 + .5 * h.x));
    }
    c = mix(c, vec3(.3, .31, .25) * (.7 + .5 * d.x), l * .62 * uFibra);
    if (mangue) c *= mix(vec3(.34, .36, .3), vec3(1), smoothstep(.42, .72, vSol.x + .22 * ruidoV(tv * vec2(5., 60.)))); // até onde a maré sobe todo dia: escura e com limo
#ifndef ASSAR
    // e tem prefeitura que caia o tronco até a altura do peito. não me pergunta pra quê
    if (!mangue && fract(vQ.y * 5.1) > .7 && textureLod(tLuz, atlas(vP.xz), 0.).r > .03) c = mix(c, vec3(.62, .61, .57) * (.55 + .45 * d.x), smoothstep(1.16, 1.1, vSol.x + .12 * ruidoV(vec2(tv.x * 14., 2.))) * (.55 + .45 * smoothstep(.25, .6, ruidoV(tv * vec2(9., 31.)) + .1)));
#endif
  }
#ifdef ASSAR
  float g = acaso(gl_FragCoord.xy);
  if (a < mix(mix(.42, .15 + .7 * g, .7), .03 + .62 * g, uAssar.w)) discard;
  cor = vec4(c * (folha ? uFlor.rgb : vec3(min(uFlor.r, 1.12))), 1.);
  // de .5 pra cima é folha, pra baixo é casca. antes o cartaz adivinhava pelo verde e casuarina, que é cinza, virava pau
  nor = vec4(vBanho.xyz * .5 + .5, folha ? .5 + .5 * vAO * mix(.55, 1., j.z) : .5 - .5 * vAO);
#else
  if (vQ.z < grao(gl_FragCoord.xy + 5.588 * mod(uQuadroN, 8.) + 3.)) discard;
  if (folha && uTinta.a > 0. && vQ.y > .84) c = mix(c, uFlor.rgb, step(1. - uTinta.a, acaso(floor(vUV * 90.) + floor(vQ.y * 50.))) * smoothstep(.3, .6, vAO));
  float poste = textureLod(tLuz, atlas(vP.xz), 0.).r * .6 * smoothstep(12., 5., vP.y);
  c *= 1. - uMolhado * .25;
  vec3 r;
  if (folha) {
    float sol = sombraMapa(vP + uSol.xyz * (vSol.y + .5), uSol.xyz) * sombraNuvem(vP) * pingo(vSol.x, ruidoV(vUV * 38.)) * smoothstep(.12, .6, j.z);
    float oc = ceuDentro(vAO, vBanho.y) * mix(.3, 1., j.z);
    r = folhagem(c, n, normalize(redonda + vBanho.xyz * 3.), vP, sol, oc, poste * oc, j.a);
  } else r = iluminar(c, n, vP, .9 - uMolhado * .25, .04, Luzes(sombraMapa(vP, redonda) * sombraNuvem(vP), vAO * .8, poste));
  cor = vec4(neblina(r, vP), 0.);
#endif
}
#endif
// RNCWEB
