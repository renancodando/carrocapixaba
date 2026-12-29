// Para-brisa é laminado: não cai, vira teia. Raio que sai do ponto da pancada, anel quebrado entre um raio e outro e umas rachaduras compridas que correm até a borracha. RNCWEB
float teia(vec2 p, vec2 o, float f) {
  vec2 d = p - o;
  float r = length(d), px = length(fwidth(p)) * .34, a = 9., b = 9., quem = 0.;
  vec2 q = vec2(atan(d.y, d.x) / 6.28318 * 17., log2(r + .012) * 1.9), i = floor(q);
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
    vec2 c = i + vec2(x, y), id = vec2(mod(c.x, 17.), c.y), g = (c + .15 + .7 * acaso2(id + 3.) - q) * vec2(1., .62);
    float m = dot(g, g);
    if (m < a) { b = a; a = m; quem = acaso2(id + 9.).x; } else if (m < b) b = m;
  }
  float risco = smoothstep(.0004 + px, 0., (sqrt(b) - sqrt(a)) * .17 * r) * step(r, mix(.08, .5, f) * (.3 + quem * quem * 1.2)) * mix(1., .4, smoothstep(.05, .4, r)), corre = 0.;
  for (float k = 0.; k < 4.; k++) {
    float g = k * 1.9 + .5, s = sin(g), c = cos(g), ao = d.x * c + d.y * s, la = d.y * c - d.x * s + (ruidoV(vec2(ao * 5., k * 7.)) - .5) * .16 * min(ao * 3., 1.);
    if (ao > 0. && ao < f * (.9 + .35 * sin(k * 5.))) corre = max(corre, smoothstep(.0004 + px, 0., abs(la)));
  }
  return max(max(risco, corre * .9), smoothstep(.026, .004, r) * f * .8);
}
