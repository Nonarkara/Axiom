#!/usr/bin/env node
// slop-selftest.mjs — validate the checker against its own fixture before trusting it.
//
// The reference build in tools/slop-check.mjs was written by the guide's author and
// never executed by them: Appendix A says "Not executed during this document's
// authoring. Validate with Appendix B before trusting." A guard that has never
// failed is not a guard, so the fixture has to make it fail here, in this
// repository, before the checker is pointed at a live site.
//
//   node tools/slop-selftest.mjs
//
// Exit 0 = the checker found what the fixture hides. Exit 1 = it missed something,
// and the checker is not to be trusted yet.
//
// Two fixtures are checked, and the reason is written down here.
//
// 1. tools/__fixtures__/slop-fixture.html — Appendix B, verbatim. Every defect
//    Appendix B lists must appear, except CH-01.
//
// 2. tools/__fixtures__/slop-fixture-chrome.html — a fixed bar that genuinely
//    exceeds the chrome budget in §7 ("≤18% viewport height phones, ≤12%
//    desktop"). CH-01 is checked here.
//
// Why CH-01 is checked apart: Appendix B expects a 90px fixed bar to raise
// CH-01, and §7 sets the budget at ≈150px @844 and ≈108px @900. A 90px bar is
// inside that budget, so the reference build is right not to fire and Appendix
// B's line is an authoring slip in a table the guide itself says was never
// run. §5 is explicit — CH-01 fires when chrome "exceed[s] budget (§7)" — so
// the budget wins. The rule is therefore proved live against a bar that does
// exceed it, rather than proved wrong against a bar that does not.

import { spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// The fixtures are handed over as files, not over a socket. An earlier version
// served them from this process and then waited for the checker with
// spawnSync — which blocks the event loop, so the server could never answer
// the request the child was making. The child waited for a reply that could
// not arrive, the goto timed out after thirty seconds, and the checker ran
// against nothing. The test then reported a verdict about a page it never
// loaded. A guard that measures the wrong thing is worse than no guard.

function runChecker(fixtureRel) {
  const out = mkdtempSync(path.join(tmpdir(), 'slop-selftest-'));
  const fixtureCopy = path.join(out, 'fixture.html');
  writeFileSync(fixtureCopy, readFileSync(path.join(root, fixtureRel), 'utf8'));
  const url = `file://${fixtureCopy}`;

  const result = spawnSync(process.execPath, [
    path.join(root, 'tools/slop-check.mjs'), url, '--out', out,
  ], { cwd: root, encoding: 'utf8', env: { ...process.env, PW_MODULE: process.env.PW_MODULE || 'playwright' } });

  let packet = null;
  try {
    packet = JSON.parse(readFileSync(path.join(out, 'findings.json'), 'utf8'));
  } catch {
    console.error(`the checker wrote no findings.json for ${fixtureRel} — it did not run.`);
    console.error(result.stdout || '', result.stderr || '');
  }
  rmSync(out, { recursive: true, force: true });
  return { packet, result };
}

const main = runChecker('tools/__fixtures__/slop-fixture.html');
const chrome = runChecker('tools/__fixtures__/slop-fixture-chrome.html');

if (!main.packet || !chrome.packet) {
  console.error('\nThe checker is not trusted yet: it did not run.');
  process.exit(1);
}

const found = new Set(main.packet.findings.map((f) => f.pattern));
const chromeFound = new Set(chrome.packet.findings.map((f) => f.pattern));

// The expectations Appendix B states. Each is a defect the fixture hides on
// purpose: the checker has to see it.
const EXPECTED = [
  ['SP-01', 'a 1200px box overflows a 320px viewport'],
  ['LG-01', 'the logo sits in a bordered box'],
  ['TH-02', 'Thai at line-height 1.1 clips its tone marks'],
  ['AX-02', 'a 16px button with no hit extension'],
  ['FM-01', 'a 12px input zooms the page on focus in Safari'],
  ['MSH-03', 'a 60vh empty band is a void'],
  ['SP-03', 'two identical substantial sections duplicate'],
  ['MO-07', 'no prefers-reduced-motion path'],
];

const missing = EXPECTED.filter(([id]) => !found.has(id));
const s0 = main.packet.findings.filter((f) => f.severity === 'S0').length;
const s1 = main.packet.findings.filter((f) => f.severity === 'S1').length;

// The advisory census must see Inter — the banned default face.
const census = main.packet.advisory.find((a) => a.pattern === 'CENSUS');
const fonts = census ? (census.evidence.fonts || {}) : {};
// The census reports an array of family names; an object of counts is also
// accepted, because a reader of the first version of this file saw it fail
// for reading an array as an object and concluded the checker had missed it.
const fontNames = Array.isArray(fonts) ? fonts : Object.keys(fonts);
const sawInter = fontNames.some((f) => /Inter/i.test(f));

console.log(`checker found: ${[...found].sort().join(', ')}`);
console.log(`chrome fixture found: ${[...chromeFound].sort().join(', ')}`);
console.log(`S0=${s0} S1=${s1} advisory=${main.packet.advisory.length}`);

let ok = true;
if (missing.length) {
  ok = false;
  console.error('\nMISSED:');
  for (const [id, why] of missing) console.error(`  ${id} — ${why}`);
}
if (!chromeFound.has('CH-01')) {
  ok = false;
  console.error('\nMISSED: CH-01 — a fixed bar that exceeds the §7 chrome budget did not raise the finding.');
}
if (!sawInter) {
  ok = false;
  console.error('\nMISSED: the font census did not report Inter (the advisory NG-05 signal).');
}
if (s0 === 0) {
  ok = false;
  console.error('\nMISSED: no S0 at all — a fixture with overflow, a 90px bar and duplicate sections must produce S0 findings.');
}

if (!ok) {
  console.error('\nThe checker is not trusted yet: fix it before pointing it at a live site.');
  process.exit(1);
}
console.log('\nPASS — the checker sees every defect the fixture hides, and the fixture is not clean.');
process.exit(0);
