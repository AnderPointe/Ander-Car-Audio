'use client';
/**
 * Vehicle showroom card: the existing R3F showroom (dashboard variant) with
 * Year/Make/Model/Trim + class-shell selection, zoom, rotate and view zones.
 * No photographs: the vehicle is the procedural class shell (or a licensed
 * model when one exists), badged accordingly.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import type { CameraControls } from '@react-three/drei';
import { useStudio } from '@/components/shell/StudioContext';
import { useBuildStore } from '@/store/useBuildStore';
import { useGarageStore } from '@/store/useGarageStore';
import { BODY_CLASS_LABEL, VEHICLE_PRESETS, presetById } from '@/garage/presets';
import { BADGE_LABEL, CAMERA_ZONES, buildRig, clearanceState, demoExcursionMm, selectVehicle, switchNeedsConfirm, vehicleBadge } from '@/garage/rig';
import { VehicleLookup } from '@/components/vehicle/VehicleLookup';
import { supabaseBrowser } from '@/lib/supabase/client';

const ShowroomCanvas = dynamic(() => import('@/components/garage/ShowroomCanvas'), { ssr: false });

const Chevron = () => (
  <svg viewBox="0 0 16 16" className="h-[1em] w-[1em]" aria-hidden>
    <path d="M4 6l4 4 4-4" fill="none" stroke="var(--dash-orange)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export function VehicleCard({ theme }: { theme: 'light' | 'dark' }) {
  const { d, enclosure, proxies } = useStudio();
  const vehicle = useBuildStore((s) => s.project.vehicle);
  const rack = useBuildStore((s) => s.project.rack);
  const update = useBuildStore((s) => s.update);
  const zone = useGarageStore((s) => s.activeZone);
  const setZone = useGarageStore((s) => s.setZone);
  const controls = useRef<CameraControls | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const preset = presetById(vehicle.presetId);
  const rig = useMemo(() => buildRig(preset, vehicle.cargoMm), [preset, vehicle.cargoMm]);
  const badge = vehicleBadge(preset, vehicle);

  useEffect(() => {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') ?? c.getContext('webgl')) as WebGLRenderingContext | null;
    setWebgl(!!gl);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    // The dashboard opens on the exterior view.
    useGarageStore.getState().setZone('exterior');
  }, []);

  const onControls = useCallback((c: CameraControls | null) => (controls.current = c), []);
  const zoom = (dir: 1 | -1) => void controls.current?.dolly(dir * 0.9, true);
  const rotate = (dir: 1 | -1) => void controls.current?.rotate((dir * Math.PI) / 4, 0, true);
  const choosePreset = (id: string) => {
    if (switchNeedsConfirm(vehicle, id)) return setPending(id);
    update((p) => selectVehicle(p, id));
    setOpen(false);
  };

  const subtitle = `${BODY_CLASS_LABEL[preset.bodyClass]} · ${BADGE_LABEL[badge]}`;

  return (
    <section aria-labelledby="dash-vehicle-title" className="dash-card relative flex h-full flex-col overflow-hidden">
      <div className="relative z-10 flex items-start justify-between p-[1.375em] pb-0">
        <div className="min-w-0">
          <h2 id="dash-vehicle-title" className="truncate text-[1.3125em] font-[420] tracking-[-0.01em]">{vehicle.label}</h2>
          <p className="dash-sub mt-[0.35em]">{subtitle}</p>
        </div>
        <div className="relative shrink-0">
          <button type="button" className="dash-pill shadow-[0_0.0625em_0.25em_rgba(0,0,0,0.03)]" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((o) => !o)}>
            <span className="max-w-[10em] truncate">{preset.hero ? 'Expedition MAX' : BODY_CLASS_LABEL[preset.bodyClass]}</span> <Chevron />
          </button>
          {open && (
            <div role="dialog" aria-label="Choose vehicle" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)} className="dash-card absolute right-0 top-[3em] z-20 w-[26em] space-y-[0.8em] p-[1em] text-[1em] shadow-[0_0.75em_2em_rgba(40,30,20,0.12)]" style={{ background: 'var(--dash-bg)', fontSize: '1em' }}>
              {supabaseBrowser() && (
                <div>
                  <p className="dash-sub mb-[0.4em]">Year · Make · Model · Trim</p>
                  <VehicleLookup compact tone="light" />
                </div>
              )}
              <div>
                <p className="dash-sub mb-[0.4em]">Class shells</p>
                <div className="flex flex-wrap gap-[0.4em]">
                  {VEHICLE_PRESETS.map((p) => (
                    <button key={p.id} type="button" data-preset-card={p.id} aria-pressed={vehicle.presetId === p.id && !vehicle.vehicleId} className={`rounded-full px-[0.8em] py-[0.35em] text-[0.75em] ${vehicle.presetId === p.id && !vehicle.vehicleId ? 'bg-[var(--dash-orange)] text-white' : 'bg-[var(--dash-inner)]'}`} onClick={() => choosePreset(p.id)}>
                      {p.hero ? 'Expedition MAX (hero)' : BODY_CLASS_LABEL[p.bodyClass]}
                    </button>
                  ))}
                </div>
              </div>
              {pending && (
                <div role="alertdialog" aria-label="Confirm vehicle switch" className="rounded-[0.75em] p-[0.7em] text-[0.75em]" style={{ background: 'var(--dash-orange-bg)' }}>
                  Switching clears the measurements recorded for this vehicle.
                  <div className="mt-[0.5em] flex gap-[0.5em]">
                    <button type="button" className="rounded-full bg-[var(--dash-orange)] px-[0.9em] py-[0.3em] text-white" onClick={() => { update((p) => selectVehicle(p, pending)); setPending(null); setOpen(false); }}>Switch vehicle</button>
                    <button type="button" className="rounded-full bg-[var(--dash-inner)] px-[0.9em] py-[0.3em]" onClick={() => setPending(null)}>Cancel</button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="absolute inset-0" data-garage-viewport data-preset={preset.id} data-clearance={clearanceState(d.fit, vehicle.verification)}>
        {webgl ? (
          <ShowroomCanvas
            variant="dashboard"
            onControls={onControls}
            paintOverride={theme === 'dark' ? '#b8bec6' : '#e9ebee'}
            tone={theme}
            preset={preset}
            rig={rig}
            geometry={enclosure.geometry}
            fit={d.fit}
            clearance={clearanceState(d.fit, vehicle.verification)}
            proxies={proxies}
            amplitudeMm={demoExcursionMm(d.wattsPerSub ?? 0)}
            onGroundBolt={() => undefined}
            onContextLost={() => setWebgl(false)}
            rack={rack}
          />
        ) : webgl === false ? (
          <p className="dash-sub grid h-full place-items-center">3D view unavailable on this device.</p>
        ) : null}
      </div>

      <div className="absolute left-[1.5em] top-1/2 z-10 flex -translate-y-1/2 flex-col gap-[0.9em]">
        <button type="button" aria-label="Zoom in" className="dash-btn h-[2em] w-[2em] text-[0.9375em]" onClick={() => zoom(1)}>+</button>
        <button type="button" aria-label="Zoom out" className="dash-btn h-[2em] w-[2em] text-[0.9375em]" onClick={() => zoom(-1)}>−</button>
      </div>

      <div role="group" aria-label="Rotate vehicle" className="absolute bottom-[4.4em] left-1/2 z-10 flex -translate-x-1/2 gap-[0.2em] rounded-full p-[0.25em]" style={{ background: 'var(--dash-inner)' }}>
        <button type="button" aria-label="Rotate left" className="dash-btn h-[1.9em] w-[1.6em]" onClick={() => rotate(-1)}>‹</button>
        <button type="button" aria-label="Rotate right" className="dash-btn h-[1.9em] w-[1.6em]" onClick={() => rotate(1)}>›</button>
      </div>

      <div role="group" aria-label="Camera view" id="dash-zones" data-zone={zone} className="absolute bottom-[1em] right-[1.2em] z-10 flex gap-[0.25em] rounded-full p-[0.25em]" style={{ background: 'var(--dash-inner)' }}>
        {CAMERA_ZONES.map((z) => (
          <button key={z.id} type="button" data-zone={z.id} aria-pressed={zone === z.id} onClick={() => setZone(z.id)} className={`rounded-full px-[0.75em] py-[0.3em] text-[0.625em] ${zone === z.id ? 'bg-[var(--dash-orange)] text-white' : 'text-[var(--dash-sub)] hover:text-[var(--dash-ink)]'}`}>
            {z.label.replace(' / Trunk', '').replace(' / Doors', '')}
          </button>
        ))}
      </div>
    </section>
  );
}
