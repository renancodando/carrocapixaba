// céu mora no fundo do poço: profundidade 1, só pinta onde não tem nada na frente
out vec2 vUV;
void main() {
  vUV = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(vUV * 2. - 1., 1., 1.);
}
//@fragmento
#incluir quadro
#incluir nuvem_le
#incluir ruido
uniform sampler2D tCeuLimpo;
uniform float uFatorCeu;
uniform vec4 uDisco;     // sol de verdade: direção e cos do raio
uniform vec4 uDiscoCor;  // radiância do disco já com a exposição
uniform vec4 uLua;       // direção e raio (rad)
uniform vec4 uLuaCor;
uniform vec3 uLuaCima;   // norte lunar projetado
uniform vec3 uLuaLuz;    // de onde vem o sol, visto da lua
uniform sampler2D tLua;
uniform mat3 uGalaxia;
uniform float uViaLactea;
in vec2 vUV;
out vec4 cor;
#ifdef NUVEM_FINA
uniform highp sampler3D tFino;
uniform vec2 uAncora; // onde a câmera tá em relação à nuvem (km): o miolo do algodão não pode escorregar
// a foto do céu tem 0,1 grau por pixel. aqui entra o rendado da borda, no tamanho certo pra cada distância
vec4 nuvemNitida(vec3 d) {
  float y = max(d.y, .0015), b = 6360. * y, c = -uMist.y * (12720. + uMist.y), t = max(-c / (b + sqrt(b * b - c)), .5);
  float forca = smoothstep(48., 14., t);
  if (forca < .01) return nuvemEm(d);
  float l = log2(t), n = floor(l), f = l - n;
  vec3 o = vec3(uAncora.x, 0., uAncora.y), a = (d * exp2(n) + o) * 1.7, e = (d * exp2(n + 1.) + o) * 1.7;
  vec2 g = mix(textureLod(tFino, a, 0.).rg, textureLod(tFino, e, 0.).rg, f), h = mix(textureLod(tFino, a * 3.3 + .3, 0.).rg, textureLod(tFino, e * 3.3 + .3, 0.).rg, f);
  vec2 w = (g - .62) + (h - .62) * .4;
  vec3 lado = normalize(vec3(-d.z, 0, d.x)), cima = cross(lado, d);
  vec4 r = nuvemEm(normalize(d + (lado * w.x + cima * w.y) * (.2 * forca / t)));
  float k = 1. - r.a, borda = k * (1. - k) * 4., q = g.r * .6 + h.r * .4 - .6, m = clamp(k + q * borda * 1.4 * forca, 0., 1.);
  r.rgb *= m / max(k, 1e-3) * (1. + q * .26 * k * forca);
  r.a = 1. - m;
  return r;
}
#else
#define nuvemNitida nuvemEm
#endif
void main() {
  vec4 q = uInvVP * vec4(vUV * 2. - 1., 1., 1.);
  vec3 d = normalize(q.xyz / q.w);
  vec3 c = textureLod(tCeuLimpo, ceuUV(vec3(d.x, max(d.y, 0.), d.z)), 0.).rgb * uFatorCeu;
  vec4 n = nuvemNitida(d);
  float limpo = smoothstep(.05, .9, n.a);
  if (uViaLactea > 0. && d.y > 0.) {
    vec3 g = uGalaxia * d;
    float b = asin(clamp(g.z, -1., 1.)), l = atan(g.y, g.x);
    float faixa = exp(-b * b * 34.) * (.42 + .9 * exp(-l * l * .55)), poeira = ruidoV(vec2(l * 5., b * 16.)) * .6 + ruidoV(vec2(l * 13., b * 40.)) * .4;
    c += vec3(.86, .9, 1.) * uViaLactea * faixa * (1. - .7 * exp(-b * b * 300.) * smoothstep(.2, .55, poeira) - .35 * poeira) * d.y;
  }
  // lua: esfera iluminada de verdade, com fase, inclinação e aquele cinzinha da luz da Terra
  float cl = dot(d, uLua.xyz);
  if (cl > cos(uLua.w * 1.3) && uLuaCor.g > 0.) {
    vec3 dir = normalize(cross(uLuaCima, uLua.xyz)), sobe = cross(uLua.xyz, dir);
    vec2 u = vec2(dot(d, -dir), dot(d, sobe)) / sin(uLua.w);
    float r2 = dot(u, u), aa = max(fwidth(r2), 1e-3);
    if (r2 < 1.) {
      vec3 nn = -dir * u.x + sobe * u.y - uLua.xyz * sqrt(1. - r2);
      float luz = max(dot(nn, uLuaLuz), 0.);
      vec3 chao = pow(texture(tLua, u * .5 + .5).rgb, vec3(2.2)) * 2.1;
      vec3 disco = uLuaCor.rgb * chao * (pow(luz, .55) + .006);
      c = mix(c, c + disco, smoothstep(1., 1. - aa * 1.5, r2) );
    }
  }
  float cs = dot(d, uDisco.xyz);
  if (cs > uDisco.w - 4e-6) {
    float r = sqrt(max(1. - cs * cs, 0.)) / sqrt(max(1. - uDisco.w * uDisco.w, 1e-9));
    float bor = sqrt(max(1. - r * r, 0.));
    c += uDiscoCor.rgb * smoothstep(1.06, .94, r) * (.4 + .6 * bor);
  }
  c = c * mix(n.a, n.a * limpo, step(uDisco.w - 1e-5, cs)) + n.rgb;
  cor = vec4(min(c, 3e4), 0.);
}
// RNCWEB
