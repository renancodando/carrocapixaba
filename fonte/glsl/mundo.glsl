// atlas do mundo + chão molhado. todo shader de coisa espetada no planeta passa por aqui. RNCWEB
#incluir luz
uniform sampler2D tCor;
uniform sampler2D tLuz;
uniform sampler2D tAltura;
uniform highp sampler2D tPiso;
uniform sampler2DArray tDetalhe;
#ifdef SSR
#define VIES -.6
#else
#define VIES -.25
#endif
vec2 atlas(vec2 xz) { return (xz + uAtlas.xy) * uAtlas.z; }
vec3 torce(vec3 n, vec2 d) { return normalize(vec3(n.x + d.x, n.y, n.z + d.y)); }
// r = luz (média .5), g = altura, ba = normal
vec4 detalhe(vec2 uv, float camada) { vec4 d = texture(tDetalhe, vec3(uv, camada), VIES); return vec4(d.r * 2., d.g, d.ba * 2. - 1.); }
// mesma coisa sem a mancha grande da foto: ladrilho com nuvem repetida entrega o jogo na hora
vec4 graudo(vec2 uv, float camada) { vec4 d = detalhe(uv, camada); d.r /= max(textureLod(tDetalhe, vec3(uv, camada), 5.6).r * 2., .3); return d; }
// só a brita: tira da foto tudo que é maior que um dedo. mancha de palmo no asfalto parece barro seco
// o borrão nunca desce do mip 3.4: colado no chão os dois caíam no mesmo mip e a brita sumia bem na hora de aparecer
vec4 miolo(vec2 uv, float camada, float mip) {
  vec4 d = textureLod(tDetalhe, vec3(uv, camada), mip), b = textureLod(tDetalhe, vec3(uv, camada), max(mip + 2.6, 3.4));
  return vec4(d.r / max(b.r, .12), clamp(.5 + d.g - b.g, 0., 1.), (d.ba - b.ba) * 2.);
}
vec4 miolo(vec2 uv, float camada) {
  vec2 x = dFdx(uv), y = dFdy(uv);
  float p = dot(x, x), q = dot(y, y), mip = 9. + VIES + .5 * log2(max(min(p, q), max(p, q) * .016) + 1e-14);
  vec4 d = texture(tDetalhe, vec3(uv, camada), VIES), b = textureLod(tDetalhe, vec3(uv, camada), max(mip + 2.6, 3.4));
  return vec4(d.r / max(b.r, .12), clamp(.5 + d.g - b.g, 0., 1.), (d.ba - b.ba) * 2.);
}
// distância até a emenda entre cacos. asfalto cansado parte assim, tipo couro de jacaré
float racha(vec2 p) {
  vec2 c = floor(p), f = p - c;
  float a = 9., b = 9.;
  for (int k = 0; k < 9; k++) {
    vec2 g = vec2(k % 3, k / 3) - 1., r = g + acaso2(c + g) * .9 + .05 - f;
    float d = dot(r, r);
    if (d < a) { b = a; a = d; } else b = min(b, d);
  }
  return sqrt(b) - sqrt(a);
}
// areia trazida pelo vento e pelo chinelo. x = quanto cobre
float areiaSolta(vec2 xz, float perto, float baixo) {
  float m = ruidoV(xz * .31) * .46 + ruidoV(xz * 1.3) * .26 + ruidoV(xz * 5.7) * .16 + ruidoV(xz * 23.) * .12 + (.5 - baixo) * .3;
  float q = m - 1.02 + perto * .56;
  return smoothstep(0., .3, q) * .8 + smoothstep(-.3, .1, q) * .16; // montinho + aquele véu fininho que range no chinelo
}
#if defined(SSR) || defined(MACIO) || defined(SSR_LEVE) || defined(CONTATO)
uniform sampler2D tProfAnterior;
float linear(float z) { return 2. * .22 * 90000. / (90000.22 - (z * 2. - 1.) * 89999.78); }
// quantos metros de ar tem entre o ponto e o que tava atrás dele no quadro passado
float folga(vec3 p) {
  vec4 c = uVPant * vec4(p, 1.);
  vec2 s = c.xy / c.w * .5 + .5;
  return c.w < .2 || s.x < 0. || s.y < 0. || s.x > 1. || s.y > 1. ? 99. : linear(textureLod(tProfAnterior, s, 0.).r) - c.w;
}
#endif
#if defined(SSR) || defined(SSR_LEVE)
uniform sampler2D tAnterior;
#ifdef SSR
#define PASSOS 16
#define PULO 1.48
#define AFINA 4
#else
#define PASSOS 8
#define PULO 2.05
#define AFINA 2
#endif
// reflexo de verdade no asfalto molhado, catando o quadro passado. piso = altura mínima do que vale refletir (água não reflete água)
vec4 espelho(vec3 p, vec3 r, float piso) {
  float t = .25 + .02 * length(p) * (.5 + grao(gl_FragCoord.xy + 5.588 * mod(uQuadroN, 16.))), ant = 0., fora;
  for (int i = 0; i < PASSOS; i++) {
    vec4 c = uVPant * vec4(p + r * t, 1.);
    if (c.w <= .2) break;
    vec2 s = c.xy / c.w * .5 + .5;
    // raio que sai de lado segue grudado na borda: mata espichada engana, céu claro não
    fora = max(-s.x, s.x - 1.);
    if (s.y < 0. || s.y > 1. || fora > .5) break;
    s.x = clamp(s.x, .004, .996);
    float z = linear(textureLod(tProfAnterior, s, 0.).r), f = c.w - z;
    if (f > 0. && f < (t - ant) * 1.6 + .4 && r.y * t >= piso) {
      float a = ant, b = t;
      for (int k = 0; k < AFINA; k++) {
        float m = (a + b) * .5;
        vec4 q = uVPant * vec4(p + r * m, 1.);
        vec2 u = q.xy / q.w * .5 + .5;
        u.x = clamp(u.x, .004, .996);
        if (q.w > linear(textureLod(tProfAnterior, u, 0.).r)) { b = m; s = u; } else a = m;
      }
      return vec4(textureLod(tAnterior, s, 0.).rgb, smoothstep(0., .08, s.y) * smoothstep(1., .92, s.y) * smoothstep(.5, .15, fora));
    }
    ant = t;
    t *= PULO;
  }
  return vec4(0);
}
#endif
#ifdef CONTATO
// sombra de contato: apalpa a profundidade do quadro passado em volta do ponto. sai de graça, sem passe nenhum a mais
float contato(vec3 p, vec3 n) {
  const float N = float(CONTATO), LONGE = N < 5. ? 45. : 80.;
  float d = length(p);
  if (d > LONGE) return 1.;
  float R = mix(.5, 2.4, smoothstep(2., 50., d)), g = grao(gl_FragCoord.xy + 5.588 * mod(uQuadroN, 16.)), oc = 0.;
  vec3 t = normalize(cross(n, vec3(.31, .27, .91))), b = cross(n, t);
  for (int i = 0; i < CONTATO; i++) {
    float u = (float(i) + g) / N, a = (float(i) + g) * 2.39996 * 2.61, l = R * (.25 + .75 * fract(u * 3.7 + g));
    vec4 c = uVPant * vec4(p + ((t * cos(a) + b * sin(a)) * sqrt(u) + n * sqrt(1. - u * .92)) * l, 1.);
    vec2 s = c.xy / c.w * .5 + .5;
    if (c.w < .2 || s.x < 0. || s.y < 0. || s.x > 1. || s.y > 1.) continue;
    float f = c.w - linear(textureLod(tProfAnterior, s, 0.).r);
    oc += step(.015 + .004 * d, f) * smoothstep(R * 2.2, R * .8, f);
  }
  return 1. - oc / N * .9 * smoothstep(LONGE, LONGE * .69, d);
}
#endif
struct Material { vec3 cor; vec3 n; float rug; float f0; float oc; float espelha; };
// anel de pingo em lâmina d'água: x e y entortam a normal, z é o respingo branco do instante da batida
vec3 aneis(vec2 m) {
  float px = length(fwidth(m)), perto = smoothstep(.09, .018, px);
  if (perto <= 0.) return vec3(0);
  vec3 s = vec3(0);
  for (int k = 0; k < 3; k++) {
    float e = k == 0 ? 3.7 : k == 1 ? 6.1 : 9.7;
    vec2 q = m * e + float(k) * 17.3, c = floor(q), h = acaso2(c);
    float t = fract(uTempo * (1.1 + .5 * h.y) + h.x * 7.), g = floor(uTempo * (1.1 + .5 * h.y) + h.x * 7.);
    vec2 d = fract(q) - .3 - .4 * acaso2(c + g * 3.7);
    float r = length(d) / e, l = t * .17, w = sin((r - l) * 260.) * smoothstep(.022, 0., abs(r - l)) * (1. - t) * (1. - t);
    s.xy += normalize(d + 1e-4) * w;
    // a gota abre uma coroa rasgada de 2 cm e some. bolinha branca cheia parecia granizo
    float b = t / .15, fio = max(.0032, px * .8), abre = .0045 + .017 * sqrt(b);
    if (b < 1. && h.y > .35) s.z += (1. - b) * (smoothstep(fio, 0., abs(r - abre)) * (.0032 / fio) * (.5 + .7 * sin(atan(d.y, d.x) * 7. + h.x * 40.) * smoothstep(.008, .003, px)) * 1.5 + smoothstep(.0055, .002, r) * (1. - b));
  }
  return s * perto;
}
// água escurece o que é poroso, alisa tudo e empoça no que é baixo. rua inteira espelhada é só em temporal, nem Vila Velha alaga com garoa
void molhar(inout Material m, vec2 xz, float poros, float baixo, float plano) {
  float w = uMolhado * plano;
  if (w < .01) return;
  float mancha = ruidoV(xz * .13) * .55 + ruidoV(xz * .47) * .3 + (1. - baixo) * .15, corte = .8 - uPoca * (.17 + .07 * min(uChuva, 1.5));
  float poca = smoothstep(corte, corte + .09 - uPoca * .04, mancha) * smoothstep(0., .12, uPoca) * plano;
  m.cor *= mix(1., mix(1., .42, poros), max(w, poca));
  m.rug = mix(mix(m.rug, m.rug * .42 + .04, w), .025, poca);
  m.f0 = mix(m.f0, .022, max(w * .6, poca));
  m.n = normalize(mix(m.n, vec3(0, 1, 0), poca * .97 + (1. - poca) * w * .35));
  if (uChuva > .02) {
    vec3 a = aneis(xz);
    float f = min(uChuva * 1.6, 1.);
    m.n = normalize(m.n + vec3(a.x, 0, a.y) * (poca * .17 + w * .05) * f);
    m.rug = max(m.rug, .07 * f * poca);
    m.cor = mix(m.cor, vec3(.42), min(a.z, 1.) * f * w * .8);
    m.rug = mix(m.rug, .9, min(a.z, 1.) * f * w);
  }
  m.espelha = max(poca, w * .55);
}
#ifdef LUZES
uniform vec4 uReflexos[LUZES]; // lâmpada da rua: posição a partir da câmera e força
// asfalto visto de raspão contra a luz brilha até seco. molhado vira aquele risco comprido que vem até o para-choque
vec3 riscos(Material m, vec3 p, vec3 v) {
  float a = max(m.rug * m.rug, .016), nv = max(dot(m.n, v), .03), s = 0.;
  for (int i = 0; i < LUZES; i++) {
    vec4 q = uReflexos[i];
    if (q.w <= 0.) continue;
    vec3 l = q.xyz - p;
    float d2 = dot(l, l);
    l *= inversesqrt(d2);
    vec3 h = normalize(l + v);
    float nl = max(dot(m.n, l), 0.);
    s += fresnel(max(dot(v, h), 0.), m.f0) * q.w * nl * smoothstep(0., .22, l.y) / (d2 + 1.) * min(ggx(max(dot(m.n, h), 0.), a * a) * visib(nl, nv, a), 300.);
  }
  return s * vec3(1., .86, .68);
}
#endif
vec3 acender(Material m, vec3 p, float sol, float poste) {
  // espelha acima de 1 é lagoa: o reflexo vale até a outra margem. poça de rua para em 120 m, ninguém enxerga
  float longe = m.espelha > 1. ? 2e5 : 14400.;
  if (m.espelha > 1.) m.espelha -= 1.;
  // filme d'água visto de raspão vira espelho. é por isso que a rua molhada brilha longe e fica preta no pé
  if (m.espelha > .02) m.rug = mix(m.rug, m.rug * .3, m.espelha * smoothstep(.25, .02, abs(dot(m.n, normalize(p)))));
  float ceuLivre = m.oc;
#ifdef CONTATO
  m.oc *= contato(p, m.n);
#endif
  vec3 c = iluminar(m.cor, m.n, p, m.rug, m.f0, Luzes(sol, m.oc, poste));
  float tapa = 0.;
  if (m.espelha > .02) {
    // de raspão o chão molhado olha pro horizonte, e ali tem prédio e árvore, não céu. sem isso calçada na chuva virava neve.
    // o tanto de céu que sobra no ponto diz até que altura vai a parede em volta
    vec3 v = normalize(p), r = reflect(v, m.n), ceu = ceuReflexo(r, m.rug) * m.oc, pra = normalize(vec3(-r.x, .15, -r.z));
    float parede = sqrt(max(1. - ceuLivre, 0.));
    vec3 quer = mix(vec3(.2, .195, .17) * harmonico(pra), ceu, smoothstep(parede - .1, parede + .07, r.y));
#if defined(SSR) || defined(SSR_LEVE)
    if (dot(p, p) < longe) {
      vec4 e = espelho(p, vec3(r.x, abs(r.y), r.z), longe > 2e4 ? .2 : 0.);
      if (e.a > .001) quer = mix(quer, e.rgb, e.a);
      tapa = e.a;
    }
#endif
    c += (quer - ceu) * envBRDF(vec3(m.f0), m.rug, max(dot(m.n, -v), .02)).x * min(m.espelha * 1.8, 1.);
  }
#ifdef LUZES
  if (uPoste.r > 1e-5) c += riscos(m, p, -normalize(p)) * (1. - .85 * tapa);
#endif
  return c;
}
// asfalto fervendo entorta a luz que chega rente ao chão: o fim da reta vira poça de céu, que foge quando a gente chega perto
vec3 miragem(vec3 c, vec3 p, vec3 n, float dist) {
  if (uQuente < .02 || dist < 70.) return c;
  vec3 v = p / dist;
  float treme = ruidoV(vec2(atan(v.x, v.z) * 620., uTempo * 2.6)) - .5, lim = .0092 * sqrt(uQuente) * (1. + .35 * treme), raso = max(-dot(v, n), 0.);
  if (raso > lim) return c;
  vec3 r = vec3(v.x, abs(v.y) + .002 + .004 * treme, v.z), ceu = ceuReflexo(r, .03);
#if defined(SSR) || defined(SSR_LEVE)
  vec4 e = espelho(p, r, 0.);
  ceu = mix(ceu, e.rgb, e.a);
#endif
  return mix(c, ceu, smoothstep(lim, lim * .55, raso) * smoothstep(70., 130., dist) * .85);
}
// luz de poste sem LUT: brilho na horizontal e reflexo comprido quando molha
#ifdef LUZES
vec3 claraoPoste(Material m, float poste) { return uPoste.rgb * poste * m.f0 * (1. - m.rug); } // o grosso já veio dos riscos
#else
vec3 claraoPoste(Material m, float poste) { return uPoste.rgb * poste * m.f0 * (1. - m.rug) * 6.; }
#endif
