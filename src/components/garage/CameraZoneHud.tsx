'use client';
/** Zone buttons, panel toggles, camera reset and showroom (lighting / finish / demo) controls. */
import { useState } from 'react';
import { CAMERA_ZONES, type OpenPanels } from '@/garage/rig';
import type { RearPanel } from '@/garage/presets';
import { FINISH_LABEL, LIGHTING_LABEL, PAINT_LABEL, useGarageStore, type EnclosureFinish, type LightingPreset, type PaintPreset } from '@/store/useGarageStore';

const REAR_LABEL: Record<RearPanel, string> = { liftgate: 'Liftgate', trunk: 'Trunk', tailgate: 'Tailgate' };

export function CameraZoneHud({ rearPanel, defaultPaint }: { rearPanel: RearPanel; defaultPaint: string }) {
  const zone = useGarageStore((s) => s.activeZone);
  const panels = useGarageStore((s) => s.openPanels);
  const setZone = useGarageStore((s) => s.setZone);
  const togglePanel = useGarageStore((s) => s.togglePanel);
  const resetCamera = useGarageStore((s) => s.resetCamera);
  const panelLabels: Record<keyof OpenPanels, string> = { hood: 'Hood', liftgate: REAR_LABEL[rearPanel], doors: 'Front doors' };

  return (
    <div className="pointer-events-auto space-y-2" data-zone={zone} data-panels={JSON.stringify(panels)} id="garage-zone-state">
      <div role="group" aria-label="Camera zones" className="flex flex-wrap gap-1 rounded-lg border border-line bg-ink/85 p-1 backdrop-blur">
        {CAMERA_ZONES.map((z) => (
          <button
            key={z.id}
            type="button"
            aria-pressed={zone === z.id}
            onClick={() => setZone(z.id)}
            className={`rounded px-2.5 py-1 text-xs font-medium ${zone === z.id ? 'bg-teal text-white' : 'text-neutral-300 hover:bg-white/5'}`}
          >
            {z.label}
          </button>
        ))}
        <button type="button" onClick={resetCamera} className="rounded px-2.5 py-1 text-xs text-neutral-400 hover:bg-white/5 hover:text-white">
          Reset Camera
        </button>
      </div>
      <div role="group" aria-label="Panels" className="flex flex-wrap gap-1 rounded-lg border border-line bg-ink/85 p-1 text-[11px] backdrop-blur">
        {(Object.keys(panelLabels) as (keyof OpenPanels)[]).map((k) => (
          <button key={k} type="button" aria-pressed={panels[k]} onClick={() => togglePanel(k)} className={`rounded px-2 py-0.5 ${panels[k] ? 'bg-white/10 text-white' : 'text-neutral-400 hover:text-white'}`}>
            {panelLabels[k]} {panels[k] ? 'open' : 'closed'}
          </button>
        ))}
      </div>
      <ShowroomPanel defaultPaint={defaultPaint} />
    </div>
  );
}

function ShowroomPanel({ defaultPaint }: { defaultPaint: string }) {
  const [open, setOpen] = useState(false);
  const lighting = useGarageStore((s) => s.lightingPreset);
  const finish = useGarageStore((s) => s.finishState);
  const demo = useGarageStore((s) => s.demoMode);
  const setLighting = useGarageStore((s) => s.setLighting);
  const setFinish = useGarageStore((s) => s.setFinish);
  const setDemoMode = useGarageStore((s) => s.setDemoMode);
  const perf = useGarageStore((s) => s.perfOverlay);
  const setPerf = useGarageStore((s) => s.setPerfOverlay);
  const sel = 'w-full rounded border border-line bg-ink px-2 py-1 text-xs';

  return (
    <div className="w-64 rounded-lg border border-line bg-ink/85 text-xs backdrop-blur">
      <button type="button" className="flex w-full items-center justify-between px-3 py-1.5 font-semibold uppercase tracking-wider text-neutral-300" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Showroom <span aria-hidden>{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="space-y-2 px-3 pb-3">
          <label className="block space-y-1">
            <span className="text-neutral-500">Lighting</span>
            <select id="ctl-garage-lighting" className={sel} value={lighting} onChange={(e) => setLighting(e.target.value as LightingPreset)}>
              {(Object.keys(LIGHTING_LABEL) as LightingPreset[]).map((k) => <option key={k} value={k}>{LIGHTING_LABEL[k]}</option>)}
            </select>
          </label>
          <div className="flex items-end gap-2">
            <label className="block flex-1 space-y-1">
              <span className="text-neutral-500">Paint</span>
              <select id="ctl-garage-paint" className={sel} value={finish.paint} onChange={(e) => setFinish({ paint: e.target.value as PaintPreset })}>
                {(Object.keys(PAINT_LABEL) as PaintPreset[]).map((k) => <option key={k} value={k}>{PAINT_LABEL[k]}</option>)}
              </select>
            </label>
            <input aria-label="Body paint colour" type="color" className="h-7 w-9 rounded border border-line bg-ink" value={finish.paintHex ?? defaultPaint} onChange={(e) => setFinish({ paintHex: e.target.value })} />
          </div>
          <div className="flex items-end gap-2">
            <label className="block flex-1 space-y-1">
              <span className="text-neutral-500">Enclosure finish</span>
              <select id="ctl-garage-finish" className={sel} value={finish.enclosure} onChange={(e) => setFinish({ enclosure: e.target.value as EnclosureFinish })}>
                {(Object.keys(FINISH_LABEL) as EnclosureFinish[]).map((k) => <option key={k} value={k}>{FINISH_LABEL[k]}</option>)}
              </select>
            </label>
            <input aria-label="LED accent colour" type="color" className="h-7 w-9 rounded border border-line bg-ink" value={finish.ledHex} onChange={(e) => setFinish({ ledHex: e.target.value })} />
          </div>
          <label className="flex items-center gap-2">
            <input id="ctl-garage-demo" type="checkbox" className="accent-teal-500" checked={demo} onChange={(e) => setDemoMode(e.target.checked)} />
            <span>Demo Mode (32 Hz visual, slowed)</span>
          </label>
          <label className="flex items-center gap-2">
            <input id="ctl-garage-perf" type="checkbox" className="accent-teal-500" checked={perf} onChange={(e) => setPerf(e.target.checked)} />
            <span>Performance readout (FPS)</span>
          </label>
          <p className="text-[10px] text-neutral-500">Visual settings only — not saved with the build.</p>
        </div>
      )}
    </div>
  );
}
