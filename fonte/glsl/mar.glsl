#incluir quadro
layout(location = 0) in vec2 aPolar; // raio 0–1, ângulo 0–1
uniform sampler2DArray tOnda;
uniform sampler2D tAltura;
uniform sampler2D tAbrigo;
uniform vec4 uAbrigoL;
uniform vec4 uPraia; // altura, período, fase, anéis da malha
out vec3 vP;
out vec4 vM;   // fundo, abrigo, crista, sobra da crista
out vec3 vL;   // fundo sem quina e pra que lado ele sobe
#incluir ruido
#incluir rebenta
float aberto(vec2 xz) { return textureLod(tAbrigo, (xz + uAbrigoL.xy) * uAbrigoL.zw, 0.).r; }
// bicúbica em 4 leituras. a altura vem de 8 em 8 m: em linha reta a crista da onda virava serrote na cara do jogador
float liso(vec2 xz) {
  vec2 p = xz * uAtlas.z * 1024. + .5, c = floor(p - .5) + .5, f = p - c, f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1. - f) * (1. - f) * (1. - f) / 6., w1 = (4. - 6. * f2 + 3. * f3) / 6., w3 = f3 / 6., g0 = w0 + w1, g1 = 1. - g0;
  vec2 a = (c + w1 / g0 - 1.) / 1024., b = (c + w3 / g1 + 1.) / 1024.;
  return uAtlas.w - mix(mix(textureLod(tAltura, vec2(b.x, b.y), 0.).r, textureLod(tAltura, vec2(a.x, b.y), 0.).r, g0.x), mix(textureLod(tAltura, vec2(b.x, a.y), 0.).r, textureLod(tAltura, a, 0.).r, g0.x), g0.y);
}
void main() {
  // três quartos dos anéis moram nos primeiros 300 m, que é onde a onda quebra e todo mundo olha
  float r = aPolar.x < .002 ? 0. : aPolar.x < .75 ? 1.5 * pow(200., aPolar.x / .75) : 300. * pow(86.7, aPolar.x * 4. - 3.), a = aPolar.y * 6.2831853;
  vec2 xz = vec2(cos(a), sin(a)) * r, m = xz + uAtlas.xy;
  float esp = r * (r < 300. ? 7.1 : 17.8) / uPraia.w, fundo = uAtlas.w - textureLod(tAltura, m * uAtlas.z + .5 / 1024., 0.).r, l = liso(m);
  vL = vec3(l, vec2(l - liso(m + vec2(5, 0)), l - liso(m + vec2(0, 5))) / 5.);
  if (r > 3000.) { fundo = max(fundo, 12.); vL = vec3(max(l, 12.), 0, 0); }
  float ab = aberto(xz), lodA = log2(max(esp * 256. / 128., 1.)), y = uAtlas.w;
  vec4 o = textureLod(tOnda, vec3(m / 128., 0.), lodA);
  float raso = smoothstep(.1, 3.5, fundo), h = o.z * ab * raso, d = max(vL.x, 0.);
  vec2 lado = -o.xy * 2.2 * ab * raso;
  // na beirada a onda alinha com a praia, empina e quebra. a fase anda junto com a profundidade
  Rolo q = rolar(m, d, ab);
  // a frente da onda nunca é mais estreita que dois anéis da malha. era, e a crista virava serrote a 60 m
  float frente = clamp(esp * .096 / sqrt(d + .05), .09, .36), perfil = pow(1. - q.f, 3.2) * smoothstep(0., frente, q.f) * mix(1.35, 2.2, smoothstep(.09, .36, frente));
  h = mix(h, h * .35, smoothstep(3., .8, d) * ab) + q.alt * (perfil - .28) * smoothstep(-.2, .5, fundo);
  h += uPraia.x * .16 * ab * sin((uPraia.z + q.n * .55) * 6.2831853 + 1.2) * smoothstep(1.4, 0., d);
  vP = curvar(vec3(xz.x + lado.x, y + h, xz.y + lado.y) - vec3(0, uAltCam, 0));
  vM = vec4(fundo, ab, o.w * ab, frente);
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
in vec3 vL;
out vec4 cor;
#incluir rebenta
// quanto da camada já ficou menor que o pixel (o mip comeu). l = menor e maior comprimento de onda dela
float perda(float pe, vec2 l) { return clamp(log(pe / l.x) / log(l.y / l.x), 0., 1.); }
const mat2 G1 = mat2(.94, .34, -.34, .94), G2 = mat2(.955, -.296, .296, .955), G3 = mat2(.9, .436, -.436, .9);
void main() {
  float dist = length(vP), p1 = length(dFdx(vP.xz)), p2 = length(dFdy(vP.xz)), pe = max(min(p1, p2), max(p1, p2) * .25);
  vec2 xz = vP.xz + uAtlas.xy, uv = xz * uAtlas.z;
  float ab = vM.y, alt = dist < 3000. ? textureLod(tAltura, uv + .5 / 1024., 0.).r : -14., nivel = vP.y + uAltCam, d = nivel - alt, dd = max(vL.x, 0.);
  if (d < 0.) discard;
  // swell, marola e arrepio, cada um com o seu azulejo. a segunda leitura gira um tico pra emenda não aparecer
  vec4 a = texture(tOnda, vec3(xz / 128., 0.));
  vec2 b = texture(tOnda, vec3(xz / 11., 1.)).xy, c2 = texture(tOnda, vec3(G1 * xz / 31., 1.)).xy * G1, c3 = texture(tOnda, vec3(G2 * (xz + b * .5) / 2.7, 2.)).xy * G2, c4 = texture(tOnda, vec3(G3 * (xz + b * .3) / 1.07, 2.)).xy * G3;
  // lufada de vento arrepia um pedaço e deixa o outro liso. de quebra some com o azulejo repetido
  float lufada = ruidoV(xz * .0061 + uTempo * .004) * .6 + ruidoV(xz * .023 - uTempo * .011) * .4;
  // onda comprida precisa de mar aberto pra crescer; a miudinha nasce em qualquer canto com vento
  float sopro = .5 + lufada, ferve = mix(.45, 1., ab) * sopro, arrepio = mix(.75, 1., ab) * sopro, rasga = smoothstep(.02, .5, d);
  vec2 sl = a.xy * ab * smoothstep(.2, 3., d) + ((b * .8 + c2 * .5) * ferve + (c3 * .75 + c4 * .55) * arrepio) * rasga;
  // onda da praia de novo aqui, agora por pixel, pra dar a crista e a espuma no lugar certo
  Rolo q = rolar(xz, dd + (ruidoV(xz * .16) - .5) * .12 * smoothstep(0., .6, dd), ab);
  float f = q.f, quebra = q.quebra;
  vec2 pra = vL.yz / max(length(vL.yz), .004);
  // ladeira da onda calculada, não chutada: derivada do mesmo perfil que levanta a malha
  if (dist < 900.) {
    float t = clamp(f / vM.w, 0., 1.), S = t * t * (3. - 2. * t), g = 1. - f, dp = (6. * t * (1. - t) / vM.w * pow(g, 3.2) - 3.2 * pow(g, 2.2) * S) * 1.35;
    sl += clamp(dp * q.alt * 1.7 / sqrt(dd + .05), -.55, .95) * -vL.yz * min(1., .9 / max(length(vL.yz) * 24., .9)) * 1.6 * smoothstep(0., .3, d);
  }
  float longe = smoothstep(60., 2200., dist);
  vec3 nor = normalize(vec3(-sl.x, 1., -sl.y)), v = -vP / dist;
  nor = normalize(mix(nor, vec3(0, 1, 0), longe * .3));
  if (uChuva > .02) nor = normalize(nor + vec3(aneis(xz).xy, 0.).xzy * .12 * uChuva * smoothstep(40., 10., dist));
  // faceta virada pra trás ninguém vê, quem aparece é a vizinha. sem isso dá mancha azul no meio do nada
  float vira = dot(nor, v);
  if (vira < .06) nor = normalize(nor + v * (.06 - vira));
  // o que sumiu no mip vira aspereza
  float mss = .003 + .00512 * uVento.z, v2 = mss * (ferve * ferve * (.26 * perda(pe, vec2(.75, 11.)) + .1 * perda(pe, vec2(2.1, 31.))) + arrepio * arrepio * (.34 * perda(pe, vec2(.1, .95)) + .18 * perda(pe, vec2(.04, .38)))) + .0004, s1 = sqrt(v2);
  float nv = max(dot(nor, v), .03), F = .02 + .98 * pow(1. - nv, 5. * exp(-2.69 * s1)) / (1. + 22.7 * pow(s1, 1.5));
  // cor da água: perto da costa quem sabe é a ortofoto, lá fora é o azul fundo. onde a onda revira o fundo a areia sobe junto
  float sombraN = sombraNuvem(vP), barro = smoothstep(2.6, .2, dd) * ab * (.35 + .65 * quebra);
  vec3 foto = textureLod(tCor, uv, 5.).rgb, amb = harmonico(vec3(0, 1, 0)), luz = amb + uSolCor.rgb / PI * max(uSol.y, 0.) * sombraN;
  vec3 azul = vec3(.0036, .0195, .029), verde = mix(vec3(.013, .05, .045), foto * vec3(.4, .5, .44) + .005, dist < 2600. ? .6 : 0.);
  vec3 corpo = mix(mix(verde, azul, smoothstep(5., 26., d + dist * .004)), vec3(.085, .098, .07), barro * .55), kd = mix(vec3(.62, .3, .34), vec3(1.4, .95, 1.1), max(1. - ab, barro * .8));
  vec3 areia = texture(tCor, uv).rgb * .5 * mix(1., .75, smoothstep(0., .5, d)), some = exp(-kd * d * (1. + .8 / nv * .4));
  vec3 agua = (corpo * (1. - some) + areia * some) * luz;
  // luz atravessando a crista: aquele verde-garrafa que dura meio segundo antes de quebrar
  float crista = smoothstep(.02, .1, f) * smoothstep(.34, .1, f) * smoothstep(.12, .8, dd) * smoothstep(5., 1.5, dd) * ab;
  agua += vec3(.018, .1, .075) * uSolCor.rgb * sombraN * pow(max(dot(-v, uSol.xyz), 0.) * .5 + .5, 3.) * (max(a.z, 0.) * .22 * ab + crista * .5);
  // de perto cada faceta é um espelho; de longe são milhões e o céu chega esticado na vertical
  vec3 r = reflect(-v, normalize(vec3(nor.x * .8, nor.y, nor.z * .8)));
  r.y = abs(r.y);
  float treme = .03 + 1.7 * s1, rug = clamp(.12 + 2.4 * s1, .12, .5);
  vec3 refl = ceuReflexo(r, rug) * .4 + ceuReflexo(normalize(r + vec3(0, treme, 0)), rug) * .34 + ceuReflexo(normalize(vec3(r.x, abs(r.y - treme * .7), r.z)), rug) * .26;
#ifdef SSR
  if (dist < 1500.) { vec4 e = espelho(vP, normalize(vec3(r.x, r.y + .02, r.z)), .5); refl = mix(refl, e.rgb, e.a * .85); }
#endif
  vec3 h = normalize(v + uSol.xyz);
  float al = clamp(sqrt(2. * v2), .03, .42), nh = max(dot(nor, h), 0.), sol = sombraN * (dist < uSombraLim.z ? sombraMapa(vP, vec3(0, 1, 0)) : 1.);
  // cada cisco de água é um espelhinho que acerta o olho de vez em quando
  float grude = exp2(floor(log2(max(dist * .0036, .03)))), pisca = acaso(floor(xz / grude) + floor(uTempo * 8. + acaso(floor(xz / grude)) * 8.) * 1.7);
  float cisco = mix(1., smoothstep(.72, 1., pisca) * 7.1, smoothstep(12., 70., dist) * .85);
  vec3 col = agua * (1. - F) + refl * F + uSolCor.rgb * sol * cisco * min(ggx(nh, al * al), 220.) * visib(max(dot(nor, uSol.xyz), 0.), nv, al) * (.02 + .98 * pow(1. - max(dot(v, h), 0.), 5.)) * max(dot(nor, uSol.xyz), 0.);
  // espuma: rolo na quebra, renda que vai abrindo buraco conforme envelhece e a beiradinha que chia na areia.
  // renda miúda dentro da graúda: média das duas, endireitada de volta pra "cobrir 30% é cortar em 0,7"
  vec2 anda = xz + pra * (f * 1.5 - .75) + .3 * vec2(ruidoV(xz * .7 + uTempo * .11), ruidoV(xz * .7 - uTempo * .09 + 9.));
  vec4 e1 = texture(tEspuma, anda / 1.7), e2 = texture(tEspuma, G1 * anda / 4.9 + .37);
  float mole = smoothstep(.015, .2, pe), m2 = e1.r * .45 + e2.r * .55, mancha = ruidoV(xz * .085 + q.id * 3.7) * .6 + ruidoV(xz * .31 - q.id) * .4;
  m2 = m2 < .5 ? 2. * m2 * m2 : 1. - 2. * (1. - m2) * (1. - m2);
  vec3 tufo = vec3(e1.g * .5 + e2.g * .5, (e1.ba * 2. - 1.) * .6 + ((e2.ba * 2. - 1.) * G1) * .7);
  // de longe a renda derrete no mip e sobra o cinza médio: aí o que varia é a mancha inteira
  float renda = mix(m2, .2 + .6 * ruidoV(xz * .9 + q.n), smoothstep(60., 200., dist));
  // nasce compacta na frente do rolo e morre em manchas, não por igual
  float viva = quebra * smoothstep(0., .02, f) * mix(1.15, 0., pow(f, .5)) * mix(1., .35 + 1.3 * mancha, smoothstep(.06, .3, f));
  float carneiro = smoothstep(.62, .95, vM.z * 1.15 + renda * .45 + uVento.z * .018 - .22) * smoothstep(5.5, 11., uVento.z) * ab * (1. - longe * .7);
  float beira = ab * (smoothstep(.3, .02, d) * .5 * (.4 + 1.2 * mancha) + smoothstep(.06, .0, abs(d - .04)) * .5);
  float quanto = clamp(max(viva, beira), 0., 1.), meio = mix(.13, .4, mole), nova = max(smoothstep(.16, .03, f) * quebra, smoothstep(.12, 0., d));
  float esp = clamp(smoothstep(1. - quanto - meio, 1. - quanto + meio, renda) * smoothstep(0., .1, quanto) * mix(.72, 1., nova) + carneiro * .8, 0., 1.);
  // espuma é fofa e translúcida: o lado que olha pro sol acende, o vão entre um tufo e outro escurece, e a luz vaza um pouco pro lado de lá
  vec3 ne = normalize(vec3(-tufo.y * .9 - sl.x * .6, 1., -tufo.z * .9 - sl.y * .6));
  vec3 branco = vec3(.76, .78, .775) * (amb * mix(.5, 1.05, tufo.x) + uSolCor.rgb / PI * clamp((dot(ne, uSol.xyz) + .22) / 1.22, 0., 1.) * mix(.7, 1.08, tufo.x) * sol + uPoste.rgb * textureLod(tLuz, uv, 0.).r);
  // onde acabou de quebrar a água fica leitosa de tanta bolha presa
  col = mix(col, branco * vec3(.58, .69, .65), .42 * clamp(viva, 0., 1.) * smoothstep(.05, .5, d) * (1. - longe));
  col = mix(col, branco, esp);
  float cobre = max(smoothstep(.0, .16, d), esp * smoothstep(0., .04, d));
  vec3 nb = neblina(col, vP);
  cor = vec4(nb * cobre, cobre);
}
// RNCWEB
