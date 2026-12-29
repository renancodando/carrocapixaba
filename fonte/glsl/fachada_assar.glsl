//@fragmento
// Módulos de fachada de 3 x 3 m, desenhados uma vez só no carregamento. Zero download e com mip decente.
#incluir ruido
uniform float uCamada;
uniform float uSaida;
in vec2 vUV;
out vec4 cor;
struct Px { vec3 c; float tinta; float vidro; float h; };
float cx(vec2 p, vec2 a, vec2 b, float s) { vec2 d = min(p - a, b - p); return smoothstep(-s, s, min(d.x, d.y)); }
void poe(inout Px o, vec3 c, float tinta, float vidro, float h, float m) { o.c = mix(o.c, c, m); o.tinta = mix(o.tinta, tinta, m); o.vidro = mix(o.vidro, vidro, m); o.h = mix(o.h, h, m); }
// esquadria com n folhas dentro de um vão
void janela(inout Px o, vec2 p, vec2 a, vec2 b, float n, vec3 q) {
  poe(o, vec3(.9), 1., 0., .5, cx(p, a - .09, b + .09, .012) * .0);
  poe(o, vec3(.32), 1., 0., .25, cx(p, a, b, .008));
  poe(o, q, 0., 0., .34, cx(p, a + .02, b - .02, .006));
  float l = (b.x - a.x - .04) / n;
  for (float i = 0.; i < n; i++) {
    vec2 e = vec2(a.x + .02 + l * i, a.y + .02), f = vec2(e.x + l, b.y - .02);
    poe(o, vec3(.02), 0., 1., mod(i, 2.) < .5 ? .26 : .29, cx(p, e + .045, f - .045, .005));
  }
  // peitoril de granito e a escorrida que todo prédio de praia tem
  poe(o, vec3(.42, .41, .4), .2, 0., .66, cx(p, vec2(a.x - .08, a.y - .06), vec2(b.x + .08, a.y), .008));
  float esc = smoothstep(a.y - 1.1, a.y - .06, p.y) * step(p.y, a.y - .06) * (smoothstep(.12, .0, abs(p.x - a.x + .04)) + smoothstep(.12, .0, abs(p.x - b.x - .04))) * (.4 + .6 * ruidoV(vec2(p.x * 30., p.y * 2.)));
  o.c *= 1. - .34 * esc;
}
Px modulo(int k, vec2 p) {
  Px o = Px(vec3(1), 1., 0., .5);
  float g = ruidoV(p * 34.) * .5 + ruidoV(p * 90.) * .5, larg = ruidoV(p * 2.1);
  o.c = vec3(.93 + .07 * larg) * (.96 + .05 * g);
  o.h = .5 + (g - .5) * .012;
  vec3 alu = vec3(.62, .63, .64), branco = vec3(.86);
  if (k == 1) janela(o, p, vec2(.7, 1.), vec2(2.3, 2.2), 2., branco);
  else if (k == 2) {
    janela(o, p, vec2(.75, 1.), vec2(2.25, 2.15), 2., alu);
    float b = cx(p, vec2(.7, .95), vec2(2.3, 2.2), .01), v = smoothstep(.012, .006, abs(fract(p.x / .11) - .5) * .11), h = smoothstep(.014, .008, abs(p.y - 1.) * step(abs(p.y - 1.), .1) + step(.1, abs(p.y - 1.))) + smoothstep(.014, .008, abs(p.y - 1.57)) + smoothstep(.014, .008, abs(p.y - 2.14));
    poe(o, vec3(.75), 0., 0., .72, b * min(v + h, 1.));
  } else if (k == 3) {
    janela(o, p, vec2(.75, 1.), vec2(2.25, 2.15), 2., vec3(.36, .22, .13));
    float d = cx(p, vec2(.8, 1.05), vec2(1.48, 2.1), .01), r = fract(p.y / .055);
    poe(o, vec3(.34, .2, .12) * (.55 + .6 * r), 0., 0., .3 + .06 * r, d);
  } else if (k == 4) {
    janela(o, p, vec2(.35, .95), vec2(2.65, 2.3), 4., branco);
    float d = cx(p, vec2(.42, 1.75), vec2(2.58, 2.24), .01), r = fract(p.y / .045);
    poe(o, vec3(.72) * (.75 + .3 * r), 0., .15, .31, d);
  } else if (k == 5) {
    vec2 a = vec2(.55, 0.), b = vec2(1.45, 2.12);
    poe(o, vec3(.3), 1., 0., .2, cx(p, a - vec2(.0, .3), b, .01));
    float alm = cx(p, a + vec2(.12, .15), vec2(b.x - .12, .95), .012) + cx(p, a + vec2(.12, 1.05), b - .12, .012);
    poe(o, vec3(.33, .19, .11) * (.8 + .3 * ruidoV(vec2(p.x * 60., p.y * 3.))), 0., 0., .3 - .05 * alm, cx(p, a + vec2(.05, -.3), b - vec2(.05, .05), .008));
    poe(o, alu, 0., 0., .5, smoothstep(.035, .02, length(p - vec2(1.33, 1.02))));
    janela(o, p, vec2(1.85, 1.1), vec2(2.7, 2.1), 1., branco);
  } else if (k == 6) {
    vec2 a = vec2(.12, 0.), b = vec2(2.88, 2.45);
    float r = abs(fract(p.x / .115) - .5);
    poe(o, vec3(.1), 0., 0., .15, cx(p, a - vec2(0, .3), b, .01));
    poe(o, vec3(.7) * (.62 + .5 * smoothstep(.1, .4, r)), .55, 0., .28 + .1 * smoothstep(.12, .3, r), cx(p, a + vec2(.04, -.3), b - .04, .008));
    poe(o, vec3(.55), .55, 0., .42, cx(p, vec2(a.x, 1.15), vec2(b.x, 1.24), .006) + cx(p, vec2(1.46, -.3), vec2(1.54, 2.42), .006));
  } else if (k == 7) {
    poe(o, vec3(.16), .6, 0., .06, cx(p, vec2(.06, .14), vec2(2.94, 2.78), .01));
    float l = floor((p.x - .2) / .87), f = fract((p.x - .2) / .87);
    poe(o, vec3(.02), 0., 1., .1, cx(p, vec2(.2, .16), vec2(2.8, 2.45), .008) * step(.045, f) * step(f, .955));
    poe(o, vec3(.95), .8, 0., .92, cx(p, vec2(-1, -.02), vec2(4, .14), .006));
    float gc = cx(p, vec2(-1, .2), vec2(4, 1.12), .006);
    o.c = mix(o.c, mix(o.c, vec3(.36, .47, .46), .4), gc); o.h = mix(o.h, .88, gc); o.vidro = max(o.vidro, gc * .7);
    poe(o, vec3(.7), 0., 0., .95, cx(p, vec2(-1, 1.12), vec2(4, 1.17), .005));
  } else if (k == 8) {
    poe(o, vec3(.2), .7, 0., .06, cx(p, vec2(.05, .9), vec2(2.95, 2.75), .01));
    poe(o, vec3(.02), 0., 1., .1, cx(p, vec2(.5, .5), vec2(1.45, 2.4), .008) + cx(p, vec2(1.55, .5), vec2(2.5, 2.4), .008));
    poe(o, vec3(.94), 1., 0., .9, cx(p, vec2(-1, -.05), vec2(4, 1.02), .008));
    poe(o, vec3(.6), .3, 0., .97, cx(p, vec2(-1, 1.02), vec2(4, 1.08), .006));
    o.c *= 1. - .22 * smoothstep(.3, 0., p.y) * ruidoV(vec2(p.x * 14., 1.));
  } else if (k == 9) janela(o, p, vec2(1.2, 1.5), vec2(1.8, 2.1), 1., alu);
  else if (k == 10) {
    vec2 c = abs(fract(p / .25) - .5), d = p;
    float b = cx(d, vec2(.25, .5), vec2(2.75, 2.5), .01);
    poe(o, vec3(.03), 0., 0., .1, b * smoothstep(.36, .32, max(c.x, c.y)) * step(.08, abs(c.x - c.y) + .02));
  } else if (k == 11) {
    poe(o, vec3(.12), 0., 0., .3, cx(p, vec2(.05, -.3), vec2(2.95, 2.62), .01));
    float f = fract((p.x - .08) / .946);
    poe(o, vec3(.03), 0., 1., .24, cx(p, vec2(.08, .08), vec2(2.92, 2.55), .008) * step(.03, f) * step(f, .97) * (1. - cx(p, vec2(-1, 2.02), vec2(4, 2.08), .005)));
    poe(o, vec3(.8), .4, 0., .8, cx(p, vec2(-1, 2.62), vec2(4, 4), .008));
  } else if (k == 12) {
    float r = fract(p.y / .085);
    poe(o, vec3(.5, .51, .52) * (.6 + .55 * sin(r * 3.1416)), .25, 0., .3 + .04 * sin(r * 3.1416), cx(p, vec2(.1, -.3), vec2(2.9, 2.55), .01));
    poe(o, vec3(.4), .3, 0., .45, cx(p, vec2(.04, -.3), vec2(.11, 2.62), .006) + cx(p, vec2(2.89, -.3), vec2(2.96, 2.62), .006) + cx(p, vec2(.04, 2.5), vec2(2.96, 2.9), .008));
  } else if (k == 13) {
    vec2 f = fract(p / vec2(1., 1.5));
    float q = step(.03, f.x) * step(f.x, .97) * step(.02, f.y) * step(f.y, .98);
    poe(o, vec3(.12, .13, .14), 0., 0., .5, 1.);
    poe(o, vec3(.03, .045, .05), 0., 1., .45, q);
  } else if (k == 14) {
    float r = fract(p.x / .2), s = smoothstep(.1, .3, r) * smoothstep(.9, .7, r);
    o.c = vec3(.8 + .2 * s) * (.9 + .1 * ruidoV(vec2(p.x * 3., p.y * .7)));
    o.h = .4 + .2 * s;
  } else if (k == 15) {
    vec2 q = p - vec2(1.5, 1.9);
    float a = q.y > 0. ? length(q) - .42 : max(abs(q.x) - .42, -q.y - 1.3);
    poe(o, vec3(.9), .6, 0., .62, smoothstep(.1, .09, a));
    poe(o, vec3(.08, .06, .05), 0., 1., .25, smoothstep(0., -.01, a) * step(.02, abs(q.x)) * step(.03, abs(fract(p.y / .4) - .5) * .4));
  } else if (k == 16) { // balcão de quiosque: vão escuro, tampo de madeira, garrafa e freezer lá no fundo
    float v = cx(p, vec2(.12, 1.02), vec2(2.88, 2.35), .01);
    vec3 fundo = vec3(.075, .058, .045) * (.55 + .5 * ruidoV(p * 3.)) * mix(1., .45, smoothstep(1.7, 2.35, p.y));
    for (float y0 = 1.55; y0 < 2.; y0 += .33) {
      // garrafa é corpo, ombro e gargalo, e marca vem em fileira. era um retângulo colorido e parecia prateleira de tinta
      vec2 q = vec2(p.x / .078, p.y - y0);
      float i = floor(q.x), f = (q.x - i - .5) * .078, marca = floor(i / 4.) + y0 * 31., m1 = acaso1(marca * 1.7), alta = .115 + .05 * acaso1(marca * 3.1);
      float r = .029 - .019 * smoothstep(alta, alta + .035, q.y), dentro = step(abs(f), r) * step(0., q.y) * step(q.y, alta + .095) * step(.14, acaso1(i * 1.31 + y0 * 7.));
      vec3 g3 = m1 < .34 ? vec3(.2, .085, .02) : m1 < .55 ? vec3(.05, .15, .05) : m1 < .75 ? vec3(.3, .32, .29) : m1 < .88 ? vec3(.33, .04, .025) : vec3(.36, .24, .04);
      g3 = mix(g3, vec3(.42, .4, .34), .75 * step(abs(q.y - alta * .5), alta * .24)) * (.35 + .65 * sqrt(max(1. - f * f / (r * r), 0.))) + .3 * smoothstep(.004, .001, abs(f + r * .45)) * step(q.y, alta);
      fundo = mix(fundo, g3, dentro * step(p.x, 2.05));
      fundo = mix(fundo, vec3(.19, .13, .08), step(abs(q.y + .012), .012) * step(p.x, 2.08));
    }
    vec2 fr = p - vec2(2.12, .95); // geladeira de cerveja, acesa o ano inteiro
    fundo = mix(fundo, vec3(.36, .03, .025), cx(fr, vec2(0), vec2(.68, 1.34), .006));
    vec2 la = vec2(fr.x / .07, fr.y / .155);
    vec3 lata = acaso1(floor(la.y) * 5.3) < .5 ? vec3(.4, .3, .06) : vec3(.4, .42, .43);
    fundo = mix(fundo, mix(vec3(.4, .46, .47), lata * (.5 + .5 * sin(fract(la.x) * 3.14)), step(abs(fract(la.x) - .5), .42) * step(fract(la.y), .8) * step(.08, fract(la.y))), cx(fr, vec2(.05, .12), vec2(.63, 1.14), .006));
    poe(o, fundo, 0., 0., .04, v);
    poe(o, vec3(.36, .22, .12) * (.8 + .3 * ruidoV(vec2(p.x * 2., p.y * 60.))), 0., 0., .95, cx(p, vec2(-1, .95), vec2(4, 1.05), .006));
    float tb = p.x / .125, junta = smoothstep(.44, .49, abs(fract(tb) - .5));
    poe(o, vec3(.4, .26, .15) * (.84 + .22 * acaso1(floor(tb))) * (.82 + .3 * ruidoV(vec2(p.x * 95., p.y * 1.7 + floor(tb) * 9.))) * (1. - .55 * junta) * mix(.62, 1., smoothstep(0., .3, p.y)), 0., 0., .55 - .12 * junta, cx(p, vec2(-1, -1), vec2(4, .95), .006));
  } else if (k == 17) { // porta de correr da sacada. a sacada mesmo é geometria
    janela(o, p, vec2(.3, .06), vec2(2.7, 2.35), 3., alu);
    poe(o, vec3(.3), 1., 0., .5, cx(p, vec2(-1, -.1), vec2(4, .02), .006));
  }
  return o;
}
void main() {
  int k = int(uCamada + .5);
  vec2 p = vUV * 3.;
  // o relevo sai de quatro vizinhos e a cor do meio. em laço, senão os 18 módulos entram cinco vezes no programa
  float e = .012;
  vec4 h = vec4(0);
  Px o;
  for (int i = uSaida < .5 ? 4 : 0; i < 5; i++) {
    o = modulo(k, p + (i > 3 ? vec2(0) : i > 1 ? vec2(0, i > 2 ? e : -e) : vec2(i > 0 ? e : -e, 0)));
    if (i < 4) h[i] = o.h;
  }
  if (uSaida < .5) { cor = vec4(sqrt(clamp(o.c, 0., 1.)), o.tinta); return; }
  vec2 g = vec2(h.x - h.y, h.z - h.w) * .45 / (2. * e);
  g /= sqrt(1. + dot(g, g));
  cor = vec4(clamp(g * .5 + .5, 0., 1.), o.h, o.vidro);
}
// RNCWEB
