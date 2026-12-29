#incluir quadro
#incluir ruido
uniform sampler2DShadow tSombra;
uniform sampler2D tNuvemSombra;
const vec2 DISCO[4] = vec2[4](vec2(-.326, -.406), vec2(-.84, .474), vec2(.896, .212), vec2(.363, -.814));
float sombraNuvem(vec3 p) {
  vec2 uv = (p.xz + uNuvem.xy) * uNuvem.z;
  return mix(1., texture(tNuvemSombra, uv).r, uNuvem.w);
}
// as três cascatas moram no msm atlas 2x2, dá pra resolver com uma textura só
float sombraMapa(vec3 p, vec3 n) {
  float d = length(p);
  if (d > uSombraLim.z) return 1.;
  int c = d < uSombraLim.x ? 0 : d < uSombraLim.y ? 1 : 2;
  float ndl = clamp(dot(n, uSol.xyz), 0., 1.);
  float desl = (c == 0 ? .035 : c == 1 ? .12 : .5) * (1.35 - ndl);
  vec3 q = (uMSombra[c] * vec4(p + n * desl, 1.)).xyz;
  float g = grao(gl_FragCoord.xy + 5.588238 * mod(uQuadroN, 8.)) * 6.2831853;
  vec2 cs = vec2(cos(g), sin(g)) * uSombraLim.w * (c == 0 ? 1.7 : 1.15);
  mat2 r = mat2(cs.x, cs.y, -cs.y, cs.x);
  vec2 mn = vec2(c == 1 ? .5 : 0., c == 2 ? .5 : 0.) + .003, mx = mn + .494;
  float s = 0.;
#ifdef SOMBRA_LEVE
  s = texture(tSombra, vec3(clamp(q.xy + r * DISCO[0], mn, mx), q.z));
#else
  for (int i = 0; i < 4; i++) s += texture(tSombra, vec3(clamp(q.xy + r * DISCO[i], mn, mx), q.z));
  s *= .25;
#endif
  return mix(s, 1., smoothstep(uSombraLim.z * .85, uSombraLim.z, d));
}
// RNCWEB
