#!/usr/bin/env node
// .qa/tri-sweep.mjs — does every ▸ on the page still belong to its words?
//
// The field band had two faults of one kind: the arrow stranded a button-width
// away from the last word, and the arrow orphaned onto a line of its own. Both
// came from the arrow being a separate inline box next to the label. The same
// `<span class="tri">▸</span>` pattern is used by the hero's calls to action
// and by every system cell's link, so this asks the same question of all of
// them rather than of the one component that happened to be audited.
//
// Usage:
//   node .qa/tri-sweep.mjs [--base http://127.0.0.1:5312] [--widths 320,390,560,1024]
//
// Exit 0 = every visible arrow shares its label's last line and sits within
// 24px of the last word. Exit 1 = at least one does not; each is named.

import { chromium } from "playwright";

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const BASE = arg("--base", "http://127.0.0.1:5312").replace(/\/$/, "");
const WIDTHS = arg("--widths", "320,390,560,1024").split(",").map(Number);
const LOCALES = arg("--locales", "en,th,ja,zh,ko,vi,ts").split(",");

const MEASURE = () => {
  const out = [];
  const tris = [...document.querySelectorAll(".tri")];
  for (const tri of tris) {
    if (!tri.offsetParent && getComputedStyle(tri).position !== "fixed") continue;
    // The host is the arrow's own parent — the element that holds the words
    // the arrow belongs to. Climbing to the nearest anchor instead measured
    // every system cell's arrow against the cell's last line of body copy, and
    // reported 56 orphans on a page that has none.
    const host = tri.parentElement;
    if (!host) continue;
    // The label is the host's contents minus the arrow. Two ranges rather than
    // one, because a single range over the host includes the arrow's own text
    // rect — and then the arrow is compared against itself, every arrow looks
    // perfectly placed, and the sweep reports a stranded page as spotless.
    const tb = tri.getBoundingClientRect();
    const before = document.createRange();
    before.setStart(host, 0);
    before.setEndBefore(tri);
    const after = document.createRange();
    after.setStartAfter(tri);
    after.setEnd(host, host.childNodes.length);
    const rects = [...before.getClientRects(), ...after.getClientRects()]
      .filter((r) => r.width > 0.5 && r.height > 0.5);
    if (!rects.length) continue;
    const lines = rects;
    const last = lines[lines.length - 1];
    const shares = tb.top < last.bottom - 0.5 && tb.bottom > last.top + 0.5;
    const gap = tb.left - last.right;
    const cls = host.className || host.tagName.toLowerCase();
    const sec = host.closest("section[id]");
    out.push({
      where: `${sec ? `#${sec.id}` : "?"} .${String(cls).split(" ").slice(0, 2).join(".")}`,
      text: host.textContent.replace(/\s+/g, " ").trim().slice(0, 34),
      lines: lines.length,
      gap: Math.round(gap),
      orphan: !shares,
      strand: gap > 24,
    });
  }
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
      await page.waitForTimeout(1000);
      const list = await page.evaluate(MEASURE);
      for (const b of list) {
        const flag = b.orphan ? "ORPHAN" : b.strand ? "STRAND" : "ok";
        if (flag !== "ok") {
          bad++;
          rows.push(`${String(w).padStart(4)}px ${loc}  ${flag.padEnd(6)}  gap=${String(b.gap).padStart(4)}px  lines=${b.lines}  ${b.where}  «${b.text}»`);
        }
      }
    } catch (e) {
      console.log(`${w}px ${loc}: ${String(e.message).split("\n")[0]}`);
      bad++;
    }
    await ctx.close();
  }
}
await browser.close();
console.log(rows.length ? rows.join("\n") : "every visible ▸ shares its label's last line");
console.log(`\n${rows.length} fault(s) across ${WIDTHS.length} widths × ${LOCALES.length} locales`);
process.exit(bad ? 1 : 0);
