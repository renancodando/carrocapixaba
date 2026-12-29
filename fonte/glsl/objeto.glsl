#incluir quadro
layout(location = 0) in vec3 aPos;   // milímetro
layout(location = 1) in vec2 aMat;   // material, peso
layout(location = 2) in vec4 aNor;
layout(location = 3) in vec4 aCor;
layout(location = 4) in vec2 aUV;
layout(location = 5) in vec4 iPos;   // posição, giro
#ifdef SOLTO
layout(location = 6) in vec4 iQ;     // cone e placa de corrida tombam, precisam do giro inteiro
#else
layout(location = 6) in vec4 iMais;  // tom, sinal, placa, alcance
#endif
uniform vec3 uBase;
out vec3 vP;
out vec3 vN;
out vec3 vCor;
out vec2 vUV;
out float vSobe;
flat out vec4 vM; // material, tom, sinal, placa
void main() {
#ifdef SOLTO
  vec3 q = aPos * .001;
  vP = curvar(q + 2. * cross(iQ.xyz, cross(iQ.xyz, q) + iQ.w * q) + iPos.xyz);
  vN = aNor.xyz + 2. * cross(iQ.xyz, cross(iQ.xyz, aNor.xyz) + iQ.w * aNor.xyz);
  vCor = aCor.rgb * aCor.rgb; vUV = aUV * .001 - 8.; vSobe = 1.; vM = vec4(aMat.x, fract(iPos.w), 0, floor(iPos.w));
  gl_Position = uVP * vec4(vP, 1.);
}
#else
  vec3 p = aPos * .001, pe = iPos.xyz + uBase;
  float c = cos(iPos.w), s = sin(iPos.w);
  p.xz = mat2(c, -s, s, c) * p.xz;
  vN = aNor.xyz; vN.xz = mat2(c, -s, s, c) * vN.xz;
  if (aMat.x > 12.5) p *= iMais.y; else if (aMat.x > 11.5) { p.y *= iMais.y; p.xz += p.y * (vec2(iMais.x, fract(iMais.x * 7.)) - .5) * .09; } // cerca no prumo só existe em catálogo
  p.xz += uVento.xy * aMat.y / 255. * uVento.z * .004 * sin(uTempo * 5. + pe.x + pe.z);
  vP = curvar(p + pe);
  vCor = aCor.rgb * aCor.rgb; vUV = aUV * .001 - 8.; vSobe = p.y;
  vM = vec4(aMat.x, iMais.xyz);
  gl_Position = length(pe.xz) > iMais.w ? vec4(2, 2, 2, 1) : uVP * vec4(vP, 1.);
}
#endif
//@fragmento
#ifdef PASSE_SOMBRA
void main() {}
#else
#incluir mundo
uniform sampler2D tPlacas;
uniform float uAcesas;
uniform vec3 uLona[8];
in vec3 vP;
in vec3 vN;
in vec3 vCor;
in vec2 vUV;
in float vSobe;
flat in vec4 vM;
out vec4 cor;
// 45 s de ciclo: o trânsito faz a msma conta em JS, se mudar aqui muda lá
float fase(float k) { float t = mod(uTempo + k * 7., 45.) - step(.5, mod(k, 2.)) * 22.5; t = mod(t, 45.); return t < 18. ? 2. : t < 21. ? 1. : 0.; }
void main() {
  int t = int(vM.x + .5);
  vec3 n = normalize(gl_FrontFacing ? vN : -vN), luz = vec3(0);
  float oc = .55 + .45 * smoothstep(0., 1.6, vSobe);
  Material m = Material(vCor, n, .8, .04, oc, 0.);
  if (t == 1) { m.rug = .42; m.f0 = .32; m.cor *= .75; }
  else if (t == 2) { luz = vec3(1., .86, .68) * 3.2e4 * uAcesas * uEmissao; m.rug = .2; }
  else if (t == 11) luz = vCor * farol(vP, -normalize(vP), vec3(9.)); // película refletiva: volta a luz pra quem mandou
#ifdef FAIXA
  else if (t == 3) { m.cor = texture(tPlacas, vec2(vUV.x, (vUV.y + vM.w * .01 - 1.) * .5)).rgb; luz = m.cor * uSolCor.rgb / PI * max(dot(-n, uSol.xyz), 0.) * .3 + m.cor * farol(vP, -normalize(vP), vec3(3.)); }
#else
  else if (t == 3) {
    vec2 q = vec2(mod(vM.w, 4.), floor(vM.w / 4.));
    vec2 uv = (q + clamp(vUV, .01, .99)) * .125 + vec2(0, .25);
    vec4 p = textureGrad(tPlacas, uv, dFdx(vUV) * .125, dFdy(vUV) * .125);
    if (gl_FrontFacing) { if (p.a < .5) discard; m.cor = p.rgb * p.rgb * .8; m.rug = .35; luz = m.cor * farol(vP, -normalize(vP), vec3(14.)); }
    else { if (p.a < .5) discard; m.cor = vec3(.2); m.f0 = .3; m.rug = .4; }
  }
#endif
  else if (t == 4) { // lona: o sol passa por dentro, e um verão na praia come metade da cor
    vec3 c = uLona[int(vM.y * 7.99)], c2 = uLona[int(fract(vM.y * 13.7) * 7.99)];
    float u = vUV.x * 5., w = fwidth(u), borda = min(vUV.x, 1. - vUV.x), gasto = ruidoV(vUV * vec2(2.3, 3.1) + vM.y * 40.);
    if (vCor.g > .5) m.cor = mix(c, vec3(.62, .61, .57), mix(smoothstep(-w, w, abs(fract(u) - .5) - .25), .5, clamp(w * 1.6 - .3, 0., 1.)));
    else {
      m.cor = vCor.r > .5 ? c : c2;
      // costura no gomo e, por baixo, a vareta
      float vinco = smoothstep(.012 + w * .1, .004, borda) * smoothstep(.5, .1, w);
      m.cor = mix(m.cor, gl_FrontFacing ? m.cor * .55 : vec3(.5), vinco); m.cor *= 1. - .3 * smoothstep(.02, .0, abs(vUV.y - 1.)) * smoothstep(.5, .1, w);
    }
    m.cor = mix(m.cor, vec3(dot(m.cor, vec3(.3, .6, .1)) + .045), .16 + .3 * gasto); m.rug = .92; m.f0 = .025;
    luz = m.cor * uSolCor.rgb / PI * max(dot(-n, uSol.xyz), 0.) * .32;
  } else if (t == 5) { m.rug = .08; m.cor = vec3(.02); m.oc = 1.; }
  else if (t >= 6 && t <= 8) {
    float f = fase(vM.z), eu = t == 6 ? 0. : t == 7 ? 1. : 2., r = length(vUV - .5) * 2.;
    vec3 c = t == 6 ? vec3(1., .05, .02) : t == 7 ? vec3(1., .5, .02) : vec3(.02, .9, .45);
    m.cor = c * .06; m.rug = .3;
    luz = c * (abs(f - eu) < .5 ? 6500. : 0.) * smoothstep(1., .7, r) * (.75 + .25 * step(.35, fract(r * 6.))) * uEmissao;
  } else if (t == 10) { vec4 d = detalhe(vec2(atan(n.x, n.z) * .3, vSobe * .25), 13.); m.cor *= d.x; m.n = normalize(n + vec3(d.z, 0, d.w) * .3); m.rug = .85; }
  else if (t == 12) { // eucalipto no tempo: cinza, rachado em pé, limo embaixo
    float fibra = ruidoV(vec2(atan(n.x, n.z) * 7. + vM.y * 50., vSobe * 2.6)) * .6 + ruidoV(vec2(atan(n.x, n.z) * 23., vSobe * 7. + vM.y * 9.)) * .4;
    m.cor = mix(m.cor * vec3(1., .86, .7), vec3(.27, .26, .245), vM.y) * (.45 + 1.05 * fibra) * mix(vec3(.62, .66, .45), vec3(1), smoothstep(.02, .42, vSobe)); m.rug = .95;
  } else if (t == 13) {
    vec2 q = vec2(atan(n.x, n.z) * 1.6 + vM.y * 31., vSobe * 4.);
    float torrao = ruidoV(q * 2.3) * .55 + ruidoV(q * 6.7) * .45;
    m.cor *= (.6 + .8 * torrao) * mix(vec3(1), vec3(1.05, 1.15, 1.2), vM.y); m.n = normalize(n + (vec3(torrao, ruidoV(q * 5. + 9.), ruidoV(q * 5. + 3.)) - .5) * .8); m.rug = .97;
    m.cor = mix(m.cor, vec3(.09, .12, .035), smoothstep(.14, .02, vSobe) * .7);
  }
  else if (t == 14) { // plástico no sol o dia todo: laranja desbotado, branco encardido e lama no pé
    float gasto = ruidoV(vP.xz * .7 + uAtlas.xy + vM.y * 40.), lama = smoothstep(.3, .02, vSobe + ruidoV((vP.xz + uAtlas.xy) * 9.) * .12);
    if (vCor.r > .1) m.cor = mix(vM.y < .5 ? vec3(.84, .17, .03) : vec3(.7, .69, .65), vec3(.6, .5, .4), .12 + gasto * .2);
    m.cor = mix(m.cor, vec3(.16, .105, .06), lama * .75); m.rug = mix(.42, .9, lama);
    luz = m.cor * uSolCor.rgb / PI * max(dot(-n, uSol.xyz), 0.) * .05;
  } else if (t == 15) { // tábua zebrada com película: de noite acende na cara do farol
    float f = vUV.x * 6.5 + vUV.y * .9, l = fwidth(f), z = mix(smoothstep(-l, l, abs(fract(f) - .5) - .25), .5, clamp(l * 1.4 - .2, 0., 1.));
    m.cor = mix(vec3(.88, .2, .02), vec3(.74, .73, .7), z); m.rug = .38;
    luz = m.cor * farol(vP, -normalize(vP), vec3(9.));
  } else if (t == 16) {
    vec2 q = vec2(vUV.x * 3. + vM.y * 60., vUV.y * 9.);
    m.cor = mix(m.cor * vec3(1., .86, .7), vec3(.25, .24, .225), .35 + .5 * vM.y) * (.55 + .85 * (ruidoV(q * vec2(1., 1.)) * .55 + ruidoV(q * vec2(4., 2.6)) * .45)); m.rug = .94;
  }
  molhar(m, vP.xz + uAtlas.xy, .5, .5, max(n.y, 0.) * .6 + .25);
  float sol = sombraMapa(vP, n) * sombraNuvem(vP), poste = textureLod(tLuz, atlas(vP.xz), 0.).r * 1.7;
  vec3 c = iluminar(m.cor, m.n, vP, m.rug, m.f0, Luzes(sol, m.oc, poste * .55)) + luz;
  cor = vec4(neblina(c, vP), 0.);
}
#endif
// RNCWEB
