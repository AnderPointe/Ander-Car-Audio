/**
 * Shared engine types. These mirror the Supabase enums in
 * supabase/migrations/0001_init.sql — keep them in sync.
 * Units follow src/engine/units.ts (mm / L unless suffixed).
 */

export type VerificationStatus =
  | 'verified_scan'
  | 'manufacturer_spec'
  | 'user_measured'
  | 'estimated';

export type BatteryChemistry = 'AGM' | 'LiFePO4' | 'LTO' | 'flooded';

export type ConductorMaterial = 'OFC' | 'CCA';

/** Wire gauges supported by the engine, smallest to largest conductor. */
export type Awg = '18' | '16' | '14' | '12' | '10' | '8' | '6' | '4' | '2' | '1' | '1/0' | '2/0' | '3/0' | '4/0';

export type DutyProfile = 'daily_music' | 'spirited' | 'full_tilt';

export type Severity = 'info' | 'warning' | 'critical';

export interface EngineWarning {
  code: string;
  severity: Severity;
  message: string;
  /** Matches knowledge_articles.trigger_tags for context-aware guides. */
  tags: string[];
}

/** Box dimensions in millimetres. X = width, Y = height, Z = depth. */
export interface Dims {
  width: number;
  height: number;
  depth: number;
}
