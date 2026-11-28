/**
 * Pure rig maths for the 3D Garage: anchor/collider nodes, camera zones,
 * clearance colouring, vehicle switching and badges. No React, no three.
 * All lengths are millimetres in the vehicle frame (Y-up, forward −Z,
 * origin on the ground at the footprint centre).
 */
import type { FitResult } from '@/engine';
import type { Project } from '@/store/schema';
import { presetById, type ShellDims, type VehiclePreset } from './presets';

export type Vec3 = [number, number, number];

export const ANCHOR_NAMES = [
  'ANCHOR_TRUNK_FLOOR',
  'ANCHOR_UNDER_SEAT',
  'ANCHOR_DOOR_FL',
  'ANCHOR_DASH_HU',
  'ANCHOR_ALT_MOUNT',
  'ANCHOR_BATTERY_PRIMARY',
  'ANCHOR_GROUND_BOLT_1',
] as const;
export type AnchorName = (typeof ANCHOR_NAMES)[number];

export const COLLIDER_NAMES = ['COLLIDER_CARGO_BOUNDS', 'COLLIDER_WHEEL_WELL_L', 'COLLIDER_WHEEL_WELL_R', 'COLLIDER_LIFTGATE_CLEARANCE'] as const;
export type ColliderName = (typeof COLLIDER_NAMES)[number];

export interface Anchor {
  position: Vec3;
  /** Always true for class shells: positions are illustrative, not surveyed. */
  estimated: boolean;
}

export interface Collider {
  center: Vec3;
  size: Vec3;
  /** True when the size is a class-shell nominal, not a user measurement. */
  estimated: boolean;
}

export interface Rig {
  anchors: Record<AnchorName, Anchor>;
  colliders: Record<ColliderName, Collider>;
  /** Z of the front edge of the audio cargo zone; boxes snap here and fire rearward (+Z). */
  cargoFrontZ: number;
}

type CargoMm = Project['vehicle']['cargoMm'];

export function measuredCargo(c: CargoMm): { width: number; height: number; depth: number } | null {
  return c.width && c.height && c.depth ? { width: c.width, height: c.height, depth: c.depth } : null;
}

/** Rear axle Z for a shell (forward −Z, so the rear axle is at +wheelbase/2). */
const rearAxleZ = (s: ShellDims) => s.wheelbase / 2;
const frontAxleZ = (s: ShellDims) => -s.wheelbase / 2;

export function buildRig(preset: VehiclePreset, cargo: CargoMm): Rig {
  const s = preset.shell;
  const rear = s.length / 2;
  const front = -s.length / 2;
  const measured = measuredCargo(cargo);
  const truck = preset.style === 'truck';

  // Audio zone: cargo floor for SUVs/sedans; behind the rear seat for trucks (cab back wall).
  const cabRear = rear - s.rearLength;
  const dims = measured ?? s.nominalCargo;
  const zoneRear = truck ? cabRear - 150 : rear - 150;
  const cargoFrontZ = zoneRear - dims.depth;
  const floorY = truck ? s.floorHeight + 50 : s.floorHeight;

  const wellLen = s.wheelDia + 120;
  const wellH = s.wheelDia / 2 + 200;
  const wellW = 300;
  const wellX = s.width / 2 - wellW / 2 - 40;

  const anchors: Record<AnchorName, Anchor> = {
    ANCHOR_TRUNK_FLOOR: { position: [0, floorY, cargoFrontZ], estimated: true },
    ANCHOR_UNDER_SEAT: { position: [0, s.floorHeight + 60, truck ? cabRear - 450 : 400], estimated: true },
    ANCHOR_DOOR_FL: { position: [-s.width / 2 + 60, s.floorHeight + 250, front + s.hoodLength + 500], estimated: true },
    ANCHOR_DASH_HU: { position: [0, s.beltHeight - 50, front + s.hoodLength + 250], estimated: true },
    ANCHOR_ALT_MOUNT: { position: [s.width * 0.18, s.floorHeight + 150, front + s.hoodLength * 0.3], estimated: true },
    ANCHOR_BATTERY_PRIMARY: { position: [-s.width * 0.3, s.floorHeight + 100, front + s.hoodLength * 0.55], estimated: true },
    ANCHOR_GROUND_BOLT_1: { position: [-s.width * 0.38, s.floorHeight + 40, front + s.hoodLength * 0.8], estimated: true },
  };

  const colliders: Record<ColliderName, Collider> = {
    COLLIDER_CARGO_BOUNDS: {
      center: [0, floorY + dims.height / 2, cargoFrontZ + dims.depth / 2],
      size: [dims.width, dims.height, dims.depth],
      estimated: !measured,
    },
    COLLIDER_WHEEL_WELL_L: { center: [-wellX, wellH / 2, rearAxleZ(s)], size: [wellW, wellH, wellLen], estimated: true },
    COLLIDER_WHEEL_WELL_R: { center: [wellX, wellH / 2, rearAxleZ(s)], size: [wellW, wellH, wellLen], estimated: true },
    COLLIDER_LIFTGATE_CLEARANCE: {
      center: [0, (s.beltHeight + s.height) / 2, rear + 450],
      size: [s.width - 200, s.height - s.beltHeight, 900],
      estimated: true,
    },
  };
  return { anchors, colliders, cargoFrontZ };
}

export { frontAxleZ, rearAxleZ };

// --- Camera zones -----------------------------------------------------------

export type CameraZone = 'exterior' | 'cargo' | 'cabin' | 'under_hood';
export const CAMERA_ZONES: { id: CameraZone; label: string }[] = [
  { id: 'exterior', label: 'Exterior' },
  { id: 'cargo', label: 'Cargo / Trunk' },
  { id: 'cabin', label: 'Cabin / Doors' },
  { id: 'under_hood', label: 'Under-Hood' },
];

export interface OpenPanels {
  hood: boolean;
  liftgate: boolean;
  doors: boolean;
}

/** Panels each zone opens on arrival. */
export const ZONE_PANELS: Record<CameraZone, OpenPanels> = {
  exterior: { hood: false, liftgate: false, doors: false },
  cargo: { hood: false, liftgate: true, doors: false },
  cabin: { hood: false, liftgate: false, doors: true },
  under_hood: { hood: true, liftgate: false, doors: false },
};

export interface CameraPose {
  /** Scene metres. */
  position: Vec3;
  target: Vec3;
  /** Continuous turntable orbit while idle. */
  turntable: boolean;
}

const M = 0.001;

export function zoneCamera(zone: CameraZone, preset: VehiclePreset): CameraPose {
  const s = preset.shell;
  const L = s.length * M;
  const W = s.width * M;
  const H = s.height * M;
  const front = -L / 2;
  const rear = L / 2;
  switch (zone) {
    case 'exterior':
      return { position: [L * 1.05, H * 1.15, L * 1.2], target: [0, H * 0.28, 0], turntable: true };
    case 'cargo': {
      const tz = (preset.style === 'truck' ? rear - s.rearLength * M : rear) - 0.6;
      return { position: [W * 0.35, s.floorHeight * M + 1.05, rear + 2.4], target: [0, s.floorHeight * M + 0.25, tz], turntable: false };
    }
    case 'cabin':
      return { position: [-W * 2.1, H * 1.35, front + s.hoodLength * M - 1.0], target: [0, s.beltHeight * M - 0.15, front + s.hoodLength * M + 0.7], turntable: false };
    case 'under_hood':
      return { position: [W * 0.55, H + 1.1, front - 1.9], target: [0, s.floorHeight * M + 0.1, front + s.hoodLength * M * 0.5], turntable: false };
  }
}

// --- Clearance colouring -------------------------------------------------------

export type ClearanceState = 'clear' | 'clip' | 'estimated';

/**
 * Green only for a pass against cargo dimensions the user measured.
 * A clip is red even on estimates (the box will not fit either way).
 * Everything else — unmeasured or estimated — is amber/dashed.
 */
export function clearanceState(fit: FitResult, verification: Project['vehicle']['verification']): ClearanceState {
  if (fit.fits === false) return 'clip';
  if (fit.fits === true && verification === 'user_measured') return 'clear';
  return 'estimated';
}

// --- Vehicle switching & badges -------------------------------------------------------

export type VehicleBadge = 'verified_scan' | 'user_measured' | 'class_shell_estimated';
export const BADGE_LABEL: Record<VehicleBadge, string> = {
  verified_scan: 'Verified Scan',
  user_measured: 'User-Measured',
  class_shell_estimated: 'Class Shell (Estimated)',
};

export function vehicleBadge(preset: VehiclePreset, vehicle: Project['vehicle']): VehicleBadge {
  if (preset.geometry === 'verified_scan') return 'verified_scan';
  if (vehicle.presetId === preset.id && vehicle.verification === 'user_measured' && measuredCargo(vehicle.cargoMm)) return 'user_measured';
  return 'class_shell_estimated';
}

/** Switching vehicles discards measurements of the previous one; ask first when there are any. */
export function switchNeedsConfirm(vehicle: Project['vehicle'], targetId: string, by: 'preset' | 'record' = 'preset'): boolean {
  if (by === 'preset' ? vehicle.presetId === targetId && !vehicle.vehicleId : vehicle.vehicleId === targetId) return false;
  const c = vehicle.cargoMm;
  return vehicle.verification === 'user_measured' || vehicle.groundPoint === 'user_inspected' || !!(c.width || c.height || c.depth);
}

/**
 * New vehicle record for a preset. Measurements belong to a physical
 * vehicle, so they reset to unknown — a class shell never supplies them.
 */
export function selectVehicle(project: Project, presetId: string): Project {
  if (project.vehicle.presetId === presetId && !project.vehicle.vehicleId) return project;
  const p = presetById(presetId);
  return {
    ...project,
    vehicle: {
      label: p.label,
      presetId: p.id,
      vehicleId: null,
      cargoMm: { width: null, height: null, depth: null },
      verification: 'estimated',
      hasBatteryMonitorSensor: p.assumeBatteryMonitorSensor,
      groundPoint: 'unverified',
    },
  };
}

// --- Demo mode ----------------------------------------------------------------

export const DEMO_TONE_HZ = 32;
/** Visual playback is slowed so a 32 Hz cycle is visible at 60 FPS (no aliasing). */
export const DEMO_SLOWDOWN = 8;
/** Max visual cone travel in mm at the reference power. Cosmetic, not Xmax. */
export const DEMO_MAX_TRAVEL_MM = 18;
const DEMO_REF_WATTS = 2000;

/** Visual excursion amplitude (mm) — √power scaling, clamped. Not an engineering value. */
export function demoExcursionMm(rmsWattsPerSub: number): number {
  if (!(rmsWattsPerSub > 0)) return 0;
  return Math.min(DEMO_MAX_TRAVEL_MM, DEMO_MAX_TRAVEL_MM * Math.sqrt(rmsWattsPerSub / DEMO_REF_WATTS));
}

export function demoOffsetMm(amplitudeMm: number, tSeconds: number): number {
  return amplitudeMm * Math.sin(2 * Math.PI * (DEMO_TONE_HZ / DEMO_SLOWDOWN) * tSeconds);
}
