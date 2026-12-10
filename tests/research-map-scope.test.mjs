import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { renderMain, bookData } from '../scripts/research/build.mjs';

test('main research keeps filters while the reading room retains its map', async () => {
  const { papers } = JSON.parse(await readFile(new URL('../data/research.json', import.meta.url)));
  const main = renderMain(papers);
  const context = { window: {} };
  runInNewContext(bookData(papers), context);
  assert.doesNotMatch(main, /data-research-map/);
  assert.match(main, /data-research-region/);
  assert.match(context.window.AXIOM_RESEARCH.html, /data-research-map/);
});
