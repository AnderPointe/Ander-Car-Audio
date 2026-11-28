import { beforeEach, describe, expect, it } from 'vitest';
import { defaultProject } from '@/store/defaults';
import { parseProject } from '@/store/schema';
import { useGarageStore } from '@/store/useGarageStore';
import { useBuildStore } from '@/store/useBuildStore';
import { checkFit } from '@/engine';
import { CLASS_FILTERS, HERO_PRESET_ID, VEHICLE_PRESETS, filterPresets, presetById } from '../presets';
import {
  ANCHOR_NAMES,
  CAMERA_ZONES,
  COLLIDER_NAMES,
  ZONE_PANELS,
  buildRig,
  clearanceState,
  demoExcursionMm,
  demoOffsetMm,
  DEMO_MAX_TRAVEL_MM,
  selectVehicle,
  switchNeedsConfirm,
  vehicleBadge,
  zoneCamera,
} from '../rig';

describe('vehicle presets', () => {
  it('hero is the Expedition MAX linked to the default vehicle record', () => {
    const p = defaultProject();
    expect(p.vehicle.presetId).toBe(HERO_PRESET_ID);
    expect(presetById(HERO_PRESET_ID).label).toBe(p.vehicle.label);
    expect(presetById(HERO_PRESET_ID).hero).toBe(true);
  });
  it('covers every class pill and every preset is an estimated class shell (no verified scans exist)', () => {
    for (const f of CLASS_FILTERS) expect(filterPresets(f.id).length).toBeGreaterThan(0);
    expect(filterPresets('all')).toHaveLength(VEHICLE_PRESETS.length);
    expect(VEHICLE_PRESETS.every((p) => p.geometry === 'class_shell')).toBe(true);
    expect(new Set(VEHICLE_PRESETS.map((p) => p.id)).size).toBe(VEHICLE_PRESETS.length);
    expect(VEHICLE_PRESETS.map((p) => p.bodyClass)).toEqual(expect.arrayContaining(['full_size_suv', 'crew_cab_truck', 'mid_size_crossover', 'sedan', 'coupe']));
  });
  it('unknown preset id falls back to the hero', () => {
    expect(presetById('nope').id).toBe(HERO_PRESET_ID);
  });
  it('older saved projects without presetId still parse (defaults to hero)', () => {
    const p = defaultProject() as unknown as { vehicle: Record<string, unknown> };
    delete p.vehicle.presetId;
    const r = parseProject(p);
    expect(r.ok && r.project.vehicle.presetId).toBe(HERO_PRESET_ID);
  });
});

describe('rig anchors and colliders', () => {
  it('every preset exposes the full standard node set with finite mm positions', () => {
    for (const preset of VEHICLE_PRESETS) {
      const rig = buildRig(preset, { width: null, height: null, depth: null });
      expect(Object.keys(rig.anchors).sort()).toEqual([...ANCHOR_NAMES].sort());
      expect(Object.keys(rig.colliders).sort()).toEqual([...COLLIDER_NAMES].sort());
      for (const a of Object.values(rig.anchors)) {
        expect(a.position.every(Number.isFinite)).toBe(true);
        expect(a.estimated).toBe(true);
      }
      // All anchors live inside the shell footprint.
      for (const a of Object.values(rig.anchors)) {
        expect(Math.abs(a.position[0])).toBeLessThanOrEqual(preset.shell.width / 2);
        expect(Math.abs(a.position[2])).toBeLessThanOrEqual(preset.shell.length / 2);
        expect(a.position[1]).toBeGreaterThan(0);
      }
    }
  });
  it('cargo collider is the nominal shell (estimated) until the user measures, then uses the measurement', () => {
    const preset = presetById(HERO_PRESET_ID);
    const nominal = buildRig(preset, { width: null, height: null, depth: null });
    expect(nominal.colliders.COLLIDER_CARGO_BOUNDS.estimated).toBe(true);
    expect(nominal.colliders.COLLIDER_CARGO_BOUNDS.size).toEqual([preset.shell.nominalCargo.width, preset.shell.nominalCargo.height, preset.shell.nominalCargo.depth]);
    const measured = buildRig(preset, { width: 1200, height: 900, depth: 1000 });
    expect(measured.colliders.COLLIDER_CARGO_BOUNDS.estimated).toBe(false);
    expect(measured.colliders.COLLIDER_CARGO_BOUNDS.size).toEqual([1200, 900, 1000]);
    // Trunk-floor anchor sits at the front edge of the cargo collider.
    const c = measured.colliders.COLLIDER_CARGO_BOUNDS;
    expect(measured.anchors.ANCHOR_TRUNK_FLOOR.position[2]).toBeCloseTo(c.center[2] - c.size[2] / 2);
  });
  it('wheel wells are mirrored about X and sit on the rear axle', () => {
    const rig = buildRig(presetById('class-sedan'), { width: null, height: null, depth: null });
    const l = rig.colliders.COLLIDER_WHEEL_WELL_L.center;
    const r = rig.colliders.COLLIDER_WHEEL_WELL_R.center;
    expect(l[0]).toBeCloseTo(-r[0]);
    expect(l[2]).toBe(presetById('class-sedan').shell.wheelbase / 2);
  });
  it('the ground bolt is forward of the cabin (under-hood, forward −Z)', () => {
    const preset = presetById(HERO_PRESET_ID);
    const rig = buildRig(preset, { width: null, height: null, depth: null });
    expect(rig.anchors.ANCHOR_GROUND_BOLT_1.position[2]).toBeLessThan(-preset.shell.length / 2 + preset.shell.hoodLength);
  });
});

describe('camera zones', () => {
  it('each zone opens exactly its panel; exterior closes all and turntables', () => {
    expect(ZONE_PANELS.exterior).toEqual({ hood: false, liftgate: false, doors: false });
    expect(ZONE_PANELS.cargo).toEqual({ hood: false, liftgate: true, doors: false });
    expect(ZONE_PANELS.cabin).toEqual({ hood: false, liftgate: false, doors: true });
    expect(ZONE_PANELS.under_hood).toEqual({ hood: true, liftgate: false, doors: false });
    for (const preset of VEHICLE_PRESETS) {
      for (const z of CAMERA_ZONES) {
        const pose = zoneCamera(z.id, preset);
        expect([...pose.position, ...pose.target].every(Number.isFinite)).toBe(true);
        expect(pose.turntable).toBe(z.id === 'exterior');
      }
    }
  });
  it('cargo looks from behind (+Z), under-hood from above the front (−Z)', () => {
    const p = presetById(HERO_PRESET_ID);
    expect(zoneCamera('cargo', p).position[2]).toBeGreaterThan(p.shell.length / 2000);
    const hood = zoneCamera('under_hood', p);
    expect(hood.position[1]).toBeGreaterThan(p.shell.height / 1000);
    expect(hood.target[2]).toBeLessThan(0);
  });
});

describe('clearance colouring', () => {
  const envelope = { width: 1200, height: 900, depth: 1000, verification: 'user_measured' as const };
  it('green only for a pass on measured cargo; amber for estimates or unknown; red for a clip', () => {
    const pass = checkFit({ width: 900, height: 400, depth: 500 }, envelope);
    const clip = checkFit({ width: 1500, height: 400, depth: 1500 }, envelope);
    const unknown = checkFit({ width: 900, height: 400, depth: 500 }, { width: null, height: null, depth: null, verification: 'user_measured' });
    expect(clearanceState(pass, 'user_measured')).toBe('clear');
    expect(clearanceState(pass, 'estimated')).toBe('estimated');
    expect(clearanceState(unknown, 'user_measured')).toBe('estimated');
    expect(clearanceState(clip, 'estimated')).toBe('clip');
    expect(clearanceState(clip, 'user_measured')).toBe('clip');
  });
});

describe('vehicle switching', () => {
  it('switching resets measurements to unknown and never copies shell dimensions into cargo', () => {
    const p = defaultProject();
    p.vehicle.cargoMm = { width: 1200, height: 900, depth: 1000 };
    p.vehicle.verification = 'user_measured';
    p.vehicle.groundPoint = 'user_inspected';
    expect(switchNeedsConfirm(p.vehicle, 'class-sedan')).toBe(true);
    const next = selectVehicle(p, 'class-sedan');
    expect(next.vehicle.presetId).toBe('class-sedan');
    expect(next.vehicle.cargoMm).toEqual({ width: null, height: null, depth: null });
    expect(next.vehicle.verification).toBe('estimated');
    expect(next.vehicle.groundPoint).toBe('unverified');
    expect(next.vehicle.hasBatteryMonitorSensor).toBe(true);
    // Everything else in the build is untouched.
    expect(next.enclosure).toBe(p.enclosure);
    expect(next.electrical).toBe(p.electrical);
    expect(parseProject(next).ok).toBe(true);
  });
  it('re-selecting the current vehicle is a no-op and needs no confirmation', () => {
    const p = defaultProject();
    p.vehicle.cargoMm = { width: 1200, height: 900, depth: 1000 };
    expect(selectVehicle(p, HERO_PRESET_ID)).toBe(p);
    expect(switchNeedsConfirm(p.vehicle, HERO_PRESET_ID)).toBe(false);
    expect(switchNeedsConfirm(defaultProject().vehicle, 'class-coupe')).toBe(false);
  });
  it('badges: no preset claims a verified scan; user-measured only for the current, fully measured vehicle', () => {
    const p = defaultProject();
    const hero = presetById(HERO_PRESET_ID);
    expect(vehicleBadge(hero, p.vehicle)).toBe('class_shell_estimated');
    p.vehicle.verification = 'user_measured';
    expect(vehicleBadge(hero, p.vehicle)).toBe('class_shell_estimated'); // asserted but not measured
    p.vehicle.cargoMm = { width: 1200, height: 900, depth: 1000 };
    expect(vehicleBadge(hero, p.vehicle)).toBe('user_measured');
    expect(vehicleBadge(presetById('class-sedan'), p.vehicle)).toBe('class_shell_estimated');
  });
});

describe('demo mode visuals', () => {
  it('excursion grows with power, is clamped, and is zero without power', () => {
    expect(demoExcursionMm(0)).toBe(0);
    expect(demoExcursionMm(-5)).toBe(0);
    expect(demoExcursionMm(500)).toBeLessThan(demoExcursionMm(1500));
    expect(demoExcursionMm(1e6)).toBe(DEMO_MAX_TRAVEL_MM);
    expect(Math.abs(demoOffsetMm(10, 0.123))).toBeLessThanOrEqual(10);
  });
});

describe('useGarageStore', () => {
  beforeEach(() => useGarageStore.getState().resetGarage());

  it('zone clicks set zone + panels and bump the camera nonce', () => {
    const n0 = useGarageStore.getState().cameraNonce;
    useGarageStore.getState().setZone('cargo');
    let s = useGarageStore.getState();
    expect(s.activeZone).toBe('cargo');
    expect(s.openPanels).toEqual(ZONE_PANELS.cargo);
    expect(s.cameraNonce).toBe(n0 + 1);
    useGarageStore.getState().setZone('under_hood');
    s = useGarageStore.getState();
    expect(s.openPanels).toEqual({ hood: true, liftgate: false, doors: false });
  });
  it('manual panel toggles do not change zone; reset returns to exterior with all closed', () => {
    useGarageStore.getState().setZone('cabin');
    useGarageStore.getState().togglePanel('hood');
    let s = useGarageStore.getState();
    expect(s.activeZone).toBe('cabin');
    expect(s.openPanels).toEqual({ hood: true, liftgate: false, doors: true });
    useGarageStore.getState().resetCamera();
    s = useGarageStore.getState();
    expect(s.activeZone).toBe('exterior');
    expect(s.openPanels).toEqual({ hood: false, liftgate: false, doors: false });
  });
  it('visual state changes never touch the build revision', () => {
    const rev = useBuildStore.getState().revision;
    const g = useGarageStore.getState();
    g.setZone('cargo');
    g.setLighting('midnight_street');
    g.setFinish({ enclosure: 'acrylic_window', ledHex: '#ff0000', paintHex: '#123456', paint: 'matte' });
    g.setDemoMode(true);
    g.togglePanel('doors');
    expect(useBuildStore.getState().revision).toBe(rev);
    const s = useGarageStore.getState();
    expect(s.lightingPreset).toBe('midnight_street');
    expect(s.finishState).toEqual({ enclosure: 'acrylic_window', ledHex: '#ff0000', paintHex: '#123456', paint: 'matte' });
    expect(s.demoMode).toBe(true);
  });
});
