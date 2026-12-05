// Find the shipped images that nothing references.
//
// An image in public/ that no page, stylesheet or script asks for is still
// deployed: it is fetched by nobody and paid for by every visitor's download.
// The heavy-image rule counts those bytes; this finds the files.
//
// THIS TOOL LISTS CANDIDATES. IT DOES NOT KNOW WHAT A FILE IS FOR.
//
// A file that no page names is still the evidence behind a published figure.
// The speaking circuit's header states "18 stage shots" and
// tests/circuit.test.mjs holds that figure to the number of stage photographs
// on disk — eight of which no page names, because the circuit strip shows one
// photograph per stop and the archive holds the rest. Deleting those eight
// made the figure false and the guard fail.
//
// So: before removing anything this lists, check whether a stated number
// depends on it. A figure without its evidence is the thing the law calls
// worse than no figure at all.
//
//   node .qa/find-orphan-assets.mjs [--root public] [--root axiomx]
//
// "Referenced" means named by the code that ships or by the data that drives
// it: public/, axiomx/, data/ and scripts/. Documentation and tooling are not
// references — a file named only in a notes page or in a maintenance script is
// still an orphan in the deploy.

import { readdirSync, statSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const roots = [];
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--root') roots.push(args[i + 1]);
}
if (!roots.length) roots.push('public');

const IMAGE_RE = /\.(png|jpe?g|webp|avif|gif|svg|ico)$/i;
const TEXT_EXT = /\.(html|css|js|mjs|cjs|jsx|ts|json|xml|svg)$/i;
const SKIP_DIR = new Set(['node_modules', '.git', '.claude', '.worktiles', '.non-slop', 'docs']);

// The code that ships, plus the data and the generators that fill it.
const CORPUS_ROOTS = ['public', 'axiomx', 'data', 'scripts'];
const corpusFiles = [];
for (const r of CORPUS_ROOTS) {
  if (!existsSync(r)) continue;
  (function scan(dir) {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (SKIP_DIR.has(e.name)) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) scan(p);
      else if (TEXT_EXT.test(e.name) && statSync(p).size < 4_000_000) corpusFiles.push(p);
    }
  })(r);
}
const corpus = corpusFiles.map((f) => readFileSync(f, 'utf8')).join('\n');

// The reading room builds its art path from the plate id: 'art/' + id + '.webp'.
// An art file whose id is a known plate is referenced even though no file
// spells its name.
const plateIds = new Set();
try {
  const sandbox = { window: {} };
  const vm = await import('node:vm');
  vm.createContext(sandbox);
  vm.runInContext(readFileSync('axiomx/plates.js', 'utf8'), sandbox);
  for (const id of Object.keys(sandbox.window.AXIOM_PLATES || {})) plateIds.add(id);
} catch { /* the reading room may be absent; the art is then all orphans */ }

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const orphans = [];
let totalBytes = 0;
for (const root of roots) {
  for (const f of walk(root)) {
    if (!IMAGE_RE.test(f)) continue;
    const rel = f.replace(/\\/g, '/');
    const base = path.basename(f);
    let found = false;

    // A reading-room plate file, referenced by convention.
    const artMatch = rel.match(/^axiomx\/art\/(.+)\.webp$/);
    if (artMatch && plateIds.has(artMatch[1])) found = true;

    if (!found) {
      // A file is named in markup by its path relative to the deploy root it
      // is served from: "screenshots/phuket-dashboard.jpg", not
      // "public/screenshots/phuket-dashboard.jpg". The bare filename is only a
      // match for a file that sits in the deploy root itself: matching on the
      // filename everywhere would let "screenshots/scth-v2.png" be called
      // referenced because some other folder holds an "scth-v2.png".
      const siteRel = rel.startsWith(root + '/') ? rel.slice(root.length + 1) : rel;
      const variants = new Set([siteRel, encodeURI(siteRel)]);
      if (!siteRel.includes('/')) variants.add(siteRel);
      for (const v of variants) {
        if (corpus.includes(v)) { found = true; break; }
      }
    }

    const size = statSync(f).size;
    totalBytes += size;
    if (!found) orphans.push({ file: rel, bytes: size });
  }
}

orphans.sort((a, b) => b.bytes - a.bytes);
console.log(`roots: ${roots.join(', ')}  (corpus: ${corpusFiles.length} files)`);
console.log(`orphan images: ${orphans.length}`);
for (const o of orphans) {
  console.log(`  ${(o.bytes / 1024).toFixed(0).padStart(7)}K  ${o.file}`);
}
console.log(`orphan bytes: ${(orphans.reduce((s, o) => s + o.bytes, 0) / 1048576).toFixed(1)} MB`);
console.log(`all image bytes in roots: ${(totalBytes / 1048576).toFixed(1)} MB`);
