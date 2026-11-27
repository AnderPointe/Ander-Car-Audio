'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { lToFt3 } from '@/engine';
import { useBuildStore, useUiStore } from '@/store/useBuildStore';
import type { CheckState } from '@/store/derive';
import type { EngineeringWarning } from '@/store/warningRoutes';
import type { Bom } from '@/catalog/bom';
import { useStudio } from '../shell/StudioContext';

const DOT: Record<CheckState, string> = { pass: 'bg-aqua', warn: 'bg-orange', fail: 'bg-red-500', pending: 'bg-neutral-600', unverified: 'border-2 border-orange bg-transparent' };
const VERIFY_LABEL = { estimated: 'Estimated', user_measured: 'User-measured' } as const;

/** Persistent 64 px system HUD (spec §1–2). */
export function Hud() {
  const { d, enclosure, warnings, bom } = useStudio();
  const vehicle = useBuildStore((s) => s.project.vehicle);
  const deficit = d.system.deficitAmps;
  const enc = enclosure.result;

  return (
    <header className="sticky top-0 z-10 flex h-hud items-center gap-6 overflow-x-auto border-b border-line bg-ink/95 px-4 backdrop-blur" aria-label="System summary">
      <div className="min-w-0 shrink-0">
        <div className="max-w-56 truncate text-sm font-semibold">{vehicle.label}</div>
        <span className={`rounded px-1.5 text-[10px] font-semibold uppercase tracking-wider ${vehicle.verification === 'user_measured' ? 'bg-teal text-white' : 'border border-orange/60 text-orange'}`}>
          {VERIFY_LABEL[vehicle.verification]}
        </span>
      </div>
      <Metric label="Total RMS" value={`${d.systemRms.toLocaleString()} W`} />
      <Metric label="Final load" value={`${d.wiring.finalOhms} Ω`} tone={d.validations[0]!.state === 'fail' ? 'bad' : undefined} />
      <Metric
        label="Electrical"
        value={`${deficit > 0 ? '−' : '+'}${Math.abs(deficit).toFixed(0)} A`}
        tone={deficit > 0 ? 'warn' : 'good'}
        title={deficit > 0 ? `Charging system is ${deficit.toFixed(0)} A short at ${d.system.alternatorAmps.toFixed(0)} A output` : 'Headroom above total demand'}
      />
      <CostMetric bom={bom} />
      <Metric label="Enclosure" value={enc ? `${lToFt3(enc.netL).toFixed(2)} ft³` : enclosure.busy ? 'Solving…' : '—'} sub={enc?.port ? `@ ${enc.port.tuningHz} Hz` : enc ? 'sealed' : undefined} />
      <ul className="hidden shrink-0 items-center gap-1.5 lg:flex" aria-label="Engineering validation">
        {d.validations.map((v) => (
          <li key={v.id} title={`${v.label} — ${v.detail}`}>
            <span className={`block h-2.5 w-2.5 rounded-full ${DOT[v.state]}`} aria-hidden />
            <span className="sr-only">{v.label}: {v.state}</span>
          </li>
        ))}
      </ul>
      <div className="ml-auto shrink-0">
        <WarningsMenu warnings={warnings} />
      </div>
    </header>
  );
}

function Metric({ label, value, sub, tone, title }: { label: string; value: string; sub?: string; tone?: 'good' | 'warn' | 'bad'; title?: string }) {
  const color = tone === 'good' ? 'text-aqua' : tone === 'warn' ? 'text-orange' : tone === 'bad' ? 'text-red-400' : 'text-white';
  return (
    <div className="shrink-0" title={title}>
      <div className="text-[10px] uppercase tracking-wider text-neutral-500">{label}</div>
      <div className={`num text-base font-semibold leading-tight ${color}`}>
        {value}
        {sub && <span className="ml-1 text-[11px] font-normal text-neutral-500">{sub}</span>}
      </div>
    </div>
  );
}

function WarningsMenu({ warnings }: { warnings: EngineeringWarning[] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { buildId } = useStudio();
  const requestFocus = useUiStore((s) => s.requestFocus);
  const ref = useRef<HTMLDivElement>(null);
  const critical = warnings.filter((w) => w.severity === 'critical').length;
  const actionable = warnings.filter((w) => w.severity !== 'info').length;

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        className={`rounded border px-3 py-1.5 text-xs font-semibold ${critical ? 'border-red-500/60 text-red-300' : actionable ? 'border-orange/60 text-orange' : 'border-line text-aqua'}`}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((o) => !o)}
      >
        {critical ? `${critical} critical · ` : ''}
        {actionable} warning{actionable === 1 ? '' : 's'}
      </button>
      {open && (
        <div className="fixed right-4 top-[68px] z-30 max-h-[70vh] w-[min(420px,calc(100vw-2rem))] overflow-auto rounded-lg border border-line bg-panel p-2 shadow-2xl" role="menu">
          {warnings.length === 0 && <p className="p-3 text-sm text-muted">No warnings.</p>}
          {warnings.map((w) => (
            <button
              key={w.id}
              role="menuitem"
              className="block w-full rounded px-3 py-2 text-left text-sm hover:bg-raise focus:bg-raise focus:outline-none"
              onClick={() => {
                setOpen(false);
                router.push(`/studio/${buildId}/${w.targetTab}`);
                if (w.targetControl) requestFocus(w.targetControl);
              }}
            >
              <span className={`mr-2 text-[10px] font-bold uppercase tracking-wider ${w.severity === 'critical' ? 'text-red-400' : w.severity === 'warning' ? 'text-orange' : 'text-muted'}`}>
                {w.severity}
              </span>
              {w.message}
              <span className="mt-0.5 block text-[11px] text-neutral-500">
                Go to {w.targetTab}
                {w.blocksExport ? ' · blocks export' : w.acknowledgeable ? ' · planning-only export' : ''}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function CostMetric({ bom }: { bom: Bom }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  const priced = bom.lines.some((l) => l.total !== null);
  return (
    <div ref={ref} className="shrink-0">
      <button className="text-left" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)} title="Show the bill of materials">
        <div className="text-[10px] uppercase tracking-wider text-neutral-500">Est. cost</div>
        <div className="num text-base font-semibold leading-tight text-white">
          {priced ? `$${bom.pricedTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : '—'}
          {bom.unpricedCount > 0 && <span className="ml-1 text-[11px] font-normal text-orange">+{bom.unpricedCount} unpriced</span>}
        </div>
      </button>
      {open && (
        <div className="fixed left-1/2 top-[68px] z-30 max-h-[70vh] w-[min(560px,calc(100vw-2rem))] -translate-x-1/2 overflow-auto rounded-lg border border-line bg-panel p-3 shadow-2xl" role="dialog" aria-label="Bill of materials">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-aqua">Bill of materials</h3>
          <table className="w-full text-sm">
            <thead className="text-left text-[11px] uppercase tracking-wider text-neutral-500">
              <tr><th className="py-1">Item</th><th className="text-right">Qty</th><th className="text-right">Total</th></tr>
            </thead>
            <tbody>
              {bom.lines.map((l) => (
                <tr key={l.key} className="border-t border-line align-top">
                  <td className="py-1.5 pr-2">
                    {l.label}
                    {l.note && <span className="block text-[11px] text-neutral-500">{l.note}</span>}
                  </td>
                  <td className="num text-right">{l.qty > 0 ? `${l.qty}${l.unit === 'foot' ? ' ft' : l.unit === 'pair' ? ' pr' : ''}` : '—'}</td>
                  <td className="num text-right">
                    {l.total !== null ? `$${l.total.toFixed(2)}` : <span className="text-orange">unpriced</span>}
                    {l.total !== null && !l.priceVerified && <span className="block text-[10px] text-neutral-500">price unverified</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-[11px] text-neutral-500">
            {bom.complete ? 'All lines priced.' : `Partial total — ${bom.unpricedCount} line(s) have no published price.`} Prices are research-date observations, not quotes; tax and shipping excluded.
          </p>
        </div>
      )}
    </div>
  );
}
