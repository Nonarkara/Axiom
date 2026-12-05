// Measure the reading-room art plates: what box the browser actually gives
// each plate image, at each width.
//
// The reading room loads a plate's art when the plate is opened, so a plain
// page load never sees them. This walks the catalogue, opens each plate, and
// reads the rendered box.
//
//   node .qa/measure-art-display.mjs [--out .qa/art-display.json]

import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const OUT = outIdx >= 0 ? args[outIdx + 1] : '.qa/art-display.json';
const BASE = process.env.AXIOMX_URL || 'http://127.0.0.1:5311/';

const browser = await chromium.launch();
const rows = [];

for (const width of [1440, 390]) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});

  // The plate ids come from the data file, so this measures every plate that
  // has art rather than a sample.
  const ids = await page.evaluate(async () => {
    await import('/plates.js').catch(() => {});
    return Object.keys(window.AXIOM_PLATES || {});
  }).catch(() => []);

  // Only the plates that need measuring — pass a comma-separated list of ids
  // in AXIOMX_PLATES, or measure all of them.
  const only = (process.env.AXIOMX_PLATES || '').split(',').map((s) => s.trim()).filter(Boolean);
  const wanted = only.length ? ids.filter((id) => only.includes(id)) : ids;

  for (const id of wanted) {
    await page.goto(`${BASE}#${id}`, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(350);
    const box = await page.evaluate(() => {
      const img = document.querySelector('.plate-img, .hero-img');
      if (!img) return null;
      const b = img.getBoundingClientRect();
      return {
        cls: img.className,
        src: img.getAttribute('src'),
        displayW: Math.round(b.width),
        displayH: Math.round(b.height),
        naturalW: img.naturalWidth || 0,
        naturalH: img.naturalHeight || 0,
        complete: img.complete,
      };
    }).catch(() => null);
    if (box && box.displayW > 0) rows.push({ id, width, ...box });
  }
  await ctx.close();
}

await browser.close();

const byId = new Map();
for (const r of rows) {
  const prev = byId.get(r.id);
  if (!prev || r.displayH > prev.displayH) byId.set(r.id, r);
}

const out = [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
writeFileSync(OUT, JSON.stringify(out, null, 2));
console.log(`measured ${rows.length} placements -> ${out.length} plates`);
console.log(`written: ${OUT}`);
