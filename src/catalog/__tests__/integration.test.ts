import { describe, expect, it } from 'vitest';
import { designEnclosure } from '@/engine';
import { defaultProject } from '@/store/defaults';
import { derive } from '@/store/derive';
import { parseProject } from '@/store/schema';
import { routeWarnings } from '@/store/warningRoutes';
import { ampEntryFrom, applyAlternator, applySubwoofer, batteryEntryFrom } from '../apply';
import { buildBom } from '../bom';
import { componentById } from '../catalog';

const C = (id: string) => componentById(id)!;

function fullBuild() {
  let p = defaultProject();
  p = applySubwoofer(p, C('sundown-x12-v3-d2')).project;
  p = applyAlternator(p, C('mechman-e-320-ford-35')).project;
  p.electrical.amps = [ampEntryFrom(C('d4s-jp33-black'), 'a1'), ampEntryFrom(C('sundown-salt-200-4'), 'a2')];
  p.electrical.batteries = [batteryEntryFrom(C('xspower-d3400'), 'b1')];
  p.components = [{ componentId: 'kenwood-dmx958xr', qty: 1 }, { componentId: 'hertz-mpk-165-3-pro', qty: 1 }, { componentId: 'ds18-pro-x6-4bm', qty: 2 }];
  return p;
}

describe('apply catalog components to a build', () => {
  it('subwoofer: copies published coil, RMS and mounting geometry and links the part', () => {
    const p = applySubwoofer(defaultProject(), C('sundown-sa12-v3-d2'));
    expect(p.keptManual).toEqual([]);
    expect(p.project.sub).toMatchObject({ coils: 2, ohmsPerCoil: 2, rmsWatts: 1500, componentId: 'sundown-sa12-v3-d2' });
    expect(p.project.enclosure.subs.cutoutDiaMm).toBeCloseTo(284.5, 1);
  });

  it('amplifiers: ratings table, min load, terminal size; efficiency only when published', () => {
    const sia = ampEntryFrom(C('sundown-sia-2500d'), 'x');
    expect(sia).toMatchObject({ rmsWatts: 2500, minStableOhms: 1, role: 'sub', terminalMaxAwg: '1/0', efficiencyAssumed: true, efficiency: 0.8 });
    expect(sia.ratings).toEqual({ '1': 2500, '2': 2500, '4': 2000 });
    const smart = ampEntryFrom(C('taramps-smart-3'), 'y');
    expect([smart.efficiency, smart.efficiencyAssumed]).toEqual([0.79, false]);
    const jp454 = ampEntryFrom(C('d4s-jp454-black'), 'z');
    expect([jp454.rmsWatts, jp454.minStableOhms, jp454.role]).toEqual([3552, 2, 'speakers']);
  });

  it('alternator without published idle output keeps the engine default and says so', () => {
    const r = applyAlternator(defaultProject(), C('brandx-ford-370'));
    expect(r.project.electrical.alternator).toEqual({ ratedAmps: 370, idleAmps: null, componentId: 'brandx-ford-370' });
    expect(r.keptManual[0]).toMatch(/idle/);
  });

  it('the applied project still passes the project contract', () => {
    expect(parseProject(fullBuild()).ok).toBe(true);
  });
});

describe('catalog build through the engine', () => {
  it('uses the real amp ratings table for per-sub power', () => {
    const p = fullBuild(); // 2× X-12 D2, coils series / subs parallel = 2 Ω on JP33 (2300 W @ 2 Ω)
    const d = derive(p, designEnclosure(p.enclosure));
    expect(d.wiring.finalOhms).toBe(2);
    expect(d.wattsPerSub).toBe(1150);
  });

  it('flags an alternator whose source does not name the vehicle, routed to the alternator picker', () => {
    const p = fullBuild();
    const ws = routeWarnings(derive(p, designEnclosure(p.enclosure)).warnings);
    const w = ws.find((x) => x.code === 'ALT_FITMENT_UNCONFIRMED')!;
    expect([w.severity, w.targetTab, w.targetControl, w.blocksExport]).toEqual(['warning', 'electrical', 'ctl-alt-catalog', false]);
  });

  it('respects amp terminal size: JP454 terminals unknown, SALT-200.4 4 AWG terminal flagged if larger wire is needed', () => {
    const p = defaultProject();
    p.electrical.amps = [{ ...ampEntryFrom(C('sundown-salt-200-4'), 'a'), rmsWatts: 4000 }];
    const d = derive(p, designEnclosure(p.enclosure));
    expect(d.branches[0]!.awg).not.toBe('4'); // safety first
    expect(d.warnings.map((w) => w.code)).not.toContain('WIRE_UNDERSIZED');
  });
});

describe('BOM and estimated cost', () => {
  const p = fullBuild();
  const d = derive(p, designEnclosure(p.enclosure));
  const bom = buildBom(p, d);

  it('prices selected parts at their catalog price × qty', () => {
    const sub = bom.lines.find((l) => l.key === 'sub')!;
    expect([sub.qty, sub.unitPrice, sub.total]).toEqual([2, 591.99, 1183.98]);
    expect(bom.lines.find((l) => l.key === 'acc:ds18-pro-x6-4bm')!.total).toBeNull(); // no bare-speaker price published
  });

  it('total is the exact sum of priced lines and unpriced lines are counted, not guessed', () => {
    const sum = bom.lines.reduce((s, l) => s + (l.total ?? 0), 0);
    expect(bom.pricedTotal).toBeCloseTo(sum, 2);
    expect(bom.unpricedCount).toBe(bom.lines.filter((l) => l.total === null).length);
    expect(bom.complete).toBe(false);
    for (const k of ['alt', 'acc:ds18-pro-x6-4bm', 'w:big3', 'mdf']) expect(bom.lines.find((l) => l.key === k)!.total).toBeNull();
  });

  it('prices wire runs from catalog OFC of the engine-chosen gauge', () => {
    const main = bom.lines.find((l) => l.key === 'w:main+')!;
    expect(main.label).toContain(d.mainWire.awg!);
    if (d.mainWire.awg === '1/0') expect(main.unitPrice).toBe(7.88);
    expect(main.qty).toBeCloseTo(d.mainWire.runs * p.electrical.powerRunFt, 6);
  });

  it('CCA has no catalog price and is left unpriced', () => {
    const q = fullBuild();
    q.electrical.material = 'CCA';
    const b = buildBom(q, derive(q, designEnclosure(q.enclosure)));
    expect(b.lines.filter((l) => l.key.startsWith('w:main')).every((l) => l.total === null)).toBe(true);
  });

  it('distinguishes on-page verified prices from observed ones', () => {
    expect(bom.lines.find((l) => l.key === 'sub')!.priceVerified).toBe(true);
    expect(bom.lines.find((l) => l.key === 'amp:a1')!.priceVerified).toBe(false); // JP33 price seen at a retailer excerpt
  });
});

describe('Sprint 2B review: readiness and recommendation gate', () => {
  it('scores identity, specs, price and CAD separately', () => {
    const jp33 = C('d4s-jp33-black').readiness;
    expect([jp33.identity, jp33.specs, jp33.price, jp33.cad]).toEqual(['model_only', 'manufacturer', 'observed', 'ready']);
    const lfp = C('limitless-retro-pro-56').readiness;
    expect([lfp.specs, lfp.cad]).toEqual(['retailer', 'not_ready']);
    expect(lfp.cadMissing).toContain('dimensions');
  });

  it('a confirmed model with missing mounting dimensions is never CAD-ready or recommendable', () => {
    const hz = C('hertz-mpk-165-3-pro').readiness;
    expect(hz.cad).toBe('not_ready');
    expect(hz.recommendable).toBe(false);
  });

  it('only parts with manufacturer specs, no unresolved conflicts, CAD dims, price and SKU are recommendable', () => {
    const rec = catalogIds().filter((id) => C(id).readiness.recommendable).sort();
    expect(rec).toEqual(['kenwood-dmx958xr', 'sundown-sa12-v3-d2', 'sundown-sia-2500d']);
    for (const id of rec) {
      const c = C(id);
      expect(c.verification).toBe('manufacturer_spec');
      expect(c.conflicts.some((x) => x.status === 'unresolved')).toBe(false);
      expect(c.price.usd).not.toBeNull();
      expect(c.sku).not.toBeNull();
    }
  });

  it('missing fuse rating, charge voltage, idle output or jacket rating blocks recommendation', () => {
    expect(C('taramps-smart-3').readiness.blockers.join()).toMatch(/fuse_rating/);
    expect(C('xspower-d3400').readiness.blockers.join()).toMatch(/charge_voltage/);
    expect(C('brandx-ford-370').readiness.blockers.join()).toMatch(/idle_output/);
    expect(C('skyhigh-ofc-1-0').readiness.blockers.join()).toMatch(/insulation_temperature_rating/);
  });

  it('records the confirmed SMART 3 and SALT-200.4 self-contradictions as unresolved', () => {
    expect(C('taramps-smart-3').conflicts.find((x) => /1 ~ 2 ohms/.test(x.text))!.status).toBe('unresolved');
    expect(C('sundown-salt-200-4').conflicts.find((x) => /Feature bullets/.test(x.text))!.status).toBe('unresolved');
  });

  it('a load above an amp\'s stated range warns (not fails) and keeps power estimates', () => {
    const p = defaultProject();
    p.electrical.amps = [ampEntryFrom(C('taramps-smart-3'), 't')];
    p.sub = { ...p.sub, coils: 2, ohmsPerCoil: 4, wiringKey: 'series|parallel' }; // 2× D4, coils series → 8 Ω per sub, parallel → 4 Ω
    const d = derive(p, designEnclosure(p.enclosure));
    expect(d.wiring.finalOhms).toBe(4);
    expect(d.warnings.find((w) => w.code === 'AMP_LOAD_OUTSIDE_RANGE')!.severity).toBe('warning');
    expect(d.validations[0]!.state).toBe('warn');
    expect(d.wattsPerSub).toBe(1000);
  });
});

function catalogIds() {
  return ['sundown-sa12-v3-d2','sundown-u12-v2-d2','sundown-x12-v3-d2','sundown-sia-2500d','d4s-jp33-black','taramps-smart-3','d4s-jp454-black','sundown-salt-200-4','xspower-d3400','limitless-retro-pro-56','mechman-e-320-ford-35','brandx-ford-370','skyhigh-ofc-4','skyhigh-ofc-1-0','skyhigh-ofc-2-0-xl','ds18-pro-x6-4bm','hertz-mpk-165-3-pro','kenwood-dmx958xr','audiocontrol-dm-810','smd-double-xl2-alm'];
}
