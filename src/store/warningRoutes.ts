/**
 * Maps engine warnings to the section and control that fix them, and
 * decides what each warning means for exports. Pure and tested.
 */
import type { EngineWarning } from '@/engine';
import type { SectionId } from './sections';

export interface EngineeringWarning extends EngineWarning {
  id: string;
  targetTab: SectionId;
  /** DOM id of the input to focus. */
  targetControl: string;
  /** Critical failures block every export; nothing can acknowledge them away. */
  blocksExport: boolean;
  /** Can be accepted for a planning-only export. */
  acknowledgeable: boolean;
}

const ROUTES: Record<string, { tab: SectionId; control: string }> = {
  IMPEDANCE_TOO_LOW: { tab: 'enclosure', control: 'ctl-sub-wiring' },
  AMP_LOAD_OUTSIDE_RANGE: { tab: 'enclosure', control: 'ctl-sub-wiring' },
  SUB_OVERPOWERED: { tab: 'enclosure', control: 'ctl-sub-wiring' },
  SUB_UNDERPOWERED: { tab: 'enclosure', control: 'ctl-sub-wiring' },
  PORT_TOO_LONG: { tab: 'enclosure', control: 'ctl-port-type' },
  PORT_NOISE: { tab: 'enclosure', control: 'ctl-port-type' },
  NO_NET_VOLUME: { tab: 'enclosure', control: 'ctl-box-width' },
  BAFFLE_TOO_SMALL: { tab: 'enclosure', control: 'ctl-box-width' },
  MOUNT_DEPTH: { tab: 'enclosure', control: 'ctl-sub-mount-depth' },
  ELECTRICAL_DEFICIT: { tab: 'electrical', control: 'ctl-alt-rated' },
  MIXED_CHEMISTRY: { tab: 'electrical', control: 'ctl-batteries' },
  WIRE_UNDERSIZED: { tab: 'electrical', control: 'ctl-power-run' },
  PARALLEL_RUNS: { tab: 'electrical', control: 'ctl-power-run' },
  CCA_WIRE: { tab: 'electrical', control: 'ctl-power-run' },
  FUSE_WIRE_MISMATCH: { tab: 'electrical', control: 'ctl-power-run' },
  BIG3_PARALLEL_RUNS: { tab: 'electrical', control: 'ctl-big3' },
  BMS_SENSOR_LOOP: { tab: 'electrical', control: 'ctl-sensor-routing' },
  BMS_SENSOR_BYPASS: { tab: 'electrical', control: 'ctl-sensor-routing' },
  BMS_SENSOR_OK: { tab: 'electrical', control: 'ctl-sensor-routing' },
  GROUND_UNDERSIZED: { tab: 'electrical', control: 'ctl-ground-awg' },
  GROUND_SMALLER_THAN_POWER: { tab: 'electrical', control: 'ctl-ground-awg' },
  GROUND_UNVERIFIED: { tab: 'electrical', control: 'ctl-ground-point' },
  TERMINAL_MISMATCH: { tab: 'electrical', control: 'ctl-power-run' },
  OUTSIDE_PROFILE: { tab: 'electrical', control: 'ctl-wire-profile' },
  ALT_FITMENT_UNCONFIRMED: { tab: 'electrical', control: 'ctl-alt-catalog' },
  UNKNOWN_FITMENT: { tab: 'vehicle', control: 'ctl-cargo-width' },
  UNVERIFIED_DIMENSIONS: { tab: 'vehicle', control: 'ctl-verification' },
  NO_FIT: { tab: 'vehicle', control: 'ctl-cargo-width' },
  FIT_ROTATED: { tab: 'vehicle', control: 'ctl-cargo-width' },
  RACK_OUT_OF_PANEL: { tab: 'garage', control: 'ctl-rack-canvas' },
  RACK_COLLISION: { tab: 'garage', control: 'ctl-rack-canvas' },
  RACK_VENT_BLOCKED: { tab: 'garage', control: 'ctl-rack-canvas' },
  RACK_TERMINAL_ACCESS: { tab: 'garage', control: 'ctl-rack-canvas' },
  RACK_RECESS_DEPTH: { tab: 'garage', control: 'ctl-rack-thickness' },
  RACK_CHANNEL_DEPTH: { tab: 'garage', control: 'ctl-rack-thickness' },
  RACK_CHANNEL_OUTSIDE: { tab: 'garage', control: 'ctl-rack-channels' },
  RACK_CHANNEL_BLOCKED: { tab: 'garage', control: 'ctl-rack-channels' },
  RACK_CHANNEL_NARROW: { tab: 'garage', control: 'ctl-rack-channels' },
  RACK_BEND_RADIUS: { tab: 'garage', control: 'ctl-rack-channels' },
  RACK_VEHICLE_CLEARANCE: { tab: 'garage', control: 'ctl-rack-width' },
  RACK_UNVERIFIED_GEOMETRY: { tab: 'garage', control: 'ctl-rack-canvas' },
  RACK_HOLES_UNVERIFIED: { tab: 'garage', control: 'ctl-rack-canvas' },
  RACK_VENT_DEFAULT: { tab: 'garage', control: 'ctl-rack-canvas' },
  RACK_CABLE_OD_ESTIMATED: { tab: 'garage', control: 'ctl-rack-channels' },
  RACK_STANDALONE_FIT: { tab: 'garage', control: 'ctl-rack-width' },
  RACK_HOLE_PATTERN: { tab: 'garage', control: 'ctl-rack-canvas' },
  RACK_HOLE_EDGE: { tab: 'garage', control: 'ctl-rack-canvas' },
  RACK_HOLE_IN_CHANNEL: { tab: 'garage', control: 'ctl-rack-channels' },
  RACK_SPAN: { tab: 'garage', control: 'ctl-rack-thickness' },
  RACK_NO_UNDERFLOOR: { tab: 'garage', control: 'ctl-rack-standoff' },
  RACK_ACRYLIC_LOAD: { tab: 'garage', control: 'ctl-rack-material' },
  RACK_WALL_LOAD: { tab: 'garage', control: 'ctl-rack-orientation' },
  RACK_BATTERY_RESTRAINT: { tab: 'garage', control: 'ctl-rack-canvas' },
  RACK_MASS_UNKNOWN: { tab: 'garage', control: 'ctl-rack-canvas' },
  RACK_SIGNAL_NEAR_POWER: { tab: 'garage', control: 'ctl-rack-channels' },
  RACK_CHANNEL_EDGE: { tab: 'garage', control: 'ctl-rack-channels' },
};

export const isRackWarning = (code: string) => code.startsWith('RACK_');
/** Vehicle-fit warnings that also govern rack drawings. */
const RACK_GATE_FITMENT = new Set(['UNKNOWN_FITMENT', 'UNVERIFIED_DIMENSIONS', 'NO_FIT']);
export const appliesToRackGate = (code: string) => isRackWarning(code) || RACK_GATE_FITMENT.has(code);

/** Verification gaps a user may accept for a planning-only export. */
const ACKNOWLEDGEABLE = new Set(['UNKNOWN_FITMENT', 'UNVERIFIED_DIMENSIONS', 'RACK_UNVERIFIED_GEOMETRY']);

export function routeWarning(w: EngineWarning): EngineeringWarning {
  const r = ROUTES[w.code] ?? { tab: 'vehicle' as SectionId, control: '' };
  return {
    ...w,
    id: `${w.code}:${hash(w.message)}`,
    targetTab: r.tab,
    targetControl: r.control,
    blocksExport: w.severity === 'critical',
    acknowledgeable: w.severity !== 'critical' && ACKNOWLEDGEABLE.has(w.code),
  };
}

export function routeWarnings(ws: EngineWarning[]): EngineeringWarning[] {
  const seen = new Set<string>();
  const order = { critical: 0, warning: 1, info: 2 } as const;
  return ws
    .map(routeWarning)
    .filter((w) => (seen.has(w.id) ? false : (seen.add(w.id), true)))
    .sort((a, b) => order[a.severity] - order[b.severity]);
}

export type ExportGate =
  | { state: 'blocked'; blocking: EngineeringWarning[] }
  | { state: 'planning_only'; acknowledge: EngineeringWarning[] }
  | { state: 'clear' };

/**
 * Cut-sheet export policy:
 *  - any critical warning → blocked (no override exists);
 *  - unverified/unknown fitment → planning-only after explicit acknowledgment;
 *  - otherwise clear. Even "clear" exports are never labelled CNC-ready.
 */
export function exportGate(warnings: EngineeringWarning[]): ExportGate {
  const blocking = warnings.filter((w) => w.blocksExport);
  if (blocking.length) return { state: 'blocked', blocking };
  const acknowledge = warnings.filter((w) => w.acknowledgeable);
  if (acknowledge.length) return { state: 'planning_only', acknowledge };
  return { state: 'clear' };
}

function hash(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
