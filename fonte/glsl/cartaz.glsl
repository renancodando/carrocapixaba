#incluir quadro
#incluir ruido
// árvore de longe: um quadrado só, com 8 vistas assadas da árvore de perto
layout(location = 0) in float aX;     // 1/60 m
layout(location = 2) in float aY;     // 1/16 m
layout(location = 3) in float aZ;
layout(location = 1) in vec4 aQual;   // escala, espécie, giro, tom
uniform vec3 uBloco;
uniform vec4 uLimite;
uniform vec2 uTam[11];
uniform vec4 uMiolos[11];
uniform vec4 uCopas[11]; // raio, meia altura, quanto é fiapo, se a copa é fechada
out vec3 vP;
out vec3 vPe;
out vec2 vUV;
flat out vec4 vQ; // camada, vista, giro, tom
flat out vec3 vMiolo;
flat out vec3 vCopa; // raio, meia altura, quanto a folha acende contra o sol
flat out vec2 vRala;
flat out vec4 vDesvio; // quanto o eixo anda até a vista assada, ângulo até ela, metro em uv, altura do miolo
#ifdef PASSE_SOMBRA
out float vSobe;
flat out vec4 vCorte;
#endif
void main() {
  vec3 pe = vec3(aX / 60., aY * .0625, aZ / 60.) + uBloco;
  int e = int(aQual.y + .5);
  float esc = aQual.x / 100., d = length(pe.xz), giro = aQual.z / 255. * 6.2831853;
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1), porte = vec2(1. + .15 * sin(aQual.w / 255. * 41.), 1. + .13 * sin(aQual.w / 255. * 73. + 1.)), tam = uTam[e] * porte * esc;
#ifdef PASSE_SOMBRA
  // sol a pino não faz sombra de lado: o quadro encara o sol e o fragmento acha na foto que altura da árvore é aquela
  vec2 f = normalize(uSol.xz + 1e-4);
  bool some = d < uLimite.x - uLimite.y || d > uLimite.z;
#else
  vec2 f = -pe.xz / max(d, 1e-3);
  bool some = d < uLimite.x - uLimite.y || d > uLimite.z || fract(aQual.w * .618) > (e == 5 ? 1. - smoothstep(uLimite.z * .14, uLimite.z * .34, d) : uLimite.w + (1. - smoothstep(uLimite.z * .4, uLimite.z, d)));
#endif
  vec2 l = vec2(f.y, -f.x);
#ifdef PASSE_SOMBRA
  vec3 cima = cross(uSol.xyz, vec3(l.x, 0, l.y));
  vec2 bola = uCopas[e].xy * porte * esc;
  float yc = uMiolos[e].y * porte.y * esc, m = length(vec2(bola.y * cima.y, bola.x * uSol.y)), chao = yc * cima.y - m;
  vSobe = mix(min(chao, 0.), chao + 2. * m, q.y);
  vCorte = vec4(chao, 2. * m, max(yc - bola.y, 0.) / tam.y, min(yc + bola.y, tam.y) / tam.y);
  vec3 p = pe + vec3(l.x, 0, l.y) * (q.x * 2. - 1.) * tam.x + cima * vSobe + uSol.xyz * yc * uSol.y;
#else
  vec3 p = pe + vec3(l.x, 0, l.y) * (q.x * 2. - 1.) * tam.x + vec3(0, q.y * tam.y, 0);
#endif
  p.xz += uVento.xy * q.y * uVento.z * .011 * (.6 + .4 * sin(uTempo * 1.1 + dot(pe.xz + uAtlas.xy, vec2(.13, .17))));
  vP = curvar(p);
  vPe = pe;
  vUV = q;
  float cg = cos(giro), sg = sin(giro);
  vMiolo = uMiolos[e].xyz * porte.xyx * esc;
  vMiolo.xz = mat2(cg, -sg, sg, cg) * vMiolo.xz;
  vMiolo += pe;
  vCopa = vec3(uCopas[e].xy * porte * esc, uMiolos[e].w);
  vRala = uCopas[e].zw;
  // qual das 8 vistas: a árvore girada de "giro" vista por um olho no azimute f. com o sinal trocado a árvore se espelhava na troca
  float az = giro - atan(f.x, f.y), k = az / 6.2831853 * 8.;
#ifndef PASSE_SOMBRA
  k += (acaso(vec2(aX, aZ) + mod(uQuadroN, 16.)) - .5) * .35;
#endif
  float vista = floor(k + .5), av = vista / 8. * 6.2831853;
  vDesvio = vec4(dot(uMiolos[e].xz * porte.x * esc, vec2(cos(av) - cos(az), sin(av) - sin(az))) / (2. * tam.x), az - av, .5 / tam.x, uTam[e].y / max(uMiolos[e].y, .1));
  vQ = vec4(float(e), mod(vista, 8.), giro, aQual.w / 255.);
  gl_Position = some ? vec4(2, 2, 2, 1) : uVP * vec4(vP, 1.);
}
//@fragmento
uniform sampler2DArray tCartaz;
in vec3 vP;
in vec3 vPe;
in vec2 vUV;
flat in vec4 vQ;
flat in vec3 vMiolo;
flat in vec3 vCopa;
flat in vec2 vRala;
flat in vec4 vDesvio;
#ifdef PASSE_SOMBRA
in float vSobe;
flat in vec4 vCorte;
#endif
vec3 celula(vec2 uv) { return vec3((vec2(mod(vQ.y, 4.), floor(vQ.y / 4.)) + clamp(uv, vec2(.01, .005), vec2(.99, .995))) * vec2(.25, .5), vQ.x); }
#ifdef PASSE_SOMBRA
void main() {
  vec3 q = celula(vUV);
  q.y = (floor(vQ.y / 4.) + clamp(vSobe < vCorte.x ? vSobe / max(vCorte.x, .01) * vCorte.z : mix(vCorte.z, vCorte.w, (vSobe - vCorte.x) / vCorte.y), .005, .995)) * .5;
  if (texture(tCartaz, q).a < .4) discard;
}
#else
#incluir mundo
#incluir folhagem
uniform sampler2DArray tCartazN;
uniform vec4 uLimite;
uniform vec4 uTintas[11];
uniform vec4 uFlores[11];
out vec4 cor;
// a vista assada quase nunca é a do olho. põe o tronco no lugar e, se a copa é fechada, gira a casca dela também: sem isso duas vistas misturadas
// viravam borrão e o coqueiro ganhava dois troncos. em copa rala não gira: o que aparece ali no meio é o tronco, e ele entortava
vec2 alinhar() {
  vec3 o = vP - vMiolo;
  vec2 f = -normalize(vPe.xz);
  float x = dot(o.xz, vec2(f.y, -f.x)), R = vCopa.x * sqrt(max(1. - o.y * o.y / (vCopa.y * vCopa.y), 0.)), s = clamp(x / max(R, .01), -1., 1.), c = sqrt(1. - s * s), e = vDesvio.y * c * vRala.y;
  return vUV + vec2(vDesvio.x * min(pow(vUV.y * vDesvio.w, 1.7), 1.) - R * (s * e * e * .5 + c * e) * vDesvio.z, 0.);
}
void main() {
  vec3 q = celula(alinhar());
  vec4 t = texture(tCartaz, q, -.6), nt = texture(tCartazN, q, -.6);
  float g = grao(gl_FragCoord.xy + 5.588 * mod(uQuadroN, 8.)), d = length(vPe.xz);
  // casuarina é fiapo e eucalipto é quase: vale a cobertura média, sorteada por pixel. com corte seco fechava inteiro e parecia vela derretida
  if (t.a < mix(mix(.4, .12 + .7 * g, .7), .1 + .84 * g, vRala.x)) discard;
  // entra por tufo, atrás da malha ainda inteira. meio transparente a copa ficava com um fantasma do lado
  float chega = smoothstep(uLimite.x - uLimite.y, uLimite.x - uLimite.y * .5, d);
  if (chega < 1. && ruidoV(vec2(vUV.x / vDesvio.z, vP.y - vPe.y) * 2.2 + vQ.z * 9.) * .8 + g * .2 >= chega) discard;
  int e = int(vQ.x + .5);
  vec3 c = t.rgb / max(t.a, .05), banho = nt.xyz / max(t.a, .1) * 2. - 1., olha = normalize(vP);
  float marca = nt.w / max(t.a, .1), ao = min(abs(marca * 2. - 1.), 1.), viva = smoothstep(.5, .56, marca), poste = textureLod(tLuz, atlas(vPe.xz), 0.).r, cg = cos(vQ.z), sg = sin(vQ.z);
  banho.xz = mat2(cg, -sg, sg, cg) * banho.xz;
  if (viva < .4) {
    vec3 nt = normalize(banho + vec3(0, .01, 0));
    // o quadrado passa no eixo do tronco: sem sair pra fora da casca ele levava a sombra dele mesmo e ficava cinza
    cor = vec4(neblina(iluminar(c, nt, vP, .9, .04, Luzes(sombraMapa(vP + uSol.xyz * .55, nt) * sombraNuvem(vP), ao * .8, poste * .6)), vP), 0.);
    return;
  }
  c *= tomDoPe(vQ.w);
  if (uTintas[e].a > 0. && vQ.w > .84) c = mix(c, uFlores[e].rgb, uTintas[e].a * smoothstep(.2, .5, ao) * step(.4, vUV.y));
  // o quadrado é chato, mas a copa não: acha onde o olho bate nela e conta a sombra a partir dali
  vec3 o = vP - vMiolo;
  vec2 entra = atravessa(o, -olha, vCopa.xy);
  o -= olha * max(entra.y - .3 - .7 * (1. - ao), 0.);
  vec2 s = atravessa(o, uSol.xyz, vCopa.xy);
  // de longe não dá pra guardar o lado de cada folha: sorteia por tufo e a média bate com a de perto
  // fiapo de casuarina é fino demais pra ter tufo: aí o sorteio é por pixel e quem tira a média é o TAA
  bool fiapo = vRala.x > .5;
  // o tremido é pra derreter a borda do tufo: no nível leve a troca é a 34 m e a copa aparecia em quadradinho
  vec2 treme = gl_FragCoord.xy + 5.588 * mod(uQuadroN, 8.);
  vec3 sorte = acaso3(fiapo ? treme : floor(q.xy * vec2(300., 150.) + (acaso2(treme) - .5) * 1.1) + q.z) * 2. - 1.;
  vec3 redonda = normalize(banho + vec3(0, .02, 0)), n = normalize(sorte * .6 + redonda * .22 - olha * .75);
  float folha = pingo(clamp(ao + dot(banho, uSol.xyz), 0., 1.), fiapo ? .5 + .3 * sorte.x : ruidoV(q.xy * vec2(280., 140.)));
  float sol = sombraMapa(vMiolo + o + uSol.xyz * (s.y + .8), uSol.xyz) * sombraNuvem(vP) * mix(1., folha, viva);
  ao = ceuDentro(ao, banho.y);
  vec3 r = folhagem(c, n, redonda, vP, sol, ao, poste * .5 * ao, viva * vCopa.z);
  cor = vec4(neblina(r, vP), 0.);
}
#endif
// RNCWEB
