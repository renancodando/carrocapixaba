#incluir quadro
layout(location = 0) in vec3 aPos;  // x e z em fração do tamanho, y em metros
layout(location = 1) in vec3 aNor;
layout(location = 2) in float aMat;
layout(location = 3) in vec4 iPos;  // posição, pra onde olha
layout(location = 4) in vec4 iTam;  // largura, profundidade, cor, semente
uniform vec4 uBase;
out vec3 vP;
out vec3 vN;
out vec3 vM;        // posição na peça, em metros
flat out vec4 vC;   // cor, material
flat out vec4 vT;   // largura, profundidade, semente, distância
void main() {
  vec2 N = vec2(sin(iPos.w), cos(iPos.w)), T = vec2(N.y, -N.x);
  vM = vec3(aPos.x * iTam.x, aPos.y, aPos.z * iTam.y);
  vec3 pe = iPos.xyz + uBase.xyz;
  vP = curvar(pe + vec3(T.x * vM.x + N.x * vM.z, vM.y, T.y * vM.x + N.y * vM.z));
  vN = vec3(T.x * aNor.x + N.x * aNor.z, aNor.y, T.y * aNor.x + N.y * aNor.z);
  vec3 c = vec3(floor(iTam.z / 65536.), mod(floor(iTam.z / 256.), 256.), mod(iTam.z, 256.)) / 255.;
  vC = vec4(pow(c, vec3(2.2)), aMat);
  vT = vec4(iTam.xy, iTam.w, length(pe.xz));
  gl_Position = vT.w > uBase.w ? vec4(2, 2, 2, 1) : uVP * vec4(vP, 1.);
}
//@fragmento
flat in vec4 vC;
in vec3 vM;
#ifdef PASSE_SOMBRA
void main() { if (vC.w > .5 && vC.w < 1.5 && fract(vM.x * 9.) > .35) discard; }
#else
#incluir mundo
uniform vec4 uBase;
in vec3 vP;
in vec3 vN;
flat in vec4 vT;
out vec4 cor;
void main() {
  float g = grao(gl_FragCoord.xy + 5.588 * mod(uQuadroN, 8.));
  if (smoothstep(uBase.w, uBase.w * .86, vT.w) < g) discard;
  int k = int(vC.w + .5);
  vec2 xz = vP.xz + uAtlas.xy, uv = xz * uAtlas.z;
  vec3 v = normalize(vP), n = normalize(vN);
  if (dot(n, v) > 0.) n = -n;
  float dist = length(vP), perto = smoothstep(60., 15., dist), passa = 0.;
  vec4 d = detalhe(vec2(vM.x + vM.z + vT.z * .01, vM.y) * .7, 12.);
  Material m;
  m.n = n; m.f0 = .04; m.rug = .85; m.espelha = 0.; m.cor = vC.rgb;
  m.oc = mix(textureLod(tCor, uv, 0.).a, 1., .5);
  if (k == 0) {
    m.cor *= mix(1., d.x, .25 * perto) * (1. - .35 * smoothstep(.5, .9, ruidoV(vec2(vM.x * 6. + vT.z, vM.y))) * step(abs(n.y), .5) * smoothstep(.1, -.2, vM.y));
    if (n.y < -.5) m.oc *= .55 + .35 * clamp(vM.z / vT.y, 0., 1.); // forro da laje fica no escuro perto da parede
  } else if (k == 1) {
    float poste = step(abs(fract(vM.x / 1.15 + .5) - .5) * 1.15, .022);
    if (poste < .5 && g > .52) discard; // vidro no pontilhado: o TAA junta e vira transparência
    m.cor = mix(vec3(.028, .05, .046), vec3(.5), poste);
    m.rug = mix(.05, .35, poste); m.f0 = mix(.07, .5, poste);
  } else if (k == 2) { m.cor = vec3(.42); m.rug = .32; m.f0 = .45; }
  else if (k == 3) {
    float lista = step(.5, fract(vM.x / .5)) * step(.45, fract(vT.z * .137)), onda = sin(vM.x * 5.3 + vT.z);
    m.cor = mix(m.cor, vec3(.72), lista) * (.9 + .1 * onda);
    m.n = normalize(n + vec3(.05 * onda, 0, 0));
    passa = .5;
    if (vM.z > vT.y - .01 && vM.y < -.63 - .05 * abs(sin(vM.x * 12.6))) discard; // babado
  } else if (k == 4) {
    vec2 q = vec2(vM.x + .14, vM.y - .29);
    float r = length(q), grade = smoothstep(.245, .235, r) * step(.5, n.y < .5 && abs(vM.x) < vT.x * .499 && vM.z > vT.y - .01 ? 1. : 0.), aro = step(.5, fract(r * 34.));
    m.cor = mix(vec3(.6, .6, .57) * (.8 + .25 * d.x), vec3(.02 + .16 * aro), grade);
    m.cor *= 1. - .4 * smoothstep(.55, .95, ruidoV(vec2(vM.x * 9., vM.y * 2.) + vT.z)) ;
    m.rug = .55;
  } else {
    float tabua = fract((vM.x + vM.z) / .11);
    m.cor *= (.75 + .4 * acaso1(floor((vM.x + vM.z) / .11) + vT.z)) * (1. - .55 * smoothstep(.1, .0, tabua) * perto);
    m.oc *= .45 + .4 * clamp(1. + vM.z / vT.y, 0., 1.);
  }
  m.cor *= 1. - .2 * uMolhado;
  float sol = sombraMapa(vP, n) * sombraNuvem(vP);
  vec3 c = acender(m, vP, sol, textureLod(tLuz, uv, 0.).r * .8 * smoothstep(12., 4., vM.y));
  if (passa > 0.) c += m.cor / PI * uSolCor.rgb * sol * max(-dot(n, uSol.xyz), 0.) * passa;
  cor = vec4(neblina(c, vP), 0.);
}
#endif
// RNCWEB
