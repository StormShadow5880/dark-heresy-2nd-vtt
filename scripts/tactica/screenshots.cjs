// Screenshots of the three tabs (needs: node scripts/tactica/render-preview.mjs <lang> /tmp/tactica-<lang>.json; Playwright)
// Font Awesome is not available outside Foundry: a few icons are replaced by plain characters here.
const { chromium } = require('playwright');
const fs = require('fs');
const ICONS = { 'circle-plus': '⊕', xmark: '✕', filter: '⛛', 'floppy-disk': '▣', trash: '✕', pen: '✎', compass: '✦', 'ellipsis-vertical': '⋮', plus: '+', 'chevron-up': '▲', 'chevron-down': '▼', star: '☆', check: '✓', 'rotate-left': '↺', 'triangle-exclamation': '⚠' };
const css = Object.entries(ICONS).map(([k, v]) => `.fa-${k}::before{content:"${v}";font-style:normal}`).join('');
(async () => {
  const lang = process.argv[2] || 'de';
  const data = JSON.parse(fs.readFileSync(`/tmp/tactica-${lang}.json`, 'utf8'));
  const b = await chromium.launch();
  const sizes = { full: [1200, 760], compact: [900, 760] };
  for (const [sn, [w, h]] of Object.entries(sizes)) {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    for (const [tab, html] of Object.entries(data)) {
      await p.setContent(`<!DOCTYPE html><html><head><style>${css}</style></head><body style="margin:0;font-family:Signika,system-ui,sans-serif"><div style="width:${w}px;height:${h}px;display:flex;flex-direction:column">${html}</div></body></html>`);
      await p.evaluate(() => { const r = document.querySelector('.dh-tx'); r.style.flex = '1'; r.classList.toggle('compact', r.clientWidth < 960); });
      await p.screenshot({ path: `docs/tactica-screens/${tab}-${sn}.png` });
    }
  }
  await b.close();
})();
