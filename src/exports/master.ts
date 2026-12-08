/**
 * Master bill of materials (Sprint 3C). Pure.
 *
 * Builds on the existing BOM (catalog parts, engine-sized wire, rack lines)
 * and adds the consumables the design implies: fuses and holders from the
 * engine's fuse sizing, ring terminals and heat-shrink per conductor end,
 * loom, a firewall grommet, enclosure sheet goods from the cut list, and
 * joinery. Quantities are derived; prices are never invented — a line with
 * no verified catalog price stays unpriced and is counted as such.
 */
import type { EnclosureResult } from '@/engine';
import { buildBom, type BomLine } from '@/catalog/bom';
import { componentById, type CatalogComponent } from '@/catalog/catalog';
import type { Derived } from '@/store/derive';
import type { Project } from '@/store/schema';
import { SHEET_MM } from '@/rack/materials';

export type MasterCategory = 'components' | 'wiring' | 'fabrication' | 'hardware';
export const CATEGORY_LABEL: Record<MasterCategory, string> = {
  components: 'Components',
  wiring: 'Wiring & Electrical',
  fabrication: 'Fabrication Materials',
  hardware: 'Hardware & Accessories',
};

export type PurchaseStatus = 'needed' | 'ordered' | 'have';
export type PriceStatus = 'verified' | 'unverified' | 'missing';

export interface MasterLine extends BomLine {
  category: MasterCategory;
  manufacturer: string | null;
  model: string | null;
  sku: string | null;
  retailer: string | null;
  url: string | null;
  priceVerifiedAt: string | null;
  priceStatus: PriceStatus;
  status: PurchaseStatus;
  /** How the quantity was obtained. */
  basis: 'selected' | 'engine' | 'derived' | 'planning';
}

export interface Budget {
  targetUsd: number | null;
  pricedTotal: number;
  unpricedCount: number;
  /** Priced lines already ordered or in hand. */
  committedUsd: number;
  /** Lower bound on remaining budget — unpriced lines can only reduce it. */
  remainingAtMostUsd: number | null;
  overBudget: boolean;
  complete: boolean;
}

export interface MasterBom {
  lines: MasterLine[];
  budget: Budget;
}

const SHEET_AREA = SHEET_MM.w * SHEET_MM.l;
export const ENCLOSURE_WASTE = 0.15;
const r2 = (n: number) => Math.round(n * 100) / 100;

function categorize(key: string): MasterCategory {
  if (key.startsWith('w:') || key.startsWith('cons:elec')) return 'wiring';
  if (key === 'mdf' || key === 'rack:panel' || key.startsWith('fab:')) return 'fabrication';
  if (key.startsWith('rack:') || key.startsWith('cons:hw')) return 'hardware';
  return 'components';
}

const blank = (key: string, label: string, qty: number, unit: BomLine['unit'], basis: MasterLine['basis'], note?: string): BomLine & { basis: MasterLine['basis'] } => ({
  key, label, componentId: null, qty, unit, unitPrice: null, total: null, priceVerified: false, note, basis,
});

/** Consumables implied by the engine's wiring and fuse results. */
export function electricalConsumables(p: Project, d: Derived): (BomLine & { basis: MasterLine['basis'] })[] {
  const out: (BomLine & { basis: MasterLine['basis'] })[] = [];
  const e = p.electrical;
  const terminals = new Map<string, number>();
  const addEnds = (awg: string | null, runs: number) => {
    if (!awg || runs <= 0) return;
    terminals.set(awg, (terminals.get(awg) ?? 0) + 2 * runs);
  };
  const groundAwg = e.groundAwg === 'match' ? d.mainWire.awg : e.groundAwg;
  addEnds(d.mainWire.awg, d.mainWire.runs);
  addEnds(groundAwg, e.groundAwg === 'match' ? d.mainWire.runs : 1);
  for (const b of d.branches) {
    addEnds(b.awg, b.runs);
    addEnds(b.awg, b.runs);
  }
  for (const r of d.big3.runs) addEnds(r.awg, 1);

  if (d.mainFuse?.fuseAmps) {
    out.push(blank('cons:elec:main-fuse', `Main fuse ${d.mainFuse.fuseAmps} A (as close to the battery as practical)`, d.mainWire.runs, 'each', 'engine'));
    out.push(blank('cons:elec:main-fuse-holder', `Main fuse holder for ${d.mainWire.awg ?? '—'} AWG`, d.mainWire.runs, 'each', 'engine', 'Must accept the main cable gauge'));
  }
  const fused = d.branches.filter((b) => b.fuseAmps);
  for (const b of fused) out.push(blank(`cons:elec:fuse:${b.ampId}`, `${b.label} fuse ${b.fuseAmps} A`, 1, 'each', 'engine'));
  const hasDistribution = p.components.some((c) => componentById(c.componentId)?.category === 'distribution');
  if (d.branches.length > 1 && !hasDistribution)
    out.push(blank('cons:elec:distribution', `Fused distribution block, ${d.branches.length} outputs`, 1, 'each', 'derived', 'None selected from the catalog'));
  for (const [awg, n] of [...terminals.entries()].sort()) {
    out.push(blank(`cons:elec:ring:${awg}`, `Ring terminals, ${awg} AWG`, n, 'each', 'derived', 'One per conductor end; size the stud to each device'));
    out.push(blank(`cons:elec:shrink:${awg}`, `Adhesive heat-shrink, ${awg} AWG`, n, 'each', 'derived'));
  }
  const powerFt = d.mainWire.runs * e.powerRunFt + d.branches.reduce((t, b) => t + b.runs * 3, 0);
  if (powerFt > 0) out.push(blank('cons:elec:loom', 'Split loom for power runs', Math.ceil(powerFt), 'foot', 'derived'));
  out.push(blank('cons:elec:grommet', 'Firewall grommet for the main power run', 1, 'each', 'derived'));
  out.push(blank('cons:elec:speaker-wire', 'Speaker wire', 0, 'foot', 'derived', 'Speaker run lengths are not modelled yet — measure'));
  return out;
}

/** Sheet goods and joinery for the enclosure, from the solver's cut list. */
export function enclosureMaterials(p: Project, enc: EnclosureResult | null): (BomLine & { basis: MasterLine['basis'] })[] {
  if (!enc) return [blank('mdf', 'Enclosure sheet material', 0, 'each', 'derived', 'Waiting for the enclosure solver')];
  const area = enc.cutList.reduce((t, c) => t + c.qty * c.widthMm * c.heightMm, 0);
  const sheets = Math.max(1, Math.ceil((area * (1 + ENCLOSURE_WASTE)) / SHEET_AREA));
  const { width: W, height: H, depth: D } = p.enclosure.externalMm;
  const jointMm = 4 * (W + H + D);
  return [
    blank('mdf', `Enclosure sheet, ${p.enclosure.materialMm} mm (1220 × 2440 mm)`, sheets, 'each', 'planning', `${(area / 1e6).toFixed(2)} m² of panels + ${ENCLOSURE_WASTE * 100}% kerf/waste (planning)`),
    blank('fab:glue', 'Wood glue', 1, 'package', 'planning', `${(jointMm / 1000).toFixed(1)} m of joints`),
    blank('fab:screws', 'Wood screws for enclosure joints', Math.ceil(jointMm / 150), 'each', 'planning', 'One per 150 mm of joint (planning rule)'),
    blank('fab:sealant', 'Silicone/acrylic sealant for internal seams', 1, 'package', 'planning'),
    blank('fab:terminal-cup', 'Speaker terminal cup', 1, 'each', 'derived'),
  ];
}

/** Only absolute https links leave the app (no javascript:, data:, http:). */
export function safeHttpsUrl(u: string | null | undefined): string | null {
  if (!u) return null;
  try {
    const x = new URL(u);
    return x.protocol === 'https:' && !x.username && !x.password ? x.toString() : null;
  } catch {
    return null;
  }
}

function enrich(l: BomLine & { basis?: MasterLine['basis'] }, status: Record<string, PurchaseStatus>): MasterLine {
  const c: CatalogComponent | undefined = l.componentId ? componentById(l.componentId) : undefined;
  const priceStatus: PriceStatus = l.unitPrice === null ? 'missing' : l.priceVerified ? 'verified' : 'unverified';
  return {
    ...l,
    category: categorize(l.key),
    manufacturer: c?.brand ?? null,
    model: c?.model ?? null,
    sku: c?.sku ?? null,
    retailer: c && l.unitPrice !== null ? c.price.retailer : null,
    url: safeHttpsUrl(c?.price.url),
    priceVerifiedAt: c?.price.verifiedAt ?? null,
    priceStatus,
    status: status[l.key] ?? 'needed',
    basis: l.basis ?? (l.componentId ? 'selected' : l.key.startsWith('w:') ? 'engine' : 'derived'),
  };
}

export function buildMasterBom(p: Project, d: Derived, enc: EnclosureResult | null): MasterBom {
  const base = buildBom(p, d).lines.filter((l) => l.key !== 'mdf');
  const lines = [...base, ...electricalConsumables(p, d), ...enclosureMaterials(p, enc)].map((l) => enrich(l, p.purchasing.status));
  const priced = lines.filter((l) => l.total !== null);
  const pricedTotal = r2(priced.reduce((t, l) => t + l.total!, 0));
  const committedUsd = r2(priced.filter((l) => l.status !== 'needed').reduce((t, l) => t + l.total!, 0));
  const target = p.purchasing.budgetUsd;
  return {
    lines,
    budget: {
      targetUsd: target,
      pricedTotal,
      unpricedCount: lines.length - priced.length,
      committedUsd,
      remainingAtMostUsd: target === null ? null : r2(target - pricedTotal),
      overBudget: target !== null && pricedTotal > target,
      complete: priced.length === lines.length,
    },
  };
}
