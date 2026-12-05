# Source and legacy material — not deployed

Nothing in this folder is served. `public/` is the deploy root for axiom and
`axiomx/` is the deploy root for the reading room (see
`.github/workflows/cloudflare-pages.yml` and `cloudflare-pages-axiomx.yml`).
Everything else in the repository is source, evidence or reference.

Material lives here rather than in the deploy for one reason: it was shipping
bytes that no page asked for. On 2026-12-05 the heavy-image queue showed 143.8 MB
of image payload in the repository. Most of it was in `public/` and reachable by
nobody.

## `source/` — full-resolution originals

The shipped derivatives live in `public/`. These are the originals they were
made from.

| Folder | Shipped derivative | Why the original stays |
|---|---|---|
| `axiom design core/` | `public/showcase/axiom-design-core.png` (800×566) | The Axiom Design Core is an MIT-licensed public artefact. Its full sheets are the product; the shipped file is a preview of them. |
| `rams NYCTA design core/` | `public/showcase/rams-nycta-design-core.png` (800×566) | Same, for Rams × NYCTA Design Core. |

## `legacy/` — retired code

| File | What it was | Why it is out of the deploy |
|---|---|---|
| `theme-masterpiece.css` | The dark "masterpiece" theme. Retired 2026-07-05 (commit `686130d`). | Not linked by any page and not referenced by any stylesheet. It carried seven separate design-law findings — a default purple, a purple gradient, a gradient text fill, a glass panel, a shadow on everything, a type scale of eighteen sizes and a caps eyebrow system — against a theme that no reader can reach. Keeping it in the deploy root meant the law kept flagging dead code as if it were live. |
| `tweaks-panel.jsx` | A React development panel. | A source file for a build step that does not exist in this repository. It shipped as a `.jsx` file inside a static deploy, where it can never run. |

`theme-masterpiece.css` remains on disk for reference, as the repository's own
notes require. It is not a candidate for restoration without Dr Non's explicit
approval, and `tests/contract.test.mjs` asserts that the page never links it.

## The brand kit originals — deleted, not moved

`public/corporate identity/` (with a space) held eight brand sheets at
1.2–1.7 MB each. Every one of them was byte-identical to a file already inside
`public/axiom-brand-kit.zip`, which is what the reading room's "Download the
brand kit" link serves. The deploy was carrying two copies of the same 12 MB.

The verification was a hash comparison of all eight files against the
unzipped archive — all eight `IDENTICAL`. The hyphenated
`public/corporate-identity/` (no space) is the optimised preview set the site
actually shows, at 600×848, and it stays.
