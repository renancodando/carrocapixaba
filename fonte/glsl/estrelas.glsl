#incluir quadro
#incluir nuvem_le
layout(location = 0) in vec2 aPos;  // ascensão e declinação em voltas
layout(location = 1) in vec2 aBri;  // magnitude e B-V, normalizados
uniform mat3 uGiro;
uniform float uForca;
uniform float uPonto;
out vec3 vCor;
float azar(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
void main() {
  float ar = aPos.x * 6.2831853, dec = aPos.y * 1.5707963;
  vec3 d = uGiro * vec3(cos(dec) * cos(ar), cos(dec) * sin(ar), sin(dec));
  float mag = aBri.x * 255. / 30. - 2., bv = aBri.y * 2.55 - .5;
  gl_Position = uVP * vec4(d * 1000., 1.);
  gl_Position.z = gl_Position.w * .999999;
  float brilho = pow(2.512, -mag * .7); // o olho achata a diferença entre a forte e a fraca, a câmera não
  // cintilação: ar grosso perto do horizonte faz a estrela tremer, lá no alto ela fica quieta
  float am = 1. / max(d.y + .08, .08), id = float(gl_VertexID);
  float pisca = 1. + .11 * am * .3 * sin(uTempo * (9. + 7. * azar(id)) + id) * step(d.y, .7);
  float t = clamp((bv + .3) / 1.9, 0., 1.);
  vec3 tom = mix(mix(vec3(.62, .75, 1.), vec3(1., .97, .92), smoothstep(0., .4, t)), vec3(1., .67, .38), smoothstep(.4, 1., t));
  vec4 n = d.y > 0. ? nuvemEm(d) : vec4(0);
  vCor = tom * brilho * uForca * pisca * n.a * n.a * exp(-.28 * (am - 1.)) * step(.002, d.y);
  gl_PointSize = uPonto * (1. + smoothstep(1.5, -1.5, mag) * 1.1);
}
//@fragmento
in vec3 vCor;
out vec4 cor;
void main() {
  vec2 q = gl_PointCoord * 2. - 1.;
  float r = dot(q, q);
  cor = vec4(vCor * exp(-r * 3.2) * step(r, 1.), 0.);
}
// RNCWEB
