/**
 * Amplifier rack analysis — pure and deterministic (no React, no three).
 *
 * Frame: millimetres in the panel plane, origin at the panel centre,
 * +x to the panel's right edge, +y to its far edge ("north"). Heights are
 * measured up from the panel face.
 *
 * Severity policy:
 *   critical — physically impossible or unsafe (parts overlap, part off the
 *              panel, pocket/channel cuts through, rack does not fit the
 *              measured vehicle). Blocks every rack export.
 *   warning  — needs a decision (blocked ventilation or terminal access,
 *              tight bend radius, unverified part geometry).
 *   info     — context (holes not published, planning defaults in use).
 */
import type { EngineWarning, FitResult } from '@/engine';
import type { Rack, RackChannel, RackPlacement } from '@/store/schema';
import { PLANNING, SPAN_FACTOR } from './materials';

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface PlacedFootprint {
  id: string;
  label: string;
  body: Rect;
  vent: Rect;
  terminal: Rect;
  /** Size after rotation, as laid on the panel. */
  w: number;
  l: number;
  h: number;
  verifiedGeometry: boolean;
}

export interface RackContext {
  /** Measured cargo envelope (null fields = not measured). */
  cargoMm: { width: number | null; height: number | null; depth: number | null };
  cargoVerified: boolean;
  /** Enclosure outer bounds [W, H, D] mm and whether the fit check rotated it. */
  enclosureMm: [number, number, number] | null;
  enclosureFit: FitResult | null;
  /** Main power cable outside diameter: published value when known. */
  mainCableOdMm: number | null;
  mainCableAwgAreaMm2: number | null;
  /** Published mass per placement id (null = not published). */
  partMassKg?: Record<string, number | null>;
}

export interface RackAnalysis {
  footprints: PlacedFootprint[];
  warnings: EngineWarning[];
  /** Overall size of the rack assembly, mm: panel plane + height off the mounting surface. */
  envelopeMm: { w: number; l: number; h: number };
  /** Space the rack needs in the vehicle, in vehicle axes (x width, y height, z depth). */
  vehicleNeedMm: { x: number; y: number; z: number } | null;
  /** Space the rack alone needs, in vehicle axes. */
  standaloneNeedMm: { x: number; y: number; z: number };
  standoffs: { x: number; y: number }[];
  /** Known part mass, and how many parts have no published mass. */
  massKg: { known: number; unknownParts: number };
  minBendRadiusMm: number | null;
  bendRadiusSource: 'published_od' | 'estimated_od' | null;
  /** True only when every part's geometry is verified and nothing critical is open. Still never "CNC-ready". */
  fabricationEligible: boolean;
  unverified: string[];
}

const w = (code: string, severity: EngineWarning['severity'], message: string): EngineWarning => ({ code, severity, message, tags: ['rack'] });

export function rotatedSize(p: Pick<RackPlacement, 'sizeMm' | 'rotation'>): { w: number; l: number } {
  return p.rotation === 90 || p.rotation === 270 ? { w: p.sizeMm.l, l: p.sizeMm.w } : { w: p.sizeMm.w, l: p.sizeMm.l };
}

const SIDES = ['north', 'east', 'south', 'west'] as const;
/** Terminal side after rotating the part clockwise (seen from above) by `rotation`. */
export function rotatedSide(side: RackPlacement['terminalSide'], rotation: RackPlacement['rotation']): (typeof SIDES)[number] {
  return SIDES[(SIDES.indexOf(side) + rotation / 90) % 4]!;
}

export const overlaps = (a: Rect, b: Rect, eps = 0.01) => a.x0 < b.x1 - eps && b.x0 < a.x1 - eps && a.y0 < b.y1 - eps && b.y0 < a.y1 - eps;
const inside = (a: Rect, b: Rect, eps = 0.01) => a.x0 >= b.x0 - eps && a.x1 <= b.x1 + eps && a.y0 >= b.y0 - eps && a.y1 <= b.y1 + eps;
const grow = (r: Rect, d: number): Rect => ({ x0: r.x0 - d, y0: r.y0 - d, x1: r.x1 + d, y1: r.y1 + d });

export function footprint(p: RackPlacement): PlacedFootprint {
  const { w: W, l: L } = rotatedSize(p);
  const body = { x0: p.xMm - W / 2, y0: p.yMm - L / 2, x1: p.xMm + W / 2, y1: p.yMm + L / 2 };
  const a = p.terminalAccessMm;
  const side = rotatedSide(p.terminalSide, p.rotation);
  const terminal =
    side === 'north' ? { x0: body.x0, y0: body.y1, x1: body.x1, y1: body.y1 + a }
    : side === 'south' ? { x0: body.x0, y0: body.y0 - a, x1: body.x1, y1: body.y0 }
    : side === 'east' ? { x0: body.x1, y0: body.y0, x1: body.x1 + a, y1: body.y1 }
    : { x0: body.x0 - a, y0: body.y0, x1: body.x0, y1: body.y1 };
  return {
    id: p.id, label: p.label, body, vent: grow(body, p.ventClearanceMm), terminal, w: W, l: L, h: p.sizeMm.h,
    verifiedGeometry: p.dimsSource === 'manufacturer' || p.dimsSource === 'user_measured',
  };
}

export const snap = (v: number, grid: number) => (grid > 0 ? Math.round(v / grid) * grid : v);

/**
 * Grid-line positions across a span, stepped by integer index (no float
 * accumulation) and capped, so no grid value can stall the renderer.
 */
export function gridPositions(span: number, step: number, maxLines = 200): number[] {
  if (!(span > 0) || !(step > 0)) return [];
  const n = Math.min(maxLines, Math.floor(span / step) - (span % step === 0 ? 1 : 0));
  if (n <= 0) return [];
  const eff = n === maxLines ? span / (maxLines + 1) : step;
  return Array.from({ length: n }, (_, i) => -span / 2 + eff * (i + 1));
}

/** Segment–rectangle intersection with a half-width (channel as a thick line). */
function segmentHitsRect(ax: number, ay: number, bx: number, by: number, half: number, r: Rect): boolean {
  const R = grow(r, half);
  // Liang–Barsky clip of the segment against R.
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dy = by - ay;
  const clip = (p: number, q: number) => {
    if (p === 0) return q >= 0;
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
    else { if (t < t0) return false; if (t < t1) t1 = t; }
    return true;
  };
  return clip(-dx, ax - R.x0) && clip(dx, R.x1 - ax) && clip(-dy, ay - R.y0) && clip(dy, R.y1 - ay) && t0 < t1;
}

/** Mounting-hole centres in panel coordinates (rotation applied). */
export function holePositions(p: RackPlacement): { x: number; y: number }[] {
  if (!p.holePattern) return [];
  const q = p.rotation % 180 === 0;
  const sx = (q ? p.holePattern.spacingXMm : p.holePattern.spacingYMm) / 2;
  const sy = (q ? p.holePattern.spacingYMm : p.holePattern.spacingXMm) / 2;
  return [[-sx, -sy], [sx, -sy], [sx, sy], [-sx, sy]].map(([dx, dy]) => ({ x: p.xMm + dx!, y: p.yMm + dy! }));
}

/** Perimeter standoffs: corners plus one every pitch along each edge, inset from the edge. Shared by checks, BOM and drawings. */
export function standoffLayout(r: Pick<Rack, 'widthMm' | 'depthMm' | 'standoffMm'>): { x: number; y: number }[] {
  if (r.standoffMm <= 0) return [];
  const ins = Math.min(PLANNING.standoffInsetMm, r.widthMm / 4, r.depthMm / 4);
  const along = (len: number) => {
    const n = Math.max(1, Math.ceil((len - 2 * ins) / PLANNING.standoffPitchMm));
    return Array.from({ length: n + 1 }, (_, i) => -len / 2 + ins + ((len - 2 * ins) * i) / n);
  };
  const xs = along(r.widthMm), ys = along(r.depthMm);
  const yE = r.depthMm / 2 - ins, xE = r.widthMm / 2 - ins;
  const pts = [...xs.flatMap((x) => [{ x, y: -yE }, { x, y: yE }]), ...ys.slice(1, -1).flatMap((y) => [{ x: -xE, y }, { x: xE, y }])];
  return pts.map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }));
}

function segDist(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): { d: number; cross: boolean } {
  const orient = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px));
  const cross = orient(ax, ay, bx, by, cx, cy) * orient(ax, ay, bx, by, dx, dy) < 0 && orient(cx, cy, dx, dy, ax, ay) * orient(cx, cy, dx, dy, bx, by) < 0;
  if (cross) return { d: 0, cross: true };
  const pd = (px: number, py: number, x1: number, y1: number, x2: number, y2: number) => {
    const vx = x2 - x1, vy = y2 - y1, len2 = vx * vx + vy * vy;
    const t = len2 ? Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / len2)) : 0;
    return Math.hypot(px - x1 - t * vx, py - y1 - t * vy);
  };
  return { d: Math.min(pd(ax, ay, cx, cy, dx, dy), pd(bx, by, cx, cy, dx, dy), pd(cx, cy, ax, ay, bx, by), pd(dx, dy, ax, ay, bx, by)), cross: false };
}

const angleDeg = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number) => {
  const a = Math.atan2(by - ay, bx - ax), b = Math.atan2(dy - cy, dx - cx);
  const d = Math.abs(((a - b) * 180) / Math.PI) % 180;
  return d > 90 ? 180 - d : d;
};

export function cableOdMm(ctx: Pick<RackContext, 'mainCableOdMm' | 'mainCableAwgAreaMm2'>): { od: number; source: 'published_od' | 'estimated_od' } | null {
  if (ctx.mainCableOdMm && ctx.mainCableOdMm > 0) return { od: ctx.mainCableOdMm, source: 'published_od' };
  if (ctx.mainCableAwgAreaMm2 && ctx.mainCableAwgAreaMm2 > 0) {
    const bare = 2 * Math.sqrt(ctx.mainCableAwgAreaMm2 / Math.PI);
    return { od: Math.round((bare + 2 * PLANNING.insulationWallMm) * 10) / 10, source: 'estimated_od' };
  }
  return null;
}

export function analyzeRack(rack: Rack, ctx: RackContext): RackAnalysis {
  const warnings: EngineWarning[] = [];
  const panel: Rect = { x0: -rack.widthMm / 2, y0: -rack.depthMm / 2, x1: rack.widthMm / 2, y1: rack.depthMm / 2 };
  const fps = rack.placements.map(footprint);
  const byId = new Map(rack.placements.map((p) => [p.id, p]));

  // Parts on the panel; pockets leave a web.
  for (const f of fps) {
    if (!inside(f.body, panel)) warnings.push(w('RACK_OUT_OF_PANEL', 'critical', `${f.label} extends past the rack panel edge.`));
    const p = byId.get(f.id)!;
    if (p.recessMm > 0 && p.recessMm > rack.thicknessMm - PLANNING.minWebMm)
      warnings.push(w('RACK_RECESS_DEPTH', 'critical', `${f.label}: ${p.recessMm} mm recess leaves less than ${PLANNING.minWebMm} mm of a ${rack.thicknessMm} mm panel.`));
  }

  // Body collisions (critical), blocked ventilation and terminal access (warnings).
  for (let i = 0; i < fps.length; i++) {
    for (let j = i + 1; j < fps.length; j++) {
      const a = fps[i]!, b = fps[j]!;
      if (overlaps(a.body, b.body)) {
        warnings.push(w('RACK_COLLISION', 'critical', `${a.label} and ${b.label} overlap.`));
        continue;
      }
      if (overlaps(a.vent, b.body) || overlaps(b.vent, a.body))
        warnings.push(w('RACK_VENT_BLOCKED', 'warning', `${a.label} and ${b.label} are inside each other's ventilation clearance.`));
    }
  }
  for (const f of fps) {
    const blocker = fps.find((o) => o.id !== f.id && f.terminal.x1 > f.terminal.x0 && f.terminal.y1 > f.terminal.y0 && overlaps(f.terminal, o.body));
    if (blocker) warnings.push(w('RACK_TERMINAL_ACCESS', 'warning', `${blocker.label} blocks terminal access to ${f.label}.`));
  }

  // Cable channels.
  const cable = cableOdMm(ctx);
  const minBend = cable ? Math.round(cable.od * PLANNING.bendRadiusFactor) : null;
  for (const [ci, c] of rack.channels.entries()) {
    const name = `Channel ${ci + 1}`;
    if (c.depthMm > rack.thicknessMm - PLANNING.minWebMm)
      warnings.push(w('RACK_CHANNEL_DEPTH', 'critical', `${name}: ${c.depthMm} mm deep leaves less than ${PLANNING.minWebMm} mm of the ${rack.thicknessMm} mm panel.`));
    if (c.points.some((pt) => pt.x < panel.x0 || pt.x > panel.x1 || pt.y < panel.y0 || pt.y > panel.y1))
      warnings.push(w('RACK_CHANNEL_OUTSIDE', 'warning', `${name} runs past the panel edge.`));
    for (let k = 0; k + 1 < c.points.length; k++) {
      const a = c.points[k]!, b = c.points[k + 1]!;
      const hit = fps.find((f) => !byId.get(f.id)!.recessMm && segmentHitsRect(a.x, a.y, b.x, b.y, c.widthMm / 2, f.body));
      if (hit) {
        warnings.push(w('RACK_CHANNEL_BLOCKED', 'warning', `${name} passes under ${hit.label}; the cable would be trapped.`));
        break;
      }
    }
    if (cable && (c.carries === 'main_power' || c.carries === 'ground')) {
      if (c.widthMm < cable.od) warnings.push(w('RACK_CHANNEL_NARROW', 'warning', `${name} is ${c.widthMm} mm wide; the main cable is about ${cable.od} mm (${cable.source === 'published_od' ? 'published' : 'estimated'}).`));
      if (c.points.length > 2 && minBend !== null && c.cornerRadiusMm < minBend)
        warnings.push(w('RACK_BEND_RADIUS', 'warning', `${name}: ${c.cornerRadiusMm} mm corner radius is under ${minBend} mm (${PLANNING.bendRadiusFactor}× cable OD, planning rule).`));
    }
  }

  // Mounting holes: inside the part, clear of the panel edge and of cable channels.
  for (const p of rack.placements) {
    if (!p.holePattern) continue;
    const hp = p.holePattern;
    if (hp.spacingXMm + hp.holeDiaMm > p.sizeMm.w + 0.01 || hp.spacingYMm + hp.holeDiaMm > p.sizeMm.l + 0.01)
      warnings.push(w('RACK_HOLE_PATTERN', 'critical', `${p.label}: hole pattern ${hp.spacingXMm} × ${hp.spacingYMm} mm (Ø${hp.holeDiaMm}) does not fit inside its ${p.sizeMm.w} × ${p.sizeMm.l} mm footprint.`));
    const minEdge = PLANNING.holeEdgeFactor * hp.holeDiaMm;
    const holes = holePositions(p);
    if (holes.some((h) => Math.min(h.x - panel.x0, panel.x1 - h.x, h.y - panel.y0, panel.y1 - h.y) < minEdge))
      warnings.push(w('RACK_HOLE_EDGE', 'warning', `${p.label}: a mounting hole is closer than ${minEdge} mm (${PLANNING.holeEdgeFactor}× Ø) to the panel edge.`));
    const inChannel = rack.channels.find((c) =>
      holes.some((h) => c.points.slice(1).some((b, k) => segDist(c.points[k]!.x, c.points[k]!.y, b.x, b.y, h.x, h.y, h.x, h.y).d < c.widthMm / 2 + hp.holeDiaMm / 2)),
    );
    if (inChannel) warnings.push(w('RACK_HOLE_IN_CHANNEL', 'warning', `${p.label}: a mounting screw would enter Channel ${rack.channels.indexOf(inChannel) + 1}.`));
  }

  // Structural support (planning heuristics, labelled as such).
  const standoffs = standoffLayout(rack);
  const shortSide = Math.min(rack.widthMm, rack.depthMm);
  const maxSpan = SPAN_FACTOR[rack.material] * rack.thicknessMm;
  if (shortSide > maxSpan)
    warnings.push(w('RACK_SPAN', 'warning', `${Math.round(shortSide)} mm unsupported span exceeds ${Math.round(maxSpan)} mm (${SPAN_FACTOR[rack.material]}× thickness, planning rule for ${rack.material.replace('_', ' ')}): add a centre support or go thicker.`));
  if (rack.orientation === 'false_floor' && rack.standoffMm === 0 && rack.channels.length)
    warnings.push(w('RACK_NO_UNDERFLOOR', 'info', 'Panel sits directly on the floor: routed channels are the only cable space.'));
  const mass = ctx.partMassKg ?? {};
  const known = rack.placements.reduce((t, p) => t + (mass[p.id] ?? 0), 0);
  const unknownParts = rack.placements.filter((p) => mass[p.id] == null).length;
  const heavy = rack.placements.some((p) => p.kind === 'battery' || p.kind === 'amp');
  if (rack.material === 'acrylic' && heavy)
    warnings.push(w('RACK_ACRYLIC_LOAD', 'warning', 'Acrylic is decorative here: mount amplifiers and batteries to a wood or aluminum backing panel.'));
  if (rack.orientation === 'side_wall' && (known > PLANNING.wallLoadKg || rack.placements.some((p) => p.kind === 'battery')))
    warnings.push(w('RACK_WALL_LOAD', 'warning', `Side-wall rack carries ${known > 0 ? `≥ ${Math.round(known * 10) / 10} kg` : 'a battery'}: fasten into body structure, not trim panels.`));
  if (rack.placements.some((p) => p.kind === 'battery'))
    warnings.push(w('RACK_BATTERY_RESTRAINT', 'info', 'Batteries need a hold-down that resists crash loads and a fused positive within the protection distance.'));
  if (unknownParts && rack.placements.length) warnings.push(w('RACK_MASS_UNKNOWN', 'info', `${unknownParts} part(s) have no published mass; structural checks use size only.`));

  // Cable clearances: signal away from power (or crossing near 90°), channels clear of the panel edge.
  const power = rack.channels.filter((c) => c.carries !== 'signal');
  for (const sig of rack.channels.filter((c) => c.carries === 'signal')) {
    let flagged = false;
    for (const pw of power) {
      for (let i = 0; i + 1 < sig.points.length && !flagged; i++)
        for (let j = 0; j + 1 < pw.points.length && !flagged; j++) {
          const a = sig.points[i]!, b = sig.points[i + 1]!, c = pw.points[j]!, d2 = pw.points[j + 1]!;
          const r = segDist(a.x, a.y, b.x, b.y, c.x, c.y, d2.x, d2.y);
          const gap = r.d - sig.widthMm / 2 - pw.widthMm / 2;
          if (r.cross ? angleDeg(a.x, a.y, b.x, b.y, c.x, c.y, d2.x, d2.y) < PLANNING.minCrossingAngleDeg : gap < PLANNING.signalPowerSeparationMm) {
            warnings.push(w('RACK_SIGNAL_NEAR_POWER', 'warning', `Channel ${rack.channels.indexOf(sig) + 1} (signal) runs within ${PLANNING.signalPowerSeparationMm} mm of Channel ${rack.channels.indexOf(pw) + 1} (power) or crosses it below ${PLANNING.minCrossingAngleDeg}° — noise risk.`));
            flagged = true;
          }
        }
    }
  }
  for (const [ci, c] of rack.channels.entries()) {
    const edge = PLANNING.channelEdgeMm + c.widthMm / 2;
    if (c.points.some((pt) => pt.x - panel.x0 < edge || panel.x1 - pt.x < edge || pt.y - panel.y0 < edge || panel.y1 - pt.y < edge) && !c.points.some((pt) => pt.x < panel.x0 || pt.x > panel.x1 || pt.y < panel.y0 || pt.y > panel.y1))
      warnings.push(w('RACK_CHANNEL_EDGE', 'warning', `Channel ${ci + 1} leaves less than ${PLANNING.channelEdgeMm} mm of panel at its edge.`));
  }

  // Overall assembly envelope.
  const maxH = fps.reduce((m, f) => Math.max(m, f.h - (byId.get(f.id)!.recessMm ?? 0)), 0);
  const raised = rack.raisedPanel.enabled ? rack.raisedPanel.heightMm : 0;
  const envelopeMm = { w: rack.widthMm, l: rack.depthMm, h: rack.standoffMm + rack.thicknessMm + Math.max(maxH, raised) };

  // Vehicle clearance against MEASURED cargo only: the rack on its own first, then with the enclosure.
  const c = ctx.cargoMm;
  const standaloneNeedMm =
    rack.orientation === 'false_floor' ? { x: envelopeMm.w, y: envelopeMm.h, z: envelopeMm.l } : { x: envelopeMm.h, y: envelopeMm.l, z: envelopeMm.w };
  const cargoKnown = !!(c.width && c.height && c.depth);
  const standaloneFails = cargoKnown && (standaloneNeedMm.x > c.width! || standaloneNeedMm.y > c.height! || standaloneNeedMm.z > c.depth!);
  if (standaloneFails)
    warnings.push(w('RACK_STANDALONE_FIT', 'critical', `The rack alone needs ${Math.round(standaloneNeedMm.x)} × ${Math.round(standaloneNeedMm.y)} × ${Math.round(standaloneNeedMm.z)} mm (W×H×D) but the cargo area is ${c.width} × ${c.height} × ${c.depth} mm.`));
  let vehicleNeedMm: RackAnalysis['vehicleNeedMm'] = null;
  if (ctx.enclosureMm) {
    const [eW, eH, eD] = ctx.enclosureMm;
    const rot = ctx.enclosureFit?.rotated ?? false;
    const encX = rot ? eD : eW;
    const encZ = rot ? eW : eD;
    vehicleNeedMm =
      rack.orientation === 'false_floor'
        ? { x: Math.max(encX, envelopeMm.w), y: Math.max(eH, envelopeMm.h), z: encZ + 12.7 + PLANNING.rackGapMm + envelopeMm.l }
        : { x: encX + 2 * envelopeMm.h, y: Math.max(eH, envelopeMm.l), z: Math.max(encZ + 12.7, envelopeMm.w) };
  }
  if (vehicleNeedMm && cargoKnown && !standaloneFails) {
    const over = (['x', 'y', 'z'] as const).filter((k) => vehicleNeedMm![k] > { x: c.width!, y: c.height!, z: c.depth! }[k]);
    if (over.length)
      warnings.push(w('RACK_VEHICLE_CLEARANCE', 'critical', `Rack + enclosure need ${Math.round(vehicleNeedMm.x)} × ${Math.round(vehicleNeedMm.y)} × ${Math.round(vehicleNeedMm.z)} mm (W×H×D) but the cargo area is ${c.width} × ${c.height} × ${c.depth} mm.`));
  }

  // Verification.
  const unverified: string[] = [];
  for (const p of rack.placements) {
    if (p.dimsSource !== 'manufacturer' && p.dimsSource !== 'user_measured') unverified.push(`${p.label}: ${p.dimsSource === 'retailer' ? 'retailer-listed' : 'estimated'} dimensions`);
    if (!p.holePattern) unverified.push(`${p.label}: mounting holes not published or measured`);
  }
  if (rack.placements.some((p) => p.dimsSource !== 'manufacturer' && p.dimsSource !== 'user_measured'))
    warnings.push(w('RACK_UNVERIFIED_GEOMETRY', 'warning', 'Some rack parts use estimated or retailer-listed dimensions; drawings are planning-only.'));
  if (rack.placements.some((p) => !p.holePattern)) warnings.push(w('RACK_HOLES_UNVERIFIED', 'info', 'Mounting-hole patterns are not published for some parts: mark holes from the actual unit.'));
  if (rack.placements.some((p) => p.ventSource === 'planning_default')) warnings.push(w('RACK_VENT_DEFAULT', 'info', 'Ventilation clearances use planning defaults where the manufacturer publishes none.'));
  if (cable?.source === 'estimated_od' && rack.channels.length) warnings.push(w('RACK_CABLE_OD_ESTIMATED', 'info', `Main cable outside diameter estimated at ${cable.od} mm (no published jacket OD).`));

  const critical = warnings.some((x) => x.severity === 'critical');
  return {
    footprints: fps,
    warnings,
    envelopeMm,
    vehicleNeedMm,
    standaloneNeedMm,
    standoffs,
    massKg: { known: Math.round(known * 10) / 10, unknownParts },
    minBendRadiusMm: minBend,
    bendRadiusSource: cable?.source ?? null,
    fabricationEligible: rack.placements.length > 0 && unverified.length === 0 && !critical && ctx.cargoVerified,
    unverified,
  };
}
