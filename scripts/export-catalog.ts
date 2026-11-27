/** npm run catalog:export — writes supabase/components.csv and supabase/catalog-manifest.json. Fails on any rejected record. */
import { writeFileSync } from 'node:fs';
import { loadCatalog } from '../src/catalog/catalog';
import { toCsv, toManifest } from '../src/catalog/export';
import { RESEARCHED_AT } from '../src/catalog/source';

const load = loadCatalog();
if (load.rejected.length) {
  console.error('Rejected catalog records:', load.rejected);
  process.exit(1);
}
writeFileSync('supabase/components.csv', toCsv(load.components));
writeFileSync('supabase/catalog-manifest.json', JSON.stringify(toManifest(load, RESEARCHED_AT), null, 2) + '\n');
const m = toManifest(load, RESEARCHED_AT).totals;
console.log(`catalog: ${m.accepted} accepted, ${m.manufacturer_spec} manufacturer_spec, ${m.retailer_listed} retailer_listed, ${m.priced} priced (${m.price_verified_on_page} on-page)`);
