//@fragmento
#incluir ceu_mapa
#incluir nuvem_campo
#incluir aereo
#incluir ruido
uniform vec4 uAstro;
uniform vec4 uSolNuv;   // luz direta na altura da nuvem
uniform vec4 uCeuTopo;  // ambiente de cima
uniform vec4 uCeuChao;  // ambiente de baixo (chão + clarão da cidade)
uniform vec4 uMedia;    // cobertura média, alta, semente do grão, fator do LUT aéreo
uniform vec4 uOlho;     // câmera x,z em km (com volta) e altitude
in vec2 vUV;
out vec4 cor;
float hg(float c, float g) { float g2 = g * g; return .0795775 * (1. - g2) / pow(1. + g2 - 2. * g * c, 1.5); }
float fase(float c, float k) { return mix(hg(c, .82 * k), hg(c, -.22 * k), .32); }
vec4 ar(vec3 d, float km) {
  vec3 u = aereoUV(d, km * 1000.);
  vec4 a = texture(tAereo, vec3(u.xy * (31. / 32.) + .5 / 32., u.z * (23. / 24.) + .5 / 24.));
  return vec4(a.rgb * uMedia.w, a.a);
}
// véu de altitude: duas camadas finas, em 2D mesmo. ninguém dirige olhando pra dentro do cirro
vec4 veu(vec3 d, float H, float cob, vec2 estica, float tau, float c) {
  float t = casca(uOlho.z, d.y, H);
  vec2 q = d.xz * t + uOlho.xy + uNuvB.xy * 1.6;
  vec2 w = vec2(q.x * .78 + q.y * .62, q.y * .78 - q.x * .62) / estica;
  float a = textureLod(tForma, vec3(w, .15 + uNuvB.z * .3), 0.).r, b = textureLod(tForma, vec3(w * vec2(2.1, 1.7) + a * .22, .55), 0.).g, f = textureLod(tFino, vec3(w * vec2(5., 9.) + b * .3, .4), 0.).r;
  // o fiapo só existe em cima de um véu de verdade. pico solto de ruído vira rabisco de caneta no azul
  float n = a * .62 + b * .3 + f * .08, lim = mix(.86, .5, cob);
  float dens = smoothstep(lim, lim + .3, n);
  dens *= dens * (.72 + .56 * f);
  float od = tau * dens / max(d.y, .12), T = exp(-od);
  vec3 L = uSolNuv.rgb * (fase(c, .92) * exp(-od * .35) + .05) + uCeuTopo.rgb * .75;
  vec4 a2 = ar(d, min(t, 59.));
  return vec4((L * a2.a + a2.rgb) * (1. - T), T);
}
void main() {
  vec3 d = ceuDir(vUV);
  d.y = max(d.y, .0015);
  float c = dot(d, uAstro.xyz);
  vec4 alto = uMedia.y > .02 ? veu(d, 8.6, uMedia.y, vec2(74., 15.), .55, c) : vec4(0, 0, 0, 1);
  vec4 medio = uMedia.x > .02 ? veu(d, 4.1, uMedia.x, vec2(19., 13.), 2.6, c) : vec4(0, 0, 0, 1);
  vec4 r = vec4(medio.rgb + alto.rgb * medio.a, medio.a * alto.a);
  if (uNuvA.z > .11) {
    float t0 = casca(uOlho.z, d.y, uNuvA.x), t1 = min(casca(uOlho.z, d.y, uNuvA.x + uNuvA.y), t0 + 26.);
    // passo largo procurando nuvem; achou, volta um e anda miudinho. com passo fixo a borda vira pente
    float n = mix(44., 22., smoothstep(.02, .5, d.y)), larga = (t1 - t0) / n, fina = max(larga * .2, .02), t = t0 + larga * grao(gl_FragCoord.xy + uMedia.z * 17.), T = 1., peso = 0., dm = 0., vazio = 0.;
    float some = 1. - smoothstep(34., 58., t0);
    bool dentro = false;
    vec3 L = vec3(0);
    float f0 = fase(c, 1.), f1 = fase(c, .55), f2 = fase(c, .25);
    for (int i = 0; i < 110; i++) {
      if (t > t1 || T < .012) break;
      float h = (altura(uOlho.z, d.y, t) - uNuvA.x) / uNuvA.y;
      vec2 xz = d.xz * t + uOlho.xy;
      gLonge = t;
      if (!dentro) {
        if (campoNuvem(xz, h, false) > 0.) { dentro = true; vazio = 0.; t -= larga * .9; }
        else t += larga;
        continue;
      }
      float q = campoNuvem(xz, h, true) * some;
      if (q > .001) {
        vazio = 0.;
        float ext = q * uNuvA.w, od = 0., s = .035;
        for (int j = 0; j < 5; j++) {
          float a = s * (1.5 + float(j) * .25);
          od += campoNuvem(xz + uAstro.xz * a, h + uAstro.y * a / uNuvA.y, j < 2) * s;
          s *= 2.05;
        }
        od *= uNuvA.w;
        vec3 sol = uSolNuv.rgb * (f0 * exp(-od) + f1 * .62 * exp(-od * .42) + (f2 * .5 + .12) * exp(-od * .17));
        sol *= mix(1., 1. - exp(-ext * .3), .45 * smoothstep(.9, -.2, c));
        // barriga da nuvem também vê céu, pelo lado. sem isso a sombra do pôr do sol ficava bege, cor de papelão
        vec3 amb = uCeuTopo.rgb * mix(.42 + .3 * h, 1., h * h) * exp(-(1. - h) * min(uNuvA.z, 1.) * uNuvA.y * .7) + uCeuChao.rgb * (1. - h) * .7;
        float Tp = exp(-ext * fina), k = T * (1. - Tp);
        L += (sol + amb) * k;
        dm += t * k;
        peso += k;
        T *= Tp;
      } else if (++vazio > 6.) dentro = false;
      t += fina;
    }
    if (peso > 0.) {
      vec4 a = ar(d, min(dm / peso, 59.));
      L = L * a.a + a.rgb * peso;
    }
    r = vec4(L + r.rgb * T, r.a * T);
  }
  cor = vec4(min(r.rgb, 6e4), r.a);
}
// RNCWEB: parece loucura marchar nuvem no celular, mas isso aqui sai em conta-gotas, umas colunas por quadro
