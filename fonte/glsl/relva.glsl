// Lona, guarda-sol e telhado que a foto aérea pegou não são cor de chão: sem esse freio a areia saía rosa e a terra roxa. Barranco vermelho daqui quase não tem azul, é assim que ele escapa.
vec3 semLona(vec3 c, int k) {
  return min(c, c.g * (k == 1 ? vec3(1.34, 1., .86) : k == 5 ? vec3(mix(1.95, 1.28, smoothstep(.45, .72, c.b / max(c.g, 1e-3))), 1., .72) : k == 6 ? vec3(1.5, 1., 1.) : k == 7 || k == 10 ? vec3(1.24, 1., 1.02) : vec3(1.18, 1., .76)));
}
// Cor de gramado, pasto e capoeira. Chão e tufo bebem daqui, senão um flutua em cima do outro com cor de outro bairro.
vec3 relva(vec3 macro, vec2 xz, int k) {
  vec3 c = macro * macro * .25 + macro * .62;
  float lum = dot(c, vec3(.3, .55, .15)), tufo = ruidoV(xz * .12) * .6 + ruidoV(xz * .5) * .4;
  if (k == 2 || k == 8) {
    // capim claro na foto é capim seco. sem esse freio o gramado de Itaúnas acendia feito marca-texto
    float seco = smoothstep(.1, .24, lum);
    lum = lum < .1 ? lum : .1 + .11 * (1. - exp((.1 - lum) * 6.));
    c = mix(c * min(1., lum / max(dot(c, vec3(.3, .55, .15)), 1e-3)), lum * mix(mix(vec3(.82, 1.1, .33), vec3(1.16, 1.06, .48), tufo * tufo), vec3(1.3, 1.02, .56), seco * .75), .86);
  }
  else if (k == 3 || k == 4 || k == 9) c = mix(c, mix(vec3(.098, .078, .044), vec3(.066, .098, .03), smoothstep(.34, .6, tufo + (k == 4 ? -.06 : .08))) * clamp(.72 + lum * 5., .8, 1.45), .78);
  if (k == 2 || k == 8 || k == 9) c = mix(c, vec3(dot(c, vec3(.4, .5, .1))) * vec3(1.5, 1.28, .62), .5 * smoothstep(.45, .8, ruidoV(xz * .19 + 4.) * .6 + ruidoV(xz * .9) * .4));
  return k == 2 || k == 8 ? c * max(1., .062 / max(dot(c, vec3(.3, .55, .15)), .012)) : c;
}
// quanto a areia da praia engoliu o chão daqui (x) e quanto a restinga segurou de volta (y)
vec2 restinga(vec2 xz, float areia, float soma) {
  float r = ruidoV(xz * .07 + 21.) * .55 + ruidoV(xz * .31) * .28 + ruidoV(xz * 1.9) * .17;
  return vec2(smoothstep(.0, .3, areia * 1.1 - .1 + (ruidoV(xz * .16) - .5) * .5 + (ruidoV(xz * 1.3) - .5) * .2), smoothstep(.5, .6, r + soma));
}
// salsa-da-praia, capim da areia e folha seca: a cor do que segura a duna
vec3 rasteira(vec2 xz) { return mix(vec3(.075, .115, .03), vec3(.17, .165, .07), ruidoV(xz * .7 + 3.)) * (.7 + .6 * ruidoV(xz * 7.)); }
// quanto de mato nasceu no chão batido da cidade
float baldio(vec2 xz) { return ruidoV(xz * .27 + 40.) * .7 + ruidoV(xz * 3.1) * .3; }
// areia escura na foto aérea é restinga vista de cima
float seguraAreia(int k, float lum) { return k == 1 ? -.1 + .5 * smoothstep(.26, .1, lum) : k == 2 ? .2 : k == 3 || k == 9 || k == 4 ? .1 : .04; }
// altura do capim em metros. o tufo nasce por ela e o chão escurece por ela, senão a carta aparece cortada no claro
// pele: poste, areia, distância até a rua e altura do capim, do jeito que o beira.js empacota
float beira(vec4 pele, vec2 xz) { return pele.b * 16. - 4. + (ruidoV(xz * 1.1) - .5) * 1.2; }
// acima: metros sobre o mar. lum: claridade do chão na foto. y da volta = é touceira de areia
vec2 capim(vec4 pele, int k, vec2 xz, float lum, float acima) {
  float m = pele.a * 1.2, b = beira(pele, xz), praia = 0.;
  if (b < 0.) return vec2(0);
  if (k == 1 || (pele.g > .03 && k != 6)) {
    vec2 q = restinga(xz, pele.g, seguraAreia(k, lum));
    praia = k == 1 ? 1. : q.x;
    m = mix(m, max(m, .17) * q.y * smoothstep(1.6, 2.6, acima), praia);
  }
  if (k == 7) m = max(m, .15 * smoothstep(.5, .72, baldio(xz) + .02));
  if (m < .02) return vec2(0);
  // na beira o pneu pisa e a roçadeira passa, dali pra dentro é por conta dele
  return vec2(min(m, .1 + .15 * b) * smoothstep(0., .7, b) * smoothstep(.14, .42, ruidoV(xz * .35)), praia);
}
// RNCWEB
