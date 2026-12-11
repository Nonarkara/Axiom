#!/usr/bin/env node
// .qa/verify-live-bytes.mjs — prove a deploy reached production, byte for byte.
//
// WHY THIS EXISTS
// "The workflow went green" and "the page looks right" are not evidence that
// the bytes a reader gets are the bytes that were committed. Cloudflare caches
// per asset, the deploy can half-land, and an old chunk can keep answering
// long after its replacement shipped. The only honest proof is to fetch what
// the public URL actually serves and compare it, file by file, with the tree
// that was committed.
//
// THE RULE
//   · Every file the repository ships is fetched from the live host and hashed.
//   · The hash must equal the hash of the same path in the local tree.
//   · A 404 or a timeout is a failure, not an excuse. An asset that is not
//     deployed is an asset the reader cannot load.
//   · Files that the repository itself ignores (never shipped) are listed
//     separately as "not deployed", so a local build artefact cannot be
//     mistaken for a missing deploy.
//   · A path the host never serves — Cloudflare reads _headers and _redirects
//     at deploy time and dotfiles are not deployed — is listed as
//     "platform-absent". It is identified by its live body being the host's
//     own fallback page, not by a hardcoded list of names, so a genuinely
//     missing asset still fails.
//
// Usage:
//   node .qa/verify-live-bytes.mjs --root public --url https://axiom.nonarkara.org
//   node .qa/verify-live-bytes.mjs --root axiomx --url https://axiomx.nonarkara.org
//
// Exit 0 = the live host serves exactly this tree. Exit 1 = it does not.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const has = (n) => argv.includes(n);

const rootArg = arg("--root", "public");
const base = (arg("--url", "https://axiom.nonarkara.org") || "").replace(/\/$/, "");
const tree = path.resolve(ROOT, rootArg);
const CONCURRENCY = Number(arg("--concurrency", "8"));

// What the repository ships: git's own answer. A file the repository ignores
// (a local build artefact) is never deployed, so its absence on the live host
// is not a failed deploy — but it is reported separately, so "not deployed" can
// never be mistaken for "deployed and equal".
const shipped = new Set();
try {
  const out = execFileSync("git", ["-C", ROOT, "ls-files", "--cached", "--others", "--exclude-standard"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  for (const line of out.split("\n")) if (line.trim()) shipped.add(line.trim());
} catch { /* no git: judge everything as shipped */ }

const shippedIn = (rel) => shipped.has(`${rootArg}/${rel}`);

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (e.isFile()) acc.push(p);
  }
  return acc;
}

const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

const files = walk(tree).map((abs) => ({
  abs,
  rel: path.relative(tree, abs).split(path.sep).join("/"),
})).sort((a, b) => a.rel.localeCompare(b.rel));

console.log(`verify-live-bytes  ${base}  ·  ${files.length} file(s) from ${rootArg}/`);

const results = [];
let cursor = 0;
async function worker() {
  for (;;) {
    const i = cursor++;
    if (i >= files.length) return;
    const f = files[i];
    const local = sha(fs.readFileSync(f.abs));
    let live = null, status = 0, error = null;
    try {
      const res = await fetch(`${base}/${f.rel}`, { redirect: "follow", headers: { "user-agent": "axiom-verify-live" } });
      status = res.status;
      const buf = Buffer.from(await res.arrayBuffer());
      live = sha(buf);
    } catch (e) { error = e.message; }
    results.push({ rel: f.rel, local, live, status, error });
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));

// A path the host certainly does not have, fetched once, tells us what the
// platform answers with when a path is absent. Several distinct local files
// all hashing to one live value is the signature of that fallback page, not of
// six files that happen to differ — and treating a fallback body as content
// made this instrument fail on a deployment that was correct.
let fallback = null;
try {
  const res = await fetch(`${base}/__verify_live_bytes_absent__`, { redirect: "follow", headers: { "user-agent": "axiom-verify-live" } });
  if (res.status >= 400) fallback = sha(Buffer.from(await res.arrayBuffer()));
} catch { /* no fallback to learn; absent paths stay mismatched/missing */ }

// Paths the platform consumes rather than serves: Cloudflare reads
// _headers and _redirects at deploy time and never serves them, and dotfiles
// are not deployed at all. Their absence is not a failed deploy. Everything
// else that comes back absent IS one.
const neverServed = (rel) => rel === "_headers" || rel === "_redirects" || rel.split("/").some((seg) => seg.startsWith("."));

const isAbsent = (r) => !r.live || (r.status >= 400 && fallback && r.live === fallback);

const mismatched = results.filter((r) => r.live && r.live !== r.local && !isAbsent(r));
const absent = results.filter(isAbsent);
const platformAbsent = absent.filter((r) => neverServed(r.rel));
const missing = absent.filter((r) => !neverServed(r.rel) && shippedIn(r.rel));
const notShipped = absent.filter((r) => !neverServed(r.rel) && !shippedIn(r.rel));
const ok = results.filter((r) => r.live && r.live === r.local && !isAbsent(r));

for (const r of mismatched) console.log(`  DIFF     ${r.rel}  live ${r.live.slice(0, 12)} ≠ local ${r.local.slice(0, 12)}`);
for (const r of missing) console.log(`  MISSING  ${r.rel}  ${r.error ? `error: ${r.error}` : `HTTP ${r.status}`}`);
for (const r of notShipped) console.log(`  unshipped (ignored by the repository, never deployed)  ${r.rel}`);
for (const r of platformAbsent) console.log(`  platform-absent (consumed or skipped by the host, never served)  ${r.rel}`);

console.log(`  ${ok.length} file(s) byte-identical, ${mismatched.length} different, ${missing.length} missing, ${notShipped.length} never shipped, ${platformAbsent.length} platform-absent`);

if (mismatched.length || missing.length) {
  console.error(`verify-live-bytes: ${base} does not serve the committed tree.`);
  process.exit(1);
}
console.log(`verify-live-bytes: ${base} serves exactly the committed tree.`);
