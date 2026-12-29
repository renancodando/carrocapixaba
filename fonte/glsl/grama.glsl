#incluir quadro
#incluir ruido
#incluir relva
// tufo de capim sem nenhum dado vindo da CPU: a posição sai do número da instância e a altura sai do mapa.
layout(location = 0) in vec3 aCanto;  // lado, altura, giro da carta
uniform sampler2D tAltura;
uniform sampler2D tPiso;
uniform sampler2D tLuz;
uniform sampler2D tCor;
uniform vec4 uGrade;  // lado da grade, passo, alcance, lado do pedaço
uniform vec2 uAnel;   // onde o anel começa, quanto a touceira engorda
uniform vec2 uPedacos[PEDACOS];
out vec3 vP;
out vec3 vN;
out vec4 vUV;         // foto, tom, altura na lâmina
flat out int vPiso;
void main() {
  int t = int(uGrade.w), k = gl_InstanceID / (t * t), r = gl_InstanceID - k * t * t;
  float passo = uGrade.y;
  vec2 q = floor(uAtlas.xy / passo) - uGrade.x * .5 + uPedacos[k] + vec2(r % t, r / t);
  vec2 az = vec2(acaso(mod(q, 509.)), acaso(mod(q, 509.) + 37.)), xz = (q + az) * passo - uAtlas.xy, uv = (xz + uAtlas.xy) * uAtlas.z;
  vec4 pele = textureLod(tLuz, uv, 0.);
  float d = length(xz), alt = textureLod(tAltura, uv + .5 / 1024., 0.).r, pe = pele.a * 1.2, sobra = fract(az.y * 37.7);
  int piso = int(textureLod(tPiso, uv, 0.).r * 255. + .5);
  float some = smoothstep(1., .55, d / uGrade.z);
  if (uAnel.x > 0.) some *= smoothstep(uAnel.x * .5, uAnel.x * .85, d) * step(.16, pe);
  vec3 foto = piso == 1 && some > 0. ? textureLod(tCor, uv, 0.).rgb : vec3(0);
  vec2 nasce = some > 0. ? capim(pele, piso, xz + uAtlas.xy, dot(foto * foto * .25 + foto * .62, vec3(.3, .55, .15)), alt - uAtlas.w) : vec2(0);
  float mato = nasce.x * (.5 + .9 * az.x) * some;
  // de vez em quando nasce uma touceira de colonião que passa do capô
  mato *= 1. + 1.1 * step(.93, sobra) * smoothstep(.2, .4, pe);
  // aparada vira tapete: carta larga e baixinha, uma encostando na outra
  float baixa = 1. - step(.15, nasce.x);
  if (baixa * nasce.x > 0. && aCanto.z > 0.) { // a segunda carta vai morar em outro canto. cruzada no mesmo pé fazia X de sebe
    xz += (vec2(acaso(mod(q, 509.) + 11.), acaso(mod(q, 509.) + 23.)) - .5) * passo * 1.5;
    alt = textureLod(tAltura, (xz + uAtlas.xy) * uAtlas.z + .5 / 1024., 0.).r;
  }
  float g = az.y * 6.2831853 + aCanto.z, c = cos(g), s = sin(g), larga = mix((.13 + mato * .75) * (.8 + .5 * az.x) * uAnel.y, (.19 + .09 * az.x) * max(uGrade.y / .46, 1.), baixa);
  vec3 lado = vec3(c, 0., s), frente = vec3(-s, 0., c), p = lado * aCanto.x * larga + vec3(0, aCanto.y * mato, 0) + frente * aCanto.y * mato * (az.x - .5) * .7;
  p.xz += uVento.xy * aCanto.y * mato * (.12 + .35 * sin(uTempo * 2.3 + dot(xz + uAtlas.xy, vec2(.4, .55)))) * min(uVento.z * .11, 1.2);
  // o terreno afunda perto da rua, o acostamento por cima dele não
  p.y += .19 * smoothstep(2.2, 1., pele.b * 16. - 4.);
  vP = curvar(vec3(xz.x, alt - uAltCam - .02, xz.y) + p);
  vN = normalize(vec3(0, 1, 0) + frente * .3 + lado * aCanto.x * .35);
  float f = baixa > .5 ? ALTAS + floor(az.x * 1.999) : floor(az.x * (ALTAS - .001));
  // tufo baixo mostra só a ponta da touceira. espremer a foto inteira em 8 cm virava escama de peixe
  float corte = max(min(mato * uAnel.y / larga, 1.), baixa);
  vUV = vec4((f + .5 + aCanto.x * .485 * (az.y > .5 ? 1. : -1.)) / VARIAS, (1. - aCanto.y) * corte * .99 + .01, az.y, aCanto.y);
  vPiso = nasce.y > .5 ? 1 : piso > 1 && piso < 10 && piso != 5 && piso != 6 && piso != 7 ? piso : 8;
  vPiso += int(baixa) * 16;
  gl_Position = mato < .025 || alt < uAtlas.w + .3 ? vec4(2, 2, 2, 1) : uVP * vec4(vP, 1.);
}
//@fragmento
#incluir mundo
#incluir relva
uniform sampler2D tTufo;
in vec3 vP;
in vec3 vN;
in vec4 vUV;
flat in int vPiso;
out vec4 cor;
void main() {
  vec4 t = texture(tTufo, vUV.xy, -.6);
  int piso = vPiso & 15;
  float baixa = float(vPiso >> 4);
  t.a *= mix(1., smoothstep(-.05, .3, vUV.w), baixa); // o pé some no chão em vez de acabar em linha reta
  // no mip pequeno a lâmina vira névoa e o tufo de longe sumia inteiro
  if (t.a < mix(.4, .12 + .7 * grao(gl_FragCoord.xy + 5.588 * mod(uQuadroN, 8.)), .7) * mix(1., .55, smoothstep(12., 45., length(vP)))) discard;
  float longe = smoothstep(9., 34., length(vP)), h = mix(vUV.w, max(vUV.w, .72), longe), folha = mix(dot(t.rgb * t.rgb, vec3(.3, .55, .15)) * 4.2, .8, longe * .85);
  vec2 uv = atlas(vP.xz);
  vec3 c = piso == 1 ? rasteira(vP.xz + uAtlas.xy) : relva(semLona(textureLod(tCor, uv, 0.).rgb, piso), vP.xz + uAtlas.xy, piso) * .92;
  c = mix(c * vec3(.94, 1.08, .86), dot(c, vec3(.4, .5, .1)) * vec3(1.6, 1.36, .74), smoothstep(-.02, .16, t.r - t.g)) * mix(mix(.5, 1.12, folha), mix(.78, 1.16, folha), baixa) * mix(mix(.7, 1.1, h), 1., baixa) * (.86 + .28 * vUV.z);
  float sol = sombraMapa(vP, vec3(0, 1, 0)) * sombraNuvem(vP), atras = pow(max(dot(normalize(vP), uSol.xyz), 0.), 3.);
  vec3 r = iluminar(c, normalize(vN), vP, .72, .03, Luzes(sol * (.35 + .65 * smoothstep(0., .5, h)), .4 + .6 * h, textureLod(tLuz, uv, 0.).r * 1.7)) + c * vec3(1.2, 1.2, .5) / PI * uSolCor.rgb * sol * (.18 + .7 * atras) * h;
  cor = vec4(neblina(r, vP), 0.);
}
// RNCWEB
