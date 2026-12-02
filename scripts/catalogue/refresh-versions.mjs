#!/usr/bin/env node
/**
 * Refresh version numbers from live system health endpoints.
 *
 * This script is RUN BY HAND, never in CI. It reads each system's public
 * /api/health endpoint and updates `arch.ver` + `arch.checked_at` in
 * data/catalogue/systems.json.
 *
 *   node scripts/catalogue/refresh-versions.mjs
 *
 * Systems without a reachable health endpoint are skipped with a warning.
 * Only systems on *.nonarkara.org with a verifiable health endpoint are updated.
 */

import { loadCatalogue, canonicalJSON, ROOT, DATA } from './lib.mjs';
import fs from 'node:fs';
import path from 'node:path';

const catalogue = loadCatalogue();
const systems = catalogue.systems.systems;

async function fetchVersion(href) {
  try {
    const url = new URL(href);
    // Only fetch from our own domains
    if (!url.hostname.endsWith('.nonarkara.org') && url.hostname !== 'nonarkara.org') {
      return null;
    }
    url.pathname = '/api/health';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const data = await res.json();
    if (data.version && typeof data.version === 'string') {
      return data.version;
    }
    return null;
  } catch {
    return null;
  }
}

async function main() {
  const now = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
  let updated = 0;
  let skipped = 0;

  for (const system of systems) {
    if (!system.arch || !system.href) {
      skipped++;
      continue;
    }
    const ver = await fetchVersion(system.href);
    if (ver) {
      system.arch.ver = ver;
      system.arch.checked_at = now;
      updated++;
      console.log(`  ✓ ${system.id}: v${ver} (checked ${now})`);
    } else {
      skipped++;
      console.log(`  ⊘ ${system.id}: no health endpoint or not on nonarkara.org`);
    }
  }

  // Write back the updated catalogue
  fs.writeFileSync(path.join(DATA, 'systems.json'), canonicalJSON(catalogue.systems));
  console.log(`\nUpdated ${updated} systems, skipped ${skipped}.`);
  console.log('Run `node scripts/catalogue/build.mjs` to regenerate artefacts.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});