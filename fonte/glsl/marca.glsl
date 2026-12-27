#incluir quadro
layout(location = 0) in vec3 aP;
layout(location = 1) in vec4 aM; // lado, comprimento (m), força, tipo (0 borracha, 1 terra)
uniform vec3 uBloco;
out vec3 vP;
out vec4 vM;
void main() {
  vP = curvar(aP + uBloco);
  vM = aM;
  gl_Position = uVP * vec4(vP, 1.);
  gl_Position.z -= 3e-5 * gl_Position.w;
}
//@fragmento
#incluir mundo
in vec3 vP;
in vec4 vM;
out vec4 cor;
void main() {
  // sulco do pneu, falha da borracha e borda mais carregada
  float l = abs(vM.x), g = .62 + .38 * ruidoV(vec2(vM.x * 9., vM.y * 1.7)), sulco = mix(1., .5, smoothstep(.12, .0, abs(fract(l * 2.5) - .5)));
  float a = vM.z * g * smoothstep(1., .82, l) * mix(1., sulco, .5) * (.72 + .28 * smoothstep(.45, .85, l)) * smoothstep(170., 90., length(vP));
  if (vM.w > .5) { vec3 c = texture(tCor, atlas(vP.xz)).rgb * .5; cor = vec4(neblina(c * (harmonico(vec3(0, 1, 0)) + uSolCor.rgb / PI * max(uSol.y, 0.) * .7), vP) * a * .7, a * .7); }
  else cor = vec4(vec3(0), a * .82);
}
// RNCWEB
