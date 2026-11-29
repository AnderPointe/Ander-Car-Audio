/**
 * Ephemeral 3D showroom state (Sprint 3A). Deliberately separate from
 * useBuildStore and NOT persisted: camera moves and visual toggles must
 * never bump the build revision or trigger a save.
 */
import { create } from 'zustand';
import { ZONE_PANELS, type CameraZone, type OpenPanels } from '@/garage/rig';

export type LightingPreset = 'audio_shop' | 'midnight_street' | 'clean_studio';
export type PaintPreset = 'gloss' | 'metallic' | 'matte';
export type EnclosureFinish = 'mdf_raw' | 'pearl_white' | 'bedliner' | 'carpet' | 'acrylic_window';

export const LIGHTING_LABEL: Record<LightingPreset, string> = {
  audio_shop: 'Custom Audio Shop',
  midnight_street: 'Midnight Street',
  clean_studio: 'Clean Studio',
};
export const PAINT_LABEL: Record<PaintPreset, string> = { gloss: 'Gloss', metallic: 'Metallic', matte: 'Matte' };
export const FINISH_LABEL: Record<EnclosureFinish, string> = {
  mdf_raw: 'Raw MDF',
  pearl_white: 'Pearl White',
  bedliner: 'Bedliner',
  carpet: 'Carpet',
  acrylic_window: 'Acrylic Window',
};

export interface FinishState {
  /** null = use the vehicle preset's default paint. */
  paintHex: string | null;
  paint: PaintPreset;
  enclosure: EnclosureFinish;
  ledHex: string;
}

export interface GarageState {
  activeZone: CameraZone;
  openPanels: OpenPanels;
  lightingPreset: LightingPreset;
  finishState: FinishState;
  demoMode: boolean;
  /** Shows the FPS / frame-time readout used for hardware acceptance. */
  perfOverlay: boolean;
  /** Garage view: 3D showroom or the amplifier rack designer. */
  view: 'showroom' | 'rack';
  /** Bumped by Reset Camera and zone clicks so the camera re-targets even for the same zone. */
  cameraNonce: number;
  setZone: (zone: CameraZone) => void;
  togglePanel: (panel: keyof OpenPanels) => void;
  resetCamera: () => void;
  setLighting: (preset: LightingPreset) => void;
  setFinish: (patch: Partial<FinishState>) => void;
  setDemoMode: (on: boolean) => void;
  setPerfOverlay: (on: boolean) => void;
  setView: (view: 'showroom' | 'rack') => void;
  /** Restore defaults (used when switching vehicles and by tests). */
  resetGarage: () => void;
}

const initial = () => ({
  activeZone: 'exterior' as CameraZone,
  openPanels: { ...ZONE_PANELS.exterior },
  lightingPreset: 'audio_shop' as LightingPreset,
  finishState: { paintHex: null, paint: 'metallic', enclosure: 'carpet', ledHex: '#19e0d8' } as FinishState,
  demoMode: false,
  perfOverlay: false,
  view: 'showroom' as 'showroom' | 'rack',
});

export const useGarageStore = create<GarageState>()((set) => ({
  ...initial(),
  cameraNonce: 0,
  setZone: (zone) => set((s) => ({ activeZone: zone, openPanels: { ...ZONE_PANELS[zone] }, cameraNonce: s.cameraNonce + 1 })),
  togglePanel: (panel) => set((s) => ({ openPanels: { ...s.openPanels, [panel]: !s.openPanels[panel] } })),
  resetCamera: () => set((s) => ({ activeZone: 'exterior', openPanels: { ...ZONE_PANELS.exterior }, cameraNonce: s.cameraNonce + 1 })),
  setLighting: (lightingPreset) => set({ lightingPreset }),
  setFinish: (patch) => set((s) => ({ finishState: { ...s.finishState, ...patch } })),
  setDemoMode: (demoMode) => set({ demoMode }),
  setPerfOverlay: (perfOverlay) => set({ perfOverlay }),
  setView: (view) => set({ view }),
  resetGarage: () => set((s) => ({ ...initial(), cameraNonce: s.cameraNonce + 1 })),
}));
