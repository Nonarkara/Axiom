#!/usr/bin/env node
// MP-01 on co/ — visible map share, measured the way the guide defines it
// (§18.5 with O19's refinement), with a place open.
//
// The bare §18.5 sentence — "if the topmost visually opaque node is in the map
// subtree, it is a map point" — cannot charge the attribution or the zoom
// control, because Leaflet puts both INSIDE the map container. §18.5's own last
// line ("attribution costs points but must stay visible, MP-03") and O19
// ("docked panels and opaque overlays count against; transparent control
// wrappers and the map canvas itself do not") are the refinement that governs:
// the map canvas counts, an opaque control sitting on it does not.
//
// Two things this probe used to get wrong, and no longer does:
//   · it counted every node inside the map subtree as map, so the attribution
//     and the zoom control could never cost a point — the page passed on a
//     number that ignored the rule's own exception;
//   · it also accepted `top.contains(mapEl)`, which made an ANCESTOR of the map
//     (html, body) count as map. At 768×1024 that inflated the score from 62.5%
//     to 68.8% by counting blank paper as map.
//
// The sweep is a list of sizes, not widths with a positional height, because
// the share is a function of viewport height too: 1024×640 and 1280×720 are the
// two short landscape windows where the reading drops furthest.
//
// usage: node .qa/co-mapshare.mjs [--base url]
//                                 [--sizes 390x844,1024x640,...]
//                                 [--widths 390,768] [--heights 844,1024]
//                                 [--min 60]
// exit 1 when any size falls under --min.

import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : d; };
const BASE = arg('--base', 'http://127.0.0.1:5312/co/').replace(/\/$/, '');
const MIN = Number(arg('--min', 60));

const DEFAULT_SIZES = '320x568,390x844,768x1024,901x768,1024x640,1024x768,1152x768,1280x720,1440x900,1920x1080';
const SIZES = (() => {
  const sizes = arg('--sizes', DEFAULT_SIZES);
  if (sizes) return sizes.split(',').map((s) => s.split('x').map(Number));
  const widths = arg('--widths', '390,768').split(',').map(Number);
  const heights = arg('--heights', '844,1024').split(',').map(Number);
  return widths.map((w, i) => [w, heights[i] || heights[heights.length - 1]]);
})();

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
  // O19: the canvas counts, an opaque control on it does not. Leaflet keeps its
  // controls in .leaflet-control-container, which is why the bare subtree test
  // cannot tell them apart.
  const countsAsMap = (el) => el === mapEl || (mapEl.contains(el) && !el.closest('.leaflet-control-container'));

  let mapPts = 0, total = 0;
  const against = {};
  for (let iy = 0; iy < 32; iy++) {
    for (let ix = 0; ix < 32; ix++) {
      const x = (ix + 0.5) * vw / 32, y = (iy + 0.5) * vh / 32;
      const stack = document.elementsFromPoint(x, y);
      const top = stack.find(opaque);
      total++;
      if (!top) continue;
      if (countsAsMap(top)) { mapPts++; continue; }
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
    against: Object.entries(against).sort((a, b) => b[1] - a[1]).slice(0, 6),
  };
};

const browser = await chromium.launch();
const faults = [];
const rows = [];

for (const [w, h] of SIZES) {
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

console.log(`MP-01 §18.5 + O19 map share — ${BASE}  (minimum ${MIN}%)\n`);
console.log('width×height   closed   open    map        panel   verdict');
for (const r of rows) {
  if (r.error) { console.log(`${r.w}×${r.h}  ${r.error}`); continue; }
  console.log(
    `${String(r.w + '×' + r.h).padEnd(14)} ${String(r.closed + '%').padEnd(8)} ${String(r.open + '%').padEnd(7)} ${(r.map[0] + '×' + r.map[1]).padEnd(10)} ${String(r.panel || '-').padEnd(7)} ${r.fail ? 'FAIL' : 'ok'}`
  );
  if (r.fail) console.log(`               counted against the map: ${r.against.map(([k, v]) => `${k} ${v}`).join(' · ')}`);
}

if (faults.length) {
  console.log(`\n${faults.length} size(s) under ${MIN}% with a place open.`);
  process.exit(1);
}
console.log(`\nMP-01 clear at every measured size with a place open.`);
