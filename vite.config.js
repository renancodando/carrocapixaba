import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: 'publico',
  base: './',
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    // um pacote só: em 4G, cada ida e volta a mais dói mais que 30 KB
    chunkSizeWarningLimit: 600,
  },
  worker: { format: 'es' },
  server: { port: 5128 },
  preview: { port: 5128 },
});
// RNCWEB
