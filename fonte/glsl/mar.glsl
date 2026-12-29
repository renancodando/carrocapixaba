#incluir quadro
layout(location = 0) in vec2 aPolar; // raio 0–1, ângulo 0–1
uniform sampler2DArray tOnda;
uniform sampler2D tAltura;
uniform sampler2D tAbrigo;
uniform vec4 uAbrigoL;
uniform vec4 uPraia; // altura, período, fase, anéis da malha
out vec3 vP;
out vec4 vM;   // fundo, abrigo, crista, espuma de quebra
float aberto(vec2 xz) { return textureLod(tAbrigo, (xz + uAbrigoL.xy) * uAbrigoL.zw, 0.).r; }
void main() {
  // três quartos dos anéis moram nos primeiros 300 m, que é onde a onda quebra e todo mundo olha
  float r = aPolar.x < .002 ? 0. : aPolar.x < .75 ? 1.5 * pow(200., aPolar.x / .75) : 300. * pow(86.7, aPolar.x * 4. - 3.), a = aPolar.y * 6.2831853;
  vec2 xz = vec2(cos(a), sin(a)) * r;
  float esp = r * (r < 300. ? 7.1 : 17.8) / uPraia.w, fundo = uAtlas.w - textureLod(tAltura, (xz + uAtlas.xy) * uAtlas.z + .5 / 1024., 0.).r;
  if (r > 3000.) fundo = max(fundo, 12.);
  float ab = aberto(xz), lodA = log2(max(esp * 256. / 128., 1.)), y = uAtlas.w;
  vec4 o = textureLod(tOnda, vec3((xz + uAtlas.xy) / 128., 0.), lodA);
  float raso = smoothstep(.1, 3.5, fundo), h = o.z * ab * raso;
  vec2 lado = -o.xy * 2.2 * ab * raso;
  // na beirada a onda alinha com a praia, empina e quebra. a fase anda junto com a profundidade
  float d = max(fundo, 0.), n = sin(dot(xz + uAtlas.xy, vec2(.0061359, .0138058))) * .5 + sin(dot(xz + uAtlas.xy, vec2(-.0099709, .0053689)) + 1.7) * .5;
  float fase = 3.4 * sqrt(d + .02) + uPraia.z + n * .55, f = fract(fase), serie = .55 + .45 * sin(floor(fase) * 2.4 + n * 2.);
  float H = min(uPraia.x * 1.25 * serie, .72 * d + .1) * ab * smoothstep(7., 2.2, d);
  // a frente da onda nunca é mais estreita que dois anéis da malha. era, e a crista virava serrote a 60 m
  float frente = clamp(esp * .096 / sqrt(d + .05), .09, .36);
  float perfil = pow(1. - f, 3.2) * smoothstep(0., frente, f) * mix(1.35, 2.2, smoothstep(.09, .36, frente));
  h = mix(h, h * .35, smoothstep(3., .8, d) * ab) + H * (perfil - .28) * smoothstep(-.2, .5, fundo);
  h += uPraia.x * .16 * ab * sin((uPraia.z + n * .55) * 6.2831853 + 1.2) * smoothstep(1.4, 0., d);
  vP = curvar(vec3(xz.x + lado.x, y + h, xz.y + lado.y) - vec3(0, uAltCam, 0));
  vM = vec4(fundo, ab, o.w * ab, f);
  gl_Position = uVP * vec4(vP, 1.);
  // na beirada quem decide onde a água acaba é a altura por pixel. o triângulo da areia cortava a espuma em linha reta: aqui a água sobe um dedo, só na profundidade
  float sobe = .14 * smoothstep(2., .4, fundo) * smoothstep(400., 150., r);
  if (sobe > 0.) { vec4 q = uVP * vec4(vP * (1. - min(sobe / max(uAltCam - y, .3), .25)), 1.); gl_Position.z = q.z / q.w * gl_Position.w; }
}
//@fragmento
#incluir mundo
uniform sampler2DArray tOnda;
uniform sampler2D tAbrigo;
uniform sampler2D tEspuma;
uniform vec4 uAbrigoL;
uniform vec4 uPraia;
in vec3 vP;
in vec4 vM;
out vec4 cor;
// quanto da camada já ficou menor que o pixel (o mip comeu). l = menor e maior comprimento de onda dela
float perda(float pe, vec2 l) { return clamp(log(pe / l.x) / log(l.y / l.x), 0., 1.); }
const mat2 G1 = mat2(.94, .34, -.34, .94), G2 = mat2(.955, -.296, .296, .955), G3 = mat2(.98, .199, -.199, .98);
void main() {
  float dist = length(vP), pe = max(length(dFdx(vP.xz)), length(dFdy(vP.xz)));
  vec2 xz = vP.xz + uAtlas.xy, uv = xz * uAtlas.z;
  float ab = vM.y, alt = dist < 3000. ? textureLod(tAltura, uv + .5 / 1024., 0.).r : -14., nivel = vP.y + uAltCam, d = nivel - alt;
  if (d < 0.) discard;
  // mesmo azulejo em quatro tamanhos, girado só um tico: vento tem direção. antes cruzava a 90° e a baía parecia pano de prato
  vec4 a = texture(tOnda, vec3(xz / 128., 0.));
  vec2 b = texture(tOnda, vec3(xz / 11., 1.)).xy, c2 = texture(tOnda, vec3(G1 * xz / 37., 1.)).xy * G1, c3 = texture(tOnda, vec3(G2 * (xz + b * .9) / 3.3, 1.)).xy * G2, c4 = texture(tOnda, vec3(G3 * (xz + c3 * .3) / .83, 1.)).xy * G3;
  // lufada de vento arrepia um pedaço e deixa o outro liso. de quebra some com o azulejo repetido
  float lufada = ruidoV(xz * .0061 + uTempo * .004) * .6 + ruidoV(xz * .023 - uTempo * .011) * .4;
  // onda comprida precisa de mar aberto pra crescer; a miudinha nasce em qualquer canto com vento
  float sopro = .5 + 1. * lufada, ferve = mix(.45, 1., ab) * sopro, arrepio = mix(.75, 1., ab) * sopro, rasga = smoothstep(.05, .8, d), p2 = mix(.15, .4, ab);
  vec2 sl = a.xy * ab * smoothstep(.2, 3., d) + ((b * .6 + c2 * p2) * ferve + (c3 * .75 + c4 * .65) * arrepio) * rasga;
  // onda da praia de novo aqui, agora por pixel, pra dar a crista e a espuma no lugar certo
  float n = sin(dot(xz, vec2(.0061359, .0138058))) * .5 + sin(dot(xz, vec2(-.0099709, .0053689)) + 1.7) * .5;
  float dd = max(uAtlas.w - alt, 0.), torto = (ruidoV(xz * .11) - .5) * .16, fase = 3.4 * sqrt(dd + .02) + uPraia.z + n * .55 + torto, f = fract(fase), serie = .55 + .45 * sin(floor(fase) * 2.4 + n * 2.);
  float quebra = smoothstep(uPraia.x * 2.4 * serie + .25, uPraia.x * 1.3 * serie, dd) * ab * smoothstep(.02, .25, uPraia.x);
  vec2 g = vec2(textureLod(tAltura, uv + vec2(1.5, .5) / 1024., 0.).r - textureLod(tAltura, uv + vec2(-.5, .5) / 1024., 0.).r, textureLod(tAltura, uv + vec2(.5, 1.5) / 1024., 0.).r - textureLod(tAltura, uv + vec2(.5, -.5) / 1024., 0.).r);
  vec2 pra = g / max(length(g), .02);
  if (dist < 900.) sl += pra * ab * smoothstep(6., 2., dd) * uPraia.x * (smoothstep(0., .07, f) * smoothstep(.3, .07, f)) * -.55;
  float longe = smoothstep(60., 2200., dist);
  vec3 nor = normalize(vec3(-sl.x, 1.15, -sl.y)), v = -vP / dist;
  nor = normalize(mix(nor, vec3(0, 1, 0), longe * .3));
  if (uChuva > .02) nor = normalize(nor + vec3(aneis(xz).xy, 0.).xzy * .12 * uChuva * smoothstep(40., 10., dist));
  // faceta virada pra trás ninguém vê, quem aparece é a vizinha. sem isso dá mancha azul no meio do nada
  float vira = dot(nor, v);
  if (vira < .1) nor = normalize(nor + v * (.1 - vira));
  // Cox e Munk mediram isso de avião em 54: declividade do mar cresce reto com o vento. o que sumiu no mip vira aspereza
  float v2 = (.0015 + .0034 * uVento.z) * (ferve * ferve * (.36 * perda(pe, vec2(.5, 11.6)) + p2 * p2 * perda(pe, vec2(1.7, 39.))) + arrepio * arrepio * (.56 * perda(pe, vec2(.15, 3.5)) + .42 * perda(pe, vec2(.04, .87)))) + .0007, s1 = sqrt(v2);
  float nv = max(dot(nor, v), .03), F = .02 + .98 * pow(1. - nv, 5. * exp(-2.69 * s1)) / (1. + 22.7 * pow(s1, 1.5));
  // cor da água: perto da costa quem sabe é a ortofoto, lá fora é o azul fundo
  vec3 foto = textureLod(tCor, uv, 5.).rgb, amb = harmonico(vec3(0, 1, 0)), luz = amb + uSolCor.rgb / PI * max(uSol.y, 0.) * sombraNuvem(vP);
  vec3 azul = vec3(.0035, .021, .031), verde = mix(vec3(.012, .058, .052), foto * vec3(.42, .55, .5) + .004, dist < 2600. ? .55 : 0.);
  vec3 corpo = mix(verde, azul, smoothstep(5., 26., d + dist * .004)), kd = mix(vec3(.62, .3, .34), vec3(1.4, .95, 1.1), 1. - ab);
  vec3 areia = texture(tCor, uv).rgb * .5 * mix(1., .75, smoothstep(0., .5, d)), some = exp(-kd * d * (1. + .8 / nv * .4));
  vec3 agua = (corpo * (1. - some) + areia * some) * luz;
  // luz atravessando a crista: aquele verde-garrafa que dura meio segundo antes de quebrar
  float crista = smoothstep(.02, .1, f) * smoothstep(.34, .1, f) * quebra * smoothstep(.12, .8, dd);
  agua += vec3(.02, .11, .085) * uSolCor.rgb * pow(max(dot(-v, uSol.xyz), 0.) * .5 + .5, 3.) * (max(a.z, 0.) * .25 * ab + crista * .5);
  // onda miúda é um milhão de espelhinhos tortos: o céu chega esticado na vertical, nunca nítido
  vec3 r = reflect(-v, normalize(vec3(nor.x * .62, nor.y, nor.z * .62)));
  r.y = abs(r.y);
  float treme = .07 + 1.5 * s1;
  vec3 refl = ceuReflexo(r, .5) * .38 + ceuReflexo(normalize(r + vec3(0, treme, 0)), .52) * .34 + ceuReflexo(normalize(vec3(r.x, abs(r.y - treme * .7), r.z)), .5) * .28;
#ifdef SSR
  if (dist < 1500.) { vec4 e = espelho(vP, normalize(vec3(r.x, r.y + .02, r.z)), .5); refl = mix(refl, e.rgb, e.a * .85); }
#endif
  vec3 h = normalize(v + uSol.xyz);
  float al = clamp(sqrt(2. * v2), .035, .42), nh = max(dot(nor, h), 0.), sol = sombraNuvem(vP) * (dist < uSombraLim.z ? sombraMapa(vP, vec3(0, 1, 0)) : 1.);
  // cada cisco de água é um espelhinho que acerta o olho de vez em quando
  float grude = exp2(floor(log2(max(dist * .0036, .03)))), pisca = acaso(floor(xz / grude) + floor(uTempo * 8. + acaso(floor(xz / grude)) * 8.) * 1.7);
  float cisco = mix(1., smoothstep(.72, 1., pisca) * 7.1, smoothstep(12., 70., dist) * .85);
  vec3 col = agua * (1. - F) + refl * F + uSolCor.rgb * sol * cisco * min(ggx(nh, al * al), 220.) * visib(max(dot(nor, uSol.xyz), 0.), nv, al) * (.02 + .98 * pow(1. - max(dot(v, h), 0.), 5.)) * max(dot(nor, uSol.xyz), 0.);
  // espuma: rolo na quebra, renda que vai abrindo buraco conforme envelhece e a beiradinha que chia na areia.
  // duas rendas de tamanho diferente se revezando, senão o azulejo de 3 m aparece
  vec2 anda = xz + pra * (f * 1.6 - .8) + .22 * vec2(ruidoV(xz * .8 + uTempo * .11), ruidoV(xz * .8 - uTempo * .09 + 9.));
  vec4 e1 = texture(tEspuma, anda / 3.1), e2 = texture(tEspuma, G1 * anda / 7.7 + .37);
  float troca = smoothstep(.36, .62, ruidoV(xz * .21 + 5.)), mole = smoothstep(.02, .3, pe);
  vec3 tufo = mix(vec3(e1.g, (e1.ba * 2. - 1.)), vec3(e2.g, (e2.ba * 2. - 1.) * G1), troca);
  // de longe a renda derrete no mip e sobra o cinza médio: aí o que varia é a mancha inteira
  float renda = mix(mix(e1.r, e2.r, troca), .2 + .6 * ruidoV(xz * .9 + n), smoothstep(60., 200., dist));
  float viva = quebra * smoothstep(.0, .025, f) * mix(1.12, .05, pow(f, .62)), carneiro = smoothstep(.62, .95, vM.z * 1.15 + renda * .45 + uVento.z * .018 - .22) * smoothstep(5.5, 11., uVento.z) * ab * (1. - longe * .7);
  float beira = ab * (smoothstep(.34, .03, d) * .55 + smoothstep(.07, .0, abs(d - .045)) * .45);
  float quanto = clamp(max(viva, beira), 0., 1.), meio = mix(.05, .36, mole), esp = clamp(smoothstep(1. - quanto - meio, 1. - quanto + meio, renda) * smoothstep(0., .08, quanto) + carneiro * .8, 0., 1.);
  // espuma é fofa e translúcida: o lado que olha pro sol acende, o vão entre um tufo e outro escurece, e a luz vaza um pouco pro lado de lá
  vec3 ne = normalize(vec3(-tufo.y * .85 - sl.x * .5, 1., -tufo.z * .85 - sl.y * .5));
  vec3 branco = vec3(.8, .82, .82) * (amb * mix(.62, 1.06, tufo.x) + uSolCor.rgb / PI * clamp((dot(ne, uSol.xyz) + .22) / 1.22, 0., 1.) * mix(.82, 1.08, tufo.x) * sol + uPoste.rgb * textureLod(tLuz, uv, 0.).r);
  // onde acabou de quebrar a água fica leitosa de tanta bolha presa
  col = mix(col, branco * vec3(.62, .74, .72), .34 * viva * smoothstep(.05, .5, d) * (1. - longe));
  col = mix(col, branco, esp);
  float cobre = max(smoothstep(.0, .16, d), esp * smoothstep(0., .04, d));
  vec3 nb = neblina(col, vP);
  cor = vec4(nb * cobre, cobre);
}
// RNCWEB
