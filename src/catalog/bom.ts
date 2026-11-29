/**
 * Bill of materials and estimated cost. Every line says whether its price
 * is known and whether it was verified on a page. Unknown prices are never
 * filled in; the total is reported as partial instead.
 */
import type { Awg } from '@/engine';
import type { Derived } from '@/store/derive';
import { BRANCH_GROUND_FT, BRANCH_RUN_FT } from '@/store/derive';
import { rackBom } from '@/rack/bom';
import type { Project } from '@/store/schema';
import { catalog, componentById, type CatalogComponent } from './catalog';

export interface BomLine {
  key: string;
  label: string;
  componentId: string | null;
  qty: number;
  unit: 'each' | 'pair' | 'foot' | 'package';
  unitPrice: number | null;
  total: number | null;
  priceVerified: boolean;
  note?: string;
}

export interface Bom {
  lines: BomLine[];
  pricedTotal: number;
  unpricedCount: number;
  complete: boolean;
}

function line(key: string, c: CatalogComponent | undefined, qty: number, fallbackLabel: string, note?: string): BomLine {
  const unitPrice = c?.price.usd ?? null;
  return {
    key,
    label: c ? `${c.brand} ${c.model}` : fallbackLabel,
    componentId: c?.id ?? null,
    qty,
    unit: c?.price.per ?? 'each',
    unitPrice,
    total: unitPrice !== null ? Math.round(unitPrice * qty * 100) / 100 : null,
    priceVerified: !!c?.price.verifiedAt,
    note,
  };
}

/** Cheapest catalog OFC wire of a gauge, priced per foot. */
export function wireFor(awg: Awg | null, material: 'OFC' | 'CCA'): CatalogComponent | undefined {
  if (!awg || material !== 'OFC') return undefined;
  return catalog()
    .components.filter((c) => c.wire?.awg === awg && c.price.per === 'foot' && c.price.usd !== null)
    .sort((a, b) => a.price.usd! - b.price.usd!)[0];
}

export function buildBom(p: Project, d: Derived): Bom {
  const lines: BomLine[] = [];
  const e = p.electrical;

  if (p.sub.componentId) lines.push(line('sub', componentById(p.sub.componentId), p.enclosure.subs.count, 'Subwoofer'));
  for (const a of e.amps) if (a.componentId) lines.push(line(`amp:${a.id}`, componentById(a.componentId), 1, a.label));
  for (const b of e.batteries) if (b.componentId) lines.push(line(`bat:${b.id}`, componentById(b.componentId), 1, b.label));
  if (e.alternator.componentId) lines.push(line('alt', componentById(e.alternator.componentId), 1, 'Alternator'));
  for (const x of p.components) lines.push(line(`acc:${x.componentId}`, componentById(x.componentId), x.qty, x.componentId));

  // Wire runs, sized by the engine. Quantities in feet, conductors × length.
  const addWire = (key: string, awg: Awg | null, runs: number, ft: number, label: string) => {
    if (!awg || ft <= 0) return;
    const w = wireFor(awg, e.material);
    const qty = Math.round(runs * ft * 10) / 10;
    lines.push({ ...line(key, w, qty, `${awg} AWG ${e.material}`), label: `${label}: ${runs > 1 ? `${runs}× ` : ''}${awg} AWG ${e.material}`, unit: 'foot', note: w ? undefined : 'No catalog wire for this gauge/material' });
  };
  const groundAwg = e.groundAwg === 'match' ? d.mainWire.awg : e.groundAwg;
  const groundRuns = e.groundAwg === 'match' ? d.mainWire.runs : 1;
  addWire('w:main+', d.mainWire.awg, d.mainWire.runs, e.powerRunFt, 'Main power');
  addWire('w:main-', groundAwg as Awg | null, groundRuns, e.groundRunFt, 'Main ground');
  for (const b of d.branches) {
    addWire(`w:${b.ampId}+`, b.awg as Awg | null, b.runs, BRANCH_RUN_FT, `${b.label} power`);
    addWire(`w:${b.ampId}-`, b.awg as Awg | null, b.runs, BRANCH_GROUND_FT, `${b.label} ground`);
  }
  // Always listed: a Big 3 that needs doubled runs must not disappear from the parts list.
  const big3Awg = d.big3.runs[0]?.awg;
  lines.push({
    key: 'w:big3',
    label: big3Awg ? `Big 3 cable (${big3Awg} AWG × 3 runs)` : 'Big 3 cable (doubled runs — no single conductor in this profile carries the alternator)',
    componentId: null, qty: 0, unit: 'foot', unitPrice: null, total: null, priceVerified: false,
    note: 'Run lengths not measured yet',
  });
  lines.push(...rackBom(p.rack));
  lines.push({ key: 'mdf', label: 'Enclosure sheet material', componentId: null, qty: 0, unit: 'each', unitPrice: null, total: null, priceVerified: false, note: 'No priced material source' });

  const priced = lines.filter((l) => l.total !== null);
  return {
    lines,
    pricedTotal: Math.round(priced.reduce((s, l) => s + l.total!, 0) * 100) / 100,
    unpricedCount: lines.length - priced.length,
    complete: priced.length === lines.length,
  };
}
