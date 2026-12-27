#incluir quadro
#incluir ruido
// árvore de longe: um quadrado só, com 8 vistas assadas da árvore de perto
layout(location = 0) in float aX;     // 1/60 m
layout(location = 2) in float aY;     // 1/16 m
layout(location = 3) in float aZ;
layout(location = 1) in vec4 aQual;   // escala, espécie, giro, tom
uniform vec3 uBloco;
uniform vec4 uLimite;
uniform vec2 uTam[6];
out vec3 vP;
out vec3 vPe;
out vec2 vUV;
flat out vec4 vQ; // camada, vista, giro, tom
void main() {
  vec3 pe = vec3(aX / 60., aY * .0625, aZ / 60.) + uBloco;
  int e = int(aQual.y + .5);
  float esc = aQual.x / 100., d = length(pe.xz), giro = aQual.z / 255. * 6.2831853;
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1), tam = uTam[e] * esc;
#ifdef PASSE_SOMBRA
  vec2 f = normalize(uSol.xz + 1e-4);
  bool some = d < uLimite.x - uLimite.y || d > uLimite.z;
#else
  vec2 f = -pe.xz / max(d, 1e-3);
  bool some = d < uLimite.x - uLimite.y || d > uLimite.z || fract(aQual.w * .618) > uLimite.w + (1. - smoothstep(uLimite.z * .4, uLimite.z, d));
#endif
  vec2 l = vec2(f.y, -f.x);
  vec3 p = pe + vec3(l.x, 0, l.y) * (q.x * 2. - 1.) * tam.x + vec3(0, q.y * tam.y, 0);
  p.xz += uVento.xy * q.y * uVento.z * .011 * (.6 + .4 * sin(uTempo * 1.1 + dot(pe.xz + uAtlas.xy, vec2(.13, .17))));
  vP = curvar(p);
  vPe = pe;
  vUV = q;
  // qual das 8 vistas: a árvore girada de "giro" vista por um olho no azimute f
  float az = atan(f.x, f.y) - giro, k = az / 6.2831853 * 8.;
#ifndef PASSE_SOMBRA
  k += acaso(vec2(aX, aZ) + mod(uQuadroN, 16.)) - .5;
#endif
  vQ = vec4(float(e), mod(floor(k + .5), 8.), giro, aQual.w / 255.);
  gl_Position = some ? vec4(2, 2, 2, 1) : uVP * vec4(vP, 1.);
}
//@fragmento
uniform sampler2DArray tCartaz;
in vec3 vP;
in vec3 vPe;
in vec2 vUV;
flat in vec4 vQ;
vec3 celula() { return vec3((vec2(mod(vQ.y, 4.), floor(vQ.y / 4.)) + vec2(clamp(vUV.x, .01, .99), clamp(vUV.y, .005, .995))) * vec2(.25, .5), vQ.x); }
#ifdef PASSE_SOMBRA
void main() { if (texture(tCartaz, celula()).a < .4) discard; }
#else
#incluir mundo
uniform sampler2DArray tCartazN;
uniform vec4 uLimite;
uniform vec4 uTintas[6];
uniform vec3 uFlores[6];
out vec4 cor;
void main() {
  vec3 q = celula();
  vec4 t = texture(tCartaz, q), nt = texture(tCartazN, q);
  float g = grao(gl_FragCoord.xy + 5.588 * mod(uQuadroN, 8.)), d = length(vPe.xz);
  if (t.a < mix(.4, .12 + .7 * g, .7)) discard;
  if (smoothstep(uLimite.x - uLimite.y, uLimite.x, d) < fract(g + .5)) discard;
  int e = int(vQ.x + .5);
  vec3 c = t.rgb * t.rgb / max(t.a * t.a, .2), n = normalize(nt.xyz / max(t.a, .2) * 2. - 1.);
  float ao = nt.w / max(t.a, .3), cg = cos(vQ.z), sg = sin(vQ.z);
  n.xz = mat2(cg, -sg, sg, cg) * n.xz;
  c *= mix(vec3(1), vec3(1.25, 1.02, .72), fract(vQ.w * 7.3) * .5) * (.78 + .5 * fract(vQ.w * 3.1));
  if (uTintas[e].a > 0. && vQ.w > .84) c = mix(c, uFlores[e], uTintas[e].a * smoothstep(.55, .9, ao) * step(.4, vUV.y));
  float sol = sombraMapa(vP + uSol.xyz * 2.2, n) * sombraNuvem(vP) * mix(.55, 1., smoothstep(.0, .6, vUV.y));
  vec3 am = harmonico(n) * ao * mix(.6, 1., vUV.y);
  float nl = dot(n, uSol.xyz), atras = pow(max(dot(normalize(vP), uSol.xyz), 0.), 3.);
  vec3 r = c * (am + uPoste.rgb * textureLod(tLuz, atlas(vPe.xz), 0.).r * .5) + c / PI * uSolCor.rgb * sol * (max(nl, 0.) * .8 + vec3(1.05, 1.15, .5) * ((max(-nl, 0.) * .42 + atras * .5 + .08) * ao));
  cor = vec4(neblina(r, vP), 0.);
}
#endif
// RNCWEB
