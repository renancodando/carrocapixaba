// lê os dois mapas de nuvem e mistura. RNCWEB
#incluir ceu_mapa
uniform sampler2D tNuvemA;
uniform sampler2D tNuvemB;
uniform vec4 uDesl; // quanto cada foto do céu andou desde que foi tirada (km): A.xz, B.xz
uniform vec4 uMist; // peso da B, altura média da camada, fator do A, fator do B
vec4 nuvemEm(vec3 d) {
  float y = max(d.y, .0015), b = 6360. * y, c = -uMist.y * (12720. + uMist.y), t = -c / (b + sqrt(b * b - c));
  vec3 p = vec3(d.x, y, d.z) * t;
  vec4 a = textureLod(tNuvemA, ceuUV(normalize(p + vec3(uDesl.x, 0, uDesl.y))), 0.), e = textureLod(tNuvemB, ceuUV(normalize(p + vec3(uDesl.z, 0, uDesl.w))), 0.);
  a.rgb *= uMist.z;
  e.rgb *= uMist.w;
  return mix(a, e, uMist.x);
}
