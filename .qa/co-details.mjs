#!/usr/bin/env node
// co/ — the four findings that are about the panel's content rather than its
// geometry: TH-01 (Thai with no lang ancestor), TH-02 (Thai line-height),
// the nested-scroller task cost, and MO-07 (the flyTo ignoring reduced motion).
//
// Each is measured in the state it happens in: a place is open, because the
// Thai name, the address and the actions only exist then.
//
// usage: node .qa/co-details.mjs [--base url] [--widths 390,1440]
// exit 1 on any fault.

import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : d; };
const BASE = arg('--base', 'http://127.0.0.1:5312/co/').replace(/\/$/, '');
const WIDTHS = arg('--widths', '390,1440').split(',').map(Number);
const THAI = /[\u0E00-\u0E7F]/;

const DETAILS = () => {
  const THAI = /[\u0E00-\u0E7F]/;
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
  const out = { thai: [], panel: null, actions: null };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walk.nextNode())) {
    const t = n.textContent;
    if (!THAI.test(t)) continue;
    const el = n.parentElement;
    const s = getComputedStyle(el);
    const fs = parseFloat(s.fontSize);
    const lh = parseFloat(s.lineHeight) || fs * 1.2;
    const langOk = !!el.closest('[lang="th"],[lang^="th-"]');
    const heading = /^(H1|H2|H3|H4)$/.test(el.tagName);
    out.thai.push({
      selector: sel(el),
      text: t.trim().slice(0, 30),
      langOk,
      ratio: +(lh / fs).toFixed(2),
      floor: heading ? 1.3 : 1.5,
      fontSize: fs,
    });
  }
  const inner = document.getElementById('coPanelInner');
  const panel = document.getElementById('coPanel');
  if (inner && panel.classList.contains('co-panel--open')) {
    // The facts block is the scroller at ≥901px and the actions sit below it as
    // a sibling. Measuring the panel inner alone would report "no scroller" for
    // a panel that does scroll, so measure whatever actually scrolls.
    const scroller = inner.querySelector('.co-place__facts') || inner;
    const cs = getComputedStyle(scroller);
    out.panel = {
      scroller: scroller === inner ? 'div#coPanelInner' : 'div.co-place__facts',
      overflowY: cs.overflowY,
      clientHeight: scroller.clientHeight,
      scrollHeight: scroller.scrollHeight,
      nestedScroller: scroller.scrollHeight > scroller.clientHeight + 1 && /(auto|scroll)/.test(cs.overflowY),
    };
  }
  const save = document.querySelector('[data-action="save"]') || document.querySelector('.co-place__btn');
  if (save) {
    const b = save.getBoundingClientRect();
    out.actions = { top: Math.round(b.top), bottom: Math.round(b.bottom), vh: window.innerHeight, inFirstScreen: b.top >= 0 && b.bottom <= window.innerHeight };
  }
  return out;
};

const browser = await chromium.launch();
const faults = [];

for (const w of WIDTHS) {
  const h = w < 700 ? 844 : 900;

  // ── motion: does the flyTo honour the reader's preference? ──
  for (const reduce of [false, true]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: reduce ? 'reduce' : 'no-preference' });
    const page = await ctx.newPage();
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.waitForTimeout(1000);
    const pin = await page.evaluate(() => {
      const m = document.querySelector('.leaflet-interactive');
      if (!m) return null;
      const r = m.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    if (pin) {
      await page.mouse.click(pin.x, pin.y);
      const seen = new Set();
      for (let i = 0; i < 22; i++) {
        // Leaflet animates the zoom on .leaflet-zoom-animated, not on the map
        // pane: the pane's own transform stays identity for the whole flight.
        const t = await page.evaluate(() => [...document.querySelectorAll('.leaflet-zoom-animated')].map((el) => getComputedStyle(el).transform).join('|'));
        seen.add(t);
        await page.waitForTimeout(60);
      }
      const count = seen.size;
      const ok = reduce ? count <= 2 : true;
      console.log(`@${w}  flyTo with prefers-reduced-motion:${reduce ? 'reduce' : 'no-preference'} — ${count} distinct map-pane transform(s)${reduce ? (ok ? '  ok' : '  FAIL: the pan still animates') : ''}`);
      if (reduce && !ok) faults.push({ w, what: `the flyTo still animates under reduced motion (${count} distinct transforms)` });
    }

    if (reduce) {
      // ── language, line-height, reach — measured with the place open ──
      await page.waitForTimeout(600);
      const d = await page.evaluate(DETAILS);
      console.log(`@${w}  Thai nodes: ${d.thai.length}`);
      for (const t of d.thai) {
        const bad = !t.langOk || t.ratio < t.floor;
        console.log(`     ${bad ? 'FAIL' : 'ok  '} ${t.selector.slice(0, 44).padEnd(46)} lang=${t.langOk ? 'th' : 'NONE'} ratio=${t.ratio} (floor ${t.floor}) ${t.fontSize}px  "${t.text}"`);
        if (!t.langOk) faults.push({ w, what: `TH-01: Thai with no lang ancestor — ${t.selector} "${t.text}"` });
        if (t.ratio < t.floor) faults.push({ w, what: `TH-02: Thai line-height ${t.ratio} under ${t.floor} — ${t.selector}` });
      }
      if (d.panel) {
        console.log(`@${w}  ${d.panel.scroller}: ${d.panel.clientHeight}px visible of ${d.panel.scrollHeight}px, overflow-y ${d.panel.overflowY}, nested scroller: ${d.panel.nestedScroller}`);
        if (d.panel.nestedScroller) faults.push({ w, what: `the panel is still a nested scroller (${d.panel.clientHeight}px of ${d.panel.scrollHeight}px)` });
      } else {
        console.log(`@${w}  panel: not open`);
        faults.push({ w, what: 'the panel did not open on a pin click' });
      }
      if (d.actions) console.log(`@${w}  first action at y=${d.actions.top}..${d.actions.bottom} of ${d.actions.vh} — in first screen: ${d.actions.inFirstScreen}`);
    }
    await ctx.close();
  }
}

await browser.close();

if (faults.length) {
  console.log('\nFAULTS');
  for (const f of faults) console.log(`  @${f.w}  ${f.what}`);
  process.exit(1);
}
console.log('\nco/ details clear: Thai is attributed and set at a readable leading, the panel is not a nested scroller, and the pan stops when the reader asks it to.');
