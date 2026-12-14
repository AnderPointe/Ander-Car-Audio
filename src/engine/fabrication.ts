/**
 * fabrication.ts — sheet layout plus dimensioned SVG and DXF (R12) export
 * of the cut list (AA-211 / AA-218).
 *
 * Output is NET part size. No kerf or tool compensation is applied here;
 * apply it once, in CAM, so it is never doubled.
 */
import type { CutPiece, PanelFeature } from './enclosure';
import { mmToIn, type LengthUnit } from './units';

export interface PlacedPart {
  name: string;
  index: number; // 1-based copy number for qty > 1
  x: number;
  y: number;
  widthMm: number;
  heightMm: number;
  /** Machining in the part's own frame (origin at its top-left). */
  features?: PanelFeature[];
}

export interface SheetLayout {
  parts: PlacedPart[];
  widthMm: number;
  heightMm: number;
}

/** Simple shelf packer: largest parts first, wrap at maxRowMm. Not an optimized nest. */
export function layoutParts(cutList: CutPiece[], gapMm = 25, maxRowMm = 2440): SheetLayout {
  const expanded = cutList
    .flatMap((p) => Array.from({ length: p.qty }, (_, i) => ({ ...p, index: i + 1 })))
    .filter((p) => p.widthMm > 0 && p.heightMm > 0)
    .sort((a, b) => b.heightMm - a.heightMm || b.widthMm - a.widthMm);

  const parts: PlacedPart[] = [];
  let x = gapMm;
  let y = gapMm;
  let rowH = 0;
  let maxX = 0;
  for (const p of expanded) {
    if (x + p.widthMm + gapMm > maxRowMm && x > gapMm) {
      x = gapMm;
      y += rowH + gapMm;
      rowH = 0;
    }
    parts.push({ name: p.name, index: p.index, x, y, widthMm: p.widthMm, heightMm: p.heightMm, ...(p.features ? { features: p.features } : {}) });
    x += p.widthMm + gapMm;
    rowH = Math.max(rowH, p.heightMm);
    maxX = Math.max(maxX, x);
  }
  return { parts, widthMm: maxX, heightMm: y + rowH + gapMm };
}

function dim(mm: number, unit: LengthUnit): string {
  return unit === 'in' ? `${mmToIn(mm).toFixed(3)}"` : `${mm.toFixed(1)} mm`;
}

function featureSvg(f: PanelFeature, ox: number, oy: number, unit: LengthUnit): string {
  if (f.kind === 'hole') return `<circle cx="${ox + f.x}" cy="${oy + f.y}" r="${f.diaMm / 2}" fill="none" stroke="#15803d" stroke-width="0.6"/>`;
  if (f.kind === 'through') return `<rect x="${ox + f.x}" y="${oy + f.y}" width="${f.w}" height="${f.h}" fill="none" stroke="#b91c1c" stroke-width="0.8"/>`;
  return [
    `<rect x="${ox + f.x}" y="${oy + f.y}" width="${f.w}" height="${f.h}" fill="none" stroke="#c2410c" stroke-width="0.7" stroke-dasharray="6 4"/>`,
    `<text x="${ox + f.x + 6}" y="${oy + f.y - 4}" font-size="10" fill="#c2410c">Pocket ${dim(f.w, unit)} × ${dim(f.h, unit)}, ${dim(f.depthMm, unit)} deep</text>`,
  ].join('');
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Dimensioned SVG at 1 user unit = 1 mm (prints true-scale when width/height are in mm). */
export function layoutToSvg(layout: SheetLayout, unit: LengthUnit, title = 'Enclosure cut sheet', stamp?: string): string {
  const font = 14;
  const items = layout.parts
    .map((p) => {
      const cx = p.x + p.widthMm / 2;
      const cy = p.y + p.heightMm / 2;
      return [
        `<rect x="${p.x}" y="${p.y}" width="${p.widthMm}" height="${p.heightMm}" fill="none" stroke="#000" stroke-width="0.8"/>`,
        `<text x="${cx}" y="${cy - font * 0.4}" font-size="${font}" text-anchor="middle">${esc(p.name)}${p.index > 1 ? ` (${p.index})` : ''}</text>`,
        `<text x="${cx}" y="${cy + font}" font-size="${font * 0.85}" text-anchor="middle">${dim(p.widthMm, unit)} × ${dim(p.heightMm, unit)}</text>`,
        ...(p.features ?? []).map((f) => featureSvg(f, p.x, p.y, unit)),
      ].join('');
    })
    .join('\n');
  const h = layout.heightMm + 40;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${layout.widthMm}mm" height="${h}mm" viewBox="0 0 ${layout.widthMm} ${h}" font-family="Arial, sans-serif">`,
    `<title>${esc(title)}</title>`,
    items,
    `<text x="25" y="${layout.heightMm + 20}" font-size="12">${esc(title)} — net part sizes, no kerf applied. Verify against measured material before cutting.${hasFeatures(layout) ? ' Dashed = pocket, red = cut through, green = screw holes. Router bit radius stays in inside corners; round the sheet corners to match.' : ''}</text>`,
    stamp ? `<text x="25" y="${layout.heightMm + 36}" font-size="14" font-weight="bold" fill="#c2410c">${esc(stamp)}</text>` : '',
    `</svg>`,
  ].join('\n');
}

const hasFeatures = (l: SheetLayout) => l.parts.some((p) => p.features?.length);

/** Minimal AutoCAD R12 DXF, millimetres, Y-up. Rectangles on CUT layer, labels on TEXT layer. */
export function layoutToDxf(layout: SheetLayout, unit: LengthUnit, stamp?: string): string {
  const out: string[] = [];
  const push = (...kv: (string | number)[]) => {
    for (const v of kv) out.push(String(v));
  };
  push(0, 'SECTION', 2, 'HEADER', 9, '$INSUNITS', 70, 4, 0, 'ENDSEC');
  push(0, 'SECTION', 2, 'ENTITIES');
  const H = layout.heightMm;
  for (const p of layout.parts) {
    // Flip Y: SVG grows down, DXF grows up.
    const x0 = p.x;
    const y0 = H - p.y - p.heightMm;
    const x1 = x0 + p.widthMm;
    const y1 = y0 + p.heightMm;
    const edges: [number, number, number, number][] = [
      [x0, y0, x1, y0],
      [x1, y0, x1, y1],
      [x1, y1, x0, y1],
      [x0, y1, x0, y0],
    ];
    for (const [ax, ay, bx, by] of edges) {
      push(0, 'LINE', 8, 'CUT', 10, ax.toFixed(3), 20, ay.toFixed(3), 30, 0, 11, bx.toFixed(3), 21, by.toFixed(3), 31, 0);
    }
    for (const f of p.features ?? []) {
      if (f.kind === 'hole') {
        push(0, 'CIRCLE', 8, 'DRILL', 10, (x0 + f.x).toFixed(3), 20, (H - p.y - f.y).toFixed(3), 30, 0, 40, (f.diaMm / 2).toFixed(3));
        continue;
      }
      // Pocket depth goes in the layer name so CAM can assign it; through-cuts share the CUT layer.
      const layer = f.kind === 'pocket' ? `POCKET_${f.depthMm.toFixed(2).replace('.', '_')}MM` : 'CUT';
      const fx0 = x0 + f.x;
      const fy1 = H - p.y - f.y;
      const fy0 = fy1 - f.h;
      const fx1 = fx0 + f.w;
      for (const [ax, ay, bx, by] of [[fx0, fy0, fx1, fy0], [fx1, fy0, fx1, fy1], [fx1, fy1, fx0, fy1], [fx0, fy1, fx0, fy0]] as const) {
        push(0, 'LINE', 8, layer, 10, ax.toFixed(3), 20, ay.toFixed(3), 30, 0, 11, bx.toFixed(3), 21, by.toFixed(3), 31, 0);
      }
    }
    const label = `${p.name}${p.index > 1 ? ` (${p.index})` : ''} ${dim(p.widthMm, unit)} x ${dim(p.heightMm, unit)}`;
    push(0, 'TEXT', 8, 'TEXT', 10, (x0 + 10).toFixed(3), 20, (y0 + 10).toFixed(3), 30, 0, 40, 12, 1, label);
  }
  if (stamp) push(0, 'TEXT', 8, 'NOTES', 10, '0', 20, (-30).toFixed(3), 30, 0, 40, 16, 1, stamp);
  push(0, 'ENDSEC', 0, 'EOF');
  return out.join('\n') + '\n';
}
