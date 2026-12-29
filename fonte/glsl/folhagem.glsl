// folha de perto e de longe usam a mesma conta, senão a troca de árvore pra cartaz aparece. RNCWEB
#incluir luz
#incluir copa
// cada pé tem o verde dele: uns puxam pro amarelo de folha nova, outros pro cinza-azulado, e tem o que vive na sombra
vec3 tomDoPe(float q) { return mix(mix(vec3(1), vec3(1.34, 1.05, .62), fract(q * 7.3) * .62), vec3(.8, .93, 1.02), step(.72, fract(q * 11.7)) * .75) * (.72 + .56 * fract(q * 3.1)); }
vec3 folhagem(vec3 c, vec3 n, vec3 redonda, vec3 p, float sol, float oc, float poste, float viva) {
  vec3 v = -normalize(p), h = normalize(v + uSol.xyz), luz = uSolCor.rgb * sol;
  float nl = dot(n, uSol.xyz), nv = max(dot(n, v), .05), cera = .24;
  // na sombra a folha tb tem dois lados: o que tá virado pro céu e o que só recebe o que vazou por dentro dela, bem mais amarelo
  vec3 frente = harmonico(normalize(redonda * .8 + n)), tras = harmonico(normalize(redonda * .8 - n));
  vec3 r = c * (mix(frente, uSH[0].rgb, .2) * .8 + mix(tras, uSH[0].rgb, .2) * vec3(1.3, 1.32, .42) * viva * .42) * oc + c * vec3(.75, 1.05, .45) * uChao.rgb * (1. - oc) * .35;
  r += c / PI * luz * max(nl, 0.);
  // do outro lado da folha a luz sai mais amarela, é o que faz a copa acender contra o sol
  r += c * vec3(1.3, 1.32, .42) / PI * luz * (viva * .72 * max(-nl, 0.));
  // folha de raspão tem outra folha na frente. sem esse freio a copa contra o sol ficava cinza de tanto brilho
  r += luz * (max(nl, 0.) * min(ggx(max(dot(n, h), 0.), cera * cera) * visib(max(nl, 0.), nv, cera), 6.) * fresnel(max(dot(v, h), .4), .035));
  r += ceuReflexo(reflect(-v, n), .5) * envBRDF(vec3(.035), .5, max(nv, .4)).x * oc * .7;
  return r + c * uPoste.rgb * poste + farol(p, n, c);
}
