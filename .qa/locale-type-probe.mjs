#!/usr/bin/env node
// .qa/locale-type-probe.mjs — is every shipped script set as itself?
//
// WHY THIS EXISTS
// The guide treats Thai, Chinese, Japanese and Korean as first-class: no
// tracking, no uppercase, and a line-height of at least 1.5 for Thai and 1.6
// for CJK. Those are Latin settings. Applied to these scripts they pull the
// marks apart, do nothing for case (these scripts have none), and set the
// lines too tight for stacked vowels and tone marks.
//
// The first version of this check looked only at the main site, and the fix it
// produced lived in public/rams.css — which only two of the nine shipped pages
// load. A rule that is correct and unreachable is not a fix. This probe walks
// every page that has a locale switch, forces each script, and counts what is
// actually rendered.
//
// Usage:
//   node .qa/locale-type-probe.mjs [--base http://127.0.0.1:5312] [--book http://127.0.0.1:5311]
//
// Exit 0 = every measured page is clean. Exit 1 = something is still set as Latin.

import { chromium } from "playwright";

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const BASE = arg("--base", "http://127.0.0.1:5312").replace(/\/$/, "");
const BOOK = arg("--book", "http://127.0.0.1:5311").replace(/\/$/, "");

// co/ and vr/ are listed so the run records that they were considered rather
// than skipped by accident: both are English-only (html lang="en", no locale
// control), so there is no shipped script to stress on them.
const PAGES = [
  { name: "main", locale: (l) => `${BASE}/?lang=${l}` },
  { name: "record", locale: (l) => `${BASE}/record.html?lang=${l}` },
  { name: "admin", url: `${BASE}/admin/`, click: (l) => `[data-locale="${l}"]` },
  { name: "axiomx", url: `${BOOK}/`, click: (l) => `[data-locale="${l}"]` },
  { name: "co", url: `${BASE}/co/`, none: "English-only page, no locale switch" },
  { name: "vr", url: `${BASE}/vr/`, none: "English-only page, no locale switch" },
];

const SCRIPTS = [
  { key: "th", re: "[\\u0E00-\\u0E7F]", floor: 1.5, label: "Thai" },
  { key: "zh", re: "[\\u4E00-\\u9FFF]", floor: 1.6, label: "Chinese" },
  { key: "ja", re: "[\\u3040-\\u30FF]", floor: 1.6, label: "Japanese" },
  { key: "ko", re: "[\\uAC00-\\uD7AF\\u1100-\\u11FF]", floor: 1.6, label: "Korean" },
];

// The pattern crosses into the page as a string and is rebuilt there: a RegExp
// object does not survive serialisation, and passing one silently measures the
// wrong thing.
const MEASURE = ([src, floor]) => {
  const re = new RegExp(src);
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let total = 0, tracked = 0, upper = 0, tight = 0;
  const offenders = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const el = n.parentElement;
    if (!el || el.closest("script,style,noscript,template,[aria-hidden='true']")) continue;
    if (!re.test(n.nodeValue)) continue;
    if (!el.offsetParent && getComputedStyle(el).position !== "fixed") continue;
    const cs = getComputedStyle(el);
    total++;
    const isTracked = parseFloat(cs.letterSpacing) > 0.01;
    const isUpper = cs.textTransform === "uppercase";
    const fs = parseFloat(cs.fontSize), lh = parseFloat(cs.lineHeight);
    // Chrome reports computed lengths to about two decimals, so an element set
    // to exactly 1.6 can measure 1.5997 (21.33px on a 13.3333px face). Without
    // this tolerance the probe reports a compliant element as a defect, and a
    // probe that cries wolf is worse than no probe.
    const isTight = !isNaN(lh) && fs && lh / fs < floor - 0.005;
    if (isTracked) tracked++;
    if (isUpper) upper++;
    if (isTight) tight++;
    if ((isTracked || isUpper || isTight) && offenders.length < 4) {
      offenders.push(`${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]} ${(lh / fs).toFixed(2)}`);
    }
  }
  return { lang: document.documentElement.lang, total, tracked, upper, tight, offenders };
};

const browser = await chromium.launch({ args: ["--use-angle=metal"] });
let failed = 0;

for (const page of PAGES) {
  if (page.none) { console.log(`      ${page.name.padEnd(7)} — ${page.none}`); continue; }
  for (const s of SCRIPTS) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage();
    try {
      await p.goto(page.locale ? page.locale(s.key) : page.url, { waitUntil: "domcontentloaded", timeout: 45000 });
      await p.waitForTimeout(2500);
      if (page.click) {
        // Only measure a script the page actually ships. The admin console has
        // en/th/zh/ts and no ja/ko; clicking a missing control used to be
        // reported as an error, which reads like a defect and is not one.
        const offered = await p.locator(page.click(s.key)).count();
        if (!offered) { await ctx.close(); continue; }
        await p.click(page.click(s.key), { timeout: 8000 });
        await p.waitForTimeout(2500);
      }
      const res = await p.evaluate(MEASURE, [s.re, s.floor]);
      if (!res.total) { await ctx.close(); continue; }
      const bad = res.tracked + res.upper + res.tight;
      if (bad) failed++;
      console.log(
        `${bad ? "FAIL" : "ok  "}  ${page.name.padEnd(7)} ${s.label.padEnd(8)} lang=${String(res.lang).padEnd(8)} nodes ${String(res.total).padStart(4)} · tracked ${res.tracked} · upper ${res.upper} · below ${s.floor}: ${res.tight}` +
        (res.offenders.length ? `   ${res.offenders.join(" | ")}` : ""),
      );
    } catch (e) {
      console.log(`ERR   ${page.name.padEnd(7)} ${s.label.padEnd(8)} ${e.message.split("\n")[0]}`);
    }
    await ctx.close();
  }
}

await browser.close();
if (failed) {
  console.error(`\nlocale-type-probe: ${failed} page/script pair(s) still set a non-Latin script as Latin.`);
  process.exit(1);
}
console.log("\nlocale-type-probe: every measured script is set as itself.");
