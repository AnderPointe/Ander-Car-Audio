/**
 * geometry.ts — scene-ready panel geometry for the enclosure, derived
 * from the same EnclosureResult as the cut list so the viewport and the
 * fabrication output can never disagree.
 *
 * Frame (AA-202): millimetres, Y-up, box bottom at y = 0, centred on X/Z.
 * The baffle faces +Z (toward the tailgate when the vehicle's forward
 * axis is −Z). Slot port sits on the +X side.
 */
import type { EnclosureInput, EnclosureResult } from './enclosure';

export type Vec3 = [number, number, number];

export interface Panel {
  name: string;
  size: Vec3;
  position: Vec3;
  /** Drawn as clear acrylic instead of wood. */
  material?: 'acrylic';
}

export interface DriverMarker {
  position: Vec3;
  diameterMm: number;
}

export interface EnclosureGeometry {
  panels: Panel[];
  drivers: DriverMarker[];
  /** Outer bounding box, for collision and camera framing. */
  bounds: Vec3;
}

export function enclosureGeometry(input: EnclosureInput, result: EnclosureResult): EnclosureGeometry {
  const { width: W, height: H, depth: D } = input.externalMm;
  const t = result.materialMm;
  const bt = result.baffleThicknessMm;
  const slot = result.port?.type === 'slot' ? result.port : null;
  const sw = slot?.slotWidthMm ?? 0;
  const slotCut = slot ? sw + t : 0;

  const panels: Panel[] = [
    // Outer baffle stops short of the slot mouth on +X.
    { name: 'Front baffle', size: [W - slotCut, H, t], position: [-slotCut / 2, H / 2, D / 2 - t / 2] },
    { name: 'Back', size: [W, H, t], position: [0, H / 2, -D / 2 + t / 2] },
    ...topPanels(W, H, D, t, result),
    { name: 'Bottom', size: [W, t, D - 2 * t], position: [0, t / 2, 0] },
    { name: 'Side L', size: [t, H - 2 * t, D - 2 * t], position: [-W / 2 + t / 2, H / 2, 0] },
    { name: 'Side R', size: [t, H - 2 * t, D - 2 * t], position: [W / 2 - t / 2, H / 2, 0] },
  ];

  if (bt > t) {
    const w = W - 2 * t - (slot ? sw : 0);
    panels.push({
      name: 'Inner baffle',
      size: [w, H - 2 * t, t],
      position: [-W / 2 + t + w / 2, H / 2, D / 2 - 1.5 * t],
    });
  }

  if (slot) {
    const len = Math.max(slot.physicalLengthMm - bt, 0);
    panels.push({
      name: 'Slot port divider',
      size: [t, H - 2 * t, len],
      position: [W / 2 - t - sw - t / 2, H / 2, D / 2 - bt - len / 2],
    });
  }

  // Drivers spread evenly across the baffle area left of the port.
  const usableLeft = -W / 2 + t;
  const usableRight = slot ? W / 2 - t - sw - t : W / 2 - t;
  const n = input.subs.count;
  const span = usableRight - usableLeft;
  const drivers: DriverMarker[] = Array.from({ length: n }, (_, i) => ({
    position: [usableLeft + (span * (i + 0.5)) / n, H / 2, D / 2] as Vec3,
    diameterMm: input.subs.cutoutDiaMm,
  }));

  return { panels, drivers, bounds: [W, H, D] };
}

/**
 * Top panel, split into four strips around the acrylic window opening, plus
 * the acrylic pane resting in the pocket. Top-panel local y runs from the
 * front (+Z) edge rearward, so scene z = (D − 2t)/2 − y.
 */
function topPanels(W: number, H: number, D: number, t: number, result: EnclosureResult): Panel[] {
  const PD = D - 2 * t;
  const win = result.window;
  if (!win) return [{ name: 'Top', size: [W, t, PD], position: [0, H - t / 2, 0] }];
  const o = win.opening;
  const sx = (x: number, w: number) => -W / 2 + x + w / 2;
  const sz = (y: number, h: number) => PD / 2 - y - h / 2;
  const strips: Panel[] = [
    { name: 'Top (front strip)', size: [W, t, o.y], position: [0, H - t / 2, sz(0, o.y)] },
    { name: 'Top (rear strip)', size: [W, t, PD - o.y - o.h], position: [0, H - t / 2, sz(o.y + o.h, PD - o.y - o.h)] },
    { name: 'Top (left strip)', size: [o.x, t, o.h], position: [sx(0, o.x), H - t / 2, sz(o.y, o.h)] },
    { name: 'Top (right strip)', size: [W - o.x - o.w, t, o.h], position: [sx(o.x + o.w, W - o.x - o.w), H - t / 2, sz(o.y, o.h)] },
  ].filter((p) => p.size.every((v) => v > 0.01)) as Panel[];
  const s = win.sheet;
  const paneBottom = H - win.pocket.depthMm;
  strips.push({
    name: 'Acrylic window',
    size: [s.w, s.thicknessMm, s.h],
    position: [sx(s.x, s.w), paneBottom + s.thicknessMm / 2, sz(s.y, s.h)],
    material: 'acrylic',
  });
  return strips;
}
