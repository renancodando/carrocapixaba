#incluir quadro
layout(location = 0) in vec3 aP;
layout(location = 1) in vec4 aM; // lado, metros, conta (tipo 0: sobra de velocidade), alfa
layout(location = 2) in float aT; // 0 linha da corrida, 1 rota do GPS, 2 xadrez da chegada
uniform vec3 uBloco;
out vec3 vP;
out vec4 vM;
flat out float vT;
void main() {
  vP = curvar(aP + uBloco);
  vM = aM; vT = aT;
  gl_Position = uVP * vec4(vP, 1.);
  gl_Position.z -= 4e-5 * gl_Position.w;
}
//@fragmento
#incluir mundo
in vec3 vP;
in vec4 vM;
flat in float vT;
out vec4 cor;
void main() {
  float a = vM.w, d = length(vP);
  vec3 c;
  if (vT > 1.5) {
    vec2 q = floor(vec2(vM.x, vM.y) / .5);
    c = mod(q.x + q.y, 2.) < .5 ? vec3(.02) : vec3(.72);
    a *= .82 + .18 * ruidoV(vP.xz * 7. + uAtlas.xy);
  } else {
    // bandeira do ES no asfalto: azul vai, branco alivia, vermelho freia
    c = vT > .5 ? vec3(.88, .2, .4) : mix(mix(vec3(.0, .3, .8), vec3(.8), smoothstep(-1.5, 1.2, vM.z)), vec3(.85, .02, .05), smoothstep(1.6, 4.5, vM.z));
    float f = fract((vM.y - abs(vM.x) * .62) / 2.2), w = min(fwidth(vM.y) / 2.2, .5);
    a *= mix(smoothstep(0., w + .02, f) * smoothstep(.62 + w, .6, f), .6, smoothstep(.2, .5, w)) * smoothstep(1., .9, abs(vM.x));
  }
  float sol = sombraMapa(vP, vec3(0, 1, 0)) * sombraNuvem(vP), poste = textureLod(tLuz, atlas(vP.xz), 0.).r * 1.7;
  vec3 l = c * (harmonico(vec3(0, 1, 0)) + uSolCor.rgb * max(uSol.y, 0.) * sol / PI + uPoste.rgb * poste) + farol(vP, vec3(0, 1, 0), c) * 1.4;
  if (vT < 1.5) l += c * uEmissao * mix(60., 1400., 1. - uNoite); // tinta que acende um tiquinho, senão some de noite
  cor = vec4(neblina(l, vP) * a, a);
}
// RNCWEB
