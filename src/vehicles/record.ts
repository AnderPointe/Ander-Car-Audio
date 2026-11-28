/**
 * Database vehicle record → project vehicle. Pure.
 *
 * Only data the record actually carries is used. Cargo dimensions come
 * across only when the record has all three as positive numbers; the
 * project may call them user-measured only when the record says so.
 * Unknown battery-monitor equipment is treated as present (conservative:
 * the sensor advisory stays on until the user says otherwise).
 */
import type { Project } from '@/store/schema';
import { HERO_PRESET_ID, type BodyClass } from '@/garage/presets';

export interface VehicleRecord {
  id: string;
  year: number;
  make: string;
  model: string;
  trim: string | null;
  shell_preset: BodyClass | null;
  body_class: string | null;
  rvc_system: boolean | null;
  verification_status: 'verified_scan' | 'manufacturer_spec' | 'user_measured' | 'retailer_listed' | 'estimated';
  cargo_dimensions_json: Record<string, unknown> | null;
}

export const VEHICLE_RECORD_COLUMNS = 'id,year,make,model,trim,shell_preset,body_class,rvc_system,verification_status,cargo_dimensions_json';

const SHELL_TO_PRESET: Record<BodyClass, string> = {
  full_size_suv: 'class-full-size-suv',
  crew_cab_truck: 'class-crew-cab-truck',
  mid_size_crossover: 'class-mid-size-crossover',
  sedan: 'class-sedan',
  coupe: 'class-coupe',
};

export function isHeroRecord(r: Pick<VehicleRecord, 'year' | 'make' | 'model'>): boolean {
  return r.year === 2018 && r.make.toLowerCase() === 'ford' && r.model.toLowerCase() === 'expedition max';
}

/** Procedural shell used to draw this record. Always a class shell — no licensed model exists yet. */
export function presetForRecord(r: VehicleRecord): string {
  if (isHeroRecord(r)) return HERO_PRESET_ID;
  return r.shell_preset ? SHELL_TO_PRESET[r.shell_preset] : SHELL_TO_PRESET.mid_size_crossover;
}

export const recordLabel = (r: Pick<VehicleRecord, 'year' | 'make' | 'model' | 'trim'>) => `${r.year} ${r.make} ${r.model}${r.trim ? ` ${r.trim}` : ''}`.slice(0, 120);

function cargoFrom(r: VehicleRecord): Project['vehicle']['cargoMm'] {
  const c = r.cargo_dimensions_json ?? {};
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 5000 ? v : null);
  const w = n(c.width), h = n(c.height), d = n(c.depth);
  return w && h && d ? { width: w, height: h, depth: d } : { width: null, height: null, depth: null };
}

export function vehicleFromRecord(project: Project, r: VehicleRecord): Project {
  if (project.vehicle.vehicleId === r.id) return project;
  const cargoMm = cargoFrom(r);
  const measured = r.verification_status === 'user_measured' && cargoMm.width !== null;
  return {
    ...project,
    vehicle: {
      label: recordLabel(r),
      presetId: presetForRecord(r),
      vehicleId: r.id,
      cargoMm,
      verification: measured ? 'user_measured' : 'estimated',
      hasBatteryMonitorSensor: r.rvc_system ?? true,
      groundPoint: 'unverified',
    },
  };
}
