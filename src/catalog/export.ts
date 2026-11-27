/**
 * Serialises the validated catalog to supabase/components.csv (DB import)
 * and supabase/catalog-manifest.json (source verification manifest).
 */
import type { CatalogComponent, CatalogLoad } from './catalog';

export const CSV_COLUMNS = [
  'catalog_id', 'category', 'brand', 'model', 'sku', 'tier', 'unit',
  'street_price', 'price_retailer', 'price_source_url', 'price_evidence', 'price_verified_at', 'availability',
  'rms_watts', 'impedance_ohms', 'coil_count', 'amp_ratings_json', 'min_rated_ohms', 'channels',
  'operating_voltage_min', 'operating_voltage_max', 'fuse_rating_a', 'max_current_a', 'terminal_max_awg', 'efficiency_pct',
  'chemistry', 'amp_hours', 'alt_rated_amps', 'alt_idle_amps', 'wire_awg',
  'dimensions_json', 'weight_kg', 'ts_params_json',
  'spec_source_url', 'spec_source_type', 'spec_evidence', 'last_verified_at', 'verification_status',
  'missing_fields', 'conflicts', 'geometry_accuracy',
  'identity_status', 'price_status', 'cad_status', 'recommendable', 'recommendation_blockers',
] as const;

const csvCell = (v: unknown): string => {
  if (v === null || v === undefined) return '';
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Postgres text[] literal. */
const pgArray = (xs: string[]) => `{${xs.map((x) => `"${x.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`).join(',')}}`;

export function toRow(c: CatalogComponent): Record<(typeof CSV_COLUMNS)[number], unknown> {
  const dimensions = {
    ...(c.dimensionsMm ? { l_mm: c.dimensionsMm.l, w_mm: c.dimensionsMm.w, h_mm: c.dimensionsMm.h } : {}),
    ...(c.sub ? { cutout_dia_mm: c.sub.cutoutDiaMm, mount_depth_mm: c.sub.mountDepthMm, outside_dia_mm: c.sub.outsideDiaMm, displacement_l: c.sub.displacementL } : {}),
    ...(c.speaker ? { cutout_dia_mm: c.speaker.cutoutDiaMm, mount_depth_mm: c.speaker.mountDepthMm, outside_dia_mm: c.speaker.outsideDiaMm } : {}),
    ...(c.wire ? { outside_dia_mm: c.wire.outsideDiaMm } : {}),
  };
  return {
    catalog_id: c.id,
    category: c.category,
    brand: c.brand,
    model: c.model,
    sku: c.sku,
    tier: c.tier,
    unit: c.price.per,
    street_price: c.price.usd,
    price_retailer: c.price.retailer,
    price_source_url: c.price.url,
    price_evidence: c.price.evidence,
    price_verified_at: c.price.verifiedAt,
    availability: c.availability,
    rms_watts: c.sub?.rmsWatts ?? c.speaker?.rmsWatts ?? c.amp?.totalRmsAtMin ?? null,
    impedance_ohms: c.sub?.ohmsPerCoil ?? c.speaker?.ohms ?? c.amp?.minRatedOhms ?? null,
    coil_count: c.sub?.coils ?? null,
    amp_ratings_json: c.amp?.ratings ?? null,
    min_rated_ohms: c.amp?.minRatedOhms ?? null,
    channels: c.amp?.channels ?? null,
    operating_voltage_min: c.amp?.vMin ?? null,
    operating_voltage_max: c.amp?.vMax ?? null,
    fuse_rating_a: c.amp?.fuseA ?? c.electronics?.fuseA ?? null,
    max_current_a: c.amp?.maxCurrentA ?? c.electronics?.currentDrawA ?? null,
    terminal_max_awg: c.amp?.inputAwg ?? null,
    efficiency_pct: c.amp?.efficiency != null ? Math.round(c.amp.efficiency * 100) : null,
    chemistry: c.battery?.chemistry ?? null,
    amp_hours: c.battery?.ampHours ?? null,
    alt_rated_amps: c.alternator?.ratedAmps ?? null,
    alt_idle_amps: c.alternator?.idleAmps ?? null,
    wire_awg: c.wire?.awg ?? null,
    dimensions_json: dimensions,
    weight_kg: c.weightKg,
    ts_params_json: c.sub?.ts ?? c.speaker?.ts ?? null,
    spec_source_url: c.spec.url,
    spec_source_type: c.spec.type,
    spec_evidence: c.spec.evidence,
    last_verified_at: c.spec.verifiedAt,
    verification_status: c.verification,
    missing_fields: pgArray(c.missingFields),
    conflicts: pgArray(c.conflicts.map((x) => `[${x.status}] ${x.text}`)),
    geometry_accuracy: c.geometryAccuracy,
    identity_status: c.readiness.identity,
    price_status: c.readiness.price,
    cad_status: c.readiness.cad,
    recommendable: c.readiness.recommendable,
    recommendation_blockers: pgArray(c.readiness.blockers),
  };
}

export function toCsv(cs: CatalogComponent[]): string {
  const lines = [CSV_COLUMNS.join(',')];
  for (const c of cs) {
    const row = toRow(c);
    lines.push(CSV_COLUMNS.map((k) => csvCell(row[k])).join(','));
  }
  return lines.join('\n') + '\n';
}

export function toManifest(load: CatalogLoad, researchedAt: string) {
  const cs = load.components;
  return {
    generated_for: 'AnderAudio Studio Sprint 2B starter catalog',
    researched_at: researchedAt,
    policy: {
      units: 'Published units are kept in src/catalog/source.ts; this manifest and the CSV use mm / L / kg.',
      manufacturer_spec: 'Spec read on the manufacturer\'s own page on the research date.',
      retailer_listed: 'Spec from a retailer page or a search excerpt only. Re-verify before fabrication or purchasing.',
      price_verified_at: 'Set only when the price was read on an opened page; search-excerpt prices are observations and stay unverified.',
      estimates: 'None. Unpublished values are null and listed under missing_fields.',
      readiness: 'Identity, specs, price and CAD are verified separately. recommendable=false keeps a part out of automated recommendations; it can still be chosen manually, with its badges shown.',
    },
    totals: {
      accepted: cs.length,
      rejected: load.rejected.length,
      manufacturer_spec: cs.filter((c) => c.verification === 'manufacturer_spec').length,
      retailer_listed: cs.filter((c) => c.verification === 'retailer_listed').length,
      priced: cs.filter((c) => c.price.usd !== null).length,
      price_verified_on_page: cs.filter((c) => c.price.verifiedAt !== null).length,
      with_dimensional_proxy: cs.filter((c) => c.geometryAccuracy === 'dimensional_proxy').length,
      with_conflicts: cs.filter((c) => c.conflicts.length > 0).length,
      with_unresolved_conflicts: cs.filter((c) => c.conflicts.some((x) => x.status === 'unresolved')).length,
      identity_verified: cs.filter((c) => c.readiness.identity === 'verified').length,
      cad_ready: cs.filter((c) => c.readiness.cad === 'ready').length,
      recommendable: cs.filter((c) => c.readiness.recommendable).length,
    },
    rejected: load.rejected,
    components: cs.map((c) => ({
      id: c.id,
      product: `${c.brand} ${c.model}`,
      sku: c.sku,
      category: c.category,
      verification: c.verification,
      readiness: c.readiness,
      spec_source: c.spec,
      price: c.price,
      missing_fields: c.missingFields,
      conflicts: c.conflicts,
      notes: c.notes,
    })),
  };
}
