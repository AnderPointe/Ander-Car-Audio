'use client';
/**
 * 3D Garage (Sprint 3A). Reads the same StudioProvider engine instance as
 * every other section, so enclosure edits, catalog proxies and electrical
 * results are identical here and in the HUD.
 */
import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useStudio } from '@/components/shell/StudioContext';
import { useBuildStore, useUiStore } from '@/store/useBuildStore';
import { useGarageStore } from '@/store/useGarageStore';
import { BODY_CLASS_LABEL, presetById } from '@/garage/presets';
import { BADGE_LABEL, buildRig, clearanceState, demoExcursionMm, vehicleBadge, type ClearanceState } from '@/garage/rig';
import { VehicleSelectorBar } from './VehicleSelectorBar';
import { CameraZoneHud } from './CameraZoneHud';
import { RackDesigner } from '@/components/rack/RackDesigner';

const ShowroomCanvas = dynamic(() => import('./ShowroomCanvas'), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-muted">Loading 3D garage…</div>,
});

const CLEARANCE_TEXT: Record<ClearanceState, { label: string; tone: string }> = {
  clear: { label: 'Clears measured cargo envelope', tone: 'text-green-400' },
  clip: { label: 'Clips the cargo envelope', tone: 'text-red-400' },
  estimated: { label: 'Clearance unverified — cargo estimated or not measured', tone: 'text-amber-400' },
};

const ROUTING_TEXT = {
  not_specified: 'Battery-negative routing not specified yet.',
  through_sensor: 'Battery negative routed through the sensor (chassis side). OK.',
  bypass_sensor: 'Routing bypasses the battery-monitor sensor — critical; export blocked.',
} as const;

function useWebGL(): boolean | null {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') ?? c.getContext('webgl')) as WebGLRenderingContext | null;
    setOk(!!gl);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }, []);
  return ok;
}

export function GarageSection() {
  const { buildId, d, enclosure, proxies } = useStudio();
  const vehicle = useBuildStore((s) => s.project.vehicle);
  const routing = useBuildStore((s) => s.project.electrical.negativeRouting);
  const demo = useGarageStore((s) => s.demoMode);
  const perf = useGarageStore((s) => s.perfOverlay);
  const view = useGarageStore((s) => s.view);
  const setView = useGarageStore((s) => s.setView);
  const focus = useUiStore((s) => s.focus);
  const rackForScene = useBuildStore((s) => s.project.rack);
  const rackEnabled = rackForScene.enabled;

  // Warnings that point at rack controls open the rack designer first.
  useEffect(() => {
    if (focus?.control.startsWith('ctl-rack')) setView('rack');
  }, [focus, setView]);
  const requestFocus = useUiStore((s) => s.requestFocus);
  const router = useRouter();
  const webgl = useWebGL();
  const [lost, setLost] = useState(false);
  const [canvasKey, setCanvasKey] = useState(0);
  const [boltInfo, setBoltInfo] = useState(false);

  const preset = presetById(vehicle.presetId);
  const rig = useMemo(() => buildRig(preset, vehicle.cargoMm), [preset, vehicle.cargoMm]);
  const clearance = clearanceState(d.fit, vehicle.verification);
  const badge = vehicleBadge(preset, vehicle);
  const amplitude = demoExcursionMm(d.wattsPerSub ?? 0);

  const fallback = webgl === false || lost;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-lg font-semibold">3D Garage</h1>
        <span className="text-sm text-neutral-400">{vehicle.label}{vehicle.vehicleId || vehicle.label !== preset.label ? ` · drawn with the ${BODY_CLASS_LABEL[preset.bodyClass]} class shell` : ''}</span>
        <span className="rounded border border-orange/60 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-orange">{BADGE_LABEL[badge]}</span>
        <div role="tablist" aria-label="Garage view" className="ml-auto flex rounded border border-line p-0.5 text-xs">
          {(['showroom', 'rack'] as const).map((v) => (
            <button key={v} role="tab" type="button" aria-selected={view === v} onClick={() => setView(v)} className={`rounded px-3 py-1 ${view === v ? 'bg-teal text-white' : 'text-neutral-400 hover:text-white'}`}>
              {v === 'showroom' ? 'Showroom' : `Amp Rack${rackEnabled ? '' : ' +'}`}
            </button>
          ))}
        </div>
      </div>

      {view === 'rack' ? (
        <div role="tabpanel" aria-label="Amp Rack" className="h-[640px] lg:h-[calc(100vh-11rem)] lg:min-h-[560px]">
          <RackDesigner />
        </div>
      ) : (

      <div data-garage-viewport data-rack={rackEnabled ? rackForScene.placements.length : 'off'} data-clearance={clearance} data-preset={preset.id} data-enclosure={enclosure.geometry ? enclosure.geometry.bounds.map((v) => Math.round(v)).join("x") : ""} className="relative h-[620px] overflow-hidden rounded-lg border border-line bg-black lg:h-[calc(100vh-11rem)] lg:min-h-[560px]">
        {fallback ? (
          <div role="status" className="grid h-full place-items-center p-6">
            <div className="max-w-md rounded-lg border border-line bg-panel p-6 text-center">
              <p className="text-[11px] uppercase tracking-wider text-orange">{lost ? '3D view interrupted' : '3D view unavailable'}</p>
              <p className="mt-2 text-sm text-muted">
                {lost
                  ? 'The graphics context was lost (GPU reset or memory pressure). Your build is unaffected.'
                  : 'This browser or device has WebGL disabled. All engineering checks still run; use Enclosure & CAD and Electrical & Big 3.'}
              </p>
              {lost && (
                <button type="button" className="mt-4 rounded bg-teal px-3 py-1.5 text-sm font-semibold text-white" onClick={() => { setLost(false); setCanvasKey((k) => k + 1); }}>
                  Reload 3D view
                </button>
              )}
            </div>
          </div>
        ) : webgl ? (
          <ShowroomCanvas
            key={canvasKey}
            preset={preset}
            rig={rig}
            geometry={enclosure.geometry}
            fit={d.fit}
            clearance={clearance}
            proxies={proxies}
            amplitudeMm={amplitude}
            onGroundBolt={() => setBoltInfo(true)}
            onContextLost={() => setLost(true)}
            rack={rackForScene}
          />
        ) : null}

        {/* Overlays */}
        <div className="pointer-events-none absolute left-3 top-3">
          <CameraZoneHud rearPanel={preset.rearPanel} defaultPaint={preset.paint} />
        </div>

        <div className="pointer-events-none absolute right-3 top-3 w-72 space-y-1.5 text-xs">
          <div className="rounded bg-ink/80 px-2 py-1.5">
            <span className={CLEARANCE_TEXT[clearance].tone}>● </span>
            <span id="garage-clearance">{CLEARANCE_TEXT[clearance].label}</span>
          </div>
          <div className="rounded bg-ink/80 px-2 py-1.5 text-neutral-400">
            Shell, anchors and part positions are estimated. Fitment uses only your measured cargo dimensions; nothing here is verified fitment or CNC-ready.
          </div>
          {proxies.length > 0 && (
            <div className="rounded bg-ink/80 px-2 py-1.5 text-neutral-400">{proxies.length} PROXY box{proxies.length > 1 ? 'es' : ''} from published dimensions — not manufacturer 3D models.</div>
          )}
          {enclosure.busy && <div className="rounded bg-ink/80 px-2 py-1 text-aqua">Solving enclosure…</div>}
          <div id="garage-perf" {...(perf ? { role: 'status', 'aria-label': 'Performance readout' } : { 'aria-hidden': true })} className={`rounded bg-black/80 px-2 py-1 text-[11px] num text-teal ${perf ? '' : 'hidden'}`}>
            Measuring…
          </div>
          {demo && (
            <div role="status" aria-label="Demo readout" className="rounded border border-teal/60 bg-ink/90 px-2 py-1.5 num">
              <div className="text-[10px] uppercase tracking-wider text-teal">Demo · engine estimate</div>
              <div>Source <strong>{d.system.sourceVolts.toFixed(1)} V</strong> · Audio draw <strong>{Math.round(d.system.audioDrawAmps)} A</strong></div>
              <div className="text-neutral-400">{d.system.deficitAmps > 0 ? `Deficit ${Math.round(d.system.deficitAmps)} A — bank draining` : 'Charging system keeps up'}</div>
              <div className="text-[10px] text-neutral-500">Cone motion is illustrative (√power, slowed 8×), not excursion or Xmax.</div>
            </div>
          )}
        </div>

        {boltInfo && (
          <div role="dialog" aria-label="Chassis ground point" className="absolute right-3 top-48 w-72 rounded-lg border border-orange/60 bg-ink/95 p-3 text-xs">
            <p className="font-semibold text-orange">Chassis ground · estimated position</p>
            <p className="mt-1 text-neutral-300">
              {vehicle.hasBatteryMonitorSensor
                ? 'This vehicle has a battery-monitor sensor: keep the battery-negative path through the sensor, and land added grounds on the chassis side. Never bypass the sensor.'
                : 'No battery-monitor sensor recorded for this vehicle.'}
            </p>
            <p className="mt-1 text-neutral-400">{ROUTING_TEXT[routing]} Ground point: {vehicle.groundPoint === 'user_inspected' ? 'inspected by you' : 'unverified'}.</p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                className="rounded bg-teal px-2 py-1 font-semibold text-white"
                onClick={() => {
                  router.push(`/studio/${buildId}/electrical`);
                  requestFocus('ctl-ground-point');
                }}
              >
                Open grounding settings
              </button>
              <button type="button" className="rounded border border-line px-2 py-1" onClick={() => setBoltInfo(false)}>Close</button>
            </div>
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-3 bottom-3">
          <VehicleSelectorBar />
        </div>
      </div>
      )}
    </div>
  );
}
