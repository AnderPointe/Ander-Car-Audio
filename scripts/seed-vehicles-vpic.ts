/**
 * Seed vehicle reference rows from the public NHTSA vPIC API.
 *
 *   npx tsx scripts/seed-vehicles-vpic.ts                 # dry run → tmp/vpic-vehicles.json (no database access)
 *   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… \
 *   npx tsx scripts/seed-vehicles-vpic.ts --write         # insert new rows
 *
 * Run from a trusted machine only. The service-role key bypasses RLS: keep it
 * in your shell environment, never in .env.example, Git, Vercel or the browser.
 *
 * Rows carry existence + a visual class shell only. Frame type, alternator,
 * battery-monitor sensor and cargo dimensions stay NULL (unknown).
 * Requires migration 0006_vehicle_reference_seed.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { mapVpicModel, planInserts, vehicleKey, VPIC_TYPES, type VehicleSeedRow, type VpicModel, type VpicType } from '../src/vehicles/vpic';

const TARGET_MAKES = ['Ford', 'Chevrolet', 'GMC', 'Ram', 'Dodge', 'Jeep', 'Cadillac', 'Toyota', 'Honda', 'Nissan', 'Hyundai', 'Kia', 'Subaru', 'BMW', 'Lexus', 'Chrysler'];
const START_YEAR = 2015;
const END_YEAR = 2026;
const CONCURRENCY = 4;
const BATCH_DELAY_MS = 250;
const INSERT_CHUNK = 200;

const WRITE = process.argv.includes('--write');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchModels(make: string, year: number, type: VpicType, attempt = 1): Promise<VpicModel[] | null> {
  const url = `https://vpic.nhtsa.dot.gov/api/vehicles/GetModelsForMakeYear/make/${encodeURIComponent(make)}/modelyear/${year}/vehicletype/${type}?format=json`;
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if ((res.status === 429 || res.status >= 500) && attempt <= 4) {
      await sleep(1000 * 2 ** (attempt - 1));
      return fetchModels(make, year, type, attempt + 1);
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { Results?: VpicModel[] };
    return data.Results ?? [];
  } catch (err) {
    if (attempt <= 4) {
      await sleep(1000 * 2 ** (attempt - 1));
      return fetchModels(make, year, type, attempt + 1);
    }
    console.warn(`  ! failed ${make} ${year} ${type}: ${(err as Error).message}`);
    return null; // reported as a gap, not silently treated as "no models"
  }
}

async function rest(path: string, init: RequestInit = {}) {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to use --write.');
  return fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
}

async function existingKeys(): Promise<Set<string>> {
  const keys = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const res = await rest('vehicles?select=year,make,model', { headers: { Range: `${from}-${from + 999}` } });
    if (!res.ok) throw new Error(`Reading vehicles failed: HTTP ${res.status} ${await res.text()}`);
    const page = (await res.json()) as { year: number; make: string; model: string }[];
    page.forEach((v) => keys.add(vehicleKey(v.year, v.make, v.model)));
    if (page.length < 1000) return keys;
  }
}

async function insertChunk(rows: VehicleSeedRow[]): Promise<{ inserted: number; conflicts: number }> {
  const res = await rest('vehicles', { method: 'POST', body: JSON.stringify(rows), headers: { Prefer: 'return=minimal' } });
  if (res.ok) return { inserted: rows.length, conflicts: 0 };
  const body = await res.text();
  if (!body.includes('23505')) throw new Error(`Insert failed: HTTP ${res.status} ${body}`);
  // A row appeared since we read the table: fall back to one-by-one, skipping duplicates.
  let inserted = 0, conflicts = 0;
  for (const r of rows) {
    const one = await rest('vehicles', { method: 'POST', body: JSON.stringify(r), headers: { Prefer: 'return=minimal' } });
    if (one.ok) inserted++;
    else if ((await one.text()).includes('23505')) conflicts++;
    else throw new Error(`Insert failed for ${r.year} ${r.make} ${r.model}: HTTP ${one.status}`);
  }
  return { inserted, conflicts };
}

async function main() {
  const t0 = Date.now();
  const tasks = TARGET_MAKES.flatMap((make) =>
    Array.from({ length: END_YEAR - START_YEAR + 1 }, (_, i) => START_YEAR + i).flatMap((year) => VPIC_TYPES.map((type) => ({ make, year, type }))),
  );
  console.log(`vPIC: ${tasks.length} requests (${TARGET_MAKES.length} makes, ${START_YEAR}–${END_YEAR})…`);

  const rows: VehicleSeedRow[] = [];
  const skipped: Record<string, number> = {};
  const gaps: string[] = [];
  for (let i = 0; i < tasks.length; i += CONCURRENCY) {
    const batch = tasks.slice(i, i + CONCURRENCY);
    const results = await Promise.all(batch.map(async (t) => ({ ...t, models: await fetchModels(t.make, t.year, t.type) })));
    for (const { make, year, type, models } of results) {
      if (models === null) { gaps.push(`${make} ${year} ${type}`); continue; }
      for (const m of models) {
        const r = mapVpicModel(year, type, m);
        if (r.ok) rows.push(r.row);
        else skipped[r.reason] = (skipped[r.reason] ?? 0) + 1;
      }
    }
    if (i + CONCURRENCY < tasks.length) await sleep(BATCH_DELAY_MS);
  }

  const existing = WRITE ? await existingKeys() : new Set<string>();
  const plan = planInserts(rows, existing);
  console.log(`Mapped ${rows.length} rows → ${plan.insert.length} new; ${plan.skippedExisting} already in DB; ${plan.skippedDuplicate} duplicates; skipped ${JSON.stringify(skipped)}`);
  if (gaps.length) console.warn(`Gaps (requests that failed after retries): ${gaps.length}\n  ${gaps.join('\n  ')}`);

  if (!WRITE) {
    mkdirSync('tmp', { recursive: true });
    writeFileSync('tmp/vpic-vehicles.json', JSON.stringify(plan.insert, null, 2));
    console.log('Dry run: wrote tmp/vpic-vehicles.json. Review it, then re-run with --write.');
    return;
  }

  let inserted = 0, conflicts = 0;
  for (let i = 0; i < plan.insert.length; i += INSERT_CHUNK) {
    const r = await insertChunk(plan.insert.slice(i, i + INSERT_CHUNK));
    inserted += r.inserted;
    conflicts += r.conflicts;
  }
  console.log(`Inserted ${inserted} vehicles (${conflicts} late conflicts skipped) in ${((Date.now() - t0) / 1000).toFixed(1)} s.`);
  if (gaps.length) process.exitCode = 2; // partial data — re-run to fill gaps
}

main().catch((err) => {
  console.error('Seed failed:', (err as Error).message);
  process.exit(1);
});
