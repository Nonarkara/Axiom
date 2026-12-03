# Scope of Work — Defect Sweep (non-human-testing)

**Branch**: `main` · **Date**: 2026-12-03 · **Status**: all gates green, live

This replaces the plan that sat here before. That plan was written against a
state of the site that never shipped, so it has been replaced by the record of
what was actually wrong and what was actually done.

The brief for this pass: find the glitches and bugs that **do not need a human
to sit down and try the page** — the ones a machine can find — and fix them
against the project's laws.

---

## What the previous report claimed, and what was true

The handover said: all QA gates pass, accessibility is fixed, collapsible
catalogue ledes shipped. The gates did pass. Two of the claims did not hold
against the code:

| Claim | Reality |
|---|---|
| "Collapsible system ledes (`<details>/<summary>`) ✅" | **Not in the shipped page.** The markup was a hand-edit to `public/index.html`, a generated file. The next catalogue rebuild (commit `f79a394`) regenerated the page and the feature was gone. The CSS that styled it stayed behind as dead weight, and the 44px tap-target rule written for it fixed a selector that was on no page. |
| "`sys-cell__lede-summary` 36.9px → 44px" | The class does not exist in the page. The rule was a fix for a phantom. |
| "All interactive targets ≥44px" | The reading room's six language codes were 28×44. The main site's research filters were 32px tall on desktop. The research map's attribution links were 12px. |

The collapse was also **not buildable as designed**: the catalogue card is a
link to the live system, and a `<summary>` inside a link is interactive
content inside an `<a>` — forbidden by the HTML spec, and the same tap then
means two different things depending on the engine. So the feature was
removed rather than restored, and a guard now keeps the shape out.

---

## Defects found and fixed

### 1. The catalogue collapse that never shipped
- **Found by**: reading the generated file against the generator, then
  `git log -S` on the selector.
- **Fixed by**: deleting the orphan CSS (`.sys-cell__lede-wrap`,
  `.sys-cell__lede-summary`) from `public/rams.css`, and adding
  `tests/link-content.test.mjs` — no link may contain interactive content.
- **Guard**: the falsifier is the real markup that shipped once
  (`tests/fixtures/sys-cell-collapsed-lede.html`, taken verbatim from commit
  `359cb6f`). The guard was seen red on a planted defect in the live page.

### 2. Corrupted generated data — `core: '[object Object]'`
- `scripts/catalogue/build.mjs` serialised the architecture block with
  `String(value)`: arrays became comma-joined strings and the core object
  became the literal text `[object Object]`. Nothing read it; everything
  inherited it.
- **Fixed by**: the main site now carries only what it can show — the
  architecture's own name and index, plus the version observation. The
  reading room keeps the whole block. `public/app.js` shrank by 13.8 KB.
- `scripts/catalogue/extract.mjs` compared whole shapes, so it reported a
  disagreement for all 86 systems; it now compares only the fields both
  surfaces carry, which is what the check was for.

### 3. The reading room's language codes were 28×44
- Six codes at 44px are 264px; the index column is 300–420px, so the codes
  could not share a row with the mark and the Dark toggle (that row needs
  394px — wider than a phone).
- **Fixed by**: the codes take a row of their own inside the index column.
  Every code is 44×44, all six stay visible without a swipe, and the column
  spends 44px more on a table of contents.

### 4. The research map's attribution was 12px tall
- The hero map's attribution was already 44px; the research map's was not.
- **Fixed by** in `scripts/research/library.css` — the source, not the
  generated `public/research.css`, which is why the first attempt vanished on
  the next build.

### 5. The reader dialog had an empty heading
- `<h2 id="research-reader-title">` was empty in the static markup of both
  surfaces; the title only appeared when a paper opened.
- **Fixed by** in `scripts/research/build.mjs`, which owns that markup.

### 6. Dead code and dead data
- `_t()` — an i18n helper nothing called.
- `injectSystemArchitectures()` — a function whose first line was `return;`.
- Both removed.

### 7. A dead source link in the published evidence file
- `public/data/evidence-snapshot.json` carried
  `https://nonarkara.github.io/ascn-smart-cities-network/` — a 404, under a
  proof note claiming the references "remain accessible online".
- **Fixed by** pointing the record at the live surface
  (`https://ascn.nonarkara.org/`) in the source database and re-exporting.

### 8. The contract described a product that no longer exists
- `CLAUDE.md`'s anti-regression list still demanded `theme-masterpiece.css`
  and `data-theme="masterpiece"`. Both were retired on 2026-07-05
  (commit `686130d`); `AGENTS.md` already said so; the README's copy had
  been corrected in July. A future agent reading the list would have
  restored a dead dark theme over the current paper design.
- It also named four classes and one protocol block that are not in the page
  (`intelligence-log`, `log-entry`, `field-transmission`, `protocol-header`,
  `SCSE_2026_TPE`).
- **Fixed by**: the list now names what ships, marks what was retired, and
  `tests/contract.test.mjs` holds both ends — the named features must be in
  the page, the retired theme must stay retired, and the generated artefacts
  must match their source.

---

## What the previous plan listed and what actually happened to it

| Previous phase | Verdict |
|---|---|
| Phase 1 — 44px targets | **Partly done, partly phantom.** The `.sys-cell__lede-summary` fix was aimed at a class that does not exist. The real gaps (reading-room codes, research map attribution) are fixed now. |
| Phase 2 — `alt` on icons | **Not needed as written.** Every `<img>` already carried `alt`. The three inline SVGs without `aria-hidden` now have it. |
| Phase 3 — empty heading, orphan CSS | **Done.** The empty heading was the reader dialog's title, fixed at the generator. The orphan CSS was `.sys-cell__lede-wrap`. |
| Phase 4 — CSP and performance | **CSP verified, not changed.** The two script hashes in `public/_headers` match the current inline scripts exactly; the stale hashes in the HTML are SRI `integrity` attributes, not CSP. `app.js` lost 13.8 KB of dead payload. |
| Phase 5 — seven locales | **Already true.** The main site has all seven and each switch reports the right `lang` and title. The reading room has six by design — `STYLE.md` says "seven **main-site** locales". |
| Phase 6 — regression and docs | **This file.** |

---

## The instrument that found all of this

`.qa/runtime-probe.mjs` (new, `npm run qa:runtime`) loads both surfaces in a
real browser at 390 and 1440 and reports what the page actually does:

uncaught exceptions · console errors · failed requests · images that never
decoded · ARIA references to ids that do not exist · duplicate ids · controls
with no accessible name · tap targets under the law's floor · horizontal
overflow · empty headings · text contrast under 4.5:1 · locale switches that
leave the document in a foreign language.

It also walks the seven locales on the main site, so a missing translation
fails as an error rather than as a note.

The instrument is calibrated so it cannot cry wolf: prose links inside a
sentence are exempt from the tap-target floor, a control on a mouse surface is
measured against WCAG AA (24px) rather than the phone floor (44px), and text
that sits on the map is reported as unmeasurable instead of being guessed at.

**Current result: 0 findings across both surfaces, both widths, all seven
locales.**

---

## Left open, on purpose

- **Human testing.** Nothing here replaces a person reading the page. The
  MSH audit still wants an independent auditor who is not the builder.
- **The 86-card catalogue scroll.** 34,710px at 390px. It is a catalogue of
  86 real systems; the compactness gate measures the chrome around it, and
  the chrome passes.
- **The reading room's two-row bar.** It costs 44px of column. That is a
  judgement call about the reading room's character, and it is Dr Non's to
  make — the measurement is in this file so the decision can be made on
  evidence rather than on a screenshot impression.
