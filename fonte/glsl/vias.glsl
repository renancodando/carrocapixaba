#incluir quadro
layout(location = 0) in vec4 aPos;
layout(location = 1) in vec2 aU;
layout(location = 2) in vec2 aD;
layout(location = 3) in vec4 aTipo;
layout(location = 4) in vec3 aNor;
uniform vec3 uBloco;
out vec3 vP;
out vec3 vN;
out vec4 vF; // v, u, meia, sobra
out vec2 vD;
out vec2 vXZ;
flat out ivec4 vT;
void main() {
  vP = curvar(aPos.xyz + uBloco);
  vN = aNor;
  vF = vec4(aPos.w, aU / 1024., 0.);
  vD = aD / 64.;
  vXZ = aPos.xz;
  vT = ivec4(aTipo + .5);
  gl_Position = uVP * vec4(vP, 1.);
}
//@fragmento
#ifdef PASSE_SOMBRA
void main() {}
#else
#incluir mundo
uniform sampler2D tPlacas;
in vec3 vP;
in vec3 vN;
in vec4 vF;
in vec2 vD;
in vec2 vXZ;
flat in ivec4 vT;
out vec4 cor;
#define AMARELO vec3(.62, .36, .035)
#define BRANCO vec3(.62)
float risca(float x, float meia, float aa) { return clamp((meia - abs(x)) / aa + .5, 0., 1.); }
float traco(float v, float cheio, float ciclo, float aa) { float f = abs(fract(v / ciclo) - .5) * ciclo; return clamp((cheio * .5 - f) / aa + .5, 0., 1.); }
// tinta do asfalto. x = branca, y = amarela
vec2 pintura(float v, float u, float meia, int fl, int classe, vec2 fw) {
  int n = fl & 7;
  bool mao = (fl & 8) != 0, urb = (fl & 16) != 0, rot = (fl & 32) != 0, alca = (fl & 128) != 0;
  if (classe > 3 && !alca) return vec2(0);
  vec2 t = vec2(0);
  float au = max(fw.y, .012), av = max(fw.x, .02), longe = min(vD.x, vD.y), dentro = smoothstep(.9, 1.4, longe);
  bool larga = !urb || classe == 0 || alca;
  if (larga && classe < 3) t.x = risca(abs(u) - meia + (urb ? .45 : .28), .06, au) * step(3., longe);
  if (!mao && !rot) {
    if (n >= 4) t.y = max(risca(abs(u) - .13, .055, au), t.y);
    else {
      float quadra = acaso1(floor(v / 170.) + float(classe) * 7. + float(n)), cont = longe < (urb ? 14. : 45.) || quadra < .38 ? 1. : 0.;
      if (cont > .5) t.y = urb ? risca(u, .055, au) : risca(abs(u) - .12, .05, au);
      else t.y = risca(u, .055, au) * traco(v, urb ? 2. : 4., urb ? 6. : 12., av);
    }
  }
  if (n > 1) {
    float util = meia * 2. / float(max(n, 1)), q = (u + meia) / util, k = floor(q + .5), d = (q - k) * util;
    bool meio = !mao && n % 2 == 0 && int(k) == n / 2;
    if (k > .5 && k < float(n) - .5 && !meio && (mao || n > 3)) t.x = max(t.x, risca(d, .05, au) * max(traco(v, urb ? 2. : 4., urb ? 6. : 12., av), step(longe, 13.)));
  }
  return t * dentro;
}
vec4 placa(vec2 uv, vec4 r) { return textureGrad(tPlacas, r.xy + clamp(uv, 0., 1.) * r.zw, dFdx(uv) * r.zw, dFdy(uv) * r.zw); }
void main() {
  int t = vT.x, piso = vT.y, fl = vT.z, classe = vT.w;
  float v = vF.x, u = vF.y, meia = vF.z, dist = length(vP), perto = smoothstep(150., 35., dist);
  vec2 xz = vP.xz + uAtlas.xy, uv = xz * uAtlas.z, fw = vec2(fwidth(v), fwidth(u));
  vec4 macro = texture(tCor, uv);
  macro.rgb = mix(macro.rgb, dot(macro.rgb, vec3(.3, .55, .15)) * vec3(1.05, 1.08, .55), .5);
  vec3 n = normalize(vN);
  float poste = textureLod(tLuz, uv, 0.).r * 1.7;
  Material m;
  m.n = n; m.oc = mix(macro.a, 1., .15); m.f0 = .04; m.rug = .8; m.espelha = 0.;
  float baixo = .5, poros = .85, plano = 1.;
  // parede da calçada: textura em pé, senão vira aquele risco esticado horroroso
  bool lateral = abs(normalize(cross(dFdx(vP), dFdy(vP))).y) < .45;
  vec2 deita = lateral ? vec2(v, vP.y + uAltCam) : xz;
  bool rola = t == 0 || t == 1 || t == 8 || t == 9;
  if (rola && piso < 1) {
    // asfalto: massa nova, massa velha, remendo, trilha de pneu e óleo no meio da faixa
    float velho = smoothstep(.3, .7, ruidoV(xz * .021) + (classe < 2 ? -.2 : .12)), bl = smoothstep(.42, .58, ruidoV(xz * .35));
    vec4 d = detalhe(xz * .5, 0.);
#ifndef SOMBRA_LEVE
    vec4 e = detalhe(xz * .25, 1.);
    d = mix(d, e, velho * bl);
#endif
    float base = mix(.075, .125, velho) * (.88 + .24 * ruidoV(xz * .09));
    vec3 a = vec3(1., .985, .95) * base;
    if (t != 1) {
      float nf = max(float(fl & 7), 1.), util = meia * 2. / nf, q = fract((u + meia) / util) - .5, trilha = exp(-pow((abs(q) * util - .82) / .34, 2.));
      a *= 1. + .16 * trilha * velho - .22 * exp(-pow(q * util / .3, 2.)) * (.5 + .5 * ruidoV(vec2(v * .05, 3.)));
      m.rug -= .1 * trilha;
      vec2 cel = vec2(floor(v / 23.), floor(u / 2.3)), h = acaso2(cel + float(classe) * 3.7);
      if (h.x > .87 && perto > 0.) {
        vec2 q2 = abs(vec2(fract(v / 23.) * 23. - 4. - h.y * 12., fract(u / 2.3) * 2.3 - 1.15)), c2 = vec2(1. + h.y * 2.5, .5 + h.y * .5);
        float s = max(q2.x - c2.x, q2.y - c2.y), dentro = smoothstep(.02, -.02, s);
        a = mix(a, a * (h.y > .5 ? .62 : 1.28), dentro * perto);
        a *= 1. - .5 * smoothstep(.05, .0, abs(s)) * perto;
      }
      // sarjeta de concreto e a sujeirinha que junta nela
      if ((fl & 16) != 0 && (fl & 64) == 0 && classe > 0) {
        float sj = smoothstep(meia - .34, meia - .3, abs(u));
        a = mix(a, vec3(.2, .195, .18) * (.85 + .3 * ruidoV(xz * 2.)), sj * .85);
        a = mix(a, vec3(.17, .13, .085), smoothstep(meia - .55, meia - .02, abs(u)) * ruidoV(xz * 1.3) * .7);
        vec2 c3 = vec2(fract(v / 41.) * 41. - 20. + 9. * (acaso1(floor(v / 41.)) - .5), u - meia * .3);
        float r = length(c3), tampa = smoothstep(.33, .31, r) * perto;
        a = mix(a, vec3(.055, .05, .046) * (.8 + .5 * step(.5, fract((c3.x + c3.y) * 9.))), tampa);
        a *= 1. - .5 * smoothstep(.03, 0., abs(r - .34)) * perto;
      } else a = mix(a, macro.rgb * .5, smoothstep(meia - .5, meia, abs(u)) * ruidoV(xz * 1.9) * .6);
    }
    a *= mix(1., d.x, perto * .9);
    m.n = torce(n, d.zw * .55 * perto);
    m.rug = clamp(m.rug + .06 - (d.x - 1.) * .2, .45, .95);
    baixo = d.y;
    vec2 tt = t == 0 ? pintura(v, u, meia, fl, classe, fw) : vec2(0);
    if (t == 0 && classe > 1 && (fl & 16) != 0 && perto > 0.) {
      // retenção e PARE do lado de quem chega
      float lado = u > 0. ? vD.y : vD.x, s = u > 0. ? 1. : -1., util = (fl & 8) != 0 ? meia : meia * .5, cu = (fl & 8) != 0 ? 0. : meia * .5;
      bool vale = (fl & 8) == 0 || u > -99.;
      if ((fl & 8) != 0) { lado = vD.y; s = 1.; }
      if (vale && lado < 9.) {
        tt.x = max(tt.x, risca(lado - 1.25, .2, max(fw.x, .02)) * step(.25, meia - abs(u)));
        if (classe > 2) {
          vec2 q = vec2((u * s - cu) / 2. + .5, (lado - 2.4) / 2.6);
          if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) tt.x = max(tt.x, placa(vec2(q.x, q.y), vec4(0., 0., .25, .25)).a);
        }
      }
    }
    if (t == 8) { // faixa de pedestre
      float z = risca(abs(fract((u + meia) / .95) - .5) * .95, .235, max(fw.y, .012)) * risca(v, 1.7, max(fw.x, .02)) * step(abs(u), meia - .3);
      tt.x = max(tt.x, z);
    }
    if (t == 9) { float z = step(.5, fract((abs(u) + v * .9) / .9)); tt.y = z * step(abs(v), 1.7); a = mix(a, vec3(.03), (1. - z) * .5); }
    float gasta = smoothstep(.2, .75, ruidoV(xz * .7) * .5 + ruidoV(xz * 6.) * .28 + d.y * .35 + (classe < 2 ? .2 : .06));
    tt *= mix(1., gasta, .75);
    a = mix(a, BRANCO * (.8 + .2 * d.x), tt.x * .92);
    a = mix(a, AMARELO * (.8 + .2 * d.x), tt.y * .92);
    m.rug = mix(m.rug, .55, max(tt.x, tt.y));
    m.cor = a;
  } else if (rola) {
    float camada = piso == 1 ? 2. : piso == 2 ? 3. : piso == 5 ? 5. : 4., esc = piso == 1 ? .5 : piso == 2 ? .5 : .25;
    vec4 d = detalhe(xz * esc, camada);
    vec3 a = piso == 1 ? vec3(.215, .205, .19) : piso == 2 ? vec3(.17, .16, .15) : piso == 5 ? vec3(.44, .36, .26) : mix(vec3(.3, .17, .09), macro.rgb * .7, .35);
    a *= .82 + .36 * ruidoV(xz * .13);
    float junta = piso < 3 ? smoothstep(.45, .12, d.y) : 0.;
    a = mix(a * mix(1., d.x, perto * .95), vec3(.13, .1, .065), junta * .5 * perto);
    if (t == 0 && piso < 3) {
      float sj = smoothstep(meia - .7, meia - .05, abs(u)) * ruidoV(xz * .9);
      a = mix(a, vec3(.2, .155, .1), sj * .7);
      a = mix(a, vec3(.05, .07, .025), smoothstep(.62, .8, ruidoV(xz * 2.7) * sj * 1.4) * .8);
    } else if (piso > 2) {
      float tr = exp(-pow((abs(u) - .85) / .3, 2.));
      a *= t == 0 ? 1. + .14 * tr : 1.;
      if (t == 0) a = mix(a, macro.rgb * .6, smoothstep(.62, .95, abs(u) / meia + ruidoV(xz * .8) * .3 - .15));
    }
    if (t == 8 && piso < 3) a = mix(a, BRANCO, risca(abs(fract((u + meia) / .95) - .5) * .95, .235, max(fw.y, .012)) * risca(v, 1.7, .03) * step(abs(u), meia - .3) * .8);
    if (t == 9) a = mix(a, AMARELO, step(.5, fract((abs(u) + v * .9) / .9)) * step(abs(v), .9) * .8);
    m.cor = a;
    m.n = torce(n, d.zw * (piso < 3 ? 1. : .7) * perto);
    m.rug = .88 - .15 * d.y;
    m.oc *= mix(1., .55 + .45 * smoothstep(0., .4, d.y), perto);
    baixo = d.y;
  } else if (t == 2) {
    // cada trecho de calçada tem um dono, cada dono tem um gosto. é assim no Brasil inteiro
    float q = floor(v / 11.), h = acaso(vec2(q, floor(uv.x * 64.) + floor(uv.y * 64.) * 7.)), camada = h < .34 ? 9. : h < .55 ? 10. : h < .75 ? 15. : h < .9 ? 13. : 2.;
    if (lateral) camada = 13.;
    vec4 d = detalhe(deita * (camada == 13. ? .25 : .5), camada);
    vec3 a = mix(vec3(.27, .26, .24), h < .55 ? vec3(.3, .27, .235) : vec3(.22, .2, .185), acaso1(q + 3.)) * (.8 + .35 * ruidoV(xz * .4));
    a *= mix(1., d.x, perto);
    if (meia > 1.9 && !lateral) { // piso tátil
      float f = risca(u - .95, .125, max(fw.y, .01));
      vec2 b = fract(vec2(v, u) / .0625) - .5;
      a = mix(a, vec3(.5, .3, .05) * (.8 + .3 * smoothstep(.3, .2, length(b)) * smoothstep(20., 8., dist)), f * step(.35, acaso1(q * .37 + 9.)) * .85);
    }
    a = mix(a, macro.rgb * .6, smoothstep(.55, .95, ruidoV(xz * .8) * .7 + u / meia * .3) * .4);
    m.cor = a;
    m.n = torce(n, d.zw * .7 * perto);
    m.rug = .82;
    baixo = d.y;
  } else if (t == 3) {
    float h = acaso(floor(uv * 32.));
    vec3 a = vec3(.27, .262, .245) * (.75 + .4 * ruidoV(vec2(v * 1.7, u * 9.)));
    a = mix(a, h > .72 ? BRANCO * .9 : a, smoothstep(.25, .6, ruidoV(xz * 1.4)) * .8);
    a *= 1. - .35 * smoothstep(.04, 0., abs(fract(v) - .5) * .5) * perto;
    a = mix(a, vec3(.12, .095, .07), smoothstep(.1, .0, u) * .6);
    m.cor = a;
    plano = .7;
  } else if (t == 4) {
    vec4 d = detalhe(xz * .25, 4.);
    float g = smoothstep(.15, .9, u / max(meia, .5) + (ruidoV(xz * .9) - .5) * .7);
    m.cor = mix(vec3(.2, .165, .125) * d.x, macro.rgb * .62 * mix(1., detalhe(xz * .5, 6.).x, perto), g);
    m.n = torce(n, d.zw * .8 * perto);
    m.rug = .93;
    baixo = d.y;
  } else if (t == 5) {
    vec4 d = detalhe(xz * .5, 6.);
    m.cor = mix(vec3(.075, .105, .032), macro.rgb * .55, .4) * mix(1., d.x, perto) * (.8 + .4 * ruidoV(xz * .3));
    m.n = torce(n, d.zw * perto);
    m.oc *= .75 + .25 * d.y;
    m.rug = .95;
    plano = .3;
  } else {
    vec4 d = detalhe(deita * .25, 13.);
    m.cor = vec3(.26, .25, .235) * mix(1., d.x, .8 * perto + .2) * (.75 + .4 * ruidoV(vec2(v * .4, u * 1.3)));
    m.n = normalize(n + vec3(d.z, 0, d.w) * .35 * perto);
    m.rug = .85;
    plano = n.y > .5 ? 1. : .3;
    if (t == 7 && n.y < -.3) m.oc *= .4;
  }
  molhar(m, xz, poros, baixo, plano * smoothstep(.75, .95, n.y + (plano < 1. ? .3 : 0.)));
  float sol = sombraMapa(vP, n) * sombraNuvem(vP);
  vec3 c = acender(m, vP, sol, poste) + claraoPoste(m, poste);
  cor = vec4(neblina(c, vP), 0.);
}
#endif
// RNCWEB
