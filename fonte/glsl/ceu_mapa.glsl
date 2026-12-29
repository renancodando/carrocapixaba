#ifndef PI
#define PI 3.14159265
#endif
// domo do céu: u = azimute, v = raiz da elevação (mais pixel perto do horizonte, que é onde a gente olha)
vec2 ceuUV(vec3 d) {
  float el = asin(clamp(d.y, -1., 1.)) / (.5 * PI);
  return vec2(atan(d.z, d.x) / (2. * PI) + .5, sqrt(max(el, 0.)));
}
vec3 ceuDir(vec2 uv) {
  float el = uv.y * uv.y * .5 * PI, az = (uv.x - .5) * 2. * PI;
  return vec3(cos(az) * cos(el), sin(el), sin(az) * cos(el));
}
// RNCWEB
