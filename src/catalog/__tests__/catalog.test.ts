import { describe, expect, it } from 'vitest';
import { analyzeSystem, designEnclosure, inToMm, summarizeBank } from '@/engine';
import { catalog, componentProxy, loadCatalog, normalize } from '../catalog';
import { SOURCE_CATALOG, type SourceComponent } from '../source';
import { toCsv, CSV_COLUMNS } from '../export';

const byId = (id: string) => catalog().components.find((c) => c.id === id)!;

describe('catalog integrity', () => {
  it('accepts exactly 20 records and rejects none', () => {
    const { components, rejected } = catalog();
    expect(rejected).toEqual([]);
    expect(components).toHaveLength(20);
  });

  it('covers every Sprint 2B product family slot', () => {
    const count = (cat: string) => catalog().components.filter((c) => c.category === cat).length;
    expect([count('subwoofer'), count('amp_mono'), count('amp_multi'), count('battery'), count('alternator'), count('wiring'), count('speaker'), count('head_unit'), count('dsp'), count('distribution')])
      .toEqual([3, 3, 2, 2, 2, 3, 2, 1, 1, 1]);
  });

  it('derives verification from evidence, never from the source file', () => {
    for (const c of catalog().components) {
      expect(c.verification === 'manufacturer_spec').toBe(c.spec.type === 'manufacturer' && c.spec.evidence === 'page_fetched');
    }
  });

  it('only marks a price verified when it was read on an opened page', () => {
    for (const c of catalog().components) if (c.price.verifiedAt) expect(c.price.evidence).toBe('page_fetched');
  });

  it('every record lists missing fields honestly (3D assets and images are never claimed)', () => {
    for (const c of catalog().components) {
      expect(c.missingFields).toContain('model_3d');
      expect(c.missingFields).toContain('image');
    }
    expect(byId('limitless-retro-pro-56').missingFields).toContain('dimensions');
    expect(byId('brandx-ford-370').missingFields).toEqual(expect.arrayContaining(['idle_output', 'fitment_2018_expedition_confirmed']));
  });
});

describe('duplicate and invalid rejection', () => {
  const sa = SOURCE_CATALOG.find((s) => s.id === 'sundown-sa12-v3-d2')!;

  it('rejects duplicate id, duplicate brand+model and duplicate SKU', () => {
    const l = loadCatalog([
      sa,
      { ...sa },
      { ...sa, id: 'other-id' },
      { ...sa, id: 'third-id', model: 'Renamed' },
    ] as SourceComponent[]);
    expect(l.components).toHaveLength(1);
    expect(l.rejected.map((r) => r.reason)).toEqual([expect.stringContaining('duplicate (id:'), expect.stringContaining('duplicate (bm:'), expect.stringContaining('duplicate (sku:')]);
  });

  it('rejects impossible geometry, bad ids and non-https sources', () => {
    const bad = [
      { ...sa, id: 'bad-cutout', sku: 'X1', model: 'm1', cutoutIn: 14 },
      { ...sa, id: 'Bad ID', sku: 'X2', model: 'm2' },
      { ...sa, id: 'bad-url', sku: 'X3', model: 'm3', spec: { ...sa.spec, url: 'http://example.com' } },
      { ...sa, id: 'bad-rms', sku: 'X4', model: 'm4', rmsW: 0 },
    ] as SourceComponent[];
    expect(loadCatalog(bad).rejected).toHaveLength(4);
  });
});

describe('unit conversion', () => {
  it('converts published inches / ft³ / lb exactly', () => {
    const sa = byId('sundown-sa12-v3-d2').sub!;
    expect(sa.cutoutDiaMm).toBeCloseTo(inToMm(11.2), 1);
    expect(sa.mountDepthMm).toBeCloseTo(213.4, 1);
    expect(sa.displacementL).toBeCloseTo(5.097, 3);
    expect(byId('xspower-d3400').weightKg).toBeCloseTo(22.67, 2);
    expect(byId('taramps-smart-3').dimensionsMm).toEqual({ l: 238, w: 228, h: 70 });
  });
});

describe('catalog → engine', () => {
  it('real subwoofer specs drive the enclosure solver', () => {
    const sub = byId('sundown-x12-v3-d2').sub!;
    const r = designEnclosure({
      externalMm: { width: 914.4, height: 381, depth: 508 },
      subs: { count: 2, displacementL: sub.displacementL!, mountDepthMm: sub.mountDepthMm!, cutoutDiaMm: sub.cutoutDiaMm! },
      port: { type: 'slot', widthMm: 76.2, tuningHz: 32 },
    });
    // 9.67" mount depth fits a 20"-deep box; both cutouts fit a 36" baffle beside a 3" slot.
    expect(r.warnings.filter((w) => w.severity === 'critical')).toHaveLength(0);
  });

  it('a 12" sub with 9.67" depth is rejected in a 9"-deep box', () => {
    const sub = byId('sundown-x12-v3-d2').sub!;
    const r = designEnclosure({
      externalMm: { width: 914.4, height: 381, depth: inToMm(9) },
      subs: { count: 1, displacementL: sub.displacementL!, mountDepthMm: sub.mountDepthMm!, cutoutDiaMm: sub.cutoutDiaMm! },
      port: { type: 'sealed' },
    });
    expect(r.warnings.map((w) => w.code)).toContain('MOUNT_DEPTH');
  });

  it('pairing the AGM and LiFePO4 batteries is flagged, never treated as compatible', () => {
    const agm = byId('xspower-d3400').battery!;
    const lfp = byId('limitless-retro-pro-56').battery!;
    const bank = summarizeBank([
      { chemistry: agm.chemistry, ampHours: agm.ampHours },
      { chemistry: lfp.chemistry, ampHours: lfp.ampHours },
    ]);
    expect(bank.warnings.map((w) => w.code)).toContain('MIXED_CHEMISTRY');
  });

  it('alternator without published idle output falls back to the conservative 55% rule', () => {
    const bx = byId('brandx-ford-370').alternator!;
    const s = analyzeSystem({ amps: [], profile: 'daily_music', rpm: 'idle', alternator: { ratedAmps: bx.ratedAmps, idleAmps: bx.idleAmps ?? undefined }, batteries: [], vehicleBaseLoadAmps: 0 });
    expect(s.alternatorAmps).toBeCloseTo(370 * 0.55 * 0.9, 6);
  });
});

describe('dimensional proxies', () => {
  it('builds proxies only from published dimensions, labelled as proxies', () => {
    const p = componentProxy(byId('sundown-sia-2500d'))!;
    expect(p.shape).toBe('box');
    expect(p.sizeMm[0]).toBeCloseTo(inToMm(7.28), 1);
    expect(p.label).toMatch(/not a manufacturer 3D model/);
    expect(componentProxy(byId('limitless-retro-pro-56'))).toBeNull(); // dims unpublished
    expect(componentProxy(byId('mechman-e-320-ford-35'))).toBeNull();
  });
});

describe('CSV export', () => {
  it('has one header and one line per record with every column', () => {
    const csv = toCsv(catalog().components);
    const lines = csv.trim().split('\n');
    expect(lines[0]).toBe(CSV_COLUMNS.join(','));
    expect(lines).toHaveLength(21);
  });
  it('is deterministic', () => {
    expect(toCsv(catalog().components)).toBe(toCsv(loadCatalog().components));
  });
});

it('normalize does not mutate the source', () => {
  const s = structuredClone(SOURCE_CATALOG[0]!);
  normalize(SOURCE_CATALOG[0]!);
  expect(SOURCE_CATALOG[0]).toEqual(s);
});
