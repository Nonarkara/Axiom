// A link may not contain interactive content.
//
// The catalogue card is a link to a live system: one tap on any part of it
// opens the system. That is the promise the card makes to the reader, and it
// is why the card is one big target rather than a small link at the bottom.
//
// Interactive content inside a link breaks that promise in two ways. The HTML
// spec forbids it outright (the content model of <a> allows no interactive
// content descendant), and in practice the two behaviours collide: a tap on a
// <summary> inside a link expands a paragraph in some engines and follows the
// link in others, so the same gesture does two different things depending on
// the browser.
//
// This guard exists because the catalogue tried it once. Commit 359cb6f
// hand-edited the generated HTML to collapse each lede behind a <details>,
// the next catalogue rebuild wiped it out, and the CSS written for it stayed
// behind as dead weight — along with a 44px tap-target rule for a selector
// that was on no page at all.
//
// The falsifier is the markup that actually shipped, verbatim:
// tests/fixtures/sys-cell-collapsed-lede.html. The guard has to flag it, or
// it is not a guard.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Elements that carry behaviour of their own. */
const INTERACTIVE_TAGS = [
  'button', 'input', 'select', 'textarea', 'details', 'summary',
  'dialog', 'form', 'iframe', 'object', 'embed', 'option', 'optgroup',
];

/** ARIA roles that turn a plain element into a control. */
const INTERACTIVE_ROLES = ['button', 'link', 'checkbox', 'radio', 'switch', 'tab', 'menuitem', 'textbox', 'combobox'];

/**
 * Every link in `html`, with the slice of markup it contains.
 * @returns {{ start: number, end: number, tag: string, inner: string }[]}
 */
export function linksIn(html) {
  const links = [];
  const open = /<a\b[^>]*>/gi;
  let match;
  while ((match = open.exec(html)) !== null) {
    const start = match.index;
    const innerStart = match.index + match[0].length;
    // walk forward to the matching </a>; anchors cannot legally nest, so the
    // first </a> closes the link unless a nested <a> opened one.
    let depth = 1;
    let cursor = innerStart;
    const tag = /<(\/?)a\b[^>]*>/gi;
    tag.lastIndex = innerStart;
    let step;
    let end = html.length;
    while ((step = tag.exec(html)) !== null) {
      if (step[1] === '/') {
        depth -= 1;
        if (depth === 0) { end = step.index; break; }
      } else {
        depth += 1;
      }
      cursor = step.index;
    }
    links.push({
      start,
      end,
      tag: match[0],
      inner: html.slice(innerStart, end),
    });
    open.lastIndex = end;
  }
  return links;
}

/**
 * The interactive descendants of one link's contents.
 * @returns {{ kind: string, detail: string }[]}
 */
export function interactiveInside(inner) {
  const found = [];
  for (const tag of INTERACTIVE_TAGS) {
    const re = new RegExp(`<${tag}\\b`, 'gi');
    const hit = re.exec(inner);
    if (hit) found.push({ kind: 'element', detail: `<${tag}>` });
  }
  for (const role of INTERACTIVE_ROLES) {
    const re = new RegExp(`role\\s*=\\s*["']${role}["']`, 'gi');
    if (re.test(inner)) found.push({ kind: 'role', detail: `role="${role}"` });
  }
  if (/\bcontenteditable\s*=\s*["']?(?!false)/i.test(inner)) {
    found.push({ kind: 'element', detail: 'contenteditable' });
  }
  return found;
}

/** Every interactive descendant of every link in the document. */
export function violationsIn(html) {
  const violations = [];
  for (const link of linksIn(html)) {
    for (const hit of interactiveInside(link.inner)) {
      violations.push({
        tag: link.tag.replace(/\s+/g, ' ').slice(0, 90),
        detail: hit.detail,
      });
    }
  }
  return violations;
}

const PAGES = [
  'public/index.html',
  'public/404.html',
  'public/record.html',
  'axiomx/index.html',
  'axiomx/404.html',
];

test('the guard can still fail — it flags the markup that actually shipped', () => {
  const fixture = readFileSync(path.join(root, 'tests/fixtures/sys-cell-collapsed-lede.html'), 'utf8');
  const violations = violationsIn(fixture);
  assert.ok(violations.length > 0, 'the guard must flag the historical collapsed catalogue card');
  const kinds = violations.map((v) => v.detail);
  assert.ok(kinds.includes('<details>'), `expected <details> to be flagged, got ${kinds.join(', ')}`);
  assert.ok(kinds.includes('<summary>'), `expected <summary> to be flagged, got ${kinds.join(', ')}`);
});

test('no shipped page puts interactive content inside a link', () => {
  for (const page of PAGES) {
    const file = path.join(root, page);
    let html;
    try {
      html = readFileSync(file, 'utf8');
    } catch {
      continue; // a page that does not exist is not a page
    }
    const violations = violationsIn(html);
    assert.deepEqual(
      violations,
      [],
      `${page} puts interactive content inside a link:\n`
        + violations.map((v) => `  ${v.detail} in ${v.tag}`).join('\n'),
    );
  }
});

test('every summary belongs to a details', () => {
  for (const page of PAGES) {
    const file = path.join(root, page);
    let html;
    try {
      html = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    const summaries = [...html.matchAll(/<summary\b/gi)].length;
    const details = [...html.matchAll(/<details\b/gi)].length;
    assert.ok(summaries <= details, `${page} has ${summaries} <summary> but only ${details} <details>`);
  }
});
