import { describe, expect, it } from 'vitest';
import { defaultProject } from '@/store/defaults';
import { derive } from '@/store/derive';
import { designEnclosure } from '@/engine';
import { buildMasterBom } from '@/exports/master';
import { exportGate } from '@/store/warningRoutes';
import {
  batteryReserve,
  costByCategory,
  lastSaved,
  milestones,
  niceMax,
  power,
  relativeTime,
  requirements,
  savedBuilds,
  warningCounts,
  type DashboardInput,
} from '../model';

function input(over: Partial<DashboardInput> = {}): DashboardInput {
  const project = defaultProject();
  const d = derive(project, null);
  const master = buildMasterBom(project, d, designEnclosure(project.enclosure));
  const gate = exportGate([]);
  return { project, d, master, gate, rackGate: gate, cloudBuildCount: null, cloud: null, revision: 3, lastSavedAt: null, ...over };
}

describe('dashboard model — every figure comes from canonical state', () => {
  it('battery reserve mirrors the electrical engine', () => {
    const i = input();
    const b = batteryReserve(i.d);
    expect(b.alternatorAmps).toBe(Math.round(i.d.system.alternatorAmps));
    expect(b.demandAmps).toBe(Math.round(i.d.system.totalDemandAmps));
    expect(b.deficitAmps).toBe(Math.round(i.d.system.deficitAmps));
    expect(b.coveragePct).toBeLessThanOrEqual(100);
    if (i.d.system.deficitAmps > 0) expect(b.coveragePct).toBeLessThan(100);
  });

  it('power uses the derived RMS and per-sub watts; unsafe loads give no percentage', () => {
    const i = input();
    const pw = power(i.project, i.d);
    expect(pw.systemRms).toBe(Math.round(i.d.systemRms));
    expect(pw.finalOhms).toBe(i.d.wiring.finalOhms);
    expect(pw.ratedToSubs).toBe(i.project.sub.rmsWatts * i.project.enclosure.subs.count);
    const unsafe = power(i.project, { ...i.d, wattsPerSub: null });
    expect(unsafe.deliveredToSubs).toBeNull();
    expect(unsafe.loadPct).toBeNull();
  });

  it('warning counts equal the derived critical + warning items (engine and rack)', () => {
    const i = input();
    const all = [...i.d.warnings, ...(i.d.rack?.warnings ?? [])];
    const w = warningCounts(i.d);
    expect(w.critical).toBe(all.filter((x) => x.severity === 'critical').length);
    expect(w.total).toBe(all.filter((x) => x.severity === 'critical' || x.severity === 'warning').length);
  });

  it('cost totals only count priced lines and report missing prices', () => {
    const i = input();
    const cost = costByCategory(i.master);
    const priced = i.master.lines.filter((l) => l.total !== null).reduce((t, l) => t + l.total!, 0);
    const charted = cost.reduce((t, c) => t + c.needed + c.ordered + c.have, 0);
    expect(Math.abs(charted - priced)).toBeLessThanOrEqual(cost.length);
    expect(cost.reduce((t, c) => t + c.missing, 0)).toBe(i.master.lines.filter((l) => l.total === null).length);
  });

  it('requirements and milestones are derived, never invented', () => {
    const i = input();
    const reqs = requirements(i);
    expect(reqs.length).toBeGreaterThan(0);
    expect(new Set(reqs.map((r) => r.id)).size).toBe(reqs.length);
    const ms = milestones(i);
    expect(ms.map((m) => m.id)).toContain('vehicle');
    // Estimated cargo is not a measured vehicle.
    expect(ms.find((m) => m.id === 'vehicle')!.status).not.toBe('completed');
  });

  it('saved state distinguishes browser-only from cloud and surfaces conflicts', () => {
    expect(savedBuilds(input()).label).toBe('Browser only');
    expect(lastSaved(input()).where).toBe('browser');
    const cloud = input({ cloud: { status: 'conflict', serverRevision: 7, savedAt: '2026-12-01T00:00:00Z' }, cloudBuildCount: 4 });
    expect(savedBuilds(cloud)).toMatchObject({ count: 4, tone: 'red' });
    expect(lastSaved(cloud)).toEqual({ at: '2026-12-01T00:00:00Z', revision: 7, where: 'cloud' });
  });

  it('helpers', () => {
    expect(niceMax(339)).toBe(400);
    expect(niceMax(0)).toBe(4);
    expect(relativeTime(null)).toBe('Not saved yet');
    expect(relativeTime('2026-12-07T00:00:00Z', Date.parse('2026-12-07T00:10:00Z'))).toBe('10 min ago');
  });
});
