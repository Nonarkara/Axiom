#!/usr/bin/env node
// .qa/co-interaction.mjs — does the co/ directory do what its controls say?
//
// The geometry probe answers "is the panel empty and is the map big". This one
// answers the other half: when a reader operates the page, does anything
// happen? A button that renders and does nothing is the defect this page was
// blocked for, so each control is operated and its effect read back.
//
// Usage:
//   node .qa/co-interaction.mjs [--base http://127.0.0.1:5312/co/]
//
// Exit 0 = every control does something observable. Exit 1 = one does not.

import { chromium } from "playwright";

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const BASE = arg("--base", "http://127.0.0.1:5312/co/").replace(/\/$/, "");

const browser = await chromium.launch({ args: ["--use-angle=metal"] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForSelector("#coMap .leaflet-pane", { state: "attached", timeout: 30000 });
await page.waitForTimeout(1500);

const checks = [];
const check = (name, pass, detail) => { checks.push({ name, pass, detail }); };

// 1. A pin opens a place.
await page.locator("#coMap path.leaflet-interactive").first().click({ force: true });
await page.waitForTimeout(1600);
const opened = await page.evaluate(() => ({
  chars: document.getElementById("coPanelInner").textContent.trim().length,
  name: document.querySelector(".co-place__name")?.textContent || "",
  shown: getComputedStyle(document.getElementById("coPanel")).display !== "none",
  mapW: Math.round(document.getElementById("coMap").getBoundingClientRect().width),
}));
check("pin opens a place", opened.shown && opened.chars > 100, `${opened.chars} chars, «${opened.name}», map now ${opened.mapW}px`);

// 2. The map actually resized rather than keeping its old width.
check("map shrinks when the panel opens", opened.mapW < 1440, `${opened.mapW}px`);

// 3. Save toggles and persists.
const saveBtn = page.locator('[data-action="save"]');
const before = await saveBtn.textContent();
await saveBtn.click();
await page.waitForTimeout(300);
const afterLabel = await page.locator('[data-action="save"]').textContent();
const stored = await page.evaluate(() => localStorage.getItem("co:saved"));
check("Save toggles and writes to storage", before.trim() === "Save" && afterLabel.trim() === "Saved" && !!stored, `${before.trim()} → ${afterLabel.trim()}, stored ${stored}`);

// 4. Directions is a real link to a real destination.
const dir = await page.evaluate(() => {
  const a = document.querySelector(".co-place__actions a.co-place__btn");
  return a ? { href: a.getAttribute("href"), text: a.textContent.trim() } : null;
});
check("Directions is a working link", !!dir && /google\.com\/maps\/dir/.test(dir.href) && /destination=/.test(dir.href), dir ? dir.href.slice(0, 70) : "missing");

// 5. Close hides the panel and gives the map its width back.
await page.locator(".co-panel__close").click();
await page.waitForTimeout(400);
const closed = await page.evaluate(() => ({
  shown: getComputedStyle(document.getElementById("coPanel")).display !== "none",
  mapW: Math.round(document.getElementById("coMap").getBoundingClientRect().width),
}));
check("close hides the panel and restores the map", !closed.shown && closed.mapW === 1440, `panel shown ${closed.shown}, map ${closed.mapW}px`);

// 6. A search that matches opens the place.
await page.fill("#coSearch", "Mustang");
await page.press("#coSearch", "Enter");
await page.waitForTimeout(1500);
const searched = await page.evaluate(() => document.querySelector(".co-place__name")?.textContent || "");
check("search opens a matching place", /Mustang/i.test(searched), `«${searched}»`);

// 7. A search that matches nothing says so instead of doing nothing.
await page.fill("#coSearch", "zzzz-no-such-place");
await page.press("#coSearch", "Enter");
await page.waitForTimeout(400);
const empty = await page.evaluate(() => document.querySelector(".co-place__empty")?.textContent || "");
check("a failed search says so", /No place matches/.test(empty), `«${empty}»`);

// 8. The three nav links land on real elements.
const nav = await page.evaluate(() => [...document.querySelectorAll("nav a[href^='#']")].map((a) => {
  const target = document.querySelector(a.getAttribute("href"));
  return { href: a.getAttribute("href"), ok: !!target, y: target ? Math.round(target.getBoundingClientRect().top + window.scrollY) : null };
}));
check("every nav link has a target", nav.length === 3 && nav.every((n) => n.ok), nav.map((n) => `${n.href}@${n.y}`).join(" "));

// 9. Category chips filter the pins.
const before2 = await page.evaluate(() => document.querySelectorAll("#coMap .leaflet-interactive").length);
await page.click('.co-chip[data-cat="cafe"]');
await page.waitForTimeout(500);
const after2 = await page.evaluate(() => document.querySelectorAll("#coMap .leaflet-interactive").length);
check("category chip filters the map", after2 < before2 && after2 > 0, `${before2} pins → ${after2} for café`);

// 10. No script errors along the way.
check("no console or page errors", errors.length === 0, errors.slice(0, 2).join(" | ") || "none");

await browser.close();

let bad = 0;
for (const c of checks) {
  if (!c.pass) bad++;
  console.log(`  ${c.pass ? "ok  " : "FAIL"}  ${c.name}  —  ${c.detail}`);
}
console.log(`\n${checks.length - bad}/${checks.length} controls behave`);
process.exit(bad ? 1 : 0);
