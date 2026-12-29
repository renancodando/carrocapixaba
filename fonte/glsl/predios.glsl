#incluir quadro
layout(location = 0) in vec4 aPos;
layout(location = 1) in vec4 aNor;
layout(location = 2) in vec2 aUV;
layout(location = 3) in vec4 aCor;
layout(location = 4) in float aLarg;
layout(location = 5) in vec2 aAlt;
uniform vec3 uBloco;
out vec3 vP;
out vec3 vN;
out vec2 vUV;
out vec3 vCor;
flat out vec4 vD;  // semente, andares, largura, altura
flat out ivec2 vT;
void main() {
  vP = curvar(aPos.xyz * .0625 + uBloco);
  vN = aNor.xyz / 127.;
  vUV = aUV * .0625;
  vCor = pow(aCor.rgb / 255., vec3(2.2));
  vD = vec4(aPos.w < 0. ? aPos.w + 65536. : aPos.w, aCor.a, aLarg * .0625, aAlt.x * .5);
  float t = aNor.w < 0. ? aNor.w + 256. : aNor.w;
  vT = ivec2(int(t + .5), int(aAlt.y + .5));
  gl_Position = uVP * vec4(vP, 1.);
}
//@fragmento
#ifdef PASSE_SOMBRA
flat in ivec2 vT;
in vec2 vUV;
void main() { if (vT.x == 13 || (vT.x == 6 && fract(vUV.x / .13) > .3 && vUV.y > .3)) discard; }
#else
#incluir mundo
uniform sampler2DArray tFachada;
uniform sampler2DArray tFachadaN;
uniform sampler2D tPlacas;
uniform mediump sampler2DArray tDentro;
uniform vec4 uJanela; // casa acesa, loja aberta, relógio
in vec3 vP;
in vec3 vN;
in vec2 vUV;
in vec3 vCor;
flat in vec4 vD;
flat in ivec2 vT;
out vec4 cor;
// tem que bater com PADROES do malha_predios.js, senão a sacada nasce na frente da parede cega
const int PAD[8] = int[8](4, 3, 3, 2, 4, 5, 3, 1);
const int TAB[40] = int[40](7, 1, 1, 7, 0, 7, 1, 9, 0, 0, 8, 1, 9, 0, 0, 4, 1, 0, 0, 0, 8, 8, 4, 4, 0, 7, 7, 1, 9, 1, 4, 4, 9, 0, 0, 13, 0, 0, 0, 0);
int modulo(int t, vec2 cel, float nc, float andares, bool frente, int est, float s, out float loja) {
  float h = acaso(vec2(cel.x * 3.1 + s * .013, floor(s * .37) + 5.)), e = acaso1(s * .011), hc = acaso(vec2(cel.x + s * .07, cel.y + 11.));
  loja = 0.;
  if (cel.y < 0. || cel.y >= andares) return 0;
  bool terreo = cel.y < .5;
  if (t == 0) {
    if (est == 7) return h < .72 || cel.x == floor(nc * .5) ? 16 : 0;
    // est 1 = parede sem vizinho encostado. parede cega é coisa de divisa, solta no terreno virava caixote
    if (est == 1) return terreo ? (h < .2 ? 9 : h < .58 ? 2 : h < .78 ? 3 : cel.x == floor(nc * .5) ? 2 : 0) : (h < .5 ? 1 : h < .72 ? 9 : cel.x == floor(nc * .5) ? 1 : 0);
    if (terreo) return frente ? (h < .28 ? 6 : h < .5 ? 5 : h < .7 ? 1 : h < .86 ? 2 : nc < 2.5 ? 5 : 0) : (h < .16 ? 9 : h < .36 ? 2 : h < .46 ? 3 : 0);
    return frente ? (h < .3 ? 3 : h < .8 ? 1 : 0) : (h < .3 ? 1 : h < .45 ? 9 : 0);
  }
  if (t == 1) {
    if (terreo) return frente ? (h < .36 ? 6 : h < .5 ? 11 : h < .68 ? 10 : h < .82 ? 9 : 0) : (h < .2 ? 10 : h < .5 ? 9 : 0); // garagem precisa respirar: cobogó e basculante
    if (nc < 2.5 && !frente) return h < .6 ? 9 : 0;
    int m = TAB[est * 5 + int(mod(cel.x, float(PAD[est])))];
    return (m == 7 || m == 8) && (!frente || nc < 2.5) ? 1 : m;
  }
  if (t == 2) {
    if (terreo && frente) { loja = 1.; return h < .5 ? 11 : h < .92 ? 12 : 0; }
    if (terreo) return h < .2 ? 9 : est == 1 && h < .6 ? 2 : 0;
    if (est == 1) return h < .62 ? 1 : h < .84 ? 9 : 0;
    return !frente ? (h < .3 ? 1 : h < .5 ? 9 : 0) : e < .3 ? 1 : e < .55 ? 4 : e < .7 ? 13 : 1;
  }
  if (t == 3) return terreo && frente && abs(cel.x + .5 - nc * .5) < 1. ? 12 : 14;
  return 0; // igreja se desenha sozinha em templo()
}
// muro branco no Brasil dura uma semana: ou vira anúncio pintado ou vira pixo
vec3 pintura(vec3 c, vec2 p, vec2 tam, float s, float quer) {
  float q = acaso1(s * .137 + 3.), id = floor(acaso1(s * .31) * 5.99);
  bool letra = q < quer * .6 && tam.x > 3.2;
  if (!letra && q > quer) return c;
  if (!letra) id = mod(id, 4.);
  vec2 w = letra ? vec2(1., .25) * min(tam.x - .4, 4.6) : vec2(2.1, .8) * (.75 + .5 * acaso1(s * .7)) * vec2(.75 + .6 * acaso1(s * .43), 1.);
  w *= min(1., tam.x * .94 / w.x);
  vec2 l = (p - vec2(letra ? tam.x * .5 : mix(w.x * .5, max(tam.x - w.x * .5, w.x * .5), acaso1(s * .53)), min(tam.y * .56, 1.5))) / w + .5;
  if (!letra && acaso1(s * .91) > .5) l.x = 1. - l.x; // pixo ninguém lê mesmo: espelhado vira outro
  vec2 e = abs(l - .5), k = vec2(.25, letra ? .0625 : .09375), o = vec2(mod(id, 2.) * .25, (letra ? .625 : .8125) + floor(id / 2.) * k.y);
  float gasta = .72 + .28 * ruidoV(p * 7. + s);
  if (letra) c = mix(c, vec3(.66, .65, .61), smoothstep(.56, .545, max(e.x, e.y * .95)) * .9 * gasta);
  if (max(e.x, e.y) > .5) return c;
  vec4 t = textureGrad(tPlacas, o + vec2(l.x, 1. - l.y) * k, dFdx(p) / w * vec2(1, -1) * k, dFdy(p) / w * vec2(1, -1) * k);
  return mix(c, t.rgb * t.rgb / max(t.a * t.a, .2), t.a * gasta);
}
float arco(vec2 q, float l, float h) { return q.y > h ? length(vec2(q.x, q.y - h)) - l : max(q.x - l, -q.y); }
// igreja de bairro: cunhal e barrado pintados, porta de duas folhas, óculo em cima e vitral comprido. janela de prédio empilhada dava cara de quartel
vec3 templo(vec3 c, vec2 p, vec2 tam, bool frente, bool torre, float s, inout float rug, out vec3 brilho) {
  float q = acaso1(s * .071), meio = tam.x * .5, x = abs(p.x - meio), aa = fwidth(p.x) + fwidth(p.y) + .008, borda = min(p.x, tam.x - p.x);
  vec3 tinta = q < .34 ? vec3(.045, .11, .25) : q < .62 ? vec3(.42, .27, .07) : q < .82 ? vec3(.3, .29, .27) : vec3(.19, .05, .035);
  brilho = vec3(0);
  float faixa = max(smoothstep(aa, -aa, p.y - .75), smoothstep(aa, -aa, abs(tam.y - .5 - p.y) - .15));
  if (tam.x > 3.) faixa = max(faixa, smoothstep(aa, -aa, borda - (torre ? .28 : .45)));
  c = mix(c, tinta, faixa) * (1. - .4 * smoothstep(.3, .0, abs(tam.y - .78 - p.y)));
  bool porta = frente && tam.x > 4.6;
  float d = 9., vao = 0.;
  if (torre) { // sineira: vão aberto com o sino no escuro
    vec2 w = vec2(x, p.y - tam.y + 3.4);
    d = arco(w, .62, 1.3);
    vao = 1.;
    float sino = max(length(vec2(w.x, (w.y - .95) * .8)) - .3, .62 - w.y);
    c = mix(c, mix(vec3(.012), vec3(.13, .085, .03) * (.5 + .9 * smoothstep(.3, 0., abs(p.x - meio + .1))), smoothstep(aa, -aa, min(sino, length(vec2(w.x, w.y - .56)) - .06))), smoothstep(aa, -aa, d));
  } else {
    float passo = tam.x / max(floor(tam.x / 4.2), 1.), alt = clamp(tam.y * .32, 1.1, 4.), pe = max(2., tam.y * .3), dv = tam.x > 2.6 && !(porta && x < 2.2) ? arco(vec2(abs(mod(p.x, passo) - passo * .5), p.y - pe), .46, alt) : 9.;
    vec2 r = vec2(p.x - meio, p.y - min(tam.y * .7, 7.2));
    float rosa = porta && tam.y > 6. ? length(r) - .95 : 9., vitro = min(dv, rosa);
    if (vitro < aa) {
      float g = atan(r.x, r.y) * 1.2732, some = smoothstep(.22, .05, aa);
      vec2 id = rosa < dv ? vec2(floor(g), step(.42, length(r))) : floor(vec2(mod(p.x, passo) - passo * .5, p.y) / vec2(.23, .34)), w = rosa < dv ? vec2(abs(fract(g) - .5), .5 - abs(length(r) - .42) * 1.6) : abs(fract(vec2(mod(p.x, passo) - passo * .5, p.y) / vec2(.23, .34)) - .5);
      vec3 h = acaso3(id * 1.7 + s), tom = mix(vec3(.05, .05, .055), h * h * h * vec3(.2, .16, .26) + .012, .85) * (1. - .8 * smoothstep(.42, .47, max(w.x, w.y)) * some);
      float dentro = smoothstep(aa, -aa, vitro);
      c = mix(c, tom, dentro);
      rug = mix(rug, .16, dentro);
      brilho = tom * dentro;
    }
    d = vitro;
    if (porta) {
      float dp = arco(vec2(x, p.y), 1.12, 2.35), lado = abs(x - .55);
      vec2 w = abs(vec2(lado, fract(p.y / .92) - .5) * vec2(1., .92)) - vec2(.36, .34);
      float almofada = max(w.x, w.y);
      vec3 pau = vec3(.105, .05, .022) * (.75 + .5 * ruidoV(p * vec2(38., 3.) + s)) * (1. - .55 * smoothstep(.05, .0, abs(almofada))) * (1. - .8 * smoothstep(.02, .005, x));
      c = mix(c, pau * mix(1., .35, smoothstep(-.3, 0., dp)), smoothstep(aa, -aa, dp));
      rug = mix(rug, .5, smoothstep(aa, -aa, dp));
      if (dp < d) { d = dp; vao = 1.; }
    }
  }
  // cercadura de massa em volta do vão, com a sombrinha dela embaixo
  c = mix(c, mix(tinta, vec3(.6, .59, .56), step(.62, q)), smoothstep(-aa, aa, d) * smoothstep(aa, -aa, d - .17));
  return c * (1. - .3 * smoothstep(.0, .03, d - .17) * smoothstep(.12, .03, d - .17));
}
// o que o vidro enxerga: céu em cima, o prédio da frente embaixo
vec3 vizinhanca(vec3 r, float oc, vec3 ceu) {
  vec3 pra = normalize(vec3(-r.x, .1, -r.z)), l = vec3(.3, .28, .25) * (harmonico(pra) + uSolCor.rgb / PI * max(dot(pra, uSol.xyz), 0.) * .45);
  vec2 q = vec2(atan(r.x, r.z) * 9., r.y / max(length(r.xz), .05) * 11.);
  vec2 w = fwidth(q) + .04, z = abs(fract(q) - vec2(.65, .67));
  l *= .84 + .16 * smoothstep(.35 + w.x, .35 - w.x, z.x) * smoothstep(.33 + w.y, .33 - w.y, z.y);
  float h = (1. - oc) * 1.3 + .03 * sin(q.x * 1.7) + .05 * step(.5, fract(q.x * .21));
  return mix(l, ceu, smoothstep(h - .03, h + .03, r.y));
}
// raio contra a caixa da sala: olha pra dentro do cômodo de verdade em vez de colar adesivo preto no vidro
vec3 comodo(vec3 r, vec3 o, vec3 cx, vec2 h, out float fundo) {
  r += sign(r) * 1e-4;
  vec3 k = (step(0., r) * cx - o) / r;
  float a = min(k.x, min(k.y, k.z));
  vec3 q = o + r * a, tom = mix(vec3(.5, .46, .4), vec3(.34, .4, .42), h.x) * (.7 + .5 * h.y);
  fundo = q.z;
  if (a == k.y) return r.y > 0. ? vec3(.6) : mix(vec3(.2, .12, .07), vec3(.36, .34, .31), step(.5, h.y)) * (.85 + .15 * step(.5, fract(q.x * 1.6)));
  if (a == k.x) { q.xz = q.zx; h = h.yx; }
  vec2 m = vec2(q.x - cx.x * (.25 + .5 * h.x), q.y - 1.55);
  if (abs(m.x) < .42 && abs(m.y) < .3) { // quadro da sala: moldura escura e uma paisagem desbotada, que é o que todo mundo tem
    vec3 p = acaso3(vec2(h.x * 77., h.y * 31.));
    p = mix(vec3(dot(p, vec3(.33))), p, .35) * (m.y > .04 + .05 * sin(m.x * 9. + h.x * 20.) ? .42 : .24);
    return abs(m.x) > .37 || abs(m.y) > .25 ? vec3(.07, .045, .03) : p + .03;
  }
  if (q.y < .85 && abs(q.x - cx.x * h.y) < .95) return mix(vec3(.13, .08, .05), vec3(.2, .22, .26), h.x); // sofá
  return tom;
}
// alvenaria em fiada: tijolo baiano, bloco de concreto, canjiquinha. devolve sorteio de cada peça e o quanto ali é massa
vec2 fiada(vec2 p, vec2 tam, float junta) {
  vec2 q = p / tam;
  q.x += floor(q.y) * .5;
  vec2 w = (.5 - abs(fract(q) - .5)) * tam, aa = fwidth(p) + junta * .5;
  float some = smoothstep(tam.y * .7, tam.y * .2, max(aa.x, aa.y) - junta * .5);
  return vec2(mix(.5, acaso(floor(q)), some), mix(junta / tam.y, 1. - smoothstep(junta - aa.y, junta + aa.y, min(w.x, w.y)), some));
}
vec3 baiano(vec2 p) {
  vec2 f = fiada(p, vec2(.3, .2), .012);
  return mix(vec3(.36, .13, .06) * (.7 + .6 * f.x) * (.9 + .1 * sin(p.y * 157.)), vec3(.27, .25, .22), f.y * .9);
}
vec3 bloco(vec2 p) { vec2 f = fiada(p, vec2(.4, .2), .01); return mix(vec3(.25, .245, .23) * (.82 + .3 * f.x), vec3(.31, .3, .28), f.y * .8); }
// que tipo de comércio mora atrás de cada letreiro: 0 prateleira, 1 mesa e balcão, 2 roupa, 3 lavanderia, 4 salão, 5 vazia, 6 feira e carne, 7 oficina
const int RAMO[32] = int[32](1, 1, 0, 0, 1, 4, 0, 1, 6, 4, 7, 1, 0, 0, 1, 0, 6, 1, 0, 0, 7, 0, 1, 2, 6, 2, 1, 3, 4, 1, 5, 7);
// a loja vem assada em planos: parede do fundo e duas fileiras de móvel. aqui só se acha onde o olhar bate em cada um
vec3 vitrine(vec3 r, vec3 o, vec3 cx, float ramo, float h, float passo, out float fundo, out float luz) {
  r += sign(r) * 1e-4;
  vec3 k = (step(0., r) * cx - o) / r, c;
  float a = min(k.x, min(k.y, k.z)), nivel = log2(max(passo, 1e-4) * float(textureSize(tDentro, 0).x) * .164), lado = h > .5 ? -.164 : .164;
  vec3 q = o + r * a;
  luz = 0.; fundo = q.z;
  if (a == k.y) {
    if (r.y > 0.) { c = vec3(.5); luz = step(abs(fract(q.x / 2.4 + h) - .5), .26) * step(abs(abs(q.z - 2.1) - .9), .06); } // lâmpada tubular, que loja nenhuma apaga
    else { vec2 w = abs(fract(q.xz / .45) - .5); c = mix(vec3(.36, .33, .28), vec3(.46, .46, .43), h) * (1. - .3 * smoothstep(.46, .49, max(w.x, w.y)) * step(passo, .02)); }
  } else {
    vec4 t = textureLod(tDentro, vec3((a == k.x ? q.z + 3. * h : q.x) * lado, q.y / cx.y, ramo * 2.), nivel);
    c = t.rgb * t.rgb; luz = t.a;
  }
  for (float i = 1.; i >= 0.; i--) {
    float z = 1.1 + 1.5 * i, d = (z - o.z) / r.z;
    if (d > a) continue;
    vec4 t = textureLod(tDentro, vec3((o.x + r.x * d + 2.3 * i) * lado, (o.y + r.y * d) / cx.y, ramo * 2. + 1.), nivel);
    float m = smoothstep(.2, .7, t.a);
    c = mix(c, t.rgb * t.rgb, m); luz *= 1. - m; fundo = mix(fundo, z, m);
  }
  return c;
}
void main() {
  int t = vT.x;
  bool tijolo = (vT.y & 1) != 0 && t < 5, frente = (vT.y & 2) != 0 && t < 5;
  int est = (vT.y >> 2) & 7;
  bool cru = t == 0 && (est == 2 || est == 3); // lateral que ficou no reboco. a conta é do malha_predios.js
  if (cru) est -= 2;
  float dist = length(vP), perto = smoothstep(120., 30., dist), s = vD.x;
  vec2 xz = vP.xz + uAtlas.xy, uv = xz * uAtlas.z;
  vec3 n = normalize(vN), v = vP / dist, emite = vec3(0);
  float poste = textureLod(tLuz, uv + n.xz * 1.5 * uAtlas.z, 0.).r;
  Material m;
  m.n = n; m.f0 = .04; m.rug = .88; m.espelha = 0.; m.cor = vCor;
  // rua estreita: embaixo enxerga pouco céu, lá em cima enxerga tudo
  float oc = textureLod(tCor, uv + n.xz * 3. * uAtlas.z, 0.).a, vidro = 0., vao = 1.;
  if (t < 5 || t == 11) {
    float larg = vD.z, nc = max(1., floor(larg / 3.05 + .4)), lc = larg / nc, pe = vD.y > 0. ? vD.w / vD.y : 3.;
    m.oc = mix(oc, 1., smoothstep(0., 24., vUV.y) * .75) * mix(.72, 1., smoothstep(-.3, 1.6, vUV.y));
    vec3 tan = vec3(-n.z, 0., n.x);
    vec2 g = vec2(vUV.x / lc, vUV.y / pe), cel = floor(g), f = g - cel, dx = dFdx(g), dy = dFdy(g);
    float loja = 0.;
    int k = t == 11 || larg < 1.5 ? 0 : modulo(t, cel, nc, vD.y, frente, est, s, loja);
    if ((k == 7 || k == 8) && dist < uJanela.w * (.86 + .14 * grao(gl_FragCoord.xy + 5.588 * mod(uQuadroN, 8.)))) k = 17;
    vec4 a = vec4(1), b = vec4(.5, .5, .5, 0.);
    // o letreiro cobre dois módulos, então a loja também
    float miolo = 1., dupla = floor(g.x / 2.), letreiro = floor(acaso(vec2(dupla, s)) * 31.99), vaos = min(nc - dupla * 2., 2.);
    if (k > 0) {
      if (k == 16 && perto > 0.) {
        // balcão é caixa: acha onde a vista bate lá dentro e pronto. no passinho da janela a quina saía repetida
        vec2 m0 = vec2(.045, .35), m1 = vec2(.955, .78), r = vec2(dot(v, tan), v.y) / max(dot(v, -n), .05) / vec2(lc, pe);
        if (all(greaterThan(f, m0)) && all(lessThan(f, m1))) {
          vec2 t2 = abs(mix(m0, m1, step(0., r)) - f) / max(abs(r), 1e-4);
          float ate = min(min(t2.x, t2.y), .8);
          f = clamp(f + r * ate * perto, m0, m1);
          miolo = mix(1., (.35 + .65 * ate / .8) * (ate < .799 ? t2.y < t2.x ? .5 : .75 : 1.), perto);
        }
      } else if (perto > 0.) { // profundidade falsa mas honesta: o vidro fica pra dentro da parede
        float fundo = k == 12 || k == 14 ? .16 : k == 7 || k == 8 ? .9 : .5;
        vec3 vt = vec3(dot(v, tan), v.y, dot(v, -n));
        vec2 passo = vt.xy / max(vt.z, .2) * fundo / vec2(lc, pe), q = f, lim = vec2(.004, .996);
        float h0 = .5;
        for (int i = 0; i < 4; i++) { h0 = mix(h0, min(textureGrad(tFachadaN, vec3(q, k), dx, dy).b, .5), .75); q = clamp(f + passo * (.5 - h0) * perto, lim.x, lim.y); }
        f = q;
        // sol entrando no vão: a verga e o peitoril fazem sombra no vidro
        float ns = dot(n, uSol.xyz), Dh = .5 - h0;
        if (ns > .02 && Dh > .01) {
          vec2 pra = vec2(dot(uSol.xyz, tan), uSol.y) / max(ns, .12) * fundo / vec2(lc, pe);
          float h1 = textureGrad(tFachadaN, vec3(clamp(f + pra * Dh, lim.x, lim.y), k), dx, dy).b, h2 = textureGrad(tFachadaN, vec3(clamp(f + pra * Dh * .45, lim.x, lim.y), k), dx, dy).b;
          vao = 1. - perto * max(smoothstep(.0, .06, h1 - h0 - Dh + .04), smoothstep(.0, .06, h2 - h0 - Dh * .45));
        }
      }
      a = textureGrad(tFachada, vec3(k == 16 && acaso(cel + s) > .5 ? 1. - f.x : f.x, f.y, k), dx, dy); // balcão sorteia o lado da geladeira
      b = textureGrad(tFachadaN, vec3(f, k), dx, dy);
      a.rgb *= a.rgb;
      if (k == 12 && f.y < .85) { // porta de enrolar: metade é zinco cru, a outra o dono pintou com a tinta que sobrou da fachada
        float q = acaso(vec2(cel.x * 1.7, s * .3)), pe1 = smoothstep(1.2, 0., vUV.y);
        a.rgb *= (q < .5 ? vec3(1) : q < .66 ? vec3(.3, .5, .8) : q < .78 ? vec3(.34, .62, .4) : q < .88 ? vec3(.75, .22, .16) : vec3(1.45, 1.38, 1.2)) * (1. - vec3(.42, .5, .58) * pe1 * ruidoV(vec2(vUV.x * 2.3 + s, vUV.y * .7)));
        a.rgb *= 1. - .16 * smoothstep(.55, .8, ruidoV(vec2(vUV.x * 6., vUV.y * .35) + s)) - .5 * step(length((vUV - vec2((cel.x + .5) * lc, .12)) * vec2(1., 1.6)), .07);
        a.rgb = pintura(a.rgb, vec2(vUV.x - cel.x * lc, vUV.y), vec2(lc, 2.5), s + cel.x * 17.3, .3);
        a.a = 0.;
      }
    }
    vec3 parede = vCor;
    vec4 d = graudo(vUV * (t == 3 ? .333 : .8), t == 3 ? 13. : 12.);
    vec2 nd = b.xy * 2. - 1.;
    nd *= step(.02, length(nd));
    if (tijolo) { // tijolo baiano sem reboco, com a massa escorrida e a viga de concreto no pé de cada andar
      parede = mix(baiano(vUV), vec3(.25, .24, .22), smoothstep(.09, .07, fract(vUV.y / pe)));
      parede = mix(vec3(.3, .16, .1), parede, smoothstep(140., 30., dist));
    } else {
      float topo = vD.w - vUV.y, idade = acaso1(s * .03), acab = acaso1(s * .023), junta = 0.;
      // ninguém reveste prédio com uma cor só: tem coluna escura, faixa entre janela, quina marcada, térreo mais sujo
      if (t < 3 && larg > 2.5) {
        float modo = acaso1(s * .041), qual = acaso1(s * .067), ap = 0.;
        vec2 aa = fwidth(vUV) + .01;
        vec3 apoio = qual < .22 ? vec3(.13, .075, .05) : qual < .36 ? vec3(.04, .062, .11) : qual < .54 ? vec3(.17, .165, .16) : qual < .68 ? vec3(.27, .13, .075) : qual < .84 ? vec3(.33, .27, .19) : vec3(.62, .61, .58);
        float anda = f.y * pe, beira = min(vUV.x, larg - vUV.x);
        if (t == 1) {
          if (modo < .22) ap = step(mod(cel.x, float(PAD[est])), .5) * step(.5, cel.y);
          else if (modo < .42) ap = smoothstep(-aa.y, aa.y, anda - 1.) * smoothstep(aa.y, -aa.y, anda - 2.22) * step(.5, cel.y) * smoothstep(-aa.x, aa.x, beira - .45);
          else if (modo < .56) ap = smoothstep(aa.x, -aa.x, beira - 1.1);
          else if (modo < .68) ap = smoothstep(aa.y, -aa.y, anda - .34) * step(.5, cel.y);
          if (vUV.y < pe && acaso1(s * .09) < .55) ap = 1.;
        } else {
          // barrado de casa: tinta a óleo até a altura da cintura, porque reboco de baixo sempre estufa
          if (modo < .3) { ap = smoothstep(aa.y, -aa.y, vUV.y - .95); apoio = mix(apoio, vCor * .42, step(.4, qual)); }
          else if (modo < .42 && frente && vUV.y < pe) { // azulejo que sobrou da cozinha
            vec2 q = vUV / vec2(.33, .33), w = abs(fract(q) - .5);
            float some = smoothstep(.6, .15, max(fwidth(q.x), fwidth(q.y)));
            ap = 1.;
            apoio = mix(mix(vec3(.5, .46, .38), apoio * 1.4, step(.6, qual)) * (.94 + .12 * acaso(floor(q)) * some), vec3(.2), smoothstep(.465, .485, max(w.x, w.y)) * some * .7);
            m.rug = .3;
          } else if (modo < .7 && t == 0 && !cru) {
            // friso de massa pintado de outra cor: na platibanda, na laje de cada andar e nas quinas
            float claro = dot(vCor, vec3(.3, .55, .15));
            apoio = claro < .55 || (claro < .72 && qual > .3) ? vec3(.78, .77, .74) : mix(apoio, vCor * .5, step(.36, qual));
            ap = max(smoothstep(aa.y, -aa.y, topo + .02), smoothstep(aa.y, -aa.y, abs(fract(vUV.y / pe + .5) - .5) * pe - .09) * step(.6, vUV.y));
            if (modo > .55) ap = max(ap, smoothstep(aa.x, -aa.x, beira - .2));
            parede *= 1. - .35 * smoothstep(.05, .0, abs(fract(vUV.y / pe + .5) * pe - .5 * pe + .11)) * step(.6, vUV.y) * perto; // sombrinha embaixo do ressalto
          } else if (modo < .8 && t == 0 && frente && nc > 1.5 && cel.x == floor(nc * .5)) {
            // pano de pedra do lado da porta, o luxo possível
            vec2 f = fiada(vUV, vec2(.31, .06), .004);
            apoio = mix(vec3(.2, .185, .165), qual < .5 ? vec3(.42, .33, .22) : vec3(.36, .35, .33), f.x) * (1. - .7 * f.y);
            nd += vec2(0., f.x - .5) * .12 * perto;
            ap = 1.;
          }
        }
        parede = mix(parede, apoio, ap);
      }
      if (cru) {
        // reboco cinza, mancha de cada dia de serviço, a viga aparecendo e a chuva que lava só onde quer
        float dia = ruidoV(vUV * vec2(.32, .55) + s), colher = ruidoV(vUV * vec2(2.1, 3.3) + s);
        parede = mix(vec3(.265, .25, .225), vec3(.37, .355, .325), dia) * (.86 + .24 * colher);
        parede = mix(parede, vec3(.3, .295, .28) * (.85 + .2 * ruidoV(vUV * vec2(9., 1.3))), smoothstep(.02, -.02, min(abs(fract(vUV.y / pe + .5) - .5) * pe - .13, min(vUV.x, larg - vUV.x) - .16)) * .75 * step(1.5, larg));
        m.rug = .95;
      }
      if (t == 1 && acab < .5) { // pastilha: a pele de prédio de praia, porque tinta aqui não dura dois verões
        float l = acab < .3 ? .1 : .05;
        vec2 q = vUV / l, w = abs(fract(q) - .5), id = floor(q);
        float some = smoothstep(.55, .12, max(fwidth(q.x), fwidth(q.y)));
        junta = smoothstep(.44, .48, max(w.x, w.y)) * some;
        vec2 h = acaso2(id + s);
        parede *= mix(1., .965 + .07 * h.x * h.x, some);
        parede = mix(parede, parede * .72 + .03, junta);
        nd += (h - .5) * .014 * some;
        m.rug = mix(.34, .8, junta);
      } else {
        parede *= mix(1., d.x, .12 * perto);
        nd += d.zw * vec2(1, -1) * (t == 3 ? .06 : .018) * perto;
      }
      // tinta queimada de sol e maresia escorrendo da platibanda e do peitoril. pouco, senão vira ruína
      float fio = smoothstep(.45, .95, ruidoV(vec2(vUV.x * 3.3, vUV.y * .11 + s)));
      float suja = fio * smoothstep(5., 0., topo) * .3 + smoothstep(.8, 0., vUV.y) * (.12 + .22 * ruidoV(vec2(vUV.x * 1.3, s)));
      suja += smoothstep(.7, 1., idade) * .3 * smoothstep(.55, .85, ruidoV(vUV * vec2(.45, .16) + s));
      parede *= (.95 + .1 * ruidoV(vUV * .21 + s)) * (1. - suja * vec3(.72, .78, .9) * (.3 + .7 * idade));
      if (t < 3 && k == 0 && dist < 90. && vUV.y < min(pe, 3.)) {
        // o anúncio cabe no pedaço cego da parede. antes a janela cortava a palavra no meio
        float grupo = floor(cel.x / 6.) * 6., sorte = s + floor(larg * 3.) * 5.1 + grupo * 3.7, quer = t == 1 ? .1 : .2, a0 = cel.x, b0 = cel.x, nada;
        if (acaso1(sorte * .137 + 3.) <= quer) {
          for (int i = 0; i < 5; i++) {
            if (a0 > grupo && modulo(t, vec2(a0 - 1., cel.y), nc, vD.y, frente, est, s, nada) == 0) a0--;
            if (b0 < min(grupo + 5., nc - 1.) && modulo(t, vec2(b0 + 1., cel.y), nc, vD.y, frente, est, s, nada) == 0) b0++;
          }
          parede = pintura(parede, vec2(vUV.x - a0 * lc, vUV.y), vec2((b0 - a0 + 1.) * lc, min(pe, 3.)), sorte, quer);
        }
      }
      if (t == 1) parede *= 1. - .22 * smoothstep(.035, .015, abs(fract(vUV.y / pe + .5) - .5) * pe) * smoothstep(90., 40., dist);
      if (t == 3) {
        // chapa de galpão: folha de 1 m que nunca é do mesmo lote, parafuso chorando ferrugem e o pé apodrecendo primeiro
        vec2 fo = vec2(vUV.x / .99, vUV.y / 3.6 + acaso1(s * .017) * .5), pf = vec2(vUV.x / .4, vUV.y / 1.75), ip = floor(pf), fp = fract(pf);
        float fw1 = fwidth(vUV.x) + .004, some = smoothstep(.3, .06, fw1), largado = smoothstep(.45, 1., idade), cai = 1. - fp.y, sorte = acaso(ip + s * .7);
        parede *= .94 + .1 * acaso(floor(fo) + s) - .3 * some * smoothstep(.012 + fw1, .004, abs(fract(fo.x) - .5) * -.99 + .495) - .22 * some * smoothstep(.02 + fw1, .0, fract(fo.y) * 3.6);
        float choro = step(.7, sorte) * smoothstep(.02 + .035 * cai + fw1, 0., abs(fp.x - .5) * .4) * exp(-cai * (1.4 + 7. * acaso(ip + 9.))) * some;
        float pe1 = smoothstep(1.3, .05, vUV.y + 1.1 * (ruidoV(vec2(vUV.x * 1.7, s)) - .35)), mancha = smoothstep(.62, .86, ruidoV(vUV * vec2(.33, .13) + s * .31));
        float fer = largado * clamp(choro * .9 + (pe1 * .75 + mancha * .55) * smoothstep(.25, .8, ruidoV(vUV * vec2(5., 1.1) + s) * .65 + ruidoV(vUV * vec2(17., 4.)) * .35), 0., 1.);
        parede = mix(parede, vec3(.2, .085, .04) * (.75 + .5 * ruidoV(vUV * 11.)), fer * .82);
        m.rug = mix(.5, .92, fer);
      }
    }
    if (t == 4) {
      vec3 vitral;
      parede = templo(parede, vUV, vec2(larg, vD.w), frente, est == 1, s, m.rug, vitral);
      emite += vitral * uEmissao * 240. * smoothstep(.25, .6, uJanela.y);
    }
    if (perto > 0. && k == 0 && !tijolo) {
      vec2 aa = fwidth(vUV) + .003;
      // rufo de chapa fechando a platibanda
      if (t < 3 && t != 0) parede = mix(parede, vec3(.3, .305, .3), smoothstep(aa.y, -aa.y, vD.w + (t == 1 ? 1.1 : .7) - vUV.y - .09) * .8 * perto);
      if (t == 11 && vT.y == 1) {
        // casa de máquinas: porta de ferro, veneziana pro motor respirar, escada marinheiro e a emenda da caixa d'água que mora em cima
        float lado = floor((atan(n.x, n.z) + 3.3) * .6366), meio = abs(vUV.x - larg * .5);
        parede *= 1. - .5 * perto * smoothstep(aa.y + .02, 0., abs(vUV.y - 2.55));
        if (lado < 1.) {
          vec2 w = abs(vUV - vec2(larg * .3, 1.06)) - vec2(.42, 1.04);
          float d = max(w.x, w.y);
          parede = mix(parede, mix(vec3(.16, .17, .165), vec3(.075), smoothstep(-.05, -.03, d)) * (.8 + .4 * ruidoV(vUV * 5.)), smoothstep(aa.x, -aa.x, d) * perto);
        } else if (lado < 2.) {
          float x = abs(vUV.x - larg + .7), trilho = smoothstep(aa.x, 0., abs(x - .2) - .02), degrau = smoothstep(aa.y, 0., abs(fract(vUV.y / .3) - .5) * .3 - .012) * step(x, .2);
          parede = mix(parede, vec3(.14, .1, .08), max(trilho, degrau) * step(.4, vUV.y) * .85 * perto);
        } else {
          vec2 w = vec2(meio, abs(vUV.y - 1.7)) - vec2(min(larg * .3, 1.1), .42);
          float d = max(w.x, w.y), ripa = fract(vUV.y / .105);
          parede = mix(parede, mix(vec3(.3, .3, .29), vec3(.03), smoothstep(.45, .75, ripa)) * step(d, -.05) + vec3(.34, .335, .32) * step(-.05, d), smoothstep(aa.x, -aa.x, d) * perto);
        }
      }
    }
    if (k == 16 && f.y > .35 && f.y < .785 && b.b < .3) {
      a.rgb *= miolo;
      emite = a.rgb * vec3(1., .8, .56) * uEmissao * 90. * step(acaso1(s * .083), uJanela.y); // quiosque aberto de noite, com aquela fluorescente que atrai mosquito
      vao *= .15 + .85 * smoothstep(1., .5, miolo);
    }
    vec3 e = mix(a.rgb, a.rgb * parede, a.a);
    // faixa de cor na sacada dos prédios altos, moda que nunca passa
    vidro = b.a;
    if (vidro > .02 && k != 13) {
      // de raspão quem aparece é a quina do vão, não o vidro. sem isso o prédio de longe virava espelho e sobrava só a sacada boiando no céu
      bool funda = k == 7 || k == 8 || k == 17;
      float tapa = clamp(abs(dot(v, tan)) / max(dot(v, -n), .03) * (funda ? .36 : .13), 0., 1.) * (1. - .6 * perto);
      e = mix(e, parede * .55, tapa * vidro);
      vidro *= 1. - tapa;
    }
    m.cor = e;
    float lampada = 0.;
    if (vidro > .02) {
      vec2 hj = acaso2(cel + vec2(s * .017, s * .031)), hp = acaso2(vec2(floor(f.x * 3.99) + cel.x * 4., cel.y + s));
      // cada apartamento com seu pano: blecaute branco, linho palha, persiana de ripa e aquela cor que combinava em 1998
      float qp = acaso(cel * 1.91 + s * .013), tem = step(float(k), 10.5) + step(16.5, float(k)), cort = step(.3, hj.y) * tem, liso = smoothstep(40., 90., dist);
      float dobra = mix(.8 + .2 * sin(f.x * 70. + hj.x * 40.), .8, liso), abre = hj.x < .42 ? 1. : smoothstep(.0, .02, abs(f.x - .5 - (hp.x - .5) * .3) - .03 - (hj.x - .42) * .42);
      vec3 pano = qp < .4 ? vec3(.56, .545, .5) : qp < .62 ? vec3(.43, .355, .26) : qp < .8 ? vec3(.5, .49, .47) * mix(.62 + .5 * step(.35, fract(f.y * pe * 13.)), .94, liso) : mix(vCor * .6, vec3(.13, .17, .25), .6);
      if (qp >= .62 && qp < .8) { abre = step(.5 - (hj.x - .42) * .6, f.y); dobra = .9; } // persiana sobe, não abre
      vec3 dentro = mix(vec3(.018, .017, .016), pano * dobra * .74, cort * abre);
      m.cor = mix(e, dentro, vidro);
      // película espelhada: moda de prédio de escritório e de quem mora de frente pro sol da tarde
      m.f0 = mix(.04, k == 13 ? .2 : t == 1 && acaso1(s * .053) > .7 ? .17 : .085, vidro);
      m.rug = mix(m.rug, .04, vidro);
      nd = mix(nd, (hp - .5) * .022, vidro);
      // luz de casa acesa: cada um com sua lâmpada
      // atrás de pele de vidro é escritório: um dono pega três panos, a película segura a luz e depois das sete quase ninguém ficou
      float pele = k == 13 ? 1. : 0., hl = acaso((pele > .5 ? vec2(floor(cel.x / 3.) + 7., cel.y) : cel) * 1.37 + s * .021 + floor(uJanela.z)), liga = loja > .5 ? step(hl, uJanela.y) : step(hl, uJanela.x * (1. - .62 * pele)) * step(float(k), 14.5);
      vec3 tom = hj.x < .45 ? vec3(1., .69, .4) : hj.x < .8 ? vec3(1., .86, .68) : vec3(.8, .92, 1.);
      float cortina = cort * abre, acesa = liga * uEmissao * (loja > .5 ? 36. : 30. * (.3 + hj.y)) * (1. - pele * (.5 + .3 * smoothstep(.75, .15, f.y)));
      vec3 sala = vec3(1);
      float luz = 0.;
      if (pele > .5) tom = vec3(.93, .97, 1.);
      if (perto > 0. && (pele < .5 || acesa > 0.)) {
        float fundo;
        vec3 r = vec3(dot(v, tan), v.y, dot(v, -n));
        r = normalize(r);
        if (loja > .5) sala = vitrine(r, vec3((mod(cel.x, 2.) + f.x) * lc, f.y * pe, .02), vec3(vaos * lc, pe - .15, 4.4), float(RAMO[int(letreiro)]), acaso(vec2(dupla, s + 6.)), (length(dFdx(vUV)) + length(dFdy(vUV))) * .5, fundo, luz);
        else sala = comodo(r, vec3(f * vec2(lc, pe), .02), vec3(lc, pe - .15, 3.2 + 2. * hj.x), acaso2(cel + s * .19), fundo);
        // de dia o cômodo só tem a claridade que entra pela própria janela
        emite = sala * (harmonico(n) * m.oc * .2 + uSolCor.rgb * max(dot(n, uSol.xyz), 0.) * .035) * exp(-fundo * .42) * (1. - cortina) * vidro * perto * (1. - pele);
        m.cor *= mix(1., cortina + (1. - cortina) * .25, perto * vidro);
        emite += sala * luz * liga * uEmissao * 260. * vidro * perto;
        sala = mix(vec3(1), sala * 2.1 * (.75 + .5 / (1. + fundo * fundo * .12)), perto);
      }
      emite += tom * acesa * vidro * mix(sala, vec3(dobra * .6), cortina) * mix(1., .55 + .45 * smoothstep(0., .7, f.y), 1. - perto);
    }
    if (loja > .5 && vUV.y / pe < 1. && f.y > .86 && k != 0) { // letreiro
      vec2 lu = vec2((g.x - dupla * 2.) / vaos, 1. - (f.y - .86) / .14), gu = vec2(.25 / vaos, -.446);
      float id = letreiro;
      vec4 pl = textureGrad(tPlacas, vec2(.5 + mod(id, 2.) * .25 + lu.x * .25, (floor(id / 2.) + lu.y) / 16.), dx * gu, dy * gu);
      m.cor = pl.rgb * pl.rgb; m.rug = .5; vidro = 0.; nd = vec2(0);
      emite = m.cor * uEmissao * 62. * step(acaso(vec2(dupla, s + 2.)), uJanela.y) * uNoite;
    }
    m.n = normalize(n + tan * nd.x + vec3(0, 1, 0) * nd.y);
    m.oc *= mix(1., .55 + .9 * b.b, step(float(1), float(k)) * step(b.b, .5));
  } else if (t == 5 || t == 6) {
    m.oc = oc;
    if (t == 6) {
      float w = fwidth(vUV.x), barra = fract(vUV.x / .13);
      if (vUV.y > .32 && barra > .28 && fract(vUV.y / .82) < .95) discard;
      m.cor = vUV.y > .32 ? vCor * .35 + .02 : vCor * .8;
      m.rug = .6;
    } else {
      vec4 d = graudo(vUV * .5, 12.);
      float ex = float(vT.y);
      bool portao = ex == floor(acaso1(s * .01) * 3.) && vD.z > 2.2;
      vec3 tan = vec3(-n.z, 0., n.x);
      if (portao && vUV.x > .15 && vUV.x < vD.z - .15 && vUV.y < vD.w - .12) {
        vec2 f = vec2((vUV.x - .15) / (vD.z - .3), vUV.y / vD.w), aa = fwidth(vUV) + .001;
        float gosto = acaso1(s * .061), q = acaso1(s * .083);
        vec3 tinta = q < .3 ? vec3(.5, .5, .49) : q < .48 ? vec3(.12, .06, .035) : q < .62 ? vec3(.028) : q < .8 ? vec3(.62, .61, .58) : q < .9 ? vec3(.035, .11, .06) : vec3(.05, .09, .2);
        float quadro = max(smoothstep(.07 + aa.x, .07 - aa.x, min(vUV.x - .15, vD.z - .15 - vUV.x)), smoothstep(.06 + aa.y, .06 - aa.y, min(vUV.y - .04, vD.w - .12 - vUV.y)));
        quadro = max(quadro, smoothstep(.05 + aa.x, .05 - aa.x, abs(vUV.x - vD.z * .5)));
        if (gosto < .4) {
          vec4 a = texture(tFachada, vec3(f, 6.)), b = texture(tFachadaN, vec3(f, 6.));
          m.cor = a.rgb * a.rgb * tinta * 2.;
          m.n = normalize(n + tan * (b.x * 2. - 1.) + vec3(0, 1, 0) * (b.y * 2. - 1.));
        } else if (gosto < .62) { // ripa de alumínio deitada
          float r = fract(vUV.y / .11), some = smoothstep(.07, .02, aa.y);
          m.cor = tinta * mix(1., mix(.35, 1.08, smoothstep(.0, .16, r)), (1. - quadro) * some);
          m.n = normalize(n + vec3(0, 1, 0) * (smoothstep(.3, 0., r) - smoothstep(.8, 1., r)) * .5 * some * (1. - quadro));
        } else if (gosto < .78) { // tábua em pé, com travessa
          float r = vUV.x / .14, w = abs(fract(r) - .5), trave = smoothstep(.06 + aa.y, .06 - aa.y, abs(abs(vUV.y - vD.w * .46) - vD.w * .27));
          m.cor = vec3(.2, .105, .05) * (.7 + .5 * acaso1(floor(r) + s)) * (.7 + .5 * ruidoV(vec2(vUV.x * 60., vUV.y * 2.5 + s)));
          m.cor *= 1. - .75 * smoothstep(.42, .48, w) * (1. - trave) * smoothstep(.09, .03, aa.x);
          m.cor *= 1. + .25 * trave;
        } else { // de ferro vazado: dá pra ver o quintal inteiro, cachorro incluso
          float barra = smoothstep(.011 + aa.x, .011 - aa.x * .5, abs(fract(vUV.x / .125) - .5) * .125), trave = smoothstep(.02 + aa.y, .02 - aa.y, abs(vUV.y - vD.w * .5));
          if (max(max(barra, trave), quadro) < .15 + .7 * grao(gl_FragCoord.xy + 5.588 * mod(uQuadroN, 8.))) discard;
          m.cor = tinta;
        }
        m.cor *= 1. - vec3(.3, .4, .48) * smoothstep(.45, .02, vUV.y) * ruidoV(vec2(vUV.x * 5., vUV.y * 2. + s)); // ferrugem e barro começam pelo pé
        m.rug = .5;
      } else {
        // nem todo muro ganhou massa e tinta. e o que ganhou um dia desbota
        float obra = acaso1(s * .047);
        vec3 cor0 = m.cor;
        if (obra < .1) m.cor = baiano(vUV);
        else if (obra < .24) m.cor = bloco(vUV);
        else if (obra < .31) { m.cor = vec3(.2, .19, .175) * (.6 + .8 * ruidoV(vUV * 46.)); d.zw *= 5.; } // chapisco
        else if (obra < .38) { vec2 f = fiada(vUV, vec2(.31, .06), .004); m.cor = mix(vec3(.2, .185, .165), vec3(.42, .34, .23), f.x) * (1. - .7 * f.y); }
        if (obra < .38) m.cor = mix(m.cor, cor0, smoothstep(.03, -.03, min(min(vUV.x, vD.z - vUV.x) - .1, vD.w - .1 - vUV.y)) * step(.24, obra)); // pilarete e cinta por cima
        m.cor *= 1. - .3 * smoothstep(.012, .0, abs(vD.w - .06 - vUV.y)) * smoothstep(40., 12., dist); // pingadeira
        m.cor *= mix(1., d.x, .22) * (.94 + .12 * ruidoV(vUV * .3 + s)) * (1. - vec3(.3, .33, .4) * smoothstep(.6, 0., vUV.y) * ruidoV(vUV * vec2(1.4, .7) + s));
        m.cor *= 1. - vec3(.3, .28, .33) * smoothstep(.5, .95, ruidoV(vec2(vUV.x * 3.4, vUV.y * .4 + s))) * smoothstep(1.1, 0., vD.w - vUV.y) * acaso1(s * .07);
        bool fora = ex < 8.5; // ninguém picha o muro por dentro
        // um por lote. o muro inteiro tomado pelo msm rabisco entregava que era carimbo
        if (dist < 90. && fora && ex == floor(acaso1(s * .023) * 3.4)) m.cor = pintura(m.cor, vUV, vec2(vD.z, vD.w), s, .72);
        vec2 cl = abs(vUV - vec2(.42, 1.42)) - vec2(.17, .24); // caixa do relógio de luz, com o visorzinho que ninguém consegue ler
        float cd = max(cl.x, cl.y);
        if (dist < 60. && fora && vD.z > 2. && vD.w > 1.8 && acaso1(s * .19 + ex) < .4 && cd < .03) m.cor = cd > 0. ? m.cor * .55 : mix(vec3(.3, .31, .31), vec3(.05, .06, .06), step(length(vUV - vec2(.42, 1.52)), .075)) * (.85 + .3 * ruidoV(vUV * vec2(30., 4.)));
        m.n = normalize(n + (vec3(-n.z, 0., n.x) * d.z - vec3(0, 1, 0) * d.w) * .05 * perto);
      }
    }
  } else if (t == 13) {
    vec2 aa = fwidth(vUV) + 1e-4;
    float haste = smoothstep(.009 + aa.x, .009 - aa.x, abs(fract(vUV.x / 1.6 + .5) - .5) * 1.6) * step(vUV.y, .47), fio;
    if (vT.y == 1) { // concertina: volta em cima de volta
      fio = 9.;
      for (float i = -1.; i < 2.; i++) { vec2 q = vec2(vUV.x - (floor(vUV.x / .17) + i + .5) * .17, vUV.y - .23) / vec2(.17, .22); fio = min(fio, abs(length(q) - 1.) * .19); }
    } else fio = abs(fract((vUV.y - .02) / .11) - .5) * .11 + step(.47, vUV.y);
    if (max(haste, clamp((vT.y == 1 ? .007 : .0022) / (aa.y + .001), 0., 1.) * smoothstep(aa.y * 1.2 + .003, 0., fio)) < grao(gl_FragCoord.xy + 5.588 * mod(uQuadroN, 8.))) discard;
    m.cor = haste > .5 ? vec3(.42) : vec3(.34, .35, .36);
    m.rug = .4; m.f0 = .3;
    m.oc = 1.;
  } else {
    m.oc = 1.;
    float plano = 0.;
    if (n.y < 0.) { // telhado visto de baixo: ripa no escuro, e a água da chuva não chega aqui
      float r = vUV.x / .11;
      m.cor = vCor * (.75 + .4 * acaso1(floor(r) + s)) * (1. - .55 * smoothstep(.1, .0, fract(r)) * perto);
      m.oc = .6;
    } else if (t == 7) {
      vec4 d = detalhe(vUV * .42, 11.);
      m.cor = vCor * mix(1., d.x, .4 + .6 * perto) * (.7 + .5 * ruidoV(vUV * .6 + s));
      m.cor = mix(m.cor, vec3(.06, .055, .045), smoothstep(.5, .85, ruidoV(vUV * vec2(1.1, .35) + s * .1) * .55 + ruidoV(vUV * vec2(5.3, 1.7) + s) * .3 + ruidoV(vUV * 13.) * .15) * .7);
      m.oc *= mix(1., .5 + .5 * smoothstep(0., .4, d.y), perto);
      vec3 tx = normalize(cross(vec3(0, 1, 0), n) + 1e-4);
      m.n = normalize(n + (tx * d.z + cross(n, tx) * d.w) * .9 * perto);
      m.rug = .85;
    } else if (t == 8) {
      vec4 d = detalhe(vUV * .25, 13.);
      m.cor = mix(vCor, vec3(.24, .23, .215), .45) * d.x * (.6 + .5 * ruidoV(vUV * .35 + s));
      m.n = torce(n, d.zw * .3 * perto);
      plano = .9;
    } else if (t == 12) { // sapê: fiapo por cima de fiapo, com degrau de camada
      vec2 q = vUV * vec2(26., 2.2);
      float fiapo = ruidoV(q) * .6 + ruidoV(q * vec2(2.7, 1.9) + 7.) * .4, camada = fract(vUV.y / .42 + ruidoV(vec2(vUV.x * 5., s)) * .25);
      m.cor = vCor * (.45 + .85 * fiapo) * (.55 + .55 * smoothstep(0., .3, camada));
      vec3 tx = normalize(cross(vec3(0, 1, 0), n) + 1e-4);
      m.n = normalize(n + tx * (ruidoV(q + vec2(.3, 0.)) - ruidoV(q - vec2(.3, 0.))) * .9 * perto);
      m.oc *= .6 + .4 * fiapo;
      m.rug = .95;
    } else if (t == 9) { m.rug = .38; m.f0 = .045; }
    else {
      float r = fract(vUV.x / .24), q = smoothstep(.0, .12, r) * smoothstep(.5, .3, r);
      m.cor = mix(vCor, vec3(.45), .15) * (.75 + .3 * q * perto) * (.8 + .3 * ruidoV(vUV * vec2(.3, .1) + s));
      m.cor = mix(m.cor, vec3(.2, .09, .045), smoothstep(.62, .9, ruidoV(vUV * vec2(.9, .22) + s)) * .6);
      m.rug = .5;
      vec3 tx = normalize(cross(vec3(0, 1, 0), n) + 1e-4);
      m.n = normalize(n + tx * (smoothstep(0., .12, r) * step(r, .12) - smoothstep(.3, .5, r) * step(r, .5)) * .5 * perto);
    }
    if (n.y > 0.) molhar(m, xz, .8, .5, plano);
    poste *= .15;
  }
  if (t < 7) { m.cor *= 1. - .3 * uMolhado * step(vidro, .5); m.rug = mix(m.rug, m.rug * .6, uMolhado); }
  // luminária joga luz pra baixo: parede pega metade do que o chão pega, vai morrendo até a altura da lâmpada e dali pra cima só sobra o rebote da rua
  float alto = t < 7 || t == 11 ? .035 + .47 * smoothstep(9.5, .8, vUV.y) : 1.;
  float sol = sombraMapa(vP, n) * sombraNuvem(vP) * vao;
  m.espelha = 0.;
  if (vidro > .4) {
    vec3 r = reflect(v, m.n), f = envBRDF(vec3(m.f0), m.rug, max(dot(m.n, -v), .02));
    vec3 ceu = ceuReflexo(r, m.rug);
    emite += (vizinhanca(r, m.oc, ceu) - ceu * m.oc) * f.x * vidro;
  }
  vec3 c = acender(m, vP, sol, poste * alto * 1.1) + emite;
  cor = vec4(neblina(c, vP), 0.);
}
#endif
// RNCWEB
