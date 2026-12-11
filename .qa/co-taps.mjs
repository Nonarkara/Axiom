#!/usr/bin/env node
// AX-02 on co/ — effective hit area of every control, measured the way the
// guide defines it (§18.4, O16): probe the centre ±21px in four directions and
// require all four to land on the element, a descendant, or an ancestor.
//
// A control may be visually small and still pass — the house pattern is an
// invisible ::after that grows the tap area while the bordered box keeps
// hugging its label. So this measures the hit area, never the visual rect, and
// it measures with a place open, because the panel's controls only exist then.
//
// usage: node .qa/co-taps.mjs [--base url] [--widths 390,1440]
// exit 1 when any control a finger would use is under 44px.

import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : d; };
const BASE = arg('--base', 'http://127.0.0.1:5312/co/').replace(/\/$/, '');
const WIDTHS = arg('--widths', '390,1440').split(',').map(Number);

const MEASURE = () => {
  const sel = (el) => {
    const parts = [];
    let n = el;
    while (n && n !== document.body && parts.length < 4) {
      let s = n.tagName.toLowerCase();
      if (n.id) { parts.unshift(s + '#' + n.id); break; }
      const c = (n.getAttribute('class') || '').trim().split(/\s+/).filter(Boolean)[0];
      if (c) s += '.' + c;
      parts.unshift(s);
      n = n.parentElement;
    }
    return parts.join('>');
  };
  // A tap activates the control only if the point lands on the control or
  // something inside it. Counting an ancestor as a hit is right for occlusion
  // (§18.2) and wrong here: a 13px link inside a tall panel would "pass" on
  // the panel's own background, which a finger cannot press.
  const hit = (el, x, y) => {
    const st = document.elementsFromPoint(x, y);
    return st.some((n) => n === el || el.contains(n));
  };
  const out = [];
  const controls = [...document.querySelectorAll('a,button,[role="button"],input,select,textarea')];
  for (const el of controls) {
    const b0 = el.getBoundingClientRect();
    if (b0.width <= 0 || b0.height <= 0) continue;
    // Bring it into view first. A control below the fold would otherwise pass
    // on probes that fall outside the viewport — the same artefact that made
    // the reference checker report three false S0s at 320px.
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
    const b = el.getBoundingClientRect();
    const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    const probes = [[cx - 21, cy], [cx + 21, cy], [cx, cy - 21], [cx, cy + 21]];
    const results = probes.map(([x, y]) => (x < 0 || y < 0 || x > innerWidth || y > innerHeight ? 'edge' : hit(el, x, y) ? 'hit' : 'miss'));
    const hit44 = results.every((r) => r === 'hit');
    const label = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 26);
    // AX-02 exempts inline text links from the tap floor (WCAG 2.5.8, guide
    // §15). An <a> that lays out inline and shares its parent with text nodes
    // is a link inside a sentence — the Leaflet attribution credit is one. It
    // is reported, never silently dropped, and it never decides the verdict.
    const cs = getComputedStyle(el);
    const hasTextSibling = [...el.parentElement.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const inlineTextLink = el.tagName === 'A' && cs.display === 'inline' && hasTextSibling;
    out.push({
      selector: sel(el),
      label,
      w: Math.round(b.width),
      h: Math.round(b.height),
      hit44,
      results: results.join(','),
      inlineTextLink,
      // a control below 24px fails outright; between 24 and 44 it needs the hit area
      hard: b.width < 24 || b.height < 24,
    });
  }
  window.scrollTo(0, 0);
  return out;
};

const browser = await chromium.launch();
const faults = [];

for (const w of WIDTHS) {
  const page = await browser.newPage({ viewport: { width: w, height: w < 700 ? 844 : 900 }, deviceScaleFactor: 1 });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForTimeout(1000);

  const pin = await page.evaluate(() => {
    const m = document.querySelector('.leaflet-interactive');
    if (!m) return null;
    const r = m.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  if (pin) { await page.mouse.click(pin.x, pin.y); await page.waitForTimeout(1500); }

  const rows = await page.evaluate(MEASURE);
  console.log(`\n@${w}px — ${rows.length} control(s), panel ${pin ? 'open' : 'CLOSED (no pin found)'}`);
  for (const r of rows) {
    const verdict = r.inlineTextLink
      ? 'exempt'
      : r.hit44 ? 'ok' : r.hard ? 'FAIL <24px' : 'FAIL <44px hit';
    console.log(`  ${verdict.padEnd(12)} ${String(r.w + '×' + r.h).padEnd(9)} ${r.selector.slice(0, 46).padEnd(48)} ${r.label.padEnd(28)} ${r.results}${r.inlineTextLink ? '  (inline text link, AX-02 / WCAG 2.5.8)' : ''}`);
    if (!r.hit44 && !r.inlineTextLink) faults.push({ w, ...r });
  }
  await page.close();
}

await browser.close();

if (faults.length) {
  console.log(`\n${faults.length} control(s) under a 44px effective hit area.`);
  process.exit(1);
}
console.log('\nAX-02 clear: every control on co/ has a 44px effective hit area.');
