/**
 * units.ts — the AA-202 unit contract.
 *
 *  - Lengths / geometry: millimetres (mm), 1:1 scale.
 *  - Volumes: litres (L). ft³ is display-only.
 *  - Wire runs: feet (US installer convention), always suffixed `Ft`.
 *  - Electrical: amps, volts, watts, ohms.
 *  - Scene axes: Y-up, vehicle forward = −Z. Three.js scene units = metres.
 *
 * Every field that is not millimetres or litres carries a unit suffix.
 */

export const MM_PER_IN = 25.4;
export const L_PER_FT3 = 28.316846592;
export const MM3_PER_L = 1_000_000;

export const inToMm = (inches: number) => inches * MM_PER_IN;
export const mmToIn = (mm: number) => mm / MM_PER_IN;
export const ft3ToL = (ft3: number) => ft3 * L_PER_FT3;
export const lToFt3 = (l: number) => l / L_PER_FT3;
export const mmToSceneM = (mm: number) => mm / 1000;

export type LengthUnit = 'in' | 'mm';

/** Format a millimetre value for display in the user's chosen unit. */
export function formatLength(mm: number, unit: LengthUnit, digits = unit === 'in' ? 2 : 0): string {
  return unit === 'in' ? `${mmToIn(mm).toFixed(digits)}"` : `${mm.toFixed(digits)} mm`;
}

/** Parse a user-entered value in the display unit back to millimetres. */
export function toMm(value: number, unit: LengthUnit): number {
  return unit === 'in' ? inToMm(value) : value;
}

export function fromMm(mm: number, unit: LengthUnit): number {
  return unit === 'in' ? mmToIn(mm) : mm;
}

/** Standard 3/4" MDF nominal; always prefer the measured sheet thickness. */
export const DEFAULT_MDF_MM = 19.05;
