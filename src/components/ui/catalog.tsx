'use client';
import { catalog, componentById, type CatalogCategory, type CatalogComponent } from '@/catalog/catalog';
import { useBuildStore } from '@/store/useBuildStore';
import { filterCatalogComponents, componentAllowed } from '@/catalog/brandFilters';

export function CatalogSelect({
  id, label, categories, value, onPick, placeholder = 'Choose from catalog…', manualLabel,
}: {
  id?: string;
  label?: string;
  categories: CatalogCategory[];
  value?: string | null;
  onPick: (c: CatalogComponent | null) => void;
  placeholder?: string;
  /** When set, offers a "manual entry" option that picks null. */
  manualLabel?: string;
}) {
  const prefs = useBuildStore(s => s.project.brandPreferences);
  const items = filterCatalogComponents(catalog().components.filter((c) => categories.includes(c.category)),prefs);
  const retained = value ? componentById(value) : undefined;
  const retainedExcluded = retained && categories.includes(retained.category) && !componentAllowed(retained,prefs);
  return (
    <label className="block">
      {label && <span className="mb-1 block text-xs text-muted">{label}</span>}
      <select
        id={id}
        className="w-full rounded border border-line bg-ink px-2 py-1.5 text-sm"
        value={value ?? ''}
        onChange={(e) => {
          const v = e.target.value;
          if (v === '__manual') return onPick(null);
          const c = v ? componentById(v) : undefined;
          if (c && categories.includes(c.category) && componentAllowed(c,prefs)) onPick(c);
        }}
      >
        {!manualLabel && <option value="">{placeholder}</option>}
        {manualLabel && <option value="__manual">{manualLabel}</option>}
        {retainedExcluded && <option value={retained.id} disabled>{retained.brand} {retained.model} · retained (outside preference)</option>}
        {items.map((c) => (
          <option key={c.id} value={c.id}>
            {c.brand} {c.model}
            {c.price.usd !== null ? ` — $${c.price.usd.toLocaleString()}${c.price.per === 'foot' ? '/ft' : c.price.per === 'pair' ? '/pr' : ''}` : ' — price n/a'}
            {c.verification === 'retailer_listed' ? ' · retailer-listed' : ''}
          </option>
        ))}
      </select>
      {prefs.mode==='exclusive' && items.length===0 && <span className="block text-xs text-orange">No catalog models in the selected brand preferences. Change preferences in Manufacturers or use existing manual entry controls.</span>}
    </label>
  );
}

export function CatalogBadge({ c, edited }: { c: CatalogComponent; edited?: boolean }) {
  const mfr = c.verification === 'manufacturer_spec';
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-[11px]">
      <a
        href={c.spec.url}
        target="_blank"
        rel="noopener noreferrer"
        className={`rounded px-1.5 py-0.5 font-semibold ${mfr ? 'bg-teal text-white' : 'border border-orange/60 text-orange'}`}
        title={`Spec source: ${c.spec.url} (${c.spec.evidence.replace('_', ' ')}, ${c.spec.verifiedAt})`}
      >
        {mfr ? 'Manufacturer spec' : 'Retailer-listed'}
      </a>
      {c.missingFields.length > 0 && <span className="text-neutral-500" title={c.missingFields.join(', ')}>{c.missingFields.length} fields unpublished</span>}
      {c.conflicts.some((x) => x.status === 'unresolved') && (
        <span className="text-orange" title={c.conflicts.map((x) => `[${x.status}] ${x.text}`).join('\n')}>
          {c.conflicts.filter((x) => x.status === 'unresolved').length} unresolved conflict(s)
        </span>
      )}
      <span className={c.readiness.cad === 'not_ready' ? 'text-orange' : 'text-neutral-500'} title={c.readiness.cadMissing.join(', ')}>
        {c.readiness.cad === 'ready' ? 'CAD dims published' : c.readiness.cad === 'not_ready' ? 'Not CAD-ready' : ''}
      </span>
      {!c.readiness.recommendable && (
        <span className="text-neutral-500" title={c.readiness.blockers.join('\n')}>manual pick only</span>
      )}
      {edited && <span className="text-orange">edited — differs from catalog</span>}
    </span>
  );
}
