// mata de longe: cada copa é uma bola de verdade, achada no raio do olho. pintada no chão, em encosta ela virava escama de peixe. RNCWEB
// mangue: 1 = copa miúda, toda da mesma cor, que lá só cresce uma árvore
vec3 mataLonge(vec2 xz, vec3 v, float dist, float mangue, inout vec3 n) {
  float miudo = smoothstep(4200., 1500., dist), h = ruidoV(xz * .034 + 9.), k = ruidoV(xz * .0085 + 4.), base = k * .5 + h * .4;
  vec3 a0 = mix(vec3(.03, .05, .016), vec3(.052, .066, .022), mangue), a1 = mix(vec3(.078, .102, .035), vec3(.086, .102, .034), mangue), a = mix(a0, a1, clamp(base + .05, 0., 1.)) * .56;
  if (miudo <= 0.) return a;
  const float CELA = 7.6;
  float folha = ruidoV(xz * .43 + 31.) * .55 + ruidoV(xz * 1.1) * .45, some = smoothstep(1500., 500., dist), desce = 1. / max(n.y, .35);
  vec2 c = floor((xz - v.xz * 3.6) / CELA);
  float acha = 1e9, sorte = 0.;
  vec3 fora = vec3(0, 1, 0);
  for (int i = 0; i < 9; i++) {
    vec2 q = c + vec2(i % 3, i / 3) - 1.;
    vec3 s = acaso3(q);
    vec2 g = (q + .5 + (s.xy - .5) * .8) * CELA - xz;
    float R = 3.7 + 2.5 * s.z * s.z, z = -dot(n.xz, g) * desce + (s.z - .75) * 2.6;
    vec3 o = vec3(g.x, z, g.y);
    float b = dot(o, v), e = R * R * (1. + (folha - .5) * 1.1 * some) - dot(o, o) + b * b;
    if (e <= 0.) continue;
    float t = b - sqrt(e);
    if (t < acha) { acha = t; fora = (v * t - o) / R; sorte = fract(s.z * 7.31 + s.x * 3.7); }
  }
  float cheio = step(acha, 1e8), alto = dot(fora, n) * .45 + fora.y * .55;
  vec3 b = mix(a0, a1, clamp(base + (sorte - .5) * .5 + .05, 0., 1.));
  // embaúba prateada, quaresmeira, galho seco: mata de verdade nunca é de uma cor só
  if (mangue < .5) b = sorte > .992 ? vec3(.09, .062, .076) : sorte > .94 ? vec3(.105, .122, .078) : b;
  b *= mix(.1, (.16 + .98 * smoothstep(-.35, .95, alto)) * mix(1., .55 + .9 * folha, some), cheio);
  n = normalize(mix(n, fora + n * .35 + vec3(folha - .5, 0., .5 - folha) * some * .7, miudo * cheio));
  return mix(a, b, miudo);
}
