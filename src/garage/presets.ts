/**
 * 3D Garage vehicle presets (Sprint 3A).
 *
 * Every preset here is a PARAMETRIC CLASS SHELL: round-number proportions
 * for a body class, used only to draw a recognisable procedural vehicle.
 * They are not measurements of any vehicle, they are never written into
 * `project.vehicle.cargoMm`, and they never feed `checkFit`. Fitment comes
 * only from cargo dimensions the user measures on the Vehicle tab.
 *
 * Frame: millimetres, Y-up, vehicle forward = −Z, origin on the ground at
 * the centre of the footprint.
 */

export type BodyClass = 'full_size_suv' | 'crew_cab_truck' | 'mid_size_crossover' | 'sedan' | 'coupe';
export type BodyStyle = 'suv' | 'truck' | 'sedan';
/** Where the rear access panel is, and which way it opens. */
export type RearPanel = 'liftgate' | 'trunk' | 'tailgate';
/** Geometry provenance of the 3D shell. `verified_scan` is reserved; no preset has one yet. */
export type ShellGeometry = 'verified_scan' | 'class_shell';

export interface ShellDims {
  length: number;
  width: number;
  height: number;
  wheelbase: number;
  wheelDia: number;
  /** Height of the cabin/cargo floor above the ground. */
  floorHeight: number;
  /** Beltline (top of the lower body). */
  beltHeight: number;
  hoodLength: number;
  /** Rear overhang region used for cargo (SUV/sedan) or bed (truck). */
  rearLength: number;
  /** Visual cargo volume for drawing only — never a fit input. */
  nominalCargo: { width: number; height: number; depth: number };
}

export interface VehiclePreset {
  id: string;
  label: string;
  bodyClass: BodyClass;
  style: BodyStyle;
  rearPanel: RearPanel;
  geometry: ShellGeometry;
  /** True when the preset is linked to the existing project vehicle record (hero vehicle). */
  hero: boolean;
  /**
   * Whether a battery-monitoring sensor should be assumed. Unknown vehicles
   * default to `true` so the engine keeps showing the sensor advisory until
   * the user says otherwise — the conservative choice.
   */
  assumeBatteryMonitorSensor: boolean;
  shell: ShellDims;
  /** Default paint for the showroom. Cosmetic. */
  paint: string;
}

export const BODY_CLASS_LABEL: Record<BodyClass, string> = {
  full_size_suv: 'Full-Size SUV',
  crew_cab_truck: 'Crew Cab Truck',
  mid_size_crossover: 'Mid-Size Crossover',
  sedan: 'Sedan',
  coupe: 'Coupe',
};

export type ClassFilter = 'all' | 'full_size_suv' | 'crew_cab_truck' | 'sedan' | 'coupe';
export const CLASS_FILTERS: { id: ClassFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'full_size_suv', label: 'Full-Size SUV' },
  { id: 'crew_cab_truck', label: 'Crew Cab Truck' },
  { id: 'sedan', label: 'Sedan' },
  { id: 'coupe', label: 'Coupe' },
];

const suvShell: ShellDims = {
  length: 5600, width: 2000, height: 1950, wheelbase: 3300, wheelDia: 800,
  floorHeight: 750, beltHeight: 1250, hoodLength: 1300, rearLength: 1100,
  nominalCargo: { width: 1250, height: 950, depth: 1050 },
};

export const HERO_PRESET_ID = 'ford-expedition-max-2018';

export const VEHICLE_PRESETS: VehiclePreset[] = [
  {
    id: HERO_PRESET_ID,
    label: '2018 Ford Expedition MAX Platinum',
    bodyClass: 'full_size_suv',
    style: 'suv',
    rearPanel: 'liftgate',
    geometry: 'class_shell',
    hero: true,
    assumeBatteryMonitorSensor: true,
    shell: suvShell,
    paint: '#33475c',
  },
  {
    id: 'class-full-size-suv',
    label: 'Full-Size SUV (class shell)',
    bodyClass: 'full_size_suv',
    style: 'suv',
    rearPanel: 'liftgate',
    geometry: 'class_shell',
    hero: false,
    assumeBatteryMonitorSensor: true,
    shell: { ...suvShell, length: 5300, wheelbase: 3000, rearLength: 950, nominalCargo: { width: 1200, height: 900, depth: 900 } },
    paint: '#5a5f66',
  },
  {
    id: 'class-crew-cab-truck',
    label: 'Crew Cab Truck (class shell)',
    bodyClass: 'crew_cab_truck',
    style: 'truck',
    rearPanel: 'tailgate',
    geometry: 'class_shell',
    hero: false,
    assumeBatteryMonitorSensor: true,
    shell: {
      length: 5900, width: 2050, height: 1950, wheelbase: 3700, wheelDia: 820,
      floorHeight: 800, beltHeight: 1300, hoodLength: 1450, rearLength: 1700,
      // Truck audio lives under/behind the rear seat, not in the bed.
      nominalCargo: { width: 1300, height: 350, depth: 450 },
    },
    paint: '#7a1d1d',
  },
  {
    id: 'class-mid-size-crossover',
    label: 'Mid-Size Crossover (class shell)',
    bodyClass: 'mid_size_crossover',
    style: 'suv',
    rearPanel: 'liftgate',
    geometry: 'class_shell',
    hero: false,
    assumeBatteryMonitorSensor: true,
    shell: {
      length: 4800, width: 1900, height: 1700, wheelbase: 2800, wheelDia: 720,
      floorHeight: 650, beltHeight: 1050, hoodLength: 1100, rearLength: 900,
      nominalCargo: { width: 1100, height: 800, depth: 900 },
    },
    paint: '#2d4a3e',
  },
  {
    id: 'class-sedan',
    label: 'Sedan (class shell)',
    bodyClass: 'sedan',
    style: 'sedan',
    rearPanel: 'trunk',
    geometry: 'class_shell',
    hero: false,
    assumeBatteryMonitorSensor: true,
    shell: {
      length: 4900, width: 1850, height: 1450, wheelbase: 2850, wheelDia: 680,
      floorHeight: 450, beltHeight: 950, hoodLength: 1200, rearLength: 1050,
      nominalCargo: { width: 1000, height: 450, depth: 900 },
    },
    paint: '#e7e7e2',
  },
  {
    id: 'class-coupe',
    label: 'Coupe (class shell)',
    bodyClass: 'coupe',
    style: 'sedan',
    rearPanel: 'trunk',
    geometry: 'class_shell',
    hero: false,
    assumeBatteryMonitorSensor: true,
    shell: {
      length: 4700, width: 1900, height: 1350, wheelbase: 2750, wheelDia: 700,
      floorHeight: 420, beltHeight: 900, hoodLength: 1400, rearLength: 900,
      nominalCargo: { width: 950, height: 400, depth: 750 },
    },
    paint: '#d6a21e',
  },
];

export function presetById(id: string): VehiclePreset {
  return VEHICLE_PRESETS.find((p) => p.id === id) ?? VEHICLE_PRESETS[0]!;
}

export function filterPresets(filter: ClassFilter): VehiclePreset[] {
  return filter === 'all' ? VEHICLE_PRESETS : VEHICLE_PRESETS.filter((p) => p.bodyClass === filter);
}
