// mata de longe, copa por copa: a árvore mais alta ganha, e onde duas se encontram fica aquele vão preto. RNCWEB
vec3 mataLonge(vec2 xz, float dist, inout vec3 n) {
  float miudo = smoothstep(5600., 1400., dist), alto = -9., sorte = 0., h = ruidoV(xz * .034 + 9.), k = ruidoV(xz * .0085 + 4.);
  float perto = smoothstep(1700., 500., dist), folha = ruidoV(xz * .29 + 31.), ramo = ruidoV(xz * .27);
  vec2 p = xz * .112 + .5 * vec2(ruidoV(xz * .05), ruidoV(xz * .05 + 17.)) + (vec2(folha, ramo) - .5) * .62 * perto, c = floor(p - .5), topo = vec2(0);
  for (int i = 0; i < 4; i++) {
    vec2 q = c + vec2(i & 1, i >> 1);
    vec3 s = acaso3(q);
    vec2 d = p - q - .5 - (s.xy - .5) * .72;
    float a = s.z * .6 - dot(d, d) * 1.5;
    if (a > alto) { alto = a; topo = d; sorte = fract(s.z * 7.31 + s.x * 3.7); }
  }
  float galho = mix(.5, folha * .45 + ruidoV(xz * .83) * .55, perto);
  n = normalize(n + vec3(topo.x, 0., topo.y) * mix(.3, 1.5, miudo));
  vec3 a = mix(vec3(.03, .05, .016), vec3(.082, .106, .036), clamp(k * .45 + h * .35 + sorte * .5 - .16, 0., 1.));
  // embaúba prateada, quaresmeira, galho seco: mata de verdade nunca é de uma cor só
  a = mix(a, sorte > .988 ? vec3(.105, .068, .09) : sorte > .925 ? vec3(.145, .16, .115) : a, .75 * miudo);
  return a * mix(.86, (.2 + .92 * smoothstep(-.62, .3, alto)) * (.55 + .9 * galho), .3 + .7 * miudo);
}
