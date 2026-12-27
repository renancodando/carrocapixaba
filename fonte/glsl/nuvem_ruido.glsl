//@fragmento
// ruído 3D que se repete sem emenda. gerado uma vez na placa: 2 MB que ninguém precisa baixar
uniform float uFatia;
uniform float uFino;
in vec2 vUV;
out vec4 cor;
vec3 h33(vec3 p) {
  uvec3 q = uvec3(ivec3(p)) * uvec3(1597334673u, 3812015801u, 2798796415u);
  uvec3 n = (q.x ^ q.y ^ q.z) * uvec3(1597334673u, 3812015801u, 2798796415u);
  return vec3(n) * (1. / float(0xffffffffu));
}
float worley(vec3 p, vec3 per) {
  p *= per;
  vec3 i = floor(p), f = fract(p);
  float m = 1e9;
  for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) {
    vec3 g = vec3(x, y, z), r = g + h33(mod(i + g, per) + per * 3.) - f;
    m = min(m, dot(r, r));
  }
  return clamp(1. - m, 0., 1.);
}
float perlin(vec3 p, vec3 per) {
  p *= per;
  vec3 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.);
  float r = 0.;
  for (int k = 0; k < 8; k++) {
    vec3 g = vec3(k & 1, (k >> 1) & 1, (k >> 2) & 1), w = mix(1. - u, u, g);
    r += dot(h33(mod(i + g, per) + 57.) * 2. - 1., f - g) * w.x * w.y * w.z;
  }
  return r;
}
float remap(float v, float a, float b, float c, float d) { return c + (v - a) / (b - a) * (d - c); }
float wfbm(vec3 p, vec3 f) { return worley(p, f) * .625 + worley(p, f * 2.) * .25 + worley(p, f * 4.) * .125; }
void main() {
  vec3 p = vec3(vUV, uFatia);
  if (uFino > .5) {
    cor = vec4(wfbm(p, vec3(4)), wfbm(p + .37, vec3(8)), 0., 1.);
    return;
  }
  vec3 b = vec3(4, 4, 1);
  float pf = 0., a = 1., s = 0.;
  vec3 f = vec3(4, 4, 1);
  for (int i = 0; i < 6; i++) { pf += a * perlin(p, f); s += a; a *= .55; f *= 2.; }
  pf = abs(mix(1., pf / s * 1.7, .5) * 2. - 1.);
  float g = wfbm(p, b);
  cor = vec4(clamp(remap(pf, 0., 1., g, 1.), 0., 1.), g, wfbm(p, b * 2.), wfbm(p, b * 4.));
}
// RNCWEB
