'use client';
/**
 * Sprint 3B amplifier rack designer. All rack data lives in the build
 * (useBuildStore → local or cloud save); analysis comes from the shared
 * StudioProvider (derive), drawings from the rack Web Worker.
 */
import { useMemo, useState } from 'react';
import { useStudio } from '@/components/shell/StudioContext';
import { useBuildStore } from '@/store/useBuildStore';
import type { Rack, RackChannel, RackPlacement } from '@/store/schema';
import { componentById } from '@/catalog/catalog';
import { MATERIALS, PLANNING, type RackMaterial } from '@/rack/materials';
import { KIND_LABEL, findFreeSpot, genericPart, partFromCatalog, type RackKind } from '@/rack/parts';
import { footprint } from '@/rack/analyze';
import { useRackDrawing } from '@/rack/useRackDrawing';
import { NumberField, Section } from '../ui/fields';
import { Warnings } from '../ui/Warnings';
import { download } from '../ui/download';
import { AcknowledgeDialog } from '../cad/Fabrication';
import { RackCanvas } from './RackCanvas';

const sel = 'w-full rounded border border-line bg-ink px-2 py-1 text-xs';
const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;
const num = (v: number | null, fallback: number) => (v === null || !Number.isFinite(v) ? fallback : v);

export function RackDesigner() {
  const { d, rackGate, warnings, bom } = useStudio();
  const project = useBuildStore((s) => s.project);
  const update = useBuildStore((s) => s.update);
  const rack = project.rack;
  const analysis = d.rack;
  const [selected, setSelected] = useState<string | null>(null);
  const [ack, setAck] = useState<null | 'svg' | 'dxf'>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const draw = useRackDrawing();

  const setRack = (fn: (r: Rack) => Rack) => update((p) => ({ ...p, rack: fn(p.rack) }));
  const setPart = (id: string, fn: (p: RackPlacement) => RackPlacement) => setRack((r) => ({ ...r, placements: r.placements.map((p) => (p.id === id ? fn(p) : p)) }));
  const setChannel = (id: string, fn: (c: RackChannel) => RackChannel) => setRack((r) => ({ ...r, channels: r.channels.map((c) => (c.id === id ? fn(c) : c)) }));

  const addPart = (part: RackPlacement | null) => {
    if (!part) return;
    setRack((r) => {
      const spot = findFreeSpot(part, { w: r.widthMm, d: r.depthMm }, r.placements.map((p) => footprint(p).body), r.gridMm);
      return { ...r, placements: [...r.placements, { ...part, xMm: spot.x, yMm: spot.y }] };
    });
    setSelected(part.id);
  };

  // Parts in this build with published sizes that are not on the rack yet.
  const buildParts = useMemo(() => {
    const ids = [...project.electrical.amps.map((a) => a.componentId), ...project.electrical.batteries.map((b) => b.componentId), ...project.components.map((c) => c.componentId)].filter((x): x is string => !!x);
    return [...new Set(ids)]
      .map((id) => componentById(id))
      .filter((c): c is NonNullable<typeof c> => !!c && !!partFromCatalog(c, 'probe') && !rack.placements.some((p) => p.componentId === c.id));
  }, [project.electrical.amps, project.electrical.batteries, project.components, rack.placements]);

  const rackWarnings = warnings.filter((w) => w.code.startsWith('RACK_'));
  const part = rack.placements.find((p) => p.id === selected) ?? null;

  const exportDrawing = async (format: 'svg' | 'dxf') => {
    if (!analysis) return;
    setBusy(true);
    setErr(null);
    try {
      const text = await draw(format, rack, analysis);
      download(`rack-template-planning-only.${format}`, text, format === 'svg' ? 'image/svg+xml' : 'application/dxf');
    } catch (e) {
      if ((e as Error).message !== 'superseded') setErr((e as Error).message);
    } finally {
      setBusy(false);
      setAck(null);
    }
  };
  const requestExport = (format: 'svg' | 'dxf') => (rackGate.state === 'planning_only' ? setAck(format) : void exportDrawing(format));

  if (!rack.enabled)
    return (
      <div className="grid h-full place-items-center p-6">
        <div className="max-w-md rounded-lg border border-line bg-panel p-6 text-center">
          <h2 className="text-base font-semibold">Amplifier rack</h2>
          <p className="mt-2 text-sm text-muted">Lay out amplifiers, DSPs, batteries and distribution on a rack panel, with collision, ventilation, terminal-access, cable-channel and vehicle-clearance checks.</p>
          <button id="ctl-rack-enabled" type="button" className="btn-primary mt-4" onClick={() => setRack((r) => ({ ...r, enabled: true }))}>
            Add a rack to this build
          </button>
        </div>
      </div>
    );

  return (
    <div className="grid h-full gap-3 lg:grid-cols-[1fr_340px]">
      <div className="relative min-h-[420px]">
        <RackCanvas
          rack={rack}
          analysis={analysis!}
          selected={selected}
          onSelect={setSelected}
          onMove={(id, x, y) => setPart(id, (p) => (p.xMm === x && p.yMm === y ? p : { ...p, xMm: x, yMm: y }))}
          onRotate={(id) => setPart(id, (p) => ({ ...p, rotation: ((p.rotation + 90) % 360) as RackPlacement['rotation'] }))}
          onRemove={(id) => {
            setRack((r) => ({ ...r, placements: r.placements.filter((p) => p.id !== id) }));
            setSelected(null);
          }}
        />
        <div className="pointer-events-none absolute left-2 top-2 rounded bg-ink/80 px-2 py-1 text-[11px] text-neutral-400">
          {rack.widthMm} × {rack.depthMm} mm · grid {rack.gridMm} mm · drag or arrows / R / Delete · orange = estimated size · red = collision
        </div>
      </div>

      <div className="space-y-3 overflow-y-auto pr-1 text-xs lg:max-h-[calc(100vh-14rem)]">
        <Section title="Rack panel">
          <div className="grid grid-cols-2 gap-2">
            <label className="col-span-2 block space-y-1">
              <span className="text-neutral-500">Mounting</span>
              <select id="ctl-rack-orientation" className={sel} value={rack.orientation} onChange={(e) => setRack((r) => ({ ...r, orientation: e.target.value as Rack['orientation'] }))}>
                <option value="false_floor">False floor (behind the enclosure)</option>
                <option value="side_wall">Side wall (cargo side panel)</option>
              </select>
            </label>
            <NumberField id="ctl-rack-width" label="Width" suffix="mm" value={rack.widthMm} min={100} onChange={(v) => setRack((r) => ({ ...r, widthMm: num(v, r.widthMm) }))} />
            <NumberField id="ctl-rack-depth" label={rack.orientation === 'side_wall' ? 'Height' : 'Depth'} suffix="mm" value={rack.depthMm} min={100} onChange={(v) => setRack((r) => ({ ...r, depthMm: num(v, r.depthMm) }))} />
            <label className="block space-y-1">
              <span className="text-neutral-500">Material</span>
              <select
                id="ctl-rack-material"
                className={sel}
                value={rack.material}
                onChange={(e) => {
                  const m = e.target.value as RackMaterial;
                  setRack((r) => ({ ...r, material: m, thicknessMm: MATERIALS[m].nominalThicknessMm.at(-1)! }));
                }}
              >
                {(Object.keys(MATERIALS) as RackMaterial[]).map((k) => <option key={k} value={k}>{MATERIALS[k].label}</option>)}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-neutral-500">Thickness (nominal stock)</span>
              <select id="ctl-rack-thickness" className={sel} value={rack.thicknessMm} onChange={(e) => setRack((r) => ({ ...r, thicknessMm: Number(e.target.value) }))}>
                {MATERIALS[rack.material].nominalThicknessMm.map((t) => <option key={t} value={t}>{t} mm</option>)}
              </select>
            </label>
            <NumberField id="ctl-rack-standoff" label="Standoff" suffix="mm" value={rack.standoffMm} onChange={(v) => setRack((r) => ({ ...r, standoffMm: num(v, r.standoffMm) }))} />
            <NumberField id="ctl-rack-grid" label="Snap grid" suffix="mm" value={rack.gridMm} min={1} onChange={(v) => setRack((r) => ({ ...r, gridMm: Math.max(1, num(v, r.gridMm)) }))} />
          </div>
          <p className="mt-2 text-[11px] text-neutral-500">{MATERIALS[rack.material].note}</p>
          <div className="mt-2 space-y-1.5">
            <label className="flex items-center gap-2">
              <input type="checkbox" className="accent-teal-500" checked={rack.raisedPanel.enabled} onChange={(e) => setRack((r) => ({ ...r, raisedPanel: { ...r.raisedPanel, enabled: e.target.checked } }))} />
              Raised trim panel
              {rack.raisedPanel.enabled && <input aria-label="Raised panel height (mm)" type="number" className="w-16 rounded border border-line bg-ink px-1" value={rack.raisedPanel.heightMm} onChange={(e) => setRack((r) => ({ ...r, raisedPanel: { ...r.raisedPanel, heightMm: Math.max(0, Number(e.target.value) || 0) } }))} />}
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" className="accent-teal-500" checked={rack.acrylicAccent.enabled} onChange={(e) => setRack((r) => ({ ...r, acrylicAccent: { ...r.acrylicAccent, enabled: e.target.checked } }))} />
              Illuminated acrylic accent
              {rack.acrylicAccent.enabled && <input aria-label="Accent LED colour" type="color" className="h-5 w-8" value={rack.acrylicAccent.ledHex} onChange={(e) => setRack((r) => ({ ...r, acrylicAccent: { ...r.acrylicAccent, ledHex: e.target.value } }))} />}
            </label>
          </div>
        </Section>

        <Section title="Add parts">
          {buildParts.length > 0 && (
            <div className="mb-2 space-y-1">
              <p className="text-neutral-500">From this build (published sizes):</p>
              {buildParts.map((c) => (
                <button key={c.id} type="button" className="btn block w-full text-left" onClick={() => addPart(partFromCatalog(c, uid('p')))}>
                  + {c.brand} {c.model} <span className="text-neutral-500">· {c.verification === 'manufacturer_spec' ? 'manufacturer' : 'retailer'} size</span>
                </button>
              ))}
            </div>
          )}
          <p className="text-neutral-500">Generic placeholder (estimated size — enter yours):</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {(Object.keys(KIND_LABEL) as RackKind[]).map((k) => (
              <button key={k} type="button" className="btn" onClick={() => addPart(genericPart(k, uid('p')))}>+ {KIND_LABEL[k]}</button>
            ))}
          </div>
        </Section>

        {part && <PartInspector key={part.id} part={part} onChange={(fn) => setPart(part.id, fn)} onRemove={() => { setRack((r) => ({ ...r, placements: r.placements.filter((p) => p.id !== part.id) })); setSelected(null); }} />}

        <Section title="Cable channels" id="ctl-rack-channels">
          {rack.channels.map((c, i) => (
            <div key={c.id} className="mb-2 space-y-1 rounded border border-line p-2">
              <div className="flex items-center justify-between">
                <span className="font-medium">Channel {i + 1}</span>
                <button type="button" className="text-neutral-500 hover:text-white" onClick={() => setRack((r) => ({ ...r, channels: r.channels.filter((x) => x.id !== c.id) }))}>Remove</button>
              </div>
              <select aria-label={`Channel ${i + 1} carries`} className={sel} value={c.carries} onChange={(e) => setChannel(c.id, (x) => ({ ...x, carries: e.target.value as RackChannel['carries'] }))}>
                <option value="main_power">Main power</option><option value="ground">Ground</option><option value="branch">Amp branch</option><option value="signal">Signal / RCA</option>
              </select>
              <div className="grid grid-cols-3 gap-1">
                <NumberField label="Width" suffix="mm" value={c.widthMm} onChange={(v) => setChannel(c.id, (x) => ({ ...x, widthMm: Math.max(1, num(v, x.widthMm)) }))} />
                <NumberField label="Depth" suffix="mm" value={c.depthMm} onChange={(v) => setChannel(c.id, (x) => ({ ...x, depthMm: Math.max(1, num(v, x.depthMm)) }))} />
                <NumberField label="Corner R" suffix="mm" value={c.cornerRadiusMm} onChange={(v) => setChannel(c.id, (x) => ({ ...x, cornerRadiusMm: num(v, x.cornerRadiusMm) }))} />
              </div>
              <PointsField channel={c} onChange={(points) => setChannel(c.id, (x) => ({ ...x, points }))} />
            </div>
          ))}
          <button
            type="button"
            className="btn"
            onClick={() =>
              setRack((r) => ({
                ...r,
                channels: [...r.channels, { id: uid('c'), points: [{ x: -r.widthMm / 2 + 40, y: -r.depthMm / 2 + 40 }, { x: r.widthMm / 2 - 40, y: -r.depthMm / 2 + 40 }], widthMm: 25, depthMm: Math.max(1, Math.floor((r.thicknessMm - PLANNING.minWebMm) / 2)), cornerRadiusMm: d.rack?.minBendRadiusMm ?? 75, carries: 'main_power' }],
              }))
            }
          >
            + Add channel
          </button>
          {d.rack?.minBendRadiusMm && (
            <p className="mt-2 text-[11px] text-neutral-500">
              Main cable bend radius ≥ {d.rack.minBendRadiusMm} mm ({PLANNING.bendRadiusFactor}× {d.rack.bendRadiusSource === 'published_od' ? 'published' : 'estimated'} cable OD, planning rule).
            </p>
          )}
        </Section>

        <Section title="Checks">
          <Warnings items={rackWarnings} empty="No rack issues." />
          {analysis && (
            <p className="mt-2 text-[11px]" id="rack-eligibility" data-eligible={analysis.fabricationEligible}>
              {analysis.fabricationEligible
                ? 'All part sizes and hole patterns are manufacturer or measured, and the cargo is measured. Drawings are still planning-only.'
                : `Not eligible for fabrication drawings: ${analysis.unverified.length ? `${analysis.unverified.length} unverified item(s)` : 'resolve the checks above'}${project.vehicle.verification !== 'user_measured' ? '; cargo not measured' : ''}.`}
            </p>
          )}
        </Section>

        <Section title="Rack bill of materials">
          <ul className="space-y-1">
            {bom.lines.filter((l) => l.key.startsWith('rack:')).map((l) => (
              <li key={l.key} className="flex justify-between gap-2"><span>{l.label}{l.note ? <span className="block text-[10px] text-neutral-500">{l.note}</span> : null}</span><span className="num shrink-0">{l.qty} {l.unit}</span></li>
            ))}
          </ul>
          <p className="mt-1 text-[10px] text-neutral-500">Unpriced: no verified prices for rack material or hardware.</p>
        </Section>

        <Section title="Templates & drawings">
          <div className="flex gap-2">
            <button type="button" className="btn" disabled={busy || rackGate.state === 'blocked' || !rack.placements.length} onClick={() => requestExport('svg')}>Template SVG</button>
            <button type="button" className="btn" disabled={busy || rackGate.state === 'blocked' || !rack.placements.length} onClick={() => requestExport('dxf')}>DXF</button>
          </div>
          <p className="mt-1 text-[11px] text-neutral-500" id="rack-gate" data-state={rackGate.state}>
            {rackGate.state === 'blocked' ? 'Blocked by critical rack or fitment issues.' : '1:1 mm, stamped PLANNING ONLY — never CNC-ready.'}
          </p>
          {err && <p role="alert" className="text-orange">{err}</p>}
          <button type="button" className="mt-3 text-[11px] text-neutral-500 underline hover:text-white" onClick={() => setRack((r) => ({ ...r, enabled: false }))}>Remove rack from build</button>
        </Section>
      </div>

      {ack && rackGate.state === 'planning_only' && (
        <AcknowledgeDialog reasons={rackGate.acknowledge.map((w) => w.message)} onCancel={() => setAck(null)} onConfirm={() => void exportDrawing(ack)} />
      )}
    </div>
  );
}

function PartInspector({ part, onChange, onRemove }: { part: RackPlacement; onChange: (fn: (p: RackPlacement) => RackPlacement) => void; onRemove: () => void }) {
  const linked = !!part.componentId;
  const sizeSources: RackPlacement['dimsSource'][] = linked ? [part.dimsSource === 'retailer' ? 'retailer' : 'manufacturer', 'user_measured'] : ['estimated', 'user_measured'];
  return (
    <Section title="Selected part" id="rack-inspector">
      <div className="grid grid-cols-3 gap-1">
        <label className="col-span-3 block space-y-1">
          <span className="text-neutral-500">Label</span>
          <input aria-label="Part label" className={sel} value={part.label} maxLength={80} onChange={(e) => onChange((p) => ({ ...p, label: e.target.value }))} />
        </label>
        <NumberField label="W" suffix="mm" value={part.sizeMm.w} onChange={(v) => onChange((p) => ({ ...p, sizeMm: { ...p.sizeMm, w: Math.max(1, num(v, p.sizeMm.w)) } }))} />
        <NumberField label="L" suffix="mm" value={part.sizeMm.l} onChange={(v) => onChange((p) => ({ ...p, sizeMm: { ...p.sizeMm, l: Math.max(1, num(v, p.sizeMm.l)) } }))} />
        <NumberField label="H" suffix="mm" value={part.sizeMm.h} onChange={(v) => onChange((p) => ({ ...p, sizeMm: { ...p.sizeMm, h: Math.max(1, num(v, p.sizeMm.h)) } }))} />
        <label className="col-span-3 block space-y-1">
          <span className="text-neutral-500">Size source</span>
          <select id="ctl-rack-size-source" className={sel} value={part.dimsSource} onChange={(e) => onChange((p) => ({ ...p, dimsSource: e.target.value as RackPlacement['dimsSource'] }))}>
            {sizeSources.map((s) => <option key={s} value={s}>{{ manufacturer: 'Manufacturer (catalog)', retailer: 'Retailer-listed (catalog)', user_measured: 'I measured this part', estimated: 'Estimated / placeholder' }[s]}</option>)}
          </select>
        </label>
        <NumberField id="ctl-rack-part-x" label="X" suffix="mm" value={part.xMm} min={-3000} onChange={(v) => onChange((p) => ({ ...p, xMm: num(v, p.xMm) }))} />
        <NumberField id="ctl-rack-part-y" label="Y" suffix="mm" value={part.yMm} min={-3000} onChange={(v) => onChange((p) => ({ ...p, yMm: num(v, p.yMm) }))} />
        <label className="block space-y-1">
          <span className="text-neutral-500">Rotation</span>
          <select aria-label="Rotation" className={sel} value={part.rotation} onChange={(e) => onChange((p) => ({ ...p, rotation: Number(e.target.value) as RackPlacement['rotation'] }))}>
            {[0, 90, 180, 270].map((r) => <option key={r} value={r}>{r}°</option>)}
          </select>
        </label>
        <NumberField label="Recess" suffix="mm" value={part.recessMm} onChange={(v) => onChange((p) => ({ ...p, recessMm: num(v, p.recessMm) }))} />
        <NumberField label="Vent" suffix="mm" value={part.ventClearanceMm} onChange={(v) => onChange((p) => ({ ...p, ventClearanceMm: num(v, p.ventClearanceMm), ventSource: p.ventSource === 'planning_default' ? 'user' : p.ventSource }))} />
        <label className="block space-y-1">
          <span className="text-neutral-500">Vent source</span>
          <select aria-label="Ventilation source" className={sel} value={part.ventSource} onChange={(e) => onChange((p) => ({ ...p, ventSource: e.target.value as RackPlacement['ventSource'] }))}>
            <option value="planning_default">Planning default</option><option value="manufacturer">Manufacturer manual</option><option value="user">My choice</option>
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-neutral-500">Terminals</span>
          <select aria-label="Terminal side" className={sel} value={part.terminalSide} onChange={(e) => onChange((p) => ({ ...p, terminalSide: e.target.value as RackPlacement['terminalSide'] }))}>
            <option value="south">Front</option><option value="north">Back</option><option value="east">Right</option><option value="west">Left</option>
          </select>
        </label>
        <NumberField label="Access" suffix="mm" value={part.terminalAccessMm} onChange={(v) => onChange((p) => ({ ...p, terminalAccessMm: num(v, p.terminalAccessMm) }))} />
      </div>
      <label className="mt-2 flex items-center gap-2">
        <input
          type="checkbox"
          className="accent-teal-500"
          checked={!!part.holePattern}
          onChange={(e) => onChange((p) => ({ ...p, holePattern: e.target.checked ? { spacingXMm: Math.max(1, p.sizeMm.w - 20), spacingYMm: Math.max(1, p.sizeMm.l - 20), holeDiaMm: 5, source: 'user_measured' } : null }))}
        />
        I measured the mounting holes
      </label>
      {part.holePattern && (
        <div className="mt-1 grid grid-cols-3 gap-1">
          <NumberField label="Spacing X" suffix="mm" value={part.holePattern.spacingXMm} onChange={(v) => onChange((p) => ({ ...p, holePattern: { ...p.holePattern!, spacingXMm: Math.max(1, num(v, p.holePattern!.spacingXMm)) } }))} />
          <NumberField label="Spacing Y" suffix="mm" value={part.holePattern.spacingYMm} onChange={(v) => onChange((p) => ({ ...p, holePattern: { ...p.holePattern!, spacingYMm: Math.max(1, num(v, p.holePattern!.spacingYMm)) } }))} />
          <NumberField label="Hole Ø" suffix="mm" value={part.holePattern.holeDiaMm} onChange={(v) => onChange((p) => ({ ...p, holePattern: { ...p.holePattern!, holeDiaMm: Math.max(1, num(v, p.holePattern!.holeDiaMm)) } }))} />
        </div>
      )}
      <div className="mt-2 flex gap-2">
        <button type="button" className="btn" onClick={() => onChange((p) => ({ ...p, rotation: ((p.rotation + 90) % 360) as RackPlacement['rotation'] }))}>Rotate 90°</button>
        <button type="button" className="btn" onClick={onRemove}>Remove</button>
      </div>
    </Section>
  );
}

function PointsField({ channel, onChange }: { channel: RackChannel; onChange: (pts: RackChannel['points']) => void }) {
  const [text, setText] = useState(channel.points.map((p) => `${p.x},${p.y}`).join('; '));
  const [bad, setBad] = useState(false);
  return (
    <label className="block space-y-1">
      <span className="text-neutral-500">Path points (x,y mm; separated by ;)</span>
      <input
        className={`${sel} ${bad ? 'border-orange' : ''}`}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const pts = e.target.value.split(';').map((s) => s.split(',').map((n) => Number(n.trim())));
          const ok = pts.length >= 2 && pts.length <= 12 && pts.every((p) => p.length === 2 && p.every((n) => Number.isFinite(n) && Math.abs(n) <= 3000));
          setBad(!ok);
          if (ok) onChange(pts.map(([x, y]) => ({ x: x!, y: y! })));
        }}
      />
    </label>
  );
}
