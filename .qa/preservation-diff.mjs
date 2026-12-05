#!/usr/bin/env node
// .qa/preservation-diff.mjs — §13.5 of the slop field guide, made checkable.
//
// WHAT IT DOES
// Renders the tree BEFORE a change and the tree AFTER it, extracts the same
// inventory from both, and asserts that the repair took nothing away:
//
//   (a) no heading removed
//   (b) no product fact removed (numbers with units, counts, dates)
//   (c) no feature / CTA label removed
//   (d) section order unchanged
//   (e) anything that moved is still reachable (in the DOM, or behind a
//       disclosure the reader can open)
//
// WHY IT RENDERS INSTEAD OF PARSING
// A repair can delete content that was never in the HTML — a fact the page's
// own script draws into the DOM, a label that only exists once the catalogue
// is built. The inventory is taken from the rendered DOM, so what is compared
// is what a reader was shown.
//
// WHY IT RENDERS THE SAME PAGE TWICE PER TREE
// Some of this site is alive on purpose: the rotating headline, the HUD
// readouts, the tour. A fragment that changes between two loads of the SAME
// tree is live, and comparing it would report a removal that never happened.
// Every tree is loaded twice and only fragments stable across its own two
// loads are compared. What that costs in time, it buys in truth.
//
// The packet it writes (guide §13.2):
//   slop-out/<date>-<host>/inventory-before.json
//   slop-out/<date>-<host>/inventory-after.json
//   slop-out/<date>-<host>/preservation-diff.json
//   slop-out/<date>-<host>/before-390.png  before-1440.png
//   slop-out/<date>-<host>/after-390.png   after-1440.png
//
// Usage:
//   node .qa/preservation-diff.mjs --base <git-ref> [--out <dir>] [--keep]
//
// Exit 0 = nothing was removed. Exit 1 = something was, and the repair fails
// MSH-10 however good it looks.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const arg = (name, dflt) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt;
};
const has = (name) => argv.includes(name);

const BASE = arg("--base", "main");
const HOST = arg("--host", "axiom");
const STAMP = new Date().toISOString().slice(0, 10);
const OUT = path.resolve(ROOT, arg("--out", path.join("slop-out", `${STAMP}-${HOST}`)));

const VIEWPORTS = [{ name: "390", w: 390, h: 844 }, { name: "1440", w: 1440, h: 900 }];
const SURFACES = [
  { name: "main", dir: "public", ready: "#heroMap", url: (p) => `${p}/` },
  { name: "book", dir: "axiomx", ready: "#plate", url: (p) => `${p}/` },
];

const sh = (cmd, args, cwd = ROOT) => execFileSync(cmd, args, { cwd, encoding: "utf8" });

// ── the inventory, taken in the page ────────────────────────────────────────
const EXTRACT = () => {
  const norm = (s) => (s || "").replace(/\s+/g, " ").trim();
  const shown = (el) => {
    if (!el || !el.getClientRects().length) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== "hidden" && cs.display !== "none" && cs.opacity !== "0";
  };
  const pathOf = (el) => {
    const bits = [];
    for (let n = el; n && n.nodeType === 1 && n !== document.body; n = n.parentElement) {
      let s = n.tagName.toLowerCase();
      if (n.id) { bits.unshift(`${s}#${n.id}`); break; }
      const p = n.parentElement;
      if (p) { const same = [...p.children].filter((c) => c.tagName === n.tagName); if (same.length > 1) s += `:nth-of-type(${same.indexOf(n) + 1})`; }
      bits.unshift(s);
    }
    return bits.join(" > ");
  };

  const headings = [];
  for (const el of document.querySelectorAll("h1,h2,h3,h4,h5,h6")) {
    if (!shown(el)) continue;
    const t = norm(el.textContent);
    if (t) headings.push({ level: Number(el.tagName[1]), text: t, at: pathOf(el) });
  }

  // Product facts: every visible text fragment carrying a number, a count, a
  // date or a unit. A fragment is a sentence-ish chunk of a text node.
  const facts = new Map();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!el || el.closest("script,style,noscript,template,[aria-hidden='true']")) continue;
    if (!shown(el)) continue;
    const t = norm(node.nodeValue);
    if (!t) continue;
    for (const chunk of t.split(/(?<=[.!?;:])\s+|\s{2,}/)) {
      const c = norm(chunk);
      if (c.length < 4 || !/\d/.test(c)) continue;
      if (!facts.has(c)) facts.set(c, pathOf(el));
    }
  }

  // Feature / CTA labels: the things a reader can act on, by their accessible name.
  const labels = new Map();
  for (const el of document.querySelectorAll("a,button,summary,[role='button'],input[type='submit']")) {
    if (!shown(el)) continue;
    const name = norm(el.getAttribute("aria-label") || el.textContent || el.value || "");
    if (!name) continue;
    if (!labels.has(name)) labels.set(name, pathOf(el));
  }

  return {
    title: norm(document.title),
    headings,
    facts: [...facts.entries()].map(([text, at]) => ({ text, at })),
    labels: [...labels.entries()].map(([text, at]) => ({ text, at })),
    sectionOrder: headings.filter((h) => h.level <= 2).map((h) => h.text),
  };
};

async function capture(page, url, readySelector) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector(readySelector, { timeout: 30000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForTimeout(2500); // the tour, the canvas and the tiles settle
  return page.evaluate(EXTRACT);
}

// ── diff ────────────────────────────────────────────────────────────────────
function diffInventory(before, after) {
  const bHead = new Map(before.headings.map((h) => [h.text, h]));
  const aHead = new Map(after.headings.map((h) => [h.text, h]));
  const removedHeadings = [...bHead.keys()].filter((t) => !aHead.has(t));

  const bFact = new Map(before.facts.map((f) => [f.text, f]));
  const aFact = new Map(after.facts.map((f) => [f.text, f]));
  const removedFacts = [...bFact.keys()].filter((t) => !aFact.has(t));

  const bLab = new Map(before.labels.map((l) => [l.text, l]));
  const aLab = new Map(after.labels.map((l) => [l.text, l]));
  const removedLabels = [...bLab.keys()].filter((t) => !aLab.has(t));

  // Order: the headings that exist in both must keep their relative order.
  const common = before.sectionOrder.filter((t) => after.sectionOrder.includes(t));
  const afterOrder = after.sectionOrder.filter((t) => before.sectionOrder.includes(t));
  const orderPreserved = common.length === afterOrder.length && common.every((t, i) => t === afterOrder[i]);

  // Moved: present in both, but in a different place.
  const moved = [];
  for (const [text, b] of bHead) { const a = aHead.get(text); if (a && a.at !== b.at) moved.push({ kind: "heading", text, from: b.at, to: a.at }); }
  for (const [text, b] of bFact) { const a = aFact.get(text); if (a && a.at !== b.at) moved.push({ kind: "fact", text, from: b.at, to: a.at }); }
  for (const [text, b] of bLab) { const a = aLab.get(text); if (a && a.at !== b.at) moved.push({ kind: "label", text, from: b.at, to: a.at }); }

  return { removedHeadings, removedFacts, removedLabels, orderPreserved, moved, commonHeadings: common.length };
}

// ── servers ─────────────────────────────────────────────────────────────────
function serve(treeRoot, dir, port) {
  const script = path.join(treeRoot, ".qa", "serve.mjs");
  if (!fs.existsSync(script)) throw new Error(`no static server at ${script}`);
  const p = spawn("node", [script, String(port), dir], { cwd: treeRoot, stdio: "ignore", detached: false });
  return p;
}
const waitFor = async (url, tries = 60) => {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(url); if (r.ok) return true; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
};

// ── run ─────────────────────────────────────────────────────────────────────
const baseRef = sh("git", ["rev-parse", BASE]).trim();
const afterRef = sh("git", ["rev-parse", "HEAD"]).trim();
const worktree = fs.mkdtempSync(path.join(os.tmpdir(), "preservation-"));

fs.mkdirSync(OUT, { recursive: true });
const servers = [];
let browser;
const inventories = { before: {}, after: {} };
const diffs = [];

try {
  sh("git", ["worktree", "add", "--detach", worktree, baseRef]);
  const ports = { base: 5331, after: 5341 };
  for (const s of SURFACES) {
    servers.push(serve(worktree, s.dir, ports.base + SURFACES.indexOf(s)));
    servers.push(serve(ROOT, s.dir, ports.after + SURFACES.indexOf(s)));
  }
  for (const s of SURFACES) {
    const i = SURFACES.indexOf(s);
    if (!await waitFor(`http://127.0.0.1:${ports.base + i}/`)) throw new Error(`base ${s.name} server did not come up`);
    if (!await waitFor(`http://127.0.0.1:${ports.after + i}/`)) throw new Error(`after ${s.name} server did not come up`);
  }

  browser = await chromium.launch({ args: ["--use-angle=metal"] });
  for (const s of SURFACES) {
    const i = SURFACES.indexOf(s);
    for (const vp of VIEWPORTS) {
      const ctxOpts = { viewport: { width: vp.w, height: vp.h } };
      const key = `${s.name}-${vp.name}`;

      const ctxB = await browser.newContext(ctxOpts);
      const pageB = await ctxB.newPage();
      const invB1 = await capture(pageB, s.url(`http://127.0.0.1:${ports.base + i}`), s.ready);
      await pageB.waitForTimeout(1200);
      const invB2 = await capture(pageB, s.url(`http://127.0.0.1:${ports.base + i}`), s.ready);
      await pageB.screenshot({ path: path.join(OUT, `before-${vp.name}.png`), fullPage: false });
      await ctxB.close();

      const ctxA = await browser.newContext(ctxOpts);
      const pageA = await ctxA.newPage();
      const invA1 = await capture(pageA, s.url(`http://127.0.0.1:${ports.after + i}`), s.ready);
      await pageA.waitForTimeout(1200);
      const invA2 = await capture(pageA, s.url(`http://127.0.0.1:${ports.after + i}`), s.ready);
      await pageA.screenshot({ path: path.join(OUT, `after-${vp.name}.png`), fullPage: false });
      await ctxA.close();

      // Fragments that changed between two loads of the SAME tree are live, not
      // lost. Drop them from both sides before comparing.
      const stable = (x, y) => {
        const live = new Set();
        const bx = new Set([...x.headings.map((h) => h.text), ...x.facts.map((f) => f.text), ...x.labels.map((l) => l.text)]);
        const by = new Set([...y.headings.map((h) => h.text), ...y.facts.map((f) => f.text), ...y.labels.map((l) => l.text)]);
        for (const t of bx) if (!by.has(t)) live.add(t);
        for (const t of by) if (!bx.has(t)) live.add(t);
        return {
          headings: x.headings.filter((h) => !live.has(h.text)),
          facts: x.facts.filter((f) => !live.has(f.text)),
          labels: x.labels.filter((l) => !live.has(l.text)),
          sectionOrder: x.sectionOrder.filter((t) => !live.has(t)),
          live: live.size,
        };
      };
      const B = stable(invB1, invB2);
      const A = stable(invA1, invA2);

      inventories.before[key] = B;
      inventories.after[key] = A;
      const d = diffInventory(B, A);
      diffs.push({ page: key, base: baseRef, after: afterRef, liveFragmentsExcluded: B.live + A.live, ...d });
    }
  }
} finally {
  if (browser) await browser.close();
  for (const p of servers) { try { p.kill(); } catch { /* already gone */ } }
  try { sh("git", ["worktree", "remove", "--force", worktree]); } catch { if (!has("--keep")) { /* leave it */ } }
  if (!has("--keep")) { try { fs.rmSync(worktree, { recursive: true, force: true }); } catch { /* gone */ } }
}

fs.writeFileSync(path.join(OUT, "inventory-before.json"), JSON.stringify(inventories.before, null, 2));
fs.writeFileSync(path.join(OUT, "inventory-after.json"), JSON.stringify(inventories.after, null, 2));
fs.writeFileSync(path.join(OUT, "preservation-diff.json"), JSON.stringify({ generatedAt: new Date().toISOString(), base: baseRef, after: afterRef, pages: diffs }, null, 2));

let failed = 0;
console.log(`preservation-diff  base ${baseRef.slice(0, 8)} → after ${afterRef.slice(0, 8)}  ·  packet ${path.relative(ROOT, OUT)}`);
for (const d of diffs) {
  const bad = d.removedHeadings.length + d.removedFacts.length + d.removedLabels.length + (d.orderPreserved ? 0 : 1);
  if (bad) failed++;
  console.log(`  ${bad ? "FAIL" : "ok  "}  ${d.page.padEnd(10)} headings ${d.removedHeadings.length} · facts ${d.removedFacts.length} · labels ${d.removedLabels.length} · order ${d.orderPreserved ? "same" : "CHANGED"} · live fragments skipped ${d.liveFragmentsExcluded}`);
  for (const t of d.removedHeadings.slice(0, 8)) console.log(`         removed heading: ${t}`);
  for (const t of d.removedFacts.slice(0, 8)) console.log(`         removed fact: ${t}`);
  for (const t of d.removedLabels.slice(0, 8)) console.log(`         removed label: ${t}`);
  if (d.moved.length) console.log(`         ${d.moved.length} item(s) moved (still present)`);
}
if (failed) {
  console.error(`preservation-diff: ${failed} page(s) lost content. MSH-10 — restore it, or say why in writing.`);
  process.exit(1);
}
console.log("preservation-diff: the repair removed nothing — headings, facts, labels and section order all survive.");
