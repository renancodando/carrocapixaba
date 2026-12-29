// atmosfera do Hillaire (2020) enxuta. unidade: km. sol e lua usam o msm ar
const float R0 = 6360., R1 = 6460.;
uniform vec4 uAr;      // extinção mie no chão (1/km), altura de escala mie, albedo mie, g
uniform vec4 uAstro;   // direção do astro principal, w = força das nuvens sobre a luz direta no ar baixo
uniform vec4 uAstroCor;
// os números de sempre (680, 550 e 440 nm) deixam o ozônio passar vermelho demais e o crepúsculo vira magenta de boate.
// estes saíram de um ajuste contra 48 comprimentos de onda já convertidos pra sRGB: ferramentas/ceu/ajuste.py. ceu.js usa os mesmos
const vec3 RAY = vec3(7.076e-3, 14.272e-3, 32.714e-3);
const vec3 OZO = vec3(2.602e-3, 1.759e-3, .066e-3);
#define PI_A 3.14159265
// poeira e sal finos seguram mais o azul que o vermelho, por isso sol baixo fica laranja. gota de neblina é grande e segura tudo igual
vec3 tinta() { return mix(vec3(1), vec3(.88, 1., 1.24), smoothstep(.7, .13, uAr.x)); }
void meio(float h, out vec3 dispR, out vec3 dispM, out vec3 ext) {
  float dr = exp(-h / 8.), dm = exp(-h / uAr.y), doz = max(0., 1. - abs(h - 25.) / 15.);
  dispR = RAY * dr;
  vec3 em = (uAr.x * dm + 3.6e-3 * exp(-h / 1.2)) * tinta();
  dispM = em * uAr.z;
  ext = dispR + em + OZO * doz;
}
float esfera(vec3 o, vec3 d, float r) {
  float b = dot(o, d), c = dot(o, o) - r * r, k = b * b - c;
  if (k < 0.) return -1.;
  k = sqrt(k);
  float t0 = -b - k, t1 = -b + k;
  return t0 > 0. ? t0 : t1;
}
vec2 transUV(float h, float mu) {
  float H = sqrt(R1 * R1 - R0 * R0), r = R0 + h, rho = sqrt(max(r * r - R0 * R0, 0.));
  float d = max(0., -r * mu + sqrt(max(r * r * (mu * mu - 1.) + R1 * R1, 0.)));
  float dmin = R1 - r, dmax = rho + H;
  return (vec2((d - dmin) / (dmax - dmin), rho / H) * vec2(255., 63.) + .5) / vec2(256., 64.);
}
uniform sampler2D tTrans;
uniform sampler2D tMulti;
vec3 transAstro(vec3 p, vec3 s) {
  float r = length(p), mu = dot(p / r, s);
  float hor = -sqrt(max(1. - (R0 / r) * (R0 / r), 0.));
  return texture(tTrans, transUV(max(r - R0, 0.), mu)).rgb * smoothstep(hor - .012, hor + .012, mu);
}
vec3 multi(vec3 p, vec3 s) {
  float r = length(p);
  return texture(tMulti, vec2(dot(p / r, s) * .5 + .5, clamp((r - R0) / (R1 - R0), 0., 1.)) * (31. / 32.) + .5 / 32.).rgb;
}
float faseR(float c) { return 3. / (16. * PI_A) * (1. + c * c); }
float faseM(float c, float g) { float g2 = g * g; return 3. / (8. * PI_A) * (1. - g2) * (1. + c * c) / ((2. + g2) * pow(1. + g2 - 2. * g * c, 1.5)); }
// marcha no raio: devolve luz espalhada e transmitância
vec4 espalhar(vec3 o, vec3 d, float tmax, int passos, vec3 s, bool comNuvem, out vec3 T) {
  float c = dot(d, s), fr = faseR(c), fm = mix(faseM(c, uAr.w), faseM(c, .25), .28);
  vec3 L = vec3(0);
  T = vec3(1);
  float t = 0.;
  for (int i = 0; i < passos; i++) {
    float t1 = tmax * pow((float(i) + 1.) / float(passos), 2.), dt = t1 - t, tm = t + dt * .5;
    vec3 p = o + d * tm;
    float h = max(length(p) - R0, 0.);
    vec3 dr, dm, ext;
    meio(h, dr, dm, ext);
    vec3 Tp = exp(-ext * dt);
    float nub = comNuvem ? mix(uAstro.w, 1., smoothstep(1., 4., h)) : 1.;
    vec3 fonte = transAstro(p, s) * (dr * fr + dm * fm) * nub + multi(p, s) * (dr + dm) * mix(1., .55 + .45 * nub, .7);
    L += T * (fonte - fonte * Tp) / max(ext, 1e-7);
    T *= Tp;
    t = t1;
  }
  return vec4(L, dot(T, vec3(.33333)));
}
// RNCWEB
