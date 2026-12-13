import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = new URL(process.env.AXIOM_URL || 'http://localhost:5502/');
const local = ['localhost', '127.0.0.1'].includes(base.hostname);
const browser = await chromium.launch();

async function open(width, { brokenMap, height = 844, reducedMotion = 'no-preference' } = {}) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route(/^https?:\/\//, async route => {
    const url = new URL(route.request().url());
    if (url.origin === base.origin) return route.continue();
    if (url.hostname === 'unpkg.com' && url.pathname.includes('/leaflet@1.9.4/')) {
      if (url.pathname.endsWith('.' + brokenMap)) return route.abort();
      if (local) {
        const file = url.pathname.endsWith('.js') ? 'leaflet.js' : 'leaflet.css';
        const body = await readFile(new URL('../axiomx/vendor/leaflet/' + file, import.meta.url));
        return route.fulfill({ body, contentType: file.endsWith('.js') ? 'text/javascript' : 'text/css', headers: { 'access-control-allow-origin': '*' } });
      }
    }
    // No need to load imagery to exercise local selection and keyboard routes.
    return local ? route.abort() : route.continue();
  });
  if (brokenMap === 'init') await page.addInitScript(() => {
    Object.defineProperty(window, 'L', {
      configurable: true,
      get: () => ({ map() { throw new Error('Map initialization unavailable'); } }),
      set() {},
    });
  });
  await page.goto(base.href, { waitUntil: 'domcontentloaded' });
  return { page, errors };
}

async function selected(page, key) {
  const { stop, name } = await page.evaluate(key => {
    const footprint = window.AXIOM_FOOTPRINT;
    const index = footprint.stops.findIndex(s => s.key === key);
    return { stop: footprint.stops[index], name: footprint.copy.en.locations[index] };
  }, key);
  const link = page.locator('#heroFeaturedBadge');
  assert.ok(await link.isVisible(), 'selected project is reachable');
  assert.equal(await link.getAttribute('href'), stop.href);
  assert.equal((await link.innerText()).trim().split('\n')[0], stop.system);
  assert.equal((await page.locator('#satTheatre').textContent()).trim(), name.toUpperCase());
  assert.deepEqual(await page.locator('.hero-node[aria-pressed="true"]').evaluateAll(els => els.map(el => el.dataset.city)),
    ['bangkok', 'phuket', 'middle-east', 'southeast-asia'].includes(key) ? [key] : []);
}

async function firstScreen(page) {
  return page.evaluate(() => {
    const map = document.getElementById('heroMap');
    const within = el => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight + 1 &&
        r.left >= 0 && r.right <= innerWidth + 1;
    };
    const steps = 96;
    let points = 0;
    for (let y = 0; y < steps; y++) for (let x = 0; x < steps; x++) {
      const hit = document.elementFromPoint((x + 0.5) * innerWidth / steps, (y + 0.5) * innerHeight / steps);
      if (hit && map.contains(hit) && !hit.closest('.leaflet-control-container')) points++;
    }
    return {
      share: 100 * points / (steps * steps),
      project: within(document.getElementById('heroFeaturedBadge')),
      contact: within(document.querySelector('.hero-actions [href="#contact"]')),
      next: innerHeight - document.getElementById('why').getBoundingClientRect().top,
    };
  });
}

try {
  const editions = await open(390, { reducedMotion: 'reduce' });
  for (const locale of ['en', 'th', 'zh', 'ko', 'ja', 'vi', 'ts']) {
    await editions.page.selectOption('#localeSwitchMobile', locale);
    const first = await firstScreen(editions.page);
    assert.ok(first.project && first.contact, `390 ${locale}: project and contact actions are fully in view`);
  }
  await editions.page.selectOption('#localeSwitchMobile', 'en');
  await editions.page.setViewportSize({ width: 320, height: 844 });
  assert.ok((await firstScreen(editions.page)).project, '320 English: project action stays in view');
  console.log('PASS 390: all seven editions keep both actions in view; 320: English project action fits');
  await editions.page.close();

  for (const [width, height] of [[390, 844], [701, 768], [1024, 900], [1280, 720], [1440, 900]]) {
    const { page, errors } = await open(width, { height, reducedMotion: 'reduce' });
    const mode = page.locator('#mapModeBtn');
    assert.equal(await mode.getAttribute('aria-pressed'), 'false');
    const first = await firstScreen(page);
    assert.ok(first.share >= 60 && first.project && first.contact,
      `${width}: visible map plus both actions: ${JSON.stringify(first)}`);
    if (width > 390) assert.ok(first.next >= 16, 'desktop shows the beginning of the next section');
    console.log(`PASS ${width}: ${first.share.toFixed(1)}% map after controls; both actions in view`);
    if (width === 1440) {
      const old = await page.addStyleTag({ content: '#hero { --hero-map-width: 68%; min-height: 540px; }' });
      assert.ok((await firstScreen(page)).share < 60, 'old desktop map extent fails the same visible-area test');
      await old.evaluate(node => node.remove());
    }
    const pin = page.locator('[data-project="kmitl"]');
    await pin.press('Enter');
    await selected(page, 'kmitl');
    await page.locator('[data-city="phuket"]').press('Space');
    await selected(page, 'phuket');
    await mode.click();
    assert.equal(await mode.getAttribute('aria-pressed'), 'true');
    await selected(page, 'yala');
    assert.deepEqual(errors, []);
    console.log(`PASS ${width}: keyboard pin, location control and explicit resume`);
    await page.close();
  }
  const lifecycle = await open(1440);
  const page = lifecycle.page;
  const mode = page.locator('#mapModeBtn');
  assert.equal(await mode.getAttribute('aria-pressed'), 'true');
  await mode.focus();
  await page.locator('#research').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector('#mapModeBtn').getAttribute('aria-pressed') === 'false');
  await page.keyboard.press('Enter');
  assert.equal(await mode.getAttribute('aria-pressed'), 'false');
  await page.locator('#heroMap').scrollIntoViewIfNeeded();
  assert.equal(await mode.getAttribute('aria-pressed'), 'false');
  await mode.click();
  assert.equal(await mode.getAttribute('aria-pressed'), 'true');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  assert.equal(await mode.getAttribute('aria-pressed'), 'false');
  assert.deepEqual(lifecycle.errors, []);
  console.log('PASS map exit and hidden tab hold without automatic restart');
  await page.close();

  for (const brokenMap of ['js', 'css', 'init']) {
    const fallback = await open(390, { brokenMap });
    assert.ok(await fallback.page.locator('#heroMap').isHidden());
    assert.ok(await fallback.page.locator('#mapModeBtn').isHidden());
    await fallback.page.locator('[data-city="middle-east"]').click();
    await selected(fallback.page, 'middle-east');
    assert.ok(await fallback.page.locator('.hero-actions a[href="#systems"]').isVisible());
    assert.deepEqual(fallback.errors, []);
    const destination = await fallback.page.locator('#heroFeaturedBadge').getAttribute('href');
    await fallback.page.route(destination, route => route.fulfill({ body: 'Navigation target' }));
    await fallback.page.locator('#heroFeaturedBadge').click();
    await fallback.page.waitForURL(destination);
    console.log(`PASS Leaflet ${brokenMap} failure: location, direct system and catalogue remain usable`);
    await fallback.page.close();
  }
  for (const [width, height] of [[390, 667], [320, 844]]) {
    const { page } = await open(width, { height, reducedMotion: 'reduce' });
    await page.locator('[data-city="middle-east"]').click();
    const project = page.locator('#heroFeaturedBadge');
    const link = await project.boundingBox();
    assert.ok(link.y >= 0 && link.y + link.height <= height + 1,
      `manual selection reveals the complete link: ${link.y}–${link.y + link.height} / ${height}`);
    await selected(page, 'middle-east');
    if (local) await page.locator('#heroTileStatus').waitFor({ state: 'visible' });
    console.log(`PASS ${width}x${height}: selected action revealed and basemap failure signalled locally`);
    await page.close();
  }
} finally {
  await browser.close();
}
