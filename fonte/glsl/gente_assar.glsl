//@fragmento
// quatro azulejos cinza viram os quatro canais da roupa e da pele. RNCWEB
uniform sampler2D tCru;
out vec4 cor;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), l = textureSize(tCru, 0) / 2;
  cor = vec4(texelFetch(tCru, p, 0).g, texelFetch(tCru, p + ivec2(l.x, 0), 0).g, texelFetch(tCru, p + ivec2(0, l.y), 0).g, texelFetch(tCru, p + l, 0).g);
}
