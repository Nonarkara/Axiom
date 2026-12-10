> **Read [ANTI-SLOP.md](ANTI-SLOP.md) before any design or frontend work.** These are Dr Non's hard rules against AI design slop: empty space is a decision, subtract before you add, and the map comes first. Check pages with `slop-lint` (tools/slop-lint.mjs in Nonarkara/palette).

# Axiom — Project Instructions

*Inherits all rules from `/Users/nonarkara/Projects/CLAUDE.md` — especially §0 (System Directive), §7 (Design Philosophy), §9 (Karpathy Guidelines), and §11 (Anti-Regression Laws — The Codex Incident). Read those first.*

## What this project is

Axiom is Dr Non's "Innovation as a Service" consultancy landing page. Positioned as a rich-dashboard-as-marketing site: satellite intelligence aesthetic applied to a consultancy pitch. The visual signature is the point — it proves capacity at a glance.

## Stack

- Static HTML + vanilla JS + custom CSS
- Leaflet for the live map (with AUTO TOUR loop)
- Canvas 2D for the animated background
- No framework. No build step. Edit and commit.
- Served from `/public` folder

## Deployment

- Deployment: GitHub Actions -> Cloudflare Pages (project: axiom)
- Live URL: https://axiom.nonarkara.org (Cloudflare custom domain). The Pages project's own `*.pages.dev` host is **`axiom-9ye.pages.dev`**. **`axiom.pages.dev` is not ours** — it serves an unrelated Next.js app, "Axiom • Decentralized File-sharing Service". Never verify a deploy against it; see AGENTS.md.
- The workflow has NO pre-checks. Do not add `node --check` or similar validation steps that reference files by name — the Codex Incident originated exactly there.
- **CDPT is automatic.** After any change to `public/`, commit → push → confirm Cloudflare deploy → verify on the live URL. Do not ask. Do not stop at a local preview.

## Anti-Regression — Do Not Touch

See `/Users/nonarkara/Projects/CLAUDE.md` §11 for the full laws. On 2026-04-22, an AI assistant (Codex) silently rewrote `public/index.html` from 1338 → 345 lines, destroying the list below and replacing it with a generic rounded-card Tailwind template. **Never repeat this.**

These items are the personality of Axiom. Do not remove, replace, or "simplify" any of them without Dr Non's explicit in-chat approval for the specific file. The names below are the ones that ship today — check the file before you defend something that is no longer there.

- **Leaflet map + AUTO TOUR loop** in the hero (`#heroMap`, `#mapModeBtn`, `.map-mode`). The map is the product. Do not swap for a static image or a generic hero banner.
- **Satellite HUD** (`.sat-hud`, `.sat-hud-row`, `.sat-hud-theatre`) — coordinate readouts, mono labels, urban-intelligence overlays. Do not remove.
- **Canvas 2D background animation** (`#heroCanvas`). Do not disable.
- **Rotating hero text / featured carousel** (`hero.rotatingPhrases` in the locale copy, `#heroFeatured*`). Do not replace with a static headline.
- **City-node strip** (`#heroNodeRail`, `.hero-node-strip`, `.hero-node-strip-scroller`) — Bangkok / Phuket / Middle East / SE Asia dots. Do not remove.
- **HTML patterns that carry the aesthetic:** `sys-cell`, `cx-bar`, `sat-hud`, `hero-console`, `t-label`, `dot`, `tri`. Preserve the class names — the CSS hangs off them. *(The older names `intelligence-log`, `log-entry`, `field-transmission` and `protocol-header`, and the `[EVENT_ID]` Alpha block `SCSE_2026_TPE`, were retired with the 2026 redesign and are no longer in the page.)*
- **`theme-masterpiece.css`** and the `data-theme="masterpiece"` attribute on `<html>` — **retired, do not re-impose.** The masterpiece theme was removed from `<html>` on 2026-07-05 (commit `686130d`, "remove legacy dark map theme and UI elements"); the file stays on disk for reference and is not linked. The current theme is Thailand-flag / paper (see `STYLE.md`). Radius zero now comes from the current stylesheets themselves, not from that theme. Restoring it needs Dr Non's explicit in-chat approval.
- **Mono-amber palette** — amber accent on black/obsidian. ZERO pastels. ZERO gradients. ZERO soft shadows. *(Historical: the palette is now paper `#faf9f7` with Lyons blue `#1c4286` actions and ocher `#e2b540` emphasis, per `STYLE.md`. The rule that survives is the one under it: no pastels, no gradients, no soft shadows.)*
- **EN / TH / ZH / KO / JA / VI / TS locale switch (7 locales)** wired through `public/app.js`. All locales stay in sync. Thai first-person is strictly "ผม".
- **One source per artefact.** The catalogue lives in `data/catalogue/systems.json` and the research index in `data/research.json`; `scripts/catalogue/build.mjs` and `scripts/research/build.mjs` write every rendering of both. Hand-editing a generated file is not a fix — the next build takes it away, which is how a whole feature disappeared once.

## Forbidden on this project

- Tailwind, shadcn, any utility-class CSS framework
- Round corners, gradients, drop shadows, pastels
- Unsplash / stock filler imagery
- Next.js / Vite / any build system (it's static on purpose)
- `site-copy.js` or any equivalent file deleted without updating every reference in the workflow and HTML
- Commit subjects like "refactor", "cleanup", "tidy" for destructive diffs. Use `remove:` or `breaking:`.

## Recovery Reference

The last known-good rich version is commit `ee756b7`. If the site ever regresses again:
```
git show ee756b7:public/index.html > /tmp/axiom-good.html
```
and restore surgically.

## Design Notes

For authored composition and task-level proof, read `DESIGN-TENETS.md`. This
additional quality gate preserves the current project contract and live features;
it does not re-impose a historical theme or substitute a palette for signal colour.

- Site is intentionally static but creates the *illusion* of real-time — that illusion is the value proposition.
- If a file is >500 lines and "looks chaotic," that IS the personality. Do not flatten.

<!-- non-slop:start -->
## Design quality: Non-Slop
@.non-slop/AGENTS.md
@STYLE.md
Before any UI, page, dashboard, deck or visual work, read `.non-slop/AGENTS.md` and follow it.
`STYLE.md` lists this repo's deliberate choices: it wins over every generic rule, and nothing listed there is stripped.
Check with `node .non-slop/bin/non-slop.mjs scan .` (and `render <url>` when Playwright is installed). A different agent or person reviews; never self-review.
<!-- non-slop:end -->

<!-- slop-field-guide:v3 -->
## Design slop & layout hallucination (Non's law)
Edition: Dr Non Arkara's edition · linkedin.com/in/drnon · canonical Nonarkara/Non-Slop.
Full guide: docs/design/SLOP-FIELD-GUIDE.md. Read before any UI work or review.
Precedence: human task & contrast > repo STYLE.md > Non-Slop MSH.md / ANTI-SPATIAL-HALLUCINATION.md > this guide > framework defaults.
Slop = a default nobody chose. Style = a choice somebody made. Never strip Non's voice, humour, colour or signature.
Three "spatial hallucinations": layout MSH (unjustified space), geometry faults (overflow/occlusion), map MSH (invented lat/lng). Never mix.
1. Render it. Geometry is never judged from source. Capture 320, 390, 768, 1024, 1440 (+1920 --wide).
2. Finding = pattern ID + selector + measurement (or file:line, or screenshot region). "Looks generic" is not a finding.
3. Compact first: task fits first screen; scroll only for interesting detail; symbols over prose; boxes fit content (≤2× width, ≤1.6× height).
4. Map/data: map ≥60% first screen, top/bottom bars ≤56px each, nothing covers map on load.
5. Logos sit directly on the page surface: no box, border, chip, pill, shadow or backing panel, ever.
6. Eight giveaways banned unless STYLE.md names them (NG-01…08, Romney specimens §6.2). Banned faces: NG-05. House: Jost/Josefin Sans/League Spartan; Thai Prompt/Kanit.
7. Subtract before add: ≤15 boxes, ≤3 shadows, one radius system, ≤5 pills, ≤8 type sizes, no emoji icons, no decorative gradient/glass, no first-load modal.
8. Thai/Chinese first-class: lang per block, Thai line-height ≥1.5, no tracking/italics on Thai/CJK, grapheme-safe truncation, ~1.5× English length for Thai.
9. Run the checkers locally (free; never spends Actions minutes):
   npm run check:slop           — static scan of the tree (this repository's own gate)
   npm run check:slop:runtime   — the guide's runtime checker, against a served page
   npm run check:slop:selftest  — the checker validated against its own fixture first
10. Builder ≠ auditor. Different agent (msh-auditor) reports Verdict PASS/REVISE/BLOCK, auditor, URL, widths, langs, findings, kept-on-purpose, unverified.
11. Never invent data/proof, rename product, reorder sections, or "fix" by deleting earned content. Handwriting credited "Dr Non's own handwriting".
12. No scores, quotas or AI-likeness percentages. Evidence + independent reviewer decide. Repairs follow runbooks (§17); measurements follow §18.
13. Resolutions O16–O23: hit-area ≠ visual box; script faces don't count toward ≤2 families; data cells aren't boxes; consent = slim band; shipped-locale stress = real (S1).
<!-- /slop-field-guide:v3 -->
