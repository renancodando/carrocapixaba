//@fragmento
// junta os quadros passados pra tirar serrilhado e ainda aumentar a resolução de graça
#incluir quadro
uniform sampler2D tCena;
uniform sampler2D tProf;
uniform sampler2D tHist;
uniform vec4 uRes;   // cena: larg, alt, 1/larg, 1/alt
uniform vec4 uSai;   // saída: idem
uniform vec4 uJit;   // tremida em uv, z = zera histórico
uniform mat4 uObj[6];
in vec2 vUV;
out vec4 cor;
vec3 ida(vec3 c) { c = c / (1. + max(c.r, max(c.g, c.b))); return vec3(dot(c, vec3(.25, .5, .25)), dot(c, vec3(.5, 0, -.5)), dot(c, vec3(-.25, .5, -.25))); }
vec3 volta(vec3 y) { vec3 c = max(vec3(y.x + y.y - y.z, y.x + y.z, y.x - y.y - y.z), 0.); return c / max(1. - max(c.r, max(c.g, c.b)), 1e-4); }
vec4 historico(vec2 uv) {
  vec2 p = uv * uSai.xy, c = floor(p - .5) + .5, f = p - c;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2;
  vec2 t0 = (c - 1.) * uSai.zw, t3 = (c + 2.) * uSai.zw, t12 = (c + w2 / w12) * uSai.zw;
  vec4 r = textureLod(tHist, vec2(t12.x, t0.y), 0.) * (w12.x * w0.y) + textureLod(tHist, vec2(t0.x, t12.y), 0.) * (w0.x * w12.y) + textureLod(tHist, t12, 0.) * (w12.x * w12.y)
    + textureLod(tHist, vec2(t3.x, t12.y), 0.) * (w3.x * w12.y) + textureLod(tHist, vec2(t12.x, t3.y), 0.) * (w12.x * w3.y);
  float s = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
  return vec4(max(r.rgb / s, 0.), textureLod(tHist, uv, 0.).a);
}
void main() {
  vec2 q = (vUV - uJit.xy) * uRes.xy, base = floor(q) + .5;
  vec3 m1 = vec3(0), m2 = vec3(0), soma = vec3(0), mn = vec3(9), mx = vec3(-9);
  float peso = 0., perto = 1., conf = 0.;
  vec2 uvPerto = base * uRes.zw;
  float id = 0.;
  ivec2 lim = ivec2(uRes.xy) - 1;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
    ivec2 t = clamp(ivec2(base) + ivec2(x, y), ivec2(0), lim);
    vec4 a = texelFetch(tCena, t, 0);
    vec3 c = ida(a.rgb);
    vec2 d = base + vec2(x, y) - q;
    float w = exp(-dot(d, d) * 2.1);
    soma += c * w; peso += w;
    m1 += c; m2 += c * c;
    mn = min(mn, c); mx = max(mx, c);
    conf = max(conf, w);
#ifndef TAA_LEVE
    float z = texelFetch(tProf, t, 0).r;
    if (z < perto) { perto = z; uvPerto = (vec2(t) + .5) * uRes.zw; id = a.a; }
#else
    if (x == 0 && y == 0) { perto = texelFetch(tProf, t, 0).r; id = a.a; }
#endif
  }
  vec3 agora = soma / peso;
  vec4 P = uInvVP * vec4(uvPerto * 2. - 1., perto * 2. - 1., 1.);
  P.xyz /= P.w;
  // alpha quebrado = sombra embaixo de carro: não é do chão nem da lata, então quase não guarda passado
  float some = id < .98 ? smoothstep(.06, .35, id) : 0.;
  int k = id < .98 ? (id > .5 ? 1 : 0) : int(id + .5);
  vec4 ant = k > 0 && k < 7 ? uObj[k - 1] * vec4(P.xyz, 1.) : uVPant * vec4(P.xyz, 1.);
  vec4 ja = uVPlisa * vec4(P.xyz, 1.);
  vec2 vel = ja.xy / ja.w * .5 - ant.xy / ant.w * .5, uvA = vUV - vel;
  bool fora = any(lessThan(uvA, vec2(0))) || any(greaterThan(uvA, vec2(1))) || ant.w <= 0.;
  if (uJit.z > .5 || fora) { cor = vec4(volta(agora), 1.); return; }
  vec4 h = historico(uvA);
  vec3 hy = ida(h.rgb), me = m1 / 9., dp = sqrt(max(m2 / 9. - me * me, 0.));
  float rapido = clamp(length(vel * uSai.xy) / 24., 0., 1.), g = mix(1.35, .9, rapido);
  vec3 lo = max(mn, me - dp * g), hi = min(mx, me + dp * g), cen = (lo + hi) * .5, ext = (hi - lo) * .5 + 1e-4, u = (hy - cen) / ext;
  float a = max(abs(u.x), max(abs(u.y), abs(u.z)));
  if (a > 1.) hy = cen + (hy - cen) / a;
  float n = min(h.a * mix(1., .55, clamp(a - 1., 0., 1.)) + conf, mix(18., 3.5, some));
  float mistura = clamp(conf / n, .035, 1.);
  cor = vec4(volta(mix(hy, agora, mistura)), n);
}
// RNCWEB
