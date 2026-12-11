#!/usr/bin/env node
// co/ — can the reader reach the panel's two actions?
//
// .qa/co-taps.mjs scrolls every control into view before probing, which is
// right for hit area and blind to reachability: a button hidden behind the
// panel's own fold still "passes" because scrolling brings it into view. This
// probe measures the state the reader is actually in — a place is open, the
// page is where it was, nothing is scrolled — and asks two questions per
// button: how much of it is visible inside the panel's scrollport, and what
// does a click at its centre actually hit.
//
// The height sweep matters more than the width sweep here: the docked panel is
// pinned to the viewport, so the fold that hides the actions is a function of
// viewport HEIGHT, and a width-only sweep cannot see it.
//
// usage: node .qa/co-reach.mjs [--base url] [--sizes 1024x640,1024x768,...]
//                              [--undo]  inject CSS that removes the sticky row
// exit 1 when an action is clipped or its centre is taken by something else.

import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : d; };
const BASE = arg('--base', 'http://127.0.0.1:5312/co/').replace(/\/$/, '');
const SIZES = arg('--sizes', '901x768,960x768,1024x640,1024x700,1024x768,1024x780,1152x768,1280x720,1280x800,1440x900')
  .split(',').map((s) => s.split('x').map(Number));
const UNDO = process.argv.includes('--undo');

const MEASURE = () => {
  const inner = document.getElementById('coPanelInner');
  const ip = inner.getBoundingClientRect();
  const out = [];
  for (const el of inner.querySelectorAll('.co-place__btn')) {
    const b = el.getBoundingClientRect();
    const visibleTop = Math.max(b.top, ip.top);
    const visibleBottom = Math.min(b.bottom, ip.bottom);
    const visible = Math.max(0, Math.round(visibleBottom - visibleTop));
    const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    const stack = document.elementsFromPoint(cx, cy);
    const top = stack[0];
    const centreHitsButton = !!top && (top === el || el.contains(top));
    out.push({
      label: (el.textContent || '').trim().slice(0, 12),
      h: Math.round(b.height),
      visible,
      centreHitsButton,
      centreTop: top ? top.tagName.toLowerCase() + (top.id ? '#' + top.id : '') + (typeof top.className === 'string' && top.className ? '.' + top.className.trim().split(/\s+/)[0] : '') : null,
      sticky: getComputedStyle(el.parentElement).position,
    });
  }
  return {
    innerH: Math.round(ip.height),
    contentH: inner.scrollHeight,
    overflow: inner.scrollHeight - inner.clientHeight,
    scrollable: inner.scrollHeight > inner.clientHeight + 1,
    buttons: out,
  };
};

const browser = await chromium.launch();
const faults = [];

for (const [w, h] of SIZES) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForTimeout(1000);
  const pin = await page.evaluate(() => {
    const m = document.querySelector('.leaflet-interactive');
    if (!m) return null;
    const r = m.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  if (!pin) { console.log(`${w}x${h}  no pin`); await page.close(); continue; }
  await page.mouse.click(pin.x, pin.y);
  await page.waitForTimeout(1500);
  if (UNDO) {
    await page.addStyleTag({ content: '.co-place__actions { position: static !important; }' });
    await page.waitForTimeout(300);
  }

  const m = await page.evaluate(MEASURE);
  const bad = m.buttons.filter((b) => b.visible < b.h || !b.centreHitsButton);
  console.log(
    `${String(w + 'x' + h).padEnd(10)} inner ${String(m.innerH).padStart(4)}px of ${String(m.contentH).padStart(4)}px content (overflow ${String(m.overflow).padStart(3)}px)${UNDO ? '  [sticky undone]' : ''}`
  );
  for (const b of m.buttons) {
    const ok = b.visible >= b.h && b.centreHitsButton;
    console.log(`    ${ok ? 'ok  ' : 'FAIL'} ${b.label.padEnd(12)} ${b.visible}px of ${b.h}px visible · centre hits ${b.centreHitsButton ? 'the button' : b.centreTop} · row ${b.sticky}`);
    if (!ok) faults.push({ w, h, ...b });
  }
  await page.close();
}

await browser.close();

if (faults.length) {
  console.log(`\n${faults.length} action button(s) clipped or unreachable.`);
  process.exit(1);
}
console.log('\nReach clear: both panel actions are fully visible and take their own clicks at every measured size.');
