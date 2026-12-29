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
#incluir relva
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
// sorteio de buraco. é a msm conta inteira do buraco.js, então a roda cai exatamente onde o olho viu
uint mexe(uint n) { n = n * 747796405u + 2891336453u; n = ((n >> ((n >> 28u) + 4u)) ^ n) * 277803737u; return (n >> 22u) ^ n; }
float cratera(vec2 p, float raio) { return smoothstep(1., .72, length(p / vec2(raio * 1.3, raio)) + (ruidoV(p * 9. + raio * 40.) - .5) * .2); }
// barro da rua de chão. perto do mar ele é metade areia
vec3 barro(vec2 xz, vec3 foto, bool areia) {
  return (areia ? vec3(.44, .36, .26) : mix(mix(vec3(.3, .17, .09), vec3(.35, .292, .212), smoothstep(9., 3., vP.y + uAltCam) * (.45 + .5 * ruidoV(xz * .021 + 5.))), foto * .7, .3)) * (.82 + .36 * ruidoV(xz * .13));
}
// quanto de capim tem a `b` metros da beira (negativo = já saiu da estrada). fita e acostamento usam a mesma conta, por isso não aparece emenda
float mato(float b, vec2 xz, float perto) { return smoothstep(.75, -.05, b + ((ruidoV(xz * .55) - .5) * 1.3 + (ruidoV(xz * 2.9) - .5) * .7) * mix(.6, 1., perto)); }
vec3 verdura(vec3 foto, vec2 xz, vec2 uv, float perto) {
  int k = int(textureLod(tPiso, uv, 0.).r * 255. + .5);
  return relva(foto, xz, k < 2 || k == 6 || k == 7 || k == 10 ? 8 : k) * .9 * mix(1., detalhe(xz * .5, 6.).x, perto);
}
// portão de garagem de cada lote. calçada e meio-fio fazem a msm conta, então a guia amarela cai na frente do rastro de pneu
float garagem(float v, float sem, out float q, out float g) {
  q = floor(v / 11.);
  g = v - (q + .5) * 11. - 5. * (acaso(vec2(q, sem + 7.)) - .5);
  return step(.45, acaso(vec2(q + 3., sem))) * step(abs(g), 1.5);
}
vec4 placa(vec2 uv, vec4 r) { return textureGrad(tPlacas, r.xy + clamp(uv, 0., 1.) * r.zw, dFdx(uv) * r.zw, dFdy(uv) * r.zw); }
void main() {
  int t = vT.x, piso = vT.y & 7, fl = vT.z, classe = vT.w & 7;
  float v = vF.x, u = vF.y, meia = vF.z, dist = length(vP), perto = smoothstep(150., 35., dist);
  vec2 xz = vP.xz + uAtlas.xy, uv = xz * uAtlas.z, fw = vec2(fwidth(v), fwidth(u));
  vec4 macro = texture(tCor, uv);
  vec3 foto = macro.rgb;
  macro.rgb = mix(macro.rgb, dot(macro.rgb, vec3(.3, .55, .15)) * vec3(1.05, 1.08, .55), .5);
  vec3 n = normalize(vN);
  vec2 pele = textureLod(tLuz, uv, 0.).rg;
  // em cima da ponte a foto aérea é mar. sem isso o asfalto fica verde-água e com areia de praia a 60 m de altura
  if ((fl & 64) != 0) { macro = vec4(.13, .128, .122, 1.); pele.g = 0.; }
  Material m;
  m.n = n; m.oc = mix(macro.a, 1., .15); m.f0 = .04; m.rug = .8; m.espelha = 0.;
  float baixo = .5, poros = .85, plano = 1.;
  // parede da calçada: textura em pé, senão vira aquele risco esticado horroroso
  float deitado = abs(normalize(cross(dFdx(vP), dFdy(vP))).y);
  bool lateral = deitado < .45;
  vec2 deita = lateral ? vec2(v, vP.y + uAltCam) : xz;
  bool rola = t == 0 || t == 1 || t == 8 || t == 9;
  // beirada sem meio-fio é emenda de asfalto com asfalto: nada de sarjeta, areia ou barro ali
  float guia = (vT.w & (u > 0. ? 16 : 8)) != 0 ? 0. : 1.;
  // chegando no cruzamento a sarjeta e o abaulado vão sumindo. cortados na régua viravam emenda de papel de parede
  float boca = smoothstep(.5, 7., min(vD.x, vD.y));
  float areia = 0., poste = pele.r * 1.7;
  vec3 volta = vec3(0);
  float furo = 1.; // sombra que a beirada do buraco joga dentro dele
  if (rola && piso < 1) {
    // asfalto: massa nova, massa velha, remendo, trilha de pneu, piche na trinca e óleo no meio da faixa
    float velho = smoothstep(.3, .7, ruidoV(xz * .021) + (classe < 2 ? -.2 : .12)), bl = smoothstep(.42, .58, ruidoV(xz * .35));
    vec4 d = miolo(xz * .5, 0.);
#ifndef SOMBRA_LEVE
    vec4 e = miolo(mat2(.8, .6, -.6, .8) * xz * .43, 1.);
    e.zw = mat2(.8, -.6, .6, .8) * e.zw;
    d = mix(d, e, velho * bl);
    // câmera baixa: a foto estica e a pedrinha derrete. entra um segundo grão, quatro vezes mais miúdo
    float mip = 9. + log2(max(length(dFdx(xz)), length(dFdy(xz))) * 2.1 + 1e-7), mio = smoothstep(2.6, .6, mip);
    if (mio > 0.) {
      vec4 g = miolo(mat2(.6, .8, -.8, .6) * xz * 2.1, 0., max(mip - .4, 0.));
      g.zw = mat2(.6, -.8, .8, .6) * g.zw;
      d.x *= mix(1., g.x, mio * .75);
      d.zw += g.zw * mio * .5;
    }
#endif
    float base = mix(.066, .118, velho) * (.92 + .16 * ruidoV(xz * .09)), liso = 0., piche = 0.;
    vec3 a = mix(vec3(.97, 1., 1.03), vec3(1.04, 1., .93), velho) * base;
    // no cruzamento o pneu passa pra todo lado: escurece por igual, com borrão de borracha onde se espera o sinal.
    // a rua vai pegando essa cara nos últimos metros. trocar de asfalto na régua denunciava a emenda da malha
    float junto = t == 1 ? 1. : t == 0 ? smoothstep(6.5, .3, min(vD.x, vD.y) - 2.5 * ruidoV(xz * .8)) : 0.;
    vec3 geral = junto > 0. ? a * (.8 + .16 * ruidoV(xz * .55 + 3.)) * (1. - .16 * smoothstep(.55, .8, ruidoV(xz * .19 + 31.))) : a;
    if (t != 1) {
      float nf = max(float(fl & 7), 1.), util = meia * 2. / nf, k = floor((u + meia) / util), q = (u + meia) / util - k - .5, larga = min(util * .25, .82);
      float trilha = exp(-pow((abs(q) * util - larga) / .3, 2.)), risco = ruidoV(vec2(v * .06, u * 3.1)) * .6 + ruidoV(vec2(v * .21, u * 8.)) * .4;
      // roda de carro lustra a massa velha e emborracha a nova. o cárter pinga no meio
      a *= 1. + (.2 * velho - .1) * trilha - .3 * exp(-pow(q * util / .32, 2.)) * smoothstep(.3, .75, risco);
      a *= .93 + .14 * risco;
      liso = trilha;
      float cruz = smoothstep(26., 5., min(vD.x, vD.y));
      a *= 1. - .34 * cruz * trilha * smoothstep(.25, .7, risco);
      a = mix(a, geral, junto);
      liso = mix(liso, .3, junto);
#ifndef SOMBRA_LEVE
      if (perto > 0.) {
        // freada antiga: cada 37 m tem um susto guardado
        float fk = floor(v / 37.), fh = acaso1(fk * 3.1 + float(classe) + 2.), fv = v - fk * 37. - 5., fc = 6. + 14. * fract(fh * 17.);
        if (fh > .7) a *= 1. - .5 * perto * smoothstep(.1, .05, abs(abs(u - (floor(fract(fh * 7.) * nf) + .5) * util + meia - fv * .03 * (fract(fh * 31.) - .5)) - .72)) * smoothstep(0., .8, fv) * smoothstep(fc, fc * .4, fv) * (.6 + .4 * d.x);
        // minhoca de piche: emenda de faixa e trinca atravessada que o DER selou
        float lk = floor(v / 9.5), lh = acaso1(lk * 1.7 + float(classe)), aa = max(fw.x, fw.y);
        float atrav = abs(v - (lk + .5) * 9.5 - (ruidoV(vec2(u * .8, lk * 5.)) - .5) * 2.2 - (ruidoV(vec2(u * 3.7, lk)) - .5) * .3) + step(velho * .5, lh) * 9.;
        float mao = u > 0. ? 31. : 7.;
        float emenda = abs(abs(u) - (nf > 1.5 ? meia - util : 0.) - .24 - (ruidoV(vec2(v * .17, mao)) - .5) * .22 - (ruidoV(vec2(v * 1.3, mao + 3.)) - .5) * .07 - (ruidoV(vec2(v * 6., mao)) - .5) * .035) + step(ruidoV(vec2(v * .037, mao + 4.)) + velho * .15, .6) * 9.;
        float gordo = .012 + .03 * ruidoV(xz * 3.1);
        piche = smoothstep(gordo + aa, gordo * .4, min(atrav, emenda)) * min(.05 / max(aa, .05), 1.) * smoothstep(.12, .3, ruidoV(xz * 1.7 + 8.));
      }
#endif
      vec2 cel = vec2(floor(v / 23.), floor(u / 2.3)), h = acaso2(cel + float(classe) * 3.7);
      if (h.x > .87 && perto > 0.) {
        vec2 q2 = abs(vec2(fract(v / 23.) * 23. - 4. - h.y * 12., fract(u / 2.3) * 2.3 - 1.15)), c2 = vec2(1. + h.y * 2.5, .5 + h.y * .5);
        float s = max(q2.x - c2.x, q2.y - c2.y) + (ruidoV(xz * 5.) - .5) * .06, dentro = smoothstep(.02, -.02, s);
        a = mix(a, a * (h.y > .5 ? .62 : 1.22), dentro * perto);
        piche = max(piche * (1. - dentro), smoothstep(.05, .015, abs(s)) * perto);
        velho *= 1. - dentro;
      }
      // sarjeta de concreto e a sujeirinha que junta nela
      if ((fl & 16) != 0 && (fl & 64) == 0 && classe > 0) {
        float sj = guia * boca * smoothstep(meia - .34, meia - .3, abs(u));
        a = mix(a, vec3(.2, .195, .18) * (.85 + .3 * ruidoV(xz * 2.)), sj * .85);
        a = mix(a, vec3(.17, .13, .085), guia * boca * smoothstep(meia - .55, meia - .02, abs(u)) * ruidoV(xz * 1.3) * .7);
        vec2 c3 = vec2(fract(v / 41.) * 41. - 20. + 9. * (acaso1(floor(v / 41.)) - .5), u - meia * .3);
        float r = length(c3), tampa = smoothstep(.33, .31, r) * perto;
        a = mix(a, vec3(.055, .05, .046) * (.8 + .5 * step(.5, fract((c3.x + c3.y) * 9.))), tampa);
        a *= 1. - .5 * smoothstep(.03, 0., abs(r - .34)) * perto;
        piche *= 1. - max(sj, tampa);
      } else a = mix(a, macro.rgb * .5, guia * smoothstep(meia - .5, meia, abs(u)) * ruidoV(xz * 1.9) * .6);
      areia = pele.g * mix(.16 * (1. - .7 * trilha), 1.1, guia * boca * smoothstep(meia - 1.5, meia - .05, abs(u)));
    } else {
      a = geral;
      liso = .3;
      areia = pele.g * .16;
    }
#ifndef SOMBRA_LEVE
    // trinca de bloco: placa de 3 ou 4 metros, fina, que a prefeitura às vezes lembra de selar
    if (perto > 0.) {
      float b = racha(xz * .27 + .05 * vec2(ruidoV(xz * 1.9), ruidoV(xz * 1.9 + 7.)) + .012 * vec2(ruidoV(xz * 11.), ruidoV(xz * 11. + 5.))), aa = max(fwidth(b), .001), onde = smoothstep(.5, .68, ruidoV(xz * .043 + 13.) + .1 * junto) * smoothstep(.3, .45, ruidoV(xz * .8 + 3.)), f = smoothstep(.0045 + aa, .0015, b) * min(.004 / aa + .25, 1.) * onde * perto;
      a *= 1. - .62 * f;
      d.zw *= 1. - f;
    }
    float cansou = smoothstep(.6, .74, ruidoV(xz * .05 + 40.)) * velho * smoothstep(60., 25., dist);
    if (cansou > .01) {
      // couro de jacaré nasce embaixo da roda, em caquinho de palmo, e some pra fora da trilha
      vec2 w = xz + .09 * vec2(ruidoV(xz * 4.3), ruidoV(xz * 4.3 + 9.)) + .02 * vec2(ruidoV(xz * 19.), ruidoV(xz * 19. + 3.));
      float r = min(racha(w * 6.3), racha(w * 11.7) + .07 + .12 * ruidoV(xz * .9)), f = smoothstep(.055, .012, r) * cansou * smoothstep(.12, .6, liso + ruidoV(xz * .6) - .35);
      a *= 1. - .55 * f;
      d.g *= 1. - .6 * f;
    }
#endif
    // o mar de rolo e o remendo de fábrica: mancha larga, fraquinha, esticada no sentido da pista
    a *= .93 + .14 * (junto >= 1. ? ruidoV(xz * .23) : mix(ruidoV(vec2(v * .11, u * .7)), ruidoV(xz * .23), junto));
    a *= mix(1., d.x, perto * .95);
    m.n = torce(n, d.zw * .85 * perto * (1. - piche));
    m.rug = clamp(mix(.84, .74, velho) - .15 * liso - (d.x - 1.) * .3, .42, .95);
    a = mix(a, vec3(.021, .021, .022), piche * .88);
    m.rug = mix(m.rug, .58, piche);
    baixo = d.y;
    // a pista é abaulada: a água corre pra sarjeta e o que sobra dorme na trilha do pneu
    if (t == 0) baixo += boca * (((fl & 8) != 0 ? .1 : .5 * smoothstep(meia * .5, 0., abs(u))) - 1.3 * smoothstep(meia - 1.1, meia - .15, abs(u)) - .35 * liso);
    vec2 tt = t == 0 ? pintura(v, u, meia, fl, classe, fw) : vec2(0);
    // onde a pista afunila o u espreme e a faixa vira cunha de sinalização de aeroporto. um metro de rua tem que valer um metro de tinta
    vec2 a1 = dFdx(vP.xz), a2 = dFdy(vP.xz), au = vec2(dFdx(u), dFdy(u));
    float vale1 = length(vec2(au.x * a2.y - au.y * a1.y, au.y * a1.x - au.x * a2.x)) / max(abs(a1.x * a2.y - a1.y * a2.x), 1e-7);
    tt *= smoothstep(.55, .75, vale1) * smoothstep(1.9, 1.5, vale1);
    if (t == 0 && classe > 1 && (fl & 16) != 0 && perto > 0.) {
      // divisória morre na retenção. passava reto por ela e virava uma cruz no chão
      float fa = (vT.y & 32) != 0 && (fl & 8) == 0 ? vD.x - ((vT.w & 32) != 0 ? 5.4 : 0.) : 99., fb = (vT.y & 64) != 0 ? vD.y - ((vT.w & 64) != 0 ? 5.4 : 0.) : 99.;
      tt *= smoothstep(1.3, 1.36, min(fa, fb));
      // retenção e PARE do lado de quem chega
      float lado = u > 0. ? vD.y : vD.x, s = u > 0. ? 1. : -1., util = (fl & 8) != 0 ? meia : meia * .5, cu = (fl & 8) != 0 ? 0. : meia * .5;
      bool vale = (fl & 8) == 0 || u > -99.;
      if ((fl & 8) != 0) { lado = vD.y; s = 1.; }
      if ((vT.w & (s > 0. ? 64 : 32)) != 0) lado -= 5.4; // para antes da faixa, não em cima do pedestre
      if (vale && lado < 9. && (vT.y & (s > 0. ? 64 : 32)) != 0) {
        tt.x = max(tt.x, risca(lado - 1.25, .2, max(fw.x, .02)) * step(.25, meia - abs(u)));
        if (classe > 2 && (vT.y & (s > 0. ? 16 : 8)) != 0) {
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
    if (t == 0 && perto > 0. && classe < 6 && (fl & 64) == 0) {
      float bk = floor(v / 9.);
      uint bn = mexe(uint(bk) * 7u + uint(classe));
      if (float(bn & 65535u) / 65536. <= (classe < 1 ? .002 : classe < 2 ? .004 : classe < 3 ? .008 : classe < 4 ? .016 : classe < 5 ? .022 : .03) * ((vT.w & 128) != 0 ? 3.2 : .45)) {
        bn = mexe(bn);
        vec4 h = vec4(bn & 255u, (bn >> 8u) & 255u, (bn >> 16u) & 255u, bn >> 24u) / 255.;
        float nf = max(float(fl & 7), 1.), util = meia * 2. / nf, f = h.x * .999 * nf, raio = .2 + .3 * h.z, prof = .03 + .05 * h.w;
        vec2 q = vec2(v - (bk + .25 + .5 * h.y) * 9., u + meia - (floor(f) + .5) * util - (fract(f) < .5 ? -1. : 1.) * min(util * .25, .82));
        float borda = length(q / vec2(raio * 1.3, raio));
        if (borda < 2.2 && vD.x - q.x > 3. && vD.y + q.x > 3.) {
          vec2 av = vec2(dFdx(v), dFdy(v)), tv = normalize(vec2(av.x * a2.y - av.y * a1.y, av.y * a1.x - av.x * a2.x) * sign(a1.x * a2.y - a1.y * a2.x)), tu = vec2(-tv.y, tv.x);
          // o olho enxerga a parede de lá, não a de cá: anda com o raio até bater no fundo
          vec2 e = vP.xz / max(-vP.y, .1);
          e = vec2(dot(e, tv), dot(e, tu)) * prof;
          float z = cratera(q, raio);
#ifndef SOMBRA_LEVE
          float ant = 0., fz = z;
          z = 1.;
          for (int i = 1; i < 9; i++) {
            float t = float(i) / 8., c = cratera(q + e * t, raio);
            if (c <= t) { float d0 = fz - ant, d1 = t - c; z = mix(ant, t, d0 / max(d0 + d1, 1e-4)); break; }
            ant = t; fz = c;
          }
#endif
          vec2 p = q + e * z, w = xz + (p.x - q.x) * tv + (p.y - q.y) * tu, k = vec2(.03, 0);
          vec2 cai = vec2(cratera(p + k.xy, raio) - z, cratera(p + k.yx, raio) - z) * prof / k.x;
          vec4 br = detalhe(w * .5, 4.), brt = detalhe(w * 1.7, 4.);
          vec2 g1 = xz * 19., g2 = xz * 41. + 7., c1 = acaso2(floor(g1)), c2 = acaso2(floor(g2));
          float dentro = smoothstep(.1, .45, z), some = smoothstep(2.1, .9, borda);
          float pedra = max(smoothstep(.06, 0., length(fract(g1) - .3 - .4 * c1.yx) - .1 - .22 * c1.x) * step(c1.y, some * some * .5), smoothstep(.1, 0., length(fract(g2) - .3 - .4 * c2.yx) - .08 - .24 * c2.x) * step(c2.y, some * .65)) * (1. - dentro);
          // massa quebrada na beira, brita suja no fundo, farelo espalhado em volta
          a *= 1. - .45 * smoothstep(1.35, 1., borda + (ruidoV(xz * 13.) - .5) * .5) * (1. - dentro);
          a = mix(a, vec3(.043, .042, .041) * (.6 + .8 * brt.x), dentro); // a massa preta quebrada na parede, a base de brita só lá embaixo
          a = mix(a, mix(vec3(.088, .08, .069), vec3(.122, .104, .08), ruidoV(w * 6.)) * mix(1., br.x * brt.x, .75), smoothstep(.72, .94, z + (ruidoV(w * 17.) - .5) * .25));
          a = mix(a, mix(vec3(.1), vec3(.19, .18, .165), c1.y + c2.x * .5), pedra * .85);
          a = mix(a, vec3(.13, .098, .064), z * min(uPoca * 2., 1.) * .8); // caldinho de barro
          vec2 s = vec2(dot(uSol.xz, tv), dot(uSol.xz, tu)) * prof * z / max(uSol.y, .08);
          furo = 1. - smoothstep(0., .22, max(max(z * .8 - cratera(p + s * .2, raio), z * .5 - cratera(p + s * .5, raio)), z * .2 - cratera(p + s * .8, raio)));
          m.n = normalize(vec3(0, 1, 0) + vec3(cai.x * tv.x + cai.y * tu.x, 0, cai.x * tv.y + cai.y * tu.y) + vec3(brt.z, 0, brt.w) * .6 * dentro);
          m.oc *= 1. - .45 * z;
          m.rug = mix(m.rug, .95, dentro);
          baixo -= 3. * z;
          areia *= 1. - dentro;
        }
      }
    }
    m.cor = a;
  } else if (rola) {
    float camada = piso == 1 ? 2. : piso == 2 ? 3. : piso == 5 ? 5. : 4., esc = piso == 1 ? .5 : piso == 2 ? .5 : .25;
    vec4 d = detalhe(xz * esc, camada);
    vec3 a = piso > 2 ? barro(xz, macro.rgb, piso == 5) : (piso == 1 ? vec3(.215, .205, .19) : vec3(.17, .16, .15)) * (.82 + .36 * ruidoV(xz * .13));
    float junta = piso < 3 ? smoothstep(.45, .12, d.y) : 0.;
    a = mix(a * mix(1., d.x, perto * .95), vec3(.13, .1, .065), junta * .5 * perto);
    if (t == 0 && piso < 3) {
      float sj = smoothstep(meia - .7, meia - .05, abs(u)) * ruidoV(xz * .9);
      a = mix(a, vec3(.2, .155, .1), sj * .7);
      a = mix(a, vec3(.05, .07, .025), smoothstep(.62, .8, ruidoV(xz * 2.7) * sj * 1.4) * .8);
    } else if (piso > 2) {
      // dois trilhos de pneu por mão, tortos, socados e mais claros. a brita que o pneu cospe fica no meio e na beira
      float torto = (ruidoV(vec2(v * .06, 3.)) - .5) * .7, tr = t == 0 ? exp(-pow((abs(abs(u + torto) - (meia > 2.6 ? meia * .48 : 0.)) - .76) / .27, 2.)) * (.55 + .45 * ruidoV(vec2(v * .13, sign(u) + 4.))) : 0.;
      tr *= smoothstep(0., 4., min(vD.x, vD.y));
      a = mix(a, a * (1.22 - .1 * d.x), tr);
      d.zw *= 1. - .7 * tr;
      d.y *= 1. - .5 * tr;
      // a estrada acaba onde o mato deixa. linha reta aqui era faixa de campo de futebol
      if (t == 0) {
        float verde = mato(meia - abs(u), xz, perto), meio = classe > 3 && meia < 2.9 ? smoothstep(.34, .06, abs(u + torto)) * smoothstep(.42, .62, ruidoV(xz * vec2(.45)) * .6 + ruidoV(xz * 2.3) * .4) * .8 : 0.;
        verde = max(verde, meio);
        a = mix(a, verdura(foto, xz, uv, perto), verde);
        d.zw *= 1. - .4 * verde;
      }
    }
    if (t == 8 && piso < 3) a = mix(a, BRANCO, risca(abs(fract((u + meia) / .95) - .5) * .95, .235, max(fw.y, .012)) * risca(v, 1.7, .03) * step(abs(u), meia - .3) * .8);
    if (t == 9) a = mix(a, AMARELO, step(.5, fract((abs(u) + v * .9) / .9)) * step(abs(v), .9) * .8);
    m.cor = a;
    m.n = torce(n, d.zw * (piso < 3 ? 1. : .7) * perto);
    m.rug = .88 - .15 * d.y;
    m.oc *= mix(1., .55 + .45 * smoothstep(0., .4, d.y), perto);
    baixo = d.y;
  } else if (t == 2) {
    // cada trecho de calçada tem um dono, cada dono tem um gosto. é assim no Brasil inteiro. na avenida quem faz é a prefeitura, aí sai tudo igual
    float q, g, sem = floor(vD.x + .5), nobre = classe < 2 ? 1. : 0., portao = garagem(v, sem, q, g), h = nobre > .5 ? .5 : acaso(vec2(q, sem));
    float verde = nobre < .5 && h > .8 && meia > 1. ? 1. : 0., terra = step(.93, h) * verde, camada = nobre > .5 ? 15. : h < .3 || verde > 0. ? 13. : h < .47 ? 10. : h < .6 ? 9. : h < .72 ? 15. : 2.;
    if (lateral) camada = 13.;
    vec4 d = detalhe(deita * (camada == 13. ? .25 : .5), camada);
    float tom = acaso1(q + sem);
    vec3 a = mix(vec3(.27, .26, .24), h < .6 ? vec3(.3, .27, .235) : vec3(.22, .2, .185), tom) * (.8 + .35 * ruidoV(xz * .4));
    if (camada == 10. && nobre < .5) a = mix(a, tom < .4 ? vec3(.3, .16, .1) : tom < .7 ? vec3(.34, .28, .19) : vec3(.19, .2, .2), .6); // caco de cerâmica, ladrilho de sobra da obra
    a *= mix(1., d.x, perto);
    vec2 torto = d.zw;
    if (!lateral && camada == 13. && perto > 0.) { // cimento desempenado: junta a cada metro e meio, e a emenda com o vizinho nunca bate
      float junta = max(risca(abs(fract(v / 1.55) - .5) * 1.55 - .775, .009, max(fw.x, .004)), risca(v - q * 11., .02, max(fw.x, .006)));
      a *= 1. - .5 * junta * smoothstep(60., 20., dist);
    }
    if (verde > 0. && !lateral) {
      // passeio com grama: só a trilha de cimento no meio. e tem dono que nem cimento pôs
      vec4 cap = detalhe(xz * .5, terra > .5 ? 4. : 6.);
      float trilha = terra > .5 ? 0. : max(risca(u - meia * .56, min(.5, meia * .3), max(fw.y, .015) + .03 * ruidoV(xz * 7.)), portao), tufo = smoothstep(.5, .68, ruidoV(xz * .9) * .6 + ruidoV(xz * 3.1) * .4);
      vec3 chao = mix(mix(verdura(foto, xz, uv, perto), vec3(.24, .19, .135) * mix(1., cap.x, perto), terra > .5 ? 1. - tufo : .55 * tufo * smoothstep(.9, .5, abs(u - meia * .5) / meia)), vec3(.2, .17, .13), .1);
      a = mix(chao, a, trilha);
      torto = mix(cap.zw, torto, trilha);
    }
    if (nobre > .5 && meia > 1.9 && !lateral) { // piso tátil
      float f = risca(u - .95, .125, max(fw.y, .01));
      vec2 b = fract(vec2(v, u) / .0625) - .5;
      a = mix(a, vec3(.46, .28, .06) * (.8 + .3 * smoothstep(.3, .2, length(b)) * smoothstep(20., 8., dist)), f * .85);
    }
    a = mix(a, macro.rgb * .6, smoothstep(.55, .95, ruidoV(xz * .8) * .7 + u / meia * .3) * .4);
    if (!lateral && perto > 0.) {
      vec2 c = xz * 1.4, gc = floor(c), gh = acaso2(gc + 3.);
      a *= 1. - .45 * smoothstep(.055, .03, length(c - gc - .15 - .7 * gh)) * step(.72, gh.x) * smoothstep(40., 12., dist) * (1. - verde); // chiclete. todo mundo já pisou
      a *= 1. - .16 * smoothstep(.5, .8, ruidoV(xz * .27 + 5.));
      if (nobre < .5) {
        a *= 1. - portao * .3 * exp(-pow((abs(g) - .72) / .13, 2.)) * smoothstep(.25, .7, ruidoV(vec2(u * .7, v * 6.))); // roda entrando na garagem todo santo dia
        // tampa do hidrômetro, encostada no muro
        vec2 cx = vec2(v - q * 11. - 1.2 - 2. * tom, u - meia + .42);
        float tampa = risca(cx.x, .22, max(fw.x, .01)) * risca(cx.y, .15, max(fw.y, .01)) * step(.35, tom) * step(1.2, meia), aro = tampa - risca(cx.x, .2, max(fw.x, .01)) * risca(cx.y, .13, max(fw.y, .01)) * tampa;
        a = mix(a, vec3(.085, .088, .092) * (.8 + .4 * step(.5, fract((cx.x + cx.y) * 26.))), tampa) * (1. - .6 * aro);
      }
    }
    if (!lateral) areia = pele.g * 1.05;
    m.cor = a;
    m.n = torce(n, torto * .7 * perto);
    m.rug = mix(.82, .93, verde);
    baixo = d.y;
  } else if (t == 3) {
    float h = acaso(floor(uv * 32.)), q, g, portao = garagem(v, floor(vD.x + .5), q, g), s = acaso1(floor(v + .5) * 1.37 + vD.x * 3.1), quina = smoothstep(.1, .15, u);
    // peça de um metro, cada uma de um tom. a luz alisada de quina a quina fazia disso um cano cinza
    vec4 d = detalhe(vec2(v, u * 1.3 + s) * .7, 13.);
    vec3 a = vec3(.27, .262, .245) * mix(1., d.x, perto * .85) * (.84 + .3 * s) * (.75 + .4 * ruidoV(vec2(v * 1.7, u * 9.)));
    n = normalize(mix(normalize(vec3(n.x, .05, n.z) + 1e-4), n, quina));
    float tinta = smoothstep(.25, .6, ruidoV(xz * 1.4)) * .8 * smoothstep(.15, .45, ruidoV(vec2(v * 6., u * 23.)) + .25 * d.y);
    a = mix(a, h > .72 ? BRANCO * .9 : a, tinta);
    // guia amarela na frente do portão. não vale nada na lei, mas ninguém estaciona
    if (classe > 3) a = mix(a, AMARELO * .85, portao * step(.62, acaso1(q * 3.1 + vD.x)) * min(tinta * 1.3, 1.));
    // rejunte aberto, quina comida, borracha de roda encostada e o encardido que a enxurrada deixa no pé
    float vao = abs(fract(v) - .5), lasca = smoothstep(.62, .8, ruidoV(vec2(v * 5.3, 3.)) * .7 + ruidoV(vec2(v * 19., u * 30.)) * .3) * smoothstep(.055, .0, abs(u - .125));
    a *= 1. - .62 * smoothstep(.012 + fw.x, .002, vao) * min(.02 / max(fw.x, .001), 1.);
    a = mix(a, vec3(.2, .18, .15) * d.x, lasca * perto * .7);
    a *= 1. - .5 * smoothstep(.5, .85, ruidoV(vec2(v * .5, 9.)) * .6 + ruidoV(vec2(v * 2.7, u * 34.)) * .4) * smoothstep(.02, .06, u) * smoothstep(.13, .08, u);
    a = mix(a, vec3(.1, .08, .058), smoothstep(.075, .0, u) * (.55 + .3 * ruidoV(xz * 3.1)));
    m.oc *= mix(.5, 1., smoothstep(.0, .11, u));
    m.n = normalize(n + vec3(d.z, d.w, -d.z) * .3 * perto);
    m.rug = .9;
    m.cor = a;
    areia = pele.g * .8 * smoothstep(.3, .05, u);
    plano = .7;
  } else if (t == 4) {
    // cascalho e barro perto do asfalto, capim dali pra fora. no barranco é tudo mato, e a textura fica em pé junto com ele
    vec2 w = deitado < .7 ? vec2(v, vP.y + uAltCam) : xz;
    vec4 d = detalhe(w * .25, 4.), f = detalhe(w * .5, 6.);
    float g = max((fl & 1) != 0 ? mato(-u, xz, perto) : smoothstep(.15, .9, u / max(meia, .5) + (ruidoV(xz * .9) - .5) * .7), smoothstep(.94, .84, deitado));
    m.cor = mix((fl & 1) != 0 ? barro(xz, macro.rgb, false) * mix(1., d.x, perto * .95) : vec3(.2, .165, .125) * d.x, verdura(foto, xz, uv, perto), g);
    m.n = torce(n, mix(d.zw, f.zw, g) * .8 * perto);
    areia = pele.g * .8 * g;
    m.rug = .93;
    baixo = d.y;
  } else if (t == 5) {
    vec4 d = detalhe(xz * .5, 6.), d2 = detalhe(mat2(.8, .6, -.6, .8) * xz * .19, 6.);
    float seca = smoothstep(.35, .75, ruidoV(xz * .23) * .6 + ruidoV(xz * 1.1) * .4), longe = smoothstep(12., 60., dist), pelada = smoothstep(.66 - .1 * longe, .74 + .14 * longe, ruidoV(xz * .6 + 20.) * .7 + ruidoV(xz * 4.) * .3 + pele.g * .16 - d.g * .1);
    vec3 a = mix(vec3(.071, .1, .031), vec3(.16, .148, .066), seca * mix(.8, .55, longe)) * mix(1., d.x * d2.x, perto);
    a = mix(a, vec3(.2, .155, .105) * mix(1., detalhe(xz * .25, 4.).x, perto), pelada);
    m.cor = a * (.8 + .4 * ruidoV(xz * .3));
    m.n = torce(n, (d.zw + d2.zw * .6) * perto * (1.3 - pelada * .7));
    m.oc *= mix(1., .55 + .45 * d.y, perto * (1. - pelada));
    m.rug = .95;
    baixo = d.y;
    plano = .3;
  } else if (t == 10) {
    // aço galvanizado na maresia: zinco fosco em floco, ferrugem que escorre do parafuso e da emenda
    float vao = floor(v / 4.), h = acaso1(vao * 1.7 + floor(uv.x * 32.) + floor(uv.y * 32.) * 5.), junto = abs(v - (vao + step(2., v - vao * 4.)) * 4.);
    if (piso == 1) n = normalize(n + vec3(0, 1.5 * sin(u * 12.566), 0));
    else if (piso == 2) n = normalize(n + vec3(0, 1.8 * (.5 - u), 0));
    float floco = ruidoV(vec2(v * 9., (vP.y + uAltCam) * 26.)), escorre = ruidoV(vec2(v * 5., (vP.y + uAltCam) * .8 + h * 9.)), fer = smoothstep(.52, .8, escorre * .6 + h * .38 + .3 * smoothstep(.5, .05, junto) + (piso == 1 ? .1 * smoothstep(.6, 1., u) : .06)) * (.35 + .65 * pele.g + .3 * h);
    m.cor = mix(vec3(.215, .222, .23) * (.78 + .3 * floco) * (.85 + .25 * h), vec3(.13, .062, .03) * (.6 + .8 * floco), min(fer * .85, .85));
    m.f0 = mix(.34, .05, fer);
    m.rug = mix(.42 + .12 * floco, .9, fer);
    m.n = n;
    m.cor *= 1. - .5 * smoothstep(.035, .012, abs(junto - .16)) * perto;
    plano = 0.;
  } else if (t == 11) {
    m.cor = piso == 1 ? vec3(.7, .5, .04) : vec3(.72);
    m.rug = .35;
    volta = m.cor * farol(vP, -normalize(vP), vec3(9.));
    plano = 0.;
  } else {
    vec4 d = detalhe(deita * .25, 13.);
    m.cor = vec3(.26, .25, .235) * mix(1., d.x, .8 * perto + .2) * (.75 + .4 * ruidoV(vec2(v * .4, u * 1.3)));
    m.n = normalize(n + vec3(d.z, 0, d.w) * .35 * perto);
    m.rug = .85;
    plano = n.y > .5 ? 1. : .3;
    if (lateral) { // água de chuva desce pelo concreto e deixa risco preto. viaduto limpo só existe em maquete
      float y = vP.y + uAltCam, risco = ruidoV(vec2(v * 2.1, y * .1)) * .62 + ruidoV(vec2(v * 7.3, y * .24 + 9.)) * .38, velho = ruidoV(vec2(v * .11, 4.));
      m.cor *= 1. - (.2 + .4 * velho) * smoothstep(.46, .8, risco);
      if (piso == 2) m.cor = mix(m.cor, mix(vec3(.105, .1, .075), vec3(.075, .1, .04), velho), .6 * smoothstep(1.1, .1, u - .9 * ruidoV(vec2(v * .9, y * .8))));
    }
    if (t == 7 && n.y < -.3) m.oc *= .4;
  }
  // o barro que o pneu trouxe da rua de chão: fechado na emenda, ralo pra dentro do asfalto
  float veio = t == 1 ? vD.y / 8. : (vT.y & 128) != 0 ? 1. - min(vD.x, vD.y) / 3.8 : 0.;
  if (veio > 0. && piso < 3) {
    vec4 g = detalhe(xz * .25, 4.);
    float cobre = smoothstep(.0, .24, veio - .85 * (ruidoV(xz * .7) * .45 + ruidoV(xz * 2.6) * .33 + ruidoV(xz * 9.) * .22)) * (.7 + .3 * smoothstep(.3, .8, veio));
    m.cor = mix(m.cor, barro(xz, macro.rgb, (fl & 1) != 0 && t == 1) * mix(1., g.x, perto * .95), cobre);
    m.n = normalize(mix(m.n, torce(n, g.zw * .7 * perto), cobre));
    m.rug = mix(m.rug, .88 - .15 * g.y, cobre);
    baixo = mix(baixo, g.y, cobre);
  }
  if (areia > .02) {
    vec4 g = detalhe(xz * .25, 5.);
    float cobre = areiaSolta(xz, areia, baixo) * smoothstep(120., 60., dist);
    m.cor = mix(m.cor, vec3(.47, .385, .275) * mix(1., g.x, perto), cobre);
    m.rug = mix(m.rug, .93, cobre);
    m.n = normalize(mix(m.n, torce(n, g.zw * .5 * perto), cobre));
  }
  molhar(m, xz, poros, baixo, plano * smoothstep(.75, .95, n.y + (plano < 1. ? .3 : 0.)));
  float sol = sombraMapa(vP, n) * sombraNuvem(vP) * furo;
  vec3 c = acender(m, vP, sol, poste) + claraoPoste(m, poste) + volta;
  if (rola && piso < 1) c = miragem(c, vP, n, dist);
  // pingo batendo na poça dura 5 quadros; o TAA de 18 apagava tudo
  cor = vec4(neblina(c, vP), .24 * min(uChuva * 2., 1.) * m.espelha * smoothstep(40., 15., dist));
}
#endif
// RNCWEB
