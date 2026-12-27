// Passa os SVG do escudo pra PNG no tamanho que cada loja de ícone pede. RNCWEB
const { chromium } = require('playwright'), { readFileSync, unlinkSync } = require('node:fs'), { join } = require('node:path');
const P = join(__dirname, '../../publico/icones/');
(async () => {
  const nav = await chromium.launch(), pg = await nav.newPage();
  for (const [de, para, lado] of [['app', 'toque-180', 180], ['app', 'app-192', 192], ['app', 'app-512', 512], ['app-solto', 'solto-512', 512]]) {
    await pg.setViewportSize({ width: lado, height: lado });
    await pg.setContent(`<style>*{margin:0}svg{display:block;width:${lado}px;height:${lado}px}</style>${readFileSync(P + de + '.svg', 'utf8')}`);
    await pg.screenshot({ path: `${P}${para}.png` });
  }
  await nav.close();
  for (const f of ['app', 'app-solto']) unlinkSync(P + f + '.svg');
})();
