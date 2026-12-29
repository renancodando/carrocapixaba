#incluir quadro
layout(location = 0) in vec4 iP;   // posição rel. câmera, tamanho
layout(location = 1) in vec4 iC;   // cor, opacidade
layout(location = 2) in vec4 iM;   // giro, tipo (0 fumaça, 1 faísca, 2 gota, 3 caco), estica, semente
layout(location = 3) in vec3 iV;   // pra onde vai, pra esticar a faísca
out vec2 vU;
out vec4 vC;
out vec3 vP;
flat out vec3 vT;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  vec3 p = curvar(iP.xyz), f = normalize(p), d = normalize(cross(f, vec3(0, 1, 0))), c = cross(d, f);
  if (iM.y > .5 && iM.y < 2.5) { vec3 v = iV - f * dot(iV, f); float l = length(v); c = l > 1e-3 ? v / l : c; d = normalize(cross(f, c)); p += (d * q.x + c * q.y * iM.z) * iP.w; }
  else { float s = sin(iM.x), k = cos(iM.x); vec2 r = vec2(q.x * k - q.y * s, q.x * s + q.y * k); p += (d * r.x + c * r.y) * iP.w; }
  vU = q; vC = iC; vP = p; vT = vec3(iM.yw, iP.w);
  gl_Position = uVP * vec4(p, 1.);
}
//@fragmento
#incluir mundo
in vec2 vU;
in vec4 vC;
in vec3 vP;
flat in vec3 vT;
out vec4 cor;
void main() {
  float r = dot(vU, vU);
  if (vT.x > 2.5) { // caco de farol, plástico e lasca de tinta: pedaço torto que pega luz de todo jeito
    if (max(abs(vU.x + vU.y * .6 * (vT.y - .3)), abs(vU.y)) > .55 + .4 * vT.y * step(0., vU.x) || vC.a < .02) discard;
    float pisca = .35 + 1.1 * abs(sin(uTempo * (9. + vT.y * 13.) * step(.5, vC.a) + vT.y * 40.));
    cor = vec4(neblina(vC.rgb * (harmonico(vec3(0, 1, 0)) + uSolCor.rgb / PI * pisca * sombraNuvem(vP) + uPoste.rgb * texture(tLuz, atlas(vP.xz)).r + farol(vP, vec3(0, 1, 0), vec3(.6))), vP), 1.);
    return;
  }
  if (r > 1.) discard;
  if (vT.x > .5) {
    float a = (1. - r) * (1. - r) * vC.a;
    // faísca acende sozinha, gota só pega luz dos outros
    cor = vT.x > 1.5 ? vec4(vec3(harmonico(vec3(0, 1, 0)) * .5 + uSolCor.rgb * .06 + uPoste.rgb * texture(tLuz, atlas(vP.xz)).r) * a, a * .35) : vec4(vC.rgb * a * uEmissao * 9000., 0.);
    return;
  }
  // fumaça: bola fofa com ruído rodando, clareia do lado do sol
  vec2 q = vU * 1.6 + vT.y * 37.;
  float n1 = ruidoV(q), n2 = ruidoV(q * 2.4 + n1 * 1.7 + uTempo * .22), n3 = ruidoV(q * 5.3 - n2 * 1.4), n = n1 * .46 + n2 * .34 + n3 * .2;
  // colada no vidro ela era uma parede branca. fumaça de perto é farrapo
  float a = smoothstep(.02, .85, 1. - r + (n - .52) * 1.5) * smoothstep(1., .42, r) * (.34 + 1.4 * n * n2) * vC.a * smoothstep(.4, 1.3 + vT.z * 1.6, length(vP)) * smoothstep(0., .25 + vT.z * .5, folga(vP));
  vec3 nn = normalize(vec3(vU.x + (n2 - .5) * .8, .6 + vU.y * .6 + (n3 - .5) * .9, vU.y)), v = normalize(vP);
  float frente = pow(max(dot(v, uSol.xyz), 0.), 6.);
  vec3 l = harmonico(nn) * 1.05 + uSolCor.rgb / PI * (.42 + 1.5 * frente) * sombraNuvem(vP) * step(.01, uSol.y) + uPoste.rgb * 1.7 * texture(tLuz, atlas(vP.xz)).r + farol(vP, -v, vec3(.5));
  cor = vec4(neblina(vC.rgb * l, vP) * a, a);
}
// RNCWEB
