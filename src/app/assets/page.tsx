import type { Metadata } from 'next';
import manifest from '../../../data/asset-library/manifest.json';
import generated from '../../../data/asset-library/generated.json';
import gates from '../../../data/asset-library/qa_gates.json';
import report from '../../../data/asset-library/import_report.json';
import { AssetLibrary, type LibraryRow } from '@/components/assets/AssetLibrary';

export const metadata: Metadata = { title: 'Asset Library (preview)' };

/** Server component: slims the 661-row manifest before it reaches the client. */
export default function AssetsPage() {
  const gen = new Map<string, (typeof generated)[number][]>();
  for (const g of generated) gen.set(g.asset_id, [...(gen.get(g.asset_id) ?? []), g]);
  const rows: LibraryRow[] = manifest.map((m) => {
    const v = gen.get(m.asset_id) ?? [];
    const l0 = v.find((x) => x.lod === 0);
    return {
      id: m.asset_id, label: m.label, category: m.category, kind: m.asset_kind as LibraryRow['kind'],
      brand: m.brand_name ?? null, model: m.model ?? null, nominal: m.nominal_class == null ? null : String(m.nominal_class),
      eras: m.eras ?? (l0 ? [l0.style_era] : []), template: m.template_id,
      glb: l0 ? `/${l0.glb_path}` : null, glbLod1: v.find((x) => x.lod === 1) ? `/${v.find((x) => x.lod === 1)!.glb_path}` : null,
      thumb: l0 ? `/assets/library/thumbs/${m.asset_id}.png` : null,
      styleEra: l0?.style_era ?? null, origin: l0?.origin ?? null, triangles: l0?.triangles ?? null, bytes: l0?.bytes ?? null,
      bbox: l0?.bbox_m ?? null,
      anchors: ((l0?.anchors ?? []) as Array<{ name: string; key: string; channel?: string; positionMm: number[]; maxConnections: number }>).map((a) => ({ name: a.name, key: a.key, channel: a.channel ?? null, pos: a.positionMm as [number, number, number], max: a.maxConnections })),
    };
  });
  return (
    <AssetLibrary
      rows={rows}
      gates={gates.map((g) => ({ id: g.gate_id, area: g.area, requirement: g.acceptance_requirement, severity: g.severity }))}
      collisions={report.source_id_collisions.map((c) => `${c.source_id}: ${c.asset_ids.join(' / ')}`)}
    />
  );
}
