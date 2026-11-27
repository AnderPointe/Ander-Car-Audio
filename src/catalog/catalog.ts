/**
 * Catalog normalisation, validation and engine mapping (Sprint 2B).
 *
 * - Converts published units to the engine contract (mm, L, kg).
 * - Derives verification status from evidence — never hand-assigned:
 *     manufacturer_spec  ← spec read on the manufacturer's own page
 *     retailer_listed    ← anything else (retailer page or search excerpt)
 * - Computes missing fields per category from the Sprint 2B data checklist.
 * - Rejects invalid and duplicate records.
 */
import { z } from 'zod';
import type { Awg, Dims } from '@/engine';
import { ft3ToL, inToMm } from '@/engine';
import { SOURCE_CATALOG, type Conflict, type SourceComponent, type TS } from './source';

export type CatalogCategory = SourceComponent['category'];
export type CatalogVerification = 'manufacturer_spec' | 'retailer_listed';

export interface CatalogComponent {
  id: string;
  category: CatalogCategory;
  brand: string;
  model: string;
  sku: string | null;
  tier: SourceComponent['tier'];
  /** L × W × H in mm when published. Length is the long horizontal axis. */
  dimensionsMm: { l: number; w: number; h: number } | null;
  weightKg: number | null;
  price: { usd: number | null; per: 'each' | 'pair' | 'foot' | 'package'; retailer: string; url: string; verifiedAt: string | null; evidence: string };
  availability: string | null;
  spec: { url: string; type: string; evidence: string; verifiedAt: string };
  verification: CatalogVerification;
  missingFields: string[];
  conflicts: Conflict[];
  notes: string | null;
  /**
   * Readiness on separate axes (Sprint 2B review): a confirmed model number does not
   * make a part a validated CAD component, and a spec does not make a price real.
   */
  readiness: Readiness;
  /** Visualisation: proxies only until real 3D assets exist. */
  geometryAccuracy: 'dimensional_proxy' | 'none';
  // Category payloads in engine units
  sub?: { coils: 1 | 2 | 4; ohmsPerCoil: number; rmsWatts: number; peakWatts: number | null; displacementL: number | null; mountDepthMm: number | null; cutoutDiaMm: number | null; outsideDiaMm: number | null; ts: TS };
  amp?: { channels: number; ratings: Record<string, number>; minRatedOhms: number; maxStatedOhms: number | null; bridged: { ohms: number; watts: number; channels: number } | null; vMin: number | null; vMax: number | null; fuseA: number | null; maxCurrentA: number | null; inputAwg: Awg | null; efficiency: number | null; totalRmsAtMin: number };
  speaker?: { sizeIn: number; rmsWatts: number; ohms: number; mountDepthMm: number | null; cutoutDiaMm: number | null; outsideDiaMm: number | null; ts: TS };
  battery?: { chemistry: 'AGM' | 'LiFePO4' | 'LTO' | 'flooded'; ampHours: number; cca: number | null; maxChargeV: number | null; bciGroup: string | null };
  alternator?: { ratedAmps: number; idleAmps: number | null; fitmentClaim: string; expeditionNamed: boolean };
  wire?: { awg: Awg; conductor: string; outsideDiaMm: number | null; insulationTempC: number | null };
  electronics?: { currentDrawA: number | null; fuseA: number | null; extra: Record<string, string | number> };
}

export interface Readiness {
  /** SKU published by the manufacturer. */
  identity: 'verified' | 'retailer_sku' | 'model_only';
  specs: 'manufacturer' | 'retailer';
  price: 'verified' | 'observed' | 'missing';
  cad: 'ready' | 'not_ready' | 'not_applicable';
  cadMissing: string[];
  /** May the (Sprint 4) AI pairer recommend this part automatically? */
  recommendable: boolean;
  blockers: string[];
}

const CAD_NEEDS: Partial<Record<CatalogCategory, string[]>> = {
  subwoofer: ['outside_diameter', 'cutout', 'mount_depth', 'displacement'],
  speaker: ['outside_diameter', 'cutout', 'mount_depth'],
  amp_mono: ['dimensions'], amp_multi: ['dimensions'], battery: ['dimensions'],
  dsp: ['dimensions'], head_unit: ['dimensions'], distribution: ['dimensions'],
};

/** Electrical facts a recommendation must not proceed without. */
const ELECTRICAL_NEEDS: Partial<Record<CatalogCategory, string[]>> = {
  amp_mono: ['operating_voltage', 'fuse_rating'],
  amp_multi: ['operating_voltage', 'fuse_rating'],
  battery: ['charge_voltage'],
  alternator: ['idle_output', 'fitment_2018_expedition_confirmed'],
  wiring: ['insulation_temperature_rating'],
};

export function readiness(c: CatalogComponent, skuSource: 'manufacturer' | 'retailer' | null): Readiness {
  const cadNeeds = CAD_NEEDS[c.category];
  const cadMissing = cadNeeds ? cadNeeds.filter((f) => c.missingFields.includes(f)) : [];
  const cad: Readiness['cad'] = !cadNeeds ? 'not_applicable' : cadMissing.length ? 'not_ready' : 'ready';
  const identity: Readiness['identity'] = !c.sku ? 'model_only' : skuSource === 'manufacturer' ? 'verified' : 'retailer_sku';
  const specs: Readiness['specs'] = c.verification === 'manufacturer_spec' ? 'manufacturer' : 'retailer';
  const price: Readiness['price'] = c.price.usd === null ? 'missing' : c.price.verifiedAt ? 'verified' : 'observed';

  const blockers: string[] = [];
  if (specs !== 'manufacturer') blockers.push('specs not read on a manufacturer page');
  const open = c.conflicts.filter((x) => x.status === 'unresolved');
  if (open.length) blockers.push(`${open.length} unresolved source conflict(s)`);
  if (cad === 'not_ready') blockers.push(`missing CAD dimensions: ${cadMissing.join(', ')}`);
  const elec = (ELECTRICAL_NEEDS[c.category] ?? []).filter((f) => c.missingFields.includes(f));
  if (elec.length) blockers.push(`missing electrical data: ${elec.join(', ')}`);
  if (price === 'missing') blockers.push('no published price');
  if (identity === 'model_only') blockers.push('no SKU to order against');

  return { identity, specs, price, cad, cadMissing, recommendable: blockers.length === 0, blockers };
}

const r = (n: number, p = 2) => Math.round(n * 10 ** p) / 10 ** p;
const lbToKg = (lb: number) => lb * 0.45359237;

function dims(c: SourceComponent): CatalogComponent['dimensionsMm'] {
  if (c.dimsMm) return { ...c.dimsMm };
  if (c.dimsIn) return { l: r(inToMm(c.dimsIn.l), 1), w: r(inToMm(c.dimsIn.w), 1), h: r(inToMm(c.dimsIn.h), 1) };
  return null;
}

function missing(c: SourceComponent, d: CatalogComponent['dimensionsMm'], weightKg: number | null): string[] {
  const m: string[] = [];
  const need = (cond: boolean, field: string) => !cond && m.push(field);
  need(!!c.sku, 'sku');
  need(c.price.usd !== null, 'price');
  need(c.price.evidence === 'page_fetched', 'price_verified_on_page');
  need(c.availability !== null, 'availability');
  need(c.spec.evidence === 'page_fetched' && c.spec.type === 'manufacturer', 'manufacturer_spec_page');
  need(false, 'image');
  need(false, 'model_3d');
  switch (c.category) {
    case 'subwoofer':
      need(c.displacementFt3 !== null, 'displacement');
      need(c.mountDepthIn !== null, 'mount_depth');
      need(c.cutoutIn !== null, 'cutout');
      need(c.outsideDiaIn !== null, 'outside_diameter');
      need(weightKg !== null, 'weight');
      for (const k of ['re', 'fs', 'vasL', 'qts', 'xmaxMm'] as (keyof TS)[]) need(c.ts[k] !== undefined, `ts_${k}`);
      need(false, 'bolt_pattern');
      break;
    case 'speaker':
      need(c.mountDepthIn !== null, 'mount_depth');
      need(c.cutoutIn !== null, 'cutout');
      need(c.outsideDiaIn !== null, 'outside_diameter');
      need(weightKg !== null, 'weight');
      for (const k of ['re', 'fs', 'vasL', 'qts', 'xmaxMm'] as (keyof TS)[]) need(c.ts[k] !== undefined, `ts_${k}`);
      need(false, 'bolt_pattern');
      break;
    case 'amp_mono':
    case 'amp_multi':
      need(d !== null, 'dimensions');
      need(weightKg !== null, 'weight');
      need(c.vMin !== null && c.vMax !== null, 'operating_voltage');
      need(c.fuseA !== null, 'fuse_rating');
      need(c.maxCurrentA !== null, 'max_current');
      need(c.inputAwg !== null, 'input_gauge');
      need(c.efficiencyPct !== null, 'efficiency');
      need(false, 'mounting_hole_pattern');
      break;
    case 'battery':
      need(d !== null, 'dimensions');
      need(weightKg !== null, 'weight');
      need(c.cca !== null, 'cca');
      need(c.maxChargeV !== null, 'charge_voltage');
      break;
    case 'alternator':
      need(c.idleA !== null, 'idle_output');
      need(c.expeditionNamed, 'fitment_2018_expedition_confirmed');
      need(false, 'output_curve');
      need(false, 'pulley_ratio');
      break;
    case 'wiring':
      need(c.outsideDiaMm !== null, 'outside_diameter');
      need(c.insulationTempC !== null, 'insulation_temperature_rating');
      need(false, 'strand_count');
      break;
    default:
      need(d !== null, 'dimensions');
      need(weightKg !== null, 'weight');
      need(c.currentDrawA !== null, 'current_draw');
      need(c.fuseA !== null, 'fuse_rating');
  }
  return m;
}

export function normalize(c: SourceComponent): CatalogComponent {
  const d = dims(c);
  const weightKg = c.weightKg ?? (c.weightLb != null ? r(lbToKg(c.weightLb), 2) : null);
  const verification: CatalogVerification =
    c.spec.type === 'manufacturer' && c.spec.evidence === 'page_fetched' ? 'manufacturer_spec' : 'retailer_listed';

  const base: CatalogComponent = {
    id: c.id,
    category: c.category,
    brand: c.brand,
    model: c.model,
    sku: c.sku,
    tier: c.tier,
    dimensionsMm: d,
    weightKg,
    price: {
      usd: c.price.usd,
      per: c.price.per,
      retailer: c.price.retailer,
      url: c.price.url,
      evidence: c.price.evidence,
      verifiedAt: c.price.evidence === 'page_fetched' && c.price.usd !== null ? c.price.at : null,
    },
    availability: c.availability,
    spec: { url: c.spec.url, type: c.spec.type, evidence: c.spec.evidence, verifiedAt: c.spec.at },
    verification,
    missingFields: missing(c, d, weightKg),
    conflicts: c.conflicts,
    notes: c.notes ?? null,
    geometryAccuracy: 'none',
    readiness: undefined as unknown as Readiness, // set below once payloads exist
  };

  switch (c.category) {
    case 'subwoofer':
      base.sub = {
        coils: c.coils, ohmsPerCoil: c.ohmsPerCoil, rmsWatts: c.rmsW, peakWatts: c.peakW,
        displacementL: c.displacementFt3 !== null ? r(ft3ToL(c.displacementFt3), 3) : null,
        mountDepthMm: c.mountDepthIn !== null ? r(inToMm(c.mountDepthIn), 1) : null,
        cutoutDiaMm: c.cutoutIn !== null ? r(inToMm(c.cutoutIn), 1) : null,
        outsideDiaMm: c.outsideDiaIn !== null ? r(inToMm(c.outsideDiaIn), 1) : null,
        ts: c.ts,
      };
      if (base.sub.outsideDiaMm && base.sub.mountDepthMm) base.geometryAccuracy = 'dimensional_proxy';
      break;
    case 'speaker':
      base.speaker = {
        sizeIn: c.sizeIn, rmsWatts: c.rmsW, ohms: c.ohms,
        mountDepthMm: c.mountDepthIn !== null ? r(inToMm(c.mountDepthIn), 1) : null,
        cutoutDiaMm: c.cutoutIn !== null ? r(inToMm(c.cutoutIn), 1) : null,
        outsideDiaMm: c.outsideDiaIn !== null ? r(inToMm(c.outsideDiaIn), 1) : null,
        ts: c.ts,
      };
      if (base.speaker.outsideDiaMm && base.speaker.mountDepthMm) base.geometryAccuracy = 'dimensional_proxy';
      break;
    case 'amp_mono':
    case 'amp_multi': {
      const loads = Object.keys(c.ratingsW).map(Number).sort((a, b) => a - b);
      const minRatedOhms = loads[0]!;
      const perCh = c.ratingsW[String(minRatedOhms)]!;
      base.amp = {
        channels: c.channels, ratings: { ...c.ratingsW }, minRatedOhms, maxStatedOhms: c.maxStatedOhms ?? null, bridged: c.bridgedW ?? null,
        vMin: c.vMin, vMax: c.vMax, fuseA: c.fuseA, maxCurrentA: c.maxCurrentA,
        inputAwg: (c.inputAwg as Awg | null) ?? null,
        efficiency: c.efficiencyPct !== null ? c.efficiencyPct / 100 : null,
        totalRmsAtMin: perCh * c.channels,
      };
      if (d) base.geometryAccuracy = 'dimensional_proxy';
      break;
    }
    case 'battery':
      base.battery = { chemistry: c.chemistry, ampHours: c.ah, cca: c.cca, maxChargeV: c.maxChargeV, bciGroup: c.bciGroup };
      if (d) base.geometryAccuracy = 'dimensional_proxy';
      break;
    case 'alternator':
      base.alternator = { ratedAmps: c.ratedA, idleAmps: c.idleA, fitmentClaim: c.fitmentClaim, expeditionNamed: c.expeditionNamed };
      break;
    case 'wiring':
      base.wire = { awg: c.awg, conductor: c.conductor, outsideDiaMm: c.outsideDiaMm, insulationTempC: c.insulationTempC };
      break;
    default:
      base.electronics = { currentDrawA: c.currentDrawA, fuseA: c.fuseA, extra: c.extra };
      if (d) base.geometryAccuracy = 'dimensional_proxy';
  }
  base.readiness = readiness(base, c.skuSource);
  return base;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const url = z.string().url().refine((u) => u.startsWith('https://'), 'must be https');
const pos = z.number().finite().positive();

export const CatalogRowSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]{2,63}$/),
    category: z.enum(['subwoofer', 'amp_mono', 'amp_multi', 'speaker', 'battery', 'alternator', 'wiring', 'dsp', 'head_unit', 'distribution']),
    brand: z.string().min(1).max(80),
    model: z.string().min(1).max(120),
    sku: z.string().min(1).max(60).nullable(),
    dimensionsMm: z.object({ l: pos.max(2000), w: pos.max(2000), h: pos.max(2000) }).nullable(),
    weightKg: pos.max(200).nullable(),
    price: z.object({ usd: pos.max(100_000).nullable(), url, verifiedAt: z.string().nullable() }).passthrough(),
    spec: z.object({ url, verifiedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).passthrough(),
    verification: z.enum(['manufacturer_spec', 'retailer_listed']),
  })
  .passthrough()
  .superRefine((c, ctx) => {
    const cc = c as unknown as CatalogComponent;
    if (cc.sub) {
      if (cc.sub.rmsWatts <= 0 || cc.sub.ohmsPerCoil <= 0) ctx.addIssue({ code: 'custom', message: 'sub needs rms and coil impedance' });
      if (cc.sub.cutoutDiaMm && cc.sub.outsideDiaMm && cc.sub.cutoutDiaMm >= cc.sub.outsideDiaMm)
        ctx.addIssue({ code: 'custom', message: 'cutout must be smaller than outside diameter' });
    }
    if (cc.amp && Object.values(cc.amp.ratings).some((w) => !(w > 0))) ctx.addIssue({ code: 'custom', message: 'amp ratings must be positive' });
    if (cc.amp && cc.amp.vMin !== null && cc.amp.vMax !== null && cc.amp.vMin >= cc.amp.vMax)
      ctx.addIssue({ code: 'custom', message: 'vMin must be below vMax' });
    if (cc.verification === 'manufacturer_spec' && !(cc.spec.type === 'manufacturer' && cc.spec.evidence === 'page_fetched'))
      ctx.addIssue({ code: 'custom', message: 'manufacturer_spec requires a fetched manufacturer page' });
  });

export interface CatalogLoad {
  components: CatalogComponent[];
  rejected: { id: string; reason: string }[];
}

/** Normalise, validate and de-duplicate. Duplicates (by id, sku, or brand+model) are rejected, first wins. */
export function loadCatalog(source: SourceComponent[] = SOURCE_CATALOG): CatalogLoad {
  const components: CatalogComponent[] = [];
  const rejected: CatalogLoad['rejected'] = [];
  const seen = new Set<string>();
  for (const s of source) {
    let c: CatalogComponent;
    try {
      c = normalize(s);
    } catch (e) {
      rejected.push({ id: s.id, reason: `normalise failed: ${(e as Error).message}` });
      continue;
    }
    const v = CatalogRowSchema.safeParse(c);
    if (!v.success) {
      rejected.push({ id: s.id, reason: v.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
      continue;
    }
    const keys = [`id:${c.id}`, `bm:${c.brand.toLowerCase()}|${c.model.toLowerCase()}`, ...(c.sku ? [`sku:${c.brand.toLowerCase()}|${c.sku.toLowerCase()}`] : [])];
    const dup = keys.find((k) => seen.has(k));
    if (dup) {
      rejected.push({ id: c.id, reason: `duplicate (${dup})` });
      continue;
    }
    keys.forEach((k) => seen.add(k));
    components.push(c);
  }
  return { components, rejected };
}

let cached: CatalogLoad | null = null;
export function catalog(): CatalogLoad {
  return (cached ??= loadCatalog());
}

export function componentById(id: string): CatalogComponent | undefined {
  return catalog().components.find((c) => c.id === id);
}

// ---------------------------------------------------------------------------
// Dimensional proxies (Sprint 3 consumes these)
// ---------------------------------------------------------------------------

export interface ComponentProxy {
  componentId: string;
  shape: 'box' | 'cylinder';
  /** Box: [x, y, z] mm. Cylinder: [diameter, depth, diameter]. */
  sizeMm: [number, number, number];
  accuracy: 'dimensional_proxy';
  label: string;
}

/** Bounding geometry from PUBLISHED dimensions only. Returns null when not published — never guessed. */
export function componentProxy(c: CatalogComponent): ComponentProxy | null {
  const label = `${c.brand} ${c.model} — dimensional proxy, not a manufacturer 3D model`;
  if (c.sub?.outsideDiaMm && c.sub.mountDepthMm)
    return { componentId: c.id, shape: 'cylinder', sizeMm: [c.sub.outsideDiaMm, c.sub.mountDepthMm, c.sub.outsideDiaMm], accuracy: 'dimensional_proxy', label };
  if (c.speaker?.outsideDiaMm && c.speaker.mountDepthMm)
    return { componentId: c.id, shape: 'cylinder', sizeMm: [c.speaker.outsideDiaMm, c.speaker.mountDepthMm, c.speaker.outsideDiaMm], accuracy: 'dimensional_proxy', label };
  if (c.dimensionsMm) {
    // Lay flat: length on X, height on Y, width on Z.
    const d = c.dimensionsMm;
    return { componentId: c.id, shape: 'box', sizeMm: [d.l, d.h, d.w], accuracy: 'dimensional_proxy', label };
  }
  return null;
}

export type { Dims };
