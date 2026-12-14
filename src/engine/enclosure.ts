/**
 * enclosure.ts — gross/net volume, port tuning (slot or round),
 * port displacement, driver fit and a butt-joint cut list.
 *
 * Units (AA-202): millimetres, litres, Hz. Port length uses the
 * Helmholtz resonator equation with an end correction; treat tuning as a
 * design estimate and confirm with an impedance sweep on the finished box.
 *
 * Sprint 2 audit fixes (AA-201):
 *  - Mounting depth now counts the baffle thickness (the flange sits on
 *    the outer face), which was rejecting valid single/double-baffle boxes.
 *  - Round-port end correction now uses each port's own radius instead of
 *    the radius of the combined area (multi-port boxes were mistuned).
 *  - Degenerate inputs (no net volume) no longer return NaN port lengths.
 */
import type { Dims, EngineWarning } from './types';
import { DEFAULT_MDF_MM, MM3_PER_L, lToFt3, mmToIn } from './units';
import { designWindow, type AcrylicWindowSpec, type WindowResult } from './window';

/** Speed of sound, m/s (~20 °C). */
export const SPEED_OF_SOUND_M_S = 343;
/** Leff(mm) = K · Ap(mm²) / (Fb² · Vb(L)) */
export const HELMHOLTZ_K = SPEED_OF_SOUND_M_S ** 2 / (4 * Math.PI ** 2);

/** End-correction multipliers applied to a port's equivalent radius. */
export const END_CORRECTION = {
  /** One flanged end (baffle) + one free end inside the box. */
  round: 1.463,
  /** Slot port using box walls — the walls extend effective length. Approximate. */
  slot: 2.0,
} as const;

/** Guidance threshold: below ~10 in² per ft³ expect port noise at high output. */
export const MIN_PORT_SQIN_PER_FT3 = 10;

const CLEARANCE_MM = 12.7;
const CUTOUT_SPACING_MM = 25.4;
const PORT_TUBE_WALL_MM = 3.175;

export interface SubInBox {
  count: number;
  displacementL: number;
  mountDepthMm: number;
  cutoutDiaMm: number;
}

export type PortSpec =
  | { type: 'sealed' }
  | { type: 'slot'; widthMm: number; tuningHz: number }
  | { type: 'round'; diameterMm: number; count: number; tuningHz: number };

export interface EnclosureInput {
  externalMm: Dims;
  /** Measured sheet thickness. Default 19.05 mm (3/4"). */
  materialMm?: number;
  doubleBaffle?: boolean;
  subs: SubInBox;
  port: PortSpec;
  bracingL?: number;
  /** Optional acrylic window routed into the top panel. Absent or disabled = plain top. */
  acrylicWindow?: AcrylicWindowSpec;
}

/** Machining on a cut piece, in the piece's own frame (origin at its top-left, mm). */
export type PanelFeature =
  | { kind: 'pocket'; x: number; y: number; w: number; h: number; depthMm: number }
  | { kind: 'through'; x: number; y: number; w: number; h: number }
  | { kind: 'hole'; x: number; y: number; diaMm: number };

export interface CutPiece {
  name: string;
  qty: number;
  widthMm: number;
  heightMm: number;
  features?: PanelFeature[];
}

export interface PortResult {
  type: 'slot' | 'round';
  areaMm2: number;
  effectiveLengthMm: number;
  physicalLengthMm: number;
  displacementL: number;
  /** In² per ft³ — the installer-facing port-area rule of thumb. */
  sqInPerFt3: number;
  tuningHz: number;
  slotWidthMm?: number;
}

export interface EnclosureResult {
  internalMm: Dims;
  baffleThicknessMm: number;
  materialMm: number;
  grossL: number;
  netL: number;
  netPerSubL: number;
  port: PortResult | null;
  cutList: CutPiece[];
  sheetAreaM2: number;
  /** Acrylic top window, when enabled and buildable. */
  window: WindowResult | null;
  warnings: EngineWarning[];
}

export function grossInternal(ext: Dims, t: number, doubleBaffle: boolean): Dims {
  const internal = {
    width: ext.width - 2 * t,
    height: ext.height - 2 * t,
    depth: ext.depth - 2 * t - (doubleBaffle ? t : 0),
  };
  if (internal.width <= 0 || internal.height <= 0 || internal.depth <= 0) {
    throw new RangeError('external dimensions too small for material thickness');
  }
  return internal;
}

export function volumeL(d: Dims): number {
  return (d.width * d.height * d.depth) / MM3_PER_L;
}

/** Effective (acoustic) port length for a given area, tuning and net volume. */
export function portEffectiveLength(areaMm2: number, tuningHz: number, netL: number): number {
  if (areaMm2 <= 0 || tuningHz <= 0 || netL <= 0) throw new RangeError('port inputs must be > 0');
  return (HELMHOLTZ_K * areaMm2) / (tuningHz ** 2 * netL);
}

/** Tuning frequency for a known port — inverse of portEffectiveLength. */
export function tuningFrequency(areaMm2: number, effectiveLengthMm: number, netL: number): number {
  return Math.sqrt((HELMHOLTZ_K * areaMm2) / (effectiveLengthMm * netL));
}

export function designEnclosure(input: EnclosureInput): EnclosureResult {
  const t = input.materialMm ?? DEFAULT_MDF_MM;
  const doubleBaffle = input.doubleBaffle ?? false;
  const baffleThicknessMm = doubleBaffle ? 2 * t : t;
  const internal = grossInternal(input.externalMm, t, doubleBaffle);
  const grossL = volumeL(internal);
  const fixedDeductions = input.subs.count * input.subs.displacementL + (input.bracingL ?? 0);
  const warnings: EngineWarning[] = [];

  let netL = grossL - fixedDeductions;
  let port: PortResult | null = null;
  let portDivider: CutPiece | null = null;
  let baffleWidthForSubs = internal.width;

  if (input.port.type !== 'sealed' && netL > 0) {
    const spec = input.port;
    const area =
      spec.type === 'slot'
        ? spec.widthMm * internal.height
        : spec.count * Math.PI * (spec.diameterMm / 2) ** 2;
    const endCorr =
      spec.type === 'slot'
        ? END_CORRECTION.slot * Math.sqrt(area / Math.PI)
        : END_CORRECTION.round * (spec.diameterMm / 2); // per-port radius

    // Net volume depends on port displacement, which depends on port length.
    let physical = 0;
    let displacement = 0;
    let effective = 0;
    for (let i = 0; i < 100; i++) {
      const trialNet = grossL - fixedDeductions - displacement;
      if (trialNet <= 0) break;
      effective = portEffectiveLength(area, spec.tuningHz, trialNet);
      physical = Math.max(effective - endCorr, 0);
      const next =
        spec.type === 'slot'
          ? ((spec.widthMm + t) * internal.height * physical) / MM3_PER_L // air + divider
          : (spec.count * Math.PI * ((spec.diameterMm + 2 * PORT_TUBE_WALL_MM) / 2) ** 2 * physical) / MM3_PER_L;
      const converged = Math.abs(next - displacement) < 1e-9;
      displacement = next;
      if (converged) break;
    }
    netL = grossL - fixedDeductions - displacement;

    if (netL > 0 && effective > 0) {
      const sqIn = area / 645.16;
      port = {
        type: spec.type,
        areaMm2: area,
        effectiveLengthMm: effective,
        physicalLengthMm: physical,
        displacementL: displacement,
        sqInPerFt3: sqIn / lToFt3(netL),
        tuningHz: spec.tuningHz,
        ...(spec.type === 'slot' ? { slotWidthMm: spec.widthMm } : {}),
      };

      if (spec.type === 'slot') {
        baffleWidthForSubs = internal.width - spec.widthMm - t;
        // Port length is measured from the baffle's front face; the divider
        // starts behind the baffle stack.
        portDivider = {
          name: 'Slot port divider',
          qty: 1,
          widthMm: r1(Math.max(physical - baffleThicknessMm, 0)),
          heightMm: r1(internal.height),
        };
      }

      if (physical > internal.depth - CLEARANCE_MM) {
        warnings.push({
          code: 'PORT_TOO_LONG',
          severity: 'warning',
          message: `Port needs ${mmToIn(physical).toFixed(1)}" but internal depth is ${mmToIn(internal.depth).toFixed(1)}". Use an L-shaped port or a deeper box.`,
          tags: ['port_tuning', 'enclosures'],
        });
      }
      if (port.sqInPerFt3 < MIN_PORT_SQIN_PER_FT3) {
        warnings.push({
          code: 'PORT_NOISE',
          severity: 'warning',
          message: `Port area is ${port.sqInPerFt3.toFixed(1)} in² per ft³. Below ~${MIN_PORT_SQIN_PER_FT3} expect audible port noise at high output.`,
          tags: ['port_area', 'enclosures'],
        });
      }
    }
  }

  if (netL <= 0) {
    warnings.push({
      code: 'NO_NET_VOLUME',
      severity: 'critical',
      message: 'Deductions exceed gross volume — enlarge the box.',
      tags: ['enclosures'],
    });
  }

  // Mounting depth is measured from the flange on the baffle's OUTER face.
  const availableDepth = internal.depth + baffleThicknessMm - CLEARANCE_MM;
  if (input.subs.mountDepthMm > availableDepth) {
    warnings.push({
      code: 'MOUNT_DEPTH',
      severity: 'critical',
      message: `Sub mounting depth ${mmToIn(input.subs.mountDepthMm).toFixed(2)}" exceeds available ${mmToIn(availableDepth).toFixed(2)}".`,
      tags: ['mounting_depth', 'enclosures'],
    });
  }

  const neededWidth = input.subs.count * input.subs.cutoutDiaMm + (input.subs.count + 1) * CUTOUT_SPACING_MM;
  if (neededWidth > baffleWidthForSubs || input.subs.cutoutDiaMm + 2 * CUTOUT_SPACING_MM > internal.height) {
    warnings.push({
      code: 'BAFFLE_TOO_SMALL',
      severity: 'critical',
      message: `Cutouts need ~${mmToIn(neededWidth).toFixed(1)}" × ${mmToIn(input.subs.cutoutDiaMm + 2 * CUTOUT_SPACING_MM).toFixed(1)}" of baffle; only ${mmToIn(baffleWidthForSubs).toFixed(1)}" × ${mmToIn(internal.height).toFixed(1)}" available.`,
      tags: ['baffle', 'enclosures'],
    });
  }

  const { width: W, height: H, depth: D } = input.externalMm;
  // A slot port's mouth is left open: the baffle stops at the divider.
  const slotCut = port?.type === 'slot' ? (port.slotWidthMm ?? 0) + t : 0;
  // Acrylic top window: the pocket must sit over the air chamber, clear of
  // the side walls, the inner baffle and the slot-port channel.
  let window: WindowResult | null = null;
  if (input.acrylicWindow?.enabled) {
    const sideCut = port?.type === 'slot' ? (port.slotWidthMm ?? 0) + t : 0;
    const front = baffleThicknessMm - t; // inner baffle under the top panel's front edge
    const res = designWindow(input.acrylicWindow, {
      widthMm: W,
      depthMm: D - 2 * t,
      materialMm: t,
      chamber: { x: t, y: front, w: W - 2 * t - sideCut, h: D - 2 * t - front },
    });
    window = res.window;
    warnings.push(...res.warnings);
  }
  const topFeatures: PanelFeature[] | undefined = window
    ? [
        { kind: 'pocket', ...window.pocket },
        { kind: 'through', ...window.opening },
        ...window.holes.map((h) => ({ kind: 'hole' as const, x: h.x, y: h.y, diaMm: window!.holeDiaMm })),
      ]
    : undefined;

  const cutList: CutPiece[] = [
    { name: 'Front baffle', qty: 1, widthMm: r1(W - slotCut), heightMm: r1(H) },
    { name: 'Back', qty: 1, widthMm: r1(W), heightMm: r1(H) },
    ...(topFeatures
      ? [
          { name: 'Top (acrylic window)', qty: 1, widthMm: r1(W), heightMm: r1(D - 2 * t), features: topFeatures },
          { name: 'Bottom', qty: 1, widthMm: r1(W), heightMm: r1(D - 2 * t) },
        ]
      : [{ name: 'Top / bottom', qty: 2, widthMm: r1(W), heightMm: r1(D - 2 * t) }]),
    { name: 'Sides', qty: 2, widthMm: r1(D - 2 * t), heightMm: r1(H - 2 * t) },
  ];
  if (doubleBaffle) {
    cutList.push({ name: 'Inner baffle (double)', qty: 1, widthMm: r1(W - 2 * t - (slotCut ? slotCut - t : 0)), heightMm: r1(H - 2 * t) });
  }
  if (portDivider) cutList.push(portDivider);

  const sheetAreaM2 = cutList.reduce((s, p) => s + p.qty * p.widthMm * p.heightMm, 0) / 1e6;

  return {
    internalMm: internal,
    baffleThicknessMm,
    materialMm: t,
    grossL,
    netL,
    netPerSubL: netL / input.subs.count,
    port,
    cutList,
    sheetAreaM2,
    window,
    warnings,
  };
}

function r1(n: number): number {
  return Math.round(n * 10) / 10;
}
