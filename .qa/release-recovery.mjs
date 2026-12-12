import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const catalogue = JSON.parse(await readFile(new URL('../data/catalogue/systems.json', import.meta.url)));
const { papers } = JSON.parse(await readFile(new URL('../data/research.json', import.meta.url)));
const main = process.env.AXIOM_URL || 'http://127.0.0.1:5742/';
const book = process.env.AXIOMX_URL || 'http://127.0.0.1:5741/';
const observations = catalogue.systems.filter(s => s.arch?.checked_at);
assert.ok(observations.length > 0, 'exercise a real version observation');
const versionLabel = ({ ver, checked_at }) => `v${ver} · ${checked_at}`;
const versionTitle = ({ checked_at, version_source }) => `Version checked ${checked_at} UTC: ${version_source}`;

for (const [base, folder, assets] of [
  [main, 'public', ['app.js', 'rams.css']],
  [book, 'axiomx', ['catalog.js', 'reader.js']],
]) {
  const fetchBytes = async url => {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    assert.ok(res.ok, url);
    return Buffer.from(await res.arrayBuffer());
  };
  const html = await fetchBytes(base);
  assert.deepEqual(html, await readFile(new URL(`../${folder}/index.html`, import.meta.url)), `${base} serves the candidate HTML`);
  for (const file of assets) {
    const reference = html.toString().match(new RegExp(`(?:src|href)="(${file.replace('.', '\\.')}\\?v=[^"]+)"`))?.[1];
    assert.ok(reference, `versioned ${file} in ${base}`);
    assert.deepEqual(await fetchBytes(new URL(reference, base)), await readFile(new URL(`../${folder}/${file}`, import.meta.url)), `${reference} serves the candidate bytes`);
  }
}

const browser = await chromium.launch();
try {
  for (const width of [390, 1024, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce', hasTouch: width === 390 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.setFixedTime(new Date('2030-01-02T12:00:00Z'));
    for (const locale of ['en', 'th', 'zh', 'ko', 'ja', 'vi', 'ts']) {
      await page.goto(new URL('?lang=' + locale, main).href);
      await page.waitForFunction(value => document.documentElement.dataset.locale === value, locale);
    }
    await page.goto(new URL('?lang=en', main).href);
    await page.locator('#heroMap .leaflet-tile-loaded').first().waitFor();
    assert.equal(await page.locator('.sys-cell[data-arch]').count(), catalogue.systems.length);
    const stageCount = await page.locator('#stages .cx-bars > li').count();
    assert.ok(stageCount >= 6, 'prior release stage evidence is preserved');
    assert.equal(Number(await page.locator('#evidenceStages').textContent()), stageCount);
    assert.equal(await page.locator('#evidenceVerified time').textContent(), '2026-11-25');
    const evidenceLink = await page.locator('#evidenceVerified').boundingBox();
    assert.ok(evidenceLink.width >= 44 && evidenceLink.height >= 44);
    assert.equal(await page.locator('#evidenceDeploy').count(), 0);
    assert.equal(await page.locator('#heroCanvas, #mapModeBtn').count(), 2);
    assert.equal(await page.locator('.sys-cell a summary, a.sys-cell summary, a.sys-cell button').count(), 0);
    assert.equal(await page.locator('.cluster-jump a').count(), catalogue.clusters.length);
    assert.equal(await page.locator('.sys-cell__ver').count(), observations.length);
    for (const { id, arch } of observations) {
      const badge = page.locator(`[data-arch="${id}"] .sys-cell__ver`);
      assert.equal(await badge.textContent(), versionLabel(arch));
      assert.equal(await badge.getAttribute('title'), versionTitle(arch));
    }
    assert.equal(await page.locator('#heroConsole:visible, .hero-console__tab:visible').count(), 0);
    for (const link of await page.locator('.cluster-jump a').all()) {
      const hash = await link.getAttribute('href');
      await link.click();
      await page.waitForFunction(hash => {
        const target = document.querySelector(hash)?.getBoundingClientRect();
        const header = document.querySelector('.masthead').getBoundingClientRect();
        return location.hash === hash && target?.top >= header.bottom - 1 && target.bottom < innerHeight;
      }, hash);
    }
    for (const { id, arch } of observations) {
      await page.goto(new URL('#' + id, book).href);
      const badge = page.locator('.version-observed');
      await badge.waitFor();
      assert.equal(await badge.textContent(), versionLabel(arch));
      assert.equal(await badge.getAttribute('title'), versionTitle(arch));
    }
    for (const base of [main, book]) {
      await page.goto(new URL('#research', base).href);
      const root = page.locator('[data-research-library]:visible');
      await root.locator('[data-research-controls]').waitFor();
      assert.equal(await root.locator('[data-paper]').count(), papers.length);
      if (base === book) {
        await root.locator('[data-research-map] svg').waitFor({ state: 'visible' });
        assert.equal(await root.getAttribute('data-map-state'), 'ready');
        assert.equal(await page.evaluate(() => scrollY), 0);
        assert.ok(await page.locator('.plate-shell .bar, .reader .bar, #barKicker').last().isVisible());
      } else assert.equal(await root.locator('.research-atlas, [data-research-map]').count(), 0);
      const preview = root.locator('[data-research-preview]').first();
      await preview.click();
      const dialog = root.locator('dialog[open][data-reader-state="ready"]');
      await dialog.locator('canvas').waitFor();
      assert.ok(await dialog.locator('.textLayer span').count());
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      assert.ok(await preview.evaluate(el => el === document.activeElement));
    }
    assert.deepEqual(errors, []);
    console.log(`PASS ${width}px: catalogue, locales, retired console, jumps and both research readers`);
    await page.close();
  }
  for (const base of [main, book]) for (const paper of papers) {
    const res = await fetch(new URL(new URL(paper.pdf).pathname, base), { signal: AbortSignal.timeout(15000) });
    assert.ok(res.ok, paper.id);
    const bytes = Buffer.from(await res.arrayBuffer());
    assert.equal(bytes.subarray(0, 5).toString(), '%PDF-', paper.id);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), paper.sha256, paper.id);
  }
  console.log(`PASS ${papers.length * 2} preserved PDF signatures and hashes`);
} finally {
  await browser.close();
}
