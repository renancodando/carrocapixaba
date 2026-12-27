//@fragmento
// soma de ondas de verdade (espectro do dia) num azulejo que repete. duas escalas, uma camada cada. RNCWEB
uniform vec4 uOnda[30]; // kx, kz (em voltas por azulejo), amplitude, fase
uniform float uLado;
in vec2 vUV;
out vec4 cor;
void main() {
  vec4 r = vec4(0);
  for (int i = 0; i < 30; i++) {
    vec4 o = uOnda[i];
    float f = 6.2831853 * dot(vUV, o.xy) - o.w, k = 6.2831853 * length(o.xy) / uLado;
    float s = sin(f), c = cos(f);
    vec2 d = o.xy / max(length(o.xy), 1e-3);
    r.xy += d * (k * o.z * c);
    r.z += o.z * s;
    r.w += k * o.z * s;
  }
  cor = r;
}
