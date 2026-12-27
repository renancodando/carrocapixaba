#incluir quadro
#incluir ruido
// tufo de capim sem nenhum dado vindo da CPU: a posição sai do número da instância e a altura sai do mapa.
layout(location = 0) in vec3 aCanto;  // lado, altura, giro da carta
uniform sampler2D tAltura;
uniform sampler2D tPiso;
uniform vec4 uGrade;  // lado da grade, passo, alcance, lado do pedaço
uniform vec2 uPedacos[PEDACOS];
out vec3 vP;
out vec3 vN;
out vec3 vUV;         // foto, tom
void main() {
  int t = int(uGrade.w), k = gl_InstanceID / (t * t), r = gl_InstanceID - k * t * t;
  float passo = uGrade.y;
  vec2 q = floor(uAtlas.xy / passo) - uGrade.x * .5 + uPedacos[k] + vec2(r % t, r / t);
  vec2 az = vec2(acaso(mod(q, 509.)), acaso(mod(q, 509.) + 37.)), xz = (q + az) * passo - uAtlas.xy, uv = (xz + uAtlas.xy) * uAtlas.z;
  float d = length(xz), alt = textureLod(tAltura, uv + .5 / 1024., 0.).r;
  int piso = int(textureLod(tPiso, uv, 0.).r * 255. + .5);
  // gramado de calçadão é baixo e fechado, capim de beira de estrada passa do joelho
  float mato = piso == 2 ? .13 : piso == 3 ? .34 : piso == 4 ? .3 : piso == 8 ? .42 : piso == 9 ? .62 : 0.;
  float viz = ruidoV((xz + uAtlas.xy) * .35), some = smoothstep(uGrade.z, uGrade.z * .55, d);
  mato *= (.5 + .9 * az.x) * smoothstep(.14, .42, viz) * some;
  float g = az.y * 6.2831853 + aCanto.z, c = cos(g), s = sin(g), larga = (.2 + mato * .75) * (.8 + .5 * az.x);
  vec3 lado = vec3(c, 0., s), frente = vec3(-s, 0., c), p = lado * aCanto.x * larga + vec3(0, aCanto.y * mato, 0) + frente * aCanto.y * mato * (az.x - .5) * .7;
  p.xz += uVento.xy * aCanto.y * mato * (.12 + .35 * sin(uTempo * 2.3 + dot(xz + uAtlas.xy, vec2(.4, .55)))) * min(uVento.z * .11, 1.2);
  vP = curvar(vec3(xz.x, alt - uAltCam - .02, xz.y) + p);
  vN = normalize(vec3(0, 1, 0) + frente * .3 + lado * aCanto.x * .35);
  float f = floor(az.x * 3.999);
  vUV = vec3((f + .5 + aCanto.x * .485 * (az.y > .5 ? 1. : -1.)) / 4., 1. - aCanto.y * .99, az.y);
  gl_Position = mato < .025 || alt < uAtlas.w + .3 ? vec4(2, 2, 2, 1) : uVP * vec4(vP, 1.);
}
//@fragmento
#incluir mundo
uniform sampler2D tTufo;
in vec3 vP;
in vec3 vN;
in vec3 vUV;
out vec4 cor;
void main() {
  vec4 t = texture(tTufo, vUV.xy, -.6);
  if (t.a < mix(.4, .12 + .7 * grao(gl_FragCoord.xy + 5.588 * mod(uQuadroN, 8.)), .7)) discard;
  float h = 1. - vUV.y;
  vec2 uv = atlas(vP.xz);
  vec3 chao = textureLod(tCor, uv, 2.).rgb;
  // a cor sai do gramado de baixo, senão o tufo flutua em cima de um tapete de outra cor
  float lum = max(dot(chao, vec3(.3, .55, .15)), .055);
  vec3 c = t.rgb * t.rgb * mix(vec3(1), vec3(1.3, 1.1, .75), vUV.z * .8) * clamp(lum * 5.5, .35, 1.) * .62;
  float sol = sombraMapa(vP, vec3(0, 1, 0)) * sombraNuvem(vP), atras = pow(max(dot(normalize(vP), uSol.xyz), 0.), 3.);
  vec3 r = iluminar(c, normalize(vN), vP, .72, .03, Luzes(sol * (.35 + .65 * smoothstep(0., .5, h)), .4 + .6 * h, textureLod(tLuz, uv, 0.).r * 1.7)) + c * vec3(1.2, 1.2, .5) / PI * uSolCor.rgb * sol * (.18 + .7 * atras) * h;
  cor = vec4(neblina(r, vP), 0.);
}
// RNCWEB
