#incluir quadro
// fumaça das chaminés de Tubarão: uma fita só por chaminé, virada pra câmera, deitando com o vento do boletim
layout(location = 0) in vec4 iP; // boca da chaminé rel. base, semente
uniform vec3 uBase;
out vec3 vP;
out vec3 vU; // metros pra trás, metros de lado, -1..1
flat out vec2 vS;
void main() {
  float t = float(gl_VertexID >> 1) / 28., lado = float(gl_VertexID & 1) * 2. - 1., v = max(uVento.z, 1.2);
  float L = mix(420., 1300., clamp(v / 9., 0., 1.)) * (.7 + .6 * fract(iP.w * 7.3)), x = t * t * L;
  float sobe = 6.2 * pow(x + .01, .66) / v * (.75 + .5 * fract(iP.w * 3.1));
  vec3 w = vec3(uVento.x, 0, uVento.y), p = iP.xyz + uBase + w * x + vec3(0, sobe, 0);
  p.y += sin(x * .012 - uTempo * .16 * v * .3 + iP.w * 40.) * min(x * .02, 9.);
  vec3 T = normalize(w + vec3(0, 4.1 / (v * pow(x + 2., .34)), 0)), d = normalize(cross(T, normalize(p)) + vec3(1e-4));
  float larg = 2.3 + x * .105 + 1.6 * sqrt(x);
  vP = curvar(p + d * lado * larg);
  vU = vec3(x, lado * larg, lado);
  vS = vec2(iP.w, L);
  gl_Position = uVP * vec4(vP, 1.);
}
//@fragmento
#incluir mundo
in vec3 vP;
in vec3 vU;
flat in vec2 vS;
out vec4 cor;
void main() {
  float v = max(uVento.z, 1.2), x = vU.x, k = smoothstep(40., 260., x), anda = uTempo * v * .8;
  vec2 q = vec2(x - anda, vU.y) + vS.x * 311.;
  float a = ruidoV(q / 9.) * .6 + ruidoV(q / 3.6 + 9.) * .4, b = ruidoV(q / 42.) * .5 + ruidoV(q / 17. + 5.) * .32 + ruidoV(q / 7. + 3.) * .18, n = mix(a, b, k);
  float densa = mix(1.5, .12, smoothstep(0., .8, x / vS.y)), corpo = 1. - vU.z * vU.z;
  float op = 1. - exp(-max(corpo + (n - .56) * 1.7, 0.) * densa * 1.9);
  op *= smoothstep(vS.y, vS.y * .55, x) * smoothstep(9000., 5000., length(vP));
  if (op < .004) discard;
  vec3 dir = normalize(vP), base = mix(vec3(.82), vec3(.36, .33, .3), step(.6, fract(vS.x * 5.7)));
  float frente = pow(max(dot(dir, uSol.xyz), 0.), 5.), lado = .5 + .5 * clamp(vU.z * sign(dot(cross(dir, vec3(0, 1, 0)), uSol.xyz)), -1., 1.);
  vec3 l = harmonico(vec3(0, .6, 0)) * 1.05 + uSolCor.rgb / PI * (.35 + .5 * n * lado + 1.3 * frente * (1. - op * .7)) * sombraNuvem(vP) * step(.01, uSol.y);
  l += vec3(1., .72, .42) * uPoste.r * .5 * exp(-x * .01);
  cor = vec4(neblina(base * l, vP) * op, op);
}
// RNCWEB
