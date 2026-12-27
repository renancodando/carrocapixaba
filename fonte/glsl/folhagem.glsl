// folha de perto e de longe usam a mesma conta, senão a troca de árvore pra cartaz aparece. RNCWEB
#incluir luz
#incluir copa
vec3 folhagem(vec3 c, vec3 n, vec3 redonda, vec3 p, float sol, float oc, float poste, float viva) {
  vec3 v = -normalize(p), h = normalize(v + uSol.xyz), luz = uSolCor.rgb * sol;
  float nl = dot(n, uSol.xyz), nv = max(dot(n, v), .05), cera = .24;
  vec3 r = c * mix(harmonico(normalize(redonda + n * .7)), uSH[0].rgb, .42) * oc + c * vec3(.75, 1.05, .45) * uChao.rgb * (1. - oc) * .35;
  r += c / PI * luz * max(nl, 0.);
  // do outro lado da folha a luz sai mais amarela, é o que faz a copa acender contra o sol
  r += c * vec3(1.3, 1.32, .42) / PI * luz * (viva * .72 * max(-nl, 0.));
  // folha de raspão tem outra folha na frente. sem esse freio a copa contra o sol ficava cinza de tanto brilho
  r += luz * (max(nl, 0.) * min(ggx(max(dot(n, h), 0.), cera * cera) * visib(max(nl, 0.), nv, cera), 6.) * fresnel(max(dot(v, h), .4), .035));
  r += ceuReflexo(reflect(-v, n), .5) * envBRDF(vec3(.035), .5, max(nv, .4)).x * oc * .7;
  return r + c * uPoste.rgb * poste + farol(p, n, c);
}
