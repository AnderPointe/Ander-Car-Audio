'use client';
import type { BatteryChemistry, DutyProfile } from '@/engine';
import { useBuildStore } from '@/store/useBuildStore';
import { AWG_ORDER } from '@/engine';
import { ACCESSORY_CATEGORIES, ampEntryFrom, applyAlternator, batteryEntryFrom } from '@/catalog/apply';
import { componentById } from '@/catalog/catalog';
import { CatalogBadge, CatalogSelect } from '../ui/catalog';
import { BRANCH_RUN_FT, wireLabel } from '@/store/derive';
import type { AmpEntry, BatteryEntry } from '@/store/schema';
import { NumberField, Section, Segmented, Stat } from '../ui/fields';
import { WiringDiagram } from './WiringDiagram';
import { Warnings } from '../ui/Warnings';
import { useStudio } from '../shell/StudioContext';

const uid = () => Math.random().toString(36).slice(2, 10);

export function ElectricalSection() {
  const { d } = useStudio();
  const project = useBuildStore((s) => s.project);
  const update = useBuildStore((s) => s.update);
  const e = project.electrical;
  const setE = (fn: (x: typeof e) => typeof e) => update((p) => ({ ...p, electrical: fn(p.electrical) }));
  const setAmp = (id: string, patch: Partial<AmpEntry>) => setE((x) => ({ ...x, amps: x.amps.map((a) => (a.id === id ? { ...a, ...patch } : a)) }));
  const setBat = (id: string, patch: Partial<BatteryEntry>) => setE((x) => ({ ...x, batteries: x.batteries.map((b) => (b.id === id ? { ...b, ...patch } : b)) }));
  const s = d.system;

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Electrical &amp; Big 3</h1>
      <div className="grid gap-4 lg:grid-cols-3">
        <Section title="Operating point">
          <div className="space-y-3">
            <Segmented<DutyProfile>
              label="Listening profile"
              value={e.profile}
              options={[{ value: 'daily_music', label: 'Daily music' }, { value: 'spirited', label: 'Spirited' }, { value: 'full_tilt', label: 'Full tilt' }]}
              onChange={(profile) => setE((x) => ({ ...x, profile }))}
            />
            <Segmented
              label="Engine"
              value={e.rpm}
              options={[{ value: 'idle', label: 'Idle (hot)' }, { value: 'cruise', label: 'Cruise' }]}
              onChange={(rpm) => setE((x) => ({ ...x, rpm }))}
            />
            <NumberField label="Vehicle base load" suffix="A" value={e.baseLoadAmps} onChange={(v) => v !== null && setE((x) => ({ ...x, baseLoadAmps: v }))} hint="Lights, fans, ECUs, HVAC. 60 A is a planning default." />
          </div>
        </Section>
        <Section title="Alternator">
          <CatalogSelect
            id="ctl-alt-catalog"
            categories={['alternator']}
            value={e.alternator.componentId}
            manualLabel="Manual entry (stock or other)"
            onPick={(c) => update((p) => (c ? applyAlternator(p, c).project : { ...p, electrical: { ...p.electrical, alternator: { ...p.electrical.alternator, componentId: null } } }))}
          />
          {e.alternator.componentId && componentById(e.alternator.componentId) && (
            <div className="mt-2 space-y-1">
              <CatalogBadge c={componentById(e.alternator.componentId)!} edited={componentById(e.alternator.componentId)!.alternator!.ratedAmps !== e.alternator.ratedAmps} />
              <p className="text-[11px] text-neutral-500">Fitment claim: {componentById(e.alternator.componentId)!.alternator!.fitmentClaim}</p>
            </div>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <NumberField id="ctl-alt-rated" label="Rated output" suffix="A" value={e.alternator.ratedAmps} onChange={(v) => v && setE((x) => ({ ...x, alternator: { ...x.alternator, ratedAmps: v } }))} />
            <NumberField label="Hot idle output" suffix="A" allowEmpty value={e.alternator.idleAmps} onChange={(v) => setE((x) => ({ ...x, alternator: { ...x.alternator, idleAmps: v && v > 0 ? v : null } }))} hint="Blank = 55% of rated" />
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" className="accent-teal-500" checked={project.vehicle.hasBatteryMonitorSensor} onChange={(ev) => update((p) => ({ ...p, vehicle: { ...p.vehicle, hasBatteryMonitorSensor: ev.target.checked } }))} />
            Battery-monitoring sensor on negative terminal
          </label>
        </Section>
        <Section title="Result">
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Audio draw" value={`${s.audioDrawAmps.toFixed(0)} A`} />
            <Stat label="Total demand" value={`${s.totalDemandAmps.toFixed(0)} A`} />
            <Stat label="Alternator supplies" value={`${s.alternatorAmps.toFixed(0)} A`} />
            <Stat label={s.deficitAmps > 0 ? 'Deficit' : 'Headroom'} value={`${Math.abs(s.deficitAmps).toFixed(0)} A`} tone={s.deficitAmps > 0 ? 'warn' : 'good'} />
            <Stat label="Battery reserve" value={s.reserveMinutes === null ? 'Not drawing' : `${s.reserveMinutes.toFixed(1)} min`} sub="usable Ah, no Peukert" />
            <Stat label="Est. source voltage" value={`${s.sourceVolts.toFixed(1)} V`} />
          </div>
        </Section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Amplifiers" right={<button className="btn" onClick={() => setE((x) => ({ ...x, amps: [...x.amps, { id: uid(), label: 'Amplifier', rmsWatts: 500, efficiency: 0.8, minStableOhms: 2, role: 'speakers', componentId: null, ratings: null, terminalMaxAwg: null, maxStableOhms: null, efficiencyAssumed: true }] }))}>+ Manual</button>}>
          <div className="mb-3"><CatalogSelect categories={['amp_mono', 'amp_multi']} placeholder="+ Add amplifier from catalog…" onPick={(c) => c && setE((x) => ({ ...x, amps: [...x.amps, ampEntryFrom(c, uid())] }))} /></div>
          <div className="space-y-3">
            {e.amps.map((a) => (
              <div key={a.id} className="grid grid-cols-2 gap-2 rounded border border-line p-2 sm:grid-cols-[1.5fr_1fr_1fr_1fr_auto]">
                {a.componentId && componentById(a.componentId) && (
                  <div className="col-span-full flex flex-wrap gap-2">
                    <CatalogBadge c={componentById(a.componentId)!} edited={componentById(a.componentId)!.amp!.totalRmsAtMin !== a.rmsWatts || componentById(a.componentId)!.amp!.minRatedOhms !== a.minStableOhms} />
                    {a.efficiencyAssumed && <span className="text-[11px] text-neutral-500">Efficiency not published — {Math.round(a.efficiency * 100)}% planning value</span>}
                  </div>
                )}
                <label className="col-span-2 sm:col-span-1">
                  <span className="mb-1 block text-xs text-muted">Label</span>
                  <input className="w-full rounded border border-line bg-ink px-2 py-1.5 text-sm" value={a.label} maxLength={80} onChange={(ev) => setAmp(a.id, { label: ev.target.value })} />
                </label>
                <NumberField label="RMS (total)" suffix="W" value={a.rmsWatts} onChange={(v) => v !== null && setAmp(a.id, { rmsWatts: v })} />
                <NumberField label="Efficiency" suffix="%" value={Math.round(a.efficiency * 100)} min={1} onChange={(v) => v && v <= 100 && setAmp(a.id, { efficiency: v / 100 })} />
                <NumberField label="Min stable" suffix="Ω" step={0.5} value={a.minStableOhms} onChange={(v) => v && setAmp(a.id, { minStableOhms: v })} />
                <div className="flex items-end gap-1">
                  <select aria-label="Role" className="rounded border border-line bg-ink px-1 py-1.5 text-xs" value={a.role} onChange={(ev) => setAmp(a.id, { role: ev.target.value as AmpEntry['role'] })}>
                    <option value="sub">Sub</option>
                    <option value="speakers">Speakers</option>
                  </select>
                  <button aria-label={`Remove ${a.label}`} className="btn" onClick={() => setE((x) => ({ ...x, amps: x.amps.filter((y) => y.id !== a.id) }))}>×</button>
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section id="ctl-batteries" title="Battery bank" right={<button className="btn" onClick={() => setE((x) => ({ ...x, batteries: [...x.batteries, { id: uid(), label: 'Rear battery', chemistry: 'AGM', ampHours: 100, componentId: null }] }))}>+ Manual</button>}>
          <div className="mb-3"><CatalogSelect categories={['battery']} placeholder="+ Add battery from catalog…" onPick={(c) => c && setE((x) => ({ ...x, batteries: [...x.batteries, batteryEntryFrom(c, uid())] }))} /></div>
          <div className="space-y-3">
            {e.batteries.map((b) => (
              <div key={b.id} className="grid grid-cols-[1.5fr_1fr_1fr_auto] items-end gap-2 rounded border border-line p-2">
                {b.componentId && componentById(b.componentId) && (
                  <div className="col-span-full"><CatalogBadge c={componentById(b.componentId)!} edited={componentById(b.componentId)!.battery!.ampHours !== b.ampHours || componentById(b.componentId)!.battery!.chemistry !== b.chemistry} /></div>
                )}
                <label>
                  <span className="mb-1 block text-xs text-muted">Label</span>
                  <input className="w-full rounded border border-line bg-ink px-2 py-1.5 text-sm" value={b.label} maxLength={80} onChange={(ev) => setBat(b.id, { label: ev.target.value })} />
                </label>
                <label>
                  <span className="mb-1 block text-xs text-muted">Chemistry</span>
                  <select className="w-full rounded border border-line bg-ink px-2 py-1.5 text-sm" value={b.chemistry} onChange={(ev) => setBat(b.id, { chemistry: ev.target.value as BatteryChemistry })}>
                    {(['AGM', 'flooded', 'LiFePO4', 'LTO'] as const).map((c) => <option key={c}>{c}</option>)}
                  </select>
                </label>
                <NumberField label="Capacity" suffix="Ah" value={b.ampHours} onChange={(v) => v && setBat(b.id, { ampHours: v })} />
                <button aria-label={`Remove ${b.label}`} className="btn mb-0.5" onClick={() => setE((x) => ({ ...x, batteries: x.batteries.filter((y) => y.id !== b.id) }))}>×</button>
              </div>
            ))}
            <p className="text-xs text-neutral-500">{d.system.bank.usableAh.toFixed(0)} Ah usable of {d.system.bank.totalAh.toFixed(0)} Ah</p>
          </div>
        </Section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Power wire & fusing">
          <div className="grid grid-cols-3 gap-2">
            <NumberField id="ctl-power-run" label="Power run" suffix="ft" value={e.powerRunFt} min={0.5} onChange={(v) => v && setE((x) => ({ ...x, powerRunFt: v }))} />
            <NumberField label="Ground run" suffix="ft" value={e.groundRunFt} min={0.1} onChange={(v) => v && setE((x) => ({ ...x, groundRunFt: v }))} />
            <Segmented label="Conductor" value={e.material} options={[{ value: 'OFC', label: 'OFC' }, { value: 'CCA', label: 'CCA' }]} onChange={(material) => setE((x) => ({ ...x, material }))} />
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <Segmented
              id="ctl-wire-profile"
              label="Recommendation profile"
              value={e.wireProfile}
              options={[{ value: 'car_audio_standard', label: 'Car Audio Standard' }, { value: 'advanced', label: 'Advanced Engineering' }]}
              onChange={(wireProfile) => setE((x) => ({ ...x, wireProfile }))}
            />
            <label>
              <span className="mb-1 block text-xs text-muted">Main ground conductor</span>
              <select id="ctl-ground-awg" className="rounded border border-line bg-ink px-2 py-1.5 text-sm" value={e.groundAwg} onChange={(ev) => setE((x) => ({ ...x, groundAwg: ev.target.value as typeof x.groundAwg }))}>
                <option value="match">Match power (recommended)</option>
                {AWG_ORDER.map((g) => <option key={g} value={g}>{g} AWG</option>)}
              </select>
            </label>
          </div>
          <p className="mt-2 text-[11px] text-neutral-500">
            {e.wireProfile === 'advanced' ? 'Every gauge 18 AWG–4/0, paralleled only at 1/0 and up, ranked by copper used.' : 'Stocked gauges: 8, 4, 1/0, 2/0 and dual 1/0. Widens automatically if none is safe.'}
          </p>
          <table className="mt-3 w-full text-sm">
            <thead className="text-left text-[11px] uppercase tracking-wider text-neutral-500">
              <tr><th className="py-1">Run</th><th>Peak A</th><th>Wire</th><th>Fuse</th></tr>
            </thead>
            <tbody className="num">
              <tr className="border-t border-line">
                <td className="py-1.5 font-sans">Main (battery → distribution)</td>
                <td>{d.fullTiltTotal.toFixed(0)}</td>
                <td>{wireLabel(d.mainWire.awg, d.mainWire.runs)}</td>
                <td>{d.mainFuse?.fuseAmps ? `${d.mainWire.runs > 1 ? `${d.mainWire.runs}× ` : ''}${d.mainFuse.fuseAmps} A` : '—'}</td>
              </tr>
              {d.branches.map((b) => (
                <tr key={b.ampId} className="border-t border-line">
                  <td className="py-1.5 font-sans">{b.label} ({BRANCH_RUN_FT} ft branch)</td>
                  <td>{b.fullTiltAmps.toFixed(0)}</td>
                  <td>{wireLabel(b.awg, b.runs)}</td>
                  <td>{b.fuseAmps ? `${b.runs > 1 ? `${b.runs}× ` : ''}${b.fuseAmps} A` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-[11px] text-neutral-500">
            Sized for full-tilt draw and ≤0.5 V round-trip drop. Ampacity: ABYC E-11 / 33 CFR 183 Table 5 (105 °C insulation), ×0.85 for the engine-bay main run, never above Sprint 1 limits. Fuses protect the wire, within 18&quot; of the source.
          </p>
        </Section>

        <Section id="ctl-big3" title="Big 3 upgrade">
          <ul className="space-y-1.5 text-sm">
            {d.big3.runs.map((r) => (
              <li key={r.id} className="flex justify-between border-b border-line pb-1.5">
                <span>{r.label}</span>
                <span className="num text-aqua">{r.awg ? `${r.awg} AWG` : 'Doubled 2/0'}</span>
              </li>
            ))}
          </ul>
          {d.big3.altRunFuseAmps && <p className="mt-2 text-sm">Alternator run fuse: <span className="num text-orange">{d.big3.altRunFuseAmps} A</span></p>}
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {project.vehicle.hasBatteryMonitorSensor && (
              <label>
                <span className="mb-1 block text-xs text-muted">Negative routing vs battery sensor</span>
                <select id="ctl-sensor-routing" className="w-full rounded border border-line bg-ink px-2 py-1.5 text-sm" value={e.negativeRouting} onChange={(ev) => setE((x) => ({ ...x, negativeRouting: ev.target.value as typeof x.negativeRouting }))}>
                  <option value="not_specified">Not specified yet</option>
                  <option value="through_sensor">Lands on chassis side of sensor</option>
                  <option value="bypass_sensor">Bypasses the sensor</option>
                </select>
              </label>
            )}
            <label>
              <span className="mb-1 block text-xs text-muted">Chassis ground point</span>
              <select id="ctl-ground-point" className="w-full rounded border border-line bg-ink px-2 py-1.5 text-sm" value={project.vehicle.groundPoint} onChange={(ev) => update((p) => ({ ...p, vehicle: { ...p.vehicle, groundPoint: ev.target.value as typeof p.vehicle.groundPoint } }))}>
                <option value="unverified">Not verified</option>
                <option value="user_inspected">I inspected it on the vehicle</option>
              </select>
            </label>
          </div>
          <div className="mt-3"><Warnings items={[...d.big3.warnings, ...d.grounding]} empty="" /></div>
        </Section>
      </div>

      <Section title="System components" right={<span className="text-[11px] text-neutral-500">Speakers, source, DSP, distribution — priced in the build cost</span>}>
        <div className="mb-3 max-w-md">
          <CatalogSelect
            categories={[...ACCESSORY_CATEGORIES]}
            placeholder="+ Add component from catalog…"
            onPick={(c) =>
              c &&
              update((p) => ({
                ...p,
                components: p.components.some((x) => x.componentId === c.id)
                  ? p.components.map((x) => (x.componentId === c.id ? { ...x, qty: Math.min(12, x.qty + 1) } : x))
                  : [...p.components, { componentId: c.id, qty: 1 }],
              }))
            }
          />
        </div>
        {project.components.length === 0 ? (
          <p className="text-sm text-neutral-500">None added.</p>
        ) : (
          <ul className="space-y-2">
            {project.components.map((x) => {
              const c = componentById(x.componentId);
              return (
                <li key={x.componentId} className="flex flex-wrap items-center gap-3 rounded border border-line p-2 text-sm">
                  <span className="min-w-48 flex-1">{c ? `${c.brand} ${c.model}` : x.componentId}</span>
                  {c && <CatalogBadge c={c} />}
                  <span className="num text-xs text-muted">{c?.electronics?.currentDrawA ? `${c.electronics.currentDrawA} A draw` : ''}</span>
                  <div className="w-24"><NumberField label="Qty" value={x.qty} min={1} onChange={(v) => v && Number.isInteger(v) && v <= 12 && update((p) => ({ ...p, components: p.components.map((y) => (y.componentId === x.componentId ? { ...y, qty: v } : y)) }))} /></div>
                  <button aria-label={`Remove ${c?.model ?? x.componentId}`} className="btn" onClick={() => update((p) => ({ ...p, components: p.components.filter((y) => y.componentId !== x.componentId) }))}>×</button>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title="Wiring schematic">
        <WiringDiagram project={project} d={d} />
      </Section>

      <Section title="Electrical notes">
        <Warnings items={[...d.system.warnings, ...d.mainWire.warnings, ...(d.mainFuse?.warnings ?? [])]} />
      </Section>
    </div>
  );
}
