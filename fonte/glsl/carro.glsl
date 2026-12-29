#incluir quadro
layout(location = 0) in vec3 aPos;    // 1/3200 m
layout(location = 1) in vec2 aCl;     // classe, oclusão
layout(location = 2) in vec4 aNor;
layout(location = 4) in vec4 aCor;    // raiz da cor; a = rugosidade (7 bits) + metal (1 bit)
layout(location = 5) in vec4 iPos;    // relativa à câmera, escala
layout(location = 6) in vec4 iQ;
layout(location = 7) in vec4 iPinta;  // na roda é a cor do aro
layout(location = 8) in vec4 iPinta2;
layout(location = 9) in vec4 iLuz;    // farol, freio, seta esq., seta dir. (na roda: calor do disco, embalo, letra do pneu, aperto)
layout(location = 10) in vec4 iMais;  // ré, sujeira, placa, id
uniform float uEsc;
#ifdef HEROI
#incluir amassado
flat out vec4 vGiro;
#endif
out vec3 vP;
out vec3 vN;
out vec3 vL;
out vec4 vCor;
out float vAo;
flat out int vC;
flat out vec4 vT1;
flat out vec4 vT2;
flat out vec4 vLz;
flat out vec4 vMs;
flat out vec3 vFre;
vec3 gira(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
#ifdef DENTRO
uniform vec4 uVolante;   // centro e quanto virou
uniform vec3 uVolanteE;
uniform vec4 uLimpaP[2]; // eixo de cada palheta e o ângulo de agora
uniform vec3 uLimpaE;
vec3 rodar(vec3 v, vec3 e, float a) { return v * cos(a) + cross(e, v) * sin(a) + e * dot(e, v) * (1. - cos(a)); }
#endif
#ifdef DENTRO
invariant gl_Position; // a cabine é desenhada três vezes por quadro e tem que cair no msm pixel nas três
#endif
void main() {
  vec3 p = aPos * (uEsc / 3200.) * iPos.w, n = aNor.xyz;
  int peca = int(aCl.x + .5);
  float puxa = 0.;
  if (peca == 25) { puxa = .012; peca = 3; } // fresta e borracha: um dedo na frente da lata, que a malha enxuta nunca passa certinho embaixo
#ifdef HEROI
  vec3 torto, foi = amassado(p, n, torto);
  p += foi;
  vGiro = iQ;
#endif
#ifdef DENTRO
  if (peca == 18) { p = uVolante.xyz + rodar(p - uVolante.xyz, uVolanteE, uVolante.w); n = rodar(n, uVolanteE, uVolante.w); peca = 9; }
  else if (peca > 20) { vec4 q = uLimpaP[peca - 21]; p = q.xyz + rodar(p - q.xyz, uLimpaE, q.w); n = rodar(n, uLimpaE, q.w); peca = 3; }
#endif
#ifndef DENTRO
  bool raio = peca > 31;
  if (raio) peca -= 32;
  if (peca == 11 && iLuz.w > 0.) { // pneu com peso em cima estufa a lateral perto do chão. sem isso o carro parece pendurado
    float b = smoothstep(-.5, -1., gira(iQ, p).y / max(aCor.z, .1));
    p.x += aNor.x * b * b * iLuz.w * .034;
  }
#endif
  vL = p;
#ifdef HEROI
  vL -= foi; // tinta, risco e vinco moram na chapa de antes da pancada. no lugar novo o pixel dobrava onde o vértice não dobrou
#endif
  vN = gira(iQ, n);
  vP = curvar(gira(iQ, p) + iPos.xyz);
  vAo = aCl.y / 255.;
  vCor = aCor;
  float placa = floor(iMais.z * 255. + .5), vazio = step(63.5, placa);
#ifndef DENTRO
  // quem vai dentro: camisa, pele, cabelo e boné saem no sorteio da placa com a cor do carro e o lugar no banco
  bool some = false;
  if (peca == 23 || peca > 25) {
    vec3 s = fract(sin(vec3(12.9, 78.2, 37.7) * (placa + aCor.r * 61. + dot(iPinta.rgb, vec3(3.1, 7.7, 5.3)))) * 437.585), t = fract(s.yzx * 7.31 + s);
    some = vazio > .5 || aCor.r > .01 && t.x > .72 || peca == 28 && s.x > .42 || peca == 29 && (s.x < .42 || s.y > .3);
    vCor.rgb = peca == 23 ? (s.y < .3 ? vec3(.82, .82, .8) : s.y < .45 ? vec3(.2, .21, .23) : .32 + .5 * abs(fract(s.z + vec3(0., .67, .33)) * 2. - 1.))
      : peca == 26 ? mix(vec3(.46, .32, .24), vec3(.83, .65, .54), s.z)
      : peca == 29 ? mix(vec3(.2, .22, .3), vec3(.72, .16, .14), step(.5, s.z))
      : peca == 27 && aCor.g > .5 ? mix(vec3(.13, .15, .2), vec3(.38, .35, .3), t.z) : mix(vec3(.09, .075, .065), vec3(.26, .17, .11), t.y * t.y);
    peca = 9;
  }
#endif
  vC = peca;
  if (vC == 11) vCor = vec4(abs(aNor.x), aCor.yzx); // pneu: quanto disso é flanco, altura na lateral, raio de fora e raio do aro
  vT1 = iPinta; vT2 = iPinta2; vLz = iLuz; vMs = vec4(iMais.xy, placa - vazio * 64., floor(iMais.w * 255. + .5));
  vFre = gira(iQ, vec3(0, 0, 1));
  if (puxa > 0.) puxa /= max(abs(dot(vN, vP)), .2 * length(vP)); // de raspão precisa de mais folga
  gl_Position = uVP * vec4(vP * (1. - puxa), 1.);
#if !defined(DENTRO) && !defined(PASSE_SOMBRA)
  // embalou: os raios saem de cena e quem aparece é o borrão deles. parada, é o contrário
  if (some || (raio ? iLuz.y > .99 : peca == 24 && iLuz.y < .01)) gl_Position = vec4(0, 0, 2, 1);
#endif
#ifdef DENTRO
  // o plano de perto do jogo é 22 cm, bom pra rua e péssimo pra porta do lado. aqui dentro a profundidade ganha uma emenda e vai até 6 cm
  gl_Position.z = max(gl_Position.z, .272 * gl_Position.w - .076);
#endif
}
//@fragmento
#ifdef PASSE_SOMBRA
void main() {}
#else
#incluir mundo
uniform sampler2D tChapa;
uniform float uSalao; // ônibus roda de noite com a lâmpada do teto acesa
uniform vec2 uHorizonte[16]; // tangente da altura do que tem em volta, quanto disso é prédio
#ifdef HEROI
uniform vec4 uLampadas[8];
#incluir amassado
#ifdef VIDRO
#incluir trinca
#endif
flat in vec4 vGiro;
vec3 gira(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
uniform vec2 uPlanta; // meia largura e meio comprimento da lata. zero na roda, que mora em outro eixo
#endif
in vec3 vP;
in vec3 vN;
in vec3 vL;
in vec4 vCor;
in float vAo;
flat in int vC;
flat in vec4 vT1;
flat in vec4 vT2;
flat in vec4 vLz;
flat in vec4 vMs;
flat in vec3 vFre;
out vec4 cor;
float gSol, gPoste;
vec3 eCima; // luz que o céu joga no que tá deitado
vec3 acaso3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
#ifdef ESPELHO
uniform samplerCube tEspelho;
uniform vec4 uFotos[6]; // de onde cada face foi tirada, e o quanto a exposição mudou de lá pra cá
// a rua de verdade em volta. o raio anda até o chão ou até uns 30 m antes de virar direção, senão o prédio do lado gruda no infinito
vec3 entorno(vec3 r, float rug) {
  float vao = 1.;
  vec3 a = abs(r);
  int f = a.x > a.y && a.x > a.z ? (r.x > 0. ? 0 : 1) : a.y > a.z ? (r.y > 0. ? 2 : 3) : (r.z > 0. ? 4 : 5);
#ifdef HEROI
  float anda = r.y < 0. ? min((vL.y + .02) / max(-r.y, 1e-3), 30.) : 30.;
  vec4 m = textureLod(tEspelho, vP + r * anda - uFotos[f].xyz, rug * 5.);
  // raio que se enfia debaixo do próprio carro acha cano de escape, não a rua. o parachoque de trás refletia o farol da frente
  vec2 q = abs(vL.xz + vec2(dot(r, cross(vec3(0, 1, 0), vFre)), dot(r, vFre)) * min(anda, .4)) - uPlanta;
  if (r.y < 0.) vao = smoothstep(-.16, -.02, max(q.x, q.y));
#else
  vec4 m = textureLod(tEspelho, r, rug * 5.);
#endif
  vec3 c = textureLod(tCeu, ceuUV(normalize(vec3(r.x, max(r.y, .004), r.z))), rug * 7.).rgb * uExpo;
  return mix(uChao.rgb * .05, min(m.rgb * uFotos[f].w, vec3(90.)) + c * clamp(m.a, 0., 1.) * mix(.55, 1., smoothstep(-.1, .0, r.y)), vao);
}
#else
// o que a lataria enxerga: céu lá em cima, prédio e mato na volta, a rua de verdade embaixo
vec3 entorno(vec3 r, float rug) {
  float az = atan(r.x, r.z) * 2.5464791, b = floor(az), f = smoothstep(0., 1., az - b);
  int i = int(b) & 15;
  vec2 h = mix(uHorizonte[i], uHorizonte[(i + 1) & 15], f);
  float t = r.y / max(length(r.xz), .02);
  vec3 c = textureLod(tCeu, ceuUV(normalize(vec3(r.x, max(r.y, .004), r.z))), rug * 7.).rgb * uExpo;
  vec3 pra = normalize(vec3(-r.x, .12, -r.z)), alb = mix(vec3(.05, .065, .028), vec3(.36, .34, .31), h.y);
  float riscos = h.y * step(.35, fract(az * 2.3)) * step(.4, fract(t / max(h.x, .05) * 3.7));
  vec3 lado = alb * (harmonico(pra) * .8 + uSolCor.rgb * max(dot(pra, uSol.xyz), 0.) * .22) * (1. - riscos * .55 * (1. - rug)) + vec3(1., .74, .45) * riscos * uNoite * uEmissao * 9.;
  c = mix(lado, c, smoothstep(h.x - .02 - rug * .5, h.x + .04 + rug * .5, t));
  if (r.y < .06 + rug * .4) {
    vec2 q = vP.xz + r.xz * min((vL.y + .02) / max(-r.y, .03), 45.);
    vec3 chao = textureLod(tCor, atlas(q), 1. + rug * 4.).rgb * (eCima + uSolCor.rgb * max(uSol.y, 0.) * gSol / PI + uPoste.rgb * gPoste);
    c = mix(chao, c, smoothstep(-.02 - rug * .4, .02 + rug * .4, r.y));
  }
  return c;
}
#endif
float ocReflexo(float nv, float oc, float rug) { return clamp(pow(nv + oc, exp2(-16. * rug - 1.)) - 1. + oc, 0., 1.); }
vec3 brilhoSol(vec3 n, vec3 v, float rug, vec3 f0) {
  vec3 h = normalize(v + uSol.xyz);
  float nl = max(dot(n, uSol.xyz), 0.), a = max(rug * rug, .004);
  return uSolCor.rgb * (nl * gSol * ggx(max(dot(n, h), 0.), a * a) * visib(nl, max(dot(n, v), .03), a)) * fresnel3(max(dot(v, h), 0.), f0);
}
// A luz que chega na face é uma conta só por pixel: sol, o que não depende de fresta, e o que a fresta tapa. Cada material repetia tudo de novo
// (27 vezes!) e o programa ficava tão grande que a placa levava segundos pra montar.
vec3 eSol, eFixa, eCeu, eEsfera, eFarol;
void iluminarFace(vec3 n) {
  eCima = harmonico(vec3(0, 1, 0));
  eEsfera = harmonico(n);
  eFarol = farol(vP, n, vec3(1));
  eSol = uSolCor.rgb * (max(dot(n, uSol.xyz), 0.) * gSol / PI);
  eFixa = uChao.rgb * .3 + eFarol;
  eCeu = eEsfera - uChao.rgb * .3;
#ifdef HEROI
  // o clarão do próprio farol volta da pista. sem isso, em rodovia sem poste o carro vira uma mancha preta
  eCeu += vec3(1., .93, .82) * uFarolP.w * 2.2e-5 * (.75 + .45 * dot(n, uFarolD.xyz));
  float s = 0.;
  for (int i = 0; i < 8; i++) {
    vec3 l = uLampadas[i].xyz - vP;
    float d2 = dot(l, l);
    s += uLampadas[i].w * max(dot(n, l) / sqrt(d2), 0.) / (d2 + 1.);
  }
  vec3 poste = vec3(1., .84, .64) * (s * .5 / PI);
  eFixa += poste; eCeu += poste;
#else
  eCeu += uPoste.rgb * gPoste * (.35 + .65 * max(n.y, 0.));
#endif
}
vec3 fosco(vec3 c, float oc) { return c * (eSol + eFixa + eCeu * oc); }
vec3 lampadas(vec3 n, vec3 v, float rug, vec3 f0) {
  vec3 s = vec3(0);
#ifdef HEROI
  float a = max(rug * rug, .012), nv = max(dot(n, v), .03);
  for (int i = 0; i < 8; i++) {
    if (uLampadas[i].w <= 0.) continue;
    vec3 l = uLampadas[i].xyz - vP;
    float d2 = dot(l, l);
    l *= inversesqrt(d2);
    vec3 h = normalize(l + v);
    float nl = max(dot(n, l), 0.);
    s += fresnel3(max(dot(v, h), 0.), f0) * (uLampadas[i].w * nl / (d2 + 1.) * min(ggx(max(dot(n, h), 0.), a * a) * visib(nl, nv, a), 900.));
  }
  s *= vec3(1., .84, .64);
#endif
  return s;
}
// Reflexo é a conta mais comprida do carro. O material só anota pra onde olha e quanto aquilo vale, e um laço no fim busca tudo de uma vez.
// Vaga 0 a 3 é do material (farol de projetor usa as quatro), 4 é do verniz, 5 é da lente quebrada.
vec3 olhaR[6], olhaK[6];
float olhaG[6];
void olhar(int i, vec3 r, float rug, vec3 vale) { olhaR[i] = r; olhaG[i] = rug; olhaK[i] = vale; }
#ifdef HEROI
// gota parada em cima, escorrendo do lado
#ifdef DENTRO
uniform vec4 uAbrigo; // plano do para-brisa
uniform vec4 uOlho;   // olho do motorista e altura do pé do vidro
// só toma chuva e poeira o que o olho vê através do vidro. o assoalho do Fusca fica na frente do plano e pingava por dentro
bool coberto(vec3 p) {
  float t = (uAbrigo.w - dot(uAbrigo.xyz, uOlho.xyz)) / dot(uAbrigo.xyz, p - uOlho.xyz);
  return t < 0. || t > 1. || mix(uOlho.y, p.y, t) < uOlho.w;
}
#endif
vec3 gotas(vec3 n) {
  if (uMolhado < .02) return n;
#ifdef DENTRO
  if (coberto(vL)) return n;
#endif
  vec2 uv = n.y > .55 ? vL.xz * 34. : vec2(vL.x + vL.z, vL.y * .55 + uTempo * .05 * uChuva) * 30.;
  vec2 c = floor(uv), h = acaso2(c), d = fract(uv) - .25 - .5 * h;
  float r = .1 + .2 * h.x, k = smoothstep(r, r * .55, length(d)) * step(h.y, .72 * uMolhado) * smoothstep(11., 4., length(vP));
  vec3 t = normalize(cross(n, vec3(.13, .2, 1.))), b = cross(n, t);
  return normalize(n + (t * d.x + b * d.y) / r * k * .75);
}
#endif
vec3 metalico(vec3 c, vec3 n, vec3 v, float rug, float oc, out vec3 vale) {
  float nv = max(dot(n, v), .03);
  vale = envBRDF(c, rug, nv) * ocReflexo(nv, oc, rug);
  return min(brilhoSol(n, v, rug, c), vec3(40.)) + lampadas(n, v, rug, c) + c * (eFarol * .4 + eEsfera * oc * .06);
}
// O que o material pede pro acabamento, que é um só pra todo mundo. Verniz vai por cima de tudo que é liso.
vec3 zN, zMetal, zCrosta = vec3(0), zBrilho = vec3(0);
float zRug = 0., zForca = 0., zOc, zLama = 0., zMetalRug = .3, zMetalK = 0., zBrilhoRug = .5;
void vernizDe(vec3 n, float oc, float rug, float forca) { zN = n; zOc = oc; zRug = rug; zForca = forca; }
// Farol e lanterna por dentro. A lente é lisa por fora e canelada por dentro; uns 3 cm atrás dela mora o refletor cromado com a lâmpada.
// Nada disso é malha: o olho entra pela lente, entorta no acrílico e acha o fundo. Era um plástico vermelho liso, igual brinquedo de camelô.
struct Peca { vec2 tam, w, cel, f; vec3 T, B; float px, fino, perto, R, r, beira, novo, canela, sorte; };
// vCor: de ponta a ponta em x e y, largura e altura. cada cuia tem mais ou menos o tamanho que uma lâmpada pede
Peca abrirLente(vec3 n, vec3 v, float cuia, float prof) {
  Peca p;
  float a = floor(vCor.a * 255. + .5), redonda = step(127.5, a), s = floor(mod(a, 128.) * .5) / 63.;
  p.novo = mod(a, 2.);
  p.tam = max(vec2(vCor.b, s * s) * .64, .004);
  p.w = (vCor.rg - .5) * p.tam;
  p.px = max(max(fwidth(p.w.x), fwidth(p.w.y)), 1e-5);
  p.fino = smoothstep(.0022, .0008, p.px);
  // base da peça tirada da derivada: vale pra lente deitada, em pé ou que dobra a quina
  vec3 dx = dFdx(vP), dy = dFdy(vP), p2 = cross(dy, n), p1 = cross(n, dx);
  p.T = normalize(p2 * dFdx(p.w.x) + p1 * dFdy(p.w.x) + 1e-9); p.B = normalize(p2 * dFdx(p.w.y) + p1 * dFdy(p.w.y) + 1e-9);
  float nv = max(dot(n, v), .12), menor = min(p.tam.x, p.tam.y), base = menor < .045 ? max(menor, .015) : clamp(menor, .055, cuia);
  p.canela = sin(p.w.x * 1257.) * p.fino;
  vec2 fundo = p.w - vec2(dot(v, p.T), dot(v, p.B)) / (1.5 * sqrt(1. - (1. - nv * nv) / 2.25)) * min(prof, menor * .4) + vec2(p.canela * .0016 * (1. - p.novo), 0.);
  vec2 nb = redonda > .5 ? vec2(1) : max(floor(p.tam / base + .5), 1.), q = (fundo / p.tam + .5) * nb, id = clamp(floor(q), vec2(0), nb - 1.);
  p.cel = p.tam / nb; p.f = (q - id - .5) * p.cel; p.sorte = id.x;
  p.R = .5 * min(p.cel.x, p.cel.y); p.r = length(p.f) / p.R; p.perto = smoothstep(p.R * 1.1, p.R * .3, p.px);
  p.beira = redonda > .5 ? .5 * menor * (1. - length(vCor.rg * 2. - 1.)) : min(min(vCor.r, 1. - vCor.r) * p.tam.x, min(vCor.g, 1. - vCor.g) * p.tam.y);
  return p;
}
// brilha: quanto cada pedaço acende. gato: quanto devolve o farol de quem vem atrás
vec3 lanterna(Peca p, vec3 tinta, vec3 n, vec3 v, float oc, out float brilha, out float gato) {
  float grande = step(.045, min(p.tam.x, p.tam.y)), guia = p.novo * grande * step(.14, p.tam.x);
  vec3 j = acaso3(vec3(floor(p.f * 170.), p.sorte)) - .5, m = normalize(n - (p.T * p.f.x + p.B * p.f.y) / p.R * .75 * p.perto + (p.T * j.x + p.B * j.y) * .34 * p.fino);
  float cromo = smoothstep(1.32, .95, p.r) * p.perto + .55 * (1. - p.perto), lampada = smoothstep(.3, .2, p.r) * grande * p.perto * (1. - guia), dentro = mix(.45, 1., smoothstep(0., .006 + p.px, p.beira));
  // carro novo não tem lâmpada: é filete de luz correndo a peça de ponta a ponta, com o miolo fumê
  float alto = max(.0055, p.px * .7), filete = guia * (exp(-pow((p.w.y - .2 * p.tam.y) / alto, 2.)) + exp(-pow((p.w.y + .16 * p.tam.y) / alto, 2.)));
  // no pé da peça mora o olho de gato
  float faixa = p.tam.y > .1 && vCor.a < .5 ? smoothstep(.235, .215, vCor.g) * (1. - guia) : 0.;
  vec2 h = fract(vec2(p.w.x + p.w.y * .5, p.w.y) * 230.) - .5;
  float prisma = mix(.6, .35 + 1.1 * smoothstep(.5, .1, max(abs(h.x), abs(h.y))), p.fino);
  gato = mix(.05, 1.1, faixa) * prisma;
  brilha = mix((.34 + 1.05 * exp(-p.r * p.r * 2.2) + 1.6 * lampada) * (1. + .16 * p.canela) * mix(1., .3, faixa) * mix(1., .8 + .4 * step(.12, abs(p.f.y / p.cel.y) * 2.), p.perto * grande), .3 + 2.6 * filete, guia) * dentro;
  // a luz passa duas vezes na tinta: por isso vermelho de lanterna é fundo, e não vermelho de lata
  olhar(0, reflect(-v, m), .14, tinta * tinta * mix(.1, .82, cromo) * (1. - .55 * smoothstep(.55, 1.2, p.r) * p.perto) * mix(1., .45, guia) * mix(1. + .2 * p.canela, .12, faixa) * dentro * (1. - lampada * .33) * mix(.4, 1., oc));
  vec3 c = fosco(tinta * mix(.045, mix(.05, .2, prisma), faixa), oc) * dentro;
  c = mix(c, c * .4 + fosco(vec3(.2, .19, .17) * tinta, oc), lampada * .55) + fosco(tinta * .3, oc) * min(filete, 1.);
  return c * mix(.4, 1., oc);
}
// o olho lê vermelho fundo na lanterna e quase laranja no freio. sem teto as duas estouravam no msm rosa
vec3 acender(vec3 borda, vec3 meio, float brilha, float fraca, float forte) {
  fraca /= 1. + fraca * .85;
  forte /= 1. + forte * .12;
  return borda * fraca * brilha + mix(borda, meio, smoothstep(.7, 2., brilha)) * forte * brilha;
}
vec3 farolDe(Peca p, vec3 n, vec3 v, float oc, out float brilha) {
  vec3 fora = (p.T * p.f.x + p.B * p.f.y) / p.R;
  float dentro = mix(.35, 1., smoothstep(0., .007 + p.px, p.beira));
  if (p.novo < .5) {
    // antigo: cuia cromada, capinha na frente da lâmpada e vidro riscado em pé, com tijolinho em cima
    float k = smoothstep(.004, .0012, p.px), tijolo = step(.18, abs(fract(p.w.y * 38.) - .5)), lampada = smoothstep(.2, .13, p.r) * p.perto;
    vec3 m = normalize(n - fora * .8 * p.perto + p.T * (sin(p.w.x * 520.) * .3 * k + sin(p.w.x * 130.) * .1) + p.B * (tijolo - .5) * .1 * k);
    dentro *= mix(.45, 1., oc) * (1. - lampada * .52);
    olhar(0, reflect(-v, m), .1, vec3(.62, .64, .67) * (1. - .5 * smoothstep(.6, 1.25, p.r) * p.perto) * dentro);
    brilha = (.45 + 1.1 * exp(-p.r * p.r * 2.) + 1.5 * lampada) * (1. + .15 * sin(p.w.x * 520.) * k);
    return fosco(vec3(.05), oc) * dentro;
  }
  // novo: fundo preto, bola de vidro do projetor com aro e o filete de LED no pé
  float pequena = 1. - step(.05, min(p.tam.x, p.tam.y)), bola = max(smoothstep(.56, .56 - p.px / p.R - .02, p.r), pequena), aro = smoothstep(.56, .6, p.r) * smoothstep(.72, .67, p.r) * (1. - pequena), filete = exp(-pow((p.w.y + .34 * p.tam.y) / max(.0045, p.px * .7), 2.)) * (1. - pequena) * step(.2, p.tam.x);
  dentro *= mix(.45, 1., oc);
  vec3 nb = normalize(n + fora * 1.5);
  float vidro = bola * p.perto;
  olhar(0, reflect(-v, normalize(n + p.B * .25 * sin(p.w.y * 210.) * p.perto)), .3, vec3(.1 * (1. - vidro) * dentro));
  olhar(1, reflect(-v, nb), .03, vec3(.85, .92, 1.25) * (.06 + .5 * pow(1. - max(dot(nb, v), 0.), 3.)) * vidro * dentro);
  olhar(2, normalize(-v - 1.2 * fora), .1, vec3(.1, .11, .13) * vidro * dentro);
  olhar(3, reflect(-v, normalize(n + fora * .9)), .12, vec3(.6 * aro * p.perto * dentro));
  brilha = mix(.9, .06 + 2.4 * bola + .3 * aro, p.perto) + 1.1 * filete;
  return fosco(vec3(.018 * (1. - vidro) + .34 * filete), oc) * dentro;
}
#ifdef HEROI
/** Lente que levou pancada: teia de trinca primeiro, dps falta pedaço e aparece o buraco com a carcaça cinza. */
vec3 estourar(vec3 c, vec3 n, vec3 v, float oc, float fundo, out float passa) {
  vec2 p = (abs(n.x) > .75 ? vL.zy : vL.xy) * 26., i = floor(p), f = p - i;
  float a = 9., b2 = 9., quem = 0.;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
    vec2 q = vec2(x, y), r = q + acaso3(vec3(i + q, 3.)).xy - f;
    float d = dot(r, r);
    if (d < a) { b2 = a; a = d; quem = acaso3(vec3(i + q, 7.)).z; } else if (d < b2) b2 = d;
  }
  float trinca = smoothstep(.09, .02, sqrt(b2) - sqrt(a)), falta = step(quem, smoothstep(.1, .32, fundo) * 1.15 - .1);
  c = mix(c, vec3(.55) * (.25 + gSol) * oc, trinca * .5);
  passa = (1. - trinca * .5) * (1. - falta);
  olhar(5, reflect(-v, n), .4, vec3(.05 * oc * falta));
  return mix(c, fosco(vec3(.03, .031, .033) * (.5 + quem), oc * .55), falta);
}
#endif
vec3 pintura(vec4 tinta, vec3 n, vec3 v, float oc, float suj) {
  vec3 c = tinta.rgb * tinta.rgb, nf = n;
  float met = tinta.a, d = length(vP), nv = max(dot(n, v), .03), ralou = 0.;
#ifdef HEROI
  // bateu, ralou: risco fino e comprido no sentido do raspão, com o fundo claro aparecendo e a lata no miolo
  vec3 rumo = vec3(0, 0, 1);
  for (int i = 0; i < 6; i++) if (uAmasso[i].w > .001) {
    vec3 m, q;
    float k = mossa(i, vL, m, q) * min(uAmasso[i].w * 8., 1.) * smoothstep(.85, .45, abs(n.y)) * mix(1., .55, abs(m.z)); // risco é de lado, capô só entorta e pancada de frente não arrasta
    if (k > ralou) { ralou = k; rumo = vec3(-m.z, 0, m.x); }
  }
  if (ralou > .02) {
    float x = dot(vL, rumo), y = vL.y + x * .05 + ruidoV(vec2(x * 1.7, 3.)) * .03, fino = smoothstep(.004, .0012, fwidth(y));
    float fio = ruidoV(vec2(x * 1.9, y * 150.)) * .5 + mix(.5, ruidoV(vec2(x * 4.3 + 9., y * 620.)), fino) * .5;
    ralou = smoothstep(.98 - ralou * .5, 1.06 - ralou * .42, fio + ruidoV(vec2(x, vL.y) * 5.) * .16);
    c = mix(c, mix(vec3(.4, .39, .37), vec3(.09, .087, .083), smoothstep(.5, .78, ruidoV(vec2(x * 3.1, y * 310. + 40.)))), ralou * .85);
    met *= 1. - ralou;
  }
#endif
  float lama = suj * smoothstep(.95, .1, vL.y + ruidoV(vL.xz * 9. + vL.y * 5.) * .5) * (.6 + .4 * ruidoV(vL.zy * 31.));
  vec3 faisca = vec3(0);
  if (met > .05) { // floco de alumínio: cada grãozinho aponta pra um lado
    // o grão acompanha o pixel e perde força conforme cresce. com tamanho fixo o prata virava purpurina de perto e geladeira descongelando de longe
    float esc = min(exp2(floor(log2(.62 / max(length(fwidth(vL)), 1e-5)) + (grao(gl_FragCoord.xy + 5.588 * mod(uQuadroN, 8.)) - .5) * .7)), 1500.), k = met * clamp(esc / 1500., .08, 1.);
    vec3 h = acaso3(floor(vL * esc)) - .5;
    nf = normalize(n + h * (.02 + .13 * k));
#ifdef HEROI
    faisca = step(.44, h.z) * k * smoothstep(300., 1100., esc) * brilhoSol(normalize(n + h * .55), v, .22, vec3(.5) + c * .5) * .5; // um floco em cada vinte pega o sol em cheio
#endif
  }
  vec3 f0 = c * met * .85;
  vec3 b = fosco(c * (1. - met * .72), oc) + brilhoSol(nf, v, .42, f0) * met + lampadas(nf, v, .4, f0) + faisca;
#ifdef HEROI
  // casca de laranja: pintura de verdade nunca é espelho perfeito, e pó de estrada assenta no que é deitado
  vec3 nc = normalize(n + (vec3(ruidoV(vL.zy * 210. + vL.x * 90.), ruidoV(vL.xz * 210.), ruidoV(vL.xy * 210. + 7.)) - .5) * .005 * smoothstep(3.6, 1.2, d));
  float po = suj * .35 + .05 * smoothstep(.4, .95, n.y) * (.5 + .5 * ruidoV(vL.xz * 14.)) * (1. - uMolhado);
#else
  vec3 nc = n;
  float po = suj * .3;
#endif
  vernizDe(nc, oc, .012 + lama * .4 + po * .12 + ralou * .45, 1. - max(lama * .85, ralou * .7));
  zCrosta = fosco(vec3(.21, .15, .095), oc);
  zLama = min(lama, .92);
  olhar(0, reflect(-v, nf), .5, envBRDF(f0, .45, nv) * oc * (1. - po * .5));
  return mix(b, fosco(vec3(.3, .26, .21), oc), po * .5);
}
// friso, sulco e poeira são só função do raio e da largura: giram sem piscar. letra e bloco da banda somem qdo a roda embala, no olho tb é assim
vec3 borracha(inout vec3 n, inout float oc, float suj) {
  float r = length(vL.yz), px = fwidth(r), flanco = smoothstep(.5, .9, vCor.r), banda = 1. - flanco, para = 1. - vLz.y;
  float friso = sin(r * 1050.) * flanco * smoothstep(.0035, .0012, px) * smoothstep(.36, .24, vCor.g), q = abs(fract(vL.x * 24. + .5) - .5);
  float sulco = banda * smoothstep(.16, .1, q) * smoothstep(.02, .006, fwidth(vL.x)), volta = atan(vL.y, vL.z) / (2. * PI);
  float bloco = banda * para * smoothstep(.012, .004, px + fwidth(vL.x)) * smoothstep(.17, .1, abs(fract(volta * 62. + abs(vL.x) * 9. + step(0., vL.x) * .5) - .5));
  float po = suj * (.16 + .34 * banda + .2 * smoothstep(.02, 0., abs(r - .285)) * flanco) * (.65 + .35 * ruidoV(vec2(r * 60., vL.x * 40.)));
  vec3 a = vec3(.026, .026, .027) * (1. + .22 * friso) + .012 * banda;
#ifndef DENTRO
  vec3 pra_fora = dFdx(vP) * dFdx(r) + dFdy(vP) * dFdy(r);
  float tipo = floor(vLz.z * 3. + .5), branca = step(1.5, tipo), alto = vCor.b * mix(.062, .125, branca), h = (r - mix(vCor.a, vCor.b, .5)) / alto + .5, linha = mix(14.22, 28.44, branca);
  if (flanco * para > .01 && abs(h - .5) < .5 && px < .006) {
    vec2 u = vec2(fract(volta * (3. - branca)) * .5, (938.67 + mix(56.89, -56.89, branca) + (tipo + 1. - h) * linha) / 1024.);
    float lod = clamp(log2(px * linha / alto), 0., 3.), k = para * flanco * smoothstep(.006, .003, px);
    float t = textureLod(tChapa, u, lod).r, s = textureLod(tChapa, u + vec2(0., 1.2 / 1024.), lod).r;
    a = mix(a * (1. + .5 * t * k), vec3(.5, .49, .45), t * k * branca);
    n = normalize(n - pra_fora / max(length(pra_fora), 1e-7) * (t - s) * .8 * k);
  }
#endif
  zBrilhoRug = mix(.62, .3, uMolhado);
  zBrilho = vec3((.03 + .02 * uMolhado) * oc);
  oc *= 1. - .5 * max(sulco, bloco);
  return mix(a, vec3(.115, .102, .084), po) * (1. - .7 * max(sulco, bloco * .8)) * mix(1., .5, uMolhado);
}
#ifdef DENTRO
uniform sampler2D tRetro;
uniform sampler2D tRelogio;
uniform vec3 uRetroN[3];
uniform vec4 uRetroL; // 1/tangente da lente, exposição de lá pra cá
// plástico, courvin e carpete: difuso com granulado e um brilho largo do que entra pela janela
vec3 granular(vec3 a, inout vec3 n, float rug) {
  float k = smoothstep(1.5, .35, length(vP));
  vec3 g = abs(cross(dFdx(vL), dFdy(vL))); // o grão segue a face, senão tampo de porta vira tábua de madeira
  vec2 q = (g.y > max(g.x, g.z) ? vL.xz : g.x > g.z ? vL.zy : vL.xy) * 640.;
  vec3 m = vec3(ruidoV(q), ruidoV(q.yx + 31.), ruidoV(q * .37 + 9.)) - .5;
  n = normalize(n + m * .17 * k * rug);
  return a * (1. + (m.x + m.y) * .22 * k);
}
vec3 forrar(vec3 a, vec3 liso, vec3 n, vec3 v, float rug, float oc) {
  zBrilhoRug = max(rug, .15);
  zBrilho = envBRDF(vec3(.04), rug, max(dot(n, v), .03)) * oc * oc;
  return fosco(a, oc) + liso * eCima * .05 + min(brilhoSol(n, v, max(rug, .25), vec3(.04)), vec3(20.)) + lampadas(n, v, max(rug, .3), vec3(.04)) * oc;
}
uniform vec4 uRelogioC[4]; // centro, 1/largura
uniform vec4 uRelogioU[4]; // pra direita, 1/altura
uniform vec4 uRelogioV[4]; // pra cima
uniform vec4 uRelogioR[4]; // onde a arte mora no papel
uniform vec4 uAgulha[6];   // pivô, comprimento, ângulo
uniform vec4 uAgulhaC[6];  // cor, grosso + 100 x miolo
uniform vec4 uDigito[6];   // canto, altura, glifo
uniform vec4 uEspia[8];    // centro, raio, quanto tá acesa
uniform vec4 uBarra[2];    // retângulo; leitura, vermelho, gomos, ligada
uniform vec4 uPainel;      // cor da lâmpada, brilho da tela (0 = carro velho)
const float PAPEL = 1024.;
vec3 relogio(vec3 n, vec3 v, float oc, out vec3 luz) {
  int k = clamp(int(vCor.z * 8. + .5), 0, 3);
  vec3 d = vL - uRelogioC[k].xyz;
  vec4 R = uRelogioR[k] * PAPEL;
  vec2 a = R.xy + clamp(vec2(dot(d, uRelogioU[k].xyz) * uRelogioC[k].w, -dot(d, uRelogioV[k].xyz) * uRelogioU[k].w) + .5, 0., 1.) * R.zw, dx = dFdx(a), dy = dFdy(a);
  float px = max(length(dx), length(dy)), tela = step(.001, uPainel.w);
  vec3 t = textureGrad(tRelogio, a / PAPEL, dx / PAPEL, dy / PAPEL).rgb, aceso = vec3(0);
  for (int i = 0; i < 8; i++) { // espia apagada é vidro escuro, acesa ela manda no painel inteiro
    vec2 e = abs(a - uEspia[i].xy);
    if (max(e.x, e.y) < uEspia[i].z) { aceso = t * uEspia[i].w * mix(1300., 160., uNoite); t *= mix(.05, 1., uEspia[i].w); }
  }
  vec2 b = (a - uBarra[0].xy) / max(uBarra[0].zw, vec2(1.)); // conta-giros de gomo
  if (uBarra[0].z > 0. && min(b.x, b.y) > 0. && max(b.x, b.y) < 1.) {
    float s = b.x * uBarra[1].z, f = (floor(s) + .5) / uBarra[1].z, vao = smoothstep(.5, .5 - max(px / uBarra[0].z * uBarra[1].z, .04), abs(fract(s) - .5) + .07);
    vec3 c = f > uBarra[1].y ? vec3(1., .03, .02) : f > uBarra[1].y - .2 ? vec3(1., .5, .02) : vec3(.12, .85, .3);
    t = mix(t, c * mix(.035, 1., step(f, uBarra[1].x) * uBarra[1].w), vao);
  }
  vec2 g = vec2(-1.);
  float esc = 1.;
  for (int i = 0; i < 6; i++) {
    vec2 q = (a - uDigito[i].xy) * 96. / max(uDigito[i].z, 1.);
    if (uDigito[i].z > 0. && min(q.x, q.y) > 0. && q.x < 64. && q.y < 96.) { g = vec2(uDigito[i].w * 64., 920.) + q; esc = 96. / uDigito[i].z; }
  }
  if (g.x >= 0.) t = mix(t, vec3(.92, .95, 1.), textureGrad(tRelogio, g / PAPEL, dx * esc / PAPEL, dy * esc / PAPEL).r);
  float ponta = 0., some = 0.;
  vec3 cor = vec3(0);
  for (int i = 0; i < 6; i++) {
    float r = uAgulha[i].z, meio = floor(uAgulhaC[i].w / 100.), grosso = uAgulhaC[i].w - meio * 100.;
    vec2 q = a - uAgulha[i].xy, e = vec2(sin(uAgulha[i].w), -cos(uAgulha[i].w));
    if (r <= 0. || dot(q, q) > r * r * 1.1) continue;
    vec2 h = q - vec2(.02, .045) * r; // sombra dela na chapa
    float s = dot(q, e), z = dot(h, e), w = mix(grosso, grosso * .3, clamp(s / r, 0., 1.)) * .5, dentro = smoothstep(-.2 * r - px, -.2 * r, s) * smoothstep(r + px, r, s);
    some = max(some, max(smoothstep(w * 2. + px, w * .5, abs(h.x * e.y - h.y * e.x)) * step(-.2 * r, z) * step(z, r), smoothstep(meio * 1.25, meio * .8, length(h))) * .55);
    float f = smoothstep(w + px * .6, w - px * .6, abs(q.x * e.y - q.y * e.x)) * dentro, m = smoothstep(meio + px, meio - px, length(q)) * step(.5, meio);
    cor = mix(mix(cor, uAgulhaC[i].rgb, f), vec3(.012), m);
    ponta = max(ponta, max(f, m));
  }
  t = mix(t * (1. - some), cor, ponta);
  // tinta clara deixa a lâmpada passar, fundo preto não
  luz = (mix(t * smoothstep(.06, .5, max(t.r, max(t.g, t.b))) * uPainel.rgb, t * uPainel.w, tela) + aceso) * uEmissao;
  vernizDe(n, oc * .3, .05, .5);
  return fosco(mix(t * .85, vec3(.008), tela), oc);
}
vec3 retrovisor(vec3 v) {
  int e = vL.x > .3 ? 1 : vL.x < -.3 ? 2 : 0;
  vec3 r = reflect(gira(vec4(-vGiro.xyz, vGiro.w), -v), uRetroN[e]), w = gira(vGiro, r);
  vec4 m = textureLod(tRetro, clamp(r.xy / max(-r.z, .05) * uRetroL.xy * .5 + .5, .003, .997), 0.);
  vec3 c = textureLod(tCeu, ceuUV(normalize(vec3(w.x, max(w.y, .004), w.z))), 0.).rgb * uExpo;
  return (m.rgb * uRetroL.z + c * clamp(m.a, 0., 1.)) * mix(.84, .5, uNoite);
}
#endif
void main() {
  vec3 v = -normalize(vP), n = normalize(vN), luz = vec3(0);
  float nv0 = dot(n, v);
#if defined(HEROI) && !defined(VIDRO)
  // o reflexo dobra junto com a lata: é o vinco que o olho vê, não o buraco
  vec3 torto;
  float fundo = length(amassado(vL, gira(vec4(-vGiro.xyz, vGiro.w), n), torto));
  n = normalize(n - gira(vGiro, torto));
  nv0 = dot(n, v);
#endif
  if (nv0 < -.3) n = -n; else if (nv0 < .02) n = normalize(n + v * (.03 - nv0));
  float rm = vCor.a * 255., met = step(127.5, rm), rug = max((rm - met * 128.) / 127., .04), oc = vAo;
  vec3 alb = vCor.rgb * vCor.rgb, c;
  gSol = sombraMapa(vP, n) * sombraNuvem(vP);
  gPoste = textureLod(tLuz, atlas(vP.xz), 0.).r * 1.7;
#ifdef HEROI
  vec3 nl = vC <= 2 || vC == 5 || vC == 6 ? gotas(n) : n;
#else
  vec3 nl = n;
#endif
  float suj = vMs.y;
#ifdef DENTRO
  if (coberto(vL)) suj = 0.;
#endif
#ifdef VIDRO
  iluminarFace(n);
  if (vC == 24) { // roda embalada: cada anel com a cor média dos raios, e tão opaco quanto eles enchem a volta
    vec3 b = mix(vec3(vCor.b * vCor.b), vT1.rgb * vT1.rgb, vCor.g);
    float m = mix(.8, vT1.a, vCor.g), x = vCor.r * vLz.y;
    vec3 vale;
    c = metalico(b, n, v, .62, oc, vale) * m + fosco(b * (1. - m) + suj * vec3(.09, .075, .055), oc);
    c += entorno(reflect(-v, n), .62) * vale * m;
    cor = vec4(neblina(min(c, vec3(80.)), vP) * x, x);
    return;
  }
#ifdef HEROI
  // vidro de lado e de trás é temperado: entortou, já era. o da frente segura e fica todo trincado
  vec3 nl0 = gira(vec4(-vGiro.xyz, vGiro.w), n), solta;
  float tr = 0.;
  if (nl0.z < .22) { if (length(amassado(vL, nl0, solta)) > .07) discard; }
  else for (int i = 0; i < 6; i++) if (uAmasso[i].w > .24 && uAmassoD[i].z < -.5) tr = max(tr, teia(vec2(vL.x, vL.y * 1.6), vec2(uAmasso[i].x * .55, uAmasso[i].y * 1.6 + .12), smoothstep(.24, .5, uAmasso[i].w)));
#endif
  // insulfilm: metade do Brasil roda assim, e ainda economiza motorista modelado
  float nv = max(dot(nl, v), .03), F = fresnel(nv, .045);
  c = entorno(reflect(-v, nl), .02) * F * ocReflexo(nv, oc, .05) + min(brilhoSol(nl, v, .07, vec3(.045)), vec3(60.)) + lampadas(nl, v, .1, vec3(.045)) + fosco(vec3(.012, .014, .015), oc);
  float a = 1. - (1. - F) * .42;
#ifdef HEROI
  c = mix(c, vec3(.5) * (.2 * eCima + uSolCor.rgb * gSol * .3), tr * .75);
  a = mix(a, .95, tr * .8);
#endif
  cor = vec4(neblina(c / a, vP) * a, a);
#else
  vec3 soma = vec3(0), volta = (vC >= 6 && vC <= 8) || vC == 17 ? farol(vP, v, vec3(1)) : vec3(0);
  float ocF = oc, brilha = 0.;
  for (int i = 0; i < 6; i++) olhaK[i] = vec3(0);
  // relevo antes, luz dps: letra de pneu e grão de plástico entortam a face
  if (vC == 11) alb = borracha(n, ocF, suj);
#ifdef DENTRO
  vec3 n0 = n, liso = alb;
  bool forro = vC == 3 || (vC == 9 && met < .5);
  float aspero = vC == 3 ? .75 : rug < .2 ? .5 : rug;
  if (forro) alb = granular(alb, n, aspero);
#endif
  iluminarFace(vC < 2 ? nl : n);
  Peca lente;
  if (vC >= 5 && vC <= 8) lente = abrirLente(n, v, vC == 5 ? .19 : .12, vC == 5 ? .045 : .03);
  if (vC < 2) c = nv0 < -.3 ? fosco(vec3(.012, .012, .013), oc * .5) : pintura(vC == 0 ? vT1 : vT2, nl, v, oc, suj); // avesso da lata é forro, não é cor de fábrica
  else if (vC == 2) { c = fosco(vec3(.012, .013, .014), oc * .6) + uEmissao * uNoite * uSalao * vec3(2.6, 2.5, 2.4); vernizDe(nl, oc, .03, 1.); }
#ifdef DENTRO
  else if (forro) { c = forrar(alb, liso, n, v, aspero, oc); if (vC == 9 && rug < .2) vernizDe(n0, oc, rug, 1.); }
  else if (vC == 19) c = retrovisor(v);
  else if (vC == 20) c = relogio(n, v, oc, luz);
#else
  else if (vC == 3) { c = fosco(alb * mix(1., .6, uMolhado) + suj * .02, oc); zBrilho = vec3(.03 * oc); }
  else if (vC == 9) { eSol *= .3; c = fosco(alb * .8, oc * .5) + uEmissao * uNoite * alb * (.4 + uSalao * vec3(.86, .95, 1.) * (17. + 11. * n.y)); }
#endif
  else if (vC == 4 || vC == 9 || vC == 13) {
    c = vec3(0);
    zMetal = vC == 13 ? vec3(.5) : alb * .9;
    zMetalRug = vC == 13 ? .34 : rug;
    zMetalK = 1.;
    if (vC == 13) luz = vec3(1., .16, .02) * uEmissao * vLz.x * vLz.x * 2600.;
  } else if (vC == 5) {
    float fr = max(dot(v, vFre), 0.);
    c = farolDe(lente, n, v, oc, brilha);
    vernizDe(nl, oc, .02, 1.);
#ifdef HEROI
    if (fundo > .1) brilha *= smoothstep(.13, .1, fundo);
#endif
    luz = vec3(1., .95, .86) * uEmissao * vLz.x * (2600. + 3.2e5 * vLz.x * pow(fr, 34.) + 2.2e4 * fr * fr * fr) * brilha;
  } else if (vC >= 6 && vC <= 8) { // lanterna, seta e ré são a msm peça com tinta diferente
    float gato, tr = .3 + .7 * abs(dot(v, vFre));
    vec3 tinta = vC == 6 ? vec3(.86, .045, .035) : vC == 7 ? vec3(.95, .42, .04) : vec3(.88);
    c = lanterna(lente, tinta, n, v, oc, brilha, gato);
    vernizDe(nl, oc, .03, 1.);
    luz = tinta * volta * 7. * gato;
#ifdef HEROI
    if (fundo > .1) { brilha *= smoothstep(.13, .1, fundo); luz *= brilha; }
#endif
    if (vC == 6) luz += acender(vec3(1., .026, .012), vec3(1., .1, .03), brilha, uEmissao * tr * min(vLz.x, .5) * 900., uEmissao * tr * vLz.y * 7000.);
    else if (vC == 7) luz += acender(vec3(1., .3, .015), vec3(1., .42, .05), brilha, 0., uEmissao * 8000. * (vL.x > 0. ? vLz.z : vLz.w));
    else luz += vec3(1., .97, .9) * uEmissao * 6000. * vMs.x * brilha;
  } else if (vC == 10) { c = fosco(alb, oc); vernizDe(nl, oc, .04, 1.); }
  else if (vC == 11) c = fosco(alb, ocF);
  else if (vC == 12 || vC == 17) { // chapa, e o adesivo que devolve farol
    vec2 q = vC == 12 ? vec2(mod(vMs.z, 4.), floor(vMs.z / 4.)) : vec2(3., 11.), beira = vC == 12 ? vec2(.004, .996) : vec2(.01, .99);
    vec3 t = texture(tChapa, (q + clamp(vCor.xy, beira.x, beira.y)) * vec2(.25, 1. / 12.)).rgb;
    c = fosco(t * .85, max(oc, vC == 12 ? .5 : .6));
    if (vC == 12) { vernizDe(n, oc, .4, .6); luz = t * uEmissao * step(vFre.x * n.x + vFre.z * n.z, 0.) * vLz.x * 13.; } // película é semifosca. lisa, o sol das três apagava a letra inteira
    else { vernizDe(n, oc, .1, .8); soma = t * volta * 2.; }
  } else if (vC >= 15 && vC < 17) { // giroflex: três piscadas de um lado, três do outro
    float lado = vC == 15 ? 0. : .5, f = fract(uTempo * 1.15 + lado), on = step(45.5, vMs.z) * step(f, .42) * step(.45, fract(f * 7.));
    vec3 k = vC == 15 ? vec3(1., .02, .02) : vec3(.02, .1, 1.);
    c = fosco(k * .35, oc);
    vernizDe(nl, oc, .04, 1.);
    luz = k * uEmissao * on * 5.5e4;
  } else { // roda: metade lata, metade tinta
    zMetal = vT1.rgb * vT1.rgb;
    zMetalK = vT1.a;
    c = fosco(zMetal, oc) * (1. - vT1.a);
    vernizDe(n, oc, .1 + suj * .4, .8);
  }
  if (zMetalK > 0.) {
    vec3 vale;
    c += metalico(zMetal, n, v, zMetalRug, oc, vale) * zMetalK;
    olhar(0, reflect(-v, n), zMetalRug, vale * zMetalK);
  }
  if (zBrilho.x > 0.) olhar(0, reflect(-v, n), zBrilhoRug, zBrilho);
  float passa = 1. - zLama, base = passa; // quanto do que tá embaixo escapa do que veio por cima
  if (zForca > 0.) {
    float nv = max(dot(zN, v), .03), F = fresnel(nv, .04) * zForca;
    olhar(4, reflect(-v, zN), zRug, vec3(F * ocReflexo(nv, zOc, .05)));
    c = c * (1. - F) + (min(brilhoSol(zN, v, zRug + .07, vec3(.04)), vec3(60.)) + lampadas(zN, v, zRug + .08, vec3(.04))) * zForca;
    base *= 1. - F;
  }
#ifdef HEROI
  if (fundo > .1 && vC >= 5 && vC <= 8) { float k; c = estourar(c, n, v, oc, fundo, k); passa *= k; base *= k; }
#endif
  c = mix(c, zCrosta, zLama) + soma;
  for (int i = 0; i < 6; i++) {
    vec3 vale = olhaK[i] * (i < 4 ? base : i < 5 ? passa : 1.);
    if (vale.x + vale.y + vale.z > 0.) c += entorno(olhaR[i], olhaG[i]) * vale;
  }
  cor = vec4(neblina(min(c, vec3(80.)), vP) + min(luz, vec3(400.)), vMs.w);
#endif
}
#endif
// RNCWEB
