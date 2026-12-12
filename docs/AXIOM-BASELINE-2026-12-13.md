# Axiom execution baseline

13 December 2026, Asia/Bangkok. Scope: first approved slice of Astra's legacy plan. Candidate branched from dc1279d, confirmed against remote main before measurements. No deployed files changed.

## Surface and ownership

| Entry | Runtime / source | First useful action and failure contract |
|---|---|---|
| Axiom home and catalogue | Static Pages; public/index.html, app.js, footprint.js, catalogue manifest and generator | Pick a place and open its system. With missing map context, direct catalogue links must still work. |
| Axiom research | Static Pages; shared research manifest and generator, no second atlas | Filter papers and preview or download. Without JS, bibliography and direct PDFs still work. |
| Axiom contact, record and 404 | Static Pages; mailto and canonical navigation | Contact opens an email draft; there is no submitted state. Record and missing routes must provide usable return paths. |
| Axiomx | Separate Pages project; reader and generated catalogue/plates | Deep-link, search and return to index. Its research atlas is interactive; the bibliography remains usable without geography. |
| CO and VR | Subdirectories of public/, separate interfaces | CO: find a place, read sources and contact it; do not mistake a directory listing for a verified pin. VR: inspect the rendered scene and standings without relying on animation alone. |
| Operator | Loopback server.mjs, SQLite under AXIOM_DATA_DIR, admin bundle and evidence export | Authenticate, edit synthetic/private records, restore a snapshot. The Pages deployment does not run this server. Audit any separately configured operator deployment before changing this boundary. |

## Evidence

- Baseline unit suite: 171 pass, one skip; after adding the restore drill: 172 pass, one skip. Count gate: 86 catalogue systems, 74 labelled Live; 25 mapped systems across 18 stops. Counts do not certify linked-system uptime.
- Release recovery over local static bytes: 390/1024/1440px, seven locales, eight papers on each surface, preview opens and focuses back on Escape, 16 PDF signatures and hashes. The retired console is not a clickable control. Stages count matches current rendered entries, with a floor to guard against disappearance of the original six.
- Research QA: the original runner stopped on a map-ready timeout on Axiom. The revised runner distinguishes the absent main atlas and the working Axiomx atlas. It falsifies each independently with a planted atlas node and an extra paper that disobeys the active region. The final run completed with 272 passing checks and 12 failing composition groups (desktop command heights, the wide book atlas/index placement and one tablet row exceeding its height budget). It exited 1 as intended; no site-wide visual approval.
- CO O19 replay: five of ten open-panel sizes below 60%. In ascending failing-size order: 47.6%, 52.0%, 58.8%, 57.8%, 58.2%. Wheel over the map at 1024x640 changed the Leaflet transform with 0px document scroll; the same wheel input over Places scrolled 152px in the same run. The map computed touch-action: none; a physical iOS run and an independent before/after cooperative-gesture comparison remain outstanding.
- Runtime probe exited 0 with 50 findings, zero structural; external tile requests appeared in its non-structural output. The separate slop runtime scan reproduced exit 2 with 11 S0 flags: five SP-03 comparisons paired research with its own ancestor (not duplicate content); five SP-13 cases measured a marker center outside the viewport (test keyboard reach and marker access before treating those as covered controls); one SP-02 measured 40.9 screens at 390px (real page length, not proof that any individual section is redundant). No thresholds changed.
- Git inventory: no local branch tip was outside main ancestry at the baseline. Three stashes and older worktrees were not applied or removed. Open PRs #23-26 are dependency bumps, not candidates for bundling into this repair. This does not certify other worktrees' uncommitted state or authorize merging dependencies.

## Restore drill

The security test creates a pipeline record and a note using a synthetic operator on a disposable server. It creates a consistent SQLite snapshot with VACUUM INTO, opens it in a second temporary AXIOM_DATA_DIR, verifies the pipeline record and notes via their separate routes, and verifies anonymous denial on the restored copy. Temporary copies are removed when the drill ends.

Operator recovery sequence: snapshot using SQLite, not a raw copy of an active WAL database. Keep the backup outside all published roots, with restricted access. Restore into an empty staging directory, verify integrity and authenticated reads, and check denial and export boundaries. Do not replace the working directory until the owner approves a production restore; preserve the original directory and run a rollback check.

## Next decision

No CO location, claim, direction or map-height change was authorized or made. Reconcile source records or obtain explicit reversible-unpublishing approval before publishing any CO geographic changes. In parallel, the next frontend slice is a hero selection/stop/resume state check and a scoped research presentation fix. Review rendered pixels independently before changing layout. Keep the local operator model unless evidence supports a separate hosting/privacy decision.
