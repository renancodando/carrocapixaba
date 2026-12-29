// ar entre a câmera e a coisa, fatiado em 3D. RNCWEB
#incluir quadro
uniform sampler3D tAereo;
#define ALCANCE_AR 60000.
vec3 aereoUV(vec3 d, float dist) {
  float h = max(length(d.xz), 1e-4);
  float c = dot(d.xz / h, normalize(uSol.xz + 1e-5));
  return vec3(sqrt(clamp(.5 - .5 * c, 0., 1.)), .5 + .5 * sign(d.y) * sqrt(abs(d.y)), sqrt(min(dist / ALCANCE_AR, 1.)));
}
// névoa física por cima de qualquer coisa: o ar do litoral tem cor, e à distância ele manda na cena
vec3 neblina(vec3 cor, vec3 p) {
  float dist = length(p);
  vec3 uvw = aereoUV(p / max(dist, 1e-3), dist);
  vec4 a = texture(tAereo, vec3(uvw.xy * (31. / 32.) + .5 / 32., uvw.z * (23. / 24.) + .5 / 24.));
  float perto = min(dist / 40., 1.);
  return cor * mix(1., a.a, perto) + a.rgb * uSolCor.w * perto;
}
