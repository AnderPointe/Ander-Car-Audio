/**
 * Rack material and hardware lines. Quantities are computed; prices are
 * never invented (unitPrice null → counted as unpriced in the BOM total).
 */
import type { BomLine } from '@/catalog/bom';
import type { Rack } from '@/store/schema';
import { MATERIALS, SHEET_MM } from './materials';

const line = (key: string, label: string, qty: number, unit: BomLine['unit'], note?: string): BomLine => ({
  key: `rack:${key}`, label, componentId: null, qty, unit, unitPrice: null, total: null, priceVerified: false, note,
});

export function rackBom(rack: Rack): BomLine[] {
  if (!rack.enabled) return [];
  const m = MATERIALS[rack.material];
  const panelArea = rack.widthMm * rack.depthMm;
  const trimArea = rack.raisedPanel.enabled ? 2 * (rack.widthMm + rack.depthMm) * rack.raisedPanel.heightMm : 0;
  const fitsOneSheet = (rack.widthMm <= SHEET_MM.w && rack.depthMm <= SHEET_MM.l) || (rack.widthMm <= SHEET_MM.l && rack.depthMm <= SHEET_MM.w);
  const sheets = Math.max(1, Math.ceil((panelArea + trimArea) / (SHEET_MM.w * SHEET_MM.l)));
  const lines: BomLine[] = [
    line('panel', `${m.label} ${rack.thicknessMm} mm sheet (1220 × 2440 mm)`, sheets, 'each', fitsOneSheet ? undefined : 'Panel is larger than one sheet: needs a joint or a larger sheet'),
  ];
  // Standoffs: four corners, plus one per 400 mm of edge beyond the first span.
  const perEdge = (len: number) => Math.max(0, Math.ceil(len / 400) - 1);
  const standoffs = rack.standoffMm > 0 ? 4 + 2 * perEdge(rack.widthMm) + 2 * perEdge(rack.depthMm) : 0;
  if (standoffs) lines.push(line('standoffs', `Standoffs, ${rack.standoffMm} mm`, standoffs, 'each', 'Spacing ≤ 400 mm along each edge (planning rule)'));
  const verifiedHoles = rack.placements.filter((p) => p.holePattern).length;
  const unknownHoles = rack.placements.length - verifiedHoles;
  if (verifiedHoles) lines.push(line('fasteners', 'Component fasteners (4 per part with a verified hole pattern)', verifiedHoles * 4, 'each', 'Size to the hole diameter on the drawing'));
  if (unknownHoles) lines.push(line('fasteners-tbd', `Fasteners for ${unknownHoles} part(s) without published holes`, unknownHoles, 'package', 'Quantity/size TBD: measure the unit'));
  if (rack.channels.length) lines.push(line('loom', 'Split loom / grommets for routed channels', rack.channels.length, 'package'));
  if (rack.acrylicAccent.enabled) {
    const ft = Math.ceil((2 * (rack.widthMm + rack.depthMm)) / 304.8);
    lines.push(line('led', 'LED strip for acrylic accent (perimeter)', ft, 'foot', 'Fuse the LED feed separately'));
  }
  return lines;
}
