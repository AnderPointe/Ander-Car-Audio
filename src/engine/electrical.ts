/**
 * electrical.ts — current draw, alternator deficit, battery reserve,
 * voltage drop, wire sizing, fuse sizing and Big 3 recommendations.
 *
 * Pure functions, no I/O. All values are planning estimates, not
 * certified electrical specs — the UI must present them that way.
 */
import type {
  Awg,
  BatteryChemistry,
  ConductorMaterial,
  DutyProfile,
  EngineWarning,
} from './types';

// ---------------------------------------------------------------------------
// Reference tables
// ---------------------------------------------------------------------------

/** All gauges the engine can analyse, smallest conductor first. (3 AWG is omitted: not in the cited table.) */
export const AWG_ORDER: Awg[] = ['18', '16', '14', '12', '10', '8', '6', '4', '2', '1', '1/0', '2/0', '3/0', '4/0'];

/** Copper resistance, ohms per foot at 20 °C (standard AWG tables). */
export const OFC_OHMS_PER_FT: Record<Awg, number> = {
  '18': 0.006385, '16': 0.004016, '14': 0.002525, '12': 0.001588, '10': 0.000999,
  '8': 0.000628, '6': 0.000395, '4': 0.000249, '2': 0.000156, '1': 0.000124,
  '1/0': 0.0000983, '2/0': 0.0000779, '3/0': 0.0000618, '4/0': 0.000049,
};

/** Nominal conductor cross-section, mm² (ranks candidates by copper used). */
export const AWG_AREA_MM2: Record<Awg, number> = {
  '18': 0.823, '16': 1.31, '14': 2.08, '12': 3.31, '10': 5.26, '8': 8.37, '6': 13.3,
  '4': 21.2, '2': 33.6, '1': 42.4, '1/0': 53.5, '2/0': 67.4, '3/0': 85.0, '4/0': 107.2,
};

/** CCA conducts roughly 60–65% as well as copper. */
export const CCA_RESISTANCE_FACTOR = 1.55;
export const CCA_AMPACITY_FACTOR = 0.7;

/**
 * Allowable amperage, 105 °C-rated insulation, outside engine spaces:
 * 33 CFR 183.425 Table 5 / ABYC E-11, as reprinted in the Ancor 2024
 * catalog appendix. The closest published standard for low-voltage DC
 * vehicle wiring. Assumes 105 °C-rated jacket.
 */
export const ABYC_105C_AMPACITY: Record<Awg, number> = {
  '18': 20, '16': 25, '14': 35, '12': 45, '10': 60, '8': 80, '6': 120,
  '4': 160, '2': 210, '1': 245, '1/0': 285, '2/0': 330, '3/0': 385, '4/0': 445,
};
/** Engine-space correction for 105 °C conductors (same source). */
export const ENGINE_SPACE_FACTOR = 0.85;

/**
 * Sprint 1 planning limits. Kept as an upper cap so adopting the cited
 * table never loosens a limit the engine already enforced.
 */
export const PLANNING_CAP: Partial<Record<Awg, number>> = { '8': 50, '4': 120, '2': 180, '1/0': 250, '2/0': 300 };

export const AMPACITY_SOURCE =
  '33 CFR 183.425 Table 5 / ABYC E-11, 105 °C insulation (Ancor 2024 catalog appendix); engine-space ×0.85; capped by Sprint 1 planning limits.';

/** Where the run is installed. A run that passes through the engine bay is rated as engine_bay. */
export type InstallCondition = 'engine_bay' | 'cabin';

/** Which conductor choices the recommender may return. Safety limits are identical in both. */
export type WireProfile = 'car_audio_standard' | 'advanced';

export interface WireOption {
  awg: Awg;
  runs: number;
}

/** Car Audio Standard: the gauges installers stock, in preference order. */
export const STANDARD_OPTIONS: WireOption[] = [
  { awg: '8', runs: 1 }, { awg: '4', runs: 1 }, { awg: '1/0', runs: 1 }, { awg: '2/0', runs: 1 }, { awg: '1/0', runs: 2 },
];

/** Parallel conductors only at 1/0 and larger (NEC 310.10(G) practice): small paralleled wires don't share current reliably. */
export const MIN_PARALLEL_AWG: Awg = '1/0';

/** Advanced Engineering: every gauge, 1–3 parallel conductors (≥ 1/0 when paralleled), ranked by copper used. */
export const ADVANCED_OPTIONS: WireOption[] = [1, 2, 3]
  .flatMap((runs) => AWG_ORDER.map((awg) => ({ awg, runs })))
  .filter((o) => o.runs === 1 || AWG_AREA_MM2[o.awg] >= AWG_AREA_MM2[MIN_PARALLEL_AWG])
  .sort((a, b) => AWG_AREA_MM2[a.awg] * a.runs - AWG_AREA_MM2[b.awg] * b.runs || a.runs - b.runs);

/** Common ANL / MIDI / MEGA fuse ratings. */
export const STANDARD_FUSES = [
  30, 40, 50, 60, 80, 100, 125, 150, 175, 200, 225, 250, 300, 350, 400, 500,
] as const;

/**
 * Average power as a fraction of rated RMS. Music has a high crest factor,
 * so "daily" listening averages ~1/8 of rated power; "full tilt" models
 * a sustained burp / test tone at rated power.
 */
export const DUTY_FACTOR: Record<DutyProfile, number> = {
  daily_music: 0.125,
  spirited: 0.33,
  full_tilt: 1.0,
};

/** Fraction of nameplate Ah that can be drawn without damaging the battery. */
export const USABLE_FRACTION: Record<BatteryChemistry, number> = {
  flooded: 0.5,
  AGM: 0.5,
  LiFePO4: 0.9,
  LTO: 0.9,
};

/** Rough loaded terminal voltage when the battery bank carries the deficit. */
export const LOADED_BATTERY_VOLTS: Record<BatteryChemistry, number> = {
  flooded: 12.1,
  AGM: 12.3,
  LiFePO4: 13.1,
  LTO: 13.6,
};

export const CHARGING_VOLTS = 14.2;
export const NOMINAL_VOLTS = 13.8;

// ---------------------------------------------------------------------------
// Amplifier draw
// ---------------------------------------------------------------------------

export interface AmpLoad {
  rmsWatts: number;
  /** Class D mono ~0.80–0.90, class AB ~0.50–0.60. Default 0.8. */
  efficiency?: number;
}

/** Current (A) one amplifier pulls at a given duty profile. */
export function ampCurrentDraw(
  amp: AmpLoad,
  profile: DutyProfile,
  volts: number = NOMINAL_VOLTS,
): number {
  if (amp.rmsWatts < 0) throw new RangeError('rmsWatts must be >= 0');
  const eff = amp.efficiency ?? 0.8;
  if (eff <= 0 || eff > 1) throw new RangeError('efficiency must be in (0, 1]');
  return (amp.rmsWatts * DUTY_FACTOR[profile]) / (eff * volts);
}

export function totalAmpDraw(
  amps: AmpLoad[],
  profile: DutyProfile,
  volts: number = NOMINAL_VOLTS,
): number {
  return amps.reduce((sum, a) => sum + ampCurrentDraw(a, profile, volts), 0);
}

// ---------------------------------------------------------------------------
// Alternator & battery bank
// ---------------------------------------------------------------------------

export interface Alternator {
  ratedAmps: number;
  /** Output at hot idle. If omitted, stock-alt default of 55% of rated. */
  idleAmps?: number;
  /** Heat derate applied to both idle and max output. Default 0.9. */
  hotDerate?: number;
}

export type RpmState = 'idle' | 'cruise';

export function alternatorOutput(alt: Alternator, rpm: RpmState): number {
  const derate = alt.hotDerate ?? 0.9;
  const base = rpm === 'idle' ? (alt.idleAmps ?? alt.ratedAmps * 0.55) : alt.ratedAmps;
  return base * derate;
}

export interface Battery {
  chemistry: BatteryChemistry;
  ampHours: number;
}

export interface BankSummary {
  totalAh: number;
  usableAh: number;
  chemistries: BatteryChemistry[];
  warnings: EngineWarning[];
}

export function summarizeBank(batteries: Battery[]): BankSummary {
  const warnings: EngineWarning[] = [];
  const chemistries = [...new Set(batteries.map((b) => b.chemistry))];
  const totalAh = batteries.reduce((s, b) => s + b.ampHours, 0);
  const usableAh = batteries.reduce(
    (s, b) => s + b.ampHours * USABLE_FRACTION[b.chemistry],
    0,
  );

  const hasLithium = chemistries.some((c) => c === 'LiFePO4' || c === 'LTO');
  const hasLeadAcid = chemistries.some((c) => c === 'AGM' || c === 'flooded');
  if (hasLithium && hasLeadAcid) {
    warnings.push({
      code: 'MIXED_CHEMISTRY',
      severity: 'warning',
      message:
        'Lithium and lead-acid batteries in parallel have different resting and charging voltages. ' +
        'Use an isolator / DC-DC charger or keep the bank a single chemistry.',
      tags: ['battery_bank', 'mixed_chemistry'],
    });
  }
  return { totalAh, usableAh, chemistries, warnings };
}

export interface SystemInput {
  amps: AmpLoad[];
  profile: DutyProfile;
  rpm: RpmState;
  alternator: Alternator;
  batteries: Battery[];
  /** Vehicle's own electrical load (lights, fans, ECUs, HVAC). Default 60 A. */
  vehicleBaseLoadAmps?: number;
}

export interface SystemSummary {
  audioDrawAmps: number;
  totalDemandAmps: number;
  alternatorAmps: number;
  /** Positive = battery bank is being drained. */
  deficitAmps: number;
  /** Minutes until usable capacity is gone at this deficit; null if no deficit. */
  reserveMinutes: number | null;
  /** Estimated voltage at the source (before wire losses). */
  sourceVolts: number;
  bank: BankSummary;
  warnings: EngineWarning[];
}

export function analyzeSystem(input: SystemInput): SystemSummary {
  const base = input.vehicleBaseLoadAmps ?? 60;
  const audioDrawAmps = totalAmpDraw(input.amps, input.profile);
  const totalDemandAmps = audioDrawAmps + base;
  const alternatorAmps = alternatorOutput(input.alternator, input.rpm);
  const deficitAmps = totalDemandAmps - alternatorAmps;
  const bank = summarizeBank(input.batteries);
  const warnings: EngineWarning[] = [...bank.warnings];

  let reserveMinutes: number | null = null;
  let sourceVolts = CHARGING_VOLTS;

  if (deficitAmps > 0) {
    reserveMinutes = bank.usableAh > 0 ? (bank.usableAh / deficitAmps) * 60 : 0;
    // Weakest chemistry in the bank dictates the sag.
    sourceVolts = bank.chemistries.length
      ? Math.min(...bank.chemistries.map((c) => LOADED_BATTERY_VOLTS[c]))
      : 11.5;

    const severity = input.profile === 'daily_music' ? 'critical' : 'warning';
    warnings.push({
      code: 'ELECTRICAL_DEFICIT',
      severity,
      message:
        `Demand exceeds alternator output by ${deficitAmps.toFixed(0)} A at ${input.rpm}. ` +
        (input.profile === 'daily_music'
          ? 'The system will drain the battery during normal listening — upgrade the alternator.'
          : 'The battery bank covers the gap for short bursts; recharge time grows with every session.'),
      tags: ['electrical_deficit', 'alternator', 'battery_bank'],
    });
  }

  return {
    audioDrawAmps,
    totalDemandAmps,
    alternatorAmps,
    deficitAmps,
    reserveMinutes,
    sourceVolts,
    bank,
    warnings,
  };
}

// ---------------------------------------------------------------------------
// Wire & fuse sizing
// ---------------------------------------------------------------------------

export function wireResistance(awg: Awg, lengthFt: number, material: ConductorMaterial = 'OFC'): number {
  if (lengthFt < 0) throw new RangeError('lengthFt must be >= 0');
  const r = OFC_OHMS_PER_FT[awg] * lengthFt;
  return material === 'CCA' ? r * CCA_RESISTANCE_FACTOR : r;
}

/** Allowable continuous current for ONE conductor. Defaults to the worst case (engine bay). */
export function wireAmpacity(awg: Awg, material: ConductorMaterial = 'OFC', condition: InstallCondition = 'engine_bay'): number {
  let a = ABYC_105C_AMPACITY[awg] * (condition === 'engine_bay' ? ENGINE_SPACE_FACTOR : 1);
  const cap = PLANNING_CAP[awg];
  if (cap !== undefined) a = Math.min(a, cap);
  return material === 'CCA' ? a * CCA_AMPACITY_FACTOR : a;
}

export interface RunInput {
  currentAmps: number;
  /** Power-wire length. */
  powerLengthFt: number;
  /** Ground-wire length (usually short). */
  groundLengthFt: number;
  awg: Awg;
  material?: ConductorMaterial;
  /** Ground typically matches power gauge; override if different. */
  groundAwg?: Awg;
}

/** Round-trip voltage drop across power + ground wire (single conductor each). */
export function voltageDrop(run: RunInput): number {
  const mat = run.material ?? 'OFC';
  const r =
    wireResistance(run.awg, run.powerLengthFt, mat) +
    wireResistance(run.groundAwg ?? run.awg, run.groundLengthFt, mat);
  return run.currentAmps * r;
}

export interface WireRecommendation {
  awg: Awg | null;
  /** Parallel conductors of `awg`. */
  runs: number;
  dropVolts: number | null;
  ampacity: number | null;
  /** True when the profile's own options were all unsafe and a wider choice was required. */
  outsideProfile: boolean;
  warnings: EngineWarning[];
}

export interface WireOptions {
  profile?: WireProfile;
  condition?: InstallCondition;
  /** Largest gauge the equipment terminal accepts. */
  terminalMaxAwg?: Awg;
}

/**
 * Picks a conductor in this priority order:
 *   1. safety — ampacity for the installation condition,
 *   2. voltage drop within budget (default 0.5 V round trip),
 *   3. terminal compatibility,
 *   4. the profile's preference (stocked gauges, or least copper).
 * If no option in the chosen profile is safe, it widens to the full
 * Advanced set rather than returning an undersized wire.
 */
export function recommendWire(
  currentAmps: number,
  powerLengthFt: number,
  groundLengthFt: number,
  material: ConductorMaterial = 'OFC',
  maxDropVolts = 0.5,
  opts: WireOptions = {},
): WireRecommendation {
  const profile = opts.profile ?? 'car_audio_standard';
  const condition = opts.condition ?? 'engine_bay';
  const safe = (o: WireOption) =>
    wireAmpacity(o.awg, material, condition) * o.runs >= currentAmps &&
    voltageDrop({ currentAmps, powerLengthFt, groundLengthFt, awg: o.awg, material }) / o.runs <= maxDropVolts;
  const fits = (o: WireOption) => !opts.terminalMaxAwg || AWG_AREA_MM2[o.awg] <= AWG_AREA_MM2[opts.terminalMaxAwg];

  const pick = (list: WireOption[]) => {
    const ok = list.filter(safe);
    return ok.find(fits) ?? ok[0];
  };

  let chosen = pick(profile === 'advanced' ? ADVANCED_OPTIONS : STANDARD_OPTIONS);
  let outsideProfile = false;
  if (!chosen && profile === 'car_audio_standard') {
    chosen = pick(ADVANCED_OPTIONS);
    outsideProfile = !!chosen;
  }

  if (!chosen) {
    return {
      awg: null, runs: 1, dropVolts: null, ampacity: null, outsideProfile: false,
      warnings: [{
        code: 'WIRE_UNDERSIZED',
        severity: 'critical',
        message: `${currentAmps.toFixed(0)} A exceeds three parallel 4/0 conductors within ${maxDropVolts} V. Split the system across separate feeds or shorten the run.`,
        tags: ['wire_gauge', 'voltage_drop'],
      }],
    };
  }

  const { awg, runs } = chosen;
  const warnings: EngineWarning[] = [];
  if (material === 'CCA') {
    warnings.push({ code: 'CCA_WIRE', severity: 'info', message: 'CCA needs roughly one gauge larger than OFC for the same current.', tags: ['wire_gauge', 'cca'] });
  }
  if (runs > 1) {
    warnings.push({
      code: 'PARALLEL_RUNS',
      severity: 'info',
      message: `${currentAmps.toFixed(0)} A needs ${runs} parallel ${awg} AWG runs (power and ground), each fused at the source.`,
      tags: ['wire_gauge', 'parallel_runs'],
    });
  }
  if (outsideProfile) {
    warnings.push({
      code: 'OUTSIDE_PROFILE',
      severity: 'info',
      message: `No Car Audio Standard option is safe for ${currentAmps.toFixed(0)} A here, so the engine chose ${runs > 1 ? `${runs}× ` : ''}${awg} AWG from the full range.`,
      tags: ['wire_gauge', 'wire_profile'],
    });
  }
  if (!fits(chosen)) {
    warnings.push({
      code: 'TERMINAL_MISMATCH',
      severity: 'warning',
      message: `${awg} AWG is larger than the terminal's ${opts.terminalMaxAwg} AWG maximum. Use a fused distribution block or a rated reducer — never strip strands to fit.`,
      tags: ['wire_gauge', 'terminals'],
    });
  }
  return {
    awg,
    runs,
    dropVolts: voltageDrop({ currentAmps, powerLengthFt, groundLengthFt, awg, material }) / runs,
    ampacity: wireAmpacity(awg, material, condition) * runs,
    outsideProfile,
    warnings,
  };
}

export interface FuseRecommendation {
  fuseAmps: number | null;
  warnings: EngineWarning[];
}

/**
 * A fuse protects the WIRE. It must be at or below wire ampacity and
 * above the expected peak draw so it doesn't nuisance-blow.
 */
export function recommendFuse(
  peakDrawAmps: number,
  awg: Awg,
  material: ConductorMaterial = 'OFC',
  runs = 1,
  condition: InstallCondition = 'engine_bay',
): FuseRecommendation {
  // With parallel runs each conductor gets its own fuse; size per run.
  const perRun = peakDrawAmps / runs;
  const limit = wireAmpacity(awg, material, condition);
  const fuse = STANDARD_FUSES.find((f) => f >= perRun && f <= limit);
  if (fuse !== undefined) return { fuseAmps: fuse, warnings: [] };

  const largestSafe = [...STANDARD_FUSES].reverse().find((f) => f <= limit) ?? null;
  return {
    fuseAmps: largestSafe,
    warnings: [
      {
        code: 'FUSE_WIRE_MISMATCH',
        severity: 'critical',
        message:
          `Peak draw per run (${perRun.toFixed(0)} A) exceeds what ${awg} AWG ${material} can safely be fused at (${limit.toFixed(0)} A). ` +
          'Increase the wire gauge before increasing the fuse.',
        tags: ['fuse_sizing', 'wire_gauge'],
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Grounding
// ---------------------------------------------------------------------------

/** How the user has confirmed the chassis ground location. Verified bolt data only comes from the catalog. */
export type GroundPointStatus = 'unverified' | 'user_inspected';

export interface GroundingInput {
  currentAmps: number;
  power: WireOption;
  ground: WireOption;
  material?: ConductorMaterial;
  condition?: InstallCondition;
  groundPoint: GroundPointStatus;
}

export function checkGrounding(g: GroundingInput): EngineWarning[] {
  const material = g.material ?? 'OFC';
  const condition = g.condition ?? 'cabin';
  const out: EngineWarning[] = [];
  const groundCap = wireAmpacity(g.ground.awg, material, condition) * g.ground.runs;
  if (groundCap < g.currentAmps) {
    out.push({
      code: 'GROUND_UNDERSIZED',
      severity: 'critical',
      message: `Ground conductor (${g.ground.runs > 1 ? `${g.ground.runs}× ` : ''}${g.ground.awg} AWG, ${groundCap.toFixed(0)} A) can't carry the ${g.currentAmps.toFixed(0)} A return current.`,
      tags: ['grounding', 'wire_gauge'],
    });
  } else if (AWG_AREA_MM2[g.ground.awg] * g.ground.runs < AWG_AREA_MM2[g.power.awg] * g.power.runs) {
    out.push({
      code: 'GROUND_SMALLER_THAN_POWER',
      severity: 'warning',
      message: 'Ground conductor is smaller than the power conductor. Match the ground to the power wire.',
      tags: ['grounding', 'wire_gauge'],
    });
  }
  if (g.groundPoint === 'unverified') {
    out.push({
      code: 'GROUND_UNVERIFIED',
      severity: 'warning',
      message: 'Ground location is unverified. Confirm bare structural metal, bolt size and clearance from fuel lines, airbags and harnesses before drilling.',
      tags: ['grounding', 'ground_point', 'verification'],
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Big 3
// ---------------------------------------------------------------------------

/** How the battery-negative upgrade is routed relative to Ford's battery-monitoring sensor. */
export type SensorRouting = 'not_specified' | 'through_sensor' | 'bypass_sensor';

export interface Big3Input {
  alternatorRatedAmps: number;
  /** Ford's battery-monitoring / Regulated Voltage Control system. */
  hasBatteryMonitorSensor: boolean;
  material?: ConductorMaterial;
  negativeRouting?: SensorRouting;
  profile?: WireProfile;
}

export interface Big3Run {
  id: 'alt_to_battery_pos' | 'battery_neg_to_chassis' | 'engine_to_chassis';
  label: string;
  awg: Awg | null;
}

export interface Big3Plan {
  runs: Big3Run[];
  /** Fuse for the alternator-to-battery run, sized to the wire. */
  altRunFuseAmps: number | null;
  warnings: EngineWarning[];
}

/**
 * Ford battery-sensor matrix (Sprint 2B §3):
 *   sensor present, routing not specified → WARNING advisory (export permitted)
 *   sensor present, routed through sensor → INFO, valid subject to other checks
 *   sensor present, routing bypasses it   → CRITICAL, blocks export
 */
export function planBig3(input: Big3Input): Big3Plan {
  const material = input.material ?? 'OFC';
  const singles = (input.profile === 'advanced' ? AWG_ORDER : STANDARD_OPTIONS.filter((o) => o.runs === 1).map((o) => o.awg));
  // Big 3 runs live in the engine bay.
  const awg = singles.find((g) => wireAmpacity(g, material, 'engine_bay') >= input.alternatorRatedAmps) ?? null;
  const warnings: EngineWarning[] = [];

  if (!awg) {
    warnings.push({
      code: 'BIG3_PARALLEL_RUNS',
      severity: 'warning',
      message: `A ${input.alternatorRatedAmps} A alternator exceeds any single conductor in this profile — use doubled runs.`,
      tags: ['big_3', 'alternator'],
    });
  }

  if (input.hasBatteryMonitorSensor) {
    const routing = input.negativeRouting ?? 'not_specified';
    if (routing === 'bypass_sensor') {
      warnings.push({
        code: 'BMS_SENSOR_BYPASS',
        severity: 'critical',
        message:
          'The battery-negative upgrade bypasses the battery-monitoring sensor. Current would no longer pass through it, ' +
          'so the charging system would mis-read battery state. Reroute so every ground path goes through the sensor.',
        tags: ['big_3', 'rvc', 'battery_sensor'],
      });
    } else if (routing === 'through_sensor') {
      warnings.push({
        code: 'BMS_SENSOR_OK',
        severity: 'info',
        message: 'Negative upgrade lands on the chassis side of the battery-monitoring sensor.',
        tags: ['big_3', 'battery_sensor'],
      });
    } else {
      warnings.push({
        code: 'BMS_SENSOR_LOOP',
        // An installation rule, not a design failure: it must stay visible
        // but must not block exports the way an invalid design does.
        severity: 'warning',
        message:
          'This vehicle has a battery-monitoring sensor on the negative terminal. All negative-side ' +
          'upgrades must connect on the chassis side of the sensor so every amp still passes through it — ' +
          'bypassing it confuses the charging system.',
        tags: ['big_3', 'rvc', 'battery_sensor'],
      });
    }
  }

  const altRunFuseAmps = awg
    ? ([...STANDARD_FUSES].reverse().find((f) => f <= wireAmpacity(awg, material, 'engine_bay')) ?? null)
    : null;

  return {
    runs: [
      { id: 'alt_to_battery_pos', label: 'Alternator + → Battery + (fused)', awg },
      { id: 'battery_neg_to_chassis', label: 'Battery − → Chassis', awg },
      { id: 'engine_to_chassis', label: 'Engine block → Chassis', awg },
    ],
    altRunFuseAmps,
    warnings,
  };
}
