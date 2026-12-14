'use client';
import dynamic from 'next/dynamic';
import { useStudio } from '../shell/StudioContext';
import { applySubwoofer } from '@/catalog/apply';
import { componentById } from '@/catalog/catalog';
import { CatalogBadge, CatalogSelect } from '../ui/catalog';
import { Fabrication } from './Fabrication';
import { WINDOW_PLANNING_DEFAULTS, formatLength, ft3ToL, lToFt3, type CoilCount } from '@/engine';
import { useBuildStore } from '@/store/useBuildStore';
import { LengthField, NumberField, Section, Segmented } from '../ui/fields';
import { Warnings } from '../ui/Warnings';

const Viewport = dynamic(() => import('./Viewport'), { ssr: false, loading: () => <div className="grid h-full place-items-center text-sm text-muted">Loading 3D preview…</div> });

export function EnclosureSection() {
  const { d, enclosure, proxies } = useStudio();
  const project = useBuildStore((s) => s.project);
  const update = useBuildStore((s) => s.update);
  const unit = project.display.unit;
  const enc = project.enclosure;
  const port = enc.port;
  const ext = enc.externalMm;

  const subComp = project.sub.componentId ? componentById(project.sub.componentId) : undefined;
  const subEdited = !!subComp?.sub && (
    subComp.sub.rmsWatts !== project.sub.rmsWatts || subComp.sub.coils !== project.sub.coils || subComp.sub.ohmsPerCoil !== project.sub.ohmsPerCoil ||
    (subComp.sub.cutoutDiaMm !== null && Math.abs(subComp.sub.cutoutDiaMm - enc.subs.cutoutDiaMm) > 0.05) ||
    (subComp.sub.mountDepthMm !== null && Math.abs(subComp.sub.mountDepthMm - enc.subs.mountDepthMm) > 0.05) ||
    (subComp.sub.displacementL !== null && Math.abs(subComp.sub.displacementL - enc.subs.displacementL) > 0.001)
  );
  const setEnc = (fn: (e: typeof enc) => typeof enc) => update((p) => ({ ...p, enclosure: fn(p.enclosure) }));

  return (
    <div className="space-y-4">
    <h1 className="text-lg font-semibold">Enclosure &amp; CAD</h1>
    <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
      <div className="space-y-3">
        <div className="relative h-[460px] overflow-hidden rounded-lg border border-line lg:h-[560px]">
          <Viewport geometry={enclosure.geometry} cargoMm={project.vehicle.cargoMm} fit={d.fit} proxies={proxies} />
          <div className="pointer-events-none absolute left-3 top-3 space-y-1 text-xs">
            <div className="rounded bg-ink/70 px-2 py-1 num">
              {formatLength(ext.width, unit)} W × {formatLength(ext.height, unit)} H × {formatLength(ext.depth, unit)} D
            </div>
            <div className="rounded bg-ink/70 px-2 py-1 text-muted">
              {d.fit.fits === null
                ? 'Cargo area not measured — enter it on the Vehicle tab'
                : d.fit.fits
                  ? `Fits${d.fit.rotated ? ' (rotated 90°)' : ''} · ${formatLength(Math.min(d.fit.clearance!.width, d.fit.clearance!.depth), unit)} min clearance`
                  : 'Does not fit the cargo envelope'}
            </div>
            {enclosure.busy && <div className="rounded bg-ink/70 px-2 py-1 text-aqua">Solving…</div>}
            {proxies.length > 0 && <div className="rounded bg-black/70 px-2 py-1 text-neutral-400">Grey boxes: {proxies.length} dimensional prox{proxies.length > 1 ? 'ies' : 'y'} from published sizes, not manufacturer models</div>}
          </div>
          <div className="pointer-events-none absolute bottom-3 left-3 text-[11px] text-neutral-500">Drag to orbit · scroll to zoom · bounding-box preview, not verified clearance</div>
        </div>
        <Section title="Enclosure notes">
          {enclosure.error ? <Warnings items={[{ code: 'ERR', severity: 'critical', message: enclosure.error, tags: [] }]} /> : <Warnings items={enclosure.result?.warnings ?? []} />}
        </Section>
      </div>

      <div className="space-y-4">
        <Section title="Box (external)">
          <div className="grid grid-cols-3 gap-2">
            <LengthField id="ctl-box-width" label="Width" valueMm={ext.width} unit={unit} onChange={(v) => v && setEnc((e) => ({ ...e, externalMm: { ...e.externalMm, width: v } }))} />
            <LengthField label="Height" valueMm={ext.height} unit={unit} onChange={(v) => v && setEnc((e) => ({ ...e, externalMm: { ...e.externalMm, height: v } }))} />
            <LengthField label="Depth" valueMm={ext.depth} unit={unit} onChange={(v) => v && setEnc((e) => ({ ...e, externalMm: { ...e.externalMm, depth: v } }))} />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <LengthField label="Material (measured)" valueMm={enc.materialMm} unit={unit} onChange={(v) => v && setEnc((e) => ({ ...e, materialMm: v }))} />
            <label className="flex items-end gap-2 pb-2 text-sm">
              <input type="checkbox" checked={enc.doubleBaffle} onChange={(e) => setEnc((x) => ({ ...x, doubleBaffle: e.target.checked }))} className="accent-[#087d79]" />
              Double baffle
            </label>
          </div>
        </Section>

        <Section title="Subwoofers">
          <CatalogSelect
            id="ctl-sub-catalog"
            label="Model"
            categories={['subwoofer']}
            value={project.sub.componentId}
            manualLabel="Manual entry"
            onPick={(c) => update((p) => (c ? applySubwoofer(p, c).project : { ...p, sub: { ...p.sub, componentId: null } }))}
          />
          {subComp && (
            <div className="mt-2">
              <CatalogBadge c={subComp} edited={subEdited} />
            </div>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <NumberField label="Count" value={enc.subs.count} min={1} onChange={(v) => v && v <= 8 && Number.isInteger(v) && setEnc((e) => ({ ...e, subs: { ...e.subs, count: v } }))} />
            <NumberField label="RMS each" suffix="W" value={project.sub.rmsWatts} onChange={(v) => v && update((p) => ({ ...p, sub: { ...p.sub, rmsWatts: v } }))} />
            <LengthField label="Cutout Ø" valueMm={enc.subs.cutoutDiaMm} unit={unit} onChange={(v) => v && setEnc((e) => ({ ...e, subs: { ...e.subs, cutoutDiaMm: v } }))} />
            <LengthField id="ctl-sub-mount-depth" label="Mount depth" valueMm={enc.subs.mountDepthMm} unit={unit} onChange={(v) => v && setEnc((e) => ({ ...e, subs: { ...e.subs, mountDepthMm: v } }))} />
            <NumberField label="Displacement each" suffix="ft³" step={0.01} value={round(lToFt3(enc.subs.displacementL))} onChange={(v) => v !== null && setEnc((e) => ({ ...e, subs: { ...e.subs, displacementL: ft3ToL(v) } }))} />
            <NumberField label="Ω per coil" value={project.sub.ohmsPerCoil} step={0.5} onChange={(v) => v && update((p) => ({ ...p, sub: { ...p.sub, ohmsPerCoil: v } }))} />
          </div>
          <div className="mt-3 flex flex-wrap gap-3">
            <Segmented
              label="Voice coils"
              value={String(project.sub.coils) as '1' | '2' | '4'}
              options={[{ value: '1', label: 'SVC' }, { value: '2', label: 'DVC' }, { value: '4', label: 'QVC' }]}
              onChange={(v) => update((p) => ({ ...p, sub: { ...p.sub, coils: Number(v) as CoilCount } }))}
            />
          </div>
          <label className="mt-3 block">
            <span className="mb-1 block text-xs text-muted">Wiring → final load</span>
            <select
              id="ctl-sub-wiring"
              className="w-full rounded border border-line bg-ink px-2 py-1.5 text-sm"
              value={d.wiringKey}
              onChange={(e) => update((p) => ({ ...p, sub: { ...p.sub, wiringKey: e.target.value } }))}
            >
              {d.options.map((o) => (
                <option key={`${o.coilWiring}|${o.subWiring}`} value={`${o.coilWiring}|${o.subWiring}`}>
                  Coils {o.coilWiring.replace('_', '-')}, subs {o.subWiring.replace('_', '-')} → {o.finalOhms} Ω
                  {d.subAmp && o.finalOhms < d.subAmp.minStableOhms ? ' (below amp minimum)' : ''}
                </option>
              ))}
            </select>
          </label>
        </Section>

        <Section title="Port">
          <Segmented
            id="ctl-port-type"
            label="Type"
            value={port.type}
            options={[{ value: 'sealed', label: 'Sealed' }, { value: 'slot', label: 'Slot' }, { value: 'round', label: 'Round' }]}
            onChange={(t) =>
              setEnc((e) => ({
                ...e,
                port: t === 'sealed' ? { type: 'sealed' } : t === 'slot' ? { type: 'slot', widthMm: 76.2, tuningHz: 33 } : { type: 'round', diameterMm: 101.6, count: 2, tuningHz: 33 },
              }))
            }
          />
          {port.type !== 'sealed' && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <NumberField label="Tuning" suffix="Hz" value={port.tuningHz} onChange={(v) => v && v <= 120 && setEnc((e) => ({ ...e, port: { ...port, tuningHz: v } }))} />
              {port.type === 'slot' ? (
                <LengthField label="Slot width" valueMm={port.widthMm} unit={unit} onChange={(v) => v && setEnc((e) => ({ ...e, port: { ...port, widthMm: v } }))} />
              ) : (
                <>
                  <LengthField label="Port Ø" valueMm={port.diameterMm} unit={unit} onChange={(v) => v && setEnc((e) => ({ ...e, port: { ...port, diameterMm: v } }))} />
                  <NumberField label="Ports" value={port.count} min={1} onChange={(v) => v && Number.isInteger(v) && v <= 8 && setEnc((e) => ({ ...e, port: { ...port, count: v } }))} />
                </>
              )}
            </div>
          )}
          {enclosure.result?.port && (
            <dl className="mt-3 grid grid-cols-2 gap-y-1 text-xs">
              <dt className="text-neutral-500">Physical length</dt>
              <dd className="num text-right">{formatLength(enclosure.result.port.physicalLengthMm, unit)}</dd>
              <dt className="text-neutral-500">Port area / ft³</dt>
              <dd className="num text-right">{enclosure.result.port.sqInPerFt3.toFixed(1)} in²</dd>
              <dt className="text-neutral-500">Port displacement</dt>
              <dd className="num text-right">{lToFt3(enclosure.result.port.displacementL).toFixed(2)} ft³</dd>
            </dl>
          )}
        </Section>

        <AcrylicWindowSection />
      </div>
    </div>
    <Fabrication />
    </div>
  );
}

function round(n: number) {
  return Math.round(n * 1000) / 1000;
}

function AcrylicWindowSection() {
  const { enclosure } = useStudio();
  const project = useBuildStore((s) => s.project);
  const update = useBuildStore((s) => s.update);
  const unit = project.display.unit;
  const w = project.enclosure.acrylicWindow;
  const setW = (fn: (x: typeof w) => typeof w) => update((p) => ({ ...p, enclosure: { ...p.enclosure, acrylicWindow: fn(p.enclosure.acrylicWindow) } }));
  const res = enclosure.result?.window ?? null;
  const D = WINDOW_PLANNING_DEFAULTS;
  return (
    <Section title="Acrylic top window">
      <label className="flex items-center gap-2 text-sm">
        <input id="ctl-window-enabled" type="checkbox" className="accent-[#087d79]" checked={w.enabled} onChange={(e) => setW((x) => ({ ...x, enabled: e.target.checked }))} />
        Rout a window into the top panel
      </label>
      {w.enabled && (
        <>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <LengthField id="ctl-window-length" label="Sheet length" valueMm={w.sheetMm.length} unit={unit} onChange={(v) => v && setW((x) => ({ ...x, sheetMm: { ...x.sheetMm, length: v } }))} />
            <LengthField id="ctl-window-width" label="Sheet width" valueMm={w.sheetMm.width} unit={unit} onChange={(v) => v && setW((x) => ({ ...x, sheetMm: { ...x.sheetMm, width: v } }))} />
            <LengthField id="ctl-window-thickness" label="Thickness (measured)" valueMm={w.sheetMm.thickness} unit={unit} onChange={(v) => v && setW((x) => ({ ...x, sheetMm: { ...x.sheetMm, thickness: v } }))} />
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <LengthField id="ctl-window-lip" label="Ledge per side" valueMm={w.lipMm} unit={unit} onChange={(v) => v && setW((x) => ({ ...x, lipMm: v }))} />
          </div>
          {res ? (
            <dl id="window-result" className="mt-3 grid grid-cols-2 gap-y-1 text-xs">
              <dt className="text-neutral-500">Pocket</dt>
              <dd className="num text-right">{formatLength(res.pocket.w, unit)} × {formatLength(res.pocket.h, unit)}, {formatLength(res.pocket.depthMm, unit, 3)} deep</dd>
              <dt className="text-neutral-500">Viewing opening</dt>
              <dd className="num text-right">{formatLength(res.opening.w, unit)} × {formatLength(res.opening.h, unit)}</dd>
              <dt className="text-neutral-500">Screw holes</dt>
              <dd className="num text-right">{res.holes.length} × Ø{formatLength(res.holeDiaMm, unit, 3)}</dd>
              <dt className="text-neutral-500">Sheet sits</dt>
              <dd className="num text-right">{res.proudMm > 0 ? `${formatLength(res.proudMm, unit, 3)} proud` : 'flush'}{res.rotated ? ' · turned 90°' : ''}</dd>
            </dl>
          ) : (
            <p className="mt-3 text-xs text-orange">No window fits with these sizes. See the enclosure notes.</p>
          )}
          <p className="mt-3 text-[11px] text-neutral-500">
            Planning defaults, not material data: {formatLength(D.fitGapMm, unit, 3)} fit gap per side, screws every {formatLength(D.screwSpacingMm, unit)} or closer,
            Ø{formatLength(D.holeDiaMm, unit, 3)} holes, at least {formatLength(D.minRemainingMm, unit, 3)} of wood under the pocket. Box volume ignores the window. Check hole edge distance with your acrylic supplier.
          </p>
        </>
      )}
    </Section>
  );
}
