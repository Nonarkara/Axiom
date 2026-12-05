// Regenerate the work queue from what the scanner actually reports now.
//
// non-slop-baseline.json is a WORK QUEUE, not a clearance: the findings that
// existed when the design law was adopted, each one still to be fixed or
// properly named in STYLE.md. An entry leaves the queue when it is fixed or
// named. This script re-reads the scan and rewrites the queue from it, so the
// queue cannot claim work that is already done, and cannot silently drop work
// that is not.
//
//   node .qa/refresh-slop-baseline.mjs [--dry-run]
//
// The note at the top of the file is kept: it is the part that says what the
// file is, and it is the difference between a queue and a naming.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const dry = process.argv.includes('--dry-run');
const BASE = 'non-slop-baseline.json';

const out = execFileSync('node', [
  '.non-slop/bin/non-slop.mjs', 'scan', '.', '--json',
], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

const results = JSON.parse(out);
const list = Array.isArray(results) ? results : [results];

const entries = [];
for (const res of list) {
  for (const f of res.findings || []) {
    // Only a scored finding is work to do. ALLOWED is a named choice.
    // REVIEW is a sentence to read, not scored and not rewritten — the
    // scanner prints those as prose for a human, and putting them in the
    // queue would turn "read this" into "fix this".
    if (f.status !== 'FAIL') continue;
    entries.push({
      key: f.scope === 'project' ? f.id : `${f.id}@${f.rel}`,
      rule: f.id,
      file: f.rel,
      severity: f.sev,
      scope: f.scope === 'project' ? 'project' : 'file',
    });
  }
}

entries.sort((a, b) => a.key.localeCompare(b.key));

const before = JSON.parse(readFileSync(BASE, 'utf8'));
const beforeKeys = new Set(before.entries.map((e) => e.key));
const afterKeys = new Set(entries.map((e) => e.key));

const cleared = [...beforeKeys].filter((k) => !afterKeys.has(k));
const added = [...afterKeys].filter((k) => !beforeKeys.has(k));

console.log(`queue: ${before.entries.length} -> ${entries.length}`);
console.log(`cleared (${cleared.length}):`);
for (const k of cleared) console.log(`  - ${k}`);
console.log(`new (${added.length}):`);
for (const k of added) console.log(`  + ${k}`);

if (dry) {
  console.log('\n--dry-run: nothing written');
  process.exit(0);
}

const next = {
  note: before.note,
  created: before.created,
  refreshed: new Date().toISOString().slice(0, 10),
  tool: before.tool,
  entries,
};
writeFileSync(BASE, JSON.stringify(next, null, 2) + '\n');
console.log(`\nwritten: ${BASE}`);
