/**
 * NHTSA vPIC → vehicle reference rows (pure; no network, no database).
 *
 * vPIC tells us that a year/make/model EXISTS and its broad vehicle type.
 * It does not tell us frame construction, alternator rating, battery-monitor
 * sensors or cargo dimensions, so those stay NULL ("unknown") — never guessed.
 * `shell_preset` is only the procedural 3D Garage class shell used to draw
 * the vehicle; it is a visual choice, not a specification.
 */

export const VPIC_TYPES = ['car', 'truck', 'mpv'] as const;
export type VpicType = (typeof VPIC_TYPES)[number];

export type ShellPreset = 'full_size_suv' | 'mid_size_crossover' | 'crew_cab_truck' | 'sedan' | 'coupe';

export interface VpicModel {
  Make_Name: string;
  Model_Name: string;
}

export interface VehicleSeedRow {
  year: number;
  make: string;
  model: string;
  trim: null;
  body_class: string;
  shell_preset: ShellPreset;
  frame_type: null;
  stock_alt_amps: null;
  rvc_system: null;
  glb_model_url: null;
  verification_status: 'estimated';
  source: 'nhtsa_vpic';
}

export type MapResult = { ok: true; row: VehicleSeedRow } | { ok: false; reason: string };

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

export function normalizeMake(raw: string): string {
  const t = raw.trim();
  const up = t.toUpperCase();
  if (up === 'GMC' || up === 'BMW') return up;
  return t.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Exact model names (lower case) drawn with the full-size SUV shell. Exact match — "Bronco Sport" is not "Bronco". */
export const FULL_SIZE_SUV_MODELS = new Set([
  'expedition', 'expedition max', 'tahoe', 'suburban', 'yukon', 'yukon xl', 'escalade', 'escalade esv',
  'wagoneer', 'grand wagoneer', 'wagoneer l', 'grand wagoneer l', 'armada', 'sequoia', 'land cruiser', 'lx', 'lx 570', 'lx 600',
]);

/** Exact model names drawn with the coupe shell. */
export const COUPE_MODELS = new Set([
  'mustang', 'camaro', 'corvette', 'challenger', 'brz', 'gr86', '86', 'supra', 'gr supra', '370z', 'z', 'gt-r', 'rc', 'rc 350', 'rc f', 'lc', 'lc 500', 'm2', 'm4', '2 series', '4 series', '8 series', 'genesis coupe', 'veloster',
]);

export const MINIVAN_MODELS = new Set(['odyssey', 'sienna', 'pacifica', 'voyager', 'grand caravan', 'town & country', 'town and country', 'carnival', 'sedona', 'quest']);

/** Commercial chassis, cutaways, vans and medium-duty trucks. No pickup or passenger shell fits; they are skipped. */
const NON_PASSENGER = /\b(chassis|cutaway|stripped|cab[- ]?chassis|motor ?home|bus|f-?[5-9]\d0|e-?(350|450)|e-series|transit|promaster|express|savana|nv(\d{3,4})?|lcf|low cab|w4500|w5500|4500|5500|6500|hd chassis)\b/i;

export function mapVpicModel(year: number, vpicType: VpicType, item: VpicModel): MapResult {
  const make = normalizeMake(item.Make_Name ?? '');
  const model = (item.Model_Name ?? '').trim().replace(/\s+/g, ' ');
  if (!make || !model) return { ok: false, reason: 'blank make/model' };
  const m = norm(model);
  if (NON_PASSENGER.test(model)) return { ok: false, reason: 'commercial chassis / van' };

  const base = {
    year, make, model, trim: null, frame_type: null, stock_alt_amps: null, rvc_system: null,
    glb_model_url: null, verification_status: 'estimated', source: 'nhtsa_vpic',
  } as const;

  if (vpicType === 'truck') return { ok: true, row: { ...base, body_class: 'Pickup', shell_preset: 'crew_cab_truck' } };
  if (vpicType === 'mpv') {
    if (FULL_SIZE_SUV_MODELS.has(m)) return { ok: true, row: { ...base, body_class: 'Full-Size SUV', shell_preset: 'full_size_suv' } };
    if (MINIVAN_MODELS.has(m)) return { ok: true, row: { ...base, body_class: 'Minivan', shell_preset: 'mid_size_crossover' } };
    return { ok: true, row: { ...base, body_class: 'SUV / Crossover', shell_preset: 'mid_size_crossover' } };
  }
  if (COUPE_MODELS.has(m)) return { ok: true, row: { ...base, body_class: 'Coupe', shell_preset: 'coupe' } };
  return { ok: true, row: { ...base, body_class: 'Car', shell_preset: 'sedan' } };
}

export const vehicleKey = (year: number, make: string, model: string) => `${year}|${norm(make)}|${norm(model)}`;

/**
 * Dedupe fetched rows and drop any year/make/model that already exists in
 * the database under ANY trim, so measured/verified records (e.g. the
 * 2018 Expedition MAX Platinum) are never shadowed or overwritten.
 */
export function planInserts(rows: VehicleSeedRow[], existing: Iterable<string>): { insert: VehicleSeedRow[]; skippedExisting: number; skippedDuplicate: number } {
  const have = new Set(existing);
  const seen = new Set<string>();
  const insert: VehicleSeedRow[] = [];
  let skippedExisting = 0;
  let skippedDuplicate = 0;
  for (const r of rows) {
    const k = vehicleKey(r.year, r.make, r.model);
    if (have.has(k)) { skippedExisting++; continue; }
    if (seen.has(k)) { skippedDuplicate++; continue; }
    seen.add(k);
    insert.push(r);
  }
  return { insert, skippedExisting, skippedDuplicate };
}

const SHELLS: ShellPreset[] = ['full_size_suv', 'mid_size_crossover', 'crew_cab_truck', 'sedan', 'coupe'];
const SEED_KEYS = ['year', 'make', 'model', 'trim', 'body_class', 'shell_preset', 'frame_type', 'stock_alt_amps', 'rvc_system', 'glb_model_url', 'verification_status', 'source'].sort().join(',');

/**
 * Re-validate a row read back from a reviewed snapshot file before it is
 * written to the database. Rejects anything a reviewer could not have seen
 * from the dry run: extra fields, specifications, or a non-estimated status.
 */
export function validateSeedRow(r: unknown): r is VehicleSeedRow {
  if (!r || typeof r !== 'object') return false;
  const o = r as Record<string, unknown>;
  if (Object.keys(o).sort().join(',') !== SEED_KEYS) return false;
  const str = (v: unknown, max: number) => typeof v === 'string' && v.trim().length > 0 && v.length <= max && v === v.trim();
  return (
    Number.isInteger(o.year) && (o.year as number) >= 1950 && (o.year as number) <= 2100 &&
    str(o.make, 60) && str(o.model, 80) && o.trim === null && str(o.body_class, 40) &&
    SHELLS.includes(o.shell_preset as ShellPreset) &&
    o.frame_type === null && o.stock_alt_amps === null && o.rvc_system === null && o.glb_model_url === null &&
    o.verification_status === 'estimated' && o.source === 'nhtsa_vpic'
  );
}
