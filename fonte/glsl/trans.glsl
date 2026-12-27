//@fragmento
#incluir atmosfera
in vec2 vUV;
out vec4 cor;
void main() {
  vec2 uv = clamp((vUV * vec2(256., 64.) - .5) / vec2(255., 63.), 0., 1.);
  float H = sqrt(R1 * R1 - R0 * R0), rho = H * uv.y, r = sqrt(rho * rho + R0 * R0);
  float dmin = R1 - r, dmax = rho + H, dd = dmin + uv.x * (dmax - dmin);
  float mu = dd <= 0. ? 1. : clamp((H * H - rho * rho - dd * dd) / (2. * r * dd), -1., 1.);
  vec3 od = vec3(0), dr, ext;
  float dm, dt = dd / 40.;
  for (int i = 0; i < 40; i++) {
    float t = (float(i) + .5) * dt, h = sqrt(r * r + t * t + 2. * r * mu * t) - R0;
    meio(max(h, 0.), dr, dm, ext);
    od += ext * dt;
  }
  cor = vec4(exp(-od), 1.);
}
// RNCWEB
