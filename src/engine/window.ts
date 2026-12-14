/**
 * window.ts — acrylic top-window pocket for the enclosure top panel.
 *
 * The acrylic sheet drops into a rabbet pocket routed into the top panel
 * and rests on a ledge; the viewing opening is cut through inside the
 * ledge. Screws go through the sheet edge into the ledge.
 *
 * Frame: top-panel local millimetres. x runs across the box width
 * (0 = left outer edge), y runs front to back (0 = the edge that meets
 * the front baffle). The top panel is the cut-list "Top" piece:
 * W × (D − 2t).
 *
 * Planning defaults (fit gap, screw spacing, hole size, minimum wood
 * left under the pocket) are not material or manufacturer data; they are
 * exported as WINDOW_PLANNING_DEFAULTS and labelled wherever they appear.
 * Rectangles have sharp corners: a router leaves its bit radius in the
 * inside corners, so the sheet corners must be rounded to match.
 */
import type { EngineWarning } from './types';
import { mmToIn } from './units';

export interface AcrylicWindowSpec {
  enabled: boolean;
  /** Acrylic sheet as bought. length ≥ width is not required; the engine picks the orientation that fits. */
  sheetMm: { length: number; width: number; thickness: number };
  /** Width of the ledge the sheet rests on, per side. */
  lipMm: number;
}

export const WINDOW_PLANNING_DEFAULTS = {
  /** Clearance between the sheet edge and the pocket wall, per side. */
  fitGapMm: 0.5,
  /** Maximum distance between screws along an edge. */
  screwSpacingMm: 100,
  /** Clearance hole through the acrylic for the edge screws. */
  holeDiaMm: 4.4,
  /** Least wood left under the pocket floor. */
  minRemainingMm: 6.35,
} as const;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WindowResult {
  /** Rabbet pocket routed from the top face. */
  pocket: Rect & { depthMm: number };
  /** Viewing opening cut through the panel inside the ledge. */
  opening: Rect;
  /** Screw-hole centres on the ledge midline. */
  holes: { x: number; y: number }[];
  holeDiaMm: number;
  /** Sheet footprint in the pocket (after orientation). */
  sheet: Rect & { thicknessMm: number };
  /** How far the sheet stands above the top face (0 = flush). */
  proudMm: number;
  /** True when the sheet's length runs front-to-back. */
  rotated: boolean;
}

export interface TopPanelFrame {
  /** Outer box width. */
  widthMm: number;
  /** Top panel depth (D − 2t). */
  depthMm: number;
  materialMm: number;
  /** Air chamber under the top panel, in top-panel coordinates. */
  chamber: Rect;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Evenly spaced points from a to b with no gap larger than `max`, ends included. */
function spaced(a: number, b: number, max: number): number[] {
  const n = Math.max(1, Math.ceil((b - a) / max));
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
}

export function designWindow(
  spec: AcrylicWindowSpec,
  frame: TopPanelFrame,
): { window: WindowResult | null; warnings: EngineWarning[] } {
  const warnings: EngineWarning[] = [];
  const D = WINDOW_PLANNING_DEFAULTS;
  const tags = ['acrylic_window', 'enclosures'];
  const { length, width, thickness } = spec.sheetMm;
  const lip = spec.lipMm;

  if (length - 2 * lip <= 0 || width - 2 * lip <= 0) {
    warnings.push({
      code: 'WINDOW_LIP_TOO_WIDE',
      severity: 'critical',
      message: `A ${mmToIn(lip).toFixed(2)}" ledge on each side leaves no viewing opening in a ${mmToIn(length).toFixed(1)}" × ${mmToIn(width).toFixed(1)}" sheet.`,
      tags,
    });
    return { window: null, warnings };
  }

  const c = frame.chamber;
  const fits = (sw: number, sh: number) => sw + 2 * D.fitGapMm <= c.w && sh + 2 * D.fitGapMm <= c.h;
  // Prefer the sheet's length across the box width; rotate only when that doesn't fit.
  let rotated = false;
  let sw = length;
  let sh = width;
  if (!fits(sw, sh)) {
    if (fits(width, length)) {
      rotated = true;
      sw = width;
      sh = length;
    } else {
      warnings.push({
        code: 'WINDOW_TOO_LARGE',
        severity: 'critical',
        message: `The ${mmToIn(length).toFixed(1)}" × ${mmToIn(width).toFixed(1)}" sheet needs a pocket larger than the ${mmToIn(c.w).toFixed(1)}" × ${mmToIn(c.h).toFixed(1)}" of top panel over the air chamber.`,
        tags,
      });
      return { window: null, warnings };
    }
  }

  const maxDepth = frame.materialMm - D.minRemainingMm;
  if (maxDepth <= 0) {
    warnings.push({
      code: 'WINDOW_PANEL_TOO_THIN',
      severity: 'critical',
      message: `A ${mmToIn(frame.materialMm).toFixed(3)}" top panel is too thin to rout a pocket and keep ${mmToIn(D.minRemainingMm).toFixed(2)}" of ledge (planning default).`,
      tags,
    });
    return { window: null, warnings };
  }
  const depth = Math.min(thickness, maxDepth);
  const proud = thickness - depth;
  if (proud > 0.01) {
    warnings.push({
      code: 'WINDOW_PROUD',
      severity: 'warning',
      message: `The pocket can only be ${mmToIn(depth).toFixed(3)}" deep in this panel, so the ${mmToIn(thickness).toFixed(3)}" sheet stands ${mmToIn(proud).toFixed(3)}" above the top. Use thinner acrylic or a thicker top for a flush fit.`,
      tags,
    });
  }

  const pw = sw + 2 * D.fitGapMm;
  const ph = sh + 2 * D.fitGapMm;
  const px = c.x + (c.w - pw) / 2;
  const py = c.y + (c.h - ph) / 2;
  const sheet = { x: px + D.fitGapMm, y: py + D.fitGapMm, w: sw, h: sh, thicknessMm: thickness };
  const opening = { x: sheet.x + lip, y: sheet.y + lip, w: sw - 2 * lip, h: sh - 2 * lip };

  // Screws sit on the middle of the ledge strip (the band where the sheet overlaps the wood).
  const inset = lip / 2;
  const x0 = sheet.x + inset;
  const x1 = sheet.x + sw - inset;
  const y0 = sheet.y + inset;
  const y1 = sheet.y + sh - inset;
  const xs = spaced(x0, x1, D.screwSpacingMm);
  const ys = spaced(y0, y1, D.screwSpacingMm);
  const holes: { x: number; y: number }[] = [];
  for (const x of xs) holes.push({ x, y: y0 }, { x, y: y1 });
  for (const y of ys.slice(1, -1)) holes.push({ x: x0, y }, { x: x1, y });

  return {
    window: {
      pocket: { x: r2(px), y: r2(py), w: r2(pw), h: r2(ph), depthMm: r2(depth) },
      opening: { x: r2(opening.x), y: r2(opening.y), w: r2(opening.w), h: r2(opening.h) },
      holes: holes.map((h) => ({ x: r2(h.x), y: r2(h.y) })),
      holeDiaMm: D.holeDiaMm,
      sheet: { x: r2(sheet.x), y: r2(sheet.y), w: r2(sheet.w), h: r2(sheet.h), thicknessMm: thickness },
      proudMm: r2(proud),
      rotated,
    },
    warnings,
  };
}
