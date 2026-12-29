// O vidro visto do banco. Dois passes: GOTA (opaca, gruda no carro) e a película de poeira e reflexo por cima da rua.
#incluir quadro
layout(location = 0) in vec3 aPos;
layout(location = 2) in vec4 aNor;
layout(location = 5) in vec4 iPos;
layout(location = 6) in vec4 iQ;
layout(location = 10) in vec4 iMais;
uniform float uEsc;
out vec3 vP;
out vec3 vN;
out vec3 vL;
flat out float vId;
vec3 gira(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  vL = aPos * (uEsc / 3200.) * iPos.w;
  vN = aNor.xyz;
  vP = gira(iQ, vL) + iPos.xyz;
  vId = floor(iMais.w * 255. + .5);
  gl_Position = uVP * vec4(vP, 1.);
  gl_Position.z = max(gl_Position.z, .272 * gl_Position.w - .076);
}
//@fragmento
#incluir mundo
uniform vec4 uBase;      // y e z do pé do vidro, altura dele, rumo do vento no vidro (+ sobe, - desce)
uniform vec3 uSobe;
uniform vec4 uBraco[2];  // x e altura do eixo, raio de dentro e de fora
uniform vec4 uCiclo;     // tempo na passada, quanto dura a passada, quanto dura o ciclo, giro
uniform vec4 uAgua;      // quanto chove, há quanto tempo, sujeira, sol batendo
uniform vec3 uTrinca;    // onde bateu, no plano do vidro, e quanto
#incluir trinca
in vec3 vP;
in vec3 vN;
in vec3 vL;
flat in float vId;
out vec4 cor;
// faz quanto tempo que a palheta passou aqui. é isso que desenha o leque limpo sem textura nenhuma
float idade(vec2 p, out float leque) {
  float t = uAgua.y, ja = uCiclo.x < uCiclo.y ? uCiclo.w * pow(sin(PI * uCiclo.x / uCiclo.y), 2.) : 0.;
  leque = 0.;
  for (int i = 0; i < 2; i++) {
    vec2 d = p - uBraco[i].xy;
    float r = length(d), a = atan(d.y, -d.x) - .05;
    if (r < uBraco[i].z || r > uBraco[i].w) continue;
    if (abs(a - ja) * r < .017) return 0.; // embaixo da borracha não sobra gota
    if (a < 0. || a > uCiclo.w) continue;
    leque = 1.;
    float ida = asin(sqrt(a / uCiclo.w)) / PI * uCiclo.y, volta = uCiclo.y - ida, x = uCiclo.x;
    if (uCiclo.z > 0.) t = min(t, x > volta ? x - volta : x > ida ? x - ida : x + uCiclo.z - volta);
  }
  return t;
}
#ifdef GOTA
uniform sampler2D tAnterior;
uniform vec2 uFaixa; // pé e topo do para-brisa na tela. fora daí é painel e teto, e a gota ficava preta
vec3 pingos(vec2 p, float esc, float t, float taxa, float tam) {
  vec2 a = p * esc, id = floor(a), h = acaso2(id + esc), k = acaso2(id.yx * 1.7 + esc * 3.);
  float nasce = k.x / taxa, r = tam * (.3 + .7 * h.x * h.y * 2.) * smoothstep(nasce, nasce + .1, t);
  vec2 d = fract(a) - .5 - (h - .5) * .55;
  float g = atan(d.y, d.x);
  d *= 1. + .13 * sin(g * 2. + h.x * 40.) + .08 * sin(g * 3. + h.y * 40.);
  return r > .01 && length(d) < r ? vec3(d / r, 1.) : vec3(0);
}
// a que escorre: devagar desce, a partir de uns 60 por hora o vento empurra pra cima
vec3 fio(vec2 p, float vel, float t) {
  float col = floor(p.x / .031);
  vec2 h = acaso2(vec2(col, 7.3));
  float y = p.y / .34 * sign(vel) - uTempo * abs(vel) * (.5 + h.x) + h.y * 9., q = floor(y), f = y - q;
  vec2 g = acaso2(vec2(col, q));
  if (g.y > min(uAgua.x * .5 + .12, .5) || t < .5 + g.x) return vec3(0);
  float x = (p.x / .031 - col - .5) * .031 - (g.x - .5) * .016 + sin(p.y * 70. + h.x * 30.) * .0013, z = (f - .82) * .34, raio = .0036 + .002 * h.y;
  vec2 d = z > 0. ? vec2(x, z) / raio : vec2(x / (raio * mix(.82, .16, smoothstep(0., .2, -z))), 0.);
  d.y *= sign(vel);
  return dot(d, d) < 1. && z > -.2 ? vec3(d, 1.) : vec3(0);
}
void main() {
  vec3 n = normalize(vN);
  bool lado = abs(n.x) > .72;
  vec2 p = lado ? vec2(vL.z, vL.y) : vL.z > uBase.y - 1.4 ? vec2(vL.x, dot(vL.yz - uBase.xy, uSobe.yz)) : vec2(vL.x, vL.y);
  float l, t = lado || vL.z < 0. ? uAgua.y : idade(p, l), taxa = (lado ? .5 : 1.) * uAgua.x;
  vec3 g = pingos(p, 62., t, taxa * .32, .36);
  if (g.z < .5) g = pingos(p + 3.7, 150., t, taxa * .55, .34);
  if (g.z < .5) g = fio(lado ? vec2(vL.y * .8 + vL.z * .1, -vL.z) : p, lado ? .3 + abs(uBase.w) * 2. : uBase.w, t);
  if (g.z < .5) discard;
  // gota é uma lentezinha: mostra a rua de cabeça pra baixo
  vec2 uv = gl_FragCoord.xy * uTela.zw + vec2(lado ? 0. : g.x, -g.y) * vec2(uTela.y / uTela.x, 1.) * .2;
  uv.y = clamp(uv.y, uFaixa.x, uFaixa.y);
  float b = dot(g.xy, g.xy);
  vec3 c = textureLod(tAnterior, clamp(uv, .004, .996), 0.).rgb * mix(1.02, .42, smoothstep(.45, 1., b));
  c = max(c, harmonico(vec3(0, 1, 0)) * .15); // toda gota guarda um pedaço de céu, até a que cairia em cima do teto preto
  vec2 s = g.xy - vec2(.3, .42);
  c += (uSolCor.rgb * .05 + harmonico(vec3(0, 1, 0)) * .35) * smoothstep(.05, .0, dot(s, s));
  cor = vec4(c, vId);
}
#else
void main() {
  vec3 v = -normalize(vP), n = normalize(vN);
  float nv = abs(dot(n, v)), F = fresnel(max(nv, .05), .04), l = 0.;
  bool frente = abs(n.x) < .72 && vL.z > uBase.y - 1.4;
  if (frente) idade(vec2(vL.x, dot(vL.yz - uBase.xy, uSobe.yz)), l);
  float po = (.35 + .65 * ruidoV(vL.xy * vec2(9., 23.) + vL.z * 7.)) * (1. - .55 * l) * (.6 + 2.2 * uAgua.z) * (1. - .8 * uMolhado);
  // poeira contra o sol acende: quem dirige pro poente sabe
  float olha = max(dot(-v, uSol.xyz), 0.), sol = uAgua.w * sombraNuvem(vP);
#ifndef SOMBRA_LEVE
  sol *= sombraMapa(vP + n * .02, n);
#endif
  vec3 c = uSolCor.rgb * sol * po * (.0011 + .016 * pow(olha, 14.)) + harmonico(vec3(0, 1, 0)) * po * .006;
  // o painel refletindo no vidro, de leve
  c += frente ? F * .05 * (harmonico(vec3(0, 1, 0)) + uSolCor.rgb * max(uSol.y, 0.) * sol / PI) : F * .1 * harmonico(vec3(0, 1, 0));
  float a = min(.018 + po * .02 + F * .18, .5);
  if (frente && uTrinca.z > 0.) {
    float tr = teia(vec2(vL.x, dot(vL.yz - uBase.xy, uSobe.yz)), uTrinca.xy, uTrinca.z);
    c += tr * .3 * (harmonico(vec3(0, 1, 0)) * .5 + uSolCor.rgb * sol * (.05 + .5 * pow(olha, 3.))); // contra o sol cada trinca acende
    a = max(a, tr * .62);
  }
  cor = vec4(c, a);
}
#endif
// RNCWEB
