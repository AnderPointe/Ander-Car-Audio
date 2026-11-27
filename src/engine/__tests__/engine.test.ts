import { describe, expect, it } from 'vitest';
import {
  AWG_AREA_MM2,
  checkGrounding,
  wireAmpacity,
  alternatorOutput,
  ampCurrentDraw,
  analyzeSystem,
  planBig3,
  recommendFuse,
  recommendWire,
  summarizeBank,
  voltageDrop,
} from '../electrical';
import { ampPowerAt, combine, matchAmpToSubs, wiringOptions, type AmpSpec } from '../impedance';
import { designEnclosure, grossInternal, portEffectiveLength, tuningFrequency, volumeL, END_CORRECTION } from '../enclosure';
import { checkAmpLoad, checkBudget, checkFit, guideTags, isBuildable } from '../compatibility';
import { enclosureGeometry } from '../geometry';
import { layoutParts, layoutToDxf, layoutToSvg } from '../fabrication';
import { createLatestGate } from '../latest';
import { ft3ToL, inToMm, lToFt3, mmToIn } from '../units';

const codes = (ws: { code: string }[]) => ws.map((w) => w.code);

// ---------------------------------------------------------------------------
describe('electrical', () => {
  it('computes amp draw by duty profile', () => {
    expect(ampCurrentDraw({ rmsWatts: 2000, efficiency: 0.8 }, 'full_tilt')).toBeCloseTo(181.16, 1);
    expect(ampCurrentDraw({ rmsWatts: 2000, efficiency: 0.8 }, 'daily_music')).toBeCloseTo(22.64, 1);
  });

  it('rejects bad efficiency', () => {
    expect(() => ampCurrentDraw({ rmsWatts: 100, efficiency: 0 }, 'full_tilt')).toThrow();
  });

  it('derates alternator output at idle', () => {
    expect(alternatorOutput({ ratedAmps: 240 }, 'idle')).toBeCloseTo(118.8, 1);
    expect(alternatorOutput({ ratedAmps: 370, idleAmps: 250 }, 'idle')).toBeCloseTo(225, 1);
    expect(alternatorOutput({ ratedAmps: 370, idleAmps: 250 }, 'cruise')).toBeCloseTo(333, 1);
  });

  it('flags a deficit and estimates reserve time', () => {
    const s = analyzeSystem({
      amps: [{ rmsWatts: 3000, efficiency: 0.8 }],
      profile: 'full_tilt',
      rpm: 'idle',
      alternator: { ratedAmps: 240 },
      batteries: [{ chemistry: 'AGM', ampHours: 100 }],
    });
    expect(s.deficitAmps).toBeCloseTo(212.9, 0);
    expect(s.reserveMinutes).toBeCloseTo(14.09, 1);
    expect(s.sourceVolts).toBe(12.3);
    expect(codes(s.warnings)).toContain('ELECTRICAL_DEFICIT');
  });

  it('reports no deficit when an HO alternator covers daily listening', () => {
    const s = analyzeSystem({
      amps: [{ rmsWatts: 3000, efficiency: 0.8 }],
      profile: 'daily_music',
      rpm: 'idle',
      alternator: { ratedAmps: 370, idleAmps: 250 },
      batteries: [{ chemistry: 'LTO', ampHours: 40 }],
    });
    expect(s.deficitAmps).toBeLessThan(0);
    expect(s.reserveMinutes).toBeNull();
    expect(s.warnings).toHaveLength(0);
  });

  it('warns on mixed battery chemistry', () => {
    const b = summarizeBank([
      { chemistry: 'AGM', ampHours: 100 },
      { chemistry: 'LiFePO4', ampHours: 100 },
    ]);
    expect(b.usableAh).toBeCloseTo(140);
    expect(codes(b.warnings)).toContain('MIXED_CHEMISTRY');
  });

  it('computes round-trip voltage drop', () => {
    expect(voltageDrop({ currentAmps: 200, powerLengthFt: 17, groundLengthFt: 2, awg: '1/0' })).toBeCloseTo(0.3735, 3);
    const cca = voltageDrop({ currentAmps: 200, powerLengthFt: 17, groundLengthFt: 2, awg: '1/0', material: 'CCA' });
    expect(cca).toBeCloseTo(0.3735 * 1.55, 3);
  });

  it('recommends the smallest wire meeting ampacity and drop', () => {
    expect(recommendWire(200, 17, 2).awg).toBe('1/0');
    // Sprint 2B: 2/0 through the engine bay is 280 A (ABYC 330 × 0.85), so 300 A needs 2× 1/0.
    const r300 = recommendWire(300, 17, 2);
    expect([r300.awg, r300.runs]).toEqual(['1/0', 2]);
    const doubled = recommendWire(400, 17, 2);
    expect([doubled.awg, doubled.runs]).toEqual(['1/0', 2]);
    expect(doubled.dropVolts).toBeCloseTo((400 * 0.0000983 * 19) / 2, 4);
    expect(codes(doubled.warnings)).toContain('PARALLEL_RUNS');
    expect(recommendFuse(400, '1/0', 'OFC', 2).fuseAmps).toBe(200);
    // Beyond Car Audio Standard the engine widens to the full range instead of undersizing.
    const big = recommendWire(800, 17, 2);
    expect([big.awg, big.runs, big.outsideProfile]).toEqual(['2/0', 3, true]);
    const tooBig = recommendWire(2000, 17, 2);
    expect(tooBig.awg).toBeNull();
    expect(codes(tooBig.warnings)).toContain('WIRE_UNDERSIZED');
  });

  it('sizes fuses to protect the wire', () => {
    expect(recommendFuse(181, '1/0').fuseAmps).toBe(200);
    const bad = recommendFuse(300, '4');
    expect(bad.fuseAmps).toBe(100);
    expect(codes(bad.warnings)).toContain('FUSE_WIRE_MISMATCH');
  });

  it('plans the Big 3 with the battery sensor warning', () => {
    const p = planBig3({ alternatorRatedAmps: 240, hasBatteryMonitorSensor: true });
    expect(p.runs.every((r) => r.awg === '1/0')).toBe(true);
    // Sprint 2B: 1/0 in the engine bay is rated 242 A, so the largest fuse that protects it is 225 A (was 250 A).
    expect(p.altRunFuseAmps).toBe(225);
    expect(codes(p.warnings)).toContain('BMS_SENSOR_LOOP');
    expect(p.warnings.find((w) => w.code === 'BMS_SENSOR_LOOP')!.severity).toBe('warning');
    expect(planBig3({ alternatorRatedAmps: 400, hasBatteryMonitorSensor: false }).runs[0]!.awg).toBeNull();
  });
});

// ---------------------------------------------------------------------------
describe('impedance', () => {
  const amp: AmpSpec = { ratings: { 1: 3000, 2: 1800, 4: 1000 }, minStableOhms: 1 };

  it('combines impedances', () => {
    expect(combine(2, 2, 'series')).toBe(4);
    expect(combine(2, 2, 'parallel')).toBe(1);
    expect(combine(4, 4, 'series_parallel')).toBe(4);
    expect(() => combine(4, 3, 'series_parallel')).toThrow();
  });

  it('enumerates wiring options for 2x D2', () => {
    const finals = wiringOptions({ coils: 2, ohmsPerCoil: 2, rmsWatts: 1500 }, 2).map((o) => o.finalOhms);
    expect(finals).toEqual([0.5, 2, 2, 8]);
  });

  it('enumerates a single D4', () => {
    const finals = wiringOptions({ coils: 2, ohmsPerCoil: 4, rmsWatts: 1000 }, 1).map((o) => o.finalOhms);
    expect(finals).toEqual([2, 8]);
  });

  it('estimates amp power at load', () => {
    expect(ampPowerAt(amp, 2)).toBe(1800);
    expect(ampPowerAt(amp, 8)).toBe(500);
    expect(ampPowerAt(amp, 0.5)).toBeNull();
    expect(ampPowerAt(amp, 3)).toBeCloseTo(1266.7, 0);
  });

  it('AA-201 fix: never extrapolates power above the lowest rated load', () => {
    expect(ampPowerAt({ ratings: { 2: 1800, 4: 1000 }, minStableOhms: 1 }, 1)).toBe(1800);
  });

  it('ranks matches and excludes unstable loads', () => {
    const m = matchAmpToSubs(amp, { coils: 2, ohmsPerCoil: 2, rmsWatts: 1500 }, 2);
    expect(m.every((r) => r.option.finalOhms >= 1)).toBe(true);
    expect(m[0]!.option.finalOhms).toBe(2);
    expect(m[0]!.wattsPerSub).toBe(900);
    const eight = m.find((r) => r.option.finalOhms === 8)!;
    expect(codes(eight.warnings)).toContain('SUB_UNDERPOWERED');
  });
});

// ---------------------------------------------------------------------------
describe('units', () => {
  it('round-trips inches and cubic feet', () => {
    expect(mmToIn(inToMm(13.5))).toBeCloseTo(13.5, 12);
    expect(lToFt3(ft3ToL(2.5))).toBeCloseTo(2.5, 12);
    expect(ft3ToL(1)).toBeCloseTo(28.3168, 4);
  });
});

// ---------------------------------------------------------------------------
describe('enclosure (mm / L)', () => {
  const ext = { width: inToMm(36), height: inToMm(15), depth: inToMm(20) };
  const t = inToMm(0.75);
  const base = {
    externalMm: ext,
    subs: { count: 2, displacementL: ft3ToL(0.15), mountDepthMm: inToMm(6.5), cutoutDiaMm: inToMm(11.1) },
    port: { type: 'slot' as const, widthMm: inToMm(3), tuningHz: 33 },
  };

  it('computes gross internal volume', () => {
    const i = grossInternal(ext, t, false);
    expect(mmToIn(i.width)).toBeCloseTo(34.5, 9);
    expect(lToFt3(volumeL(i))).toBeCloseTo(4.986, 3);
  });

  it('matches the 4" port / 1 ft³ / 32 Hz reference (~32.8")', () => {
    const area = Math.PI * inToMm(2) ** 2;
    expect(mmToIn(portEffectiveLength(area, 32, ft3ToL(1)))).toBeCloseTo(32.8, 1);
  });

  it('port length and tuning are inverses', () => {
    const L = portEffectiveLength(25_000, 33, 110);
    expect(tuningFrequency(25_000, L, 110)).toBeCloseTo(33, 9);
  });

  it('designs a self-consistent slot box', () => {
    const r = designEnclosure(base);
    const p = r.port!;
    expect(tuningFrequency(p.areaMm2, p.effectiveLengthMm, r.netL)).toBeCloseTo(33, 4);
    expect(r.netL).toBeCloseTo(r.grossL - 2 * ft3ToL(0.15) - p.displacementL, 9);
    expect(r.warnings.filter((w) => w.severity === 'critical')).toHaveLength(0);
  });

  it('AA-201 fix: slot baffle leaves the port mouth open', () => {
    const r = designEnclosure(base);
    const baffle = r.cutList.find((c) => c.name === 'Front baffle')!;
    expect(mmToIn(baffle.widthMm)).toBeCloseTo(36 - 3 - 0.75, 1);
    const divider = r.cutList.find((c) => c.name === 'Slot port divider')!;
    expect(divider.widthMm).toBeCloseTo(r.port!.physicalLengthMm - t, 0);
  });

  it('AA-201 fix: mounting depth counts the baffle thickness', () => {
    // internal depth 18.5" + 0.75" baffle − 0.5" clearance = 18.75" available
    const ok = designEnclosure({ ...base, port: { type: 'sealed' }, subs: { ...base.subs, mountDepthMm: inToMm(18.6) } });
    expect(ok.warnings.map((w) => w.code)).not.toContain('MOUNT_DEPTH');
    const bad = designEnclosure({ ...base, port: { type: 'sealed' }, subs: { ...base.subs, mountDepthMm: inToMm(19) } });
    expect(bad.warnings.map((w) => w.code)).toContain('MOUNT_DEPTH');
  });

  it('AA-201 fix: multi-round-port end correction uses per-port radius', () => {
    const r = designEnclosure({ ...base, port: { type: 'round', diameterMm: inToMm(4), count: 2, tuningHz: 33 } });
    const p = r.port!;
    expect(p.effectiveLengthMm - p.physicalLengthMm).toBeCloseTo(END_CORRECTION.round * inToMm(2), 6);
  });

  it('flags port noise on an undersized port', () => {
    const r = designEnclosure({ ...base, port: { type: 'round', diameterMm: inToMm(3), count: 1, tuningHz: 33 } });
    expect(r.warnings.map((w) => w.code)).toContain('PORT_NOISE');
  });

  it('returns no port and a critical warning when there is no net volume', () => {
    const r = designEnclosure({ ...base, subs: { ...base.subs, displacementL: 200 } });
    expect(r.port).toBeNull();
    expect(r.warnings.map((w) => w.code)).toContain('NO_NET_VOLUME');
  });
});

// ---------------------------------------------------------------------------
describe('geometry ↔ cut list consistency', () => {
  const variants = [
    { port: { type: 'slot' as const, widthMm: 76.2, tuningHz: 33 }, doubleBaffle: false },
    { port: { type: 'slot' as const, widthMm: 76.2, tuningHz: 33 }, doubleBaffle: true },
    { port: { type: 'sealed' as const }, doubleBaffle: true },
  ];
  for (const v of variants) {
    it(`panel volume equals cut-list volume (${v.port.type}, double=${v.doubleBaffle})`, () => {
      const input = {
        externalMm: { width: 914.4, height: 381, depth: 508 },
        subs: { count: 2, displacementL: 4.2, mountDepthMm: 165, cutoutDiaMm: 282 },
        ...v,
      };
      const r = designEnclosure(input);
      const g = enclosureGeometry(input, r);
      const panelVol = g.panels.reduce((s, p) => s + p.size[0] * p.size[1] * p.size[2], 0);
      const cutVol = r.cutList.reduce((s, c) => s + c.qty * c.widthMm * c.heightMm * r.materialMm, 0);
      expect(panelVol / cutVol).toBeCloseTo(1, 3);
      for (const p of g.panels) {
        for (let a = 0; a < 3; a++) {
          const half = g.bounds[a]! / 2;
          const lo = a === 1 ? 0 : -half;
          const hi = a === 1 ? g.bounds[1]! : half;
          expect(p.position[a]! - p.size[a]! / 2).toBeGreaterThanOrEqual(lo - 1e-6);
          expect(p.position[a]! + p.size[a]! / 2).toBeLessThanOrEqual(hi + 1e-6);
        }
      }
    });
  }
});

// ---------------------------------------------------------------------------
describe('fabrication export', () => {
  const cut = [
    { name: 'Front baffle', qty: 1, widthMm: 900, heightMm: 380 },
    { name: 'Top / bottom', qty: 2, widthMm: 914, heightMm: 470 },
    { name: 'Sides', qty: 2, widthMm: 470, heightMm: 343 },
  ];
  it('lays out every copy without overlap', () => {
    const l = layoutParts(cut);
    expect(l.parts).toHaveLength(5);
    for (const a of l.parts)
      for (const b of l.parts) {
        if (a === b) continue;
        const overlap = a.x < b.x + b.widthMm && b.x < a.x + a.widthMm && a.y < b.y + b.heightMm && b.y < a.y + a.heightMm;
        expect(overlap).toBe(false);
      }
  });
  it('writes SVG and DXF with one outline per part', () => {
    const l = layoutParts(cut);
    expect((layoutToSvg(l, 'in').match(/<rect /g) ?? []).length).toBe(5);
    const dxf = layoutToDxf(l, 'mm');
    expect(dxf.split('\n').filter((x) => x === 'LINE')).toHaveLength(20);
    expect(dxf.trim().endsWith('EOF')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
describe('compatibility', () => {
  const envelope = { width: inToMm(40), height: inToMm(20), depth: inToMm(30), verification: 'estimated' as const };

  it('fits a box and flags unverified dimensions', () => {
    const r = checkFit({ width: inToMm(36), height: inToMm(15), depth: inToMm(20) }, envelope);
    expect(r.fits).toBe(true);
    expect(mmToIn(r.clearance!.width)).toBeCloseTo(3.5, 6);
    expect(r.warnings.map((w) => w.code)).toContain('UNVERIFIED_DIMENSIONS');
  });

  it('tries a 90° rotation', () => {
    const r = checkFit({ width: inToMm(25), height: inToMm(15), depth: inToMm(35) }, envelope);
    expect(r.fits).toBe(true);
    expect(r.rotated).toBe(true);
  });

  it('rejects an oversize box', () => {
    const r = checkFit({ width: 1200, height: 300, depth: 1200 }, { ...envelope, verification: 'verified_scan' });
    expect(r.fits).toBe(false);
    expect(isBuildable(r.warnings)).toBe(false);
  });

  it('AA-201 fix: unmeasured vehicle returns unknown, not pass/fail', () => {
    const r = checkFit({ width: 900, height: 380, depth: 500 }, { width: null, height: null, depth: null, verification: 'estimated' });
    expect(r.fits).toBeNull();
    expect(r.warnings.map((w) => w.code)).toEqual(['UNKNOWN_FITMENT']);
  });

  it('blocks a load below the amp minimum', () => {
    expect(isBuildable(checkAmpLoad({ finalOhms: 0.5, ampMinStableOhms: 1 }))).toBe(false);
    expect(checkAmpLoad({ finalOhms: 1, ampMinStableOhms: 1 })).toHaveLength(0);
  });

  it('tracks budget and collects guide tags', () => {
    const b = checkBudget([{ label: 'amp', price: 700 }, { label: 'subs', price: 500 }], 1000);
    expect(b.remaining).toBe(-200);
    expect(guideTags([...b.warnings, ...b.warnings])).toEqual(['budget']);
  });
});

// ---------------------------------------------------------------------------
describe('worker stale-result gate', () => {
  it('only accepts the newest request', () => {
    const g = createLatestGate();
    const a = g.next();
    const b = g.next();
    expect(g.accept(a)).toBe(false);
    expect(g.accept(b)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
describe('Sprint 2B: wire profiles', () => {
  it('ampacity follows the cited table, derated in the engine bay and capped by Sprint 1 limits', () => {
    expect(wireAmpacity('4/0', 'OFC', 'cabin')).toBe(445);
    expect(wireAmpacity('4/0', 'OFC', 'engine_bay')).toBeCloseTo(378.25, 2);
    expect(wireAmpacity('1/0', 'OFC', 'engine_bay')).toBeCloseTo(242.25, 2);
    expect(wireAmpacity('1/0', 'OFC', 'cabin')).toBe(250); // capped, never loosened
    expect(wireAmpacity('4', 'OFC', 'cabin')).toBe(120);
  });

  it('no profile ever returns an option that fails ampacity or voltage drop', () => {
    for (const profile of ['car_audio_standard', 'advanced'] as const)
      for (const amps of [5, 20, 45, 90, 150, 240, 310, 480, 700, 1000])
        for (const len of [3, 10, 17, 25])
          for (const material of ['OFC', 'CCA'] as const) {
            const r = recommendWire(amps, len, 2, material, 0.5, { profile });
            if (!r.awg) continue;
            expect(r.ampacity!).toBeGreaterThanOrEqual(amps);
            expect(r.dropVolts!).toBeLessThanOrEqual(0.5 + 1e-12);
          }
  });

  it('Car Audio Standard only uses stocked gauges unless safety forces a wider choice', () => {
    const stocked = new Set(['8', '4', '1/0', '2/0']);
    for (const amps of [10, 40, 100, 200, 270, 400]) {
      const r = recommendWire(amps, 17, 2, 'OFC', 0.5, { profile: 'car_audio_standard' });
      expect(r.outsideProfile).toBe(false);
      expect(stocked.has(r.awg!)).toBe(true);
    }
  });

  it('Advanced Engineering can choose uncommon gauges and uses less copper', () => {
    const std = recommendWire(40, 3, 1, 'OFC', 0.5, { profile: 'car_audio_standard', condition: 'cabin' });
    const adv = recommendWire(40, 3, 1, 'OFC', 0.5, { profile: 'advanced', condition: 'cabin' });
    expect(std.awg).toBe('8');
    expect(adv.awg).toBe('12'); // 45 A cited, 0.2 V drop
    expect(AWG_AREA_MM2[adv.awg!]).toBeLessThan(AWG_AREA_MM2[std.awg!]);
  });

  it('never parallels conductors smaller than 1/0', () => {
    for (const amps of [30, 60, 120, 200, 400, 900]) {
      const r = recommendWire(amps, 10, 2, 'OFC', 0.5, { profile: 'advanced', condition: 'cabin' });
      if (r.awg && r.runs > 1) expect(AWG_AREA_MM2[r.awg]).toBeGreaterThanOrEqual(AWG_AREA_MM2['1/0']);
    }
  });

  it('flags a terminal that cannot accept the safe gauge instead of downsizing', () => {
    const r = recommendWire(300, 17, 2, 'OFC', 0.5, { terminalMaxAwg: '4' });
    expect(r.awg).toBe('1/0');
    expect(codes(r.warnings)).toContain('TERMINAL_MISMATCH');
  });
});

// ---------------------------------------------------------------------------
describe('Sprint 2B: Ford battery-sensor & grounding matrix', () => {
  const sev = (ws: { code: string; severity: string }[], code: string) => ws.find((w) => w.code === code)?.severity;
  const base = { alternatorRatedAmps: 240, hasBatteryMonitorSensor: true };

  it('sensor detected, routing not specified → WARNING advisory', () => {
    expect(sev(planBig3(base).warnings, 'BMS_SENSOR_LOOP')).toBe('warning');
  });
  it('sensor-compatible routing → valid (info only)', () => {
    const w = planBig3({ ...base, negativeRouting: 'through_sensor' }).warnings;
    expect(w.every((x) => x.severity === 'info')).toBe(true);
    expect(codes(w)).toContain('BMS_SENSOR_OK');
  });
  it('sensor bypass → CRITICAL', () => {
    expect(sev(planBig3({ ...base, negativeRouting: 'bypass_sensor' }).warnings, 'BMS_SENSOR_BYPASS')).toBe('critical');
  });
  it('no sensor → no sensor warnings regardless of routing', () => {
    expect(planBig3({ ...base, hasBatteryMonitorSensor: false, negativeRouting: 'bypass_sensor' }).warnings).toHaveLength(0);
  });
  it('ground location unverified → unverified warning', () => {
    const w = checkGrounding({ currentAmps: 100, power: { awg: '4', runs: 1 }, ground: { awg: '4', runs: 1 }, groundPoint: 'unverified' });
    expect(sev(w, 'GROUND_UNVERIFIED')).toBe('warning');
    expect(checkGrounding({ currentAmps: 100, power: { awg: '4', runs: 1 }, ground: { awg: '4', runs: 1 }, groundPoint: 'user_inspected' })).toHaveLength(0);
  });
  it('insufficient grounding capacity → CRITICAL; smaller-but-adequate ground → warning', () => {
    const bad = checkGrounding({ currentAmps: 300, power: { awg: '1/0', runs: 2 }, ground: { awg: '4', runs: 1 }, groundPoint: 'user_inspected' });
    expect(sev(bad, 'GROUND_UNDERSIZED')).toBe('critical');
    const small = checkGrounding({ currentAmps: 100, power: { awg: '1/0', runs: 1 }, ground: { awg: '4', runs: 1 }, groundPoint: 'user_inspected' });
    expect(sev(small, 'GROUND_SMALLER_THAN_POWER')).toBe('warning');
  });
});
