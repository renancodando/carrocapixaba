//@fragmento
// soma de ondas de verdade (espectro do dia) num azulejo que repete. três escalas, uma camada cada. RNCWEB
uniform vec4 uOnda[30]; // kx, kz (em voltas por azulejo), amplitude, fase
uniform vec2 uLado;     // lado do azulejo em metros, 1 = marola pontuda
in vec2 vUV;
out vec4 cor;
void main() {
  vec4 r = vec4(0);
  for (int i = 0; i < 30; i++) {
    vec4 o = uOnda[i];
    float f = 6.2831853 * dot(vUV, o.xy) - o.w, k = 6.2831853 * length(o.xy) / uLado.x;
    // marola de vento tem crista fina e vale largo. com seno puro o mar parecia gelatina
    float s = sin(f), c = cos(f) * mix(1., exp(s - 1.) * 2.155, uLado.y);
    vec2 d = o.xy / max(length(o.xy), 1e-3);
    r.xy += d * (k * o.z * c);
    r.z += o.z * s;
    r.w += k * o.z * s;
  }
  cor = r;
}
