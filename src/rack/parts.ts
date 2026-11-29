/**
 * Creating rack placements. Catalog parts copy their PUBLISHED dimensions
 * and are labelled by the catalog's verification; nothing else is inferred
 * (hole patterns are never published in the catalog, so they start null).
 * Generic parts are placeholders marked `estimated` until the user enters
 * measured sizes.
 */
import type { CatalogComponent } from '@/catalog/catalog';
import type { RackPlacement } from '@/store/schema';
import { PLANNING } from './materials';

export type RackKind = RackPlacement['kind'];

export const KIND_LABEL: Record<RackKind, string> = {
  amp: 'Amplifier',
  dsp: 'DSP',
  battery: 'Battery',
  fuse_holder: 'Fuse holder',
  distribution: 'Distribution block',
  other: 'Other part',
};

/** Placeholder sizes for generic parts — deliberately round, always `estimated`. */
const PLACEHOLDER_MM: Record<RackKind, { w: number; l: number; h: number }> = {
  amp: { w: 300, l: 200, h: 60 },
  dsp: { w: 180, l: 120, h: 40 },
  battery: { w: 260, l: 170, h: 200 },
  fuse_holder: { w: 100, l: 60, h: 40 },
  distribution: { w: 120, l: 70, h: 40 },
  other: { w: 100, l: 100, h: 50 },
};

export function kindForCategory(c: CatalogComponent['category']): RackKind | null {
  if (c === 'amp_mono' || c === 'amp_multi') return 'amp';
  if (c === 'dsp') return 'dsp';
  if (c === 'battery') return 'battery';
  if (c === 'distribution') return 'distribution';
  return null;
}

const base = (id: string, kind: RackKind) => ({
  id,
  kind,
  xMm: 0,
  yMm: 0,
  rotation: 0 as const,
  recessMm: 0,
  ventClearanceMm: PLANNING.ventClearanceMm[kind],
  ventSource: 'planning_default' as const,
  terminalSide: 'south' as const,
  terminalAccessMm: PLANNING.terminalAccessMm,
  holePattern: null,
});

export function partFromCatalog(c: CatalogComponent, id: string): RackPlacement | null {
  const kind = kindForCategory(c.category);
  if (!kind || !c.dimensionsMm) return null; // no published size → cannot place as a sized part
  return {
    ...base(id, kind),
    componentId: c.id,
    label: `${c.brand} ${c.model}`.slice(0, 80),
    // Catalog L is the long horizontal axis → panel X; W → panel Y; H → height.
    sizeMm: { w: c.dimensionsMm.l, l: c.dimensionsMm.w, h: c.dimensionsMm.h },
    dimsSource: c.verification === 'manufacturer_spec' ? 'manufacturer' : 'retailer',
  };
}

export function genericPart(kind: RackKind, id: string): RackPlacement {
  return { ...base(id, kind), componentId: null, label: KIND_LABEL[kind], sizeMm: { ...PLACEHOLDER_MM[kind] }, dimsSource: 'estimated' };
}

/** First free grid spot (scanning rows) where the part's body fits on the panel without overlapping others. */
export function findFreeSpot(
  part: RackPlacement,
  panel: { w: number; d: number },
  others: { x0: number; y0: number; x1: number; y1: number }[],
  grid: number,
): { x: number; y: number } {
  const step = Math.max(grid, 10);
  const pw = part.rotation % 180 ? part.sizeMm.l : part.sizeMm.w;
  const pl = part.rotation % 180 ? part.sizeMm.w : part.sizeMm.l;
  for (let y = panel.d / 2 - pl / 2; y >= -panel.d / 2 + pl / 2; y -= step)
    for (let x = -panel.w / 2 + pw / 2; x <= panel.w / 2 - pw / 2; x += step) {
      const r = { x0: x - pw / 2, y0: y - pl / 2, x1: x + pw / 2, y1: y + pl / 2 };
      if (!others.some((o) => r.x0 < o.x1 && o.x0 < r.x1 && r.y0 < o.y1 && o.y0 < r.y1)) return { x: Math.round(x), y: Math.round(y) };
    }
  return { x: 0, y: 0 };
}
