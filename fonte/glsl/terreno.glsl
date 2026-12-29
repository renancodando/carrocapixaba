#incluir quadro
layout(location = 0) in vec2 aGrade;
layout(location = 1) in float aAlt;
layout(location = 2) in vec2 aNor;
layout(location = 3) in float aCopa; // 1/20 m
uniform vec3 uBloco;
uniform sampler2D tAbrigo;
uniform vec4 uAbrigoL;
out vec3 vP;
out vec3 vN;
out float vCopa;
out float vAberto; // 1 = praia de mar aberto, 0 = fundo de baía
void main() {
  vec3 p = vec3(aGrade.x * 8., aAlt * .03125, aGrade.y * 8.) + uBloco;
  // mata vista de longe é um tapete só: o chão sobe até a copa e as árvores furam por cima
  vCopa = aCopa * .05 * smoothstep(110., 250., length(p.xz));
  p.y += vCopa;
#ifndef PASSE_SOMBRA
  vAberto = uAbrigoL.z > 0. ? textureLod(tAbrigo, (p.xz + uAbrigoL.xy) * uAbrigoL.zw, 0.).r : 1.;
#endif
  vP = curvar(p);
  vN = vec3(aNor.x, sqrt(max(1. - dot(aNor, aNor), 0.)), aNor.y);
  gl_Position = uVP * vec4(vP, 1.);
}
//@fragmento
#ifdef PASSE_SOMBRA
void main() {}
#else
#incluir mundo
#incluir mata
#incluir relva
in vec3 vP;
in vec3 vN;
in float vCopa;
in float vAberto;
out vec4 cor;
// camada, repetição por metro, força da normal, contraste
const vec4 MAT[11] = vec4[11](vec4(5, .25, .4, .5), vec4(5, .8, .3, .34), vec4(6, .5, .9, 1.), vec4(6, .25, 1., 1.1), vec4(7, .25, 1., 1.), vec4(4, .25, .7, .8), vec4(8, .125, 1.3, 1.1), vec4(4, .25, .5, .7), vec4(6, .25, .9, 1.), vec4(6, .25, .8, 1.), vec4(13, .25, .4, .6));
uniform sampler2D tPisada;
// areia pisada vem pronta do areia_assar. dois azulejos girados se revezam em mancha, senão a praia inteira tinha a mesma pegada de 5 em 5 m.
// xy = inclinação, z = altura (m), w = quanto do sol entra na cova
vec4 pisada(vec2 xz, float px) {
  const mat2 G = mat2(.54, .8417, -.8417, .54);
  vec2 a = xz / 4.8, b = G * xz / 4.2 + .31;
  float m = smoothstep(.42, .58, ruidoV(xz * .17 + 3.)), luz = 1.;
  vec4 p = texture(tPisada, a), q = texture(tPisada, b);
  p = vec4(mix(p.xy * 2. - 1., (q.xy * 2. - 1.) * G, m) * .9, mix(p.z, q.z, m) * .16 - .11, 1.);
#ifndef SOMBRA_LEVE
  // sol baixo: a beirada da cova faz sombra no fundo dela. é isso que separa buraco de pedrinha
  if (px < .03 && uSol.y > .02) {
    float deita = max(length(uSol.xz), 1e-3), mip = log2(max(px * 107., 1.));
    for (int k = 0; k < 2; k++) {
      float L = k == 0 ? .05 : .13;
      vec2 s = uSol.xz / deita * L;
      luz = min(luz, 1. - smoothstep(0., .014, mix(textureLod(tPisada, a + s / 4.8, mip).z, textureLod(tPisada, b + G * s / 4.2, mip).z, m) * .16 - .11 - p.z - L * uSol.y / deita));
    }
    luz = mix(luz, 1., smoothstep(.012, .03, px));
  }
#endif
  return vec4(p.xyz, luz);
}
// ruga que o vento penteia na duna. a crista é torta e abre forquilha, e do lado de sotavento a parede é mais em pé
vec2 ruga(vec2 p, float px) {
  const vec2 V = vec2(-.62, .785);
  float cabe = smoothstep(.05, .016, px);
  if (cabe <= 0.) return vec2(0);
  float f = dot(p, V) * 46. + ruidoV(p * .8) * 9. + ruidoV(p * vec2(2.9, 2.3) + 7.) * 3.4, c = cos(f + .6 * sin(f));
  return V * c * (c > 0. ? .2 : .32) * cabe * (.45 + .55 * ruidoV(p * .35 + 30.));
}
// marola de lagoa: três tamanhos de ruído andando com o vento. não precisa da soma de ondas do mar pra isso
vec2 marola(vec2 p, float px) {
  vec2 s = vec2(0), v = normalize(uVento.xy + 1e-3);
  float e = .55, a = 1.;
  for (int k = 0; k < 3; k++) {
    vec2 q = mat2(v.y, v.x, -v.x, v.y) * p * vec2(e * .55, e) + uTempo * vec2(.07, .5 + .3 * float(k)) + float(k) * 19.7;
    float h = ruidoV(q), some = smoothstep(.9, .3, px * e);
    s += (vec2(ruidoV(q + vec2(.2, 0)), ruidoV(q + vec2(0, .2))) - h) * a * some;
    e *= 2.7; a *= .8;
  }
  return s * mat2(v.y, v.x, -v.x, v.y);
}
// costão e morro de pedra: granito cinza, risco preto de água escorrida e mato agarrado onde a pedra dá uma folga.
// a foto aérea sozinha não presta aqui: pegou o Aghá na sombra e o morro virava um cone de plástico azul
vec3 pedra(vec3 foto, vec2 xz, float y, float px, inout vec3 n, out float mato) {
  float lado = smoothstep(-.2, .2, abs(n.x) - abs(n.z)), pe = smoothstep(.96, .72, n.y), risco = 0., soma = 0.;
  for (int k = 0; k < 3; k++) {
    float f = k == 0 ? .085 : k == 1 ? .27 : .9, vale = smoothstep(.7, .2, px * f) * (k == 0 ? 1. : .7);
    risco += vale * mix(ruidoV(vec2(xz.x, y * .09) * f + float(k) * 13.), ruidoV(vec2(xz.y, y * .09) * f + float(k) * 13. + 5.), lado);
    soma += vale;
  }
  risco /= max(soma, .01);
  vec2 q = xz * .031;
  float a = ruidoV(q), b = ruidoV(q * 3.1 + 7.), c = ruidoV(xz * .41), fino = smoothstep(.8, .2, px * .41), verde = foto.g * 2. / max(foto.r + foto.b, .01) - 1.;
  // ombro e barriga da pedra. a malha tem 8 m e alisava tudo
  vec2 g = vec2(ruidoV(q + vec2(.12, 0)) - a, ruidoV(q + vec2(0, .12)) - a) * 2.4 + vec2(ruidoV(q * 3.1 + 7. + vec2(.2, 0)) - b, ruidoV(q * 3.1 + 7. + vec2(0, .2)) - b) * 1.3;
  n = normalize(n - vec3(g.x, 0., g.y) * (.35 + .5 * pe));
  mato = smoothstep(.0, .045, a * .4 + b * .32 + mix(.5, c, fino) * .2 + mix(.5, ruidoV(xz * 1.3), smoothstep(.6, .15, px)) * .08 + clamp(verde * .9, -.06, .2) - mix(.38, .6, pe));
  vec3 r = mix(vec3(.118, .112, .105), vec3(.225, .205, .18), smoothstep(.25, .8, b * .6 + a * .4)) * (.76 + .48 * mix(.5, c, fino));
  r *= mix(1., .3, smoothstep(.5, .6, risco) * (.3 + .7 * pe));
  r = mix(r, vec3(.31, .285, .25), .45 * smoothstep(.36, .26, risco) * pe);
  vec3 m = mix(vec3(.04, .054, .017), vec3(.098, .098, .04), smoothstep(.3, .85, ruidoV(xz * .11 + 9.) * .6 + c * .4)) * (.6 + .8 * mix(.5, ruidoV(xz * 1.3), smoothstep(.5, .1, px)));
  return mix(r, m, mato) * mix(.82, 1.22, smoothstep(.01, .07, dot(foto, vec3(.3, .55, .15))));
}
void main() {
  float dist = length(vP);
  vec2 xz = vP.xz + uAtlas.xy, uv = xz * uAtlas.z;
  vec4 macro = texture(tCor, uv);
  vec3 n = normalize(vN);
  float alt = textureLod(tAltura, uv + .5 / 1024., 0.).r, perto = smoothstep(260., 60., dist);
  // a borda entre dois pisos é torta de propósito. quadradinho de 8 m ninguém merece
  vec2 torto = vec2(ruidoV(xz * .33) + ruidoV(xz * 1.7) * .4, ruidoV(xz * .33 + 71.) + ruidoV(xz * 1.7 + 31.) * .4) - .7;
  float fino = smoothstep(90., 30., dist);
  if (fino > 0.) torto += fino * (vec2(ruidoV(xz * 6.3), ruidoV(xz * 6.3 + 17.)) * .17 + vec2(ruidoV(xz * 19.), ruidoV(xz * 19. + 5.)) * .1 - .135);
  int k = int(textureLod(tPiso, uv + (torto * 9. + (grao(gl_FragCoord.xy + 5.588 * mod(uQuadroN, 8.)) - .5) * mix(1.6, .25, fino)) * uAtlas.z, 0.).r * 255. + .5);
  vec4 pele = textureLod(tLuz, uv, 0.);
  float px = max(length(dFdx(xz)), length(dFdy(xz))), lago = 0.;
  if (alt > uAtlas.w) {
    // rio, açude e lagoa. a margem sai da média dos quatro vizinhos, senão vira escada de 8 m
    vec2 g = uv * 1024. - .5, f = fract(g);
    ivec2 i = ivec2(floor(g));
    vec4 a = vec4(texelFetch(tPiso, i & 1023, 0).r, texelFetch(tPiso, (i + ivec2(1, 0)) & 1023, 0).r, texelFetch(tPiso, (i + ivec2(0, 1)) & 1023, 0).r, texelFetch(tPiso, (i + 1) & 1023, 0).r);
    a = step(a, vec4(.002));
    lago = mix(mix(a.x, a.y, f.x), mix(a.z, a.w, f.x), f.y) + torto.x * .3 - .08;
    if (pele.g > .04) lago = 0.;
    if (k == 0) k = pele.g > .04 ? 1 : 9;
  }
  // na beira da baía o avião fotografou água, e a margem vinha pintada de mar. ali é pedra jogada, lodo ou capim
  if (k > 1 && alt < 3.4) {
    float mar = smoothstep(.05, .08, (macro.b - macro.r) / max(macro.r + macro.g + macro.b, .01)) * step(macro.g, macro.b + .02) * smoothstep(3.4, 2.4, alt);
    if (mar > 0.) {
      if (k != 9 && mar > .5 && alt < 1.1 + torto.x * .5) k = 6;
      macro.rgb = mix(macro.rgb, (k == 9 ? vec3(.24, .225, .17) : k == 6 ? vec3(.34, .33, .31) : k == 7 || k == 10 ? vec3(.4, .39, .36) : vec3(.25, .285, .18)) * (.75 + .5 * ruidoV(xz * .35)), mar);
    }
  }
  macro.rgb = semLona(macro.rgb, k);
  vec4 mt = MAT[min(k, 10)];
  Material m;
  m.oc = macro.a; m.f0 = .035; m.espelha = 0.;
  m.cor = macro.rgb * macro.rgb * .25 + macro.rgb * .62;
  float ingreme = smoothstep(.86, .7, n.y);
  // ortofoto puxa tudo pro cinza azulado (neblina do avião). aqui o verde volta a ser verde
  float lum = dot(m.cor, vec3(.3, .55, .15)), tufo = ruidoV(xz * .12) * .6 + ruidoV(xz * .5) * .4;
  if (k == 7) m.cor = mix(m.cor, mix((lum * .55 + .085) * mix(vec3(1.13, 1., .75), vec3(1.24, 1., .64), smoothstep(3., 9., pele.b * 16. - 4.)), lum * vec3(.9, 1.1, .42), smoothstep(.52, .62, tufo)), .72);
  else if (k != 6 && k > 1) m.cor = relva(macro.rgb, xz, k);
  if (k == 8 || k == 2 || k == 3) {
    // pasto de morro: boi anda em curva de nível e deixa degrau de terra batida. mancha seca no ombro, verde no fundo da grota
    // regular e larga ela virava curva de nível de mapa: a trilha afina, some, junta com a de baixo e só aparece onde o gado passa todo dia
    float rampa = smoothstep(.975, .91, n.y) * smoothstep(.62, .78, n.y), q = ruidoV(xz * .13), sobe = alt * 1.05 + (ruidoV(xz * .031) - .5) * 5.6 + (q - .5) * 1.9 + (ruidoV(xz * .61) - .5) * .3, passo = fwidth(alt) * 1.05;
    float f = fract(sobe), l = mix(.1, .3, ruidoV(xz * .29 + 19.)), gado = smoothstep(.0, .05, f) * smoothstep(l, l * .5, f) * smoothstep(.5, .72, ruidoV(xz * .021 + 3.) * .55 + ruidoV(xz * .37 + 11.) * .25 + q * .2) * smoothstep(.36, .08, passo) * rampa;
    float chapa = ruidoV(xz * .017 + 50.) * .6 + ruidoV(xz * .051 + 8.) * .4;
    m.cor *= mix(vec3(1), mix(vec3(.8, .86, .74), vec3(1.22, 1.1, .86), smoothstep(.3, .7, chapa)), .8 * smoothstep(12., 70., dist));
    m.cor = mix(m.cor * (1. - .3 * gado), mix(vec3(.165, .118, .07), m.cor * 1.25, .45), gado * .6);
  }
  // chão de mangue: lama preta, lisa, com poça da última maré e pau de raiz espetado. onde tem capim não é mangue
  float lama = k == 9 && alt < 1.5 ? smoothstep(.07, .01, pele.a) * smoothstep(1.5, 1.3, alt) : 0.;
  if (lama > 0.) m.cor = mix(m.cor, mix(vec3(.03, .026, .02), vec3(.066, .055, .04), smoothstep(.3, .75, tufo)) * (.8 + .4 * ruidoV(xz * 2.3)), lama);
  float agarra = 0.;
  if (k == 6) m.cor = pedra(macro.rgb, xz, alt, px, n, agarra);
  // pátio: a foto aérea conta se é cimento ou asfalto cansado
  float claro = 0., fofa = 0., solta = 0., cava = 1.;
  if (k == 10) {
    // carro parado e sombra de árvore da foto viravam borrão preto no pátio: vale a cor média do pedaço e só um resto do detalhe
    vec3 calma = semLona(textureLod(tCor, uv, 3.5).rgb, 10);
    calma = calma * calma * .25 + calma * .62;
    float media = dot(calma, vec3(.3, .55, .15));
    m.cor = calma * clamp(lum / max(media, .01), .82, 1.25); lum = dot(m.cor, vec3(.3, .55, .15));
    claro = smoothstep(.1, .19, media);
    m.cor = mix(lum * mix(vec3(.96, .98, 1.), vec3(1.07, 1.02, .92), claro) * mix(.8, 1., claro), m.cor, .3);
    mt = claro > .5 ? MAT[10] : vec4(1, .4, .7, 1.);
  }
  // fundo de praia: o vento cobre tudo de areia e a restinga rasteira segura o que dá
  if (k == 1 || (k != 0 && k != 6 && pele.g > .03)) {
    // de perto a moita se desfia em folha. borda lisa parecia tinta escorrida
    float desfia = perto > 0. ? smoothstep(45., 12., dist) * ((ruidoV(xz * 7.3) - .5) * .13 + (ruidoV(xz * 21.) - .5) * .13) : 0.;
    vec2 r = restinga(xz, pele.g, seguraAreia(k, lum) + desfia);
    float cobre = k == 1 ? 1. : r.x, tem = r.y * smoothstep(1.6, 2.6, alt - uAtlas.w) * cobre;
    vec3 seca = vec3(1.17, .98, .73) * (k == 1 ? clamp(lum * 1.4, .38, .54) : .44) * (.88 + .24 * ruidoV(xz * .09));
    m.cor = mix(m.cor, seca, cobre * (k == 1 ? .85 : 1.));
    if (cobre > .5) { solta = 1.; mt = MAT[1]; fofa = smoothstep(.55, 1.5, alt - uAtlas.w) * (.45 + .55 * smoothstep(.3, .6, ruidoV(xz * .045 + 60.))); }
    m.cor = mix(m.cor, rasteira(xz), tem * .88);
    if (tem > .5) { mt = MAT[2]; fofa = solta = 0.; }
  }
  // vão entre duas pistas é poeira com asfalto esfarelado. grama ali virava lasca verde no meio da rua
  float beira = smoothstep(.45, .1, pele.b * 16. - 4.);
  if (beira > 0.) { vec3 f = macro.rgb * macro.rgb * .25 + macro.rgb * .62; m.cor = mix(m.cor, mix(vec3(dot(f, vec3(.3, .55, .15))), f, .4) * .55, beira); }
  m.cor *= .9 + .2 * ruidoV(xz * .21) * perto + .1 * (1. - perto);
  m.rug = .92;
  float baixo = .5;
  if (perto > 0.) {
    vec4 d = detalhe(xz * mt.y, mt.x);
#ifndef SOMBRA_LEVE
    vec2 g = mat2(.8, .6, -.6, .8) * xz * mt.y * .37;
    vec4 d2 = detalhe(g, mt.x);
    d = mix(d, vec4(d2.xy, mat2(.8, -.6, .6, .8) * d2.zw), smoothstep(.35, .65, ruidoV(xz * .17 + 9.)) * .85);
#endif
    // gramado e pasto têm moita em cima de moita: um tamanho só de mancha é tinta
    if (k == 2 || k == 8) d.x *= mix(1., clamp(detalhe(mat2(.6, .8, -.8, .6) * xz * .11, 6.).x, .5, 1.6), .75);
    if (ingreme > .01) {
      vec4 r = abs(n.x) > abs(n.z) ? detalhe(vec2(xz.y, -vP.y - uAltCam) * .125, 8.) : detalhe(vec2(xz.x, -vP.y - uAltCam) * .125, 8.);
      d = mix(d, r, ingreme);
    }
    m.cor *= mix(1., mix(1., d.x, mt.w), perto);
    if (k == 10 || k == 7) {
      // junta de dilatação, placa de cada cor, óleo pingado e capim que nasce onde ninguém passa
      vec2 w = mat2(.92, .39, -.39, .92) * xz / 3.4, q = .5 - abs(fract(w) - .5);
      float junta = min(q.x, q.y) * 3.4, risco = clamp((.012 + px - junta) / px, 0., 1.) * min(.024 / px, 1.) * claro, sujo = ruidoV(xz * .8) * .6 + ruidoV(xz * 2.7) * .4;
      m.cor *= mix(1., (.88 + .24 * acaso(floor(w))) * (1. - .6 * risco), perto * step(9.5, float(k))) * (1. - .34 * smoothstep(.56, .78, sujo) * perto);
      if (dist < 60.) {
        float b = racha(xz * (k == 10 ? .36 : 1.7) + .06 * vec2(ruidoV(xz * 1.9), ruidoV(xz * 1.9 + 7.))), aa = max(fwidth(b), .002);
        m.cor *= 1. - (k == 10 ? .55 : .3 * smoothstep(.965, .99, n.y) * smoothstep(9., 4., pele.b * 16. - 4.)) * smoothstep(60., 30., dist) * smoothstep(.016 + aa, .004, b) * smoothstep(.4, .62, ruidoV(xz * .11 + 13.));
      }
      m.cor = mix(m.cor, relva(macro.rgb, xz, 8) * (.6 + d.x * .5), perto * smoothstep(.5, .72, baldio(xz) + (dist < 30. ? (ruidoV(xz * 17.) - .5) * .16 : 0.) + (k == 7 ? .02 : .2 * smoothstep(.16, .0, junta) * claro - .1)) * .85);
    }
    vec2 inclina = d.zw * mt.z;
    if (fofa > 0. && px < .25) {
      // longe do calçadão quase ninguém pisa, aí quem desenha é o vento
      float duna = smoothstep(3.5, 7., alt - uAtlas.w) * smoothstep(.05, .0, pele.r) * .85;
      vec4 pe = pisada(xz, px);
      float forca = fofa * (1. - duna);
      inclina -= pe.xy * forca + ruga(xz, px) * (.2 + .8 * duna) * fofa;
      m.cor *= 1. + clamp(pe.z * 2.2, -.12, .04) * forca;
      m.oc *= 1. + clamp(pe.z * 5., -.32, 0.) * forca;
      cava = 1. - (1. - pe.w) * forca;
    }
    // grão: areia daqui tem pinta preta de monazita e caco de concha. sem isso, de perto, virava massa corrida
    float miudo = solta * smoothstep(.022, .006, px);
    if (miudo > 0.) {
      vec2 q = fract(xz / 8.) * 8., w = q * 17., c = floor(w), s = acaso2(c + 3.), o = w - c - .5 - (s - .5) * .5;
      float gr = acaso(floor(q * 210.)), bolo = ruidoV(q * 31.), t = ruidoV(q * 90.);
      m.cor *= 1. + miudo * (.24 * (t - .5) + .16 * (bolo - .5) + (gr > .965 ? -.42 : gr < .02 ? .3 : 0.));
      inclina += (vec2(ruidoV(q * 31. + vec2(.35, 0)), ruidoV(q * 31. + vec2(0, .35))) - bolo) * .55 * miudo * (.35 + .65 * fofa);
      // caco oval, torto e raro. quadradinho entregava a grade na hora
      float a = s.x * 6.28, sorte = acaso(c + 7.), tam = mix(.05, .17, s.y * s.y);
      o = mat2(cos(a), -sin(a), sin(a), cos(a)) * o;
      float casca = smoothstep(tam + px * 17., tam - px * 9., length(o * vec2(1., 1.5 + s.x))) * step(sorte, .045) * miudo;
      m.cor = mix(m.cor, sorte > .03 ? vec3(.11, .085, .065) : sorte > .012 ? vec3(.6, .54, .45) : vec3(.5, .36, .27), casca * .85);
    }
    m.n = torce(n, inclina * perto);
    m.rug = clamp(.95 - d.y * .12, .4, 1.);
    m.oc *= mix(1., .7 + .3 * smoothstep(.0, .5, d.y), perto);
    baixo = d.y;
  } else m.n = n;
#ifdef CAPIM
  // embaixo do capim é escuro. chão claro ali deixava cada touceira parecendo recorte de cartolina
  if (k > 0 && k < 10 && dist < CAPIM) {
    float h = capim(pele, k, xz, lum, alt - uAtlas.w).x * smoothstep(1., .5, dist / (CAPIM * (k == 2 ? .3 : 1.))), junto = smoothstep(.45, .1, dist / CAPIM);
    m.cor = mix(m.cor, m.cor * vec3(.62, .5, .42) + vec3(.012, .009, .004), smoothstep(.0, .26, h) * mix(.35, .8, junto));
    m.oc *= 1. - .3 * smoothstep(.0, .3, h) * junto;
  }
#endif
  // onde a árvore de verdade já parou de ser desenhada, o chão vira copa
  float so = smoothstep(ALCANCE * .62, ALCANCE * .95, dist), copa = max((k == 4 ? smoothstep(.42, .56, n.y) : k == 3 ? .6 * (1. - ingreme * .7) : 0.) * so, smoothstep(.3, 2.4, vCopa));
  // com árvore por cima, isso aqui é só o vão entre as copas
  if (copa > 0.) { vec3 nc = n, a = mataLonge(xz, normalize(vP), dist, float(k == 9), nc) * mix(.7, 1., so); m.cor = mix(m.cor, a, copa); m.n = normalize(mix(m.n, nc, copa)); m.oc = mix(m.oc, 1., copa); }
  // mata não devolve sol igual parede: folha faz sombra em folha
  if (k == 4 || k == 3 || k == 9) m.oc *= mix(.84, 1., copa);
  if (k == 2 || k == 8) m.cor *= .9;
  // areia onde a onda lambe fica escura e lisa
  float sobe = alt - uAtlas.w, lambe = smoothstep(uMar.x * .55 * vAberto + mix(.22, .55, vAberto), .1 * vAberto, sobe - .25 * ruidoV(xz * .05) * vAberto) * step(sobe, 3.);
  if (lambe > 0. && alt < 6.) {
    m.cor *= mix(1., .52, lambe);
    m.rug = mix(m.rug, k == 1 ? .16 : k == 9 ? .3 : .45, lambe * lambe);
    m.n = normalize(mix(m.n, n, lambe * (k == 1 ? .8 : .25)));
    m.f0 = .025;
  }
  if (lama > 0. && vCopa < .5) {
    float poca = smoothstep(.56, .66, ruidoV(xz * .31 + 5.) * .7 + ruidoV(xz * 1.3) * .3) * lama;
    m.cor *= 1. - .45 * poca;
    m.rug = mix(m.rug, mix(.58, .08, poca), lama);
    m.n = normalize(mix(m.n, n, max(poca * .97, lama * .3)));
    m.f0 = .022;
    m.oc *= 1. - .62 * lama; // copa fechada em cima: ali quem aparece no espelho da poça é folha, céu quase nada
  }
  // linha da maré: alga, graveto e tampinha que a última onda grande largou
  if (k == 1 && dist < 90. && lambe < .9) {
    float linha = abs(sobe - uMar.x * .55 * vAberto - .66 - .3 * ruidoV(xz * .06) - .1 * ruidoV(xz * .6)), alga = smoothstep(.1, .01, linha) * smoothstep(.5, .66, ruidoV(xz * 4.3) * .55 + ruidoV(xz * 15.) * .45);
    m.cor = mix(m.cor, vec3(.055, .04, .02) * (.7 + .8 * ruidoV(xz * 31.)), alga * .8 * smoothstep(90., 45., dist));
  }
  if (k < 2) baixo = 3.; // areia bebe a chuva, não faz poça
  molhar(m, xz, k == 6 ? .5 : .8, baixo, smoothstep(.8, .97, n.y) * (k == 7 || k == 5 || k == 10 ? 1. : .55));
  if (lago > .3) {
    float agua = smoothstep(.5 - .02 - px * .08, .5 + .02 + px * .08, lago), funda = smoothstep(.5, .85, lago);
    m.cor = mix(m.cor * mix(1., .4, smoothstep(.3, .5, lago)), mix(vec3(.05, .046, .026), vec3(.014, .021, .013), funda) + macro.rgb * macro.rgb * .1, agua);
    vec2 o = marola(xz, px) * (.05 + .016 * min(uVento.z, 9.)) * mix(.4, 1., funda);
    if (uChuva > .02) o += aneis(xz).xy * .16 * min(uChuva * 1.6, 1.);
    m.n = normalize(mix(m.n, vec3(o.x, 1., o.y), agua));
    m.rug = mix(m.rug, .05 + .1 * smoothstep(40., 500., dist), agua);
    m.f0 = mix(m.f0, .02, agua);
    // reflexo rasteiro pega a outra margem, não o céu. onde o SSR não alcança, pelo menos escurece
    m.oc = mix(m.oc, mix(1., .38, smoothstep(.22, .05, reflect(normalize(vP), m.n).y)), agua);
    m.espelha = max(m.espelha, agua) + step(.02, agua);
    n = normalize(mix(n, vec3(0, 1, 0), agua));
  }
  // morro de raspão no sol fazia listra de sombra nele mesmo: afasta mais quanto maior o quadradinho da cascata
  float raspa = 1. - clamp(dot(n, uSol.xyz), 0., 1.);
  float sol = sombraMapa(vP + n * raspa * (dist > uSombraLim.y ? 2.2 : dist > uSombraLim.x ? .5 : 0.), n) * sombraNuvem(vP) * cava;
  vec3 c = acender(m, vP, sol, pele.r * 1.7);
  cor = vec4(neblina(c, vP), 0.);
}
#endif
// RNCWEB
