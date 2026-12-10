import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');

// The phone footer is a 4- or 3-column grid whose last two links start a row.
test('phone footer never leaves one link alone on a row', () => {
  const nav = read('index.html').match(/<nav class="nav" aria-label="Footer">([\s\S]*?)<\/nav>/)[1];
  const links = nav.match(/<a /g).length;
  assert.match(read('rams.css'), /\.foot__row \.nav a:nth-last-child\(2\) \{\s*grid-column-start: 1;/);
  for (const cols of [3, 4]) assert.notEqual((links - 2) % cols, 1, `${links} links, ${cols} columns`);
});
