// Lona, guarda-sol e telhado que a foto aérea pegou não são cor de chão: sem esse freio a areia saía rosa e a terra roxa. Barranco vermelho daqui quase não tem azul, é assim que ele escapa.
vec3 semLona(vec3 c, int k) {
  return min(c, c.g * (k == 1 ? vec3(1.34, 1., .86) : k == 5 ? vec3(mix(1.95, 1.28, smoothstep(.45, .72, c.b / max(c.g, 1e-3))), 1., .72) : k == 6 ? vec3(1.5, 1., 1.) : k == 7 || k == 10 ? vec3(1.24, 1., 1.02) : vec3(1.18, 1., .76)));
}
// Cor de gramado, pasto e capoeira. Chão e tufo bebem daqui, senão um flutua em cima do outro com cor de outro bairro.
vec3 relva(vec3 macro, vec2 xz, int k) {
  vec3 c = macro * macro * .25 + macro * .62;
  float lum = dot(c, vec3(.3, .55, .15)), tufo = ruidoV(xz * .12) * .6 + ruidoV(xz * .5) * .4;
  if (k == 2 || k == 8) c = mix(c, lum * mix(vec3(.82, 1.1, .33), vec3(1.16, 1.06, .48), tufo * tufo), .86);
  else if (k == 3 || k == 4 || k == 9) c = mix(c, mix(vec3(.098, .078, .044), vec3(.066, .098, .03), smoothstep(.34, .6, tufo + (k == 4 ? -.06 : .08))) * clamp(.72 + lum * 5., .8, 1.45), .78);
  if (k == 2 || k == 8 || k == 9) c = mix(c, vec3(dot(c, vec3(.4, .5, .1))) * vec3(1.5, 1.28, .62), .5 * smoothstep(.45, .8, ruidoV(xz * .19 + 4.) * .6 + ruidoV(xz * .9) * .4));
  return k == 2 || k == 8 ? c * max(1., .062 / max(dot(c, vec3(.3, .55, .15)), .012)) : c;
}
// quanto a areia da praia engoliu o chão daqui (x) e quanto a restinga segurou de volta (y)
vec2 restinga(vec2 xz, float areia, float soma) {
  float r = ruidoV(xz * .07 + 21.) * .55 + ruidoV(xz * .31) * .28 + ruidoV(xz * 1.9) * .17;
  return vec2(smoothstep(.0, .3, areia * 1.1 - .1 + (ruidoV(xz * .16) - .5) * .5 + (ruidoV(xz * 1.3) - .5) * .2), smoothstep(.5, .6, r + soma));
}
float gosta(int k) { return k == 2 ? .2 : k == 3 || k == 9 || k == 4 ? .1 : .04; }
// altura do capim em metros. o tufo nasce por ela e o chão escurece por ela, senão a carta aparece cortada no claro
// pele: poste, areia, distância até a rua e altura do capim, do jeito que o beira.js empacota
float beira(vec4 pele, vec2 xz) { return pele.b * 16. - 4. + (ruidoV(xz * 1.1) - .5) * 1.2; }
float capim(vec4 pele, int k, vec2 xz) {
  float m = pele.a * 1.2, b = beira(pele, xz);
  if (m < .02 || b < 0.) return 0.;
  if (pele.g > .03) { vec2 q = restinga(xz, pele.g, gosta(k)); m *= mix(1., q.y, q.x); }
  // na beira o pneu pisa e a roçadeira passa, dali pra dentro é por conta dele
  return min(m, .1 + .15 * b) * smoothstep(0., .7, b) * smoothstep(.14, .42, ruidoV(xz * .35));
}
// RNCWEB
