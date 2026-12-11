#!/usr/bin/env node
// .qa/co-probe.mjs — is the co/ directory's map actually operable?
//
// WHY THIS EXISTS
// An independent audit of this page returned BLOCK on four counts, all of them
// the same shape: the page reserves and renders things that do nothing.
//
//   · the map pins are dead — Leaflet fires the marker's click and then the
//     map's, and the map handler closes the panel the marker just opened
//   · three nav links point at #places, #map and #about, and no such ids exist
//   · a 340px panel is permanently reserved and permanently empty, because the
//     two classes co.js toggles are not in co.css
//   · the map is a third of the first screen
//
// Each of those is invisible in source review: the markup is all there. This
// probe drives the page the way a reader does — it clicks a pin and reads what
// the panel says afterwards — and measures the geometry.
//
// Usage:
//   node .qa/co-probe.mjs [--base http://127.0.0.1:5312/co/] [--widths 390,768,1440]
//
// Exit 0 = pins open a panel, nav targets exist, no empty reserved panel.
// Exit 1 = something is still dead or reserved.
//
// The map's share of the first screen is reported here as an AREA ratio, for
// context only. MP-01's share is a point-sampling rule (guide §18.5 with O19's
// refinement) and it is measured by .qa/co-mapshare.mjs. This probe used to
// gate on its own area ratio as though it were that rule, which meant one
// instrument passed a page the other failed. It no longer gates on it.

import { chromium } from "playwright";

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const BASE = arg("--base", "http://127.0.0.1:5312/co/").replace(/\/$/, "");
const WIDTHS = arg("--widths", "390,768,1440").split(",").map(Number);

const MEASURE = () => {
  const rect = (el) => {
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
  };
  const stage = document.querySelector(".co-stage");
  const mapEl = document.getElementById("coMap");
  const panel = document.getElementById("coPanel");
  const panelInner = document.getElementById("coPanelInner");
  const mast = document.querySelector(".masthead, .co-masthead");
  const vp = { w: window.innerWidth, h: window.innerHeight };
  const map = rect(mapEl);
  return {
    vp,
    masthead: rect(mast),
    stage: rect(stage),
    map,
    panel: rect(panel),
    panelShown: panel ? getComputedStyle(panel).display !== "none" : false,
    panelChars: panelInner ? panelInner.textContent.trim().length : -1,
    panelChildren: panelInner ? panelInner.children.length : -1,
    // Map area as a share of the first screen — context, not the MP-01 rule.
    mapShare: map ? +((map.w * map.h) / (vp.w * vp.h) * 100).toFixed(1) : 0,
    navTargets: [...document.querySelectorAll("nav a[href^='#']")].map((a) => ({
      href: a.getAttribute("href"),
      exists: !!document.querySelector(a.getAttribute("href")),
    })),
  };
};

const browser = await chromium.launch({ args: ["--use-angle=metal"] });
let bad = 0;
const rows = [];

for (const w of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 } });
  const page = await ctx.newPage();
  try {
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 60000 });
    // state: "attached", not the default "visible": Leaflet's panes are
    // positioned containers whose own boxes are empty, so a visibility wait
    // never resolves even though the map is fully rendered.
    await page.waitForSelector("#coMap .leaflet-pane", { state: "attached", timeout: 30000 });
    await page.waitForTimeout(1500);

    const before = await page.evaluate(MEASURE);

    // Drive it like a reader: click the first pin.
    const pin = page.locator("#coMap path.leaflet-interactive").first();
    let clicked = false;
    if (await pin.count()) {
      await pin.click({ force: true, timeout: 10000 });
      clicked = true;
      await page.waitForTimeout(1800); // flyTo animates for 1s
    }
    const after = await page.evaluate(MEASURE);

    const deadPins = clicked && after.panelChars === 0;
    const deadNav = before.navTargets.filter((t) => !t.exists).map((t) => t.href);
    const emptyPanel = before.panelShown && before.panelChars === 0 && before.panelChildren === 0;

    if (deadPins) bad++;
    if (deadNav.length) bad++;
    if (emptyPanel) bad++;

    rows.push(
      `${String(w).padStart(4)}px  map ${before.map.w}×${before.map.h}` +
      `  · panel ${before.panelShown ? `${before.panel.w}×${before.panel.h}, ${before.panelChildren} child(ren)` : "hidden"}` +
      `  · after pin click: ${after.panelChars} chars${deadPins ? "  PINS DEAD" : ""}` +
      `  · nav targets missing: ${deadNav.length ? deadNav.join(" ") : "none"}` +
      `  · empty reserved panel: ${emptyPanel ? "YES" : "no"}` +
      `  · map area ${before.mapShare}% of first screen (MP-01 is measured by co-mapshare.mjs)`,
    );
  } catch (e) {
    rows.push(`${w}px  ${String(e.message).split("\n")[0]}`);
    bad++;
  }
  await ctx.close();
}
await browser.close();

console.log(rows.join("\n"));
console.log(`\n${bad} fault(s) across ${WIDTHS.length} widths`);
process.exit(bad ? 1 : 0);
