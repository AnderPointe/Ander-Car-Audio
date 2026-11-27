/**
 * The seven studio sections (master functional spec). Order is the nav
 * order. Only `released` sections are navigable in production; the rest
 * are registered routes that render a "scheduled" notice.
 */
export type SectionId = 'vehicle' | 'pairer' | 'garage' | 'enclosure' | 'electrical' | 'knowledge' | 'exports';

export interface Section {
  id: SectionId;
  label: string;
  short: string; // collapsed-nav label
  sprint: number;
  released: boolean;
  summary: string;
}

export const SECTIONS: Section[] = [
  { id: 'vehicle', label: 'Vehicle & Fitment', short: 'VEH', sprint: 2, released: true, summary: 'Cargo envelope, measurement status and fit checks.' },
  { id: 'pairer', label: 'AI System Pairer', short: 'AI', sprint: 4, released: false, summary: 'Budget- and goal-based pairing, filtered by the engineering engine before any AI explanation.' },
  { id: 'garage', label: '3D Garage', short: '3D', sprint: 3, released: false, summary: 'Expedition MAX vehicle model, camera zones, rack placement and component collisions.' },
  { id: 'enclosure', label: 'Enclosure & CAD', short: 'CAD', sprint: 2, released: true, summary: 'Parametric box, port tuning, 3D preview, cut list and planning exports.' },
  { id: 'electrical', label: 'Electrical & Big 3', short: 'ELEC', sprint: 2, released: true, summary: 'Load, alternator, battery bank, wire and fuse sizing, Big 3 and schematic.' },
  { id: 'knowledge', label: 'Knowledge & Guides', short: 'KB', sprint: 4, released: false, summary: 'Installation guides linked to simulator warnings, with semantic search.' },
  { id: 'exports', label: 'Parts & Exports', short: 'BOM', sprint: 3, released: false, summary: 'Complete BOM, PDF install packet, DXF and STEP exports, read-only sharing.' },
];

export const DEFAULT_SECTION: SectionId = 'vehicle';

export function sectionById(id: string): Section | undefined {
  return SECTIONS.find((s) => s.id === id);
}

/** Build ids are route segments; keep them boring. Only "local" exists until auth ships. */
export const BUILD_ID_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
export const LOCAL_BUILD_ID = 'local';
