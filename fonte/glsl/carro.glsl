#incluir quadro
layout(location = 0) in vec3 aPos;    // 1/3200 m
layout(location = 1) in vec2 aCl;     // classe, oclusão
layout(location = 2) in vec4 aNor;
layout(location = 4) in vec4 aCor;    // raiz da cor; a = rugosidade (7 bits) + metal (1 bit)
layout(location = 5) in vec4 iPos;    // relativa à câmera, escala
layout(location = 6) in vec4 iQ;
layout(location = 7) in vec4 iPinta;  // na roda é a cor do aro
layout(location = 8) in vec4 iPinta2;
layout(location = 9) in vec4 iLuz;    // farol, freio, seta esq., seta dir. (na roda: calor do disco)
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
void main() {
  vec3 p = aPos * (uEsc / 3200.) * iPos.w, n = aNor.xyz;
#ifdef HEROI
  vec3 torto;
  p += amassado(p, n, torto);
  vGiro = iQ;
#endif
  vL = p;
  vN = gira(iQ, n);
  vP = curvar(gira(iQ, p) + iPos.xyz);
  vC = int(aCl.x + .5); vAo = aCl.y / 255.;
  vCor = aCor;
  if (vC == 11) vCor.r = abs(aNor.x); // pneu: quanto disso é flanco
  vT1 = iPinta; vT2 = iPinta2; vLz = iLuz; vMs = vec4(iMais.xy, floor(iMais.zw * 255. + .5));
  vFre = gira(iQ, vec3(0, 0, 1));
  gl_Position = uVP * vec4(vP, 1.);
}
//@fragmento
#ifdef PASSE_SOMBRA
void main() {}
#else
#incluir mundo
uniform sampler2D tChapa;
uniform vec2 uHorizonte[16]; // tangente da altura do que tem em volta, quanto disso é prédio
#ifdef HEROI
uniform vec4 uLampadas[8];
#incluir amassado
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
    vec3 chao = textureLod(tCor, atlas(q), 1. + rug * 4.).rgb * (harmonico(vec3(0, 1, 0)) + uSolCor.rgb * max(uSol.y, 0.) * gSol / PI + uPoste.rgb * gPoste);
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
// luz direta e ambiente em cima de uma cor fosca
vec3 fosco(vec3 c, vec3 n, float oc) {
  vec3 r = c * (uSolCor.rgb * (max(dot(n, uSol.xyz), 0.) * gSol / PI) + harmonico(n) * oc + uChao.rgb * (1. - oc) * .3) + farol(vP, n, c);
#ifdef HEROI
  // o clarão do próprio farol volta da pista. sem isso, em rodovia sem poste o carro vira uma mancha preta
  r += c * vec3(1., .93, .82) * uFarolP.w * 2.2e-5 * oc * (.75 + .45 * dot(n, uFarolD.xyz));
  for (int i = 0; i < 8; i++) {
    vec3 l = uLampadas[i].xyz - vP;
    float d2 = dot(l, l);
    r += c * vec3(1., .84, .64) * (uLampadas[i].w * max(dot(n, l) / sqrt(d2), 0.) / (d2 + 1.) / PI * (.5 + .5 * oc));
  }
#else
  r += c * uPoste.rgb * gPoste * (.35 + .65 * max(n.y, 0.)) * oc;
#endif
  return r;
}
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
vec3 reflexo(vec3 n, vec3 v, float rug) {
  return entorno(reflect(-v, n), rug);
}
#ifdef HEROI
// gota parada em cima, escorrendo do lado
vec3 gotas(vec3 n) {
  if (uMolhado < .02) return n;
  vec2 uv = n.y > .55 ? vL.xz * 34. : vec2(vL.x + vL.z, vL.y * .55 + uTempo * .05 * uChuva) * 30.;
  vec2 c = floor(uv), h = acaso2(c), d = fract(uv) - .25 - .5 * h;
  float r = .1 + .2 * h.x, k = smoothstep(r, r * .55, length(d)) * step(h.y, .72 * uMolhado) * smoothstep(11., 4., length(vP));
  vec3 t = normalize(cross(n, vec3(.13, .2, 1.))), b = cross(n, t);
  return normalize(n + (t * d.x + b * d.y) / r * k * .75);
}
#endif
vec3 metalico(vec3 c, vec3 n, vec3 v, float rug, float oc) {
  float nv = max(dot(n, v), .03);
  return reflexo(n, v, rug) * envBRDF(c, rug, nv) * ocReflexo(nv, oc, rug) + min(brilhoSol(n, v, rug, c), vec3(40.)) + lampadas(n, v, rug, c) + farol(vP, n, c * .4) + c * harmonico(n) * oc * .06;
}
// verniz por cima de tudo que é liso
vec3 envernizar(vec3 base, vec3 n, vec3 v, float oc, float rug, float forca) {
  float nv = max(dot(n, v), .03), F = fresnel(nv, .04) * forca;
  return base * (1. - F) + reflexo(n, v, rug) * F * ocReflexo(nv, oc, .05) + (min(brilhoSol(n, v, rug + .07, vec3(.04)), vec3(60.)) + lampadas(n, v, rug + .08, vec3(.04))) * forca;
}
vec3 pintura(vec4 tinta, vec3 n, vec3 v, float oc, float suj) {
  vec3 c = tinta.rgb * tinta.rgb, nf = n;
  float met = tinta.a, d = length(vP), nv = max(dot(n, v), .03), ralou = 0.;
#ifdef HEROI
  // bateu, ralou: risco fino e comprido no sentido do raspão, com o fundo claro aparecendo e a lata no miolo
  vec3 rumo = vec3(0, 0, 1);
  for (int i = 0; i < 6; i++) if (uAmasso[i].w > .001) {
    vec3 q = vL - uAmasso[i].xyz;
    float k = min(uAmasso[i].w * 8., 1.) * exp(-dot(q, q) * 7.) * smoothstep(.85, .45, abs(n.y)); // risco é de lado, capô só entorta
    if (k > ralou) { ralou = k; rumo = vec3(-uAmassoD[i].z, 0, uAmassoD[i].x); }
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
  if (met > .05) { // floco de alumínio: cada grãozinho aponta pra um lado
    // só aparece se couber no pixel. antes o prata de longe parecia geladeira velha descongelando
    float k = smoothstep(2.6, .6, length(fwidth(vL)) * 650.) * met;
    nf = normalize(n + (acaso3(floor(vL * 650.)) - .5) * (.025 + .36 * k));
  }
  vec3 f0 = c * met * .85;
  vec3 b = fosco(c * (1. - met * .72), n, oc) + entorno(reflect(-v, nf), .5) * envBRDF(f0, .45, nv) * oc + brilhoSol(nf, v, .42, f0) * met + lampadas(nf, v, .4, f0);
#ifdef HEROI
  // casca de laranja: pintura de verdade nunca é espelho perfeito, e pó de estrada assenta no que é deitado
  vec3 nc = normalize(n + (vec3(ruidoV(vL.zy * 210. + vL.x * 90.), ruidoV(vL.xz * 210.), ruidoV(vL.xy * 210. + 7.)) - .5) * .009 * smoothstep(7., 2., d));
  float po = suj * .35 + .05 * smoothstep(.4, .95, n.y) * (.5 + .5 * ruidoV(vL.xz * 14.)) * (1. - uMolhado);
#else
  vec3 nc = n;
  float po = suj * .3;
#endif
  b = mix(b, fosco(vec3(.3, .26, .21), n, oc), po * .5);
  vec3 r = envernizar(b, nc, v, oc, .012 + lama * .4 + po * .12 + ralou * .45, 1. - max(lama * .85, ralou * .7));
  return mix(r, fosco(vec3(.21, .15, .095), n, oc), min(lama, .92));
}
// tudo aqui gira junto com a roda sem piscar: friso, sulco e poeira são só função do raio e da largura
vec3 borracha(vec3 n, vec3 v, float oc, float suj) {
  float r = length(vL.yz), flanco = smoothstep(.5, .9, vCor.r), banda = 1. - flanco;
  float friso = sin(r * 1050.) * flanco * smoothstep(.0035, .0012, fwidth(r)), q = abs(fract(vL.x * 24. + .5) - .5);
  float sulco = banda * smoothstep(.16, .1, q) * smoothstep(.02, .006, fwidth(vL.x));
  float po = suj * (.16 + .34 * banda + .2 * smoothstep(.02, 0., abs(r - .285)) * flanco) * (.65 + .35 * ruidoV(vec2(r * 60., vL.x * 40.)));
  vec3 a = mix(vec3(.026, .026, .027) * (1. + .22 * friso) + .012 * banda, vec3(.115, .102, .084), po) * (1. - .7 * sulco) * mix(1., .5, uMolhado);
  return fosco(a, n, oc * (1. - .5 * sulco)) + reflexo(n, v, mix(.62, .3, uMolhado)) * (.03 + .02 * uMolhado) * oc;
}
void main() {
  vec3 v = -normalize(vP), n = normalize(vN), luz = vec3(0);
  float nv0 = dot(n, v);
#if defined(HEROI) && !defined(VIDRO)
  // o reflexo dobra junto com a lata: é o vinco que o olho vê, não o buraco
  vec3 torto;
  amassado(vL, gira(vec4(-vGiro.xyz, vGiro.w), n), torto);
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
#ifdef VIDRO
  // insulfilm: metade do Brasil roda assim, e ainda economiza motorista modelado
  float nv = max(dot(nl, v), .03), F = fresnel(nv, .045);
  c = reflexo(nl, v, .02) * F * ocReflexo(nv, oc, .05) + min(brilhoSol(nl, v, .07, vec3(.045)), vec3(60.)) + lampadas(nl, v, .1, vec3(.045)) + fosco(vec3(.012, .014, .015), n, oc);
  float a = 1. - (1. - F) * .42;
  cor = vec4(neblina(c / a, vP) * a, a);
#else
  if (vC < 2 && nv0 < -.3) c = fosco(vec3(.012, .012, .013), n, oc * .5); // avesso da lata: por dentro é forro, não é cor de fábrica
  else if (vC == 0) c = pintura(vT1, nl, v, oc, suj);
  else if (vC == 1) c = pintura(vT2, nl, v, oc, suj);
  else if (vC == 2) c = envernizar(fosco(vec3(.012, .013, .014), n, oc * .6), nl, v, oc, .03, 1.);
  else if (vC == 3) c = fosco(alb * mix(1., .6, uMolhado) + suj * .02, n, oc) + reflexo(n, v, .5) * .03 * oc;
  else if (vC == 4) c = metalico(alb * .9, nl, v, rug, oc);
  else if (vC == 5) { // farol: refletor facetado atrás de uma lente limpa
    // lente canelada: o vidro espalha a rua em listra de pé, e no fundo tem o espelho com a lâmpada
    float w = fwidth(vL.x), k = smoothstep(.0075, .002, w), h = smoothstep(.02, .006, w);
    vec3 lateral = normalize(cross(vec3(0, 1, 0), vFre)), g = normalize(nl + lateral * (sin(vL.x * 480.) * .34 * k + sin(vL.x * 96.) * .1 * h) + vec3(0, sin(vL.y * 74.) * .12 * h, 0));
    vec3 fundo = entorno(reflect(-v, g), .1), espalha = entorno(reflect(-v, normalize(nl + vFre * .6)), .3);
    c = envernizar(mix(espalha, fundo, .6) * vec3(.5, .52, .55) * oc + fosco(vec3(.06), n, oc), nl, v, oc, .02, 1.);
    float fr = max(dot(v, vFre), 0.);
    luz = vec3(1., .95, .86) * uEmissao * vLz.x * (2600. + 3.2e5 * vLz.x * pow(fr, 34.) + 2.2e4 * fr * fr * fr);
  } else if (vC == 6) {
    c = envernizar(fosco(vec3(.3, .008, .008), n, oc), nl, v, oc, .03, 1.);
    float tr = .3 + .7 * max(-dot(v, vFre), 0.), g = .7 + .3 * step(.3, fract(vL.y * 38.));
    luz = vec3(1., .035, .02) * uEmissao * tr * g * (min(vLz.x, .5) * 900. + vLz.y * 7000.);
  } else if (vC == 7) {
    c = envernizar(fosco(vec3(.62, .2, .015), n, oc), nl, v, oc, .03, 1.);
    luz = vec3(1., .36, .02) * uEmissao * 8000. * (vL.x > 0. ? vLz.z : vLz.w);
  } else if (vC == 8) { c = envernizar(fosco(vec3(.6), n, oc), nl, v, oc, .03, 1.); luz = vec3(1., .97, .9) * uEmissao * 6000. * vMs.x; }
  else if (vC == 9) { gSol *= .3; c = fosco(alb * .8, n, oc * .5) + uEmissao * uNoite * alb * .4; }
  else if (vC == 10) c = envernizar(fosco(alb, n, oc), nl, v, oc, .04, 1.);
  else if (vC == 11) c = borracha(n, v, oc, suj);
  else if (vC == 12) {
    vec2 q = vec2(mod(vMs.z, 4.), floor(vMs.z / 4.));
    vec3 t = texture(tChapa, (q + clamp(vCor.xy, .004, .996)) * vec2(.25, 1. / 12.)).rgb;
    c = envernizar(fosco(t * .85, n, max(oc, .5)), n, v, oc, .15, .6);
    luz = t * uEmissao * step(vFre.x * n.x + vFre.z * n.z, 0.) * vLz.x * 13.; // luzinha da placa
  } else if (vC == 17) {
    vec3 t = texture(tChapa, (vec2(3., 11.) + clamp(vCor.xy, .01, .99)) * vec2(.25, 1. / 12.)).rgb;
    c = envernizar(fosco(t * .85, n, max(oc, .6)), n, v, oc, .1, .8) + t * farol(vP, v, vec3(2.));
  } else if (vC >= 15 && vC < 17) { // giroflex: três piscadas de um lado, três do outro
    float lado = vC == 15 ? 0. : .5, f = fract(uTempo * 1.15 + lado), on = step(45.5, vMs.z) * step(f, .42) * step(.45, fract(f * 7.));
    vec3 k = vC == 15 ? vec3(1., .02, .02) : vec3(.02, .1, 1.);
    c = envernizar(fosco(k * .35, n, oc), nl, v, oc, .04, 1.);
    luz = k * uEmissao * on * 5.5e4;
  } else if (vC == 13) { c = metalico(vec3(.5), n, v, .34, oc); luz = vec3(1., .16, .02) * uEmissao * vLz.x * vLz.x * 2600.; }
  else c = envernizar(metalico(vT1.rgb * vT1.rgb, n, v, .3, oc) * vT1.a + fosco(vT1.rgb * vT1.rgb, n, oc) * (1. - vT1.a), n, v, oc, .1 + suj * .4, .8);
  cor = vec4(neblina(min(c, vec3(80.)), vP) + min(luz, vec3(400.)), vMs.w);
#endif
}
#endif
// RNCWEB
