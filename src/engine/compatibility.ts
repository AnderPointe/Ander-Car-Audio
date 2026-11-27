/**
 * compatibility.ts — hard guardrails run BEFORE any AI recommendation.
 * If anything here is 'critical', the build is not presentable as a
 * recommendation. Units: millimetres.
 *
 * Sprint 2 audit fix (AA-201): a cargo envelope with unknown (null)
 * dimensions now returns `fits: null` with an explicit UNKNOWN_FITMENT
 * flag instead of being impossible to represent.
 */
import type { Dims, EngineWarning, VerificationStatus } from './types';

export interface CargoEnvelope {
  width: number | null;
  height: number | null;
  depth: number | null;
  verification: VerificationStatus;
}

export interface FitResult {
  /** null = cannot be determined (vehicle not measured). */
  fits: boolean | null;
  rotated: boolean;
  /** Remaining room per axis (negative = interference); null if unknown. */
  clearance: Dims | null;
  warnings: EngineWarning[];
}

export function isEnvelopeKnown(e: CargoEnvelope): e is CargoEnvelope & Dims {
  return [e.width, e.height, e.depth].every((v) => typeof v === 'number' && v > 0);
}

/**
 * Axis-aligned fit of an object inside the cargo envelope with a margin
 * on every axis. Optionally tries a 90° rotation about vertical (Y).
 */
export function checkFit(object: Dims, envelope: CargoEnvelope, marginMm = 12.7, allowRotate = true): FitResult {
  if (!isEnvelopeKnown(envelope)) {
    return {
      fits: null,
      rotated: false,
      clearance: null,
      warnings: [
        {
          code: 'UNKNOWN_FITMENT',
          severity: 'warning',
          message: 'Cargo area has not been measured. Fitment cannot be checked until width, height and depth are entered.',
          tags: ['fitment', 'verification'],
        },
      ],
    };
  }

  const tryFit = (o: Dims): Dims => ({
    width: envelope.width - o.width - marginMm,
    height: envelope.height - o.height - marginMm,
    depth: envelope.depth - o.depth - marginMm,
  });
  const ok = (c: Dims) => c.width >= 0 && c.height >= 0 && c.depth >= 0;

  let clearance = tryFit(object);
  let fits = ok(clearance);
  let rotated = false;
  const warnings: EngineWarning[] = [];

  if (!fits && allowRotate) {
    const r = tryFit({ width: object.depth, height: object.height, depth: object.width });
    if (ok(r)) {
      clearance = r;
      fits = true;
      rotated = true;
      warnings.push({ code: 'FIT_ROTATED', severity: 'info', message: 'Fits only when rotated 90° (firing sideways).', tags: ['fitment'] });
    }
  }

  if (!fits) {
    warnings.push({
      code: 'NO_FIT',
      severity: 'critical',
      message: 'Enclosure does not fit the cargo envelope with the required margin.',
      tags: ['fitment'],
    });
  }

  if (envelope.verification !== 'verified_scan' && envelope.verification !== 'manufacturer_spec') {
    warnings.push({
      code: 'UNVERIFIED_DIMENSIONS',
      severity: 'warning',
      message: `Vehicle dimensions are "${envelope.verification}". Measure the vehicle before cutting wood.`,
      tags: ['fitment', 'verification'],
    });
  }

  return { fits, rotated, clearance, warnings };
}

export interface BudgetLine {
  label: string;
  price: number;
}

export function checkBudget(lines: BudgetLine[], target: number): { total: number; remaining: number; warnings: EngineWarning[] } {
  const total = lines.reduce((s, l) => s + l.price, 0);
  const remaining = target - total;
  const warnings: EngineWarning[] =
    remaining < 0
      ? [{ code: 'OVER_BUDGET', severity: 'warning', message: `Over budget by $${Math.abs(remaining).toFixed(0)}.`, tags: ['budget'] }]
      : [];
  return { total, remaining, warnings };
}

export interface LoadCheckInput {
  finalOhms: number;
  ampMinStableOhms: number;
}

export function checkAmpLoad({ finalOhms, ampMinStableOhms }: LoadCheckInput): EngineWarning[] {
  if (finalOhms + 1e-9 < ampMinStableOhms) {
    return [
      {
        code: 'IMPEDANCE_TOO_LOW',
        severity: 'critical',
        message: `Final load ${finalOhms} Ω is below the amplifier's ${ampMinStableOhms} Ω minimum. Rewire the coils or change the amp.`,
        tags: ['impedance', 'amp_protection'],
      },
    ];
  }
  return [];
}

/** True if no warning in the list is critical. */
export function isBuildable(warnings: EngineWarning[]): boolean {
  return !warnings.some((w) => w.severity === 'critical');
}

/** De-duplicated knowledge-base tags to fetch guides for. */
export function guideTags(warnings: EngineWarning[]): string[] {
  return [...new Set(warnings.flatMap((w) => w.tags))].sort();
}
