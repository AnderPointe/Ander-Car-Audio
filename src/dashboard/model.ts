/**
 * Dashboard view-model. Pure: every value is read or derived from the
 * canonical build state (project, engine result, master BOM, sync state).
 * Nothing here is simulated or "live telemetry"; unknowns stay unknown.
 */
import type { Derived } from '@/store/derive';
import type { Project } from '@/store/schema';
import type { MasterBom, MasterCategory } from '@/exports/master';
import type { ExportGate } from '@/store/warningRoutes';
import type { SyncStatus } from '@/cloud/state';

export type Tone = 'green' | 'red' | 'orange' | 'amber' | 'gray';

export interface Requirement {
  id: string;
  label: string;
  done: boolean;
}

export type MilestoneStatus = 'completed' | 'in_progress' | 'blocked' | 'todo';
export interface Milestone {
  id: string;
  label: string;
  detail: string;
  status: MilestoneStatus;
}

export interface DashboardInput {
  project: Project;
  d: Derived;
  master: MasterBom;
  gate: ExportGate;
  rackGate: ExportGate;
  /** Cloud build count when signed in and known; null for the browser-only build. */
  cloudBuildCount: number | null;
  cloud: { status: SyncStatus; serverRevision: number; savedAt: string | null } | null;
  revision: number;
  lastSavedAt: string | null;
}

export const MILESTONE_LABEL: Record<MilestoneStatus, string> = { completed: 'Completed', in_progress: 'In progress', blocked: 'Blocked', todo: 'To do' };
export const MILESTONE_TONE: Record<MilestoneStatus, Tone> = { completed: 'green', in_progress: 'orange', blocked: 'red', todo: 'gray' };

export function requirements({ project: p, d, master, rackGate }: DashboardInput): Requirement[] {
  const c = p.vehicle.cargoMm;
  const list: Requirement[] = [
    { id: 'cargo', label: 'Measure the cargo area', done: p.vehicle.verification === 'user_measured' && !!(c.width && c.height && c.depth) },
    { id: 'sub', label: 'Choose a subwoofer', done: !!p.sub.componentId },
    { id: 'amp', label: 'Choose amplifiers', done: p.electrical.amps.length > 0 && p.electrical.amps.every((a) => !!a.componentId) },
    { id: 'battery', label: 'Choose batteries', done: p.electrical.batteries.length > 0 && p.electrical.batteries.every((b) => !!b.componentId) },
    { id: 'impedance', label: 'Safe amplifier load', done: !d.warnings.some((w) => w.code === 'IMPEDANCE_TOO_LOW') },
    { id: 'ground', label: 'Inspect the ground point', done: p.vehicle.groundPoint === 'user_inspected' },
    { id: 'bms', label: 'Specify battery-monitor routing', done: !p.vehicle.hasBatteryMonitorSensor || p.electrical.negativeRouting === 'through_sensor' },
    { id: 'prices', label: 'Price every part', done: master.budget.complete },
  ];
  if (p.rack.enabled) list.push({ id: 'rack', label: 'Verify rack geometry', done: rackGate.state !== 'blocked' && !!d.rack?.fabricationEligible });
  return list;
}

export function milestones(input: DashboardInput): Milestone[] {
  const { project: p, d, master, gate, rackGate } = input;
  // Milestone state follows the engine's own validation verdicts.
  const v = (ids: string[]) => d.validations.filter((x) => ids.includes(x.id));
  const crit = (ids: string[]) => v(ids).some((x) => x.state === 'fail');
  const warn = (ids: string[]) => v(ids).some((x) => x.state !== 'pass');
  const c = p.vehicle.cargoMm;
  const measured = p.vehicle.verification === 'user_measured' && !!(c.width && c.height && c.depth);
  const chosen = [!!p.sub.componentId, p.electrical.amps.some((a) => a.componentId), p.electrical.batteries.some((b) => b.componentId)].filter(Boolean).length;
  const statuses = master.lines.map((l) => l.status);
  const bought = statuses.filter((s) => s === 'have').length;
  const started = statuses.some((s) => s !== 'needed');
  return [
    { id: 'vehicle', label: 'Vehicle measured', detail: `${p.vehicle.label}`, status: measured ? 'completed' : p.vehicle.cargoMm.width ? 'in_progress' : 'todo' },
    { id: 'components', label: 'Components selected', detail: `${chosen} of 3 core parts from the catalog`, status: chosen === 3 ? 'completed' : chosen ? 'in_progress' : 'todo' },
    { id: 'enclosure', label: 'Enclosure designed', detail: `${p.enclosure.port.type === 'sealed' ? 'Sealed' : 'Ported'} · ${p.enclosure.subs.count} × sub`, status: crit(['enclosure']) ? 'blocked' : warn(['enclosure']) ? 'in_progress' : 'completed' },
    { id: 'electrical', label: 'Electrical & Big 3 plan', detail: `${d.mainWire.awg ?? '—'} AWG main run`, status: crit(['electrical', 'grounding', 'impedance']) ? 'blocked' : warn(['electrical', 'grounding', 'impedance']) ? 'in_progress' : 'completed' },
    {
      id: 'rack',
      label: 'Amp rack layout',
      detail: p.rack.enabled ? `${p.rack.placements.length} part(s) placed` : 'Not started',
      status: !p.rack.enabled ? 'todo' : rackGate.state === 'blocked' ? 'blocked' : d.rack?.fabricationEligible ? 'completed' : 'in_progress',
    },
    { id: 'purchase', label: 'Parts purchased', detail: `${bought} of ${master.lines.length} lines in hand`, status: bought === master.lines.length ? 'completed' : started ? 'in_progress' : 'todo' },
    { id: 'drawings', label: 'Fabrication drawings', detail: gate.state === 'clear' ? 'Planning copies available' : gate.state === 'planning_only' ? 'Planning-only after acknowledgment' : 'Blocked by critical issues', status: gate.state === 'blocked' ? 'blocked' : gate.state === 'clear' ? 'completed' : 'in_progress' },
  ];
}

export function warningCounts(d: Derived) {
  const all = [...d.warnings, ...(d.rack?.warnings ?? [])];
  const critical = all.filter((w) => w.severity === 'critical').length;
  const warning = all.filter((w) => w.severity === 'warning').length;
  return { critical, warning, total: critical + warning };
}

export function batteryReserve(d: Derived) {
  const s = d.system;
  const coveragePct = s.totalDemandAmps > 0 ? Math.min(100, Math.round((s.alternatorAmps / s.totalDemandAmps) * 100)) : 100;
  return {
    coveragePct,
    alternatorAmps: Math.round(s.alternatorAmps),
    demandAmps: Math.round(s.totalDemandAmps),
    audioAmps: Math.round(s.audioDrawAmps),
    deficitAmps: Math.round(s.deficitAmps),
    reserveMinutes: s.reserveMinutes === null ? null : Math.round(s.reserveMinutes),
    usableAh: Math.round(s.bank.usableAh),
    sourceVolts: Math.round(s.sourceVolts * 10) / 10,
  };
}

export function power(p: Project, d: Derived) {
  const subs = p.enclosure.subs.count;
  const ratedToSubs = p.sub.rmsWatts * subs;
  const deliveredToSubs = d.wattsPerSub === null ? null : Math.round(d.wattsPerSub * subs);
  return {
    systemRms: Math.round(d.systemRms),
    finalOhms: d.wiring.finalOhms,
    deliveredToSubs,
    ratedToSubs,
    /** Delivered sub power as a share of the subs' combined RMS rating (null when the load is unsafe/unknown). */
    loadPct: deliveredToSubs === null || ratedToSubs <= 0 ? null : Math.round((deliveredToSubs / ratedToSubs) * 100),
  };
}

export const COST_SERIES = ['needed', 'ordered', 'have'] as const;
export function costByCategory(master: MasterBom) {
  const cats: MasterCategory[] = ['components', 'wiring', 'fabrication', 'hardware'];
  return cats.map((c) => {
    const lines = master.lines.filter((l) => l.category === c);
    const sum = (s: (typeof COST_SERIES)[number]) => Math.round(lines.filter((l) => l.status === s && l.total !== null).reduce((t, l) => t + l.total!, 0));
    return { category: c, needed: sum('needed'), ordered: sum('ordered'), have: sum('have'), missing: lines.filter((l) => l.total === null).length };
  });
}

/** Round chart axis maximum up to a 1/2/5 × 10^n step (4 ticks). */
export function niceMax(v: number): number {
  if (v <= 0) return 4;
  const raw = v / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw)!;
  return step * 4;
}

export function lastSaved(input: DashboardInput): { at: string | null; revision: number; where: 'cloud' | 'browser' } {
  if (input.cloud) return { at: input.cloud.savedAt, revision: input.cloud.serverRevision, where: 'cloud' };
  return { at: input.lastSavedAt, revision: input.revision, where: 'browser' };
}

export function relativeTime(iso: string | null, now = Date.now()): string {
  if (!iso) return 'Not saved yet';
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.round(h / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

export function savedBuilds(input: DashboardInput): { count: number; label: string; tone: Tone; fill: number } {
  const st = input.cloud?.status;
  if (input.cloud) {
    const count = input.cloudBuildCount ?? 1;
    if (st === 'conflict') return { count, label: 'Conflict', tone: 'red', fill: 0.5 };
    if (st === 'error') return { count, label: 'Save failed', tone: 'red', fill: 0.5 };
    if (st === 'dirty' || st === 'saving') return { count, label: 'Saving…', tone: 'amber', fill: 0.75 };
    return { count, label: 'Synced', tone: 'green', fill: 1 };
  }
  return { count: input.cloudBuildCount ?? 1, label: 'Browser only', tone: 'gray', fill: input.lastSavedAt ? 1 : 0 };
}
