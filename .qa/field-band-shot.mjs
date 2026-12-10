// Screenshot the field band and print the copy the page actually renders.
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

  const text = await page.evaluate(() => {
    const g = (s) => [...document.querySelectorAll(s)].map((e) => e.textContent.replace(/\s+/g, " ").trim());
    return {
      line: g("#groundTruth .field-band__line")[0],
      points: g("#groundTruth .field-band__point-body p"),
      tag: g("#groundTruth .field-band__tag")[0],
      cite: g("#groundTruth .field-band__cite")[0],
      ctas: g("#groundTruth .field-band__actions .btn"),
    };
  });
  console.log(`\n=== ${w}px ===`);
  console.log("line :", text.line);
  text.points.forEach((p, i) => console.log(`0${i + 1}   :`, p));
  console.log("tag  :", text.tag);
  console.log("cite :", text.cite);
  console.log("ctas :", text.ctas.join(" | "));

  const sec = await page.$("#groundTruth");
  await sec.screenshot({ path: `/tmp/field-band-${w}.png` });
  await ctx.close();
}
await browser.close();
