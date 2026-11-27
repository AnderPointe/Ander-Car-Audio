/**
 * impedance.ts — voice coil wiring, final load, amp power at load,
 * and RMS matching between amplifier and subwoofers.
 */
import type { EngineWarning } from './types';

export type CoilCount = 1 | 2 | 4; // SVC, DVC, QVC
export type Topology = 'series' | 'parallel' | 'series_parallel';

export interface SubSpec {
  coils: CoilCount;
  /** Impedance of EACH coil, e.g. 2 for a "D2". */
  ohmsPerCoil: number;
  rmsWatts: number;
}

/** Combine n equal impedances. series_parallel uses groups of `groupSize` in series, groups in parallel. */
export function combine(ohms: number, n: number, topology: Topology, groupSize?: number): number {
  if (n < 1 || !Number.isInteger(n)) throw new RangeError('n must be a positive integer');
  if (ohms <= 0) throw new RangeError('ohms must be > 0');
  if (n === 1) return ohms;
  switch (topology) {
    case 'series':
      return ohms * n;
    case 'parallel':
      return ohms / n;
    case 'series_parallel': {
      const k = groupSize ?? 2;
      if (n % k !== 0 || k === 1 || k === n) {
        throw new RangeError(`series_parallel needs n (${n}) divisible into groups of ${k}`);
      }
      return (ohms * k) / (n / k);
    }
  }
}

export interface WiringOption {
  coilWiring: Topology;
  subWiring: Topology;
  ohmsPerSub: number;
  finalOhms: number;
}

/** Every distinct way to wire `subCount` identical subs, with the final load. */
export function wiringOptions(sub: SubSpec, subCount: number): WiringOption[] {
  const coilTopologies: Topology[] =
    sub.coils === 1 ? ['series'] : sub.coils === 4 ? ['series', 'parallel', 'series_parallel'] : ['series', 'parallel'];
  const subTopologies: Topology[] =
    subCount === 1
      ? ['parallel']
      : subCount >= 4 && subCount % 2 === 0
        ? ['series', 'parallel', 'series_parallel']
        : ['series', 'parallel'];

  const out: WiringOption[] = [];
  const seen = new Set<string>();
  for (const cw of coilTopologies) {
    const ohmsPerSub = combine(sub.ohmsPerCoil, sub.coils, cw);
    for (const sw of subTopologies) {
      const finalOhms = round(combine(ohmsPerSub, subCount, sw), 4);
      const key = `${cw}|${sw}|${finalOhms}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ coilWiring: cw, subWiring: sw, ohmsPerSub, finalOhms });
    }
  }
  return out.sort((a, b) => a.finalOhms - b.finalOhms);
}

/** Amp RMS ratings keyed by load in ohms, e.g. { 1: 3000, 2: 1800, 4: 1000 }. */
export type AmpRatings = Record<number, number>;

export interface AmpSpec {
  ratings: AmpRatings;
  /** Lowest load the manufacturer rates as stable. */
  minStableOhms: number;
}

/**
 * Estimated amp output at a load. Exact rating if listed; between listed
 * points interpolate linearly on 1/R (power scales ~ with conductance);
 * above the highest listed load, scale power by R_max / R.
 * Returns null below the amp's minimum stable impedance.
 */
export function ampPowerAt(amp: AmpSpec, ohms: number): number | null {
  if (ohms < amp.minStableOhms - 1e-9) return null;
  const points = Object.entries(amp.ratings)
    .map(([r, w]) => ({ r: Number(r), w }))
    .sort((a, b) => a.r - b.r);
  if (!points.length) throw new Error('amp has no ratings');

  const exact = points.find((p) => Math.abs(p.r - ohms) < 1e-9);
  if (exact) return exact.w;

  const last = points[points.length - 1]!;
  if (ohms > last.r) return (last.w * last.r) / ohms;

  // Stable but below the lowest rated load: never extrapolate upward —
  // supply current limits cap real output. Report the lowest rating.
  const first = points[0]!;
  if (ohms < first.r) return first.w;

  for (let i = 0; i < points.length - 1; i++) {
    const lo = points[i]!;
    const hi = points[i + 1]!;
    if (ohms > lo.r && ohms < hi.r) {
      const t = (1 / ohms - 1 / hi.r) / (1 / lo.r - 1 / hi.r);
      return hi.w + t * (lo.w - hi.w);
    }
  }
  return null;
}

export interface MatchResult {
  option: WiringOption;
  ampWatts: number;
  wattsPerSub: number;
  /** wattsPerSub / sub RMS. 0.75–1.5 is the healthy band. */
  ratio: number;
  warnings: EngineWarning[];
}

/** Rank every wiring option for this amp + subs. Unsafe loads are excluded. */
export function matchAmpToSubs(amp: AmpSpec, sub: SubSpec, subCount: number): MatchResult[] {
  const results: MatchResult[] = [];
  for (const option of wiringOptions(sub, subCount)) {
    const ampWatts = ampPowerAt(amp, option.finalOhms);
    if (ampWatts === null) continue;
    const wattsPerSub = ampWatts / subCount;
    const ratio = wattsPerSub / sub.rmsWatts;
    const warnings: EngineWarning[] = [];
    if (ratio > 1.5) {
      warnings.push({
        code: 'SUB_OVERPOWERED',
        severity: 'warning',
        message: `Each sub sees ~${Math.round(wattsPerSub)} W against a ${sub.rmsWatts} W rating (${ratio.toFixed(2)}×). Gain must be set carefully.`,
        tags: ['rms_matching', 'gain_setting'],
      });
    } else if (ratio < 0.5) {
      warnings.push({
        code: 'SUB_UNDERPOWERED',
        severity: 'info',
        message: `Each sub only sees ~${Math.round(wattsPerSub)} W (${ratio.toFixed(2)}× rated). Output will be well below potential.`,
        tags: ['rms_matching'],
      });
    }
    results.push({ option, ampWatts, wattsPerSub, ratio, warnings });
  }
  // Prefer ratios closest to 1.0, then higher output.
  return results.sort((a, b) => Math.abs(1 - a.ratio) - Math.abs(1 - b.ratio) || b.ampWatts - a.ampWatts);
}

function round(n: number, places: number): number {
  const f = 10 ** places;
  return Math.round(n * f) / f;
}
