import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

const PUBLICO = new URL('publico/', import.meta.url);
const arquivos = () => readdirSync(PUBLICO, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`.replace(/\\/g, '/').split('/publico/')[1].replace(/^\/+/, '')).sort();

// RNCWEB: o trabalhador precisa saber o que guardar. a lista sai do build, na mão ela mentiria na segunda semana
function pacote() {
  const todos = arquivos(), mundo = todos.filter((f) => /^(mapa|modelos|tex|ceu)\//.test(f)), soma = createHash('sha1');
  let bytes = 0;
  for (const f of mundo) { const b = readFileSync(new URL(f, PUBLICO)); bytes += b.length; soma.update(f).update(b); }
  return {
    name: 'pacote',
    apply: 'build',
    config: () => ({ define: { __VERSAO__: JSON.stringify({ casca: Date.now().toString(36), mundo: soma.digest('hex').slice(0, 10), megas: Math.round(bytes / 1e6) }) } }),
    generateBundle(_, pecas) {
      const casca = [...Object.keys(pecas).filter((f) => f !== 'index.html' && !f.endsWith('.map')), ...todos.filter((f) => /^(fontes|icones)\/|webmanifest$/.test(f))];
      this.emitFile({ type: 'asset', fileName: 'pacote.json', source: JSON.stringify({ casca, base: mundo.filter((f) => !/^(mapa\/(b|corridas|longe)\/.*bin|modelos\/carros\/)/.test(f) && !f.startsWith('mapa/corridas/')), mundo }) });
    },
  };
}

export default defineConfig(({ command }) => ({
  publicDir: 'publico',
  base: './',
  plugins: command === 'build' ? [pacote()] : [],
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    // um pacote só: em 4G, cada ida e volta a mais dói mais que 30 KB
    chunkSizeWarningLimit: 600,
  },
  worker: { format: 'es' },
  server: { port: 5128 },
  preview: { port: 5128 },
}));
