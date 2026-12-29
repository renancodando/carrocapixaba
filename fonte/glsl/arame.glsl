#incluir quadro
// arame de cerca: quatro fios entre um mourão e o outro, farpa de vez em quando. tudo sai do número do vértice. RNCWEB
layout(location = 0) in vec3 aA;
layout(location = 1) in vec3 aB;
uniform vec3 uBase;
uniform float uPixel;
out vec3 vP;
out vec2 vForca;
void main() {
  int k = gl_VertexID / 6, c = gl_VertexID % 6;
  float t = c == 1 || c == 2 || c == 4 ? 1. : 0., lado = c == 2 || c == 4 || c == 5 ? 1. : -1.;
  vec3 p = mix(aA, aB, t) + uBase + vec3(0, .32 + .275 * float(k), 0), ao = normalize(aB - aA);
  float d = length(p), r = max(.0016, d * uPixel * .5);
  vForca = vec2(min(.0016 / r * 2.6, 1.) * smoothstep(118., 60., d), t * length(aB - aA));
  p += normalize(cross(ao, normalize(p))) * lado * r;
  vP = curvar(p);
  gl_Position = uVP * vec4(vP, 1.);
}
//@fragmento
#incluir luz
in vec3 vP;
in vec2 vForca;
out vec4 cor;
void main() {
  float farpa = step(.86, fract(vForca.y * 7.7)), a = vForca.x * (.8 + .5 * farpa);
  vec3 c = vec3(.13, .115, .1) * (harmonico(vec3(0, .6, 0)) + uSolCor.rgb * .24);
  cor = vec4(neblina(c, vP) * a, a);
}
