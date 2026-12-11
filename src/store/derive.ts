/**
 * derive.ts — turns a Project into every number the UI shows. Pure; no
 * React. The enclosure result arrives from the geometry worker and is
 * passed in, so nothing CAD-related runs here on the main thread.
 */
import {
  ampCurrentDraw,
  ampPowerAt,
  analyzeSystem,
  checkAmpLoad,
  checkFit,
  isBuildable,
  planBig3,
  checkGrounding,
  recommendFuse,
  recommendWire,
  wiringOptions,
  type EngineWarning,
  type Awg,
  type EnclosureResult,
  type FitResult,
  type WiringOption,
} from '@/engine';
import type { Project } from './schema';
import { componentById } from '@/catalog/catalog';
import { wireFor } from '@/catalog/bom';
import { analyzeRack, type RackAnalysis } from '@/rack/analyze';
import { AWG_AREA_MM2 } from '@/engine/electrical';
import { brandPlanningDiagnostics } from '@/catalog/brandPlanning';

export type CheckState = 'pass' | 'warn' | 'fail' | 'pending' | 'unverified';

export interface Validation {
  id: 'impedance' | 'enclosure' | 'electrical' | 'grounding' | 'fitment' | 'cnc';
  label: string;
  state: CheckState;
  detail: string;
}

export interface BranchRun {
  ampId: string;
  label: string;
  fullTiltAmps: number;
  awg: string | null;
  runs: number;
  fuseAmps: number | null;
}

export const wireLabel = (awg: string | null, runs: number) => (awg ? `${runs > 1 ? `${runs}× ` : ''}${awg} AWG` : '—');

export const BRANCH_RUN_FT = 3;
export const BRANCH_GROUND_FT = 0.5;

export function derive(project: Project, enclosure: EnclosureResult | null) {
  const e = project.electrical;

  // --- Subwoofer load -------------------------------------------------------
  const options: WiringOption[] = wiringOptions(
    { coils: project.sub.coils, ohmsPerCoil: project.sub.ohmsPerCoil, rmsWatts: project.sub.rmsWatts },
    project.enclosure.subs.count,
  );
  const keyOf = (o: WiringOption) => `${o.coilWiring}|${o.subWiring}`;
  const wiring = options.find((o) => keyOf(o) === project.sub.wiringKey) ?? options[0]!;
  const subAmp = e.amps.find((a) => a.role === 'sub') ?? null;
  const loadWarnings = subAmp ? checkAmpLoad({ finalOhms: wiring.finalOhms, ampMinStableOhms: subAmp.minStableOhms }) : [];
  const tooLow = loadWarnings.some((w) => w.code === 'IMPEDANCE_TOO_LOW');
  if (subAmp?.maxStableOhms && wiring.finalOhms > subAmp.maxStableOhms + 1e-9) {
    loadWarnings.push({
      code: 'AMP_LOAD_OUTSIDE_RANGE',
      severity: 'warning',
      message: `${wiring.finalOhms} Ω is above ${subAmp.label}'s stated ${subAmp.minStableOhms}–${subAmp.maxStableOhms} Ω range. Confirm with the manufacturer before wiring to this load.`,
      tags: ['impedance', 'verification'],
    });
  }
  const wattsPerSub =
    subAmp && !tooLow
      ? (ampPowerAt({ ratings: subAmp.ratings ?? { [subAmp.minStableOhms]: subAmp.rmsWatts }, minStableOhms: subAmp.minStableOhms }, wiring.finalOhms) ?? 0) /
        project.enclosure.subs.count
      : null;

  // --- Electrical -----------------------------------------------------------
  const system = analyzeSystem({
    amps: e.amps,
    profile: e.profile,
    rpm: e.rpm,
    alternator: { ratedAmps: e.alternator.ratedAmps, idleAmps: e.alternator.idleAmps ?? undefined },
    batteries: e.batteries,
    vehicleBaseLoadAmps: e.baseLoadAmps,
  });
  const fullTiltTotal = e.amps.reduce((s, a) => s + ampCurrentDraw(a, 'full_tilt'), 0);
  // The main run passes the engine bay and firewall, so it is rated for the engine bay.
  const mainWire = recommendWire(fullTiltTotal, e.powerRunFt, e.groundRunFt, e.material, 0.5, { profile: e.wireProfile, condition: 'engine_bay' });
  const mainFuse = mainWire.awg ? recommendFuse(fullTiltTotal, mainWire.awg, e.material, mainWire.runs, 'engine_bay') : null;
  const branches: BranchRun[] = e.amps.map((a) => {
    const i = ampCurrentDraw(a, 'full_tilt');
    const w = recommendWire(i, BRANCH_RUN_FT, BRANCH_GROUND_FT, e.material, 0.5, { profile: e.wireProfile, condition: 'cabin', terminalMaxAwg: (a.terminalMaxAwg as Awg | null) ?? undefined });
    const f = w.awg ? recommendFuse(i, w.awg, e.material, w.runs, 'cabin') : null;
    return { ampId: a.id, label: a.label, fullTiltAmps: i, awg: w.awg, runs: w.runs, fuseAmps: f?.fuseAmps ?? null };
  });
  const big3 = planBig3({
    alternatorRatedAmps: e.alternator.ratedAmps,
    hasBatteryMonitorSensor: project.vehicle.hasBatteryMonitorSensor,
    material: e.material,
    negativeRouting: e.negativeRouting,
    profile: e.wireProfile,
  });

  const grounding = mainWire.awg
    ? checkGrounding({
        currentAmps: fullTiltTotal,
        power: { awg: mainWire.awg, runs: mainWire.runs },
        ground: e.groundAwg === 'match' ? { awg: mainWire.awg, runs: mainWire.runs } : { awg: e.groundAwg, runs: 1 },
        material: e.material,
        condition: 'cabin',
        groundPoint: project.vehicle.groundPoint,
      })
    : [];

  // --- Fitment --------------------------------------------------------------
  const fit: FitResult = checkFit(project.enclosure.externalMm, {
    ...project.vehicle.cargoMm,
    verification: project.vehicle.verification,
  });

  // --- Validation summary ---------------------------------------------------
  const encCritical = enclosure ? !isBuildable(enclosure.warnings) : false;
  const validations: Validation[] = [
    {
      id: 'impedance',
      label: !subAmp ? 'No sub amplifier' : tooLow ? 'Impedance too low' : loadWarnings.length ? 'Load outside stated range' : 'Impedance compatible',
      state: !subAmp ? 'warn' : tooLow ? 'fail' : loadWarnings.length ? 'warn' : 'pass',
      detail: subAmp ? `${wiring.finalOhms} Ω final vs ${subAmp.minStableOhms} Ω minimum` : 'Add an amplifier with the sub role',
    },
    {
      id: 'enclosure',
      label: !enclosure ? 'Enclosure calculating…' : encCritical ? 'Enclosure has errors' : 'Enclosure calculated',
      state: !enclosure ? 'pending' : encCritical ? 'fail' : enclosure.warnings.length ? 'warn' : 'pass',
      detail: enclosure ? `${enclosure.warnings.length} note(s)` : 'Waiting for geometry worker',
    },
    {
      id: 'electrical',
      label: system.deficitAmps > 0 ? 'Electrical deficit' : 'Charging system covers load',
      state: system.deficitAmps <= 0 ? 'pass' : e.profile === 'daily_music' ? 'fail' : 'warn',
      detail:
        system.deficitAmps > 0
          ? `${system.deficitAmps.toFixed(0)} A short at ${e.rpm}, ${e.profile.replace('_', ' ')}`
          : `${(-system.deficitAmps).toFixed(0)} A headroom`,
    },
    (() => {
      const hard = [...grounding, ...big3.warnings].filter((w) => w.severity === 'critical');
      const unverified = grounding.some((w) => w.code === 'GROUND_UNVERIFIED');
      const soft = [...grounding, ...big3.warnings].filter((w) => w.severity === 'warning' && w.code !== 'GROUND_UNVERIFIED');
      return {
        id: 'grounding' as const,
        label: hard.length ? 'Grounding unsafe' : unverified ? 'Ground location unverified' : soft.length ? 'Grounding advisory' : 'Grounding valid',
        state: (hard.length ? 'fail' : unverified ? 'unverified' : soft.length ? 'warn' : 'pass') as CheckState,
        detail: hard[0]?.message ?? (unverified ? 'Confirm the chassis ground point on the vehicle' : soft[0]?.message ?? 'Ground and sensor routing OK'),
      };
    })(),
    {
      id: 'fitment',
      label:
        fit.fits === null
          ? 'Fitment unknown'
          : fit.fits === false
            ? 'Does not fit'
            : project.vehicle.verification === 'user_measured'
              ? 'Fits measured cargo area'
              : 'Fitment unverified',
      state: fit.fits === null ? 'warn' : fit.fits === false ? 'fail' : project.vehicle.verification === 'user_measured' ? 'pass' : 'warn',
      detail:
        fit.fits === null
          ? 'Measure the cargo area'
          : fit.fits
            ? project.vehicle.verification === 'user_measured'
              ? 'Fits your measured cargo area'
              : 'Fits estimated dimensions only'
            : 'Interferes with cargo envelope',
    },
    {
      id: 'cnc',
      label: 'CNC validation pending',
      state: 'pending',
      detail: 'Cut sheets are net sizes from your inputs; not validated against a physical build.',
    },
  ];

  const altComp = e.alternator.componentId ? componentById(e.alternator.componentId) : undefined;
  const fitmentWarnings: EngineWarning[] =
    altComp?.alternator && !altComp.alternator.expeditionNamed
      ? [{
          code: 'ALT_FITMENT_UNCONFIRMED',
          severity: 'warning',
          message: `${altComp.brand} ${altComp.model}: the source does not name this vehicle (${altComp.alternator.fitmentClaim}). Confirm fitment by VIN before ordering.`,
          tags: ['alternator', 'fitment', 'verification'],
        }]
      : [];

  const warnings: EngineWarning[] = [
    ...fitmentWarnings,
    ...loadWarnings,
    ...(enclosure?.warnings ?? []),
    ...system.warnings,
    ...mainWire.warnings,
    ...(mainFuse?.warnings ?? []),
    ...big3.warnings,
    ...grounding,
    ...fit.warnings,
  ];

  // --- Amplifier rack (Sprint 3B). Kept out of `warnings` so it never changes the enclosure export gate.
  let rack: RackAnalysis | null = null;
  if (project.rack.enabled) {
    const cableAwg = mainWire.awg as Awg | null;
    const catalogWire = cableAwg ? wireFor(cableAwg, e.material) : undefined;
    rack = analyzeRack(project.rack, {
      cargoMm: project.vehicle.cargoMm,
      cargoVerified: project.vehicle.verification === 'user_measured',
      enclosureMm: [project.enclosure.externalMm.width, project.enclosure.externalMm.height, project.enclosure.externalMm.depth],
      enclosureFit: fit,
      mainCableOdMm: catalogWire?.wire?.outsideDiaMm ?? null,
      mainCableAwgAreaMm2: cableAwg ? AWG_AREA_MM2[cableAwg] : null,
      partMassKg: Object.fromEntries(project.rack.placements.map((pl) => [pl.id, pl.componentId ? (componentById(pl.componentId)?.weightKg ?? null) : null])),
    });
  }

  return {
    rack,
    options,
    wiring,
    wiringKey: keyOf(wiring),
    subAmp,
    wattsPerSub,
    system,
    systemRms: e.amps.reduce((s, a) => s + a.rmsWatts, 0),
    fullTiltTotal,
    mainWire,
    mainFuse,
    branches,
    big3,
    grounding,
    fit,
    validations,
    warnings,
    planningDiagnostics: brandPlanningDiagnostics(project.engineeringTargets, {sourceVolts:system.sourceVolts,mainDropVolts:mainWire.dropVolts,portAreaSqInPerFt3:enclosure?.port?.sqInPerFt3 ?? null}),
  };
}

export type Derived = ReturnType<typeof derive>;
