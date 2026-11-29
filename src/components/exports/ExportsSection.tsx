'use client';
/**
 * Parts & Export Center (Sprint 3C, slice 1). One master BOM built from the
 * same engine, catalog, enclosure and rack data as every other section.
 */
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useStudio } from '@/components/shell/StudioContext';
import { useBuildStore } from '@/store/useBuildStore';
import { buildMasterBom, CATEGORY_LABEL, type MasterCategory, type MasterLine, type PurchaseStatus } from '@/exports/master';
import { inventoryCsv, materialsCsv, purchasingCsv } from '@/exports/csv';
import { exportAvailability, type Availability, type ExportFormat } from '@/exports/availability';
import { download } from '../ui/download';
import { NumberField, Section } from '../ui/fields';

const usd = (n: number) => n.toLocaleString(undefined, { style: 'currency', currency: 'USD' });
const STATE_TONE: Record<Availability['state'], string> = {
  available: 'text-teal',
  acknowledge: 'text-amber-400',
  blocked: 'text-red-400',
  unsupported: 'text-neutral-500',
  planned: 'text-neutral-400',
};
const STATE_LABEL: Record<Availability['state'], string> = { available: 'Available', acknowledge: 'Planning-only', blocked: 'Blocked', unsupported: 'Not supported', planned: 'Planned' };

export function ExportsSection() {
  const { buildId, d, enclosure, gate, rackGate } = useStudio();
  const project = useBuildStore((s) => s.project);
  const update = useBuildStore((s) => s.update);
  const master = useMemo(() => buildMasterBom(project, d, enclosure.result), [project, d, enclosure.result]);
  const { budget } = master;
  const [filter, setFilter] = useState<'all' | PurchaseStatus>('all');
  const avail = exportAvailability({ gate, rackGate, rackInUse: project.rack.enabled && project.rack.placements.length > 0, enclosureReady: !!enclosure.result });
  const slug = (project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'build').slice(0, 40);

  const setStatus = (key: string, status: PurchaseStatus) =>
    update((p) => {
      const next = { ...p.purchasing.status };
      if (status === 'needed') delete next[key];
      else next[key] = status;
      return { ...p, purchasing: { ...p.purchasing, status: next } };
    });

  const groups = (Object.keys(CATEGORY_LABEL) as MasterCategory[]).map((c) => ({
    c,
    lines: master.lines.filter((l) => l.category === c && (filter === 'all' || l.status === filter)),
  }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-lg font-semibold">Parts &amp; Export Center</h1>
        <span className="text-sm text-neutral-400">{project.vehicle.label}</span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <div role="group" aria-label="Filter by purchase status" className="flex gap-1 text-xs">
            {(['all', 'needed', 'ordered', 'have'] as const).map((f) => (
              <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={`rounded-full px-2.5 py-0.5 ${filter === f ? 'bg-teal text-white' : 'border border-line text-neutral-400 hover:text-white'}`}>
                {f === 'all' ? 'All' : f[0]!.toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>
          {groups.map(({ c, lines }) => (
            <Section key={c} title={`${CATEGORY_LABEL[c]} (${lines.length})`} id={`bom-${c}`}>
              {lines.length === 0 ? <p className="text-xs text-neutral-500">Nothing here.</p> : <BomTable lines={lines} onStatus={setStatus} />}
            </Section>
          ))}
        </div>

        <div className="space-y-4">
          <Section title="Budget">
            <NumberField id="ctl-budget" label="Target budget" suffix="USD" allowEmpty value={project.purchasing.budgetUsd} onChange={(v) => update((p) => ({ ...p, purchasing: { ...p.purchasing, budgetUsd: v } }))} />
            <dl className="mt-3 space-y-1 text-sm" id="budget-summary" data-unpriced={budget.unpricedCount} data-priced={budget.pricedTotal}>
              <div className="flex justify-between"><dt className="text-neutral-400">Priced lines</dt><dd className="num">{usd(budget.pricedTotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-neutral-400">Missing prices</dt><dd className={`num ${budget.unpricedCount ? 'text-orange' : ''}`}>{budget.unpricedCount} line{budget.unpricedCount === 1 ? '' : 's'}</dd></div>
              <div className="flex justify-between"><dt className="text-neutral-400">Ordered / in hand</dt><dd className="num">{usd(budget.committedUsd)}</dd></div>
              {budget.remainingAtMostUsd !== null && (
                <div className="flex justify-between">
                  <dt className="text-neutral-400">Remaining</dt>
                  <dd className={`num ${budget.overBudget ? 'text-red-400' : ''}`}>{budget.complete ? '' : 'at most '}{usd(budget.remainingAtMostUsd)}</dd>
                </div>
              )}
            </dl>
            <p className="mt-2 text-[11px] text-neutral-500">
              {budget.complete ? 'Every line is priced.' : 'Totals are partial: lines without a verified price are not counted as $0, so the real cost is higher than shown.'}
            </p>
          </Section>

          <Section title="Exports">
            <div className="space-y-1.5">
              <button type="button" className="btn w-full text-left" onClick={() => download(`${slug}-purchasing.csv`, purchasingCsv(master.lines), 'text/csv')}>Purchasing list (CSV)</button>
              <button type="button" className="btn w-full text-left" onClick={() => download(`${slug}-inventory.csv`, inventoryCsv(master.lines), 'text/csv')}>Inventory &amp; status (CSV)</button>
              <button type="button" className="btn w-full text-left" onClick={() => download(`${slug}-materials.csv`, materialsCsv(master.lines), 'text/csv')}>Materials &amp; consumables (CSV)</button>
            </div>
            <ul className="mt-3 space-y-1.5 text-xs" aria-label="Export availability">
              {(['pdf', 'csv', 'dxf', 'svg', 'step', 'stl'] as ExportFormat[]).map((f) => (
                <li key={f} data-format={f} data-state={avail[f].map((a) => a.state).join(',')}>
                  <span className="font-semibold uppercase">{f}</span>
                  {avail[f].map((a, i) => (
                    <span key={i} className="block pl-3">
                      <span className={STATE_TONE[a.state]}>{STATE_LABEL[a.state]}</span> <span className="text-neutral-500">· {a.detail}</span>
                    </span>
                  ))}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] text-neutral-500">
              Drawings export from <Link className="text-aqua hover:underline" href={`/studio/${buildId}/enclosure`}>Enclosure &amp; CAD</Link> and the <Link className="text-aqua hover:underline" href={`/studio/${buildId}/garage`}>Amp Rack</Link> through their gates. Availability depends on measurement provenance, geometry validation and safety gates.
            </p>
          </Section>
        </div>
      </div>
    </div>
  );
}

function BomTable({ lines, onStatus }: { lines: MasterLine[]; onStatus: (key: string, s: PurchaseStatus) => void }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="text-left text-neutral-500">
          <tr>
            <th className="py-1 pr-2 font-normal">Item</th>
            <th className="py-1 pr-2 font-normal">SKU</th>
            <th className="py-1 pr-2 text-right font-normal">Qty</th>
            <th className="py-1 pr-2 text-right font-normal">Price</th>
            <th className="py-1 font-normal">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {lines.map((l) => (
            <tr key={l.key} data-line={l.key} data-price-status={l.priceStatus}>
              <td className="py-1.5 pr-2">
                <span className="block">{l.label}</span>
                {l.note && <span className="block text-[10px] text-neutral-500">{l.note}</span>}
                {l.basis === 'planning' && <span className="text-[10px] text-amber-400">planning estimate</span>}
              </td>
              <td className="py-1.5 pr-2 num text-neutral-400">{l.sku ?? '—'}</td>
              <td className="py-1.5 pr-2 text-right num">{l.qty > 0 ? `${l.qty} ${l.unit === 'each' ? '' : l.unit}` : 'TBD'}</td>
              <td className="py-1.5 pr-2 text-right num">
                {l.total !== null ? (
                  <>
                    {usd(l.total)}
                    {l.url && l.retailer && (
                      <a className="block text-[10px] text-aqua hover:underline" href={l.url} target="_blank" rel="noopener noreferrer nofollow">{l.retailer}</a>
                    )}
                    {l.priceStatus === 'unverified' && <span className="block text-[10px] text-amber-400">unverified</span>}
                  </>
                ) : (
                  <span className="text-orange">price missing</span>
                )}
              </td>
              <td className="py-1.5">
                <select aria-label={`Status of ${l.label}`} className="rounded border border-line bg-ink px-1 py-0.5" value={l.status} onChange={(e) => onStatus(l.key, e.target.value as PurchaseStatus)}>
                  <option value="needed">Needed</option>
                  <option value="ordered">Ordered</option>
                  <option value="have">Have</option>
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
