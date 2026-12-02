# Next Scope of Work — Comprehensive Bug Fix & Quality Plan

**Branch**: `codex/axiom-catalogue-facts`  
**Date**: 2026-12-03  
**Status**: All QA gates pass, but accessibility/MSH violations remain

---

## Executive Summary

All QA gates pass (148 tests, catalogue checks, compact layout, falsifier, link audit with 0 external failures). However, a thorough accessibility audit reveals **systematic MSH B13/L13 target-size violations** across both phone and desktop, missing `alt` attributes on decorative icons, one empty heading, and the `sys-cell__lede-summary` elements rendering at 36.9px (below 44px minimum).

This plan addresses all identified gaps in priority order.

---

## Issue Inventory

### P0 — Critical: MSH B13/L13 Target Size Violations (≥44px)

| Element | Current | Required | Locations | Fix |
|---------|---------|----------|-----------|-----|
| Brand logo (`.brand`) | 28px | 44px | Masthead | Add padding/min-height |
| Language buttons (`.locale-switch button`) | 42px | 44px | Masthead | Increase min-height |
| `sys-cell__lede-summary` | 36.9px | 44px | 86 catalogue cards | Add `min-height: 44px` |
| Leaflet attribution (`.leaflet-control-attribution a`) | 12px | 44px | Map | Increase hit area |
| Footer nav links (`.foot__row .nav a`) | 36px | 44px | Footer (all locales) | Increase min-height |
| Nav links (`.nav a`) | 36px | 44px | Masthead | Increase min-height |
| ResearchGate links (`.t-ctrl`) | 32px | 44px | Team/Footprint | Increase min-height |
| Leaflet zoom controls (`.leaflet-control-zoom a`) | 32px | 44px | Map | CSS override |
| "Open a live system first" link | 16px | 44px | Hero | Remove or fix |
| "Full descriptions" links | 16px | 44px | Stages/Credentials | Increase hit area |
| `hero-link` (View systems) | 44px ✓ | — | Hero | Already compliant |

### P1 — Critical: Missing `alt` Attributes

| Element | Count | Fix |
|---------|-------|-----|
| Lucide icons (book-open, download, external-link, info, x, chevron-left, chevron-right, zoom-out, scan, zoom-in) | 36+ | Add `alt=""` + `aria-hidden="true"` (decorative) |
| Leaflet map tiles | 9+ | Acceptable (background tiles) |

### P2 — High: Empty Heading

| Element | Location | Fix |
|---------|----------|-----|
| `<h2 class="">` (empty) | Stages section | Remove or add content |

### P2 — High: Missing CSS for New Components

| Component | Issue | Fix |
|-----------|-------|-----|
| `.sys-cell__lede-wrap` / `.sys-cell__lede-summary` | No CSS in rams.css — renders at 36.9px | Add CSS with `min-height: 44px` |
| `.cluster-jump` | Removed from HTML but CSS remains in rams.css | Remove orphan CSS |

### P3 — Medium: Locale-Specific Issues

- **Thai**: "เปิดดูระบบจริงก่อน" (16px), "คำอธิบายฉบับเต็ม" (16px) — same as EN
- **All locales**: Footer nav links at 36px, nav links at 36px

### P3 — Medium: Security/CSP

- CSP uses `'unsafe-inline'` for styles — acceptable for now but should be hashed
- Two inline scripts with SHA256 hashes — verify they match
- No `meta[name="generator"]` leakage — clean

### P3 — Medium: Performance

- 86 catalogue cards with `<details>` — verify no layout thrashing
- Map tiles from ArcGIS (external) — consider self-hosting or caching strategy
- Lucide icons as separate SVG requests — consider sprite or inlining

### P3 — Medium: Internationalization

- `ts` locale uses `&lt;/&gt;` button — verify accessibility
- Thai/Chinese/Japanese/Korean/Vietnamese font stacks in rams.css — verify completeness
- `ts` locale in hero rotating phrases removed — verify no orphan references

---

## Execution Plan

### Phase 1: Critical Accessibility (MSH B13/L13) — 1 session

1. **Add CSS for `.sys-cell__lede-wrap` / `.sys-cell__lede-summary`** in `rams.css`
   - `min-height: 44px`, proper focus styles, cursor pointer
   - Mobile: ensure 44px at 390px viewport

2. **Fix masthead targets** in `rams.css`
   - `.brand`: `min-height: 44px; padding: 8px 0;`
   - `.locale-switch button`: `min-height: 44px; min-width: 44px;`
   - `.nav a`: `min-height: 44px;` (mobile media query)

3. **Fix catalogue card summaries** in `rams.css`
   - `.sys-cell__lede-summary`: `min-height: 44px; display: flex; align-items: center;`

4. **Fix footer/nav links** in `rams.css`
   - `.foot__row .nav a`: `min-height: 44px;` (already has `min-height: 36px` — increase)
   - `.nav a`: `min-height: 44px;` (mobile)

5. **Fix Leaflet attribution** in `hero.css`
   - `.leaflet-control-attribution a`: `min-height: 44px; padding: 8px;`

6. **Fix language buttons** in `rams.css` / `hero.css`
   - `.locale-switch button`: `min-height: 44px; min-width: 44px;`

7. **Remove orphan "Open a live system first" link** from hero (index.html)

### Phase 2: Missing `alt` & Decorative Icons — 1 session

1. **Audit all Lucide SVG icons** in `index.html` and `axiomx/index.html`
   - Add `alt="" aria-hidden="true"` to decorative icons
   - Keep meaningful `alt` for functional icons (close, nav, etc.)

2. **Verify Leaflet zoom controls** have accessible labels
   - `.leaflet-control-zoom-in` / `.leaflet-control-zoom-out`: `aria-label`

### Phase 3: Empty Heading & Orphan CSS — 0.5 session

1. **Remove empty `<h2 class="">`** in Stages section (index.html)
2. **Remove `.cluster-jump` CSS** from `rams.css` (HTML removed)

### Phase 4: Security & Performance Hardening — 1 session

1. **CSP hardening**
   - Move inline styles to hashed or nonce-based
   - Remove `'unsafe-inline'` from `style-src` if possible

2. **Inline script audit**
   - Verify the 2 SHA256 hashes in CSP match actual inline scripts
   - Consider moving to external files with hashes

3. **Performance**
   - Add `loading="lazy"` to all catalogue card images (verify)
   - Consider SVG sprite for Lucide icons
   - Add `fetchpriority="high"` to hero map tiles

### Phase 5: Internationalization & Locale Testing — 1 session

1. **Test all 7 locales** (en, th, zh, ko, ja, vi, ts) at 390px and 1024px
2. **Verify Thai first-person "ผม"** used consistently (not ฉัน/เรา/ข้าพเจ้า)
3. **Verify non-looped Thai fonts** (IBM Plex Sans Thai, not Sarabun)
4. **Verify `ts` locale** accessibility (button `</>` has `aria-label`)

### Phase 6: Regression Testing & Documentation — 0.5 session

1. **Run full QA suite**:
   - `npm test` (148 pass)
   - `npm run qa:compact` (all viewports)
   - `npm run qa:compact:falsify`
   - `npm run catalogue:check`
   - `npm run qa:links` (0 external failures)
   - `npm run qa:msh-audit` (if server running)

2. **Update documentation**:
   - Record all fixes in `CHANGELOG.md` or commit messages
   - Update `AGENTS.md` if new patterns established

---

## Acceptance Criteria

| Criterion | Target |
|-----------|--------|
| All interactive elements ≥44px | 100% (phone + desktop, all 7 locales) |
| No empty headings | 0 |
| All decorative icons have `alt="" aria-hidden="true"` | 100% |
| No console errors | 0 |
| `npm test` passes | 148 pass |
| `npm run qa:compact` passes | 0 violations |
| `npm run qa:links` external failures | 0 |
| CSP no `'unsafe-inline'` for scripts | Verified |
| Lighthouse accessibility score | ≥95 |

---

## Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Leaflet CSS conflicts | Medium | High | Test zoom controls after CSS changes |
| Locale-specific text overflow | Medium | Medium | Test all 7 locales at 390px |
| Catalogue card height changes | Low | Medium | Verify `details` open/close still works |
| CSP hash mismatch | Low | High | Regenerate hashes after any inline script change |

---

## Estimated Effort

| Phase | Sessions | Notes |
|-------|----------|-------|
| Phase 1: Critical Accessibility | 1 | Most impactful |
| Phase 2: Alt/Icons | 1 | Mechanical |
| Phase 3: Empty Heading/Orphan CSS | 0.5 | Quick |
| Phase 4: Security/Performance | 1 | Requires care |
| Phase 5: i18n Testing | 1 | 7 locales × 2 viewports |
| Phase 6: Regression & Docs | 0.5 | Automated |
| **Total** | **5** | ~5 focused sessions |

---

## Files to Modify

| File | Changes |
|------|---------|
| `public/rams.css` | Target sizes, sys-cell__lede CSS, orphan removal |
| `public/hero.css` | Leaflet attribution, language buttons, hero-link |
| `public/index.html` | Remove empty h2, remove cluster-jump nav, fix hero link |
| `public/app.js` | Verify no orphan rotating text references |
| `axiomx/index.html` | Same alt/icon fixes |
| `axiomx/research.css` | Verify summary min-height synced |

---

## Sign-off

- [ ] Phase 1 complete — all targets ≥44px
- [ ] Phase 2 complete — all icons have proper alt
- [ ] Phase 3 complete — empty heading removed, orphan CSS removed
- [ ] Phase 4 complete — CSP hardened, performance verified
- [ ] Phase 5 complete — all 7 locales tested
- [ ] Phase 6 complete — full QA suite passes, docs updated

**Ready for review and approval.**