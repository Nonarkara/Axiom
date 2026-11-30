import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('brand kit is absent from Axiom navigation but retained in the book', async () => {
  const main = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  const book = await readFile(new URL('../axiomx/reader.js', import.meta.url), 'utf8');
  assert.match(main, /<section[^>]*id="brand"[^>]*\bhidden\b/);
  assert.doesNotMatch(main, /href="#brand"/);
  assert.match(book, /corporate-identity\/axiom-brand-01-cover\.png/);
  assert.match(book, /corporate-identity\/axiom-brand-08-voice\.png/);
});
