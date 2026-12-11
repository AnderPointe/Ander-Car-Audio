import { describe, expect, it } from 'vitest';
import { defaultProject } from '@/store/defaults';
import { parseProject } from '@/store/schema';
import { derive } from '@/store/derive';
import { designEnclosure } from '@/engine';
import { buildBom } from '@/catalog/bom';
import { buildMasterBom, electricalConsumables, enclosureMaterials, ENCLOSURE_WASTE, safeHttpsUrl } from '../master';
import { csvCell, inventoryCsv, materialsCsv, purchasingCsv } from '../csv';
import { exportAvailability } from '../availability';

const withParts = () => {
  const p = defaultProject();
  p.sub.componentId = 'sundown-sa12-v3-d2';
  p.electrical.amps[0]!.componentId = 'sundown-sia-2500d';
  p.components = [{ componentId: 'ds18-pro-x6-4bm', qty: 2 }];
  return p;
};

describe('master BOM', () => {
  it('contains every base BOM line (except the replaced enclosure placeholder) plus consumables', () => {
    const p = withParts();
    const d = derive(p, null);
    const m = buildMasterBom(p, d, designEnclosure(p.enclosure));
    const keys = new Set(m.lines.map((l) => l.key));
    for (const l of buildBom(p, d).lines) expect(keys.has(l.key)).toBe(true);
    expect(m.lines.filter((l) => l.key === 'mdf')).toHaveLength(1);
    expect(m.lines.find((l) => l.key === 'mdf')!.qty).toBeGreaterThan(0);
    expect(m.lines.some((l) => l.key.startsWith('cons:elec:ring:'))).toBe(true);
  });
  it('unknown prices are never zero; totals count only priced lines', () => {
    const p = withParts();
    const m = buildMasterBom(p, derive(p, null), null);
    const unpriced = m.lines.filter((l) => l.unitPrice === null);
    expect(unpriced.every((l) => l.total === null && l.priceStatus === 'missing')).toBe(true);
    expect(m.budget.unpricedCount).toBe(unpriced.length);
    expect(m.budget.complete).toBe(false);
    expect(m.budget.pricedTotal).toBe(Math.round(m.lines.filter((l) => l.total !== null).reduce((t, l) => t + l.total!, 0) * 100) / 100);
  });
  it('catalog lines carry manufacturer, SKU and retailer; retailer is only shown with a price', () => {
    const p = withParts();
    const sub = buildMasterBom(p, derive(p, null), null).lines.find((l) => l.key === 'sub')!;
    expect(sub).toMatchObject({ category: 'components', manufacturer: 'Sundown Audio', basis: 'selected' });
    expect(sub.sku).toBeTruthy();
    for (const l of buildMasterBom(p, derive(p, null), null).lines) if (l.unitPrice === null) expect(l.retailer).toBeNull();
  });
  it('budget: variance is an upper bound while prices are missing; status drives committed spend', () => {
    const p = withParts();
    p.purchasing = { budgetUsd: 500, status: { sub: 'ordered' } };
    const m = buildMasterBom(p, derive(p, null), null);
    const sub = m.lines.find((l) => l.key === 'sub')!;
    expect(sub.status).toBe('ordered');
    expect(m.budget.committedUsd).toBe(sub.total ?? 0);
    expect(m.budget.remainingAtMostUsd).toBe(Math.round((500 - m.budget.pricedTotal) * 100) / 100);
    p.purchasing.budgetUsd = 1;
    expect(buildMasterBom(p, derive(p, null), null).budget.overBudget).toBe(m.budget.pricedTotal > 1);
  });
});

describe('consumables', () => {
  it('two terminals and two heat-shrinks per conductor end, by gauge; fuses follow the engine', () => {
    const p = defaultProject();
    const d = derive(p, null);
    const lines = electricalConsumables(p, d);
    const ring = lines.filter((l) => l.key.startsWith('cons:elec:ring:')).reduce((t, l) => t + l.qty, 0);
    const shrink = lines.filter((l) => l.key.startsWith('cons:elec:shrink:')).reduce((t, l) => t + l.qty, 0);
    const runs = d.mainWire.runs * 2 + d.branches.reduce((t, b) => t + b.runs * 2, 0) + d.big3.runs.length;
    expect(ring).toBe(shrink);
    expect(ring).toBe(2 * runs);
    if (d.mainFuse?.fuseAmps) expect(lines.find((l) => l.key === 'cons:elec:main-fuse')!.label).toContain(`${d.mainFuse.fuseAmps} A`);
    expect(lines.every((l) => l.unitPrice === null)).toBe(true);
    expect(lines.find((l) => l.key === 'cons:elec:speaker-wire')!.note).toMatch(/not modelled/);
  });
  it('a distribution block is only suggested when none is selected', () => {
    const p = defaultProject();
    expect(electricalConsumables(p, derive(p, null)).some((l) => l.key === 'cons:elec:distribution')).toBe(true);
    p.components = [{ componentId: 'smd-double-xl2-alm', qty: 1 }];
    expect(electricalConsumables(p, derive(p, null)).some((l) => l.key === 'cons:elec:distribution')).toBe(false);
  });
  it('enclosure sheets come from the cut-list area plus labelled waste', () => {
    const p = defaultProject();
    const enc = designEnclosure(p.enclosure);
    const area = enc.cutList.reduce((t, c) => t + c.qty * c.widthMm * c.heightMm, 0);
    const sheet = enclosureMaterials(p, enc).find((l) => l.key === 'mdf')!;
    expect(sheet.qty).toBe(Math.max(1, Math.ceil((area * (1 + ENCLOSURE_WASTE)) / (1220 * 2440))));
    expect(sheet.note).toMatch(/planning/);
    expect(enclosureMaterials(p, null)[0]!.qty).toBe(0);
  });
});

describe('CSV', () => {
  it('escapes quotes, commas and newlines, and neutralises spreadsheet formulas', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('-2+3')).toBe("'-2+3");
    expect(csvCell(-2)).toBe('-2');
    expect(csvCell(null)).toBe('');
  });
  it('purchasing CSV leaves unknown prices blank (never 0) and skips owned items', () => {
    const p = withParts();
    p.purchasing = { budgetUsd: null, status: { 'w:main+': 'have' } };
    const m = buildMasterBom(p, derive(p, null), designEnclosure(p.enclosure));
    const csv = purchasingCsv(m.lines);
    const rows = csv.trim().split('\r\n');
    expect(rows[0]).toContain('price_status');
    expect(csv).not.toContain('Main power');
    const missing = rows.filter((r) => r.includes(',missing,'));
    expect(missing.length).toBeGreaterThan(0);
    for (const r of missing) expect(r).toMatch(/,,,missing,/); // empty unit price and total
    expect(inventoryCsv(m.lines).trim().split('\r\n')).toHaveLength(m.lines.length + 1);
    expect(materialsCsv(m.lines)).toContain('Enclosure sheet');
  });
});

describe('export availability', () => {
  const clear = { state: 'clear' as const };
  it('follows the gates and refuses solid formats without validated geometry', () => {
    const a = exportAvailability({ gate: clear, rackGate: { state: 'blocked', blocking: [] }, rackInUse: true, enclosureReady: true });
    expect(a.dxf.map((x) => x.state)).toEqual(['available', 'blocked']);
    expect(a.step[0]!.state).toBe('unsupported');
    expect(a.stl[0]!.state).toBe('unsupported');
    expect(a.csv[0]!.state).toBe('available');
    const noRack = exportAvailability({ gate: { state: 'planning_only', acknowledge: [] }, rackGate: clear, rackInUse: false, enclosureReady: true });
    expect(noRack.svg).toHaveLength(1);
    expect(noRack.svg[0]!.state).toBe('acknowledge');
  });
});

describe('purchasing persistence', () => {
  it('older builds load with an empty purchasing state; bad statuses are rejected', () => {
    const old = defaultProject() as unknown as Record<string, unknown>;
    delete old.purchasing;
    const r = parseProject(old);
    expect(r.ok && r.project.purchasing).toEqual({ budgetUsd: null, status: {} });
    const bad = defaultProject() as unknown as Record<string, unknown>;
    bad.purchasing = { budgetUsd: -5, status: {} };
    expect(parseProject(bad).ok).toBe(false);
    bad.purchasing = { budgetUsd: 10, status: { sub: 'stolen' } };
    expect(parseProject(bad).ok).toBe(false);
  });
});

describe('links', () => {
  it('only https links without credentials are emitted', () => {
    expect(safeHttpsUrl('https://example.com/p?a=1')).toBe('https://example.com/p?a=1');
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'http://example.com', 'https://user:pw@example.com', '//example.com', 'not a url', null]) expect(safeHttpsUrl(bad)).toBeNull();
  });
});
