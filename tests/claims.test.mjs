import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const app = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
const footprintSource = await readFile(new URL('../public/footprint.js', import.meta.url), 'utf8');
const heroCss = await readFile(new URL('../public/hero.css', import.meta.url), 'utf8');
const context = { window: {} };
runInNewContext(footprintSource, context);
const footprint = context.window.AXIOM_FOOTPRINT;
const pitchStart = app.indexOf('const i18nPitch = {');
const pitchEnd = app.indexOf('\nObject.keys(i18nPitch)', pitchStart);
runInNewContext(app.slice(pitchStart, pitchEnd) + '\nthis.pitch = i18nPitch;', context);
const locales = ['en', 'th', 'zh', 'ko', 'ja', 'vi', 'ts'];

function countHarness({ catalog = 73, live = 61, data = footprint } = {}) {
  const nodes = new Map();
  const sizes = {
    '.sys-cell__link': catalog,
    '.sys-cell[data-arch] [data-i18n="sysStatus.live"]': live,
  };
  const document = {
    querySelectorAll(selector) {
      if (selector in sizes) return Array.from({ length: sizes[selector] }, () => ({}));
      const key = selector.match(/^\[data-count="([^"]+)"\]$/)?.[1];
      assert.ok(key, `unexpected count source: ${selector}`);
      if (!nodes.has(key)) nodes.set(key, [{ textContent: 'stale' }, { textContent: 'stale' }]);
      return nodes.get(key);
    },
  };
  const start = app.indexOf('function renderCatalogueCounts() {');
  const end = app.indexOf('\nfunction renderStaticCopy()', start);
  assert.ok(start >= 0 && end > start, 'all hero figures must derive from their own named source');
  runInNewContext(app.slice(start, end) + '\nrenderCatalogueCounts();', {
    window: { AXIOM_FOOTPRINT: data }, document,
  });
  return Object.fromEntries([...nodes].map(([key, values]) => {
    assert.equal(values[0].textContent, values[1].textContent, `${key} must update every instance`);
    return [key, Number(values[0].textContent)];
  }));
}

test('hero figures derive from the catalogue, including zero', () => {
  assert.deepEqual(countHarness(), { catalog: 73, live: 61 });
  assert.deepEqual(countHarness({ catalog: 4, live: 0 }), { catalog: 4, live: 0 });
  assert.deepEqual(countHarness({ catalog: 0, live: 0 }), { catalog: 0, live: 0 });
});

test('every hero fallback figure agrees with its named source', () => {
  const counts = countHarness({
    catalog: (html.match(/class="sys-cell__link"/g) || []).length,
    live: (html.match(/data-i18n="sysStatus.live"/g) || []).length,
  });
  for (const key of Object.keys(counts)) assert.ok(html.includes(`data-count="${key}"`), `missing count: ${key}`);
  for (const match of html.matchAll(/data-count="([^"]+)">(\d+)</g)) {
    assert.equal(Number(match[2]), counts[match[1]], match[1]);
  }
});

test('the retired hero console stays retired', () => {
  assert.doesNotMatch(html, /id="heroConsole"|hero-console__tab/);
  assert.doesNotMatch(app, /getElementById\('heroConsole'\)|querySelectorAll\('\.hero-console__tab'\)/);
});

test('the hero does not present a blanket online status or a measured frame rate', () => {
  const hero = html.slice(html.indexOf('id="hero"'), html.indexOf('id="why"'));
  assert.ok(hero.length > 0, 'hero source not found');
  assert.doesNotMatch(hero, /All Systems Online|68M\+|247\+|60 FPS|Systems in Production/i);
  assert.match(hero, /data-count="catalog"/);
  assert.match(hero, /data-count="live"/);
});

test('the phone HUD keeps its count on its own row, and obsolete rail declarations cannot close the media query', () => {
  // Phone HUD is now a single content-sized row beside the map-mode toggle
  // (DESIGN-PRINCIPLES.md L1/L2: no stacked slabs, no dead void).
  assert.match(heroCss, /\.sat-hud \{ flex-direction: row; flex-wrap: wrap; gap: 8px; align-items: center; justify-self: end; \}/);
  assert.match(heroCss, /\.sat-hud-row \{ gap: 6px 10px; \}/);
  assert.doesNotMatch(heroCss, /\}\s*scroll-snap-type:\s*x proximity;\s*\}/);
  assert.doesNotMatch(heroCss, /backdrop-filter:\s*blur/);
  assert.doesNotMatch(html, /class="hero-gradient"/);
  assert.match(html, /hero\.css\?v=\d{8}[a-z0-9]+/);
});
