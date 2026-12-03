// The contract has to describe the product that actually ships.
//
// CLAUDE.md carries an anti-regression list: the features that make Axiom
// Axiom. A list that names things the page no longer has is worse than no
// list, because the next agent reads it as law and restores what was
// retired — that is how a dark theme retired in July came back as a
// "missing" item months later.
//
// So this test holds both ends: every feature the contract names must be in
// the page, and every artefact the contract calls generated must match its
// source. The list lives in CLAUDE.md; this file holds the machine part of
// the same promise.
//
//   npm test                 # runs it with everything else
//   node --test tests/contract.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = await readFile(path.join(root, 'public/index.html'), 'utf8');
const bookHtml = await readFile(path.join(root, 'axiomx/index.html'), 'utf8');
const css = await readFile(path.join(root, 'public/rams.css'), 'utf8');

// ── the features the anti-regression list names ────────────────────────────
const LIVING = [
  ['the hero map', /id="heroMap"/],
  ['the AUTO TOUR control', /id="mapModeBtn"/],
  ['the map mode strip', /class="map-mode"/],
  ['the satellite HUD', /class="sat-hud"/],
  ['the theatre HUD row', /sat-hud-theatre/],
  ['the canvas background', /id="heroCanvas"/],
  ['the rotating featured card', /id="heroFeaturedName"/],
  ['the city node strip', /class="hero-node-strip/],
  ['the node rail', /id="heroNodeRail"/],
];

test('every feature the contract names is still in the page', () => {
  for (const [name, pattern] of LIVING) {
    assert.match(html, pattern, `${name} is missing from public/index.html — the contract and the product have drifted apart`);
  }
});

test('the classes that carry the aesthetic are still in the page', () => {
  for (const cls of ['sys-cell', 'cx-bar', 'sat-hud', 'hero-console', 't-label']) {
    assert.ok(html.includes(cls), `the "${cls}" pattern is missing from public/index.html`);
  }
});

// ── what the contract retired must stay retired ───────────────────────────
test('the retired masterpiece theme is not imposed on the page', () => {
  assert.ok(!/data-theme="masterpiece"/.test(html), 'data-theme="masterpiece" came back; the theme was retired on 2026-07-05');
  assert.ok(!/theme-masterpiece\.css/.test(html), 'theme-masterpiece.css is linked again; the theme was retired on 2026-07-05');
});

test('the seven locales are all wired', () => {
  for (const locale of ['en', 'th', 'zh', 'ko', 'ja', 'vi', 'ts']) {
    assert.ok(html.includes(`data-locale="${locale}"`), `the ${locale} locale button is missing`);
  }
});

test('the reading room carries its own locales', () => {
  for (const locale of ['en', 'th', 'zh', 'ko', 'ja', 'vi']) {
    assert.ok(bookHtml.includes(`data-locale="${locale}"`), `the reading room lost its ${locale} locale button`);
  }
});

// ── one source per artefact ───────────────────────────────────────────────
function run(script, args = []) {
  const result = spawnSync(process.execPath, [path.join(root, script), ...args], {
    cwd: root,
    encoding: 'utf8',
  });
  return {
    code: result.status,
    output: `${result.stdout || ''}${result.stderr || ''}`,
  };
}

test('the catalogue artefacts match their source', () => {
  const result = run('scripts/catalogue/check.mjs');
  assert.equal(result.code, 0, `the catalogue artefacts drifted from data/catalogue:\n${result.output}`);
});

test('the research artefacts match their source', () => {
  const result = run('scripts/research/build.mjs', ['--check']);
  assert.equal(result.code, 0, `the research artefacts drifted from data/research.json:\n${result.output}`);
});

// ── radius zero, without the retired theme ────────────────────────────────
test('no box on the main site is rounded', () => {
  // 50% is a circle — the status dots. Anything else is a rounded box, and
  // the house rule is radius zero. The retired masterpiece theme used to
  // enforce this with `border-radius: 0 !important`; now the stylesheets
  // have to hold it themselves.
  const offenders = [];
  for (const match of css.matchAll(/border-radius:\s*([^;]+);/g)) {
    const value = match[1].trim();
    if (value === '0' || value === '50%' || value === '0 0' || value === '100%') continue;
    offenders.push(value);
  }
  assert.deepEqual(offenders, [], `rounded boxes in rams.css: ${offenders.join(', ')}`);
});
