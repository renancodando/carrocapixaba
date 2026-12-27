// bloco que já chegou de verdade some da paisagem de longe. RNCWEB
uniform float uCheio[9];
bool chegou(vec2 p) {
  ivec2 b = ivec2(floor((p + uAtlas.xy) / 1024.) - floor(uAtlas.xy / 1024.)) + 4;
  return b.x >= 0 && b.y >= 0 && b.x < 9 && b.y < 9 && ((int(uCheio[b.y]) >> b.x) & 1) != 0;
}
