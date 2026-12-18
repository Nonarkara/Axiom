import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const base = new URL(process.env.AXIOM_URL || 'http://127.0.0.1:5520/');
const output = process.env.AXIOM_PILOT_EVIDENCE;
if (output) await mkdir(output, { recursive: true });
const { papers } = JSON.parse(await readFile(new URL('../data/research.json', import.meta.url), 'utf8'));
const paper = papers.find(p => p.id === 'rain-to-phone');
const browser = await chromium.launch();

async function fits(page, selector) {
  const bounds = await page.locator(selector).boundingBox();
  assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= (await page.evaluate(() => innerWidth)) + 1,
    `${selector} fits the reading width`);
}

try {
  for (const locale of ['en', 'th']) for (const width of [320, 390, 701, 1024, 1440]) {
    const height = width === 320 ? 568 : width === 390 ? 844 : 900;
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const url = new URL(base);
    url.searchParams.set('lang', locale);
    await page.goto(url.href, { waitUntil: 'domcontentloaded' });
    await page.locator(`html[data-locale="${locale}"]`).waitFor();
    await page.evaluate(() => document.fonts.ready);
    const shot = async (part) => {
      if (output) await page.screenshot({ path: join(output, `${locale}-${width}-${part}.png`) });
    };
    await shot('hero');
    const cta = page.locator('.hero-actions a[href="#contact"]');
    const ctaBounds = await cta.boundingBox();
    assert.ok(ctaBounds && ctaBounds.y + ctaBounds.height <= (await page.evaluate(() => innerHeight)),
      `${locale} ${width}: enquire without scrolling`);

    await page.locator('#pilot-case-title').evaluate(el => window.scrollTo(0,
      el.closest('.pilot-case').getBoundingClientRect().top + scrollY - document.querySelector('.masthead').offsetHeight));
    const finding = page.locator('.pilot-figure figcaption');
    const links = page.locator('.pilot-links a');
    assert.match(await finding.innerText(), /162/);
    assert.equal((await page.locator('.pilot-figure__metric strong').innerText()).trim(), '6.7');
    assert.equal(await links.first().getAttribute('href'), 'https://flood.nonarkara.org/');
    const pdfHref = await links.last().getAttribute('href');
    assert.equal(pdfHref, new URL(paper.pdf).pathname);
    if (locale === 'en' && width === 390) {
      const pdf = await page.request.get(new URL(pdfHref, base).href);
      assert.equal(pdf.status(), 200);
      const bytes = await pdf.body();
      assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
      assert.equal(createHash('sha256').update(bytes).digest('hex'), paper.sha256);
    }
    for (const link of await links.all()) assert.ok((await link.boundingBox()).height >= 44);
    await fits(page, '.pilot-figure');
    await shot('proof');

    await page.locator('.pilot-exit a[href="#contact"]').press('Enter');
    await page.waitForURL(url => url.hash === '#contact');
    const email = page.locator('#pilot-email');
    const mailto = new URL(await email.getAttribute('href'));
    assert.equal(mailto.pathname, 'non@nonarkara.org');
    assert.equal(mailto.searchParams.get('body'), (await page.locator('#pilot-brief li').allTextContents()).join('\r\n'));
    assert.ok(await email.isVisible());
    await fits(page, '#pilot-brief');
    await shot('contact');
    assert.deepEqual(errors, []);
    console.log(`PASS ${locale} ${width}: offer, FloodDash evidence, and localized email draft`);
    await page.close();
  }

  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(base.href, { waitUntil: 'domcontentloaded' });
  // Simulate text-only enlargement (including px-based house tokens).
  await page.evaluate(() => {
    const nodes = [...document.querySelectorAll('.hero-copy *, .pilot-case *, #contact *')];
    const sizes = nodes.map(node => parseFloat(getComputedStyle(node).fontSize));
    nodes.forEach((node, i) => { node.style.fontSize = 2 * sizes[i] + 'px'; });
  });
  for (const selector of ['.hero-copy', '.pilot-figure', '#pilot-brief', '#pilot-email']) await fits(page, selector);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, '200% text stays within the page');
  console.log('PASS 390: 200% text without horizontal bleed');
} finally {
  await browser.close();
}
