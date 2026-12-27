//@fragmento
#incluir quadro
#incluir ruido
uniform sampler2D tImagem;
uniform sampler2D tBrilho;
uniform sampler2D tProf;
uniform sampler2D tCena;
uniform vec4 uTx;     // 1/saída, nitidez, força do brilho
uniform sampler2D tLocal;
uniform float uSomaBrilho;
uniform vec2 uLocal;    // 1/soma do borrão, luz média da foto
uniform vec4 uLente;  // água na lente, obturador, vinheta, preto (fade)
uniform mat4 uObj[6];
in vec2 vUV;
out vec4 cor;
// curva do Gran Turismo (Uchimura): pé firme, meio reto, ombro macio. o AgX daqui deixava tudo com cara de dia nublado
vec3 revelar(vec3 x) {
  const float m = .22, s0 = .22 + .78 * .4, c2 = 1. / (1. - s0);
  float topo = max(x.r, max(x.g, x.b));
  x = mix(x, vec3(topo), .7 * smoothstep(1.6, 12., topo)); // luz muito forte estoura pro branco, não pra cor pura
  vec3 w0 = 1. - smoothstep(0., m, x), w2 = step(s0, x);
  vec3 y = m * pow(max(x, 1e-6) / m, vec3(1.2)) * w0 + x * (1. - w0 - w2) + (1. - (1. - s0) * exp(-c2 * (x - s0))) * w2;
  y = clamp(y, 0., 1.);
  return mix(y * 12.92, 1.055 * pow(y, vec3(1. / 2.4)) - .055, step(.0031308, y));
}
vec3 gota(vec2 uv, float esc, float t) {
  vec2 a = vec2(uv.x * uTx.y / uTx.x, uv.y) * esc, id = floor(a);
  vec3 h = acaso3(id + esc);
  float vida = fract(t * (.12 + h.z * .16) + h.x);
  vec2 c = (h.xy - .5) * .62 + .5, d = fract(a) - c;
  d.y += (vida * vida) * .34 * step(.72, h.z);
  float r = .05 + .17 * h.x * h.z, m = smoothstep(r, r * .3, length(d * vec2(1., .86))) * smoothstep(1., .82, vida) * step(h.y, uLente.x * .85);
  return vec3(d * m / max(r, .02), m);
}
void main() {
  vec2 uv = vUV, tx = uTx.xy;
  float agua = 0.;
#ifdef LENTE
  if (uLente.x > .01) {
    vec3 g = gota(uv, 7., uTempo) + gota(uv + .37, 13., uTempo * 1.2);
    uv -= g.xy * .045;
    agua = min(g.z, 1.);
  }
#endif
  vec3 c = textureLod(tImagem, uv, 0.).rgb;
#ifdef BORRAO
  // borrão de movimento por pixel. sem ele, 180 km/h parece 60
  if (uLente.y > 0.) {
    float z = textureLod(tProf, uv, 0.).r, id = textureLod(tCena, uv, 0.).a;
    vec4 P = uInvVP * vec4(uv * 2. - 1., z * 2. - 1., 1.);
    int k = int(id + .5);
    vec4 a = k > 0 && k < 7 ? uObj[k - 1] * vec4(P.xyz / P.w, 1.) : uVPant * vec4(P.xyz / P.w, 1.);
    vec2 v = (uv - (a.xy / a.w * .5 + .5)) * uLente.y;
    float l = length(v / tx);
    v *= min(l, 46.) / max(l, 1e-3);
    if (l > 1.5 && a.w > 0.) {
      float g = grao(gl_FragCoord.xy + uQuadroN * 5.588) - .5, w = 1.;
      for (int i = 0; i < BORRAO; i++) {
        vec2 o = uv + v * ((float(i) + .5 + g) / float(BORRAO) - .5);
        float mesmo = abs(textureLod(tCena, o, 0.).a - id) < .5 ? 1. : .0;
        c += textureLod(tImagem, o, 0.).rgb * mesmo;
        w += mesmo;
      }
      c /= w;
    }
  }
#endif
  if (uTx.z > 0. && agua < .1) {
    vec3 a = textureLod(tImagem, uv + vec2(tx.x, 0), 0.).rgb, b = textureLod(tImagem, uv - vec2(tx.x, 0), 0.).rgb, d = textureLod(tImagem, uv + vec2(0, tx.y), 0.).rgb, e = textureLod(tImagem, uv - vec2(0, tx.y), 0.).rgb;
    vec3 mn = min(c, min(min(a, b), min(d, e))), mx = max(c, max(max(a, b), max(d, e)));
    c = clamp(c + (c * 4. - a - b - d - e) * uTx.z, mn, mx);
  }
  c = mix(c, textureLod(tBrilho, uv, 0.).rgb * uSomaBrilho, uTx.w * (1. + agua * 2.));
  // no escuro o olho perde cor e puxa pro azul
  float l = dot(c, vec3(.2126, .7152, .0722));
  c = mix(c, l * vec3(.72, .92, 1.28), uNoite * .55 * smoothstep(.05, .0, l));
  vec2 q = vUV - .5;
  c *= mix(1., smoothstep(.95, .25, length(q * vec2(1., .82))), uLente.z);
  // exposição por região, igual celular faz: segura o céu e abre a sombra sem lavar a foto
  float ali = dot(textureLod(tLocal, uv, 0.).rgb, vec3(.2126, .7152, .0722)) * uLocal.x;
  c *= pow(clamp(ali / uLocal.y, .06, 16.), -.3);
  l = dot(c, vec3(.2126, .7152, .0722));
  // cor já berrante (pôr do sol, lanterna) não precisa de empurrão, senão vira filtro de rede social
  float viva = (max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))) / max(max(c.r, max(c.g, c.b)), 1e-4);
  vec3 s = revelar(max(l + mix(1.16, .8, smoothstep(.45, .95, viva)) * (c - l), 0.) * vec3(.764, .752, .74));
  s += (acaso(gl_FragCoord.xy + mod(uQuadroN, 61.) * 7.3) - .5) * mix(.006, .02, uNoite);
  cor = vec4(clamp(s, 0., 1.) * (1. - uLente.w), 1.);
}
// RNCWEB
