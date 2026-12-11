#!/usr/bin/env node
// MP-01 on co/ — visible map share, measured the way the guide defines it
// (§18.5, O19), with a place open.
//
// The repo's co-probe computes map share as an element-area ratio and samples
// only at load, when the panel is closed. Both are wrong for this rule: the
// guide samples a 32×32 grid and asks, at each point, whether the topmost
// *visually opaque* node is inside the map subtree — so the masthead, the
// filter row and a docked panel all count against the map, and the attribution
// costs points it is allowed to cost (MP-03). And a docked panel is exactly the
// state MP-01 is written for, so the panel is opened by a real pin click.
//
// usage: node .qa/co-mapshare.mjs [--base url] [--widths 901,960,1000,1024,1040]
//                                 [--heights 768] [--min 60]
// exit 1 when any width falls under --min.

import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : d; };
const BASE = arg('--base', 'http://127.0.0.1:5312/co/').replace(/\/$/, '');
const WIDTHS = arg('--widths', '390,768,901,960,1000,1024,1040,1100,1152,1280,1440').split(',').map(Number);
const HEIGHTS = arg('--heights', '844,1024,768,768,768,768,768,800,900,800,900').split(',').map(Number);
const MIN = Number(arg('--min', 60));

const SAMPLER = () => {
  const doc = document.documentElement;
  const vw = doc.clientWidth, vh = window.innerHeight;
  const mapEl = document.getElementById('coMap');
  const opaque = (el) => {
    const s = getComputedStyle(el);
    const bg = s.backgroundColor;
    const m = bg.match(/rgba?\(([^)]+)\)/);
    const a = m && m[1].split(',')[3] !== undefined ? parseFloat(m[1].split(',')[3]) : (bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent' ? 1 : 0);
    return a >= 0.5 || /^(IMG|CANVAS|VIDEO|SVG)$/.test(el.tagName) || (el.textContent || '').trim().length > 0;
  };
  let mapPts = 0, total = 0;
  const against = {};
  for (let iy = 0; iy < 32; iy++) {
    for (let ix = 0; ix < 32; ix++) {
      const x = (ix + 0.5) * vw / 32, y = (iy + 0.5) * vh / 32;
      const stack = document.elementsFromPoint(x, y);
      const top = stack.find(opaque);
      total++;
      if (!top) continue;
      if (mapEl.contains(top) || top.contains(mapEl)) { mapPts++; continue; }
      const key = top.tagName.toLowerCase() + (top.id ? '#' + top.id : '') + (typeof top.className === 'string' && top.className ? '.' + top.className.trim().split(/\s+/)[0] : '');
      against[key] = (against[key] || 0) + 1;
    }
  }
  const panel = document.getElementById('coPanel');
  const mapRect = mapEl.getBoundingClientRect();
  return {
    share: +(mapPts / total * 100).toFixed(1),
    mapPoints: mapPts,
    total,
    map: [Math.round(mapRect.width), Math.round(mapRect.height)],
    panelOpen: panel.classList.contains('co-panel--open'),
    panelWidth: panel.classList.contains('co-panel--open') ? Math.round(panel.getBoundingClientRect().width) : 0,
    against: Object.entries(against).sort((a, b) => b[1] - a[1]).slice(0, 5),
  };
};

const browser = await chromium.launch();
const faults = [];
const rows = [];

for (let i = 0; i < WIDTHS.length; i++) {
  const w = WIDTHS[i];
  const h = HEIGHTS[i] || HEIGHTS[HEIGHTS.length - 1];
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForTimeout(1100);

  const closed = await page.evaluate(SAMPLER);

  // open a place the way a reader does: click a real pin
  const pin = await page.evaluate(() => {
    const m = document.querySelector('.leaflet-interactive');
    if (!m) return null;
    const r = m.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  if (!pin) { rows.push({ w, h, error: 'no pin found' }); await page.close(); continue; }
  await page.mouse.click(pin.x, pin.y);
  await page.waitForTimeout(1600); // the flyTo is 1s; measure the settled state

  const open = await page.evaluate(SAMPLER);
  const fail = open.share < MIN;
  rows.push({ w, h, closed: closed.share, open: open.share, map: open.map, panel: open.panelWidth, against: open.against, fail });
  if (fail) faults.push({ w, h, share: open.share, map: open.map, panel: open.panelWidth, against: open.against });
  await page.close();
}

await browser.close();

console.log(`MP-01 §18.5 map share — ${BASE}  (minimum ${MIN}%)\n`);
console.log('width×height   closed   open    map        panel   verdict');
for (const r of rows) {
  if (r.error) { console.log(`${r.w}×${r.h}  ${r.error}`); continue; }
  console.log(
    `${String(r.w + '×' + r.h).padEnd(14)} ${String(r.closed + '%').padEnd(8)} ${String(r.open + '%').padEnd(7)} ${(r.map[0] + '×' + r.map[1]).padEnd(10)} ${String(r.panel || '-').padEnd(7)} ${r.fail ? 'FAIL' : 'ok'}`
  );
  if (r.fail) console.log(`               counted against the map: ${r.against.map(([k, v]) => `${k} ${v}`).join(' · ')}`);
}

if (faults.length) {
  console.log(`\n${faults.length} width(s) under ${MIN}% with a place open.`);
  process.exit(1);
}
console.log(`\nMP-01 clear at every measured width with a place open.`);
