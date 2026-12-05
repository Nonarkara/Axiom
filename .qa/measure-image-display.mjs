// Measure what every shipped image actually occupies on screen.
//
// The heavy-image rule says to resize "to the largest displayed size". Guessing
// the displayed size from the CSS is how a crop gets cut wrong, so this reads
// it off the rendered page instead: the box the browser actually gave the
// image, at each width, in each surface.
//
//   node .qa/measure-image-display.mjs [--out .qa/image-display.json]
//
// The output is evidence, not a score. It records, per image: the largest
// rendered box seen across the widths, the source pixel size, and the ratio
// between them (so an over-large source is visible as a number).

import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const OUT = outIdx >= 0 ? args[outIdx + 1] : '.qa/image-display.json';

const SURFACES = [
  { name: 'axiom', url: 'http://127.0.0.1:5312/' },
  { name: 'axiomx', url: 'http://127.0.0.1:5311/' },
];
const WIDTHS = [1440, 390];

const browser = await chromium.launch();
const rows = [];

for (const surface of SURFACES) {
  for (const width of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(surface.url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(800);

    // Walk the page so lazy images enter the viewport and get laid out.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 700) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 60));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(500);

    const seen = await page.evaluate(() => {
      const out = [];
      for (const img of document.querySelectorAll('img')) {
        const src = img.getAttribute('src');
        if (!src || /^(https?:)?\/\//.test(src)) continue;
        const b = img.getBoundingClientRect();
        if (b.width <= 0 || b.height <= 0) continue;
        // A picture's <source> is what modern browsers fetch; the <img> src is
        // the fallback. Both are recorded: the file that ships is the one that
        // has to be the right size.
        const sources = [...img.closest('picture')?.querySelectorAll('source') || []]
          .map((s) => s.getAttribute('srcset'))
          .filter(Boolean);
        out.push({
          src,
          sources,
          displayW: Math.round(b.width),
          displayH: Math.round(b.height),
          naturalW: img.naturalWidth || 0,
          naturalH: img.naturalHeight || 0,
          complete: img.complete,
        });
      }
      return out;
    });

    for (const s of seen) {
      rows.push({ surface: surface.name, width, ...s });
    }
    await ctx.close();
  }
}

await browser.close();

// Collapse to one row per source path: the largest box wins, because that is
// the size the file has to survive.
const byPath = new Map();
for (const r of rows) {
  const paths = [r.src, ...r.sources];
  for (const p of paths) {
    const key = `${r.surface}:${p}`;
    const prev = byPath.get(key);
    if (!prev || r.displayW > prev.displayW) {
      byPath.set(key, {
        surface: r.surface,
        path: p,
        maxDisplayW: r.displayW,
        maxDisplayH: r.displayH,
        naturalW: r.naturalW,
        naturalH: r.naturalH,
        seenAt: r.width,
        source: r.src,
      });
    }
  }
}

const out = [...byPath.values()].sort((a, b) => a.path.localeCompare(b.path));
writeFileSync(OUT, JSON.stringify(out, null, 2));
console.log(`measured ${rows.length} image placements -> ${out.length} distinct paths`);
console.log(`written: ${OUT}`);
