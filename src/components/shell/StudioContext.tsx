'use client';
/**
 * One engineering context for the whole studio. The layout owns the
 * geometry worker and the derived results; every section and the HUD read
 * the same instance, which is what keeps tabs consistent.
 */
import { createContext, useContext, useMemo } from 'react';
import { derive, type Derived } from '@/store/derive';
import { useEnclosure, type EnclosureState } from '@/store/useEnclosure';
import { useBuildStore } from '@/store/useBuildStore';
import { appliesToRackGate, exportGate, isRackWarning, routeWarnings, type EngineeringWarning, type ExportGate } from '@/store/warningRoutes';
import { buildBom, type Bom } from '@/catalog/bom';
import { componentById, componentProxy, type ComponentProxy } from '@/catalog/catalog';

export interface StudioEngine {
  buildId: string;
  d: Derived;
  enclosure: EnclosureState;
  warnings: EngineeringWarning[];
  /** Enclosure cut-sheet gate (rack warnings never change it). */
  gate: ExportGate;
  /** Rack drawing gate: rack warnings plus vehicle-fit verification. */
  rackGate: ExportGate;
  bom: Bom;
  /** Dimensional proxies for selected parts with published dimensions. */
  proxies: ComponentProxy[];
}

const Ctx = createContext<StudioEngine | null>(null);

export function StudioProvider({ buildId, children }: { buildId: string; children: React.ReactNode }) {
  const project = useBuildStore((s) => s.project);
  const enclosure = useEnclosure(project.enclosure);
  const value = useMemo<StudioEngine>(() => {
    const d = derive(project, enclosure.result);
    const warnings = routeWarnings([...d.warnings, ...(d.rack?.warnings ?? [])]);
    const ids = [
      ...project.electrical.amps.map((a) => a.componentId),
      ...project.electrical.batteries.map((b) => b.componentId),
      ...project.components.map((c) => c.componentId),
    ].filter((x): x is string => !!x);
    const proxies = ids.map((id) => componentById(id)).flatMap((c) => (c ? [componentProxy(c)] : [])).filter((p): p is ComponentProxy => !!p && p.shape === 'box');
    return {
      buildId, d, enclosure, warnings,
      gate: exportGate(warnings.filter((w) => !isRackWarning(w.code))),
      rackGate: exportGate(warnings.filter((w) => appliesToRackGate(w.code))),
      bom: buildBom(project, d),
      proxies,
    };
  }, [buildId, project, enclosure]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStudio(): StudioEngine {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStudio must be used inside StudioProvider');
  return v;
}
