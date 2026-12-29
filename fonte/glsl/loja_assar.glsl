//@fragmento
// O miolo de cada loja, assado uma vez no carregamento: parede do fundo (alfa = luz própria) e móvel solto no meio (alfa = recorte).
#incluir ruido
uniform float uCamada;
in vec2 vUV;
out vec4 cor;
float cx(vec2 p, vec2 a, vec2 b) { vec2 d = min(p - a, b - p); return step(0., min(d.x, d.y)); }
float bola(vec2 p, vec2 c, float r) { return step(length(p - c), r); }
float traco(vec2 p, vec2 a, vec2 b, float r) { vec2 q = p - a, d = b - a; return step(length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)), r); }
void poe(inout vec4 o, vec3 c, float a, float m) { o = mix(o, vec4(c, a), clamp(m, 0., 1.)); }
vec3 azulejo(vec2 p, float l, vec3 c) { vec2 q = p / l, w = abs(fract(q) - .5); return mix(c * (.93 + .1 * acaso(floor(q))), c * .55, step(.465, max(w.x, w.y))); }
// a msm marca repetida lado a lado, com rótulo e tampa. a primeira versão sorteava cor por item e a loja vendia confete
vec3 prateleira(vec2 p, vec2 vao, float s) {
  vec2 g = p / vao, id = floor(g), f = fract(g), h = acaso2(id + s), j = acaso2(id * 1.7 + s + 9.);
  float n = floor(3. + h.x * 5.), x = fract(f.x * n), v = (f.y - .07) / (.45 + .4 * h.y);
  vec3 c = acaso3(id + s * 3.1);
  c = j.x < .36 ? vec3(.58, .56, .51) * (.6 + .5 * j.y) : mix(vec3(dot(c, vec3(.33))), c, .62) * .62;
  vec3 k = c * (.6 + .4 * sin(x * 3.14));
  k = mix(k, vec3(.55, .54, .5), .65 * step(abs(v - .48), .17) * step(.3, j.y));
  k = mix(k, c * .3, step(.86, v) * step(j.y, .5));
  k = mix(vec3(.045, .04, .036), k, step(.07, x) * step(x, .93) * step(0., v) * step(v, 1.));
  return mix(k, vec3(.4, .4, .38), step(f.y, .07));
}
void geladeira(inout vec4 o, vec2 p) {
  poe(o, vec3(.42, .035, .03), .3, cx(p, vec2(0), vec2(1.3, 2.25)));
  vec2 g = vec2(p.x / .082, (p.y - .3) / .3), id = floor(g), f = fract(g);
  float q = acaso1(id.y * 3.7 + floor(p.x / .65) * 5. + 1.), b = step(abs(f.x - .5), f.y < .55 ? .38 : .38 - (f.y - .55) * .8) * step(.04, f.y) * step(f.y, .92);
  vec3 c = q < .3 ? vec3(.2, .08, .015) : q < .55 ? vec3(.28, .02, .02) : q < .8 ? vec3(.03, .16, .04) : vec3(.36, .46, .5);
  poe(o, mix(vec3(.55, .62, .64), c * (.6 + .9 * f.x), b), .85, cx(p, vec2(.07, .3), vec2(.63, 1.95)) + cx(p, vec2(.67, .3), vec2(1.23, 1.95)));
}
void cabide(inout vec4 o, vec2 p, float topo, float a, float b, float s, float longo) {
  if (p.x < a || p.x > b) return;
  float x = p.x / .115, i = floor(x), f = fract(x);
  vec2 h = acaso2(vec2(i, s));
  vec3 c = acaso3(vec2(floor(i / 2.), s + 4.));
  c = h.x < .4 ? vec3(.55, .53, .49) * (.3 + h.y) : mix(vec3(dot(c, vec3(.33))), c, .6) * .6;
  float fim = topo - longo * (.62 + .38 * h.y);
  poe(o, c * (.62 + .38 * sin(f * 3.14)) * (.9 + .1 * step(.4, fract(p.y * 9. * h.y))), 1., step(fim, p.y) * step(p.y, topo - .05 - .06 * abs(f - .5)) * step(.03, f));
  poe(o, vec3(.5), 1., step(abs(p.y - topo), .014));
}
void mesa(inout vec4 o, vec2 p, vec3 c) {
  for (float l = -1.; l < 2.; l += 2.) { // cadeira de plástico de bar, que é igual em todo o litoral
    vec2 q = vec2((p.x - l * .74) * l, p.y);
    float k = traco(q, vec2(-.2, .44), vec2(.17, .43), .024) + traco(q, vec2(.17, .43), vec2(.27, .86), .026) + traco(q, vec2(-.18, .43), vec2(-.23, .02), .017) + traco(q, vec2(.17, .43), vec2(.25, .02), .017) + traco(q, vec2(-.14, .62), vec2(.2, .64), .015);
    poe(o, c * (.7 + .4 * smoothstep(.3, .8, p.y)), 1., k);
  }
  poe(o, c * .8, 1., traco(p, vec2(-.3, .7), vec2(-.34, .02), .018) + traco(p, vec2(.3, .7), vec2(.34, .02), .018));
  poe(o, c, 1., cx(p, vec2(-.4, .69), vec2(.4, .74)));
  poe(o, vec3(.5, .5, .48), 1., cx(p, vec2(-.08, .74), vec2(.03, .85)));
  poe(o, vec3(.2, .08, .02), 1., cx(p, vec2(.1, .74), vec2(.16, .94)) + cx(p, vec2(.116, .9), vec2(.144, 1.03)));
}
vec4 fundo(int r, vec2 p) {
  vec3 tinta[8] = vec3[8](vec3(.54, .55, .5), vec3(.52, .4, .24), vec3(.56, .52, .48), vec3(.56, .6, .62), vec3(.54, .51, .49), vec3(.46, .45, .41), vec3(.56, .58, .54), vec3(.33, .34, .33));
  vec4 o = vec4(tinta[r] * (.88 + .12 * ruidoV(p * 2.)), 0.);
  poe(o, tinta[r] * .4, 0., step(p.y, .1));
  if (r == 0) {
    poe(o, prateleira(p, vec2(.62, .36), 3.), 0., cx(p, vec2(1.6, .08), vec2(6.1, 2.28)));
    geladeira(o, p - vec2(.15, 0.));
    poe(o, vec3(.5, .36, .04), .1, cx(p, vec2(2.2, 2.42), vec2(3.6, 2.76)));
  } else if (r == 1) {
    poe(o, azulejo(p, .15, vec3(.5, .52, .5)), 0., step(p.y, 1.35));
    geladeira(o, p - vec2(.25, 0.));
    float gar = fract(p.x / .1);
    poe(o, vec3(.17, .1, .05), 0., cx(p, vec2(2.1, 1.52), vec2(5.8, 1.56)));
    poe(o, acaso3(vec2(floor(p.x / .1), 3.)) * vec3(.34, .26, .12) + .03, 0., cx(p, vec2(2.1, 1.56), vec2(3.9, 1.84)) * step(abs(gar - .5), p.y > 1.74 ? .13 : .33));
    poe(o, vec3(.03, .035, .03), .3, cx(p, vec2(2.3, 2.02), vec2(5.2, 2.72)));
    vec2 t = vec2(p.x - 2.4, p.y - 2.08) / vec2(.95, .115);
    poe(o, vec3(.66, .62, .5), .75, cx(p, vec2(2.4, 2.08), vec2(5.15, 2.64)) * step(.35, fract(t.y)) * step(fract(t.y), .8) * step(acaso(floor(vec2(p.x / .024, t.y))), .8) * (step(fract(t.x), .3 + .3 * acaso(floor(t))) + step(.76, fract(t.x)) * step(fract(t.x), .92)));
    poe(o, vec3(.24, .13, .07) * (.8 + .3 * ruidoV(vec2(p.x * 40., p.y * 2.))), 0., cx(p, vec2(1.9, 0.), vec2(6.1, 1.06)));
    poe(o, vec3(.5, .49, .46), 0., cx(p, vec2(1.86, 1.03), vec2(6.1, 1.09)));
    vec2 s = vec2(p.x / .13, (p.y - 1.12) / .15), w = fract(s) - vec2(.5, .3);
    poe(o, mix(vec3(.5, .47, .38), vec3(.46, .24, .06) * (.7 + .6 * acaso(floor(s))), step(length(w * vec2(1., 1.2)), .36)), .8, cx(p, vec2(2.7, 1.12), vec2(4.5, 1.42)));
  } else if (r == 2) {
    cabide(o, p, 1.98, .3, 4.5, 2., 1.);
    cabide(o, p, 1., .3, 4.5, 7., .72);
    o.a = 0.;
    poe(o, mix(vec3(.3, .32, .33), vec3(.5, .52, .53), p.y * .4 + .2 * p.x - .8), 0., cx(p, vec2(4.85, .25), vec2(5.65, 2.1)));
    poe(o, vec3(.66), .5, cx(p, vec2(.3, 2.3), vec2(4.5, 2.35)));
  } else if (r == 3) {
    vec2 q = vec2(mod(p.x - .3, .7), mod(p.y - .06, .88)), id = floor(vec2((p.x - .3) / .7, (p.y - .06) / .88));
    poe(o, vec3(.62, .63, .63) * (.9 + .1 * q.y), 0., cx(p, vec2(.3, .06), vec2(5.9, 1.82)) * cx(q, vec2(.015), vec2(.685, .865)));
    float d = length(q - vec2(.35, .38));
    vec3 roupa = acaso3(id + 2.) * .4 + .06;
    poe(o, vec3(.4, .41, .42), 0., step(d, .24) * cx(p, vec2(.3, .06), vec2(5.9, 1.82)));
    poe(o, mix(vec3(.05, .06, .07), roupa, .6 * step(ruidoV(q * 14. + id * 3.), .55) * step(q.y, .42)), 0., step(d, .19) * cx(p, vec2(.3, .06), vec2(5.9, 1.82)));
    poe(o, vec3(.06, .2, .34), .5, cx(p, vec2(.3, .06), vec2(5.9, 1.82)) * cx(q, vec2(.4, .74), vec2(.6, .81)));
    poe(o, vec3(.05, .26, .45), .35, cx(p, vec2(.3, 2.1), vec2(5.9, 2.5)));
    poe(o, vec3(.62), .5, cx(p, vec2(.9, 2.22), vec2(3.1, 2.36)) * step(.25, acaso(vec2(floor(p.x / .06), 1.))));
  } else if (r == 4) {
    vec2 q = vec2(mod(p.x, 2.) - 1., p.y);
    float moldura = cx(q, vec2(-.5, .98), vec2(.5, 2.12)), l = max(step(.42, abs(q.x)), step(.5, abs(q.y - 1.55)));
    poe(o, vec3(.2, .13, .09), 0., moldura);
    poe(o, vec3(.75, .68, .5), 1., moldura * l * step(length(fract(q / .19) - .5), .22));
    poe(o, mix(vec3(.2, .2, .2), vec3(.42, .41, .39), smoothstep(1., 2.1, p.y + q.x * .4)), .05, cx(q, vec2(-.4, 1.06), vec2(.4, 2.03)));
    poe(o, vec3(.24, .15, .09), 0., cx(q, vec2(-.6, .86), vec2(.6, .93)));
    poe(o, acaso3(floor(vec2(p.x / .07, 1.))) * .4 + .05, 0., cx(q, vec2(-.5, .93), vec2(-.12, 1.06)) * step(.2, fract(p.x / .07)));
  } else if (r == 5) {
    o.rgb *= 1. - .22 * smoothstep(.5, .75, ruidoV(p * vec2(1.3, 2.1) + 4.)) - .3 * smoothstep(.9, .1, p.y) * ruidoV(p * 5.);
    poe(o, vec3(.2, .15, .11), 0., cx(p, vec2(4.2, 0.), vec2(5.1, 2.12)));
    poe(o, vec3(.27, .2, .14) * (.8 + .2 * ruidoV(vec2(p.x * 30., p.y))), 0., cx(p, vec2(4.27, 0.), vec2(5.03, 2.06)));
  } else if (r == 6) {
    poe(o, azulejo(p, .2, vec3(.6, .62, .6)), 0., step(p.y, 2.15));
    poe(o, vec3(.5, .51, .51), .2, cx(p, vec2(3.3, 0.), vec2(6., 2.)));
    vec2 g = vec2(p.x / .3, (p.y - .5) / .34), f = fract(g);
    vec3 c = acaso(floor(g)) < .5 ? vec3(.12, .28, .05) : acaso(floor(g) + 3.) < .5 ? vec3(.42, .1, .07) : vec3(.5, .42, .28);
    poe(o, mix(vec3(.55, .56, .54), c * (.6 + .6 * ruidoV(p * 34.)), step(f.y, .62) * step(.05, f.x)), .7, cx(p, vec2(3.42, .5), vec2(5.88, 1.86)));
    poe(o, vec3(.62, .5, .05), .1, cx(p, vec2(.6, 2.3), vec2(2.7, 2.68)));
    poe(o, vec3(.45, .03, .02), .1, cx(p, vec2(.75, 2.4), vec2(2.5, 2.58)) * step(.3, acaso(vec2(floor(p.x / .07), 4.))));
  } else {
    poe(o, prateleira(p, vec2(.7, .42), 21.) * vec3(.7, .62, .55), 0., cx(p, vec2(3.7, .5), vec2(5.9, 2.15)));
    poe(o, vec3(.2, .15, .1), 0., cx(p, vec2(.4, 1.05), vec2(3.3, 2.25)));
    vec2 g = vec2(p.x / .17, (p.y - 1.1) / .38), f = fract(g), h = acaso2(floor(g));
    poe(o, h.x < .3 ? vec3(.36, .05, .03) : vec3(.3, .31, .32), 0., cx(p, vec2(.45, 1.1), vec2(3.25, 2.2)) * step(abs(f.x - .5), .06 + .2 * h.y * step(.68, f.y)) * step(.12 + .3 * h.x, f.y) * step(f.y, .92));
    poe(o, vec3(.55, .53, .48), 0., cx(p, vec2(3.4, 2.32), vec2(3.95, 2.9)));
  }
  return o;
}
vec4 movel(int r, vec2 p) {
  vec4 o = vec4(.14, .12, .1, 0.);
  if (r == 0) {
    poe(o, prateleira(p + vec2(0., .03), vec2(.56, .33), 40.), 1., cx(p, vec2(2.4, .06), vec2(5.1, 1.38)));
    poe(o, vec3(.34, .33, .31), 1., cx(p, vec2(2.36, 0.), vec2(2.42, 1.46)) + cx(p, vec2(5.08, 0.), vec2(5.14, 1.46)));
    poe(o, vec3(.36, .27, .17), 1., cx(p, vec2(.25, 0.), vec2(1.5, .98)));
    poe(o, vec3(.5, .49, .46), 1., cx(p, vec2(.2, .95), vec2(1.55, 1.)));
    poe(o, vec3(.05), 1., cx(p, vec2(.5, 1.), vec2(.86, 1.12)) + cx(p, vec2(.56, 1.12), vec2(.82, 1.36)));
  } else if (r == 1) {
    mesa(o, p - vec2(1.35, 0.), vec3(.5, .04, .03));
    mesa(o, p - vec2(4.25, 0.), vec3(.56, .55, .52));
  } else if (r == 2) {
    cabide(o, p, 1.44, .5, 2.3, 13., .95);
    cabide(o, p, 1.44, 3.9, 5.6, 19., .8);
    poe(o, vec3(.4), 1., (step(abs(p.x - .5), .014) + step(abs(p.x - 2.3), .014) + step(abs(p.x - 3.9), .014) + step(abs(p.x - 5.6), .014)) * step(p.y, 1.45));
    vec2 q = p - vec2(3.1, 0.); // manequim sem cabeça, vestido de vitrine
    float l = q.y > 1.12 ? mix(.115, .19, smoothstep(1.12, 1.36, q.y)) * smoothstep(1.52, 1.44, q.y) + .035 * step(q.y, 1.6) : mix(.115, .27, smoothstep(1.12, .62, q.y));
    poe(o, vec3(.3), 1., step(abs(q.x), .012) * step(q.y, .7) + cx(q, vec2(-.16, 0.), vec2(.16, .03)));
    poe(o, (q.y > 1.42 ? vec3(.56, .5, .44) : vec3(.5, .13, .09)) * (.7 + .3 * cos(q.x * 9.)), 1., step(abs(q.x), l) * step(.6, q.y) * step(q.y, 1.6));
  } else if (r == 3) {
    poe(o, vec3(.36, .36, .35), 1., cx(p, vec2(1.8, .82), vec2(4., .88)) + cx(p, vec2(1.86, 0.), vec2(1.92, .82)) + cx(p, vec2(3.88, 0.), vec2(3.94, .82)));
    poe(o, acaso3(vec2(floor((p.y - .88) / .055), 7.)) * .45 + .12, 1., cx(p, vec2(2.1, .88), vec2(2.5, 1.2)) + cx(p, vec2(3.1, .88), vec2(3.5, 1.1)));
    poe(o, vec3(.08, .24, .42), 1., cx(p, vec2(4.6 + .05 * p.y, 0.), vec2(5.2, .5)));
  } else if (r == 4) {
    vec2 q = vec2(mod(p.x, 2.) - 1.12, p.y);
    vec3 c = vec3(.07, .065, .07);
    poe(o, vec3(.42), 1., step(abs(q.x), .035) * step(q.y, .46) + cx(q, vec2(-.24, 0.), vec2(.24, .05)));
    poe(o, c, 1., cx(q, vec2(-.29, .45), vec2(.29, .6)) + step(length(max(abs(q - vec2(0., .88)) - vec2(.18, .25), 0.)), .07) + step(length(max(abs(q - vec2(0., 1.32)) - vec2(.08, .04), 0.)), .04));
    poe(o, vec3(.4), 1., cx(q, vec2(-.36, .66), vec2(-.28, .72)) + cx(q, vec2(.28, .66), vec2(.36, .72)));
  } else if (r == 5) {
    vec2 q = vec2(abs(p.x - 1.4), p.y);
    poe(o, vec3(.42, .4, .36), 1., traco(q, vec2(.42, 0.), vec2(.14, 1.9), .025) + step(q.x, .42 - q.y * .147) * step(q.y, 1.9) * step(fract(q.y / .3), .09));
    poe(o, vec3(.5, .5, .47), 1., cx(p, vec2(2.3, 0.), vec2(2.56, .32)));
  } else if (r == 6) {
    float c = floor(p.x / .56), andar = step(.72, p.y), base = .3 + .42 * andar;
    float sorte = acaso(vec2(c, andar + 2.));
    vec3 fruta = sorte < .2 ? vec3(.62, .2, .02) : sorte < .38 ? vec3(.16, .28, .04) : sorte < .54 ? vec3(.6, .4, .04) : sorte < .7 ? vec3(.46, .04, .025) : sorte < .86 ? vec3(.32, .2, .1) : vec3(.09, .02, .08);
    float t = .1 + .05 * acaso(vec2(c, 5.)), fila = floor((p.y - base) / (t * .72));
    vec2 q = vec2(fract(p.x / t + .5 * mod(fila, 2.)) - .5, fract((p.y - base) / (t * .72)) * .72 - .36);
    float monte = base + .2 + .09 * sin(fract(p.x / .56) * 3.14), dentro = cx(p, vec2(.28, base), vec2(5.88, 1.2)) * step(p.y, monte + .02);
    poe(o, fruta * .3, 1., dentro);
    poe(o, fruta * (.55 + 1.1 * smoothstep(.55, 0., length(q - vec2(-.12, .14)))), 1., dentro * step(length(q), .5));
    poe(o, vec3(.33, .22, .12) * (.8 + .3 * ruidoV(vec2(p.x * 3., p.y * 50.))), 1., cx(p, vec2(.28, base - .04), vec2(5.88, base + .13)) + (step(abs(p.x - .3), .03) + step(abs(p.x - 5.86), .03) + step(abs(p.x - 3.08), .03)) * step(p.y, .8));
    poe(o, vec3(.62, .52, .06), 1., cx(vec2(fract(p.x / .56) * .56, p.y - base), vec2(.2, .3), vec2(.36, .4)) * cx(p, vec2(.28, 0.), vec2(5.88, 2.)));
  } else {
    float n = floor(p.y / .2), f = fract(p.y / .2);
    poe(o, vec3(.022 + .02 * step(.42, f) * step(f, .58)), 1., step(abs(p.x - 1. - .03 * sin(n * 5.)), .3 + .03 * sin(f * 3.14)) * step(p.y, 1.) * step(.04, f));
    poe(o, vec3(.42, .03, .025) * (.75 + .25 * step(.08, fract(p.y / .17))), 1., cx(p, vec2(2.5, .12), vec2(3.2, .98)));
    poe(o, vec3(.5), 1., cx(p, vec2(2.68, .2), vec2(3.02, .9)) * step(abs(fract(p.y / .17) - .6), .09));
    vec2 q = p - vec2(4.65, .34); // a bicicleta que tá pra consertar desde março
    float a = abs(length(q + vec2(.52, 0.)) - .31), b = abs(length(q - vec2(.52, 0.)) - .31);
    poe(o, vec3(.05), 1., step(min(a, b), .022));
    poe(o, vec3(.04, .2, .34), 1., traco(q, vec2(-.52, 0.), vec2(-.18, .5), .017) + traco(q, vec2(-.18, .5), vec2(.36, .52), .017) + traco(q, vec2(-.04, -.03), vec2(.36, .46), .019) + traco(q, vec2(-.04, -.03), vec2(-.2, .6), .017) + traco(q, vec2(.52, 0.), vec2(.34, .66), .017) + traco(q, vec2(-.52, 0.), vec2(-.04, -.03), .014));
    poe(o, vec3(.05), 1., cx(q, vec2(-.32, .6), vec2(-.08, .65)) + traco(q, vec2(.34, .66), vec2(.24, .72), .018));
  }
  return o;
}
void main() {
  int k = int(uCamada + .5), r = k / 2;
  vec4 s = vec4(0);
  for (int i = 0; i < 9; i++) { // nove amostras por ponto: assa uma vez só, então capricha
    vec2 p = (vUV + (vec2(i % 3, i / 3) - 1.) / 3. * vec2(dFdx(vUV.x), dFdy(vUV.y))) * vec2(6.1, 3.);
    s += (k & 1) == 0 ? fundo(r, p) : movel(r, p);
  }
  s /= 9.;
  cor = vec4(sqrt(clamp(s.rgb, 0., 1.)), s.a);
}
// RNCWEB
