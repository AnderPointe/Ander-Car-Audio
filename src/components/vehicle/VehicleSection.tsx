'use client';
import { formatLength } from '@/engine';
import { useBuildStore } from '@/store/useBuildStore';
import { LengthField, Section, Segmented } from '../ui/fields';
import { Warnings } from '../ui/Warnings';
import { useStudio } from '../shell/StudioContext';
import { VehicleLookup } from './VehicleLookup';
import { supabaseBrowser } from '@/lib/supabase/client';

export function VehicleSection() {
  const { d } = useStudio();
  const project = useBuildStore((s) => s.project);
  const update = useBuildStore((s) => s.update);
  const unit = project.display.unit;
  const v = project.vehicle;
  const setCargo = (k: 'width' | 'height' | 'depth', mm: number | null) =>
    update((p) => ({ ...p, vehicle: { ...p.vehicle, cargoMm: { ...p.vehicle.cargoMm, [k]: mm } } }));

  return (
    <div className="space-y-4">
    <h1 className="text-lg font-semibold">Vehicle &amp; Fitment</h1>
    {supabaseBrowser() && (
      <Section title="Find your vehicle">
        <VehicleLookup />
      </Section>
    )}
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="Vehicle">
        <label className="block">
          <span className="mb-1 block text-xs text-muted">Vehicle</span>
          <input className="w-full rounded border border-line bg-ink px-2 py-1.5 text-sm" value={v.label} maxLength={120} onChange={(e) => update((p) => ({ ...p, vehicle: { ...p.vehicle, label: e.target.value } }))} />
        </label>
        <h4 className="mb-2 mt-4 text-xs font-semibold text-neutral-300">Cargo envelope (usable box space)</h4>
        <div className="grid grid-cols-3 gap-2">
          <LengthField id="ctl-cargo-width" label="Width (narrowest)" allowEmpty valueMm={v.cargoMm.width} unit={unit} onChange={(mm) => setCargo('width', mm)} />
          <LengthField label="Height (lowest)" allowEmpty valueMm={v.cargoMm.height} unit={unit} onChange={(mm) => setCargo('height', mm)} />
          <LengthField label="Depth" allowEmpty valueMm={v.cargoMm.depth} unit={unit} onChange={(mm) => setCargo('depth', mm)} />
        </div>
        <p className="mt-2 text-xs text-neutral-500">
          Measure width between the wheel wells, height at the lowest point of the liftgate opening, depth with seats in the position you&apos;ll drive with.
        </p>
        <div className="mt-4">
          <Segmented
            id="ctl-verification"
            label="How were these measured?"
            value={v.verification}
            options={[{ value: 'estimated', label: 'Estimated' }, { value: 'user_measured', label: 'I measured my vehicle' }]}
            onChange={(verification) => update((p) => ({ ...p, vehicle: { ...p.vehicle, verification } }))}
          />
        </div>
      </Section>
      <Section title="Fitment check">
        {d.fit.clearance && (
          <dl className="mb-3 grid grid-cols-2 gap-y-1 text-sm">
            {(['width', 'height', 'depth'] as const).map((k) => (
              <div key={k} className="contents">
                <dt className="capitalize text-neutral-500">{k} clearance</dt>
                <dd className={`num text-right ${d.fit.clearance![k] < 0 ? 'text-red-400' : 'text-aqua'}`}>{formatLength(d.fit.clearance![k], unit)}</dd>
              </div>
            ))}
          </dl>
        )}
        <Warnings items={d.fit.warnings} empty="Fits with margin on all axes." />
        <p className="mt-3 text-[11px] text-neutral-500">Axis-aligned box check with ½&quot; margin. Wheel-well humps, seat hinges and trim are not modeled yet.</p>
      </Section>
    </div>
    <p className="text-[11px] text-neutral-500">Verified-scan status can only come from scan data with validation, never from this form.</p>
    </div>
  );
}
