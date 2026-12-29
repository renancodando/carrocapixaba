float acaso(vec2 p) { vec3 a = fract(vec3(p.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
vec2 acaso2(vec2 p) { vec3 a = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); a += dot(a, a.yzx + 33.33); return fract((a.xx + a.yz) * a.zy); }
vec3 acaso3(vec2 p) { vec3 a = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); a += dot(a, a.yxz + 33.33); return fract((a.xxy + a.yzz) * a.zyx); }
float acaso1(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
// acaso() nos quatro cantos da casa, numa conta só. Rua e terreno chamam isso umas 90 vezes: canto por canto, dois terços do programa era só sorteio
float ruidoV(vec2 p) {
  vec2 i = floor(p), f = p - i, x = fract(vec2(i.x, i.x + 1.) * .1031), y = fract(vec2(i.y, i.y + 1.) * .1031);
  f = f * f * (3. - 2. * f);
  vec4 a = x.xyxy, b = y.xxyy, d = a * (a + b + b + 66.66) + b * 33.33, h = fract((a + b + d + d) * (a + d));
  vec2 m = mix(h.xz, h.yw, f.x);
  return mix(m.x, m.y, f.y);
}
// ruído em gradiente entrelaçado: casa perfeito com TAA, some em 8 quadros
float grao(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
// RNCWEB
