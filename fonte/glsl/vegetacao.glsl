#incluir quadro
layout(location = 0) in vec3 aPos;   // /400 = metros
layout(location = 1) in vec2 aMexe;  // balanço, camada
layout(location = 2) in vec4 aNor;   // normal, luz que chega lá dentro da copa
layout(location = 3) in vec2 aUV;
layout(location = 4) in vec4 iPos;   // posição relativa à base, escala
layout(location = 5) in vec2 iGira;  // giro, tom
layout(location = 6) in vec2 aAbre;  // quanto a carta abre a partir do centro, /8000 = metros
uniform vec3 uBase;
uniform vec4 uAssar;  // meia largura, altura, giro da vista
out vec3 vP;
out vec3 vN;
out vec2 vUV;
flat out vec3 vQ;     // camada, tom, sumiço
out float vAO;
uniform vec4 uLimite; // onde a malha vira cartaz
void main() {
  vec3 p = aPos * .0025, n = aNor.xyz;
  vUV = aUV; vAO = aNor.w * .5 + .5;
  float mexe = aMexe.x / 255.;
  vQ = vec3(aMexe.y, iGira.y, 1.);
#ifdef ASSAR
  float c0 = cos(uAssar.z), s0 = sin(uAssar.z);
  p.xz = mat2(c0, -s0, s0, c0) * p.xz;
  n.xz = mat2(c0, -s0, s0, c0) * n.xz;
  p += vec3(aAbre / 8000., 0.);
  n = normalize(n) + vec3(aAbre / 8000., 0.) * .7;
  n.xz = n.xz * mat2(c0, -s0, s0, c0);
  vN = n; vP = p;
  gl_Position = vec4(p.x / uAssar.x, p.y / uAssar.y * 2. - 1., -p.z / (uAssar.x * 2.5), 1.);
#else
  float c = cos(iGira.x), s = sin(iGira.x);
  p.xz = mat2(c, -s, s, c) * p.xz; n.xz = mat2(c, -s, s, c) * n.xz;
  vec3 pe = iPos.xyz + uBase;
  p *= iPos.w;
  if (aAbre != vec2(0)) {
#ifdef PASSE_SOMBRA
    vec3 olho = uSol.xyz;
#else
    vec3 olho = -normalize(p + pe);
#endif
    vec3 dir = normalize(vec3(olho.z, 0., -olho.x) + vec3(1e-5, 0, 0)), cima = cross(olho, dir);
    vec3 abre = (dir * aAbre.x + cima * aAbre.y) * iPos.w / 8000.;
    p += abre;
    n = normalize(n) + abre * .7;
  }
  // vento: a copa inteira cede e a folha treme por cima
  float forca = uVento.z * .012, f = dot(pe.xz + uAtlas.xy, vec2(.13, .17));
  p.xz += uVento.xy * mexe * p.y * forca * (.55 + .45 * sin(uTempo * 1.1 + f)) * .11;
  p += vec3(sin(uTempo * 3.1 + f + aPos.x * .02), sin(uTempo * 3.7 + aPos.z * .02), cos(uTempo * 2.7 + f + aPos.y * .02)) * mexe * (.008 + forca * .07);
  vP = curvar(p + pe);
  vN = n;
  vQ.z = 1. - smoothstep(uLimite.x - uLimite.y, uLimite.x, length(pe.xz));
  gl_Position = uVP * vec4(vP, 1.);
#endif
}
//@fragmento
uniform sampler2DArray tFolha;
in vec3 vP;
in vec3 vN;
in vec2 vUV;
flat in vec3 vQ;
in float vAO;
#ifdef PASSE_SOMBRA
void main() { if (vQ.x > .5 && texture(tFolha, vec3(vUV, vQ.x - 1.)).a < .4) discard; }
#else
#incluir mundo
uniform vec3 uCasca;
uniform vec4 uTinta;  // cor média da folha da espécie, flor da época
uniform vec3 uFlor;
#ifdef ASSAR
layout(location = 0) out vec4 cor;
layout(location = 1) out vec4 nor;
#else
out vec4 cor;
#endif
void main() {
  bool folha = vQ.x > .5;
  vec3 c, n = normalize(vN);
  float a = 1.;
  if (folha) {
    vec4 t = texture(tFolha, vec3(vUV, vQ.x - 1.), -1.);
    a = t.a;
    c = t.rgb * t.rgb;
#ifndef ASSAR
    // recorte com grão: com o TAA junto, a folha fina não some de longe
    float g = grao(gl_FragCoord.xy + 5.588 * mod(uQuadroN, 8.));
    if (a < mix(.42, .15 + .7 * g, .7)) discard;
    if (length(vP) < 1.2 * g + .3) discard; // passou raspando na câmera
#endif
    c *= mix(vec3(1), vec3(1.25, 1.02, .72), fract(vQ.y * 7.3) * .5) * (.78 + .5 * fract(vQ.y * 3.1)) * uTinta.rgb;
  } else {
    vec4 d = detalhe(vUV * vec2(1., 2.), 14.);
    c = uCasca * d.x * (.7 + .5 * ruidoV(vUV * 3.));
  }
#ifdef ASSAR
  if (a < .35) discard;
  cor = vec4(sqrt(c), 1.);
  nor = vec4(n * .5 + .5, vAO);
#else
  if (vQ.z < grao(gl_FragCoord.xy + 5.588 * mod(uQuadroN, 8.) + 3.)) discard;
  if (folha && uTinta.a > 0. && vQ.y > .84) c = mix(c, uFlor, step(1. - uTinta.a, acaso(floor(vUV * 90.) + floor(vQ.y * 50.))) * smoothstep(.62, .95, vAO));
  vec2 uv = atlas(vP.xz);
  float sol = sombraMapa(vP, n) * sombraNuvem(vP), poste = textureLod(tLuz, uv, 0.).r * 1.2 * smoothstep(9., 4., vP.y);
  Material m = Material(c, n, folha ? .62 : .9, .04, vAO * (folha ? 1. : .8), 0.);
  m.cor *= 1. - uMolhado * .25; m.rug -= uMolhado * .25;
  vec3 r = iluminar(m.cor, n, vP, m.rug, m.f0, Luzes(folha ? sol * .8 : sol, m.oc, poste * .5));
  if (folha) { // folha contra o sol acende: a luz passa por dentro dela
    float nl = dot(n, uSol.xyz), atras = pow(max(dot(normalize(vP), uSol.xyz), 0.), 3.);
    r += c * vec3(1.05, 1.15, .5) / PI * uSolCor.rgb * sol * (max(-nl, 0.) * .42 + atras * .55 + .09) * vAO;
  }
  cor = vec4(neblina(r, vP), 0.);
#endif
}
#endif
// RNCWEB
