#!/usr/bin/env node
// co/ — can the reader reach the panel's actions, and did fixing that cost
// the reader anything?
//
// .qa/co-taps.mjs scrolls every control into view before probing, which is
// right for hit area and blind to reachability: a button hidden behind the
// panel's own fold still "passes" because scrolling brings it into view. This
// probe measures the state the reader is actually in — a place is open, the
// page is where it was, nothing is scrolled — and asks two questions.
//
//   1. ACTIONS   Is each of Save / Directions fully visible inside the panel,
//                and does a click at its centre land on the button?
//   2. DISPLACED Is any other control the reader can operate covered by
//                something else where it is visible? A control that is simply
//                below the fold is fine — the reader scrolls. A control hidden
//                BEHIND another element is not: the reader cannot see that it
//                is there. The first version of the F1 fix made the action row
//                sticky inside the panel's scroller, which did exactly this to
//                the contact links (44 of 44px at 1024×640), and the first
//                version of this probe could not see it.
//
// The height sweep matters more than the width sweep here: the docked panel is
// pinned to the viewport, so the fold that hides the actions is a function of
// viewport HEIGHT, and a width-only sweep cannot see it.
//
// usage: node .qa/co-reach.mjs [--base url] [--sizes 1024x640,1024x768,...]
//                              [--undo]   put the actions back inside the
//                                         scroller, as they were before F1
//                              [--cover]  float the action row over the facts,
//                                         as the sticky version did
// exit 1 when an action is clipped or unreachable, or a visible control is
// covered by another element.

import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : d; };
const BASE = arg('--base', 'http://127.0.0.1:5312/co/').replace(/\/$/, '');
const SIZES = arg('--sizes', '901x768,960x768,1024x600,1024x640,1024x700,1024x768,1024x780,1152x768,1280x720,1280x800,1440x620,1440x900')
  .split(',').map((s) => s.split('x').map(Number));
const UNDO = process.argv.includes('--undo');
const COVER = process.argv.includes('--cover');

const MEASURE = () => {
  const panel = document.getElementById('coPanel');
  const inner = document.getElementById('coPanelInner');
  const facts = inner.querySelector('.co-place__facts');
  // The facts block is the scroller at ≥901px; below that nothing scrolls and
  // the block is simply the panel's content.
  const scroller = facts || inner;
  const pr = panel.getBoundingClientRect();
  const sr = scroller.getBoundingClientRect();

  const sel = (el) => {
    if (!el) return null;
    let s = el.tagName.toLowerCase();
    if (el.id) return s + '#' + el.id;
    const c = typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : '';
    return c ? s + '.' + c : s;
  };
  const label = (el) => (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 14);

  // What actually paints: an element's box clipped by every ancestor that
  // scrolls or hides its overflow. Measuring against the panel alone would
  // call a button "visible" when a scroller between them clips it away.
  const clipOf = (el) => {
    let c = { top: -Infinity, left: -Infinity, right: Infinity, bottom: Infinity };
    let n = el.parentElement;
    while (n) {
      const cs = getComputedStyle(n);
      if (/(auto|scroll|hidden|clip)/.test(`${cs.overflowX} ${cs.overflowY}`)) {
        const b = n.getBoundingClientRect();
        c = {
          top: Math.max(c.top, b.top),
          left: Math.max(c.left, b.left),
          right: Math.min(c.right, b.right),
          bottom: Math.min(c.bottom, b.bottom),
        };
      }
      n = n.parentElement;
    }
    return c;
  };

  const actions = [...inner.querySelectorAll('.co-place__btn')].map((el) => {
    const b = el.getBoundingClientRect();
    const c = clipOf(el);
    const top = Math.max(b.top, c.top);
    const bottom = Math.min(b.bottom, c.bottom);
    const visible = Math.max(0, Math.round(bottom - top));
    const cx = b.left + b.width / 2;
    const cy = (top + bottom) / 2;
    const hit = document.elementsFromPoint(cx, cy)[0];
    return {
      label: label(el),
      h: Math.round(b.height),
      visible,
      centreHitsButton: visible > 0 && !!hit && (hit === el || el.contains(hit)),
      centreTop: sel(hit),
    };
  });

  // Every other operable thing in the panel. Visible-and-covered is a fault;
  // below the fold is not.
  const others = [...inner.querySelectorAll('a[href], button, input, select, textarea')]
    .filter((el) => !el.classList.contains('co-place__btn'))
    .map((el) => {
      const b = el.getBoundingClientRect();
      const c = clipOf(el);
      const top = Math.max(b.top, c.top);
      const bottom = Math.min(b.bottom, c.bottom);
      const visible = Math.max(0, Math.round(bottom - top));
      if (visible <= 0) return { label: label(el), h: Math.round(b.height), visible: 0, covered: false, by: null };
      const hit = document.elementsFromPoint(b.left + b.width / 2, (top + bottom) / 2)[0];
      const covered = !(hit && (hit === el || el.contains(hit)));
      return { label: label(el), h: Math.round(b.height), visible, covered, by: covered ? sel(hit) : null };
    });

  return {
    scroller: facts ? 'div.co-place__facts' : 'div#coPanelInner',
    scrollerH: Math.round(sr.height),
    contentH: scroller.scrollHeight,
    overflow: scroller.scrollHeight - scroller.clientHeight,
    actions,
    others,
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
    // The pre-F1 arrangement: one scroller holding the facts AND the actions,
    // so a short window clips the actions at its fold. `display: contents`
    // dissolves the facts wrapper back into the panel inner.
    await page.addStyleTag({ content: '.co-place__facts { display: contents !important; } .co-panel__inner { overflow-y: auto !important; }' });
    await page.waitForTimeout(300);
  }
  if (COVER) {
    // The arrangement that actually shipped and was then withdrawn: the action
    // row lives inside the scrolling content and sticks to the bottom of the
    // scrollport, so whatever is at the bottom of the visible content — the
    // contact links — sits behind it.
    await page.evaluate(() => {
      const facts = document.querySelector('.co-place__facts');
      const actions = document.querySelector('.co-place__actions');
      if (facts && actions) facts.appendChild(actions);
      const style = document.createElement('style');
      style.textContent = '.co-place__actions { position: sticky; bottom: 0; z-index: 5; background: var(--co-card-bg); }';
      document.head.appendChild(style);
    });
    await page.waitForTimeout(300);
  }

  const m = await page.evaluate(MEASURE);
  const tag = UNDO ? '  [actions back inside the scroller]' : COVER ? '  [action row floating over the facts]' : '';
  console.log(
    `${String(w + 'x' + h).padEnd(10)} ${m.scroller} ${String(m.scrollerH).padStart(4)}px of ${String(m.contentH).padStart(4)}px content (overflow ${String(m.overflow).padStart(3)}px)${tag}`
  );
  for (const b of m.actions) {
    const ok = b.visible >= b.h && b.centreHitsButton;
    console.log(`    ${ok ? 'ok  ' : 'FAIL'} action     ${b.label.padEnd(12)} ${b.visible}px of ${b.h}px visible · centre hits ${b.centreHitsButton ? 'the button' : b.centreTop}`);
    if (!ok) faults.push({ w, h, what: `action "${b.label}" ${b.visible}px of ${b.h}px visible, centre hits ${b.centreTop}` });
  }
  for (const o of m.others) {
    if (o.visible <= 0) {
      console.log(`    ok   control    ${o.label.padEnd(12)} below the fold — not visible, not covered`);
      continue;
    }
    console.log(`    ${o.covered ? 'FAIL' : 'ok  '} control    ${o.label.padEnd(12)} ${o.visible}px visible · ${o.covered ? `covered by ${o.by}` : 'takes its own clicks'}`);
    if (o.covered) faults.push({ w, h, what: `control "${o.label}" is visible (${o.visible}px) but covered by ${o.by}` });
  }
  await page.close();
}

await browser.close();

if (faults.length) {
  console.log(`\n${faults.length} reach fault(s).`);
  for (const f of faults) console.log(`  ${f.w}x${f.h}  ${f.what}`);
  process.exit(1);
}
console.log('\nReach clear: both actions are fully visible and take their own clicks, and no visible control is covered by another element.');
