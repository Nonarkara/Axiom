#!/usr/bin/env node
// .qa/arrow-orphan-probe.mjs — is the ▸ ever left alone on a line of its own?
//
// WHY THIS EXISTS
// The field band's two calls to action end in an arrow. The arrow is a separate
// span, so it is its own inline box, and the line may break between the label
// and the arrow. When it does, the arrow drops below the words and sits on a
// line containing nothing else: an orphan. It is a geometry fault, and it is
// locale-shaped — the label's length decides whether the last word and the
// arrow still fit, so a width that is clean in English can orphan in
// Vietnamese or Chinese.
//
// Padding and font-size tuning were tried first. They moved the orphan from
// one locale to another: 320 zh, 360 vi and 390 vi survived a 2px/2px squeeze,
// and the squeeze added a new orphan at 430 Thai. The fix that holds is
// structural — no break opportunity between the label and the arrow in the
// markup — and this probe is how that claim is checked rather than asserted.
//
// Usage:
//   node .qa/arrow-orphan-probe.mjs [--base http://127.0.0.1:5312] [--widths 320,360,390,430,560,768]
//
// Exit 0 = no orphan and no overflow at any measured width × locale.
// Exit 1 = at least one orphan or overflow; each is named.

import { chromium } from "playwright";

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const BASE = arg("--base", "http://127.0.0.1:5312").replace(/\/$/, "");
const WIDTHS = arg("--widths", "320,360,390,430,560,768").split(",").map(Number);
const LOCALES = arg("--locales", "en,th,ja,zh,ko,vi,ts").split(",");

// Runs in the page. An orphan is the arrow's box sitting entirely below the
// label's last line box; a strand is the arrow sitting on a line of its own
// choice but a long way from the last word. Both are the same fault seen from
// two sides: the arrow has stopped belonging to the words.
//
// The lines are read with a Range, not from the element. Where the button is a
// flex container the label span is a flex item, and a flex item reports ONE
// rect however many lines its text wrapped onto — so an element-based probe
// sees a single tidy box and reports the fault as clean. That is how the first
// version of this probe called the live site spotless.
const MEASURE = () => {
  const out = { buttons: [], band: null };
  const sec = document.querySelector("#groundTruth");
  if (!sec) return { missing: true };
  const band = sec.getBoundingClientRect();
  out.band = { w: Math.round(band.width), h: Math.round(band.height) };

  const btns = [...sec.querySelectorAll(".field-band__actions .btn")];
  btns.forEach((btn, i) => {
    const label = btn.querySelector("[data-i18n]");
    const tri = btn.querySelector(".tri");
    if (!label || !tri) { out.buttons.push({ i, missing: true }); return; }
    const bb = btn.getBoundingClientRect();
    const tb = tri.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(label);
    const lines = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
    if (!lines.length) { out.buttons.push({ i, missing: true }); return; }
    const last = lines[lines.length - 1];
    // The arrow shares the last line if its box overlaps that line's box
    // vertically. Anything else means it was pushed onto a line of its own.
    const sharesLastLine = tb.top < last.bottom - 0.5 && tb.bottom > last.top + 0.5;
    const orphan = !sharesLastLine;
    const gap = tb.left - last.right;
    // 24px is far more than the 6–8px the design allows between the last word
    // and its arrow; the strand this guards measured 95px.
    const strand = gap > 24;
    const overflow = tb.right > bb.right + 0.5 || bb.right > window.innerWidth + 0.5;
    out.buttons.push({
      i,
      text: label.textContent.trim().slice(0, 40),
      lines: lines.length,
      btnW: Math.round(bb.width),
      btnH: Math.round(bb.height),
      triRight: Math.round(tb.right),
      btnRight: Math.round(bb.right),
      gapToLastWord: Math.round(gap),
      orphan,
      strand,
      overflow,
    });
  });
  return out;
};

const browser = await chromium.launch({ args: ["--use-angle=metal"] });
let bad = 0;
const rows = [];

for (const w of WIDTHS) {
  for (const loc of LOCALES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 } });
    const page = await ctx.newPage();
    try {
      await page.goto(`${BASE}/?lang=${loc}`, { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForSelector("#heroMap", { timeout: 30000 });
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.waitForTimeout(1200);
      const m = await page.evaluate(MEASURE);
      if (m.missing) { console.log(`${w}px ${loc}: #groundTruth missing`); bad++; continue; }
      for (const b of m.buttons) {
        if (b.missing) continue;
        const flag = b.orphan ? "ORPHAN" : b.strand ? "STRAND" : b.overflow ? "OVERFLOW" : "ok";
        if (flag !== "ok") bad++;
        rows.push(`${String(w).padStart(4)}px ${loc}  btn${b.i + 1}  lines=${b.lines}  ${String(b.btnW).padStart(3)}×${String(b.btnH).padStart(2)}  gap=${String(b.gapToLastWord).padStart(4)}px  band=${m.band.h}  ${flag}${flag !== "ok" ? `  «${b.text}»` : ""}`);
      }
    } catch (e) {
      console.log(`${w}px ${loc}: ${String(e.message).split("\n")[0]}`);
      bad++;
    }
    await ctx.close();
  }
}
await browser.close();

console.log(rows.join("\n"));
console.log(`\n${rows.length} button measurements · ${bad} fault(s)`);
process.exit(bad ? 1 : 0);
