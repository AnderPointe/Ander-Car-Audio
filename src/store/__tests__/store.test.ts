import { describe, expect, it } from 'vitest';
import { designEnclosure } from '@/engine';
import { defaultProject } from '../defaults';
import { derive } from '../derive';
import { parseProject } from '../schema';

describe('project contract (AA-217)', () => {
  it('accepts the default project', () => {
    expect(parseProject(defaultProject()).ok).toBe(true);
  });
  it('round-trips through JSON', () => {
    const p = defaultProject();
    const r = parseProject(JSON.parse(JSON.stringify(p)));
    expect(r.ok && r.project).toEqual(p);
  });
  it.each([
    ['negative box width', (p: any) => (p.enclosure.externalMm.width = -10)],
    ['NaN-ish string', (p: any) => (p.electrical.alternator.ratedAmps = 'lots')],
    ['self-assigned verified scan', (p: any) => (p.vehicle.verification = 'verified_scan')],
    ['efficiency over 100%', (p: any) => (p.electrical.amps[0].efficiency = 1.5)],
    ['too many amps', (p: any) => (p.electrical.amps = Array(20).fill(p.electrical.amps[0]))],
    ['wrong version', (p: any) => (p.version = 2)],
  ])('rejects %s', (_, mutate) => {
    const p = defaultProject();
    mutate(p);
    expect(parseProject(p).ok).toBe(false);
  });
  it('rejects null and garbage', () => {
    expect(parseProject(null).ok).toBe(false);
    expect(parseProject('{"version":1}').ok).toBe(false);
  });
});

describe('derived validation', () => {
  const p = defaultProject();
  const enc = designEnclosure(p.enclosure);

  it('reports unknown fitment for an unmeasured vehicle and never passes CNC', () => {
    const d = derive(p, enc);
    expect(d.validations.find((v) => v.id === 'fitment')!.label).toBe('Fitment unknown');
    expect(d.validations.find((v) => v.id === 'cnc')!.state).toBe('pending');
  });

  it('fails impedance when the wiring drops below the amp minimum', () => {
    const q = defaultProject();
    q.sub.wiringKey = 'parallel|parallel'; // 2x D2 → 0.5 Ω
    const d = derive(q, enc);
    expect(d.wiring.finalOhms).toBe(0.5);
    expect(d.validations[0]!.state).toBe('fail');
    expect(d.wattsPerSub).toBeNull();
  });

  it('passes impedance at 2 Ω and shows estimated-only fit after measuring', () => {
    const q = defaultProject();
    q.vehicle.cargoMm = { width: 1100, height: 700, depth: 900 };
    const d = derive(q, enc);
    expect(d.validations[0]!.state).toBe('pass');
    expect(d.fit.fits).toBe(true);
    expect(d.validations.find((v) => v.id === 'fitment')!.label).toBe('Fitment unverified');
    q.vehicle.verification = 'user_measured';
    expect(derive(q, enc).validations.find((v) => v.id === 'fitment')!.label).toBe('Fits measured cargo area');
  });

  it('default example wiring is safe for the example amp', () => {
    expect(derive(defaultProject(), enc).validations[0]!.state).toBe('pass');
  });

  it('marks the enclosure pending until the worker replies', () => {
    expect(derive(p, null).validations.find((v) => v.id === 'enclosure')!.state).toBe('pending');
  });
});

describe('performance (AA-220)', () => {
  it('full recalculation stays well under 50 ms', () => {
    const p = defaultProject();
    const runs = 200;
    const t0 = performance.now();
    for (let i = 0; i < runs; i++) {
      p.enclosure.port = { type: 'slot', widthMm: 70 + (i % 20), tuningHz: 30 + (i % 10) };
      derive(p, designEnclosure(p.enclosure));
    }
    const avg = (performance.now() - t0) / runs;
    expect(avg).toBeLessThan(50);
  });
});
