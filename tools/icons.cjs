const { chromium } = require('playwright'); const fs = require('fs');
(async () => { const b = await chromium.launch(); const svg = fs.readFileSync('icons/icon.svg', 'utf8');
  for (const s of [180, 192, 512]) { const p = await b.newPage({ viewport: { width: s, height: s } }); await p.setContent(`<style>body{margin:0}svg{display:block;width:${s}px}</style>${svg}`); await p.screenshot({ path: `icons/icon-${s}.png` }); }
  await b.close(); })();
