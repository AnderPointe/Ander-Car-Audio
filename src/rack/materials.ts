/**
 * Rack sheet materials. Thicknesses are NOMINAL STOCK sizes sold for each
 * material (what a builder can buy), not properties of any product. Sheet
 * size is the common 4 × 8 ft (1220 × 2440 mm) panel.
 */
import type { Rack } from '@/store/schema';

export type RackMaterial = Rack['material'];

export const MATERIALS: Record<RackMaterial, { label: string; nominalThicknessMm: number[]; note: string }> = {
  mdf: { label: 'MDF', nominalThicknessMm: [12.7, 15.875, 19.05], note: 'Seal edges; avoid wet areas.' },
  baltic_birch: { label: 'Baltic Birch plywood', nominalThicknessMm: [12, 15, 18], note: 'Stiffer and lighter than MDF for the same thickness.' },
  acrylic: { label: 'Acrylic', nominalThicknessMm: [3, 6, 9.5, 12.7], note: 'Not a structural mounting surface on its own; mount heavy parts to a backing panel.' },
  aluminum: { label: 'Aluminum plate', nominalThicknessMm: [3.175, 4.763, 6.35], note: 'Conductive: isolate from power terminals.' },
};

export const SHEET_MM = { w: 1220, l: 2440 } as const;

/**
 * Planning defaults used when a manufacturer publishes nothing. They are
 * labelled as planning assumptions everywhere they appear and are always
 * editable; they never qualify a design for fabrication on their own.
 */
export const PLANNING = {
  /** Free air on every side of an amplifier/DSP heat-sink. */
  ventClearanceMm: { amp: 50, dsp: 25, battery: 10, fuse_holder: 10, distribution: 10, other: 25 },
  /** Hand/tool room in front of terminals. */
  terminalAccessMm: 75,
  /** Minimum inside bend radius as a multiple of cable outside diameter. */
  bendRadiusFactor: 6,
  /** Insulation added to the bare-conductor diameter when no jacket OD is published. */
  insulationWallMm: 1.6,
  /** Material left under a recess or channel. */
  minWebMm: 3,
  /** Space between the enclosure and a false-floor rack. */
  rackGapMm: 20,
  /** Standoff pitch along each edge, and inset from the panel edge. */
  standoffPitchMm: 400,
  standoffInsetMm: 25,
  /** Hole centre to panel edge, as a multiple of hole diameter. */
  holeEdgeFactor: 2,
  /** Signal cables kept this far from power runs unless they cross near 90°. */
  signalPowerSeparationMm: 50,
  minCrossingAngleDeg: 60,
  /** Channel edge to panel edge. */
  channelEdgeMm: 10,
  /** Side-wall racks above this known mass need fastening into body structure. */
  wallLoadKg: 15,
} as const;

/**
 * Largest perimeter-supported span as a multiple of sheet thickness
 * (planning heuristic for a stiff, low-deflection panel — not an engineered
 * load rating). Above it the analysis asks for a centre support.
 */
export const SPAN_FACTOR: Record<RackMaterial, number> = { mdf: 35, baltic_birch: 45, acrylic: 25, aluminum: 80 };
