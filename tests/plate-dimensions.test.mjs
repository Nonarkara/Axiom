import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

// The reading room hands the browser a width and a height for every plate it
// shows, and the browser reserves that box before the picture arrives. If the
// declared size and the file disagree, the page reserves a box the picture
// does not fit and then shifts when it loads.
//
// Three plates had their pair reversed — a landscape painting declared as a
// portrait — so the reserved box was up to 564px narrower than the picture
// that landed in it. This guard is what stops it happening again.
//
// The size is written at the source, data/catalogue/plates.json, and carried
// into axiomx/plates.js by scripts/catalogue/build.mjs. A hand-edit of the
// generated file is taken away by the next build, so this reads the source.

const plates = JSON.parse(
  readFileSync(new URL('../data/catalogue/plates.json', import.meta.url), 'utf8'));

function imageSize(rel) {
  const out = execFileSync(
    'sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', rel],
    { encoding: 'utf8' });
  const w = Number(/pixelWidth:\s*(\d+)/.exec(out)[1]);
  const h = Number(/pixelHeight:\s*(\d+)/.exec(out)[1]);
  return { w, h };
}

test('every plate declares the size of the file it points at', () => {
  const mismatches = [];
  for (const [id, plate] of Object.entries(plates)) {
    const file = new URL(`../axiomx/art/${id}.webp`, import.meta.url);
    if (!existsSync(file)) continue;
    const { w, h } = imageSize(file.pathname);
    if (plate.width !== w || plate.height !== h) {
      mismatches.push(`${id}: declares ${plate.width}x${plate.height}, file is ${w}x${h}`);
    }
  }
  assert.deepEqual(mismatches, [],
    `the declared size must match the file:\n  ${mismatches.join('\n  ')}`);
});

test('the generated plate list carries the same sizes as the source', () => {
  const generated = readFileSync(new URL('../axiomx/plates.js', import.meta.url), 'utf8');
  const sandbox = { window: {} };
  // plates.js assigns window.AXIOM_PLATES; read it without executing the page.
  const assign = /window\.AXIOM_PLATES\s*=\s*(\{[\s\S]*?\n\});/.exec(generated);
  assert.ok(assign, 'axiomx/plates.js does not assign window.AXIOM_PLATES');
  // The generated list ends with a trailing comma before the closing brace,
  // which JSON does not take.
  const parsed = JSON.parse(assign[1].replace(/,(\s*})$/, '$1'));
  for (const [id, plate] of Object.entries(plates)) {
    const fields = parsed[id];
    assert.ok(fields, `${id} is missing from axiomx/plates.js`);
    assert.equal(fields[7], plate.width,
      `${id} width in axiomx/plates.js is ${fields[7]}, the source says ${plate.width}`);
    assert.equal(fields[8], plate.height,
      `${id} height in axiomx/plates.js is ${fields[8]}, the source says ${plate.height}`);
  }
});

test('no plate declares a portrait box for a landscape picture', () => {
  // The exact defect that shipped: the pair was reversed, so the reserved
  // box was the wrong way round.
  const reversed = [];
  for (const [id, plate] of Object.entries(plates)) {
    const file = new URL(`../axiomx/art/${id}.webp`, import.meta.url);
    if (!existsSync(file)) continue;
    const { w, h } = imageSize(file.pathname);
    const declaredPortrait = plate.height > plate.width;
    const filePortrait = h > w;
    if (declaredPortrait !== filePortrait) {
      reversed.push(`${id}: declares ${plate.width}x${plate.height}, file is ${w}x${h}`);
    }
  }
  assert.deepEqual(reversed, [],
    `a plate must not declare a box the wrong way round:\n  ${reversed.join('\n  ')}`);
});
