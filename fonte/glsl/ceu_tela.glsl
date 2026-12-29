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
uniform vec4 uRaio;  // rumo (x, z), força, semente
uniform vec3 uCanal; // desce até o chão?, altura da base da nuvem vista daqui, quanto a chuva deixa passar
in vec2 vUV;
out vec4 cor;
float torto(float v, float s) { return (ruidoV(vec2(v * 2.7, s)) - .5) * .62 + (ruidoV(vec2(v * 9.1, s + 7.)) - .5) * .2 + (ruidoV(vec2(v * 31., s + 13.)) - .5) * .065; }
// canal do raio: um tronco e três galhos que morrem no caminho
vec3 raio(vec3 d, float az, float nuvem) {
  vec3 azul = vec3(.72, .84, 1.2);
  vec3 r = azul * uRaio.z * nuvem * (.06 + 1.3 * exp(-az * az * 2.6 - max(d.y - uCanal.y * .5, 0.) * 2.2) * uCanal.z);
  float v = d.y / uCanal.y;
  if (uCanal.x < .5 || v > 1. || v < -.02 || abs(az) > 1.2) return r;
  float s = uRaio.w, w = .0011, x = az / uCanal.y - torto(v, s), f = 0.;
  f = exp(-x * x / (w * w) * uCanal.y * uCanal.y) + .012 * exp(-abs(x) * uCanal.y * 60.);
  for (int k = 1; k < 4; k++) {
    float q = float(k), v0 = .3 + .21 * q, desce = v0 - v, lado = (fract(s * 3.7 + q * .41) - .5) * 1.7;
    if (desce < 0. || desce > .42) continue;
    float g = az / uCanal.y - torto(v0, s) - desce * lado - (torto(v * 1.6, s + q * 31.) - torto(v0 * 1.6, s + q * 31.)) * .7;
    f += exp(-g * g / (w * w) * uCanal.y * uCanal.y * 2.2) * .5 * (1. - desce / .42);
  }
  return r + azul * f * uRaio.z * uCanal.z * 26.;
}
uniform sampler2D tCeu; // o céu embaçado sabe onde a nuvem é gorda e onde é só véu
uniform highp sampler3D tFino;
uniform float uPixel; // ângulo de um pixel, em radiano
uniform vec3 uAncora; // onde a câmera tá em relação à nuvem (km): o miolo do algodão não pode escorregar. o terceiro é quanto ela é lençol
// a foto do céu tem 0,1 grau por pixel. aqui entra o rendado da borda, no tamanho certo pra cada distância
vec4 nuvemNitida(vec3 d) {
  float y = max(d.y, .0015), b = 6360. * y, c = -uMist.y * (12720. + uMist.y), t = max(-c / (b + sqrt(b * b - c)), .5);
  float forca = smoothstep(48., 14., t);
  if (forca < .01) return nuvemEm(d);
  forca *= mix(.25, 1., smoothstep(.12, .6, 1. - textureLod(tCeu, ceuUV(d), 1.).a));
  // detalhe menor que o pixel não é detalhe, é pincelada: no horizonte a nuvem saía penteada
  float l = min(log2(t), log2(.022 / uPixel)), n = floor(l), f = l - n;
  // lençol se vê por baixo, deitado: o rendado achata com a perspectiva e quase some no meio. cúmulo mostra o flanco e fica redondo
  float deita = 1. + 1.3 * uAncora.z;
  vec3 o = vec3(uAncora.x, 0., uAncora.y), q3 = vec3(d.x, d.y * deita, d.z), a = (q3 * exp2(n) + o) * 1.7, e = (q3 * exp2(n + 1.) + o) * 1.7;
  vec2 g = mix(textureLod(tFino, a, 0.).rg, textureLod(tFino, e, 0.).rg, f);
#if NUVEM_FINA > 1
  vec2 h = mix(textureLod(tFino, a * 3.3 + .3, 0.).rg, textureLod(tFino, e * 3.3 + .3, 0.).rg, f);
#else
  vec2 h = g.yx; // celular fraco: metade das leituras e quase o msm rendado
#endif
  h = mix(g.yx, h, smoothstep(.0052, .0026, exp2(l) * uPixel * .3));
  vec2 w = (g - .62) + (h - .62) * .22;
  vec3 lado = normalize(vec3(-d.z, 0, d.x)), cima = cross(lado, d);
  vec4 r = nuvemEm(normalize(d + (lado * w.x + cima * w.y / deita) * (.2 * forca / t)));
  // véu fino quase não entra na conta: rendado nele vira rabisco de caneta no azul
  float k = 1. - r.a, borda = k * (1. - k) * 4. * smoothstep(0., .55, k), q = g.r * .6 + h.r * .4 - .6, m = clamp(k + q * borda * .95 * forca, 0., 1.);
  r.rgb *= m / max(k, 1e-3) * (1. + q * mix(.42, .13, uAncora.z) * k * forca);
  r.a = 1. - m;
  return r;
}
void main() {
  vec4 q = uInvVP * vec4(vUV * 2. - 1., 1., 1.);
  vec3 d = normalize(q.xyz / q.w);
  vec3 c = textureLod(tCeuLimpo, ceuUV(vec3(d.x, max(d.y, 0.), d.z)), 0.).rgb * uFatorCeu;
  vec4 n = nuvemNitida(d);
  float limpo = smoothstep(.05, .9, n.a);
  if (uViaLactea > 0. && d.y > 0.) {
    vec3 g = uGalaxia * d;
    float b = asin(clamp(g.z, -1., 1.)), l = atan(g.y, g.x);
    float faixa = exp(-b * b * 34.) * (.42 + .9 * exp(-l * l * .55)), poeira;
    vec2 q = normalize(g.xy + 1e-5) * (8. + b * 12.); // em círculo, senão a volta não fecha e abre um rasgo no céu
    poeira = ruidoV(q) * .6 + ruidoV(q * 2.6 + 17.) * .4;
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
  if (uRaio.z > .01) { vec2 h = normalize(d.xz + 1e-5); c += raio(d, atan(dot(h, vec2(uRaio.y, -uRaio.x)), dot(h, uRaio.xy)), 1. - n.a); }
  cor = vec4(min(c, 3e4), 0.);
}
// RNCWEB
