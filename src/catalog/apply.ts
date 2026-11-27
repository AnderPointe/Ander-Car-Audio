/**
 * Applies catalog components to a Project. Pure: returns a new project.
 * Only PUBLISHED values are copied; anything unpublished keeps the user's
 * current input and is reported back so the UI can say so.
 */
import type { AmpEntry, BatteryEntry, Project } from '@/store/schema';
import type { CatalogComponent } from './catalog';

export const ASSUMED_EFFICIENCY = 0.8;

export interface ApplyResult {
  project: Project;
  /** Inputs the catalog could not supply (left at the user's value). */
  keptManual: string[];
}

export function applySubwoofer(p: Project, c: CatalogComponent): ApplyResult {
  if (!c.sub) throw new Error(`${c.id} is not a subwoofer`);
  const s = c.sub;
  const keptManual: string[] = [];
  const subs = { ...p.enclosure.subs };
  if (s.displacementL !== null) subs.displacementL = s.displacementL; else keptManual.push('displacement');
  if (s.mountDepthMm !== null) subs.mountDepthMm = s.mountDepthMm; else keptManual.push('mount depth');
  if (s.cutoutDiaMm !== null) subs.cutoutDiaMm = s.cutoutDiaMm; else keptManual.push('cutout');
  return {
    project: {
      ...p,
      sub: { ...p.sub, coils: s.coils, ohmsPerCoil: s.ohmsPerCoil, rmsWatts: s.rmsWatts, componentId: c.id },
      enclosure: { ...p.enclosure, subs },
    },
    keptManual,
  };
}

export function ampEntryFrom(c: CatalogComponent, id: string): AmpEntry {
  if (!c.amp) throw new Error(`${c.id} is not an amplifier`);
  const a = c.amp;
  const mono = c.category === 'amp_mono';
  return {
    id,
    label: `${c.brand} ${c.model}`,
    rmsWatts: a.totalRmsAtMin,
    efficiency: a.efficiency ?? ASSUMED_EFFICIENCY,
    efficiencyAssumed: a.efficiency === null,
    minStableOhms: a.minRatedOhms,
    role: mono ? 'sub' : 'speakers',
    componentId: c.id,
    // Mono ratings feed the impedance matcher directly.
    ratings: mono ? { ...a.ratings } : null,
    terminalMaxAwg: a.inputAwg,
    maxStableOhms: a.maxStatedOhms,
  };
}

export function batteryEntryFrom(c: CatalogComponent, id: string): BatteryEntry {
  if (!c.battery) throw new Error(`${c.id} is not a battery`);
  return { id, label: `${c.brand} ${c.model}`, chemistry: c.battery.chemistry, ampHours: c.battery.ampHours, componentId: c.id };
}

export function applyAlternator(p: Project, c: CatalogComponent): ApplyResult {
  if (!c.alternator) throw new Error(`${c.id} is not an alternator`);
  const keptManual = c.alternator.idleAmps === null ? ['idle output (engine uses 55% of rated)'] : [];
  return {
    project: { ...p, electrical: { ...p.electrical, alternator: { ratedAmps: c.alternator.ratedAmps, idleAmps: c.alternator.idleAmps, componentId: c.id } } },
    keptManual,
  };
}

/** Categories added as simple BOM lines (no engine inputs). */
export const ACCESSORY_CATEGORIES = ['speaker', 'head_unit', 'dsp', 'distribution'] as const;
