#incluir quadro
layout(location = 0) in vec4 aPos;
layout(location = 1) in vec4 aNor;
layout(location = 2) in vec2 aUV;
layout(location = 3) in vec4 aCor;
layout(location = 4) in float aLarg;
layout(location = 5) in vec2 aAlt;
uniform vec3 uBloco;
out vec3 vP;
out vec3 vN;
out vec2 vUV;
out vec3 vCor;
flat out vec4 vD;  // semente, andares, largura, altura
flat out ivec2 vT;
void main() {
  vP = curvar(aPos.xyz * .0625 + uBloco);
  vN = aNor.xyz / 127.;
  vUV = aUV * .0625;
  vCor = pow(aCor.rgb / 255., vec3(2.2));
  vD = vec4(aPos.w < 0. ? aPos.w + 65536. : aPos.w, aCor.a, aLarg * .0625, aAlt.x * .5);
  float t = aNor.w < 0. ? aNor.w + 256. : aNor.w;
  vT = ivec2(int(t + .5), int(aAlt.y + .5));
  gl_Position = uVP * vec4(vP, 1.);
}
//@fragmento
#ifdef PASSE_SOMBRA
flat in ivec2 vT;
in vec2 vUV;
void main() { if (vT.x == 6 && fract(vUV.x / .13) > .3 && vUV.y > .3) discard; }
#else
#incluir mundo
uniform sampler2DArray tFachada;
uniform sampler2DArray tFachadaN;
uniform sampler2D tPlacas;
uniform vec4 uJanela; // casa acesa, loja aberta, relógio
in vec3 vP;
in vec3 vN;
in vec2 vUV;
in vec3 vCor;
flat in vec4 vD;
flat in ivec2 vT;
out vec4 cor;
int modulo(int t, vec2 cel, float nc, float andares, bool frente, float s, out float loja) {
  float h = acaso(vec2(cel.x * 3.1 + s * .013, floor(s * .37) + 5.)), e = acaso1(s * .011), hc = acaso(vec2(cel.x + s * .07, cel.y + 11.));
  loja = 0.;
  if (cel.y < 0. || cel.y >= andares) return 0;
  bool terreo = cel.y < .5;
  if (t == 0) {
    if (terreo) return frente ? (h < .28 ? 6 : h < .5 ? 5 : h < .7 ? 1 : h < .86 ? 2 : 0) : (h < .16 ? 9 : h < .36 ? 2 : h < .46 ? 3 : 0);
    return frente ? (e < .4 ? (h < .5 ? 8 : 1) : h < .3 ? 3 : h < .8 ? 1 : 0) : (h < .3 ? 1 : h < .45 ? 9 : 0);
  }
  if (t == 1) {
    if (terreo) return frente ? (h < .4 ? 6 : h < .6 ? 11 : 0) : 0;
    if (nc < 2.5 && !frente) return h < .6 ? 9 : 0;
    float r = mod(cel.x, e < .5 ? 4. : 3.);
    if (e < .42) return r < .5 || r > 2.5 ? 7 : e < .2 ? 1 : 4;
    if (e < .72) return r < .5 ? 8 : r < 1.5 ? 1 : 9;
    if (e < .86) return r < 1.5 ? 4 : 1;
    return e > .95 ? 13 : r < .5 ? 7 : 1;
  }
  if (t == 2) {
    if (terreo && frente) { loja = 1.; return h < .5 ? 11 : h < .92 ? 12 : 0; }
    if (terreo) return h < .2 ? 9 : 0;
    return !frente ? (h < .3 ? 1 : h < .5 ? 9 : 0) : e < .3 ? 1 : e < .55 ? 4 : e < .7 ? 13 : e < .85 ? 8 : 2;
  }
  if (t == 3) return terreo && frente && abs(cel.x + .5 - nc * .5) < 1. ? 12 : 14;
  if (t == 4) return frente && nc < 4. ? 0 : 15;
  return 0;
}
void main() {
  int t = vT.x;
  bool tijolo = (vT.y & 1) != 0 && t < 5, frente = (vT.y & 2) != 0 && t < 5;
  float dist = length(vP), perto = smoothstep(120., 30., dist), s = vD.x;
  vec2 xz = vP.xz + uAtlas.xy, uv = xz * uAtlas.z;
  vec3 n = normalize(vN), v = vP / dist, emite = vec3(0);
  float poste = textureLod(tLuz, uv + n.xz * 1.5 * uAtlas.z, 0.).r;
  Material m;
  m.n = n; m.f0 = .04; m.rug = .88; m.espelha = 0.; m.cor = vCor;
  // rua estreita: embaixo enxerga pouco céu, lá em cima enxerga tudo
  float oc = textureLod(tCor, uv + n.xz * 3. * uAtlas.z, 0.).a, vidro = 0.;
  if (t < 6 && t != 5 || t == 11) {
    float larg = vD.z, nc = max(1., floor(larg / 3.05 + .4)), lc = larg / nc, pe = vD.y > 0. ? vD.w / vD.y : 3.;
    m.oc = mix(oc, 1., smoothstep(0., 24., vUV.y) * .75) * mix(.72, 1., smoothstep(-.3, 1.6, vUV.y));
    vec3 tan = vec3(-n.z, 0., n.x);
    vec2 g = vec2(vUV.x / lc, vUV.y / pe), cel = floor(g), f = g - cel, dx = dFdx(g), dy = dFdy(g);
    float loja = 0.;
    int k = t == 11 || larg < 1.5 ? 0 : modulo(t, cel, nc, vD.y, frente, s, loja);
    vec4 a = vec4(1), b = vec4(.5, .5, .5, 0.);
    if (k > 0) {
      if (perto > 0.) { // profundidade falsa mas honesta: o vidro fica pra dentro da parede
        vec3 vt = vec3(dot(v, tan), v.y, dot(v, -n));
        vec2 passo = vt.xy / max(vt.z, .25) * .42 / vec2(lc, pe);
        float h0 = textureGrad(tFachadaN, vec3(f, k), dx, dy).b;
        vec2 q = f + passo * (.5 - h0) * perto;
        float h1 = textureGrad(tFachadaN, vec3(clamp(q, .004, .996), k), dx, dy).b;
        f = clamp(f + passo * (.5 - min(h0, h1)) * perto, .004, .996);
      }
      a = textureGrad(tFachada, vec3(f, k), dx, dy);
      b = textureGrad(tFachadaN, vec3(f, k), dx, dy);
      a.rgb *= a.rgb;
    }
    vec3 parede = vCor;
    vec4 d = detalhe(vec2(vUV.x, vUV.y) * .333, t == 1 || t == 3 ? 13. : 12.);
    vec2 nd = b.xy * 2. - 1.;
    nd *= step(.02, length(nd)) * 1.;
    if (tijolo) { // tijolo baiano sem reboco, com a massa escorrida e a viga de concreto no pé de cada andar
      vec2 q = vec2(vUV.x / .3, vUV.y / .2);
      q.x += .5 * mod(floor(q.y), 2.);
      vec2 w = fract(q), id = floor(q);
      float massa = 1. - smoothstep(.0, .05, w.x) * smoothstep(1., .95, w.x) * smoothstep(.0, .09, w.y) * smoothstep(1., .91, w.y);
      parede = mix(vec3(.36, .13, .06) * (.7 + .6 * acaso(id)) * (.85 + .15 * sin(w.y * 25.)), vec3(.27, .25, .22), massa * .9);
      parede = mix(parede, vec3(.25, .24, .22), smoothstep(.09, .07, fract(vUV.y / pe)));
      parede = mix(vec3(.3, .16, .1), parede, smoothstep(140., 30., dist));
    } else {
      parede *= mix(1., d.x, .55 * perto + .1);
      nd += d.zw * vec2(1, -1) * .16 * perto;
      float topo = vD.w - vUV.y, suja = smoothstep(3.5, 0., topo) * ruidoV(vec2(vUV.x * 2.6, vUV.y * .12 + s)) * .5 + smoothstep(.9, 0., vUV.y) * .45 * ruidoV(vec2(vUV.x * 1.7, s));
      suja += .28 * smoothstep(.55, .85, ruidoV(vec2(vUV.x * .35 + s, vUV.y * .09)));
      parede *= 1. - suja * vec3(.75, .8, .9) * (.35 + .65 * acaso1(s * .03));
    }
    vec3 e = mix(a.rgb, a.rgb * parede, a.a);
    // faixa de cor na sacada dos prédios altos, moda que nunca passa
    vidro = b.a;
    m.cor = e;
    float lampada = 0.;
    if (vidro > .02) {
      vec2 hj = acaso2(cel + vec2(s * .017, s * .031)), hp = acaso2(vec2(floor(f.x * 3.99) + cel.x * 4., cel.y + s));
      float cort = step(.38, hj.y), dobra = .75 + .25 * sin(f.x * 70. + hj.x * 40.), abre = smoothstep(.0, .02, abs(f.x - .5) - .06 - hj.x * .3);
      vec3 dentro = mix(vec3(.018, .017, .016), mix(vec3(.3, .28, .25), vCor * .5, .3) * dobra * .55, cort * abre * step(float(k), 10.5));
      m.cor = mix(e, dentro, vidro);
      m.f0 = mix(.04, .09, vidro);
      m.rug = mix(m.rug, .04, vidro);
      nd = mix(nd, (hp - .5) * .022, vidro);
      // luz de casa acesa: cada um com sua lâmpada
      float hl = acaso(cel * 1.37 + s * .021 + floor(uJanela.z)), liga = loja > .5 ? step(hl, uJanela.y) : step(hl, uJanela.x) * step(float(k), 14.5);
      vec3 tom = hj.x < .45 ? vec3(1., .69, .4) : hj.x < .8 ? vec3(1., .86, .68) : vec3(.8, .92, 1.);
      emite = tom * liga * vidro * uEmissao * (loja > .5 ? 190. : 55. * (.35 + hj.y)) * mix(1., dobra * .6, cort * abre) * (.55 + .45 * smoothstep(0., .7, f.y));
    }
    if (loja > .5 && vUV.y / pe < 1. && f.y > .86 && k != 0) { // letreiro
      float q = floor(g.x / 2.), h = acaso(vec2(q, s));
      vec2 lu = vec2(fract(g.x / 2.), 1. - (f.y - .86) / .14);
      float id = floor(h * 31.99);
      vec4 pl = textureGrad(tPlacas, vec2(.5 + mod(id, 2.) * .25 + lu.x * .25, (floor(id / 2.) + lu.y) / 16.), dx * vec2(.125, -.446), dy * vec2(.125, -.446));
      m.cor = pl.rgb * pl.rgb; m.rug = .5; vidro = 0.; nd = vec2(0);
      emite = m.cor * uEmissao * 130. * step(acaso(vec2(q, s + 2.)), uJanela.y) * uNoite;
    }
    m.n = normalize(n + tan * nd.x + vec3(0, 1, 0) * nd.y);
    m.oc *= mix(1., .55 + .9 * b.b, step(float(1), float(k)) * step(b.b, .5));
  } else if (t == 5 || t == 6) {
    m.oc = oc;
    if (t == 6) {
      float w = fwidth(vUV.x), barra = fract(vUV.x / .13);
      if (vUV.y > .32 && barra > .28 && fract(vUV.y / .82) < .95) discard;
      m.cor = vUV.y > .32 ? vCor * .35 + .02 : vCor * .8;
      m.rug = .6;
    } else {
      vec4 d = detalhe(vUV * .333, 12.);
      float ex = float(vT.y);
      bool portao = ex == floor(acaso1(s * .01) * 3.) && vD.z > 2.2;
      if (portao && vUV.x > .15 && vUV.x < vD.z - .15 && vUV.y < vD.w - .12) {
        vec2 f = vec2((vUV.x - .15) / (vD.z - .3), vUV.y / vD.w);
        vec4 a = texture(tFachada, vec3(f, 6.)), b = texture(tFachadaN, vec3(f, 6.));
        m.cor = a.rgb * a.rgb * mix(vec3(.55), vCor, .35);
        m.n = normalize(n + vec3(-n.z, 0., n.x) * (b.x * 2. - 1.) + vec3(0, 1, 0) * (b.y * 2. - 1.));
        m.rug = .55;
      } else {
        m.cor *= mix(1., d.x, .8) * (1. - .4 * smoothstep(.8, 0., vUV.y) * ruidoV(vUV * vec2(1.4, .7) + s));
        m.cor *= 1. - .35 * smoothstep(.5, .9, ruidoV(vec2(vUV.x * 3., vUV.y * .4 + s))) * smoothstep(.9, 0., vD.w - vUV.y);
        // pichação: tá em todo canto, fingir que não existe é que seria estranho
        m.n = normalize(n + (vec3(-n.z, 0., n.x) * d.z - vec3(0, 1, 0) * d.w) * .3 * perto);
      }
    }
  } else {
    m.oc = 1.;
    float plano = 0.;
    if (t == 7) {
      vec4 d = detalhe(vUV * .42, 11.);
      m.cor = vCor * mix(1., d.x, .4 + .6 * perto) * (.7 + .5 * ruidoV(vUV * .6 + s));
      m.cor = mix(m.cor, vec3(.06, .055, .045), smoothstep(.55, .85, ruidoV(vUV * vec2(1.1, .35) + s * .1)) * .6);
      m.oc *= mix(1., .5 + .5 * smoothstep(0., .4, d.y), perto);
      vec3 tx = normalize(cross(vec3(0, 1, 0), n) + 1e-4);
      m.n = normalize(n + (tx * d.z + cross(n, tx) * d.w) * .9 * perto);
      m.rug = .85;
    } else if (t == 8) {
      vec4 d = detalhe(vUV * .25, 13.);
      m.cor = mix(vCor, vec3(.24, .23, .215), .45) * d.x * (.6 + .5 * ruidoV(vUV * .35 + s));
      m.n = torce(n, d.zw * .3 * perto);
      plano = .9;
    } else if (t == 9) { m.rug = .38; m.f0 = .045; }
    else {
      float r = fract(vUV.x / .24), q = smoothstep(.0, .12, r) * smoothstep(.5, .3, r);
      m.cor = mix(vCor, vec3(.45), .15) * (.75 + .3 * q * perto) * (.8 + .3 * ruidoV(vUV * vec2(.3, .1) + s));
      m.cor = mix(m.cor, vec3(.2, .09, .045), smoothstep(.62, .9, ruidoV(vUV * vec2(.9, .22) + s)) * .6);
      m.rug = .5;
      vec3 tx = normalize(cross(vec3(0, 1, 0), n) + 1e-4);
      m.n = normalize(n + tx * (smoothstep(0., .12, r) * step(r, .12) - smoothstep(.3, .5, r) * step(r, .5)) * .5 * perto);
    }
    molhar(m, xz, .8, .5, plano);
    poste *= .15;
  }
  if (t < 7) { m.cor *= 1. - .3 * uMolhado * step(vidro, .5); m.rug = mix(m.rug, m.rug * .6, uMolhado); }
  float alto = t < 7 || t == 11 ? smoothstep(11., 4., vUV.y) : 1.;
  float sol = sombraMapa(vP, n) * sombraNuvem(vP);
  m.espelha = 0.;
  vec3 c = acender(m, vP, sol, poste * alto * 1.1) + emite;
  cor = vec4(neblina(c, vP), 0.);
}
#endif
// RNCWEB
