#incluir quadro
// fio de poste. a barriga é catenária de verdade (tá, parábola, mas ninguém vai medir)
layout(location = 0) in vec3 aA;
layout(location = 1) in vec3 aB;
uniform vec3 uBloco;
uniform float uPixel;
out vec3 vP;
out float vForca;
void main() {
  int k = gl_InstanceID % 4, i = gl_VertexID >> 1;
  float t = float(i) / 10., lado = float(gl_VertexID & 1) * 2. - 1., L = length(aB - aA), barriga = L * L * (k == 3 ? .00115 : .0007);
  vec3 ao = normalize(aB - aA), per = normalize(cross(ao, vec3(0, 1, 0)));
  vec3 p = mix(aA, aB, t) + uBloco;
  p += k < 3 ? per * (float(k) - 1.) * .45 : vec3(0, -1.5, 0);
  p.y -= barriga * 4. * t * (1. - t);
  p += per * sin(uTempo * 1.7 + aA.x + float(k)) * uVento.z * .003 * t * (1. - t) * 4.;
  vP = curvar(p);
  float d = length(vP), raio = k == 3 ? .022 : .008, r = max(raio, d * uPixel * .55);
  vForca = min(raio / r * 1.4, 1.) * smoothstep(420., 250., d);
  vP += normalize(cross(ao, normalize(vP))) * lado * r;
  gl_Position = d > 430. ? vec4(2, 2, 2, 1) : uVP * vec4(vP, 1.);
}
//@fragmento
#incluir luz
in vec3 vP;
in float vForca;
out vec4 cor;
void main() {
  vec3 c = vec3(.018) * (harmonico(vec3(0, .3, 0)) + uSolCor.rgb * .22);
  cor = vec4(neblina(c, vP) * vForca, vForca);
}
// RNCWEB
