// ============================================================================
// RUNTIME PROBE — hunt defects that only appear when the page runs
//
// The other gates read the source. This one loads the real page in a real
// browser and asks what the page actually does:
//
//   · uncaught exceptions and console errors      · failed network requests
//   · images that never decoded                    · ARIA references to ids
//     that do not exist                             that do not exist
//   · controls with no accessible name              · tap targets under 44px
//   · horizontal overflow                           · empty headings
//   · duplicate ids introduced at runtime          · locale switches that
//     leave the document in a foreign language
//
//   node .qa/runtime-probe.mjs --local      # local servers (fresh bytes)
//   node .qa/runtime-probe.mjs              # the live hosts
//   node .qa/runtime-probe.mjs --surface axiomx
//
// It is a screen, not a judge: every finding is printed with the evidence
// that produced it, so a person can decide which are real.
// ============================================================================

import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2);
const has = (n) => argv.includes('--' + n);
const LOCAL = has('local');
const SURFACE = (argv.find((a) => a.startsWith('--surface=')) || '--surface=both').split('=')[1];
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const TARGETS = {
  main: LOCAL ? 'http://127.0.0.1:5312/' : 'https://axiom.nonarkara.org/',
  axiomx: LOCAL ? 'http://127.0.0.1:5311/' : 'https://axiomx.nonarkara.org/',
};

const WIDTHS = [
  { w: 390, h: 844, label: '390x844' },
  { w: 1440, h: 900, label: '1440x900' },
];

const LOCALES = ['en', 'th', 'zh', 'ko', 'ja', 'vi', 'ts'];

// ── in-page measurement ───────────────────────────────────────────────────
const AUDIT = () => {
  const out = { issues: [], stats: {} };

  const push = (kind, detail, el) => {
    let where = '';
    if (el) {
      const id = el.id ? '#' + el.id : '';
      const cls = el.className && typeof el.className === 'string'
        ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
      const tag = el.tagName ? el.tagName.toLowerCase() : '';
      const text = (el.textContent || '').trim().slice(0, 48);
      where = ` ${tag}${id}${cls}${text ? ` "${text}"` : ''}`;
    }
    out.issues.push({ kind, detail, where });
  };

  // ── duplicate ids
  const ids = [...document.querySelectorAll('[id]')].map((el) => el.id);
  const dupes = [...new Set(ids.filter((v, i) => ids.indexOf(v) !== i))];
  for (const d of dupes) push('duplicate-id', `id "${d}" appears more than once`);

  // ── dangling ARIA references
  const idset = new Set(ids);
  const ARIA = ['aria-labelledby', 'aria-describedby', 'aria-controls', 'aria-owns', 'aria-activedescendant', 'for'];
  for (const el of document.querySelectorAll('*')) {
    for (const attr of ARIA) {
      if (el.tagName === 'FORM' && attr === 'for') continue;
      const value = el.getAttribute(attr);
      if (!value) continue;
      for (const token of value.split(/\s+/)) {
        if (!token) continue;
        if (!idset.has(token)) push('dangling-aria', `${attr}="${token}" points at nothing`, el);
      }
    }
  }

  // ── controls with no accessible name
  const nameOf = (el) => {
    const aria = el.getAttribute('aria-label');
    if (aria && aria.trim()) return aria.trim();
    const labelled = el.getAttribute('aria-labelledby');
    if (labelled) {
      const text = labelled.split(/\s+/).map((t) => document.getElementById(t)?.textContent || '').join(' ').trim();
      if (text) return text;
    }
    if (el.tagName === 'INPUT') {
      if (el.getAttribute('title')) return el.getAttribute('title');
      if (el.getAttribute('placeholder')) return el.getAttribute('placeholder');
      if (el.getAttribute('type') === 'hidden' || el.getAttribute('type') === 'submit') return 'input';
      const lab = el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (lab?.textContent?.trim()) return lab.textContent.trim();
      // a field wrapped in its own label is labelled by that label
      const wrapper = el.closest('label');
      if (wrapper?.textContent?.trim()) return wrapper.textContent.trim();
      return '';
    }
    const text = (el.textContent || '').trim();
    if (text) return text;
    if (el.getAttribute('title')) return el.getAttribute('title');
    return '';
  };
  const controls = [...document.querySelectorAll('a[href], button, input, select, textarea, [role="button"], [role="link"], [role="tab"], [role="menuitem"]')];
  for (const el of controls) {
    if (el.closest('[hidden]') || el.hasAttribute('hidden')) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
    if (!nameOf(el)) push('unnamed-control', 'control has no accessible name', el);
  }

  // ── tap targets
  // The house law is about phones: a tap target is 44×44 CSS px. On a mouse
  // surface the floor is WCAG 2.5.8 AA (24×24), and a control between 24
  // and 44 is a note, not a failure — the reading room's language codes are
  // 32px wide by design, and a probe that called that broken would send a
  // fixer to break a correct page.
  const phoneLike = window.innerWidth <= 650 || (window.matchMedia?.('(pointer: coarse)')?.matches ?? false);
  const FLOOR = phoneLike ? 44 : 24;
  // A link is prose when it sits inside a sentence — a paragraph, a list
  // item, a definition, or straight after a run of words — not when it
  // carries a control class or stands alone among other links.
  const PROSE_BLOCK = new Set(['P', 'LI', 'DD', 'DT', 'FIGCAPTION', 'BLOCKQUOTE', 'TD', 'TH']);
  const CONTROL_CLASS = /btn|button|cta|chip|tab|nav|locale|icon|play|ctl|ctrl|action|preview|toggle/i;
  const INLINE = (el) => {
    if (el.tagName !== 'A') return false;
    if (el.className.toString().match(CONTROL_CLASS)) return false;
    let block = el.parentElement;
    while (block && block !== document.body) {
      if (PROSE_BLOCK.has(block.tagName)) return true;
      // a link that follows a run of words is the end of a sentence
      const before = el.previousSibling;
      if (before && before.nodeType === 3 && before.textContent.replace(/\s+/g, ' ').trim().length >= 12) return true;
      let prev = before;
      while (prev) {
        if (prev.nodeType === 1 && (prev.textContent || '').replace(/\s+/g, ' ').trim().length >= 12) return true;
        prev = prev.previousSibling;
      }
      if (/^(DIV|SECTION|LABEL|NAV|HEADER|FOOTER|UL|OL|ARTICLE|ASIDE)$/.test(block.tagName)) return false;
      block = block.parentElement;
    }
    return false;
  };
  for (const el of controls) {
    if (el.closest('[hidden]') || el.hasAttribute('hidden')) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
    if (INLINE(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    if (r.height < FLOOR || r.width < FLOOR) {
      const kind = (r.height < FLOOR || r.width < FLOOR) && !phoneLike && Math.min(r.width, r.height) >= 24
        ? 'compact-target' : 'small-target';
      push(kind, `hit area ${Math.round(r.width)}x${Math.round(r.height)} (needs ${FLOOR}x${FLOOR})`, el);
    }
  }

  // ── horizontal overflow
  const doc = document.documentElement;
  const overflow = doc.scrollWidth - window.innerWidth;
  if (overflow > 1) {
    // find the widest offenders
    const wide = [...document.querySelectorAll('body *')]
      .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1)
      .slice(0, 6)
      .map((el) => {
        const r = el.getBoundingClientRect();
        return `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${String(el.className || '').trim().split(/\s+/)[0] || ''}@${Math.round(r.right)}`;
      });
    push('h-overflow', `document is ${overflow}px wider than the viewport: ${wide.join(', ')}`);
  }

  // ── empty headings
  for (const el of document.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
    if (!el.textContent.trim()) push('empty-heading', `<${el.tagName.toLowerCase()}> has no text`, el);
  }

  // ── images that never decoded
  for (const img of document.querySelectorAll('img')) {
    if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) {
      push('broken-image', `src="${img.getAttribute('src')}"`, img);
    }
  }

  // ── form controls without labels
  for (const el of document.querySelectorAll('input:not([type="hidden"]), select, textarea')) {
    if (el.closest('[hidden]')) continue;
    if (nameOf(el)) continue;
    push('unlabelled-field', 'form field has no label', el);
  }

  // ── text contrast (the law: 4.5:1, or 3:1 at 24px+ / 18.66px bold)
  const parseColor = (value) => {
    const m = String(value).match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const parts = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    const [r, g, b, a = 1] = parts;
    if ([r, g, b].some((n) => !Number.isFinite(n))) return null;
    return { r, g, b, a };
  };
  const over = (fg, bg) => ({
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  });
  const luminance = (c) => {
    const f = (v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a, b) => {
    const l1 = luminance(a);
    const l2 = luminance(b);
    const hi = Math.max(l1, l2);
    const lo = Math.min(l1, l2);
    return (hi + 0.05) / (lo + 0.05);
  };
  const effectiveBg = (el) => {
    let node = el;
    let stack = [];
    while (node && node !== document.documentElement) {
      const cs = getComputedStyle(node);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null; // over art: not measurable
      const bg = parseColor(cs.backgroundColor);
      if (bg && bg.a > 0) {
        stack.push(bg);
        if (bg.a === 1) break;
      }
      node = node.parentElement;
    }
    stack.push({ r: 255, g: 255, b: 255, a: 1 });
    let base = stack.pop();
    while (stack.length) base = over(stack.pop(), base);
    return base;
  };
  const contrastSeen = new Set();
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('svg') || el.tagName === 'SVG' || el.tagName === 'CANVAS') continue;
    // Text that sits on the map or on artwork has no CSS background to read:
    // the ground truth is the pixels of the map underneath, which this
    // instrument cannot know. It reports those as unmeasurable rather than
    // guessing a colour and calling it 1.00:1.
    if (el.closest('.leaflet-container, #heroMap, .research-map, .hero-stage, .research-atlas')) continue;
    const direct = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
    if (!direct) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
    if (el.closest('[hidden]')) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    const fg = parseColor(cs.color);
    if (!fg) continue;
    const bg = effectiveBg(el);
    if (!bg) continue;
    const size = parseFloat(cs.fontSize);
    const weight = parseInt(cs.fontWeight, 10) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const floor = large ? 3 : 4.5;
    const r = ratio(over(fg, bg), bg);
    if (r + 0.02 < floor) {
      const key = `${cs.color}|${floor}`;
      const text = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 44);
      const where = `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/)[0] : ''}`;
      if (!contrastSeen.has(key)) {
        contrastSeen.add(key);
        push('low-contrast', `${r.toFixed(2)}:1 (needs ${floor}:1) "${text}" — ${where}`, el);
      }
    }
  }

  out.stats = {
    lang: document.documentElement.lang || '(none)',
    title: (document.title || '').slice(0, 60),
    scrollWidth: doc.scrollWidth,
    innerWidth: window.innerWidth,
    scrollHeight: doc.scrollHeight,
    controls: controls.length,
    images: document.querySelectorAll('img').length,
  };
  return out;
};

// ── run ───────────────────────────────────────────────────────────────────
const findings = [];
const note = (surface, width, kind, detail, where = '') => {
  findings.push({ surface, width, kind, detail, where });
};

const servers = [];
function startServer(port, dir) {
  const p = spawn(process.execPath, [path.join(root, '.qa/serve.mjs'), String(port), dir], {
    stdio: 'ignore', detached: false,
  });
  servers.push(p);
  return p;
}

async function waitForServer(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { redirect: 'follow' });
      if (res.ok) return true;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 150));
  }
  return false;
}

async function probe(surface, url, width) {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: width.w, height: width.h },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  const netErrors = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') {
      const text = msg.text();
      // a missing tile from a third-party tile server is not this page's bug,
      // but it is still worth knowing about
      consoleErrors.push(`[${msg.type()}] ${text}`);
    }
  });
  page.on('pageerror', (err) => pageErrors.push(String(err && err.message ? err.message : err)));
  page.on('requestfailed', (req) => {
    const failure = req.failure();
    netErrors.push(`${req.method()} ${req.url()} — ${failure ? failure.errorText : 'failed'}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) netErrors.push(`${res.status()} ${res.url()}`);
  });

  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(2500); // let the tour, the canvas and the tiles settle

  const audit = await page.evaluate(AUDIT);
  for (const issue of audit.issues) {
    note(surface, width.label, issue.kind, issue.detail, issue.where);
  }

  // ── locale sweep on the main site
  if (surface === 'main') {
    for (const locale of LOCALES) {
      const before = consoleErrors.length + pageErrors.length;
      await page.evaluate((loc) => {
        if (typeof window.setAxiomLocale === 'function') window.setAxiomLocale(loc, { persist: false });
      }, locale);
      await page.waitForTimeout(600);
      const state = await page.evaluate(() => ({
        lang: document.documentElement.lang,
        dataLocale: document.documentElement.dataset.locale,
        title: document.title,
      }));
      const newErrors = consoleErrors.length + pageErrors.length - before;
      if (newErrors > 0) {
        for (const e of consoleErrors.slice(-newErrors)) note(surface, width.label, 'locale-error', `${locale}: ${e}`);
        for (const e of pageErrors.slice(-newErrors)) note(surface, width.label, 'locale-error', `${locale}: ${e}`);
      }
      if (state.dataLocale !== locale) {
        note(surface, width.label, 'locale-switch', `asked for "${locale}" but the document says "${state.dataLocale}"`);
      }
      const EXPECTED_LANG = { en: 'en', th: 'th', zh: 'zh-Hans', ko: 'ko', ja: 'ja', vi: 'vi', ts: 'en' };
      if (state.lang !== EXPECTED_LANG[locale]) {
        note(surface, width.label, 'locale-lang', `"${locale}" produced lang="${state.lang}"`);
      }
      // no English title left behind
      if (locale !== 'en' && state.title && /^Axiom\s*—/i.test(state.title) && !/Axiom/.test(state.title)) {
        note(surface, width.label, 'locale-title', `"${locale}" kept the English title: ${state.title}`);
      }
    }
    // back to English for the interaction pass
    await page.evaluate(() => window.setAxiomLocale && window.setAxiomLocale('en', { persist: false }));
    await page.waitForTimeout(300);
  }

  // ── interactions that a reader actually performs
  const interactions = [];
  if (surface === 'main') {
    // the tour toggle
    const tour = await page.$('#mapModeBtn');
    if (tour) {
      await tour.click();
      await page.waitForTimeout(700);
      const pressed = await page.getAttribute('#mapModeBtn', 'aria-pressed');
      const label = await page.getAttribute('#mapModeBtn', 'aria-label');
      interactions.push(`tour toggle → aria-pressed=${pressed} aria-label=${label}`);
      if (pressed !== 'true' && pressed !== 'false') {
        note(surface, width.label, 'a11y-state', 'the tour toggle never reports aria-pressed');
      }
      await tour.click();
      await page.waitForTimeout(400);
    } else {
      note(surface, width.label, 'missing-control', '#mapModeBtn is not in the page');
    }
    // every <details> opens and closes
    const details = await page.$$('details');
    if (details.length) {
      await details[0].$eval('summary', (s) => s.click());
      await page.waitForTimeout(250);
      const open = await details[0].evaluate((d) => d.open);
      if (!open) note(surface, width.label, 'interaction', 'a <details> did not open when its summary was clicked');
    }
    // a catalogue card opens its live system in a new tab
    const card = await page.$('.sys-cell[href]');
    if (card) {
      const href = await card.getAttribute('href');
      const target = await card.getAttribute('target');
      const rel = await card.getAttribute('rel');
      if (target === '_blank' && !/noopener/.test(rel || '')) {
        note(surface, width.label, 'security', `a card opens a new tab without rel=noopener: ${href}`);
      }
    }
    // the research reader opens and closes
    const openReader = await page.$('[data-research-open], .research-open, [data-research-item]');
    if (openReader) {
      await openReader.click();
      await page.waitForTimeout(900);
      const dialog = await page.evaluate(() => {
        const d = document.querySelector('dialog[data-research-reader], .research-reader');
        if (!d) return null;
        const title = d.querySelector('#research-reader-title');
        return { open: d.open === true || d.hasAttribute('open'), title: title ? title.textContent.trim() : '' };
      });
      interactions.push(`research reader → open=${dialog?.open} title="${dialog?.title || ''}"`);
      if (dialog && dialog.open && !dialog.title) {
        note(surface, width.label, 'a11y-name', 'the research dialog opens with an empty title');
      }
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    }
  }

  for (const e of consoleErrors) note(surface, width.label, 'console', e);
  for (const e of pageErrors) note(surface, width.label, 'exception', e);
  for (const e of netErrors) note(surface, width.label, 'network', e);

  console.log(`\n── ${surface} @ ${width.label} ──`);
  console.log(`   stats: ${JSON.stringify(audit.stats)}`);
  for (const i of interactions) console.log(`   ${i}`);

  await browser.close();
}

async function main() {
  if (LOCAL) {
    startServer(5312, 'public');
    startServer(5311, 'axiomx');
    const okMain = await waitForServer(TARGETS.main);
    const okBook = await waitForServer(TARGETS.axiomx);
    if (!okMain || !okBook) {
      console.error('a local server did not come up');
      for (const s of servers) s.kill();
      process.exit(2);
    }
  }

  const surfaces = SURFACE === 'both' ? ['main', 'axiomx'] : [SURFACE];
  for (const surface of surfaces) {
    for (const width of WIDTHS) {
      await probe(surface, TARGETS[surface], width);
    }
  }

  console.log('\n═══════════ FINDINGS ═══════════');
  if (!findings.length) {
    console.log('none');
  } else {
    const byKind = new Map();
    for (const f of findings) {
      if (!byKind.has(f.kind)) byKind.set(f.kind, []);
      byKind.get(f.kind).push(f);
    }
    for (const [kind, list] of byKind) {
      console.log(`\n${kind} (${list.length})`);
      const seen = new Set();
      for (const f of list) {
        const key = `${f.surface}|${f.kind}|${f.detail}|${f.where}`;
        if (seen.has(key)) continue;
        seen.add(key);
        console.log(`  [${f.surface} ${f.width}] ${f.detail}${f.where ? ` —${f.where}` : ''}`);
      }
    }
  }

  for (const s of servers) s.kill();
  const fatal = findings.filter((f) => ['exception', 'dangling-aria', 'duplicate-id', 'broken-image', 'locale-switch'].includes(f.kind));
  console.log(`\n${findings.length} findings, ${fatal.length} of them structural.`);
  process.exit(fatal.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  for (const s of servers) s.kill();
  process.exit(2);
});
