// Junta tudo que é .glsl da pasta. Arquivo com "//@fragmento" vira programa; o resto é pedaço de #incluir.
const arquivos = import.meta.glob('./*.glsl', { query: '?raw', import: 'default', eager: true });
export const blocos = Object.fromEntries(Object.entries(arquivos).map(([k, v]) => [k.slice(2, -5), v]));

export function fontesDe(nome) {
  const f = blocos[nome];
  if (!f) throw new Error(`glsl: programa "${nome}" não existe`);
  const [vert, frag] = f.split('//@fragmento');
  return [/void main/.test(vert) ? vert : vert + blocos.tela, frag];
}
// RNCWEB
