#!/usr/bin/env node
// non-slop-skip-file: gate code, not UI — it plants deliberately-sloppy test
// pages on purpose, and the scanner would read those strings as the product.
// A falsifier for the STYLE.md allowlist.
//
// WHY THIS EXISTS
// An allowlist entry is a hole in a gate, and a hole that is wider than it was
// meant to be is invisible: the scan goes green and nobody can tell that the
// gate stopped looking. So every allow in this project is asked a question it
// has to survive. This script asks STYLE.md's allowlist five questions, each in
// its own throwaway git repository, so the real worktree's index is never
// touched:
//
//   1. named    — the file the allow was written for is ALLOWED, and the reason
//                 is printed. A silent allow is an unauditable allow.
//   2. outside  — the SAME rule, one directory away from the allow, still FAILS.
//                 The allow is scoped to a path, not to a rule.
//   3. other    — a DIFFERENT rule inside the allowed path still FAILS. The
//                 allow is scoped to a rule, not to a directory.
//   4. shipped  — the same rule in the shipped surface still FAILS. The product
//                 is never exempted by a test-fixture allowance.
//   5. wide     — the widest allow in the file (heavy-image, docs/**) still
//                 FAILS outside docs/. An allow that leaks into public/ would
//                 let a 2 MB image ship.
//
// --mutate proves the arms are sensitive: it widens the default-font allow to
// "**" and requires arm 2 to change its answer. If widening the allow changes
// nothing, the arms cannot see scope and this script is decoration.
//
// A guard that has never failed is not a guard. This script has been seen red:
// with the allow widened to "**", arm 2 reports ALLOWED and the script exits
// non-zero; and with the `in` dropped from an entry — the mistake that made
// every path-scoped allow protect its rule in the WHOLE tree — arm 2 fails too.
//
// Usage:
//   node .qa/falsify-slop-allow.mjs            # the five arms
//   node .qa/falsify-slop-allow.mjs --mutate   # prove the arms can see scope
//
// Exit 0 = every arm held. Exit 1 = an arm broke, or the mutation went unseen.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MUTATE_FLAG = process.argv.find((a) => a.startsWith("--mutate"));
const MUTATE = MUTATE_FLAG ? MUTATE_FLAG.split("=")[1] || "scope" : null;
const FIXTURE = path.join(ROOT, "tools/__fixtures__/slop-fixture.html");

// A page with the banned primary face. `default-font` is P1, so a scan that
// judges it must exit non-zero under --fail-on P1.
const INTER_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font-family:Inter,sans-serif}</style></head><body><p>x</p></body></html>`;

// A page with a different P1 rule: an icon-only button with no accessible name.
const UNNAMED_BUTTON_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"></head><body>
<button><svg viewBox="0 0 8 8" width="8" height="8"><path d="M0 0h8v8H0z"/></svg></button>
</body></html>`;

// heavy-image is P2 and fires on size alone, so it needs a file over 500 KB
// with an image extension. The bytes are irrelevant; the size is the finding.
const HEAVY_BYTES = 600 * 1024;

function git(cwd, args) {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function makeSandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "slop-allow-"));
  git(dir, ["init", "-q"]);
  // The scanner is the vendored instrument, read-only here.
  fs.cpSync(path.join(ROOT, ".non-slop"), path.join(dir, ".non-slop"), { recursive: true });
  let style = fs.readFileSync(path.join(ROOT, "STYLE.md"), "utf8");
  if (MUTATE) {
    // Two ways for an allow to stop being narrow, both of which a human can
    // write by accident and neither of which the scan will announce:
    //   scope   — the glob is widened from its path to the whole tree.
    //   grammar — the `in` is dropped, so the scanner reads no glob at all and
    //             the rule is allowed in every file. This is the mistake this
    //             script was written for.
    const before = style;
    if (MUTATE === "scope") style = style.replace(/(- rule default-font in )[^\s:]+/, "$1**");
    else if (MUTATE === "grammar") style = style.replace(/(- rule default-font )in /, "$1");
    else {
      console.error(`falsify-slop-allow: unknown mutation "${MUTATE}" (use --mutate=scope or --mutate=grammar)`);
      process.exit(1);
    }
    if (style === before) {
      console.error("falsify-slop-allow: no default-font entry in STYLE.md to mutate");
      process.exit(1);
    }
  }
  fs.writeFileSync(path.join(dir, "STYLE.md"), style);
  return dir;
}

// Stage one file in a fresh sandbox and ask the scanner what it says about it.
// `extra` stages more files alongside it: a scan whose staged set is nothing
// but images reports no files at all (the CLI counts only the kinds a rule can
// read), so an image-only staging looks like a clean scan for the wrong reason.
function scanOne(rel, content, extra = []) {
  const dir = makeSandbox();
  try {
    const write = (p, c) => {
      const abs = path.join(dir, p);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, c);
      git(dir, ["add", "--", p]);
    };
    write(rel, content);
    for (const [p, c] of extra) write(p, c);
    let out = "";
    let code = 0;
    try {
      out = execFileSync("node", [".non-slop/bin/non-slop.mjs", "scan", "--staged", "--fail-on", "P1"], {
        cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (e) {
      out = `${e.stdout || ""}${e.stderr || ""}`;
      code = e.status ?? 1;
    }
    return { out, code };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// A clean page, staged beside an image so the scan has something to report.
const ANCHOR = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>anchor</title>
</head><body><p>anchor</p></body></html>`;

// A finding is printed as "<SEVERITY> <rule-id> …". The word "FAIL" is never
// in that line — the severity is the tag — so match the severity and the id.
const judged = (out, sev, id) => new RegExp(`${sev}\\s+${id}\\b`).test(out);
const allowed = (out, id) => new RegExp(`ALLOWED\\s+${id}\\b`).test(out);

const arms = [];

// 1. The file the allow was written for: allowed, and the reason is visible.
{
  const r = scanOne("tools/__fixtures__/slop-fixture.html", fs.readFileSync(FIXTURE));
  const isAllowed = allowed(r.out, "default-font");
  const named = /STYLE\.md/.test(r.out);
  arms.push({ id: "named", pass: r.code === 0 && isAllowed && named, detail: `exit=${r.code} allowed=${isAllowed} reasonShown=${named}` });
}
// 2. The same rule, one directory away: must still fail.
{
  const r = scanOne("tools/not-a-fixture/panel.html", INTER_PAGE);
  const failed = r.code !== 0 && judged(r.out, "P1", "default-font");
  arms.push({ id: "outside", pass: failed, detail: `exit=${r.code} failed=${failed}` });
}
// 3. A different rule inside the allowed path: must still fail.
{
  const r = scanOne("tools/__fixtures__/other.html", UNNAMED_BUTTON_PAGE);
  const failed = r.code !== 0 && judged(r.out, "P1", "unnamed-button");
  arms.push({ id: "other", pass: failed, detail: `exit=${r.code} failed=${failed}` });
}
// 4. The same rule in the shipped surface: must still fail.
{
  const r = scanOne("public/panel.html", INTER_PAGE);
  const failed = r.code !== 0 && judged(r.out, "P1", "default-font");
  arms.push({ id: "shipped", pass: failed, detail: `exit=${r.code} failed=${failed}` });
}
// 5. The widest allow in STYLE.md must not leak into the shipped surface.
{
  const heavy = Buffer.alloc(HEAVY_BYTES, 0x41);
  const inDocs = scanOne("docs/audit.png", heavy, [["anchor.html", ANCHOR]]);
  const inPublic = scanOne("public/audit.png", heavy, [["anchor.html", ANCHOR]]);
  const docsOk = allowed(inDocs.out, "heavy-image");
  const publicOk = judged(inPublic.out, "P2", "heavy-image") && !allowed(inPublic.out, "heavy-image");
  arms.push({ id: "wide", pass: docsOk && publicOk, detail: `docsAllowed=${docsOk} publicJudged=${publicOk}` });
}

console.log(`falsify-slop-allow${MUTATE ? ` (mutated: ${MUTATE === "grammar" ? "the `in` dropped — the allow goes global" : "the glob widened to **"})` : ""}`);
for (const a of arms) console.log(`  ${a.pass ? "PASS" : "FAIL"}  ${a.id.padEnd(8)} ${a.detail}`);

if (MUTATE) {
  // With the allow broken, arm 2 must change its answer. If it does not, the
  // arms are blind to scope and every PASS above was vacuous.
  const outside = arms.find((a) => a.id === "outside");
  const seen = !outside.pass;
  console.log(`  ${seen ? "PASS" : "FAIL"}  scope    the broken allow changed arm "outside"`);
  if (!seen) {
    console.error("  FAIL  the arms cannot see the allow's scope, so they prove nothing");
    process.exit(1);
  }
}

const bad = arms.filter((a) => !a.pass);
if (bad.length) {
  console.error(`falsify-slop-allow: ${bad.length} arm(s) broke: ${bad.map((a) => a.id).join(", ")}`);
  process.exit(1);
}
console.log("falsify-slop-allow: the allowlist is narrow and the gate still bites");
