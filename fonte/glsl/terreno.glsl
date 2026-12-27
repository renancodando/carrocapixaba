#incluir quadro
layout(location = 0) in vec2 aGrade;
layout(location = 1) in float aAlt;
layout(location = 2) in vec2 aNor;
layout(location = 3) in float aCopa; // 1/20 m
uniform vec3 uBloco;
out vec3 vP;
out vec3 vN;
out float vCopa;
void main() {
  vec3 p = vec3(aGrade.x * 8., aAlt * .03125, aGrade.y * 8.) + uBloco;
  // mata vista de longe é um tapete só: o chão sobe até a copa e as árvores furam por cima
  vCopa = aCopa * .05 * smoothstep(110., 250., length(p.xz));
  p.y += vCopa;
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
in vec3 vP;
in vec3 vN;
in float vCopa;
out vec4 cor;
// camada, repetição por metro, força da normal, contraste
const vec4 MAT[11] = vec4[11](vec4(5, .25, .4, .5), vec4(5, .25, .5, .75), vec4(6, .5, .9, 1.), vec4(6, .25, 1., 1.1), vec4(7, .25, 1., 1.), vec4(4, .25, .7, .8), vec4(8, .125, 1.3, 1.1), vec4(4, .25, .5, .7), vec4(6, .25, .9, 1.), vec4(6, .25, .8, 1.), vec4(13, .25, .4, .6));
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
  vec4 mt = MAT[min(k, 10)];
  Material m;
  m.oc = macro.a; m.f0 = .035; m.espelha = 0.;
  m.cor = macro.rgb * macro.rgb * .25 + macro.rgb * .62;
  float ingreme = smoothstep(.86, .7, n.y);
  vec2 pele = textureLod(tLuz, uv, 0.).rg;
  // ortofoto puxa tudo pro cinza azulado (neblina do avião). aqui o verde volta a ser verde
  float lum = dot(m.cor, vec3(.3, .55, .15)), tufo = ruidoV(xz * .12) * .6 + ruidoV(xz * .5) * .4;
  if (k == 2 || k == 8) m.cor = mix(m.cor, lum * mix(vec3(.84, 1.08, .4), vec3(1.16, 1.06, .56), tufo * tufo), .62);
  else if (k == 3 || k == 4 || k == 9) {
    // do avião a copa tampa tudo e a foto sai preta. embaixo dela tem folha seca, capim e cipó
    vec3 sub = mix(vec3(.098, .078, .044), vec3(.066, .098, .03), smoothstep(.34, .6, tufo + (k == 4 ? -.06 : .08)));
    m.cor = mix(m.cor, sub * clamp(.72 + lum * 5., .8, 1.45), .78);
  }
  else if (k == 7) m.cor = mix(m.cor, mix((lum * .55 + .085) * vec3(1.12, 1., .84), lum * vec3(.9, 1.1, .42), smoothstep(.52, .62, tufo)), .72);
  // pasto e gramado: touceira viva, palha seca e terra batida aparecendo
  if (k == 2 || k == 8 || k == 9) {
    float seca = smoothstep(.45, .8, ruidoV(xz * .19 + 4.) * .6 + ruidoV(xz * .9) * .4);
    m.cor = mix(m.cor, vec3(dot(m.cor, vec3(.4, .5, .1))) * vec3(1.5, 1.28, .62), seca * .5);
  }
  if (k == 2 || k == 8) m.cor *= max(1., .062 / max(dot(m.cor, vec3(.3, .55, .15)), .012));
  // fundo de praia: o vento cobre tudo de areia e a restinga rasteira segura o que dá
  if (k == 1 || (k != 0 && k != 6 && pele.g > .03)) {
    float cobre = k == 1 ? 1. : smoothstep(.0, .3, pele.g * 1.1 - .1 + (ruidoV(xz * .16) - .5) * .5 + (ruidoV(xz * 1.3) - .5) * .2), seco = smoothstep(1.6, 2.6, alt - uAtlas.w);
    vec3 seca = vec3(1.17, .98, .73) * (k == 1 ? clamp(lum * 1.25, .3, .47) : .385) * (.86 + .28 * ruidoV(xz * .09));
    m.cor = mix(m.cor, seca, cobre * (k == 1 ? .85 : 1.));
    mt = cobre > .5 ? MAT[1] : mt;
    float r = ruidoV(xz * .07 + 21.) * .55 + ruidoV(xz * .31) * .28 + ruidoV(xz * 1.9) * .17, tem = smoothstep(.5, .6, r + (k == 2 ? .2 : k == 3 || k == 9 || k == 4 ? .1 : k > 1 ? .04 : -.1 + .5 * smoothstep(.26, .1, lum))) * seco * cobre;
    m.cor = mix(m.cor, mix(vec3(.075, .115, .03), vec3(.17, .165, .07), ruidoV(xz * .7 + 3.)) * (.7 + .6 * ruidoV(xz * 7.)), tem * .88);
    if (tem > .5) mt = MAT[2];
  }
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
    if (ingreme > .01) {
      vec4 r = abs(n.x) > abs(n.z) ? detalhe(vec2(xz.y, -vP.y - uAltCam) * .125, 8.) : detalhe(vec2(xz.x, -vP.y - uAltCam) * .125, 8.);
      d = mix(d, r, ingreme);
    }
    m.cor *= mix(1., mix(1., d.x, mt.w), perto);
    m.n = torce(n, d.zw * mt.z * perto);
    m.rug = clamp(.95 - d.y * .12, .4, 1.);
    m.oc *= mix(1., .7 + .3 * smoothstep(.0, .5, d.y), perto);
    baixo = d.y;
  } else m.n = n;
  // onde a árvore de verdade já parou de ser desenhada, o chão vira copa
  float so = smoothstep(ALCANCE * .62, ALCANCE * .95, dist), copa = max((k == 4 ? 1. : k == 3 ? .6 : 0.) * so * (1. - ingreme * .7), smoothstep(.3, 2.4, vCopa));
  // com árvore por cima, isso aqui é só o vão entre as copas
  if (copa > 0.) { vec3 nc = n, a = mataLonge(xz, dist, nc) * mix(.62, 1., so); m.cor = mix(m.cor, a, copa); m.n = normalize(mix(m.n, nc, copa)); m.oc = mix(m.oc, 1., copa); }
  // mata não devolve sol igual parede: folha faz sombra em folha
  if (k == 4 || k == 3 || k == 9) m.oc *= mix(.84, 1., copa);
  if (k == 2 || k == 8) m.cor *= .9;
  // areia onde a onda lambe fica escura e lisa
  float sobe = alt - uAtlas.w, lambe = smoothstep(uMar.x * .55 + .55, .1, sobe - .25 * ruidoV(xz * .05)) * step(sobe, 3.);
  if (lambe > 0. && alt < 6.) {
    m.cor *= mix(1., .52, lambe);
    m.rug = mix(m.rug, .16, lambe * lambe);
    m.n = normalize(mix(m.n, n, lambe * .8));
    m.f0 = .025;
  }
  if (k < 2) baixo = 3.; // areia bebe a chuva, não faz poça
  molhar(m, xz, k == 6 ? .5 : .8, baixo, smoothstep(.8, .97, n.y) * (k == 7 || k == 5 || k == 10 ? 1. : .55));
  float sol = sombraMapa(vP, n) * sombraNuvem(vP);
  vec3 c = acender(m, vP, sol, pele.r * 1.7);
  cor = vec4(neblina(c, vP), 0.);
}
#endif
// RNCWEB
