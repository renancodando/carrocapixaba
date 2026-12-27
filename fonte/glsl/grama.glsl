#incluir quadro
#incluir ruido
// tufo de capim sem nenhum dado vindo da CPU: a posição sai do número da instância e a altura sai do mapa.
layout(location = 0) in vec3 aLam;  // lado, altura, inclinação da lâmina
uniform sampler2D tAltura;
uniform sampler2D tPiso;
uniform vec4 uGrade;  // lado da grade, passo, alcance, -
out vec3 vP;
out vec3 vN;
out vec2 vK;          // altura na lâmina, tom
void main() {
  float lado = uGrade.x, passo = uGrade.y;
  vec2 cel = vec2(gl_InstanceID % int(lado), gl_InstanceID / int(lado)), aqui = floor(uAtlas.xy / passo), q = aqui + mod(cel - aqui, lado) - lado * step(lado * .5, mod(cel - aqui, lado));
  vec2 az = vec2(acaso(mod(q, 509.)), acaso(mod(q, 509.) + 37.)), xz = (q + az) * passo - uAtlas.xy, uv = (xz + uAtlas.xy) * uAtlas.z;
  float d = length(xz), alt = textureLod(tAltura, uv + .5 / 1024., 0.).r;
  int piso = int(textureLod(tPiso, uv, 0.).r * 255. + .5);
  float mato = piso == 2 ? .16 : piso == 3 ? .3 : piso == 4 ? .3 : piso == 8 ? .34 : piso == 9 ? .5 : 0.;
  float viz = ruidoV((xz + uAtlas.xy) * .35), some = smoothstep(uGrade.z, uGrade.z * .6, d);
  mato *= (.45 + .9 * az.x) * smoothstep(.18, .5, viz) * some;
  float g = az.y * 6.2831853, c = cos(g), s = sin(g);
  vec3 p = vec3(aLam.x * (.5 + mato * 1.3), aLam.y * mato, aLam.z * mato);
  p.xz = mat2(c, -s, s, c) * p.xz;
  p.xz += uVento.xy * aLam.y * aLam.y * mato * (.12 + .35 * sin(uTempo * 2.3 + dot(xz + uAtlas.xy, vec2(.4, .55)))) * min(uVento.z * .11, 1.2);
  vP = curvar(vec3(xz.x, alt - uAltCam, xz.y) + p);
  vN = normalize(vec3(-s * .35 * aLam.x * 20., 1., c * .35 * aLam.x * 20.));
  vK = vec2(aLam.y, az.x);
  gl_Position = mato < .02 || alt < uAtlas.w + .3 ? vec4(2, 2, 2, 1) : uVP * vec4(vP, 1.);
}
//@fragmento
#incluir mundo
in vec3 vP;
in vec3 vN;
in vec2 vK;
out vec4 cor;
void main() {
  vec2 uv = atlas(vP.xz);
  vec3 chao = textureLod(tCor, uv, 2.).rgb, c = mix(chao, vec3(dot(chao, vec3(.33))) * vec3(.95, 1.18, .5), .55) * (.45 + 1.1 * vK.x) * mix(vec3(1), vec3(1.35, 1.1, .7), vK.y * .7);
  float sol = sombraMapa(vP, vec3(0, 1, 0)) * sombraNuvem(vP), atras = pow(max(dot(normalize(vP), uSol.xyz), 0.), 3.);
  vec3 r = iluminar(c, normalize(vN), vP, .7, .03, Luzes(sol, .35 + .65 * vK.x, textureLod(tLuz, uv, 0.).r * 1.7)) + c / PI * uSolCor.rgb * sol * atras * .7 * vK.x;
  cor = vec4(neblina(r, vP), 0.);
}
// RNCWEB
