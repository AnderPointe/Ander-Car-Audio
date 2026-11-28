'use client';
/**
 * Collapsible single-scene vehicle switcher (clean-room; procedural
 * class shells only). Selecting a card writes the vehicle record through
 * useBuildStore so the HUD, fit check and every other section update.
 */
import { useState } from 'react';
import { BODY_CLASS_LABEL, CLASS_FILTERS, filterPresets, presetById, type ClassFilter } from '@/garage/presets';
import { BADGE_LABEL, selectVehicle, switchNeedsConfirm, vehicleBadge, type VehicleBadge } from '@/garage/rig';
import { useBuildStore } from '@/store/useBuildStore';
import { useGarageStore } from '@/store/useGarageStore';
import { VehicleLookup } from '@/components/vehicle/VehicleLookup';

const BADGE_TONE: Record<VehicleBadge, string> = {
  verified_scan: 'bg-teal text-white',
  user_measured: 'bg-teal/80 text-white',
  class_shell_estimated: 'border border-orange/60 text-orange',
};

export function VehicleSelectorBar() {
  const vehicle = useBuildStore((s) => s.project.vehicle);
  const update = useBuildStore((s) => s.update);
  const resetCamera = useGarageStore((s) => s.resetCamera);
  const [open, setOpen] = useState(true);
  const [filter, setFilter] = useState<ClassFilter>('all');
  const [pending, setPending] = useState<string | null>(null);

  const apply = (id: string) => {
    update((p) => selectVehicle(p, id));
    resetCamera();
    setPending(null);
  };
  const choose = (id: string) => (switchNeedsConfirm(vehicle, id) ? setPending(id) : apply(id));

  return (
    <section aria-label="Vehicle selector" className="pointer-events-auto rounded-lg border border-line bg-ink/85 backdrop-blur">
      <div className="flex items-center gap-2 px-3 py-2">
        <button type="button" className="text-xs font-semibold uppercase tracking-wider text-neutral-300 hover:text-white" aria-expanded={open} aria-controls="vehicle-selector-cards" onClick={() => setOpen((o) => !o)}>
          {open ? '▾' : '▸'} Vehicles
        </button>
        {open && (
          <div role="group" aria-label="Body class" className="flex flex-wrap gap-1">
            {CLASS_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`rounded-full px-2.5 py-0.5 text-[11px] ${filter === f.id ? 'bg-teal text-white' : 'border border-line text-neutral-400 hover:text-white'}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
        <span className="ml-auto truncate text-[11px] text-neutral-500">Procedural shells · not manufacturer models</span>
      </div>

      {pending && (
        <div role="alertdialog" aria-label="Confirm vehicle switch" className="mx-3 mb-2 flex flex-wrap items-center gap-2 rounded border border-orange/50 bg-orange/10 px-3 py-2 text-xs">
          <span>Switching to <strong>{presetById(pending).label}</strong> clears the cargo measurements and ground inspection recorded for the current vehicle.</span>
          <button type="button" className="rounded bg-orange px-2 py-0.5 font-semibold text-black" onClick={() => apply(pending)}>Switch vehicle</button>
          <button type="button" className="rounded border border-line px-2 py-0.5" onClick={() => setPending(null)}>Cancel</button>
        </div>
      )}

      {open && (
        <div className="px-3 pb-2">
          <VehicleLookup compact />
        </div>
      )}

      {open && (
        <ul id="vehicle-selector-cards" className="flex gap-2 overflow-x-auto px-3 pb-3">
          {filterPresets(filter).map((p) => {
            const badge = vehicleBadge(p, vehicle);
            const active = vehicle.presetId === p.id;
            return (
              <li key={p.id} className="shrink-0">
                <button
                  type="button"
                  data-preset-card={p.id}
                  aria-pressed={active}
                  onClick={() => choose(p.id)}
                  className={`flex w-52 flex-col gap-1.5 rounded-md border p-2.5 text-left transition ${active ? 'border-teal bg-teal/10' : 'border-line bg-panel hover:border-neutral-500'}`}
                >
                  <span className="flex items-center gap-2">
                    <span aria-hidden className="h-3 w-3 rounded-full border border-white/20" style={{ background: p.paint }} />
                    <span className="text-[10px] uppercase tracking-wider text-neutral-500">{BODY_CLASS_LABEL[p.bodyClass]}{p.hero ? ' · Hero' : ''}</span>
                  </span>
                  <span className="line-clamp-2 text-sm font-semibold leading-tight">{p.label}</span>
                  <span className={`self-start rounded px-1.5 text-[10px] font-semibold uppercase tracking-wider ${BADGE_TONE[badge]}`}>{BADGE_LABEL[badge]}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
