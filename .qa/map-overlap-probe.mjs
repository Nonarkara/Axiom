// Does the fixed hero map paint over the page content? Measure, do not guess.
import { chromium } from "playwright";

const URLS = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const WIDTHS = [1920, 1440, 1024, 768, 390];

const browser = await chromium.launch({ args: ["--use-angle=metal"] });
for (const url of URLS.length ? URLS : ["http://127.0.0.1:5312/"]) {
  console.log(`\n########## ${url}`);
  for (const w of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForSelector("#heroMap", { timeout: 30000 }).catch(() => {});
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.waitForTimeout(2500);
    const r = await page.evaluate(() => {
      const map = document.querySelector("#heroMap");
      const sec = document.querySelector("#groundTruth");
      if (!map || !sec) return null;
      sec.scrollIntoView({ block: "center" });
      const m = map.getBoundingClientRect(), s = sec.getBoundingClientRect();
      const cs = getComputedStyle(map);
      // sample the section's own children: is the topmost element at their centre the map?
      const probes = [...sec.querySelectorAll(".field-band__line, .field-band__point-body strong, .field-band__poster, .field-band__actions .btn")].map((el) => {
        const b = el.getBoundingClientRect();
        const hit = document.elementFromPoint(Math.round(b.x + Math.min(8, b.width / 2)), Math.round(b.y + b.height / 2));
        const covered = !!hit && (hit === map || map.contains(hit));
        return { what: el.className.split(" ")[0], x: Math.round(b.x), y: Math.round(b.y), covered };
      });
      const m2 = map.getBoundingClientRect();
      return { pos: cs.position, z: cs.zIndex, map: { x: Math.round(m2.x), y: Math.round(m2.y), w: Math.round(m2.width), h: Math.round(m2.height) }, sec: { x: Math.round(s.x), y: Math.round(s.y), w: Math.round(s.width), h: Math.round(s.height) }, probes };
    });
    if (!r) { console.log(`  ${w}px: no map/section`); await ctx.close(); continue; }
    const covered = r.probes.filter((p) => p.covered).length;
    console.log(`  ${w}px  map ${r.pos} z=${r.z} ${r.map.w}×${r.map.h} @${r.map.x},${r.map.y}  ·  section ${r.sec.w}×${r.sec.h} @${r.sec.x},${r.sec.y}  ·  ${covered}/${r.probes.length} band elements under the map`);
    for (const p of r.probes.filter((q) => q.covered)) console.log(`        covered: ${p.what} @${p.x},${p.y}`);
    await ctx.close();
  }
}
await browser.close();
