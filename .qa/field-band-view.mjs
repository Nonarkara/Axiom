// What a reader actually sees at the field band: scroll there, capture the viewport.
import { chromium } from "playwright";

const URL = process.argv[2] || "http://127.0.0.1:5312/";
const browser = await chromium.launch({ args: ["--use-angle=metal"] });
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector("#heroMap", { timeout: 30000 });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForTimeout(2500);

  const info = await page.evaluate(() => {
    const sec = document.querySelector("#groundTruth");
    const map = document.querySelector("#heroMap");
    const cs = getComputedStyle(map);
    const r = map.getBoundingClientRect();
    sec.scrollIntoView({ block: "center" });
    return { mapPosition: cs.position, mapZ: cs.zIndex, mapRect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } };
  });
  await page.waitForTimeout(800);
  const after = await page.evaluate(() => {
    const map = document.querySelector("#heroMap");
    const r = map.getBoundingClientRect();
    const sec = document.querySelector("#groundTruth").getBoundingClientRect();
    const hit = document.elementFromPoint(Math.round(sec.x + sec.width / 2), Math.round(sec.y + 20));
    return { mapRect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, secRect: { x: Math.round(sec.x), y: Math.round(sec.y), w: Math.round(sec.width), h: Math.round(sec.height) }, topAtSec: hit ? (hit.id || hit.className || hit.tagName) : null };
  });
  console.log(`\n=== ${w}px ===`);
  console.log("map position:", info.mapPosition, "z:", info.mapZ);
  console.log("map rect before scroll:", JSON.stringify(info.mapRect));
  console.log("map rect after scroll :", JSON.stringify(after.mapRect));
  console.log("section rect         :", JSON.stringify(after.secRect));
  console.log("element at section top:", after.topAtSec);
  await page.screenshot({ path: `/tmp/field-view-${w}.png` });
  await ctx.close();
}
await browser.close();
