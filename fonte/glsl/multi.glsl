//@fragmento
// luz que quicou várias vezes no ar. sem isso o céu do entardecer fica com cara de filtro barato. RNCWEB
#incluir atmosfera
in vec2 vUV;
out vec4 cor;
void main() {
  vec2 uv = clamp((vUV * 32. - .5) / 31., 0., 1.);
  float mu = uv.x * 2. - 1.;
  vec3 o = vec3(0, R0 + .01 + uv.y * (R1 - R0 - .02), 0), s = vec3(sqrt(1. - mu * mu), mu, 0), L = vec3(0), F = vec3(0);
  for (int k = 0; k < 64; k++) {
    float z = 1. - (float(k) + .5) / 32., a = 2.39996323 * float(k), r = sqrt(1. - z * z);
    vec3 d = vec3(r * cos(a), z, r * sin(a));
    float tc = esfera(o, d, R0), tmax = tc > 0. ? tc : esfera(o, d, R1), dt = tmax / 20.;
    vec3 T = vec3(1);
    for (int i = 0; i < 20; i++) {
      vec3 p = o + d * (float(i) + .5) * dt, dr, ext;
      float dm;
      meio(max(length(p) - R0, 0.), dr, dm, ext);
      vec3 Tp = exp(-ext * dt), disp = dr + dm, fonte = transAstro(p, s) * disp / (4. * PI_A);
      L += T * (fonte - fonte * Tp) / max(ext, 1e-7);
      F += T * (disp - disp * Tp) / max(ext, 1e-7);
      T *= Tp;
    }
    if (tc > 0.) {
      vec3 p = o + d * tc;
      L += T * transAstro(p * 1.00001, s) * max(dot(normalize(p), s), 0.) * .16 / PI_A;
    }
  }
  L /= 64.;
  F /= 64.;
  cor = vec4(L / (1. - F), 1.);
}
