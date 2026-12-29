// a onda da praia mora aqui sozinha: vértice e pixel precisam concordar, senão a espuma escorrega da crista. RNCWEB
struct Rolo { float f, id, n, alt, quebra; }; // quanto já passou da crista, qual onda é, tortura da linha, altura, espuma
Rolo rolar(vec2 xz, float d, float ab) {
  float n = sin(dot(xz, vec2(.0061359, .0138058))) * .5 + sin(dot(xz, vec2(-.0099709, .0053689)) + 1.7) * .5, fase = 3.4 * sqrt(max(d, 0.) + .02) + uPraia.z + n * .55, id = floor(fase);
  // onda nenhuma quebra a praia inteira de uma vez: abre num trecho, corre pro lado e morre no outro
  float trecho = ruidoV(vec2(dot(xz, vec2(.0125, -.0083)) + id * 5.7, dot(xz, vec2(.0083, .0125)) + id * 1.3)), serie = (.62 + .38 * sin(id * 2.4 + n * 2.)) * mix(.55, 1.2, trecho);
  float H = min(uPraia.x * 1.25 * serie, .72 * d + .1) * ab * smoothstep(7., 2.2, d);
  return Rolo(fase - id, id, n, H, smoothstep(uPraia.x * 2.3 * serie + .25, uPraia.x * 1.35 * serie, d) * ab * smoothstep(.02, .25, uPraia.x));
}
