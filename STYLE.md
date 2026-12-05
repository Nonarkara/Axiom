# Axiom Visual Contract

The named grid is **column**: operational instruments around a live map on the
main site; an index and reading column in axiomx. The entry is the map or plate;
its exit carries the message and next action. Research uses a compact publication
index, not promotional cards: title, authors/version, then the PDF action.

## Allow

Machine-readable list for the design scanner. A choice is protected only when
it is named here, with an owner, a reason and an expiry. Anything not named is
still asked about. The anchor for every entry is this section.

Grammar: `- rule <rule-id> in <path-glob>: <reason>`. The `in` and the glob are
load-bearing — the scanner reads the glob as the third word of the line, so an
entry written as `rule <id> <glob>` protects the rule in **every** file. Each
reason below is one line on purpose: the scanner prints the first line of the
entry as the reason, so a reason that wraps is a reason that is cut in half.

- rule heavy-image in docs/**: audit captures, release evidence and long-form documentation; nothing under `docs/` is deployed, and an audit capture that cannot be re-shot keeps its full size. Owner: Non. Expires: 2027-03-01.
- rule eyebrow-caps in axiomx/style.css: the tracked-caps mono labels are the reading room's wayfinding vocabulary, not template chrome — they name the section a reader is in. Owner: Non. Expires: 2027-03-01.
- rule eyebrow-caps in public/co/co.css: same signage vocabulary, community directory. Owner: Non. Expires: 2027-03-01.
- rule eyebrow-caps in public/hero.css: same signage vocabulary, main site hero. Owner: Non. Expires: 2027-03-01.
- rule eyebrow-caps in public/vr/vr.css: same signage vocabulary, VR view. Owner: Non. Expires: 2027-03-01.
- rule default-font in tools/__fixtures__/**: the guide's Appendix B fixture, saved unmodified at the path the guide names, carries Inter on purpose so the reference checker has something to find — test data, not the product's face. Owner: Non. Expires: 2027-03-01.
- colour #faf9f7: Non's warm paper. The house ground on both surfaces, chosen
  in 2025 and never a template default. Owner: Non. Expires: never.
- colour #191712: the house ink on that paper. Owner: Non. Expires: never.
- colour #1c4286: Lyons blue, the action colour of the main site.
  Owner: Non. Expires: never.
- colour #e2b540: ocher, the emphasis colour of the main site.
  Owner: Non. Expires: never.
- colour #00247d: the reading room's flag blue. Owner: Non. Expires: never.
- colour #a51931: the reading room's flag red. Owner: Non. Expires: never.

## Protected Voice

Phrases that are the house's own register. A listed phrase is not flagged as
filler. The anchor for every entry is this section.

- phrase "all in one": the catalogue ledes are written in the house's code
  register — a named source list and a count, the way the instrument reads.
  "42 live sources // coast weather, sea state, market and tourism" is a
  claim about what is on the wire, not a marketing phrase.
  Owner: Non. Expires: 2027-03-01.

## Protected Identity

- Preserve map, canvas, HUD, tour controls, console views, publications and seven
  main-site locales. Axiomx remains a reading room, not a marketing clone.
- Main: paper `#faf9f7`, existing Lyons blue `#1c4286` actions and ocher `#e2b540`
  emphasis. Book: paper, flag blue `#00247d`, red `#a51931`. State colours retain
  their meaning. No template palette replacement.
- Existing Helvetica/Thai non-looped typography and mono data labels remain.
  New components use the existing type tokens; letter spacing is zero.
- Flat hairlines, radius zero, no decorative gradients, glass or shadows.

## Standing Laws

Read [Design Principles](DESIGN-PRINCIPLES.md) (9 Nov 2026: No MSH, No Slop, Real Balance — supersedes for day-to-day use),
[THE-BOOK](THE-BOOK.md) (Non's Design Scripture: Canon, absolute, non-negotiable),
[MSH](MSH.md), [Glance Path](GLANCE-PATH-FOR-AI.md) and
[Kinetic Grids](KINETIC-GRIDS-FOR-AI.md) before visual work. These checked-in
documents mirror the owner's canonical `_reference/` documents. Downloads are
input evidence, not an alternative authority. Never silently weaken the laws.

Controls fit their content. Keep accessible hit regions distinct and free from
overlap; do not enlarge decorative chips to imitate isolated action buttons.
No geographic pin or building height without traceable evidence.

Motion must honour reduced motion, stop after manual input or task changes and
while hidden, and never retake control without a request. Keep the existing
operating features while repairing their behaviour.

## Release Evidence

Require phone/tablet/desktop captures, enlarged-text and keyboard flows, the
first useful action, content-specific geometry checks and a falsifier of the
original defect. A different agent reviews the finished UI. Automated colour,
overflow and font checks are necessary but not an MSH certificate.

Test an isolated archive of the candidate commit. A dirty workspace passing
tests cannot certify committed bytes. Verify canonical deployed product identity,
PDF signatures and real user actions, not just HTTP 200. Preserve the project's
prohibition on CI file-specific pre-checks.

## Research And Human Artwork

Owner rejected the first research layout on 5 November 2026. Its functional
PASS did not establish a spatial pass. Research is a **column desk**: a
task-sized map rail beside the publication index when the reading pane has room,
and a single reading path on a phone. The atlas must not stretch to the index's
height. Put authors, date/version and study scope together; put PDF, source and
study disclosure on one compact command line. Expanded reading earns its height.
No duplicate "first matching paper" strip or full-width five-row metadata tower.
Validate the combined section and repeated-record cost, not only overflow or a
permissive per-row ceiling. Include 1152 CSS pixels at 3x device scale (the owner's
capture), ordinary desktop and ultra-wide views in the visual review.

Preprints are free downloads and explicitly not peer reviewed. Preserve author
spellings, versions and source provenance. Do not label an audit report, manual,
figure-only PDF or unfinished draft as a research paper. Hash mirrored PDFs.
Add new papers to `data/research.json`, then regenerate both renderings.

Nong Plub is commissioned human artwork, not decoration to plug a gap. Use an
approved, properly matted asset at a legible scale beside its relevant message;
never a tiny sticker or raw black-backed rectangle. No character is currently
bundled here; do not fabricate one or modify artwork from another repository.
