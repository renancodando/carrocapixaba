#incluir quadro
#incluir ruido
// 100% na GPU: cada pingo mora numa caixa em volta da câmera e dá a volta qdo sai
uniform vec4 uCaixa;  // câmera mod caixa (xyz), quantidade visível
uniform vec4 uQueda;  // velocidade relativa do pingo (xyz), exposição (s)
uniform float uTotal;
out float vF;
out vec2 vU;
out vec3 vP;
const vec3 LADO = vec3(26., 15., 26.);
void main() {
  int k = gl_VertexID / 6, c = gl_VertexID % 6;
  vec2 q = vec2(c == 1 || c == 2 || c == 4, c == 2 || c == 4 || c == 5);
  float fk = float(k);
  vec3 a = acaso3(vec2(fk, 3.7)), p = mod(a * LADO + vec3(uVento.x, 0, uVento.y) * 0. + vec3(0, -uTempo * (8.2 + a.x * 1.6), 0) + vec3(uVento.x, 0, uVento.y) * uVento.z * .55 * uTempo - uCaixa.xyz, LADO) - LADO * .5;
  vec3 rel = uQueda.xyz + vec3(0, -(8.2 + a.x * 1.6), 0), rastro = rel * uQueda.w;
  vec3 v = normalize(p), l = normalize(cross(rastro, v));
  float d = length(p), larg = max(.0011, d * .00062);
  vec3 w = p + rastro * (q.y - .5) + l * larg * (q.x - .5) * 2.;
  vF = fk < uCaixa.w ? smoothstep(.5, 1.6, d) * smoothstep(13., 8., d) * min(.0011 / larg, 1.) : 0.;
  vU = q; vP = w;
  gl_Position = vF <= 0. ? vec4(2, 2, 2, 1) : uVP * vec4(w, 1.);
}
//@fragmento
#incluir mundo
in float vF;
in vec2 vU;
in vec3 vP;
out vec4 cor;
void main() {
  float a = vF * (1. - abs(vU.x * 2. - 1.)) * smoothstep(0., .25, vU.y) * smoothstep(1., .75, vU.y);
  // pingo é uma lente: mostra o céu de cabeça pra baixo, por isso aparece claro no escuro e some no claro
  vec3 c = harmonico(vec3(0, 1, 0)) * 1.1 + uSolCor.rgb * .03 + uPoste.rgb * 5. * texture(tLuz, atlas(vP.xz)).r + farol(vP, -normalize(vP), vec3(1.6));
  cor = vec4(c * a * .5, a * .22);
}
// RNCWEB
