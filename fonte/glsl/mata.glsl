// mata de longe: copa redonda, uma mais clara que a outra, e aquele preto entre elas. RNCWEB
vec3 mataLonge(vec2 xz, float dist, inout vec3 n) {
  float miudo = smoothstep(6500., 1500., dist);
  vec2 p = xz * .105 + .6 * vec2(ruidoV(xz * .031), ruidoV(xz * .031 + 17.));
  float g = ruidoV(p), h = ruidoV(xz * .034 + 9.), k = ruidoV(xz * .0085 + 4.);
  vec2 inc = vec2(ruidoV(p + vec2(.4, 0.)) - ruidoV(p - vec2(.4, 0.)), ruidoV(p + vec2(0., .4)) - ruidoV(p - vec2(0., .4)));
  n = normalize(n - vec3(inc.x, 0., inc.y) * mix(.35, 1.15, miudo));
  vec3 a = mix(vec3(.04, .068, .02), vec3(.096, .124, .04), clamp(k * .55 + h * .6 - .08, 0., 1.));
  // de vez em quando um ipê, uma quaresmeira, um galho seco
  a = mix(a, vec3(.17, .13, .06), smoothstep(.93, .97, acaso(floor(p * .9))) * .6 * miudo);
  return a * mix(.92, .38 + 1.12 * g, .35 + .65 * miudo);
}
