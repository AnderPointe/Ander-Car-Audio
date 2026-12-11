/**
 * Which exports can be produced right now, and why not. Availability follows
 * the existing gates (enclosure cut-sheet gate, rack drawing gate); formats
 * that need validated solid geometry are refused rather than approximated.
 */
import type { ExportGate } from '@/store/warningRoutes';

export type ExportFormat = 'pdf' | 'csv' | 'dxf' | 'svg' | 'step' | 'stl';
export type Availability =
  | { state: 'available'; detail: string }
  | { state: 'acknowledge'; detail: string }
  | { state: 'blocked'; detail: string }
  | { state: 'unsupported'; detail: string }
  | { state: 'planned'; detail: string };

const fromGate = (g: ExportGate, what: string): Availability =>
  g.state === 'blocked'
    ? { state: 'blocked', detail: `${what}: blocked by ${g.blocking.length} critical issue(s)` }
    : g.state === 'planning_only'
      ? { state: 'acknowledge', detail: `${what}: planning-only after acknowledging ${g.acknowledge.length} verification gap(s)` }
      : { state: 'available', detail: `${what}: available, stamped PLANNING ONLY` };

export function exportAvailability(input: { gate: ExportGate; rackGate: ExportGate; rackInUse: boolean; enclosureReady: boolean }): Record<ExportFormat, Availability[]> {
  const enclosure = input.enclosureReady ? fromGate(input.gate, 'Enclosure cut sheet') : { state: 'blocked' as const, detail: 'Enclosure cut sheet: enclosure not solved' };
  const rack = input.rackInUse ? fromGate(input.rackGate, 'Rack template') : null;
  const cad = [enclosure, ...(rack ? [rack] : [])];
  const solid: Availability = {
    state: 'unsupported',
    detail: 'No validated solid geometry yet: the enclosure is box-level and parts are dimensional proxies, so a STEP/STL file would overstate accuracy.',
  };
  return {
    pdf: [{ state: 'planned', detail: 'Engineering build packet — next Sprint 3C slice' }],
    csv: [{ state: 'available', detail: 'Purchasing, inventory and materials lists' }],
    dxf: cad,
    svg: cad,
    step: [solid],
    stl: [solid],
  };
}
