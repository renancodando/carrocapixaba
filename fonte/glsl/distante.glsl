#incluir quadro
#ifdef PREDIO
layout(location = 0) in vec3 aP;
layout(location = 1) in vec3 aN;
layout(location = 2) in vec4 iPos; // x, y, z da base, giro
layout(location = 3) in vec3 iTam; // meia frente, meio fundo, altura
layout(location = 4) in vec4 iCor;
uniform vec3 uBase;
out vec3 vN;
out vec2 vUV;
flat out vec4 vC;
#else
layout(location = 0) in vec2 aNo;
layout(location = 1) in float aAlt;
uniform vec3 uBloco;
uniform float uPasso;
#endif
out vec3 vP;
void main() {
#ifdef PREDIO
  vec2 e = vec2(cos(iPos.w), sin(iPos.w)), l = vec2(-e.y, e.x);
  vec2 xz = e * aP.x * iTam.x + l * aP.z * iTam.y;
  float h = iTam.z + 8.;
  vP = curvar(vec3(iPos.x + xz.x, iPos.y - 8. + aP.y * h, iPos.z + xz.y) + uBase);
  vN = vec3(e.x * aN.x + l.x * aN.z, aN.y, e.y * aN.x + l.y * aN.z);
  vUV = vec2(abs(aN.x) > .5 ? aP.z * iTam.y : aP.x * iTam.x, aP.y * h - 8.);
  vC = iCor;
#else
  vP = curvar(vec3(aNo.x * uPasso, aAlt * .25, aNo.y * uPasso) + uBloco);
#endif
  gl_Position = uVP * vec4(vP, 1.);
}
//@fragmento
#incluir luz
#incluir ruido
in vec3 vP;
out vec4 cor;
#ifdef PREDIO
uniform vec4 uJanela;
uniform float uPixel;
in vec3 vN;
in vec2 vUV;
flat in vec4 vC;
void main() {
  float dist = length(vP), px = dist * uPixel, topo = step(.5, vN.y);
  // até onde dá pra contar janela, conta. dali pra frente é a média delas
  float k = exp2(ceil(log2(max(px * 1.3 / 3., 1.))));
  vec2 f = vUV / (vec2(3.1, 3.) * k), id = floor(f);
  f -= id;
  float vao = mix(.34, step(abs(f.x - .5), .3) * step(abs(f.y - .55), .28), smoothstep(1.7, .6, px)) * (1. - topo) * step(2.5, vUV.y);
  vec3 parede = pow(vC.rgb, vec3(2.2)) * (.86 + .1 * acaso(id + 7.)), n = normalize(vN), v = -vP / dist;
  vec3 c = mix(mix(parede, vec3(.045, .055, .065), vao * .85), vec3(.24, .23, .215), topo);
  vec3 r = c * (harmonico(n) * mix(.62, 1., topo) + uChao.rgb * .22 * (1. - topo) + uSolCor.rgb / PI * max(dot(n, uSol.xyz), 0.) * sombraNuvem(vP) + uPoste.rgb * .4 * smoothstep(26., 0., vUV.y) * (1. - topo));
  r += vao * ceuReflexo(reflect(-v, n), .12) * (.04 + .5 * pow(1. - max(dot(n, v), 0.), 5.));
  float h = acaso(id * 1.37 + vC.a * 311. + floor(uJanela.z)), q = uJanela.x, muita = clamp(q + (h - .5) * 2.4 * sqrt(max(q * (1. - q), 0.)) / k, 0., 1.);
  float acesa = (k > 1.5 ? muita : step(h, q)) * vao;
  r += mix(vec3(1., .74, .46), vec3(.86, .93, 1.), step(.72, acaso(id * 2.1 + 3.))) * acesa * uEmissao * 30. * (.35 + acaso(id + 19.));
  cor = vec4(neblina(r, vP), 0.);
}
#else
#incluir cheio
#incluir mata
uniform sampler2D tRelevoN;
uniform sampler2D tRelevoC;
uniform vec4 uMapa;    // câmera → textura
void main() {
  if (chegou(vP.xz)) discard;
  vec2 uv = (vP.xz + uMapa.xy) * uMapa.zw, xz = vP.xz + uAtlas.xy;
  vec4 c = texture(tRelevoC, uv);
  vec2 nn = texture(tRelevoN, uv).rg * 2. - 1.;
  float dist = length(vP), perto = smoothstep(11000., 2200., dist), casa = c.a;
  // o dado é de 128 em 128 m. o que falta no meio é árvore, moita e grota
  float g1 = ruidoV(xz * .0043), g2 = ruidoV(xz * .013 + 7.), g3 = ruidoV(xz * .047 + 3.), verde = clamp(1. - casa * 1.6, 0., 1.);
  vec2 rug = vec2(ruidoV(xz * .0083 + 31.) - .5, ruidoV(xz * .0083 + 77.) - .5) * .34 + vec2(ruidoV(xz * .031 + 5.) - .5, ruidoV(xz * .031 + 51.) - .5) * .5 * perto;
  nn += rug * (.25 + min(length(nn) * 1.6, 1.)) * verde;
  vec3 n = normalize(vec3(nn.x, sqrt(max(1. - dot(nn, nn), .05)), nn.y)), a = c.rgb;
  float mato = smoothstep(.56, .66, g1 * .5 + g2 * .5) * verde;
  a *= mix(1., .7 + .6 * mix(g2, g3, .35 + .3 * perto), .35 + .45 * perto);
  // quanto mais escuro e verde o dado, mais fechada é a mata
  float mata = clamp(smoothstep(.085, .045, dot(c.rgb, vec3(.3, .55, .15))) * step(c.b, c.g * .8) + mato * .6, 0., 1.) * verde;
  if (mata > 0.) { vec3 nc = n, am = mataLonge(xz, vP / dist, dist, 0., nc); a = mix(a, am * (.6 + 7. * dot(c.rgb, vec3(.3, .55, .15))), mata); n = normalize(mix(n, nc, mata)); }
  // cidade baixa: telhado, laje e quintal, um quadradinho cada
  vec2 id = floor(mat2(.92, .39, -.39, .92) * xz / 14.);
  float h = acaso(id);
  vec3 telha = h < .3 ? vec3(.3, .13, .07) : h < .62 ? vec3(.38, .36, .33) : h < .8 ? vec3(.21, .2, .19) : vec3(.05, .08, .03);
  a = mix(a, mix(vec3(.225, .19, .16), telha, smoothstep(6500., 2600., dist)), casa * .8);
  float sol = max(dot(n, uSol.xyz), 0.) * sombraNuvem(vP);
  vec3 r = a * (harmonico(n) * mix(.8, 1., n.y) + uSolCor.rgb / PI * sol + uPoste.rgb * .3 * casa);
  // mata contra o sol acende na beirada da copa
  r += a * vec3(.9, 1.1, .4) * uSolCor.rgb / PI * pow(max(dot(vP / dist, uSol.xyz), 0.), 4.) * .5 * verde * sombraNuvem(vP);
  cor = vec4(neblina(r, vP), 0.);
}
#endif
// RNCWEB
