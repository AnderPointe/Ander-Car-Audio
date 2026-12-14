/**
 * Shared PBR material library. Every generated asset references these by
 * key so the viewer can share one material per key across all assets.
 * `slot` marks materials the configurator may recolour (editable variants).
 * No textures or decals: everything is unbranded until rights are recorded.
 */
export interface Mat { color: [number, number, number]; metal: number; rough: number; emissive?: [number, number, number]; opacity?: number; slot?: string }

export const MATERIALS = {
  cone_paper: { color: [0.08, 0.08, 0.085], metal: 0, rough: 0.92, slot: 'cone' },
  cone_composite: { color: [0.16, 0.17, 0.19], metal: 0.15, rough: 0.55, slot: 'cone' },
  cone_alloy: { color: [0.62, 0.64, 0.66], metal: 0.85, rough: 0.35, slot: 'cone' },
  rubber: { color: [0.03, 0.03, 0.03], metal: 0, rough: 0.85 },
  foam: { color: [0.05, 0.05, 0.05], metal: 0, rough: 1 },
  steel_dark: { color: [0.12, 0.12, 0.13], metal: 0.75, rough: 0.45 },
  steel_zinc: { color: [0.55, 0.56, 0.58], metal: 0.9, rough: 0.4 },
  cast_alloy: { color: [0.42, 0.43, 0.45], metal: 0.8, rough: 0.5 },
  magnet_ferrite: { color: [0.09, 0.09, 0.1], metal: 0.3, rough: 0.7 },
  anodized_black: { color: [0.04, 0.04, 0.045], metal: 0.6, rough: 0.38, slot: 'body' },
  anodized_gunmetal: { color: [0.18, 0.19, 0.21], metal: 0.7, rough: 0.35, slot: 'body' },
  anodized_red: { color: [0.45, 0.04, 0.04], metal: 0.6, rough: 0.35, slot: 'body' },
  chrome: { color: [0.85, 0.86, 0.88], metal: 1, rough: 0.12 },
  abs_black: { color: [0.025, 0.025, 0.028], metal: 0, rough: 0.6, slot: 'body' },
  abs_grey: { color: [0.22, 0.23, 0.24], metal: 0, rough: 0.6, slot: 'body' },
  glass_screen: { color: [0.01, 0.015, 0.02], metal: 0.2, rough: 0.05, emissive: [0.02, 0.05, 0.09] },
  lcd_amber: { color: [0.05, 0.03, 0.0], metal: 0, rough: 0.3, emissive: [0.5, 0.25, 0.02] },
  led_blue: { color: [0.05, 0.2, 0.6], metal: 0, rough: 0.3, emissive: [0.05, 0.35, 0.9] },
  copper: { color: [0.72, 0.45, 0.2], metal: 1, rough: 0.3 },
  brass_gold: { color: [0.83, 0.65, 0.25], metal: 1, rough: 0.25 },
  tin_plated: { color: [0.72, 0.73, 0.74], metal: 1, rough: 0.3 },
  jacket_red: { color: [0.55, 0.03, 0.03], metal: 0, rough: 0.55, slot: 'jacket' },
  jacket_black: { color: [0.03, 0.03, 0.03], metal: 0, rough: 0.55, slot: 'jacket' },
  jacket_blue: { color: [0.04, 0.12, 0.5], metal: 0, rough: 0.55, slot: 'jacket' },
  jacket_clear: { color: [0.8, 0.8, 0.82], metal: 0, rough: 0.2, opacity: 0.55, slot: 'jacket' },
  rca_red: { color: [0.6, 0.04, 0.04], metal: 0.2, rough: 0.4 },
  rca_white: { color: [0.85, 0.85, 0.85], metal: 0.2, rough: 0.4 },
  clear_poly: { color: [0.85, 0.9, 0.95], metal: 0, rough: 0.05, opacity: 0.35 },
  fuse_element: { color: [0.75, 0.76, 0.78], metal: 1, rough: 0.3 },
  ceramic: { color: [0.92, 0.9, 0.86], metal: 0, rough: 0.7 },
  battery_case: { color: [0.06, 0.06, 0.07], metal: 0, rough: 0.55, slot: 'body' },
  battery_cover: { color: [0.55, 0.06, 0.06], metal: 0, rough: 0.5, slot: 'accent' },
  aluminum_case: { color: [0.6, 0.62, 0.65], metal: 0.9, rough: 0.35, slot: 'body' },
  mdf: { color: [0.55, 0.43, 0.3], metal: 0, rough: 0.85 },
  carpet_black: { color: [0.035, 0.035, 0.04], metal: 0, rough: 1, slot: 'covering' },
  birch_ply: { color: [0.78, 0.66, 0.48], metal: 0, rough: 0.75 },
  fiber_optic: { color: [0.02, 0.02, 0.02], metal: 0, rough: 0.4 },
} satisfies Record<string, Mat>;

export type MaterialKey = keyof typeof MATERIALS;
