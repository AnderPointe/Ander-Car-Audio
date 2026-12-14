import { defaultAcrylicWindow, defaultRack, type Project } from './schema';
import { DEFAULT_BRAND_PREFERENCES, DEFAULT_ENGINEERING_TARGETS } from '@/catalog/brandTypes';

/**
 * Starter project. These are EXAMPLE INPUTS so the workbench has
 * something to calculate — not manufacturer specs and not vehicle
 * measurements. Cargo dimensions start unknown on purpose.
 */
export function defaultProject(): Project {
  return {
    version: 1,
    name: 'Build 001',
    vehicle: {
      label: '2018 Ford Expedition MAX Platinum',
      presetId: 'ford-expedition-max-2018',
      vehicleId: null,
      cargoMm: { width: null, height: null, depth: null },
      verification: 'estimated',
      hasBatteryMonitorSensor: true,
      groundPoint: 'unverified',
    },
    enclosure: {
      externalMm: { width: 914.4, height: 381, depth: 508 }, // 36 × 15 × 20 in
      materialMm: 19.05,
      doubleBaffle: false,
      subs: { count: 2, displacementL: 4.25, mountDepthMm: 165, cutoutDiaMm: 282 },
      port: { type: 'slot', widthMm: 76.2, tuningHz: 33 },
      bracingL: 0,
      acrylicWindow: defaultAcrylicWindow(),
    },
    sub: { coils: 2, ohmsPerCoil: 2, rmsWatts: 1500, wiringKey: 'series|parallel', componentId: null },
    electrical: {
      amps: [
        { id: 'amp-sub', label: 'Sub amp (example)', rmsWatts: 3000, efficiency: 0.8, minStableOhms: 1, role: 'sub', componentId: null, ratings: null, terminalMaxAwg: null, maxStableOhms: null, efficiencyAssumed: true },
        { id: 'amp-4ch', label: '4-ch amp (example)', rmsWatts: 400, efficiency: 0.75, minStableOhms: 2, role: 'speakers', componentId: null, ratings: null, terminalMaxAwg: null, maxStableOhms: null, efficiencyAssumed: true },
      ],
      alternator: { ratedAmps: 200, idleAmps: null, componentId: null },
      batteries: [{ id: 'bat-front', label: 'Front battery (example)', chemistry: 'AGM', ampHours: 75, componentId: null }],
      baseLoadAmps: 60,
      profile: 'full_tilt',
      rpm: 'idle',
      powerRunFt: 17,
      groundRunFt: 2,
      material: 'OFC',
      wireProfile: 'car_audio_standard',
      negativeRouting: 'not_specified',
      groundAwg: 'match',
    },
    components: [],
    rack: defaultRack(),
    purchasing: { budgetUsd: null, status: {} },
    brandPreferences: structuredClone(DEFAULT_BRAND_PREFERENCES),
    engineeringTargets: { ...DEFAULT_ENGINEERING_TARGETS },
    display: { unit: 'in' },
  };
}
