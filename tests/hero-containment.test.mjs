import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// The hero map was position:fixed and painted over the left 68% of every
// section below it, on every desktop width, while the suite stayed green.
test('the hero map and canvas are never fixed to the viewport', async () => {
  const css = (await readFile(new URL('../public/hero.css', import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/#heroMap(?![\w -])|#heroCanvas(?![\w -])/.test(selector.trim())) continue;
    assert.doesNotMatch(body, /position:\s*(fixed|sticky)/, `${selector.trim()} escapes the hero`);
  }
});
