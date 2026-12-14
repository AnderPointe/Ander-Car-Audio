/**
 * Pilot batch (brief §5): 50 generic templates across every equipment
 * family. SKU candidates are deliberately NOT built yet: they fail Q01/Q02
 * (identity and dimensions unverified) and branded decals need licences.
 * Each entry points at a manifest row by asset_id; nothing here changes the
 * manifest's identity or dimension fields.
 */
import type { BuiltAsset } from './glb';
import type { NodeRole } from './ports';
import {
  buildAlternator, buildAmplifier, buildBattery, buildBatteryTerminal, buildCable, buildCapModule, buildDistribution,
  buildDriver, buildEnclosure, buildFuseHolder, buildProcessor, buildRack, buildRadio, buildRingTerminal, type StyleEra,
} from './templates';

export interface PilotEntry { assetId: string; role: NodeRole; styleEra: StyleEra; build: (detail: number) => BuiltAsset }

const e = (assetId: string, role: NodeRole, styleEra: StyleEra, build: (d: number) => BuiltAsset): PilotEntry => ({ assetId, role, styleEra, build });

export const PILOT: PilotEntry[] = [
  // Subwoofers (generic)
  e('AST-0004', 'load', '2010s', (d) => buildDriver({ nominalIn: 8, shape: 'round', role: 'sub' }, d)),
  e('AST-0005', 'load', '2010s', (d) => buildDriver({ nominalIn: 10, shape: 'round', role: 'sub' }, d)),
  e('AST-0006', 'load', '2010s', (d) => buildDriver({ nominalIn: 12, shape: 'round', role: 'sub' }, d)),
  e('AST-0009', 'load', '2010s', (d) => buildDriver({ nominalIn: 15, shape: 'round', role: 'sub' }, d)),
  e('AST-0017', 'load', '2000s', (d) => buildDriver({ nominalIn: 12, shape: 'square', role: 'sub' }, d)),
  // Speakers
  e('AST-0054', 'load', '2010s', (d) => buildDriver({ nominalIn: 1, shape: 'round', role: 'tweeter' }, d)),
  e('AST-0061', 'load', '2010s', (d) => buildDriver({ nominalIn: 3.5, shape: 'round', role: 'mid' }, d)),
  e('AST-0067', 'load', '2010s', (d) => buildDriver({ nominalIn: 6.5, shape: 'round', role: 'woofer', coax: true }, d)),
  e('AST-0079', 'load', '2000s', (d) => buildDriver({ nominalIn: 6, ovalMajorIn: 9, shape: 'oval', role: 'woofer', coax: true }, d)),
  // Amplifiers
  e('AST-0399', 'load', '2020s', (d) => buildAmplifier({ channels: 1, era: '2020s', finish: 'anodized_black' }, d)),
  e('AST-0400', 'load', '2010s', (d) => buildAmplifier({ channels: 2, era: '2010s', finish: 'anodized_gunmetal' }, d)),
  e('AST-0401', 'load', '2020s', (d) => buildAmplifier({ channels: 4, era: '2020s', finish: 'anodized_black' }, d)),
  e('AST-0402', 'load', '2010s', (d) => buildAmplifier({ channels: 5, era: '2010s', finish: 'anodized_red' }, d)),
  e('AST-0407', 'load', '1990s', (d) => buildAmplifier({ channels: 2, era: '1990s', legacyAB: true, finish: 'anodized_gunmetal' }, d)),
  // Processors, signal, wireless
  e('AST-0505', 'signal', '2020s', (d) => buildProcessor('dsp', d)),
  e('AST-0654', 'signal', '1990s', (d) => buildProcessor('graphic_eq', d)),
  e('AST-0535', 'signal', '2010s', (d) => buildProcessor('loc', d)),
  e('AST-0525', 'signal', '2020s', (d) => buildProcessor('bt_receiver', d)),
  // Head units
  e('AST-0213', 'load', '1990s', (d) => buildRadio({ din: 1, style: 'cassette', era: '1990s' }, d)),
  e('AST-0217', 'load', '2010s', (d) => buildRadio({ din: 1, style: 'cd_bt', era: '2010s' }, d)),
  e('AST-0226', 'load', '2020s', (d) => buildRadio({ din: 2, style: 'touch_wireless', era: '2020s' }, d)),
  // Power
  e('AST-0485', 'source', '2010s', (d) => buildBattery('agm', d)),
  e('AST-0487', 'source', '2020s', (d) => buildBattery('lithium', d)),
  e('AST-0593', 'distribution', '2010s', (d) => buildCapModule(d)),
  e('AST-0587', 'source', '2010s', (d) => buildAlternator(d)),
  // Protection
  e('AST-0459', 'protection', '2000s', (d) => buildFuseHolder('anl', d)),
  e('AST-0460', 'protection', '2010s', (d) => buildFuseHolder('manl', d)),
  e('AST-0461', 'protection', '1990s', (d) => buildFuseHolder('agu', d)),
  e('AST-0466', 'protection', '2010s', (d) => buildFuseHolder('midi', d)),
  e('AST-0648', 'protection', '2010s', (d) => buildFuseHolder('mega', d)),
  e('AST-0647', 'protection', '2020s', (d) => buildFuseHolder('class_t', d)),
  e('AST-0470', 'protection', '2000s', (d) => buildFuseHolder('inline_maxi', d)),
  // Distribution
  e('AST-0472', 'distribution', '2000s', (d) => buildDistribution('block', 4, d)),
  e('AST-0473', 'protection', '2000s', (d) => buildDistribution('fused_block', 4, d)),
  e('AST-0475', 'distribution', '2010s', (d) => buildDistribution('bus_bar', 4, d)),
  // Cables (sample runs)
  e('AST-0570', 'cable', '2010s', (d) => buildCable('power_awg', 0, d)),
  e('AST-0574', 'cable', '2010s', (d) => buildCable('power_awg', 4, d)),
  e('AST-0578', 'cable', '2010s', (d) => buildCable('power_awg', 8, d)),
  e('AST-0586', 'cable', '2010s', (d) => buildCable('power_awg', 16, d)),
  e('AST-0613', 'cable', '2010s', (d) => buildCable('rca_pair', 0, d)),
  e('AST-0441', 'cable', '2010s', (d) => buildCable('speaker_pair', 0, d)),
  e('AST-0444', 'cable', '2010s', (d) => buildCable('remote', 0, d)),
  e('AST-0437', 'cable', '2010s', (d) => buildCable('aux35_to_rca', 0, d)),
  e('AST-0625', 'cable', '2010s', (d) => buildCable('toslink', 0, d)),
  e('AST-0453', 'cable', '2020s', (d) => buildCable('usb', 0, d)),
  // Installation hardware
  e('AST-0545', 'passive', '2010s', (d) => buildRingTerminal(4, d)),
  e('AST-0555', 'passive', '2010s', (d) => buildBatteryTerminal(d)),
  // Enclosures and racks
  e('AST-0251', 'passive', '2010s', (d) => buildEnclosure('sealed', d)),
  e('AST-0252', 'passive', '2010s', (d) => buildEnclosure('slot', d)),
  e('AST-0291', 'passive', '2010s', (d) => buildRack(d)),
];

export const categorySlug = (category: string) => category.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const glbPath = (category: string, assetId: string, lod = 0) => `assets/library/${categorySlug(category)}/${assetId}${lod ? `_lod${lod}` : ''}.glb`;
