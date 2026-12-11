#!/usr/bin/env node
// FM-01 — iOS focus zoom. Every input/select/textarea that a finger can focus
// must compute to >=16px at phone widths, or Safari zooms the page on focus and
// the layout bleeds.
//
// This probe does NOT just read font-size: it reports whether the field can
// actually take focus (visible, enabled, not in a closed dialog). A disabled
// field or a field inside a closed <dialog> cannot zoom anything, so the
// finding would be noise. The dialog case is measured twice — closed and open —
// because the reader opens on tap and its page field is then live.
//
// usage: node .qa/fm01-probe.mjs [--base http://127.0.0.1:5312] [--width 390]
// exit 1 when any focusable field is under 16px.

import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : d; };
const BASE = arg('--base', 'http://127.0.0.1:5312').replace(/\/$/, '');
const WIDTH = Number(arg('--width', 390));
// --book points the same probe at the reading room, which shares research.css
// but is its own surface with its own masthead and its own reader.
const BOOK = process.argv.includes('--book');

const PAGES = BOOK
  ? [{ name: 'book', path: '/' }]
  : [
      { name: 'index', path: '/' },
      { name: 'record', path: '/record.html' },
      { name: 'admin', path: '/admin/index.html' },
      { name: 'co', path: '/co/' },
    ];

const COLLECT = () => {
  const out = [];
  const sel = (el) => {
    const parts = [];
    let n = el;
    while (n && n !== document.body && parts.length < 5) {
      let s = n.tagName.toLowerCase();
      if (n.id) { parts.unshift(s + '#' + n.id); break; }
      const cls = (n.getAttribute('class') || '').trim().split(/\s+/).filter(Boolean)[0];
      if (cls) s += '.' + cls;
      parts.unshift(s);
      n = n.parentElement;
    }
    return parts.join('>');
  };
  for (const el of document.querySelectorAll('input,select,textarea')) {
    const cs = getComputedStyle(el);
    const b = el.getBoundingClientRect();
    const inClosedDialog = !!el.closest('dialog:not([open])');
    const disabled = el.disabled || el.getAttribute('aria-disabled') === 'true';
    const hidden = el.type === 'hidden' || cs.display === 'none' || cs.visibility === 'hidden';
    const zeroBox = b.width < 1 || b.height < 1;
    // focusable = a finger can put the caret in it and Safari will zoom
    const focusable = !disabled && !hidden && !inClosedDialog && !zeroBox;
    out.push({
      selector: sel(el),
      type: el.getAttribute('type') || el.tagName.toLowerCase(),
      fontSize: parseFloat(cs.fontSize),
      w: Math.round(b.width),
      h: Math.round(b.height),
      disabled,
      inClosedDialog,
      zeroBox,
      focusable,
    });
  }
  return out;
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: WIDTH, height: 844 }, deviceScaleFactor: 1 });
const faults = [];
const rows = [];

for (const p of PAGES) {
  const url = BASE + p.path;
  const resp = await page.goto(url, { waitUntil: 'load' });
  if (!resp || resp.status() >= 400) { rows.push({ page: p.name, error: 'HTTP ' + (resp && resp.status()) }); continue; }
  await page.waitForTimeout(700);

  for (const pass of ['closed', 'open']) {
    if (pass === 'open') {
      // open every dialog on the page so fields that only exist once a sheet is
      // up are measured in the state a reader actually meets them in
      const opened = await page.evaluate(() => {
        let n = 0;
        for (const d of document.querySelectorAll('dialog')) {
          try { d.showModal(); n++; } catch { try { d.setAttribute('open', ''); n++; } catch {} }
        }
        return n;
      });
      if (!opened) continue;
      await page.waitForTimeout(500);
    }
    for (const f of await page.evaluate(COLLECT)) {
      const bad = f.focusable && f.fontSize < 16;
      rows.push({ page: p.name, pass, ...f, fault: bad });
      if (bad) faults.push({ page: p.name, pass, selector: f.selector, fontSize: f.fontSize, w: f.w, h: f.h });
    }
  }
  // close anything we opened so the next page starts clean
  await page.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) { try { d.close(); } catch { d.removeAttribute('open'); } } });
}

await browser.close();

const pad = (s, n) => String(s).padEnd(n);
console.log(`FM-01 probe — ${BASE} @${WIDTH}px\n`);
console.log(pad('page', 8) + pad('pass', 7) + pad('selector', 46) + pad('font', 6) + pad('box', 9) + pad('focus', 6) + 'verdict');
for (const r of rows) {
  if (r.error) { console.log(pad(r.page, 8) + r.error); continue; }
  const box = r.w + 'x' + r.h;
  console.log(
    pad(r.page, 8) + pad(r.pass, 7) + pad(r.selector.slice(0, 44), 46) + pad(r.fontSize, 6) + pad(box, 9) +
    pad(r.focusable ? 'yes' : 'no', 6) + (r.fault ? 'FAULT <16px' : r.focusable ? 'ok' : 'n/a (' + (r.disabled ? 'disabled' : r.inClosedDialog ? 'closed dialog' : r.zeroBox ? 'zero box' : 'hidden') + ')')
  );
}

console.log(`\n${rows.filter((r) => r.focusable).length} focusable field(s) measured, ${faults.length} under 16px.`);
if (faults.length) {
  console.log('\nFAULTS');
  for (const f of faults) console.log(`  ${f.page} (${f.pass}) ${f.selector} — ${f.fontSize}px, ${f.w}x${f.h}`);
  process.exit(1);
}
console.log('FM-01 clear.');
