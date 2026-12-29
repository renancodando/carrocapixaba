// Sombra de folha em folha já vem calculada por ramalhete (banho, em arvores_malha.js). aqui só se acha onde o raio sai da copa. RNCWEB
// x = metros de folha no caminho, y = onde o raio sai da copa
vec2 atravessa(vec3 o, vec3 d, vec2 r) {
  vec3 e = vec3(r.x, r.y, r.x), q = o / e, w = d / e;
  float a = dot(w, w), b = dot(q, w), D = b * b - a * (dot(q, q) - 1.);
  if (D <= 0.) return vec2(0);
  D = sqrt(D);
  float t = max((-b + D) / a, 0.);
  return vec2(t - max((-b - D) / a, 0.), t);
}
// lá dentro a luz chega em pingo: folha acesa do lado de folha apagada, nunca degradê
// o vão entre os galhos é quase preto. com céu entrando em todo canto a mata inteira ficava verde-limão
float ceuDentro(float media, float decima) { return clamp(media * (.42 + .92 * media) + decima * .4 - .1, .03, 1.); }
float pingo(float p, float h) { return smoothstep(h * .75 - .04, h * .75 + .3, p); }
