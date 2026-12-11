#!/usr/bin/env node
// .qa/lang-attribution-probe.mjs — is every script announced as itself?
//
// WHY THIS EXISTS
// A locale bundle can put a Thai place name inside a Korean block. The markup
// then says lang="ko" while the reader sees Thai, and three things follow: the
// Thai/CJK type reset that keeps stacked vowels and tone marks readable is
// applied to text that needs the other one, the browser picks a face for the
// wrong script, and a screen reader announces Thai with a Korean voice.
//
// The type probe (.qa/locale-type-probe.mjs) asks whether each script is SET
// correctly. This one asks whether it is ATTRIBUTED correctly, which is the
// thing that decides which reset applies in the first place.
//
// Usage:
//   node .qa/lang-attribution-probe.mjs [--base http://127.0.0.1:5312] [--book http://127.0.0.1:5311]
//
// Exit 0 = every measured text node is announced as the script it is written
// in. Exit 1 = at least one is not; each is named with its effective lang.

import { chromium } from "playwright";

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const BASE = arg("--base", "http://127.0.0.1:5312").replace(/\/$/, "");
const BOOK = arg("--book", "http://127.0.0.1:5311").replace(/\/$/, "");

const PAGES = [
  { name: "main", locale: (l) => `${BASE}/?lang=${l}` },
  { name: "record", locale: (l) => `${BASE}/record.html?lang=${l}` },
  { name: "admin", url: `${BASE}/admin/`, click: (l) => `[data-locale="${l}"]` },
  { name: "axiomx", url: `${BOOK}/`, click: (l) => `[data-locale="${l}"]` },
];

const LOCALES = ["en", "th", "zh", "ja", "ko", "vi", "ts"];

// Which lang values may contain which script. Han is shared by Chinese,
// Japanese and Korean, so any of the three is correct for it.
const SCRIPTS = [
  { key: "th", re: "[\\u0E00-\\u0E7F]", ok: ["th"], label: "Thai" },
  { key: "kana", re: "[\\u3040-\\u30FF]", ok: ["ja"], label: "Kana" },
  { key: "hangul", re: "[\\uAC00-\\uD7AF\\u1100-\\u11FF]", ok: ["ko"], label: "Hangul" },
  { key: "han", re: "[\\u4E00-\\u9FFF]", ok: ["zh", "ja", "ko"], label: "Han" },
];

// The pattern crosses into the page as a string and is rebuilt there: a RegExp
// object does not survive serialisation, and passing one silently measures the
// wrong thing.
const MEASURE = (srcs) => {
  const scripts = srcs.map((s) => ({ ...s, rx: new RegExp(s.re) }));
  const effectiveLang = (el) => {
    let n = el;
    while (n && n.nodeType === 1) {
      const l = n.getAttribute && n.getAttribute("lang");
      if (l) return l.toLowerCase();
      n = n.parentElement;
    }
    return (document.documentElement.getAttribute("lang") || "").toLowerCase();
  };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const found = [];
  const seen = new Set();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!el || el.closest("script,style,noscript,template,[aria-hidden='true']")) continue;
    // Source code is announced in the document's language by convention, and a
    // code sample legitimately contains literals in every shipped language —
    // the admin console's TypeScript preview shows the locale union. Flagging
    // those would make this probe cry wolf on a page that is correct.
    if (el.closest("pre,code")) continue;
    if (!el.getClientRects().length) continue;
    const text = node.nodeValue.trim();
    if (!text || text.length < 2) continue;
    const lang = effectiveLang(el);
    for (const s of scripts) {
      if (!s.rx.test(text)) continue;
      if (s.ok.some((o) => lang.startsWith(o))) continue;
      const key = `${s.key}|${lang}|${text.slice(0, 24)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      found.push({
        script: s.label,
        lang: lang || "(none)",
        text: text.slice(0, 42),
        at: `${el.tagName.toLowerCase()}${el.className ? "." + String(el.className).split(" ")[0] : ""}`,
      });
    }
  }
  return found;
};

const browser = await chromium.launch({ args: ["--use-angle=metal"] });
let bad = 0;
const rows = [];

for (const page of PAGES) {
  for (const loc of LOCALES) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage();
    try {
      if (page.locale) {
        await p.goto(page.locale(loc), { waitUntil: "domcontentloaded", timeout: 60000 });
      } else {
        await p.goto(page.url, { waitUntil: "domcontentloaded", timeout: 60000 });
        const btn = p.locator(page.click(loc));
        if (await btn.count()) await btn.first().click();
      }
      await p.waitForTimeout(1400);
      await p.evaluate(() => document.fonts.ready.then(() => undefined));
      const hits = await p.evaluate(MEASURE, SCRIPTS);
      for (const h of hits) {
        bad++;
        rows.push(`  ${page.name.padEnd(7)} ${loc}  ${h.script.padEnd(7)} inside lang="${h.lang}"  ${h.at}  «${h.text}»`);
      }
    } catch (e) {
      rows.push(`  ${page.name} ${loc}: ${String(e.message).split("\n")[0]}`);
      bad++;
    }
    await ctx.close();
  }
}
await browser.close();

console.log(rows.length ? rows.join("\n") : "every measured text node is announced as the script it is written in");
console.log(`\n${bad} misattributed node(s) across ${PAGES.length} pages × ${LOCALES.length} locales`);
process.exit(bad ? 1 : 0);
