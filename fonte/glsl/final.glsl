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
uniform vec3 uBranco;  // balanço de branco: nublado fica neutro, fim de tarde continua dourado
uniform vec4 uPingo;   // cor do pingo, quantidade
uniform mat3 uQueda;   // pra onde a chuva vai vista daqui (3ª coluna) e dois lados
uniform vec4 uRisco;   // quanto já andou, tamanho do risco, tamanho do pixel a 1 m, até onde o teto protege
in vec2 vUV;
out vec4 cor;
// curva do Gran Turismo (Uchimura): pé firme, meio reto, ombro macio. o AgX daqui deixava tudo com cara de dia nublado
vec4 curva(vec4 x) {
  const float m = .22, s0 = .22 + .78 * .4, c2 = 1. / (1. - s0);
  vec4 w0 = 1. - smoothstep(0., m, x), w2 = step(s0, x);
  return clamp(m * pow(max(x, 1e-6) / m, vec4(1.2)) * w0 + x * (1. - w0 - w2) + (1. - (1. - s0) * exp(-c2 * (x - s0))) * w2, 0., 1.);
}
vec3 revelar(vec3 x) {
  float topo = max(x.r, max(x.g, x.b)), meio = x.r + x.g + x.b - topo - min(x.r, min(x.g, x.b));
  // lanterna acesa de noite continua vermelha no olho. na curva por canal ela virava um buraco branco na traseira do carro
  float rubra = smoothstep(.3, .12, meio / max(topo, 1e-4)) * smoothstep(1., 2.5, topo);
  vec3 brasa = mix(x / max(topo, 1e-4), vec3(1), .15 * smoothstep(4., 300., topo));
  x = mix(x, vec3(topo), .2 * smoothstep(.6, 2.4, topo) + .5 * smoothstep(1.6, 12., topo)); // luz muito forte estoura pro branco, não pra cor pura
  // canal por canal, laranja forte vira limão e azul forte vira ciano de piscina. metade da conta segura a cor de origem
  vec4 c = curva(vec4(x, topo));
  vec3 y = mix(mix(c.rgb, x / max(topo, 1e-4) * c.a, .55 * smoothstep(.25, .9, topo)), brasa, rubra);
  return mix(y * 12.92, 1.055 * pow(y, vec3(1. / 2.4)) - .055, step(.0031308, y));
}
#ifdef LENTE
// gota no vidro da lente fica fora de foco: não faz bolinha de aquário, faz um borrão que entorta o fundo
vec3 gota(vec2 uv, float esc, float t) {
  vec2 a = vec2(uv.x * uTx.y / uTx.x, uv.y) * esc, id = floor(a);
  vec3 h = acaso3(id + esc);
  float vida = fract(t * (.07 + h.z * .11) + h.x);
  vec2 d = fract(a) - (h.xy - .5) * .5 - .5;
  d.y += vida * vida * .3 * step(.6, h.z);
  float g = atan(d.y, d.x), r = (.07 + .2 * h.x * h.z) * (1. + .16 * sin(g * 2. + h.x * 40.) + .09 * sin(g * 3. + h.y * 40.));
  float m = smoothstep(r, r * .25, length(d * vec2(1., .8))) * smoothstep(0., .04, vida) * smoothstep(1., .6, vida) * step(fract(h.y * 13.7), uLente.x * .4);
  return vec3(d * m, m);
}
#endif
#ifdef CHUVA
// o pingo cai reto, quem anda é a câmera: cada camada é um cilindro deitado no rumo em que ele passa por aqui.
// sai com perspectiva certa parado e a 180, e fica fora do TAA, que comia a chuva inteira achando que era chuvisco de TV
float cortina(vec3 d, float fundo, out float farol) {
  float ao = dot(d, uQueda[2]), ro = sqrt(max(1. - ao * ao, 1e-6)), ang = atan(dot(d, uQueda[1]), dot(d, uQueda[0])) / 6.2831853, soma = 0.;
  farol = 0.;
  for (int k = 0; k < CHUVA; k++) {
    float fk = float(k), R = .9 * exp2(fk * 1.15), D = R / ro;
    if (D > fundo || D < uRisco.w) continue;
    float colunas = floor(R * 6.2831853 / (.045 + .006 * R)), c = ang * colunas, id = floor(c), px = D * uRisco.z;
    vec3 h = acaso3(vec2(id, fk * 7.3 + 1.));
    float passo = 1.1 + R * .13 + h.y, y = (ao * D - uRisco.x * (.85 + .3 * h.z)) / passo + h.x * 9., q = floor(y), f = (y - q) * passo;
    vec2 e = acaso2(vec2(id + 3.1, q + fk * 31.));
    float x = (c - id - .5 - (e.x - .5) * .7) * 6.2831853 * R / colunas, l = min(uRisco.y * (.7 + .6 * e.y), passo * .8), raio = .0011 + .0009 * e.x, w = max(raio, px * .75);
    float a = step(e.y, uPingo.w) * smoothstep(w, w * .2, abs(x)) * raio / w * smoothstep(0., l * .3, f) * smoothstep(l, l * .55, f) * smoothstep(fundo, fundo * .97, D);
    soma += a * (.5 + .14 * fk);
    vec3 P = d * D - uFarolP.xyz;
    float n = length(P);
    // gota devolve pouca luz pra trás. com mais que isso o facho vira chuva de confete
    farol += a * uFarolP.w * .055 * smoothstep(.84, .99, dot(P / n, uFarolD.xyz)) / (1. + n * n * .1);
  }
  return min(soma, .8);
}
#endif
void main() {
  vec2 uv = vUV, tx = uTx.xy;
  float agua = 0.;
#ifdef LENTE
  if (uLente.x > .01) {
    vec3 g = gota(uv, 4., uTempo) + gota(uv + .37, 9., uTempo * 1.3);
    uv -= g.xy * .05;
    agua = min(g.z, 1.);
  }
#endif
  vec3 c = textureLod(tImagem, uv, 0.).rgb;
  float nitido = uTx.z;
#ifdef BORRAO
  // borrão de movimento por pixel. sem ele, 180 km/h parece 60
  if (uLente.y > 0.) {
    float z = textureLod(tProf, uv, 0.).r, id = textureLod(tCena, uv, 0.).a;
    vec4 P = uInvVP * vec4(uv * 2. - 1., z * 2. - 1., 1.);
    // alpha quebrado é a sombra embaixo do carro: pra essa conta ela é chão. arredondar partia a mancha no meio com uma emenda
    bool chao = id < .98;
    int k = chao ? 0 : int(id + .5);
    vec4 a = k > 0 && k < 7 ? uObj[k - 1] * vec4(P.xyz / P.w, 1.) : uVPant * vec4(P.xyz / P.w, 1.);
    vec2 v = (uv - (a.xy / a.w * .5 + .5)) * uLente.y;
    float l = length(v / tx);
    v *= min(l, 46.) / max(l, 1e-3) * (chao ? 1. - .7 * id : 1.);
    // afiar o que já saiu borrado é comparar com vizinho sem borrão: dava uma trama xadrez na roupa de quem passava e céu com cara de pintura a óleo
    nitido *= smoothstep(1.5, .4, l);
    if (l > 1.5 && a.w > 0.) {
      // amostra conforme o tamanho do risco. com seis pra todo mundo, poste na beira da tela virava pontinho de revista
      float g = grao(gl_FragCoord.xy + uQuadroN * 5.588) - .5, w = 1., n = clamp(ceil(min(l, 46.) / 3.4), 3., float(BORRAO));
      for (float i = 0.; i < n; i++) {
        vec2 o = uv + v * ((i + .5 + g) / n - .5);
        float ido = textureLod(tCena, o, 0.).a, mesmo = (chao ? ido < .98 : abs(ido - id) < .5) ? 1. : 0.;
        c += textureLod(tImagem, o, 0.).rgb * mesmo;
        w += mesmo;
      }
      c /= w;
    }
  }
#endif
  if (nitido > 0. && agua < .1) {
    vec3 a = textureLod(tImagem, uv + vec2(tx.x, 0), 0.).rgb, b = textureLod(tImagem, uv - vec2(tx.x, 0), 0.).rgb, d = textureLod(tImagem, uv + vec2(0, tx.y), 0.).rgb, e = textureLod(tImagem, uv - vec2(0, tx.y), 0.).rgb;
    vec3 mn = min(c, min(min(a, b), min(d, e))), mx = max(c, max(max(a, b), max(d, e)));
    c = clamp(c + (c * 4. - a - b - d - e) * nitido, mn, mx);
  }
  c = mix(c, textureLod(tBrilho, uv, 0.).rgb * uSomaBrilho, max(uTx.w, agua * .72));
#ifdef CHUVA
  if (uPingo.w > 0.) {
    vec4 F = uInvVP * vec4(vUV * 2. - 1., 1., 1.), Q = uInvVP * vec4(vUV * 2. - 1., textureLod(tProf, vUV, 0.).r * 2. - 1., 1.);
    float claro, a = cortina(normalize(F.xyz / F.w), length(Q.xyz / Q.w), claro);
    c = mix(c, uPingo.rgb, a) + claro * vec3(1., .93, .8);
  }
#endif
  // no escuro o olho perde cor e puxa pro azul
  c *= uBranco;
  float l = dot(c, vec3(.2126, .7152, .0722));
  c = mix(c, l * vec3(.72, .92, 1.28), uNoite * .55 * smoothstep(.05, .0, l));
  vec2 q = vUV - .5;
  c *= mix(1., smoothstep(.95, .25, length(q * vec2(1., .82))), uLente.z);
  // exposição por região, igual celular faz: segura o céu e abre a sombra sem lavar a foto
  float ali = dot(textureLod(tLocal, uv, 0.).rgb, vec3(.2126, .7152, .0722)) * uLocal.x;
  c *= pow(clamp(ali / uLocal.y, .06, 16.), -.22);
  l = dot(c, vec3(.2126, .7152, .0722));
  // cor já berrante (pôr do sol, lanterna) não precisa de empurrão, senão vira filtro de rede social
  float viva = (max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))) / max(max(c.r, max(c.g, c.b)), 1e-4);
  vec3 s = revelar(max(l + mix(1.28, .82, smoothstep(.45, .95, viva)) * (c - l), 0.) * vec3(.9, .89, .88));
  s += (acaso(gl_FragCoord.xy + mod(uQuadroN, 61.) * 7.3) - .5) * mix(.006, .02, uNoite);
  cor = vec4(clamp(s, 0., 1.) * (1. - uLente.w), 1.);
}
// RNCWEB
