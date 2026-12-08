import { describe, expect, it } from 'vitest';
import { designEnclosure, layoutParts, layoutToDxf, layoutToSvg } from '@/engine';
import { defaultProject } from '../defaults';
import { derive } from '../derive';
import { BUILD_ID_RE, SECTIONS } from '../sections';
import { exportGate, routeWarnings } from '../warningRoutes';
import { parseProject } from '../schema';

describe('sections', () => {
  it('registers all seven, in spec order, with Sprint 2 modules, the 3A garage and the 3C export center released', () => {
    expect(SECTIONS.map((s) => s.id)).toEqual(['vehicle', 'pairer', 'garage', 'enclosure', 'electrical', 'knowledge', 'exports']);
    expect(SECTIONS.filter((s) => s.released).map((s) => s.id)).toEqual(['vehicle', 'garage', 'enclosure', 'electrical', 'exports']);
  });
  it('validates build ids', () => {
    expect(BUILD_ID_RE.test('local')).toBe(true);
    for (const bad of ['', '../etc', 'A', 'x'.repeat(41), 'a b']) expect(BUILD_ID_RE.test(bad)).toBe(false);
  });
});

describe('warning routing', () => {
  const enc = designEnclosure(defaultProject().enclosure);

  it('routes every warning the default build raises to a real section and control', () => {
    const ws = routeWarnings(derive(defaultProject(), enc).warnings);
    expect(ws.length).toBeGreaterThan(0);
    for (const w of ws) {
      expect(SECTIONS.some((s) => s.id === w.targetTab)).toBe(true);
      expect(w.targetControl).toMatch(/^ctl-/);
    }
  });

  it('sends a low-impedance failure to the sub wiring control and blocks export', () => {
    const p = defaultProject();
    p.sub.wiringKey = 'parallel|parallel';
    const w = routeWarnings(derive(p, enc).warnings).find((x) => x.code === 'IMPEDANCE_TOO_LOW')!;
    expect([w.targetTab, w.targetControl, w.blocksExport, w.acknowledgeable]).toEqual(['enclosure', 'ctl-sub-wiring', true, false]);
  });

  it('dedupes and sorts critical first', () => {
    const ws = routeWarnings([
      { code: 'PORT_NOISE', severity: 'warning', message: 'a', tags: [] },
      { code: 'NO_FIT', severity: 'critical', message: 'b', tags: [] },
      { code: 'PORT_NOISE', severity: 'warning', message: 'a', tags: [] },
    ]);
    expect(ws.map((w) => w.code)).toEqual(['NO_FIT', 'PORT_NOISE']);
  });
});

describe('export gate', () => {
  const enc = designEnclosure(defaultProject().enclosure);

  it('unmeasured vehicle → planning-only with acknowledgment', () => {
    const g = exportGate(routeWarnings(derive(defaultProject(), enc).warnings));
    expect(g.state).toBe('planning_only');
  });

  it('user-measured vehicle is still planning-only (never certified from the UI)', () => {
    const p = defaultProject();
    p.vehicle.cargoMm = { width: 1100, height: 700, depth: 900 };
    p.vehicle.verification = 'user_measured';
    expect(exportGate(routeWarnings(derive(p, enc).warnings)).state).toBe('planning_only');
  });

  it('critical electrical or fit failures cannot be acknowledged away', () => {
    const p = defaultProject();
    p.vehicle.cargoMm = { width: 500, height: 300, depth: 400 }; // box will not fit
    const g = exportGate(routeWarnings(derive(p, enc).warnings));
    expect(g.state).toBe('blocked');
    if (g.state === 'blocked') expect(g.blocking.map((w) => w.code)).toContain('NO_FIT');

    const q = defaultProject();
    q.electrical.amps[0]!.rmsWatts = 20_000; // main run exceeds 2× 2/0
    const g2 = exportGate(routeWarnings(derive(q, enc).warnings));
    expect(g2.state).toBe('blocked');
  });

  it('stamps planning-only exports', () => {
    const l = layoutParts(enc.cutList);
    expect(layoutToSvg(l, 'in', 't', 'PLANNING ONLY')).toContain('PLANNING ONLY');
    expect(layoutToDxf(l, 'mm', 'PLANNING ONLY')).toContain('PLANNING ONLY');
  });
});

describe('Sprint 2B: sensor/grounding through the export gate', () => {
  const enc = designEnclosure(defaultProject().enclosure);
  const gateFor = (mut: (p: ReturnType<typeof defaultProject>) => void) => {
    const p = defaultProject();
    mut(p);
    return exportGate(routeWarnings(derive(p, enc).warnings));
  };

  it('advisory only (sensor present, routing unspecified) → export still permitted', () => {
    expect(gateFor(() => {}).state).not.toBe('blocked');
  });
  it('compatible routing → permitted', () => {
    expect(gateFor((p) => (p.electrical.negativeRouting = 'through_sensor')).state).not.toBe('blocked');
  });
  it('actual sensor bypass → critical, export blocked', () => {
    const g = gateFor((p) => (p.electrical.negativeRouting = 'bypass_sensor'));
    expect(g.state).toBe('blocked');
    if (g.state === 'blocked') expect(g.blocking.map((w) => w.code)).toContain('BMS_SENSOR_BYPASS');
  });
  it('undersized ground → critical, export blocked; routed to the ground control', () => {
    const g = gateFor((p) => (p.electrical.groundAwg = '8'));
    expect(g.state).toBe('blocked');
    if (g.state === 'blocked') {
      const w = g.blocking.find((x) => x.code === 'GROUND_UNDERSIZED')!;
      expect([w.targetTab, w.targetControl]).toEqual(['electrical', 'ctl-ground-awg']);
    }
  });
  it('unverified ground point shows as "unverified", not pass or fail', () => {
    const p = defaultProject();
    const v = derive(p, enc).validations.find((x) => x.id === 'grounding')!;
    expect(v.state).toBe('unverified');
    p.vehicle.groundPoint = 'user_inspected';
    p.electrical.negativeRouting = 'through_sensor';
    expect(derive(p, enc).validations.find((x) => x.id === 'grounding')!.state).toBe('pass');
  });
  it('old saved projects without Sprint 2B fields still load with safe defaults', () => {
    const old: any = defaultProject();
    delete old.electrical.wireProfile; delete old.electrical.negativeRouting; delete old.electrical.groundAwg;
    delete old.vehicle.groundPoint; delete old.components;
    const r = parseProject(old);
    expect(r.ok).toBe(true);
    if (r.ok) expect([r.project.electrical.wireProfile, r.project.electrical.negativeRouting, r.project.vehicle.groundPoint]).toEqual(['car_audio_standard', 'not_specified', 'unverified']);
  });
});
