import { describe, expect, it } from 'vitest';
import { mapVpicModel, normalizeMake, planInserts, vehicleKey, type VehicleSeedRow } from '../vpic';

const map = (type: 'car' | 'truck' | 'mpv', model: string, make = 'FORD', year = 2018) => mapVpicModel(year, type, { Make_Name: make, Model_Name: model });
const row = (r: ReturnType<typeof map>) => {
  if (!r.ok) throw new Error(r.reason);
  return r.row;
};

describe('vPIC mapping', () => {
  it('never invents specifications: frame, alternator, RVC and geometry stay unknown', () => {
    for (const r of [row(map('truck', 'F-150')), row(map('mpv', 'Expedition MAX')), row(map('car', 'Mustang'))]) {
      expect(r.frame_type).toBeNull();
      expect(r.stock_alt_amps).toBeNull();
      expect(r.rvc_system).toBeNull();
      expect(r.glb_model_url).toBeNull();
      expect(r.verification_status).toBe('estimated');
      expect(r.source).toBe('nhtsa_vpic');
      expect(r).not.toHaveProperty('cargo_dimensions_json');
    }
  });
  it('full-size SUV shell only on exact model names (Bronco Sport is not a Bronco, Wrangler is not full-size)', () => {
    expect(row(map('mpv', 'Expedition MAX')).shell_preset).toBe('full_size_suv');
    expect(row(map('mpv', 'Tahoe', 'CHEVROLET')).shell_preset).toBe('full_size_suv');
    expect(row(map('mpv', 'Bronco Sport')).shell_preset).toBe('mid_size_crossover');
    expect(row(map('mpv', 'Wrangler', 'JEEP')).shell_preset).toBe('mid_size_crossover');
    expect(row(map('mpv', 'Odyssey', 'HONDA')).body_class).toBe('Minivan');
  });
  it('coupe shell on exact names only; substring look-alikes stay cars', () => {
    expect(row(map('car', 'Mustang')).shell_preset).toBe('coupe');
    expect(row(map('car', 'Accord', 'HONDA')).shell_preset).toBe('sedan');
    expect(row(map('car', 'Corolla', 'TOYOTA')).shell_preset).toBe('sedan');
  });
  it('skips commercial chassis, cutaways and vans instead of drawing them as pickups', () => {
    for (const m of ['F-650', 'F-750', 'E-350', 'Transit', 'Transit Connect', 'F-59 Commercial Stripped Chassis']) expect(map('truck', m).ok).toBe(false);
    expect(map('truck', 'ProMaster', 'RAM').ok).toBe(false);
    expect(map('mpv', 'Express', 'CHEVROLET').ok).toBe(false);
    expect(row(map('truck', 'F-250')).shell_preset).toBe('crew_cab_truck');
    expect(row(map('truck', 'Silverado 1500', 'CHEVROLET')).body_class).toBe('Pickup');
  });
  it('normalises makes and rejects blanks', () => {
    expect(normalizeMake(' gmc ')).toBe('GMC');
    expect(normalizeMake('RAM')).toBe('Ram');
    expect(normalizeMake('MERCEDES-BENZ')).toBe('Mercedes-Benz');
    expect(map('car', '  ').ok).toBe(false);
  });
});

describe('insert planning', () => {
  const r = (year: number, make: string, model: string): VehicleSeedRow => row(mapVpicModel(year, 'mpv', { Make_Name: make, Model_Name: model }));
  it('never shadows an existing vehicle (any trim) and dedupes case-insensitively', () => {
    const existing = [vehicleKey(2018, 'Ford', 'Expedition MAX')]; // the measured Platinum hero
    const plan = planInserts([r(2018, 'FORD', 'Expedition MAX'), r(2019, 'FORD', 'Expedition MAX'), r(2019, 'Ford', 'expedition  max'), r(2019, 'FORD', 'Explorer')], existing);
    expect(plan.insert.map((x) => `${x.year} ${x.model}`)).toEqual(['2019 Expedition MAX', '2019 Explorer']);
    expect(plan.skippedExisting).toBe(1);
    expect(plan.skippedDuplicate).toBe(1);
  });
});

describe('snapshot validation', () => {
  const good = () => JSON.parse(JSON.stringify((mapVpicModel(2020, 'truck', { Make_Name: 'FORD', Model_Name: 'F-150' }) as { row: VehicleSeedRow }).row));
  it('accepts rows exactly as the dry run produced them', async () => {
    const { validateSeedRow } = await import('../vpic');
    expect(validateSeedRow(good())).toBe(true);
  });
  it('rejects edited rows: specs, measurements, status upgrades, extra fields, bad years', async () => {
    const { validateSeedRow } = await import('../vpic');
    const edits: Record<string, unknown>[] = [
      { frame_type: 'body_on_frame' }, { stock_alt_amps: 200 }, { rvc_system: true }, { glb_model_url: '/x.glb' },
      { verification_status: 'user_measured' }, { source: 'manual' }, { shell_preset: 'bus' }, { trim: 'Lariat' },
      { year: 1900 }, { year: 2020.5 }, { make: '' }, { model: ' F-150' }, { cargo_dimensions_json: { width: 1 } },
    ];
    for (const e of edits) expect(validateSeedRow({ ...good(), ...e })).toBe(false);
    expect(validateSeedRow(null)).toBe(false);
  });
});
