// Measure the #groundTruth field band: where its scroll cost comes from.
import { chromium } from "playwright";

const URL = process.argv[2] || "http://127.0.0.1:5312/";
// The tablet range is where this band changes shape, so it is measured, not
// assumed: 760 is the breakpoint, 820 and 900 are the widths the audit named.
const WIDTHS = (process.env.WIDTHS || "1920,1440,1024,768,390").split(",").map(Number);

const MEASURE = () => {
  const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), bottom: Math.round(b.bottom), right: Math.round(b.right) }; };
  const sec = document.querySelector("#groundTruth");
  if (!sec) return { missing: true };
  const cap = sec.querySelector(".field-band__cap");
  const media = sec.querySelector(".field-band__media");
  const wrap = sec.querySelector(".field-band__video-wrap");
  const poster = sec.querySelector(".field-band__poster");
  const play = sec.querySelector(".field-band__play-btn");
  const meta = sec.querySelector(".field-band__video-meta");
  const actions = sec.querySelector(".field-band__actions");
  const points = sec.querySelector(".field-band__points");
  const line = sec.querySelector(".field-band__line");
  const pts = [...sec.querySelectorAll(".field-band__point")].map(r);
  const cs = getComputedStyle(sec);
  return {
    section: r(sec),
    cap: r(cap), media: r(media), wrap: r(wrap), poster: r(poster), play: r(play),
    meta: r(meta), actions: r(actions), points: r(points), line: r(line), pts,
    display: cs.display, gridCols: cs.gridTemplateColumns, gap: cs.rowGap + " / " + cs.columnGap,
    viewport: { w: innerWidth, h: innerHeight },
    docHeight: document.documentElement.scrollHeight,
    // voids
    voidBelowPoints: points ? Math.round(sec.getBoundingClientRect().bottom - points.getBoundingClientRect().bottom) : null,
    voidRightOfActions: actions ? Math.round(sec.getBoundingClientRect().right - actions.getBoundingClientRect().right) : null,
  };
};

const browser = await chromium.launch({ args: ["--use-angle=metal"] });
for (const w of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector("#heroMap", { timeout: 30000 });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForTimeout(2500);
  const m = await page.evaluate(MEASURE);
  if (m.missing) { console.log(`w=${w}: #groundTruth missing`); await ctx.close(); continue; }
  const s = m.section;
  console.log(`\n=== ${w}px ===  section ${s.w}×${s.h}  (${(s.h / m.viewport.h).toFixed(2)} screens)  grid ${m.gridCols}  gap ${m.gap}`);
  console.log(`  cap      y=${m.cap.y} h=${m.cap.h}`);
  console.log(`  wrap     ${m.wrap.w}×${m.wrap.h}  y=${m.wrap.y}..${m.wrap.bottom}`);
  console.log(`  poster   ${m.poster.w}×${m.poster.h}`);
  console.log(`  play     ${m.play.w}×${m.play.h} at ${m.play.x},${m.play.y}`);
  console.log(`  meta     ${m.meta.w}×${m.meta.h}  y=${m.meta.y}..${m.meta.bottom}`);
  console.log(`  actions  ${m.actions.w}×${m.actions.h}  y=${m.actions.y}..${m.actions.bottom}  right=${m.actions.right}`);
  console.log(`  points   ${m.points.w}×${m.points.h}  y=${m.points.y}..${m.points.bottom}`);
  console.log(`  line     ${m.line.w}×${m.line.h}`);
  console.log(`  pts      ${m.pts.map((p) => `${p.w}×${p.h}`).join("  ")}`);
  console.log(`  VOID below points ${m.voidBelowPoints}px · right of actions ${m.voidRightOfActions}px`);
  await ctx.close();
}
await browser.close();
