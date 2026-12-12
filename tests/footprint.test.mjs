import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../public/footprint.js', import.meta.url), 'utf8');
const context = { window: {} };
runInNewContext(source, context);
const { stops, projects, coverage, copy } = context.window.AXIOM_FOOTPRINT;
const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
const destinations = Array.from(html.matchAll(/href="(https:[^"]+)"/g), match => {
  const url = new URL(match[1]);
  return url.origin + url.pathname;
});

test('every mapped project belongs to a real tour stop and a catalog destination', () => {
  assert.equal(new Set(stops.map(stop => stop.key)).size, stops.length);
  assert.equal(new Set(projects.map(project => project.key)).size, projects.length);
  for (const project of projects) {
    const stop = stops.find(item => item.key === project.stop);
    assert.ok(stop, project.key);
    assert.ok(stop.projects.includes(project.key), project.key);
    const url = new URL(project.href || stop.href);
    assert.equal(url.protocol, 'https:');
    assert.ok(destinations.includes(url.origin + url.pathname), url.href);
    assert.ok(Math.abs(project.lat ?? stop.lat) <= 90);
    assert.ok(Math.abs(project.lng ?? stop.lng) <= 180);
  }
  for (const stop of stops) {
    assert.ok(stop.zoom >= 3 && stop.zoom <= 16, stop.key);
    assert.equal(typeof stop.currency, 'string', `${stop.key}: named currency context is required`);
    assert.match(stop.currency, /^(?:multi|[A-Z]{3}(?: · [A-Z]{3})*)$/, `${stop.key}: invalid currency context`);
    for (const key of stop.projects) assert.ok(projects.some(project => project.key === key), key);
  }
});

test('requested geography and the original four theatre controls survive', () => {
  for (const key of ['chiang-mai', 'lopburi', 'nakhon-si-thammarat', 'chonburi', 'kmitl', 'chula', 'thailand', 'malaysia', 'kuching', 'ho-chi-minh-city']) {
    assert.ok(stops.some(stop => stop.key === key), key);
  }
  for (const key of ['bangkok', 'phuket', 'middle-east', 'southeast-asia']) {
    assert.ok(stops.some(stop => stop.key === key), key);
    assert.ok(html.includes(`data-city="${key}"`), key);
  }
  assert.ok(html.indexOf('src="footprint.js') < html.indexOf('src="app.js'));
  // The PROJECT LOCATIONS select was removed under DESIGN-PRINCIPLES.md L19 —
  // it duplicated the hero node strip (same four theatres). The four theatre
  // controls (data-city=...) are asserted above instead.
  assert.doesNotMatch(html, /for="heroProjectSelect"/);
});

test('all seven locales name every stop and distinguish coverage from installation sites', () => {
  for (const locale of ['en', 'th', 'zh', 'ko', 'ja', 'vi', 'ts']) {
    const local = copy[locale];
    assert.equal(local.locations.length, stops.length, locale);
    for (const stop of stops) assert.ok(local.scopes[stop.scope], `${locale}:${stop.scope}`);
    for (const key of ['label', 'hud', 'watching', 'kicker', 'note', 'pause', 'resume', 'multi']) assert.ok(local[key], `${locale}:${key}`);
  }
  assert.equal(stops.find(stop => stop.key === 'thailand').scope, 'national');
  assert.equal(stops.find(stop => stop.key === 'malaysia').scope, 'national');
  assert.equal(stops.find(stop => stop.key === 'middle-east').scope, 'regional');
  assert.equal(coverage.malaysia.length, 2, 'Malaysia includes Peninsula and Borneo');
});

async function heroHarness(reduced = false) {
  const app = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
  const start = app.indexOf('(function initSatelliteHero() {');
  const end = app.indexOf('(function initDataLines()', start);
  assert.ok(start >= 0 && end > start);
  const elements = new Map();
  function element(id) {
    if (elements.has(id)) return elements.get(id);
    const node = {
      textContent: '', style: {}, dataset: {}, attributes: {}, listeners: {}, options: [],
      classList: { toggle() {}, add() {}, remove() {} },
      getBoundingClientRect: () => ({ top: 0, height: 180 }),
      setAttribute(name, value) { this.attributes[name] = value; },
      addEventListener(name, callback) { this.listeners[name] = callback; },
      append(option) { this.options.push(option); },
    };
    elements.set(id, node);
    return node;
  }
  const select = element('heroProjectSelect');
  element('heroLeafletCss').sheet = {};
  select.firstElementChild = { remove() {} };
  const intervals = new Map();
  const timeouts = new Map();
  let timerId = 0;
  const handlers = {};
  const markers = [];
  const flights = [];
  const point = (x, y) => ({ x, y, add(other) { return point(x + other.x, y + other.y); } });
  const map = {
    getPane: () => ({}),
    on(name, callback) { handlers[name] = callback; },
    invalidateSize() {}, stop() {}, getSize: () => ({ x: 1280, y: 626 }),
    project: position => point(position[1] * 100, position[0] * 100),
    unproject: position => ({ lat: position.y / 100, lng: position.x / 100 }),
    flyTo(center, zoom, options) {
      flights.push({ center, zoom, options });
      handlers.zoomstart?.();
      handlers.moveend?.();
      return this;
    },
  };
  const layer = () => ({ addTo() { return this; }, on() { return this; }, clearLayers() {} });
  const heroCopy = {
    hudWatching: 'SYSTEMS IN VIEW',
    theatres: Object.fromEntries(stops.map((stop, index) => [stop.key, {
      name: copy.en.locations[index], meta: copy.en.scopes[stop.scope], featuredName: stop.system,
    }])),
  };
  const window = {
    AXIOM_FOOTPRINT: context.window.AXIOM_FOOTPRINT,
    L: {}, axiom: {}, dispatchEvent() {}, addEventListener() {},
    matchMedia: () => ({ matches: false }),
  };
  Object.assign(window.L, {
    map: () => map, point, tileLayer: layer, layerGroup: layer, rectangle: layer,
    divIcon: icon => icon,
    marker(position, options) {
      const pin = element(`pin-${markers.length}`);
      const marker = {
        position, options, handlers: {},
        addTo() { return this; }, on(name, callback) { this.handlers[name] = callback; },
        setIcon(icon) { this.options.icon = icon; }, setZIndexOffset() {}, getElement: () => pin,
      };
      markers.push(marker);
      return marker;
    },
  });
  runInNewContext(app.slice(start, end), {
    window, L: window.L, axiom: window.axiom, activeLocale: 'en', uiCopy: { en: { hero: heroCopy } },
    axiomMedia: { isTouch: false, isMobile: false, isReduced: reduced },
    document: { hidden: false, getElementById: element, querySelectorAll: () => [], querySelector: () => null, createElement: () => ({}), addEventListener() {} },
    ResizeObserver: class { observe() {} }, CustomEvent: class {}, escapeHtml: value => value,
    getComputedStyle: () => ({ position: 'absolute' }),
    setTimeout(callback, delay) { const id = ++timerId; timeouts.set(id, { callback, delay }); return id; },
    clearTimeout: id => timeouts.delete(id),
    setInterval(callback) { const id = ++timerId; intervals.set(id, callback); return id; },
    clearInterval: id => intervals.delete(id),
  });
  return { elements, select, markers, intervals, timeouts, flights };
}

test('the complete tour keeps pins and scope aligned, and a pin selects its own dashboard', async () => {
  const harness = await heroHarness();
  assert.equal(harness.select.value, 'thailand');
  assert.equal(harness.markers.length, 20);
  const initial = Array.from(harness.timeouts.values()).find(timer => timer.delay === 9000);
  initial.callback();
  assert.equal(harness.select.value, stops[1].key);
  const tick = Array.from(harness.intervals.values())[0];
  for (let index = 2; index <= stops.length; index++) {
    tick();
    assert.equal(harness.select.value, stops[index % stops.length].key);
    assert.equal(harness.markers.length, 20);
  }
  const culture = harness.markers.find(marker => marker.getElement().dataset.project === 'culture');
  culture.handlers.click();
  assert.equal(harness.intervals.size, 0);
  assert.equal(harness.elements.get('heroFeaturedName').textContent, 'BKKx Culture');
  assert.equal(harness.elements.get('heroFeaturedBadge').href, 'https://bkk.nonarkara.org/');
  assert.equal(harness.elements.get('mapModeBtn').attributes['aria-pressed'], 'false');
  const campus = harness.markers.find(marker => marker.getElement().dataset.project === 'kmitl');
  campus.getElement().onkeydown({ key: ' ', preventDefault() {}, stopPropagation() {} });
  assert.equal(harness.elements.get('heroFeaturedBadge').href, 'https://kmitl.nonarkara.org/');
  assert.equal(harness.select.value, 'kmitl');
  harness.elements.get('mapModeBtn').listeners.click({ stopPropagation() {} });
  assert.equal(harness.intervals.size, 1);
  assert.equal(harness.select.value, 'muang-thong-thani');
});

test('reduced motion initializes Hold without scheduling a tour or animated flight', async () => {
  const harness = await heroHarness(true);
  assert.equal(harness.timeouts.size, 0);
  assert.equal(harness.intervals.size, 0);
  assert.equal(harness.elements.get('mapModeBtn').attributes['aria-pressed'], 'false');
  assert.equal(harness.flights[0].options.animate, false);
});

// ---------------------------------------------------------------------------
// The system count is stated in four places: the hero stat, the section meta,
// the proof line, and the catalogue itself. They drifted apart silently — the
// hero said 38 while the catalogue held 67 and three other strings said 67.
// A number a judge can check and find wrong is worse than no number, so the
// hero now counts the DOM at runtime and these assertions keep the rest honest.
// ---------------------------------------------------------------------------

const app = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
const catalogLinks = (html.match(/sys-cell__link/g) || []).length;

test('the hero system count is computed from the catalogue, never written by hand', () => {
  assert.match(html, /data-count="catalog"/,
    'the hero stat must carry data-count="catalog" so runtime overwrites any stale literal');
  assert.match(app, /querySelectorAll\('\.sys-cell__link'\)/,
    'the count must be derived from the rendered catalogue');
  const heroStat = html.match(/<span class="hero-stat-value" data-count="catalog">(\d+)<\/span>/);
  assert.ok(heroStat, 'hero stat not found');
  assert.equal(Number(heroStat[1]), catalogLinks,
    `the literal fallback in the markup (${heroStat[1]}) must match the catalogue (${catalogLinks})`);
});

test('every stated system count agrees with the catalogue', () => {
  const claims = Array.from(app.matchAll(/'(\d+) systems/g), m => Number(m[1]));
  assert.ok(claims.length >= 2, 'expected the system count to be stated in app.js');
  for (const claim of claims) {
    assert.equal(claim, catalogLinks,
      `app.js claims ${claim} systems but the catalogue renders ${catalogLinks}`);
  }
});

test('Thai footer uses the shared live count instead of a separate historical claim', () => {
  const footer = html.match(/<p class="foot__fineprint-p foot-th-only" lang="th">([\s\S]*?)<\/p>/)?.[1];
  assert.ok(footer, 'Thai footer statement is preserved');
  assert.match(footer, /<span data-count="live">\d+<\/span>/);
  assert.doesNotMatch(footer.replace(/<span data-count="live">\d+<\/span>/, ''), /\d/);
});

// ---------------------------------------------------------------------------
// The assertion above only ever matched English, because "'67 systems'" is
// English. Thai, Chinese, Korean, Japanese and Vietnamese each state the count
// in their own grammar, so the five of them could drift and the guard above
// would still be green. It did: five proof lines sat at 38 for months.
//
// app.js carries the proof line twice. The legacy block is overwritten at load
// by catalogReleaseCopy, so what renders is the second one -- but the legacy
// copy still sits in the file, where the next reader greps for it and finds a
// number the site does not use.
//
// So the rule is stated as an invariant over every numeral, not as a pattern:
// the only two numbers a proof line is allowed to contain are the catalogue
// size and the country count. That catches a wrong count in any language, in
// either copy block, and it does not need to know seven grammars.
// ---------------------------------------------------------------------------
const COUNTRIES = 5;

test('every proof line, in every locale and both copy blocks, states only real counts', () => {
  const proofLines = Array.from(app.matchAll(/proofLine:\s*'([^']*)'/g), m => m[1]);
  assert.ok(proofLines.length >= 14,
    `expected proof lines for 7 locales across two copy blocks, found ${proofLines.length}`);

  for (const line of proofLines) {
    const numerals = (line.match(/\d+/g) || []).map(Number);
    for (const n of numerals) {
      assert.ok(n === catalogLinks || n === COUNTRIES,
        `proof line states ${n}, which is neither the catalogue (${catalogLinks}) ` +
        `nor the country count (${COUNTRIES}): "${line.slice(0, 60)}"`);
    }
  }
});

test('the country count is the same in every locale', () => {
  const sysMeta = Array.from(app.matchAll(/sysMeta:\s*'([^']*)'/g), m => m[1]);
  assert.ok(sysMeta.length >= 4, 'expected sysMeta across locales');
  for (const line of sysMeta) {
    const country = (line.match(/(\d+)\s*(?:countries|ประเทศ|个国家|개국|か国|quốc gia)/) || [])[1];
    assert.ok(country, `no country count found in sysMeta: "${line}"`);
    assert.equal(Number(country), COUNTRIES,
      `sysMeta says ${country} countries, expected ${COUNTRIES}: "${line}"`);
  }
});

// ---------------------------------------------------------------------------
// Wrapping a thumbnail in <picture> means placing </picture> after the whole
// <img …> tag. Matching only up to loading="lazy" splits the attribute list and
// the parser renders the leftover alt text as visible copy — which is exactly
// what happened the first time. These assert the structure, not the intent.
// ---------------------------------------------------------------------------

test('every <picture> wraps one complete <img>, never a split attribute list', () => {
  const pictures = html.match(/<picture>[\s\S]*?<\/picture>/g) || [];
  assert.ok(pictures.length > 0, 'expected catalogue thumbnails to be <picture>-wrapped');
  for (const pic of pictures) {
    assert.equal((pic.match(/<img /g) || []).length, 1, 'each <picture> holds exactly one <img>');
    assert.match(pic, /<img[^>]*\/>|<img[^>]*>[\s\S]*<\/picture>/, 'the <img> tag must close inside the <picture>');
    assert.doesNotMatch(pic, /<\/picture>\s+[a-z-]+="/, 'an attribute must not fall outside the tag');
    assert.match(pic, /<picture>\s*<source /, 'the webp <source> must come first');
  }
});

test('every wrapped thumbnail has a webp source and a real fallback on disk', () => {
  for (const pic of html.match(/<picture>[\s\S]*?<\/picture>/g) || []) {
    const webp = pic.match(/<source srcset="([^"]+)"/)?.[1];
    const fallback = pic.match(/<img[^>]*src="([^"]+)"/)?.[1];
    assert.ok(webp && fallback, 'each wrapper needs both a webp source and a fallback img');
    assert.ok(existsSync(new URL(`../public/${webp}`, import.meta.url)), `${webp} missing`);
    assert.ok(existsSync(new URL(`../public/${fallback}`, import.meta.url)), `${fallback} missing`);
  }
});
