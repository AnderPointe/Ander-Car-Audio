/**
 * Project file contract (AA-217). Every project that is restored from
 * storage or imported from a file is validated here first, so a bad or
 * hostile file can never put NaN / negative geometry into the engine.
 */
import { z } from 'zod';
import { BrandPreferencesSchema, EngineeringTargetsSchema } from './brandSchema';

const pos = z.number().finite().positive();
const nonneg = z.number().finite().nonnegative();
const nullableLen = z.number().finite().positive().nullable();

export const AmpEntrySchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().max(80),
  rmsWatts: nonneg.max(100_000),
  efficiency: z.number().gt(0).lte(1),
  minStableOhms: pos.max(16),
  role: z.enum(['sub', 'speakers']),
  /** Catalog link; specs below were copied from it when added. */
  componentId: z.string().max(80).nullable().default(null),
  /** Per-channel RMS by load, when published. */
  ratings: z.record(z.string(), z.number().positive()).nullable().default(null),
  terminalMaxAwg: z.string().max(4).nullable().default(null),
  /** Upper end of the manufacturer's stated load range, when stated. */
  maxStableOhms: pos.max(32).nullable().default(null),
  /** True when efficiency is the engine's planning default, not a published spec. */
  efficiencyAssumed: z.boolean().default(true),
});

export const BatteryEntrySchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().max(80),
  chemistry: z.enum(['flooded', 'AGM', 'LiFePO4', 'LTO']),
  ampHours: pos.max(5_000),
  componentId: z.string().max(80).nullable().default(null),
});

export const AwgSchema = z.enum(['18', '16', '14', '12', '10', '8', '6', '4', '2', '1', '1/0', '2/0', '3/0', '4/0']);

export const SelectedComponentSchema = z.object({
  componentId: z.string().min(1).max(80),
  qty: z.number().int().min(1).max(12),
});

// --- Sprint 3B: amplifier rack (all lengths mm, panel-plane coordinates, origin at panel centre) ---
const coord = z.number().finite().min(-3000).max(3000);
export const RackPlacementSchema = z.object({
  id: z.string().min(1).max(64),
  /** Catalog link when the part came from the build; dimensions were copied from published data. */
  componentId: z.string().max(80).nullable().default(null),
  label: z.string().max(80),
  kind: z.enum(['amp', 'dsp', 'battery', 'fuse_holder', 'distribution', 'other']),
  /** w: along panel X, l: along panel Y (before rotation), h: height above the panel face. */
  sizeMm: z.object({ w: pos.max(2000), l: pos.max(2000), h: pos.max(1000) }),
  /** Where the size came from. Only manufacturer or user-measured sizes can qualify for fabrication. */
  dimsSource: z.enum(['manufacturer', 'retailer', 'user_measured', 'estimated']),
  xMm: coord,
  yMm: coord,
  rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
  /** Pocket depth when the part is recessed into the panel (0 = surface mount). */
  recessMm: nonneg.max(60).default(0),
  ventClearanceMm: nonneg.max(300),
  ventSource: z.enum(['manufacturer', 'user', 'planning_default']),
  /** Terminal edge in the part's own frame before rotation: +y = north. */
  terminalSide: z.enum(['north', 'south', 'east', 'west']),
  terminalAccessMm: nonneg.max(300),
  /** Mounting holes only when verified; null = not published / not measured. */
  holePattern: z
    .object({ spacingXMm: pos.max(2000), spacingYMm: pos.max(2000), holeDiaMm: pos.max(30), source: z.enum(['manufacturer', 'user_measured']) })
    .nullable()
    .default(null),
});

export const RackChannelSchema = z.object({
  id: z.string().min(1).max(64),
  points: z.array(z.object({ x: coord, y: coord })).min(2).max(12),
  widthMm: pos.max(200),
  depthMm: pos.max(60),
  /** Inside radius routed at every corner. */
  cornerRadiusMm: nonneg.max(500),
  carries: z.enum(['main_power', 'ground', 'branch', 'signal']),
});

export const RackSchema = z.object({
  enabled: z.boolean(),
  orientation: z.enum(['false_floor', 'side_wall']),
  widthMm: pos.max(3000),
  depthMm: pos.max(3000),
  thicknessMm: pos.max(60),
  standoffMm: nonneg.max(400),
  material: z.enum(['mdf', 'baltic_birch', 'acrylic', 'aluminum']),
  raisedPanel: z.object({ enabled: z.boolean(), heightMm: nonneg.max(200) }),
  acrylicAccent: z.object({ enabled: z.boolean(), ledHex: z.string().regex(/^#[0-9a-fA-F]{6}$/) }),
  /** Snap grid: 1–100 mm (the UI minimum, enforced on import too). */
  gridMm: z.number().finite().min(1).max(100),
  placements: z.array(RackPlacementSchema).max(24).refine((a) => new Set(a.map((p) => p.id)).size === a.length, 'Duplicate rack part id'),
  channels: z.array(RackChannelSchema).max(16).refine((a) => new Set(a.map((c) => c.id)).size === a.length, 'Duplicate channel id'),
});

export function defaultRack(): z.infer<typeof RackSchema> {
  return {
    enabled: false,
    orientation: 'false_floor',
    widthMm: 1000,
    depthMm: 600,
    thicknessMm: 19.05,
    standoffMm: 50,
    material: 'mdf',
    raisedPanel: { enabled: false, heightMm: 25 },
    acrylicAccent: { enabled: false, ledHex: '#19e0d8' },
    gridMm: 10,
    placements: [],
    channels: [],
  };
}

export const AcrylicWindowSchema = z.object({
  enabled: z.boolean(),
  sheetMm: z.object({ length: pos.max(2000), width: pos.max(2000), thickness: pos.max(50) }),
  /** Ledge the sheet rests on, per side. */
  lipMm: pos.max(150),
});

/** Off by default; the sheet size is a starting value for the form, not a recommendation. */
export function defaultAcrylicWindow(): z.infer<typeof AcrylicWindowSchema> {
  return { enabled: false, sheetMm: { length: 609.6, width: 304.8, thickness: 6.35 }, lipMm: 19.05 };
}

const DimsSchema = z.object({ width: pos.max(5_000), height: pos.max(5_000), depth: pos.max(5_000) });

export const PortSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('sealed') }),
  z.object({ type: z.literal('slot'), widthMm: pos.max(500), tuningHz: pos.max(120) }),
  z.object({ type: z.literal('round'), diameterMm: pos.max(400), count: z.number().int().min(1).max(8), tuningHz: pos.max(120) }),
]);

export const ProjectSchema = z.object({
  version: z.literal(1),
  name: z.string().min(1).max(120),
  vehicle: z.object({
    label: z.string().max(120),
    /** 3D Garage vehicle preset (Sprint 3A). Presets are visual shells; they never supply measurements. */
    presetId: z.string().max(60).default('ford-expedition-max-2018'),
    /** Database vehicle record (Year/Make/Model/Trim selector), when chosen from the cloud catalog. */
    vehicleId: z.string().uuid().nullable().default(null),
    cargoMm: z.object({ width: nullableLen, height: nullableLen, depth: nullableLen }),
    // The UI can only assert these two. Verified tiers come from the catalog.
    verification: z.enum(['estimated', 'user_measured']),
    hasBatteryMonitorSensor: z.boolean(),
    // Verified ground data only comes from the catalog; the UI can say "inspected", nothing more.
    groundPoint: z.enum(['unverified', 'user_inspected']).default('unverified'),
  }),
  enclosure: z.object({
    externalMm: DimsSchema,
    materialMm: pos.max(60),
    doubleBaffle: z.boolean(),
    subs: z.object({
      count: z.number().int().min(1).max(8),
      displacementL: nonneg.max(50),
      mountDepthMm: pos.max(800),
      cutoutDiaMm: pos.max(800),
    }),
    port: PortSchema,
    bracingL: nonneg.max(50),
    /** Acrylic top window (rabbet pocket + viewing opening). Older builds load with it off. */
    acrylicWindow: AcrylicWindowSchema.default(defaultAcrylicWindow),
  }),
  sub: z.object({
    coils: z.union([z.literal(1), z.literal(2), z.literal(4)]),
    ohmsPerCoil: pos.max(16),
    rmsWatts: pos.max(20_000),
    wiringKey: z.string().max(40),
    componentId: z.string().max(80).nullable().default(null),
  }),
  electrical: z.object({
    amps: z.array(AmpEntrySchema).max(12),
    alternator: z.object({ ratedAmps: pos.max(1_000), idleAmps: pos.max(1_000).nullable(), componentId: z.string().max(80).nullable().default(null) }),
    batteries: z.array(BatteryEntrySchema).max(12),
    baseLoadAmps: nonneg.max(300),
    profile: z.enum(['daily_music', 'spirited', 'full_tilt']),
    rpm: z.enum(['idle', 'cruise']),
    powerRunFt: pos.max(60),
    groundRunFt: pos.max(20),
    material: z.enum(['OFC', 'CCA']),
    wireProfile: z.enum(['car_audio_standard', 'advanced']).default('car_audio_standard'),
    negativeRouting: z.enum(['not_specified', 'through_sensor', 'bypass_sensor']).default('not_specified'),
    groundAwg: z.union([z.literal('match'), AwgSchema]).default('match'),
  }),
  /** Catalog parts in this build (Sprint 2B). Engine inputs are filled from them where verified data exists. */
  components: z.array(SelectedComponentSchema).max(40).default([]),
  /** Sprint 3B amplifier rack. Older builds load with a disabled default rack. */
  rack: RackSchema.default(defaultRack),
  /** Sprint 3C purchasing: budget and per-line status keyed by BOM line key. */
  purchasing: z
    .object({
      budgetUsd: z.number().finite().nonnegative().max(1_000_000).nullable(),
      status: z.record(z.string().max(96), z.enum(['needed', 'ordered', 'have'])).refine((r) => Object.keys(r).length <= 300, 'Too many purchase entries'),
    })
    .default({ budgetUsd: null, status: {} }),
  brandPreferences: BrandPreferencesSchema,
  engineeringTargets: EngineeringTargetsSchema,
  display: z.object({ unit: z.enum(['in', 'mm']) }),
});

export type Project = z.infer<typeof ProjectSchema>;
export type AmpEntry = z.infer<typeof AmpEntrySchema>;
export type BatteryEntry = z.infer<typeof BatteryEntrySchema>;
export type Rack = z.infer<typeof RackSchema>;
export type RackPlacement = z.infer<typeof RackPlacementSchema>;
export type RackChannel = z.infer<typeof RackChannelSchema>;

export function parseProject(data: unknown): { ok: true; project: Project } | { ok: false; error: string } {
  const r = ProjectSchema.safeParse(data);
  if (r.success) return { ok: true, project: r.data };
  const first = r.error.issues[0];
  return { ok: false, error: first ? `${first.path.join('.')}: ${first.message}` : 'Invalid project file' };
}
