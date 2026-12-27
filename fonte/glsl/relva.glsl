// Cor de gramado, pasto e capoeira. Chão e tufo bebem daqui, senão um flutua em cima do outro com cor de outro bairro.
vec3 relva(vec3 macro, vec2 xz, int k) {
  vec3 c = macro * macro * .25 + macro * .62;
  float lum = dot(c, vec3(.3, .55, .15)), tufo = ruidoV(xz * .12) * .6 + ruidoV(xz * .5) * .4;
  if (k == 2 || k == 8) c = mix(c, lum * mix(vec3(.82, 1.1, .33), vec3(1.16, 1.06, .48), tufo * tufo), .86);
  else if (k == 3 || k == 4 || k == 9) c = mix(c, mix(vec3(.098, .078, .044), vec3(.066, .098, .03), smoothstep(.34, .6, tufo + (k == 4 ? -.06 : .08))) * clamp(.72 + lum * 5., .8, 1.45), .78);
  if (k == 2 || k == 8 || k == 9) c = mix(c, vec3(dot(c, vec3(.4, .5, .1))) * vec3(1.5, 1.28, .62), .5 * smoothstep(.45, .8, ruidoV(xz * .19 + 4.) * .6 + ruidoV(xz * .9) * .4));
  return k == 2 || k == 8 ? c * max(1., .062 / max(dot(c, vec3(.3, .55, .15)), .012)) : c;
}
// RNCWEB
