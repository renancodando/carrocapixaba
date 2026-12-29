// tudo que acende material passa por aqui. RNCWEB
#incluir sombra
#incluir ceu_mapa
#incluir aereo
uniform sampler2D tCeu;
vec3 harmonico(vec3 n) {
  return max(vec3(0), uSH[0].rgb + uSH[1].rgb * n.y + uSH[2].rgb * n.z + uSH[3].rgb * n.x + uSH[4].rgb * n.x * n.y + uSH[5].rgb * n.y * n.z
    + uSH[6].rgb * (3. * n.z * n.z - 1.) + uSH[7].rgb * n.x * n.z + uSH[8].rgb * (n.x * n.x - n.y * n.y));
}
vec3 ceuReflexo(vec3 r, float rug) {
  float dentro = smoothstep(-.12, .03, r.y);
  vec3 c = textureLod(tCeu, ceuUV(normalize(vec3(r.x, max(r.y, .004), r.z))), rug * 7.).rgb * uExpo;
  return mix(uChao.rgb, c, dentro);
}
float ggx(float nh, float a2) { float d = (nh * a2 - nh) * nh + 1.; return a2 / (PI * d * d + 1e-7); }
float visib(float nl, float nv, float a) { return .5 / (nl * (nv * (1. - a) + a) + nv * (nl * (1. - a) + a) + 1e-5); }
float fresnel(float c, float f0) { float k = 1. - c; float k2 = k * k; return f0 + (1. - f0) * k2 * k2 * k; }
vec3 fresnel3(float c, vec3 f0) { float k = 1. - c; float k2 = k * k; return f0 + (1. - f0) * k2 * k2 * k; }
// aproximação do Karis pro termo ambiente, evita LUT
vec3 envBRDF(vec3 f0, float rug, float nv) {
  vec4 r = rug * vec4(-1, -.0275, -.572, .022) + vec4(1, .0425, 1.04, -.04);
  float a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  vec2 ab = vec2(-1.04, 1.04) * a + r.zw;
  return f0 * ab.x + ab.y;
}
vec3 farol(vec3 p, vec3 n, vec3 cor) {
  if (uFarolP.w <= 0.) return vec3(0);
  vec3 l = p - uFarolP.xyz;
  float d2 = dot(l, l), d = sqrt(d2);
  l /= d;
  float c = dot(l, uFarolD.xyz);
  vec3 lado = normalize(cross(uFarolD.xyz, vec3(0, 1, 0)));
  float sobe = dot(l, cross(lado, uFarolD.xyz));
  float esp = dot(l, lado);
  // facho baixo de verdade: corte reto na esquerda, sobe na direita pra pegar a placa, e o miolo forte fica lá na frente
  float corte = sobe + .004 - uFarolD.w * .3 - .2 * clamp(esp, 0., .35);
  float facho = smoothstep(.03, -.014, corte) * (.08 + .92 / (1. + corte * corte * 90.)) * (.08 + .92 * exp(-esp * esp * 5.5)) * smoothstep(.4, .86, c) * 1.5;
  float nl = max(dot(n, -l), 0.) * .85 + .15 * float(dot(n, -l) > 0.);
  // o olho segura o clarão de quem tá perto. sem isso canela de pedestre virava lâmpada fluorescente
  float lume = uFarolP.w * facho * nl / (d2 * .55 + 3.) * 1.2;
  vec3 r = vec3(1., .95, .86) * (lume / (1. + lume * .3));
  // lanterna pinta o chão de vermelho atrás do carro, e no freio a rua inteira fica sabendo
  vec3 t = p - uFarolP.xyz + uFarolD.xyz * uPoste.w;
  float t2 = dot(t, t);
  if (t2 < 160.) { t /= sqrt(t2); r += vec3(1., .05, .03) * uLanterna * max(.12 - dot(t, uFarolD.xyz), 0.) * (max(dot(n, -t), 0.) * .85 + .15) / (t2 + .5); }
  return cor * r;
}
struct Luzes { float sol; float oc; float poste; };
vec3 iluminar(vec3 cor, vec3 n, vec3 p, float rug, float f0, Luzes z) {
  vec3 v = -normalize(p), h = normalize(v + uSol.xyz);
  float nl = max(dot(n, uSol.xyz), 0.), nv = max(dot(n, v), .02), nh = max(dot(n, h), 0.), vh = max(dot(v, h), 0.);
  float a = max(rug * rug, .002);
  vec3 dir = uSolCor.rgb * (nl * z.sol);
  vec3 r = cor / PI * dir + dir * (ggx(nh, a * a) * visib(nl, nv, a) * fresnel(vh, f0));
  // onde o céu tá tampado quem ilumina é a parede e o chão da frente, não o nada
  r += cor * (harmonico(n) * z.oc + uChao.rgb * (1. - z.oc) * .5);
  float k = envBRDF(vec3(f0), rug, nv).x;
#ifndef SEM_REFLEXO
  r += ceuReflexo(reflect(-v, n), rug) * k * z.oc;
#endif
  r += cor * uPoste.rgb * z.poste;
  r += farol(p, n, cor);
  return r;
}
