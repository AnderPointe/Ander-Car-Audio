/**
 * Parametric mesh templates for the asset library (brief §2).
 *
 * Every builder works in millimetres in the asset frame: +Y up, front −Z,
 * origin on the documented mount plane. All envelope numbers here are
 * ILLUSTRATIVE preview proportions chosen per nominal class — they are not
 * product dimensions, are never written to assets.width_mm etc., and every
 * generated file carries preview_only = true. Real geometry replaces these
 * only from cited manufacturer drawings (QA Q02/Q03).
 */
import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, CylinderGeometry, Euler, ExtrudeGeometry, LatheGeometry,
  Matrix4, Path, Quaternion, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import type { BuiltAsset, Part } from './glb';
import type { MaterialKey } from './materials';
import type { AnchorKey, AnchorSpec, CableCarry, Vec3 } from './ports';
import { awgBareDiameterMm, awgLabel, illustrativeJacketOdMm } from './awg';

const IN = 25.4;
const PI = Math.PI;

// ---------------------------------------------------------------------------
// geometry helpers (mm)
// ---------------------------------------------------------------------------
export const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s: Vec3 = [1, 1, 1]) =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(...s));
const box = (w: number, h: number, d: number) => new BoxGeometry(w, h, d);
const at = (g: BufferGeometry, x = 0, y = 0, z = 0) => g.translate(x, y, z);
const seg = (base: number, detail: number) => Math.max(6, Math.round(base * detail));
/** Cylinder whose axis is Z. */
const cylZ = (r: number, len: number, s: number, r2 = r) => new CylinderGeometry(r2, r, len, s).rotateX(PI / 2);
/** Cylinder whose axis is X. */
const cylX = (r: number, len: number, s: number) => new CylinderGeometry(r, r, len, s).rotateZ(PI / 2);
const cylY = (r: number, len: number, s: number) => new CylinderGeometry(r, r, len, s);
/** Revolve [radius, z] points about the Z axis. */
function latheZ(pts: Array<[number, number]>, s: number, phiStart = 0): BufferGeometry {
  return new LatheGeometry(pts.map(([r, z]) => new Vector2(Math.max(r, 0.001), z)), s, phiStart).rotateX(PI / 2);
}
function arc(cx: number, cz: number, r: number, a0: number, a1: number, n: number): Array<[number, number]> {
  return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + r * Math.cos(a), cz + r * Math.sin(a)] as [number, number]; });
}
function plateWithHoles(w: number, h: number, t: number, holes: Array<(p: Path) => void>, s = 32): BufferGeometry {
  const sh = new Shape();
  sh.moveTo(-w / 2, -h / 2); sh.lineTo(w / 2, -h / 2); sh.lineTo(w / 2, h / 2); sh.lineTo(-w / 2, h / 2); sh.lineTo(-w / 2, -h / 2);
  for (const hole of holes) { const p = new Path(); hole(p); sh.holes.push(p); }
  return new ExtrudeGeometry(sh, { depth: t, bevelEnabled: false, curveSegments: s }).translate(0, 0, -t);
}

const part = (name: string, geometry: BufferGeometry, material: MaterialKey, instances?: Matrix4[]): Part => ({ name, geometry, material, instances });
const anchor = (name: string, key: AnchorKey, positionMm: Vec3, normal: Vec3, maxConnections = 1, extra: Partial<AnchorSpec> = {}): AnchorSpec =>
  ({ name: `ANCHOR_${name}`, key, positionMm: positionMm.map((v) => +v.toFixed(3)) as Vec3, normal, maxConnections, ...extra });

export type StyleEra = '1990s' | '2000s' | '2010s' | '2020s';

// ---------------------------------------------------------------------------
// Drivers: subwoofers, woofers, midranges, coaxials, tweeters
// ---------------------------------------------------------------------------
export interface DriverParams { nominalIn: number; shape: 'round' | 'square' | 'oval'; ovalMajorIn?: number; role: 'sub' | 'woofer' | 'mid' | 'tweeter'; coax?: boolean }

export function buildDriver(p: DriverParams, detail = 1): BuiltAsset {
  if (p.role === 'tweeter') return buildTweeter(p, detail);
  const D = p.nominalIn * IN;
  const sx = p.shape === 'oval' ? (p.ovalMajorIn! / p.nominalIn) : 1;
  const sub = p.role === 'sub';
  const s = seg(sub ? 64 : 48, detail);
  const sq = p.shape === 'square';
  const ls = sq ? 4 : s; // square drivers: 4-segment lathe = square section
  const phi = sq ? PI / 4 : 0;
  const k = sq ? Math.SQRT2 : 1; // lathe radius → half-side for squares
  const fl = (D / 2) * 1.04 + 3;
  const ft = Math.min(Math.max(D * 0.012, 3), 9);
  const rs = D * 0.46, rc = D * 0.4, roll = D * (sub ? 0.035 : 0.022);
  const coneDepth = D * (sub ? 0.2 : p.role === 'mid' ? 0.1 : 0.13);
  const basketDepth = D * (sub ? 0.3 : p.role === 'mid' ? 0.22 : 0.27);
  const magR = D * (sub ? 0.27 : 0.2);
  const mt = D * (sub ? 0.16 : 0.12);
  const z0 = -ft * 0.5;

  const flange = latheZ([[rs * k, 0], [fl * k, 0], [fl * k, -ft], [rs * k, -ft], [rs * k, 0]], ls, phi);
  // Half-roll surround, flattened so its height is `roll` (fires toward −Z).
  const rollR = (rs - rc) / 2;
  const surround = latheZ(arc((rc + rs) / 2, z0, rollR, 0, -PI, seg(12, detail)).map(([r, z]) => [r * k, z0 + (z - z0) * (roll / rollR)] as [number, number]), ls, phi);
  const conePts: Array<[number, number]> = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [(rc - (rc - D * 0.12) * t) * k, z0 + coneDepth * Math.pow(t, sub ? 0.8 : 1.1)]; });
  const cone = latheZ(conePts, ls, phi);
  const capR = D * 0.13;
  const capZ = z0 + coneDepth * 0.82;
  const cap = latheZ(arc(0, capZ, capR, 0, -PI / 2.6, seg(10, detail)).map(([r, z]) => [r, z]), s);
  // basket: one spoke mesh, instanced around Z (shared mesh)
  const spokes = sub ? 6 : 4;
  const r1 = rs * 0.96, z1 = 2, r2 = magR * 1.08, z2 = basketDepth;
  const len = Math.hypot(r1 - r2, z2 - z1);
  const spoke = box(D * 0.05, 2.5, len).rotateY(Math.atan2(r2 - r1, z2 - z1)).translate((r1 + r2) / 2, 0, (z1 + z2) / 2);
  const spokeInst = Array.from({ length: spokes }, (_, i) => M(0, 0, 0, 0, 0, (i * 2 * PI) / spokes + PI / spokes));
  const ring = latheZ([[r2, z2 - 3], [r2 + 4, z2 - 3], [r2 + 4, z2], [r2, z2], [r2, z2 - 3]], s);
  const topPlate = at(cylZ(magR * 0.9, mt * 0.22, s), 0, 0, z2 + mt * 0.11);
  const magnet = at(cylZ(magR, mt * 0.5, s), 0, 0, z2 + mt * 0.22 + mt * 0.25);
  const backPlate = at(cylZ(magR * 0.9, mt * 0.28, s), 0, 0, z2 + mt * 0.72 + mt * 0.14);
  const vent = at(cylZ(magR * 0.22, 2, s), 0, 0, z2 + mt + 1);
  const termY = -(magR * 1.25);
  const termZ = basketDepth * 0.72;
  const terminal = box(6, 4, 9);
  const parts: Part[] = [
    part('flange', flange, 'steel_dark'), part('surround', surround, sub ? 'rubber' : 'foam'),
    part('cone', cone, sub ? 'cone_composite' : 'cone_paper'), part('dust_cap', cap, sub ? 'cone_composite' : 'rubber'),
    part('basket_spoke', spoke, 'cast_alloy', spokeInst), part('basket_ring', ring, 'cast_alloy'),
    part('top_plate', topPlate, 'steel_zinc'), part('magnet', magnet, 'magnet_ferrite'), part('back_plate', backPlate, 'steel_zinc'),
    part('pole_vent', vent, 'steel_dark'),
    part('terminal', terminal, 'brass_gold', [M(D * 0.035, termY, termZ), M(-D * 0.035, termY, termZ)]),
    part('terminal_block', at(box(D * 0.12, 6, 14), 0, termY + 4, termZ), 'abs_black'),
  ];
  if (p.coax) {
    const tz = -ft - D * 0.04;
    parts.push(part('tweeter_post', at(cylZ(D * 0.025, capZ - tz, s), 0, 0, (capZ + tz) / 2), 'abs_black'));
    parts.push(part('tweeter_dome', latheZ(arc(0, tz, D * 0.06, -PI / 2, -PI, seg(10, detail)), s), 'cone_alloy'));
  }
  if (sx !== 1) for (const pt of parts) pt.geometry.scale(sx, 1, 1);
  const holeR = (fl + rs) / 2;
  const anchors: AnchorSpec[] = [
    anchor('speaker_in_pos', 'speaker_in_pos', [D * 0.035 * sx, termY - 2, termZ], [0, -1, 0]),
    anchor('speaker_in_neg', 'speaker_in_neg', [-D * 0.035 * sx, termY - 2, termZ], [0, -1, 0]),
    ...[0, 1, 2, 3].map((i) => {
      const a = PI / 4 + (i * PI) / 2;
      const r = sq ? holeR * Math.SQRT2 * 0.92 : holeR;
      return anchor(`mount_0${i + 1}`, 'mount', [Math.cos(a) * r * sx, Math.sin(a) * r, 0], [0, 0, 1]);
    }),
  ];
  return {
    parts, anchors,
    origin: 'Rear face of the mounting flange (baffle plane), on the driver axis; cone fires −Z, motor extends +Z.',
    extras: { nominal_in: sx === 1 ? p.nominalIn : `${p.nominalIn}x${p.ovalMajorIn}`, illustrative_mount_depth_mm: +(basketDepth + mt).toFixed(1), voice_coils: 'single (generic; DVC is SKU-specific)' },
  };
}

function buildTweeter(p: DriverParams, detail: number): BuiltAsset {
  const d = p.nominalIn * IN;
  const s = seg(36, detail);
  const hr = d * 1.25; // housing radius (illustrative)
  const face = latheZ([[0, -6], [hr, -3], [hr, 0], [0, 0]], s);
  const dome = latheZ(arc(0, -6, d / 2, -PI / 2, -PI, seg(10, detail)), s);
  const cup = at(cylZ(hr * 0.8, d * 0.7, s), 0, 0, d * 0.35);
  return {
    parts: [part('faceplate', face, 'abs_black'), part('dome', dome, 'cone_alloy'), part('rear_cup', cup, 'steel_dark'),
      part('terminal', box(3, 3, 6), 'brass_gold', [M(3, 0, d * 0.7 + 3), M(-3, 0, d * 0.7 + 3)])],
    anchors: [anchor('speaker_in_pos', 'speaker_in_pos', [3, 0, d * 0.7 + 6], [0, 0, 1]), anchor('speaker_in_neg', 'speaker_in_neg', [-3, 0, d * 0.7 + 6], [0, 0, 1]),
      anchor('mount_01', 'mount', [0, 0, 0], [0, 0, 1])],
    origin: 'Rear of the faceplate flange (surface-mount plane), on the dome axis; dome fires −Z.',
    extras: { nominal_in: p.nominalIn },
  };
}

// ---------------------------------------------------------------------------
// Amplifiers
// ---------------------------------------------------------------------------
export interface AmpParams { channels: 1 | 2 | 4 | 5 | 6; era: StyleEra; legacyAB?: boolean; finish: MaterialKey }

export function buildAmplifier(p: AmpParams, detail = 1): BuiltAsset {
  const L = p.legacyAB ? 380 : ({ 1: 280, 2: 240, 4: 320, 5: 380, 6: 400 } as const)[p.channels];
  const W = p.legacyAB ? 230 : 210;
  const H = p.legacyAB ? 62 : 52;
  const foot = 6;
  const yc = foot + H / 2;
  const parts: Part[] = [part('heatsink_body', at(box(L, H, W), 0, yc, 0), p.finish)];
  if (p.legacyAB) {
    const n = 18;
    parts.push(part('fin', box(6, 16, W - 6), p.finish, Array.from({ length: n }, (_, i) => M(-L / 2 + 20 + (i * (L - 40)) / (n - 1), foot + H + 8, 0))));
    parts.push(part('side_fin', box(L - 30, H * 0.8, 5), p.finish, [M(0, yc, W / 2 + 2.5), M(0, yc, -W / 2 - 2.5)]));
  } else {
    const n = Math.round((L - 30) / 14);
    parts.push(part('groove', box(4, 2, W - 30), 'anodized_black', Array.from({ length: n }, (_, i) => M(-L / 2 + 15 + (i * (L - 30)) / (n - 1), foot + H + 1, 0))));
    parts.push(part('top_inlay', at(box(L * 0.4, 1.5, W * 0.35), 0, foot + H + 2.2, 0), 'abs_grey'));
  }
  const capT = 7;
  const endCap = box(capT, H + 6, W + (p.legacyAB ? 14 : 6));
  parts.push(part('end_plate', endCap, p.legacyAB ? 'chrome' : 'abs_black', [M(-L / 2 - capT / 2, yc, 0), M(L / 2 + capT / 2, yc, 0)]));
  parts.push(part('foot', cylY(9, foot, seg(16, detail)), 'rubber', [-1, 1].flatMap((sx) => [-1, 1].map((sz) => M(sx * (L / 2 - 20), foot / 2, sz * (W / 2 - 20))))));
  parts.push(part('status_led', at(box(10, 3, 3), L * 0.3, foot + H + 1, -W / 2 + 12), 'led_blue'));
  // power end (−X): +12V, GND, REM
  const px = -L / 2 - capT;
  const powerZ = [-W * 0.28, -W * 0.08, W * 0.12];
  parts.push(part('power_terminal', cylX(7, 10, seg(16, detail)), 'brass_gold', powerZ.map((z) => M(px - 5, yc, z))));
  // signal end (+X): RCA inputs (top row) and speaker terminals (bottom row)
  const sxp = L / 2 + capT;
  const rcaCount = p.channels === 1 ? 2 : p.channels === 5 ? 4 : p.channels;
  const rcaZ = Array.from({ length: rcaCount }, (_, i) => -W / 2 + 25 + (i * (W - 50)) / Math.max(rcaCount - 1, 1));
  parts.push(part('rca_jack', cylX(4.5, 9, seg(14, detail)), 'brass_gold', rcaZ.map((z) => M(sxp + 4.5, yc + H * 0.22, z))));
  parts.push(part('rca_collar', cylX(6, 3, seg(14, detail)), 'abs_black', rcaZ.map((z) => M(sxp + 1.5, yc + H * 0.22, z))));
  const spkPairs = p.channels;
  const spkZ = Array.from({ length: spkPairs * 2 }, (_, i) => -W / 2 + 18 + (i * (W - 36)) / Math.max(spkPairs * 2 - 1, 1));
  parts.push(part('speaker_terminal', box(8, 9, 8), 'brass_gold', spkZ.map((z) => M(sxp + 4, yc - H * 0.2, z))));
  const ch = (i: number) => (p.channels === 1 ? 'SUB' : p.channels === 5 && i === 4 ? 'SUB' : `CH${i + 1}`);
  return {
    parts,
    anchors: [
      anchor('batt_pos', 'batt_pos', [px - 10, yc, powerZ[0]!], [-1, 0, 0]),
      anchor('ground', 'ground', [px - 10, yc, powerZ[1]!], [-1, 0, 0]),
      anchor('remote_in', 'remote_in', [px - 10, yc, powerZ[2]!], [-1, 0, 0]),
      ...rcaZ.map((z, i) => anchor(`rca_in_${p.channels === 1 ? (i ? 'R' : 'L') : `CH${i + 1}`}`, 'rca_in', [sxp + 9, yc + H * 0.22, z], [1, 0, 0], 1, { channel: p.channels === 1 ? (i ? 'R' : 'L') : `CH${i + 1}` })),
      ...Array.from({ length: spkPairs }, (_, i) => [
        anchor(`speaker_pos_${ch(i)}`, 'speaker_pos', [sxp + 8, yc - H * 0.2, spkZ[i * 2]!], [1, 0, 0], 2, { channel: ch(i) }),
        anchor(`speaker_neg_${ch(i)}`, 'speaker_neg', [sxp + 8, yc - H * 0.2, spkZ[i * 2 + 1]!], [1, 0, 0], 2, { channel: ch(i) }),
      ]).flat(),
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sz, j) => anchor(`mount_0${(sx > 0 ? 2 : 0) + j + 1}`, 'mount', [sx * (L / 2 - 20), 0, sz * (W / 2 - 20)], [0, -1, 0]))),
    ],
    origin: 'Mounting-foot plane (y = 0), centred on the heatsink footprint; power end −X, signal end +X.',
    extras: { channels: p.channels, style_era: p.era, topology_hint: p.legacyAB ? 'Class AB (legacy styling)' : 'Class D (modern styling)', vent_clearance: 'record from manual' },
  };
}

// ---------------------------------------------------------------------------
// Processors / signal / wireless boxes
// ---------------------------------------------------------------------------
export type ProcKind = 'dsp' | 'graphic_eq' | 'loc' | 'bt_receiver';

export function buildProcessor(kind: ProcKind, detail = 1): BuiltAsset {
  const dims = { dsp: [180, 35, 130], graphic_eq: [180, 25, 120], loc: [70, 25, 50], bt_receiver: [70, 22, 50] }[kind] as Vec3;
  const [L, H, W] = dims;
  const yc = H / 2;
  const parts: Part[] = [part('case', at(box(L, H, W), 0, yc, 0), kind === 'dsp' ? 'anodized_gunmetal' : 'abs_black')];
  const anchors: AnchorSpec[] = [];
  const s = seg(12, detail);
  const jackRow = (name: string, key: 'rca_in' | 'rca_out', n: number, x: number, nx: number, labels: string[]) => {
    const zs = Array.from({ length: n }, (_, i) => -W / 2 + 12 + (i * (W - 24)) / Math.max(n - 1, 1));
    parts.push(part(`${name}_jack`, cylX(3.8, 7, s), 'brass_gold', zs.map((z) => M(x + nx * 3.5, yc, z))));
    zs.forEach((z, i) => anchors.push(anchor(`${name}_${labels[i]}`, key, [x + nx * 7, yc, z], [nx, 0, 0], 1, { channel: labels[i] })));
  };
  const powerPlug = (x: number, nx: number, withRemote: boolean, key: 'batt_pos' | 'power_in' = 'power_in') => {
    parts.push(part('power_plug', at(box(8, 12, withRemote ? 26 : 18), x + nx * 4, yc, -W / 2 + 18), 'abs_grey'));
    anchors.push(anchor('power_in', key, [x + nx * 8, yc, -W / 2 + 10], [nx, 0, 0]));
    anchors.push(anchor('ground', 'ground', [x + nx * 8, yc, -W / 2 + 18], [nx, 0, 0]));
    if (withRemote) anchors.push(anchor('remote_in', 'remote_in', [x + nx * 8, yc, -W / 2 + 26], [nx, 0, 0]));
  };
  if (kind === 'dsp') {
    jackRow('rca_in', 'rca_in', 6, -L / 2, -1, ['CH1', 'CH2', 'CH3', 'CH4', 'CH5', 'CH6']);
    jackRow('rca_out', 'rca_out', 8, L / 2, 1, ['CH1', 'CH2', 'CH3', 'CH4', 'CH5', 'CH6', 'CH7', 'CH8']);
    powerPlug(-L / 2, -1, true);
    parts.push(part('usb_port', at(box(4, 6, 12), L / 2 + 2, yc + 10, W / 2 - 14), 'steel_zinc'));
    parts.push(part('optical_port', at(box(4, 8, 9), L / 2 + 2, yc - 10, W / 2 - 14), 'abs_black'));
    anchors.push(anchor('usb', 'usb', [L / 2 + 4, yc + 10, W / 2 - 14], [1, 0, 0]));
    anchors.push(anchor('optical_in', 'optical_in', [L / 2 + 4, yc - 10, W / 2 - 14], [1, 0, 0]));
    parts.push(part('status_led', at(box(8, 2, 2), 0, H + 0.5, -W / 2 + 10), 'led_blue'));
  } else if (kind === 'graphic_eq') {
    parts.push(part('faceplate', at(box(L + 8, H + 8, 6), 0, yc, -W / 2 - 3), 'abs_grey'));
    parts.push(part('fader_slot', box(3, H * 0.75, 1), 'abs_black', Array.from({ length: 7 }, (_, i) => M(-L / 2 + 30 + i * 18, yc, -W / 2 - 6.5))));
    parts.push(part('fader_knob', box(8, 4, 5), 'abs_black', Array.from({ length: 7 }, (_, i) => M(-L / 2 + 30 + i * 18, yc + Math.sin(i * 1.3) * H * 0.25, -W / 2 - 8))));
    parts.push(part('level_knob', cylZ(9, 8, seg(20, detail)), 'chrome', [M(L / 2 - 20, yc, -W / 2 - 10)]));
    // I/O sits on the rear face (+Z) behind the faceplate.
    const rz = W / 2;
    const rear = (name: string, key: 'rca_in' | 'rca_out', xs: number[], labels: string[]) => {
      parts.push(part(`${name}_jack`, cylZ(3.8, 7, s), 'brass_gold', xs.map((x) => M(x, yc, rz + 3.5))));
      xs.forEach((x, i) => anchors.push(anchor(`${name}_${labels[i]}`, key, [x, yc, rz + 7], [0, 0, 1], 1, { channel: labels[i] })));
    };
    rear('rca_in', 'rca_in', [-60, -48], ['L', 'R']);
    rear('rca_out', 'rca_out', [-20, -8, 8, 20, 36, 48], ['FL', 'FR', 'RL', 'RR', 'SUB_L', 'SUB_R']);
    parts.push(part('power_plug', at(box(24, 12, 8), 66, yc, rz + 4), 'abs_grey'));
    anchors.push(anchor('power_in', 'power_in', [58, yc, rz + 8], [0, 0, 1]), anchor('ground', 'ground', [66, yc, rz + 8], [0, 0, 1]), anchor('remote_in', 'remote_in', [74, yc, rz + 8], [0, 0, 1]));
  } else if (kind === 'loc') {
    parts.push(part('screw_terminal', box(6, 8, 6), 'tin_plated', [-15, -5, 5, 15].map((z) => M(-L / 2 - 3, yc, z))));
    ['L_pos', 'L_neg', 'R_pos', 'R_neg'].forEach((n, i) => anchors.push(anchor(`speaker_in_${n}`, n.endsWith('pos') ? 'speaker_in_pos' : 'speaker_in_neg', [-L / 2 - 6, yc, [-15, -5, 5, 15][i]!], [-1, 0, 0], 1, { channel: n[0] })));
    jackRow('rca_out', 'rca_out', 2, L / 2, 1, ['L', 'R']);
    parts.push(part('ground_lead', at(cylX(1.5, 20, s), L / 2 + 10, yc - 8, 0), 'jacket_black'));
    anchors.push(anchor('ground', 'ground', [L / 2 + 20, yc - 8, 0], [1, 0, 0]));
    parts.push(part('gain_pot', cylY(4, 3, s), 'abs_grey', [M(-10, H + 1.5, 0), M(10, H + 1.5, 0)]));
  } else {
    jackRow('rca_out', 'rca_out', 2, L / 2, 1, ['L', 'R']);
    powerPlug(-L / 2, -1, false);
    parts.push(part('antenna_stub', at(cylY(3, 22, s), -L / 2 + 10, H + 11, W / 2 - 10), 'abs_black'));
    parts.push(part('pair_led', at(box(4, 1.5, 4), 0, H + 0.75, 0), 'led_blue'));
    anchors.push(anchor('bt_rx', 'bt_rx', [-L / 2 + 10, H + 22, W / 2 - 10], [0, 1, 0], 1));
  }
  anchors.push(anchor('mount_01', 'mount', [-L / 2 + 8, 0, 0], [0, -1, 0]), anchor('mount_02', 'mount', [L / 2 - 8, 0, 0], [0, -1, 0]));
  return { parts, anchors, origin: 'Base mounting plane (y = 0), centred on the case footprint.', extras: { processor_kind: kind, io_counts: 'illustrative' } };
}

// ---------------------------------------------------------------------------
// Head units (DIN radios)
// ---------------------------------------------------------------------------
export interface RadioParams { din: 1 | 2; style: 'cassette' | 'cd_bt' | 'touch_wireless'; era: StyleEra }

/** Catalog Radio_Types nominal opening (180 × 50 mm per DIN) — a nominal class, not a chassis measurement. */
export const DIN_NOMINAL_MM = { width: 180, heightPerDin: 50 } as const;

export function buildRadio(p: RadioParams, detail = 1): BuiltAsset {
  const w = DIN_NOMINAL_MM.width - 2, h = DIN_NOMINAL_MM.heightPerDin * p.din - 2;
  const depth = p.din === 1 ? 155 : 160; // illustrative
  const fd = p.style === 'cassette' ? 16 : p.style === 'cd_bt' ? 14 : 8;
  const s = seg(24, detail);
  const parts: Part[] = [
    part('chassis', at(box(w, h, depth), 0, 0, depth / 2), 'steel_zinc'),
    part('faceplate', at(box(w + 10, h + 8, fd), 0, 0, -fd / 2), p.style === 'touch_wireless' ? 'abs_black' : 'abs_grey'),
  ];
  const fz = -fd;
  if (p.style === 'cassette') {
    parts.push(part('cassette_door', at(box(w * 0.42, h * 0.55, 2), -w * 0.05, h * 0.05, fz - 1), 'clear_poly'));
    parts.push(part('lcd', at(box(w * 0.3, h * 0.22, 1.5), w * 0.28, h * 0.2, fz - 0.8), 'lcd_amber'));
    parts.push(part('knob', cylZ(8, 10, s), 'chrome', [M(-w * 0.4, 0, fz - 5), M(w * 0.42, -h * 0.15, fz - 5)]));
    parts.push(part('preset_button', box(10, 6, 3), 'abs_black', Array.from({ length: 6 }, (_, i) => M(w * 0.1 + i * 12, -h * 0.3, fz - 1.5))));
  } else if (p.style === 'cd_bt') {
    parts.push(part('lcd', at(box(w * 0.5, h * 0.32, 1.5), w * 0.08, h * 0.12, fz - 0.8), 'led_blue'));
    parts.push(part('cd_slot', at(box(w * 0.55, 1.5, 2), w * 0.08, h * 0.38, fz - 1), 'abs_black'));
    parts.push(part('volume_knob', cylZ(13, 8, s), 'anodized_black', [M(-w * 0.36, 0, fz - 4)]));
    parts.push(part('button', box(11, 6, 2.5), 'abs_black', Array.from({ length: 6 }, (_, i) => M(-w * 0.12 + i * 14, -h * 0.32, fz - 1.3))));
  } else {
    parts.push(part('touchscreen', at(box(w * 0.86, h * 0.86, 1.2), w * 0.05, 0, fz - 0.6), 'glass_screen'));
    parts.push(part('side_key', box(5, 8, 2), 'abs_black', Array.from({ length: 5 }, (_, i) => M(-w / 2 - 1, h * 0.32 - i * (h * 0.16), fz - 1))));
  }
  const rz = depth;
  parts.push(part('harness_socket', at(box(42, 16, 8), -w * 0.25, -h * 0.15, rz + 4), 'abs_black'));
  parts.push(part('antenna_socket', at(cylZ(4.5, 14, s), w * 0.38, 0, rz + 7), 'steel_zinc'));
  parts.push(part('cage_tab', box(2, 10, 20), 'steel_zinc', [M(-w / 2 - 1, 0, 40), M(w / 2 + 1, 0, 40)]));
  const anchors: AnchorSpec[] = [
    anchor('batt_pos', 'batt_pos', [-w * 0.25 - 15, -h * 0.15, rz + 8], [0, 0, 1]),
    anchor('ground', 'ground', [-w * 0.25 - 9, -h * 0.15, rz + 8], [0, 0, 1]),
    anchor('remote_out', 'remote_out', [-w * 0.25 - 3, -h * 0.15, rz + 8], [0, 0, 1], 3),
    ...['FL', 'FR', 'RL', 'RR'].flatMap((c, i) => [
      anchor(`speaker_pos_${c}`, 'speaker_pos', [-w * 0.25 + 3 + i * 4, -h * 0.15 + 4, rz + 8], [0, 0, 1], 1, { channel: c }),
      anchor(`speaker_neg_${c}`, 'speaker_neg', [-w * 0.25 + 3 + i * 4, -h * 0.15 - 4, rz + 8], [0, 0, 1], 1, { channel: c }),
    ]),
    anchor('antenna', 'antenna', [w * 0.38, 0, rz + 14], [0, 0, 1]),
    anchor('mount_01', 'mount', [-w / 2 - 2, 0, 40], [-1, 0, 0]), anchor('mount_02', 'mount', [w / 2 + 2, 0, 40], [1, 0, 0]),
  ];
  const rcaPairs = p.style === 'cassette' ? ['F'] : ['F', 'R', 'SUB'];
  const jackXs: number[] = [];
  rcaPairs.forEach((c, i) => (['L', 'R'] as const).forEach((lr, j) => {
    const x = w * 0.05 + i * 22 + j * 9;
    jackXs.push(x);
    anchors.push(anchor(`rca_out_${c}_${lr}`, 'rca_out', [x, h * 0.25, rz + 8], [0, 0, 1], 1, { channel: `${c}_${lr}` }));
  }));
  parts.push(part('rca_jack', cylZ(3.8, 7, s), 'brass_gold', jackXs.map((x) => M(x, h * 0.25, rz + 3.5))));
  if (p.style !== 'cassette') {
    parts.push(part('usb_pigtail', at(cylZ(2.5, 40, s), w * 0.2, -h * 0.3, rz + 20), 'jacket_black'));
    anchors.push(anchor('usb', 'usb', [w * 0.2, -h * 0.3, rz + 40], [0, 0, 1]));
    anchors.push(anchor('bt_rx', 'bt_rx', [0, h / 2, depth / 2], [0, 1, 0]));
  }
  return {
    parts, anchors,
    origin: 'Dash-opening plane (front face of the chassis = rear of the faceplate), centred on the opening; chassis extends +Z into the dash.',
    extras: { din: p.din, style_era: p.era, opening_nominal_mm: [DIN_NOMINAL_MM.width, DIN_NOMINAL_MM.heightPerDin * p.din], chassis_depth: 'illustrative' },
  };
}

// ---------------------------------------------------------------------------
// Batteries, capacitor module, alternator
// ---------------------------------------------------------------------------
export function buildBattery(kind: 'agm' | 'lithium', detail = 1): BuiltAsset {
  const s = seg(20, detail);
  const [L, H, W] = kind === 'agm' ? [260, 190, 175] : [300, 200, 170];
  const parts: Part[] = [part('case', at(box(L, H, W), 0, H / 2, 0), kind === 'agm' ? 'battery_case' : 'aluminum_case')];
  const px = L / 2 - 40, pz = -W / 2 + 35;
  if (kind === 'agm') {
    parts.push(part('lid', at(box(L - 6, 10, W - 6), 0, H + 5, 0), 'battery_case'));
    parts.push(part('label_band', at(box(L + 1, 50, W + 1), 0, H * 0.62, 0), 'battery_cover'));
    parts.push(part('post', cylY(9, 18, s), 'tin_plated', [M(-px, H + 19, pz), M(px, H + 19, pz)]));
    parts.push(part('post_cap_pos', at(cylY(10, 3, s), px, H + 11.5, pz), 'rca_red'));
    parts.push(part('handle', new TorusGeometry(40, 4, 8, seg(24, detail), PI), 'abs_black', [M(0, H + 10, 20)]));
  } else {
    parts.push(part('cell_rib', box(4, H - 20, 2), 'aluminum_case', Array.from({ length: 8 }, (_, i) => M(-L / 2 + 30 + i * 34, H / 2, -W / 2 - 1))));
    parts.push(part('top_plate', at(box(L - 10, 8, W - 10), 0, H + 4, 0), 'abs_black'));
    parts.push(part('stud', cylY(4, 18, s), 'brass_gold', [M(-px, H + 17, pz), M(px, H + 17, pz)]));
    parts.push(part('stud_base', cylY(12, 6, s), 'copper', [M(-px, H + 11, pz), M(px, H + 11, pz)]));
    parts.push(part('voltage_display', at(box(50, 18, 2), 0, H * 0.75, -W / 2 - 1), 'led_blue'));
  }
  const top = H + (kind === 'agm' ? 28 : 26);
  return {
    parts,
    anchors: [anchor('positive', 'batt_pos', [px, top, pz], [0, 1, 0], 4), anchor('negative', 'ground', [-px, top, pz], [0, 1, 0], 4),
      anchor('mount_01', 'mount', [0, 0, -W / 2], [0, -1, 0]), anchor('mount_02', 'mount', [0, 0, W / 2], [0, -1, 0])],
    origin: 'Base of the case (tray plane), centred on the footprint.',
    extras: { chemistry_hint: kind === 'agm' ? 'AGM' : 'Lithium (chemistry and BMS are SKU-specific)', case_dims: 'illustrative, not a BCI group size' },
  };
}

export function buildCapModule(detail = 1): BuiltAsset {
  const s = seg(24, detail);
  const n = 6, r = 30, hgt = 120;
  return {
    parts: [part('cell', cylY(r, hgt, s), 'anodized_gunmetal', Array.from({ length: n }, (_, i) => M(-((n - 1) * 31) + i * 62, 8 + hgt / 2, 0))),
      part('balance_board', at(box(n * 62 + 10, 3, 70), 0, 8 + hgt + 2, 0), 'abs_black'),
      part('end_frame', box(10, hgt + 16, 80), 'abs_black', [M(-(n * 31) - 5, (hgt + 16) / 2, 0), M(n * 31 + 5, (hgt + 16) / 2, 0)]),
      part('terminal', cylX(6, 14, s), 'brass_gold', [M(-(n * 31) - 17, 40, 0), M(n * 31 + 17, 40, 0)]),
      part('display', at(box(40, 14, 2), 0, 8 + hgt + 10, 0).rotateX(-PI / 2), 'led_blue')],
    anchors: [anchor('positive', 'batt_pos', [n * 31 + 24, 40, 0], [1, 0, 0], 2), anchor('negative', 'ground', [-(n * 31) - 24, 40, 0], [-1, 0, 0], 2),
      anchor('mount_01', 'mount', [-(n * 31), 0, 0], [0, -1, 0]), anchor('mount_02', 'mount', [n * 31, 0, 0], [0, -1, 0])],
    origin: 'Base of the end frames (mount plane), centred.',
    extras: { cells: n, note: 'Generic supercapacitor module; capacitance and voltage are SKU-specific.' },
  };
}

export function buildAlternator(detail = 1): BuiltAsset {
  const s = seg(40, detail);
  const R = 75, L = 110;
  return {
    parts: [part('housing', at(cylZ(R, L, s), 0, 0, L / 2), 'cast_alloy'),
      part('rib', box(3, 10, L - 10), 'cast_alloy', Array.from({ length: 12 }, (_, i) => { const a = (i * 2 * PI) / 12; return M(Math.cos(a) * (R + 3), Math.sin(a) * (R + 3), L / 2, 0, 0, a); })),
      part('fan', at(cylZ(R * 0.85, 14, 12), 0, 0, -7), 'steel_dark'),
      part('pulley', at(cylZ(30, 22, s), 0, 0, -26), 'steel_zinc'),
      part('rear_cover', at(cylZ(R * 0.9, 12, s), 0, 0, L + 6), 'abs_black'),
      part('b_plus_stud', at(cylZ(5, 18, 12), R * 0.45, R * 0.3, L + 21), 'brass_gold'),
      part('mount_ear', cylX(9, 26, 16), 'cast_alloy', [M(0, R + 8, L * 0.25), M(0, -R - 8, L * 0.75)])],
    anchors: [anchor('b_plus', 'power_out', [R * 0.45, R * 0.3, L + 30], [0, 0, 1], 2), anchor('case_ground', 'ground', [0, -R, L / 2], [0, -1, 0], 2),
      anchor('mount_01', 'mount', [0, R + 8, L * 0.25], [0, 1, 0]), anchor('mount_02', 'mount', [0, -R - 8, L * 0.75], [0, -1, 0])],
    origin: 'Front face of the housing on the rotor axis; pulley −Z, rear cover +Z.',
    extras: { note: 'Generic high-output alternator; case size, mount spacing and output are vehicle/SKU-specific.' },
  };
}

// ---------------------------------------------------------------------------
// Protection and distribution
// ---------------------------------------------------------------------------
export type FuseKind = 'anl' | 'manl' | 'agu' | 'midi' | 'mega' | 'class_t' | 'inline_maxi';

export function buildFuseHolder(kind: FuseKind, detail = 1): BuiltAsset {
  const s = seg(16, detail);
  const parts: Part[] = [];
  const inline = kind === 'agu' || kind === 'inline_maxi';
  if (inline) {
    const L = kind === 'agu' ? 70 : 90, r = kind === 'agu' ? 9 : 13;
    parts.push(part('body', at(cylX(r, L, s), 0, r, 0), 'abs_black'));
    parts.push(part('window', at(box(L * 0.5, 2, r), 0, 2 * r, 0), 'clear_poly'));
    parts.push(part('fuse', kind === 'agu' ? at(cylX(r * 0.55, L * 0.55, s), 0, r, 0) : at(box(L * 0.4, r, 6), 0, r, 0), kind === 'agu' ? 'clear_poly' : 'rca_red'));
    parts.push(part('fuse_cap', cylX(r * 0.6, 6, s), 'tin_plated', [M(-L * 0.25, r, 0), M(L * 0.25, r, 0)]));
    parts.push(part('wire_barrel', cylX(r * 0.6, 10, s), 'abs_black', [M(-L / 2 - 5, r, 0), M(L / 2 + 5, r, 0)]));
    return {
      parts,
      anchors: [anchor('power_in', 'power_in', [-L / 2 - 10, r, 0], [-1, 0, 0]), anchor('power_out', 'power_out', [L / 2 + 10, r, 0], [1, 0, 0])],
      origin: 'Underside of the holder body (y = 0), centred; wire enters −X, leaves +X.',
      extras: { fuse_family: kind.toUpperCase(), rating: 'not inferred; select from verified load and wire data' },
    };
  }
  const dim = { anl: [95, 42, 33], manl: [62, 30, 22], midi: [44, 22, 16], mega: [105, 46, 38], class_t: [120, 50, 50] }[kind];
  const [L, W, sp] = dim as Vec3;
  parts.push(part('base', at(box(L, 14, W), 0, 7, 0), 'abs_black'));
  parts.push(part('stud', cylY(kind === 'midi' ? 3 : 4, 20, s), 'tin_plated', [M(-sp, 24, 0), M(sp, 24, 0)]));
  if (kind === 'class_t') {
    parts.push(part('fuse_body', at(cylX(11, 60, s), 0, 30, 0), 'ceramic'));
    parts.push(part('fuse_blade', box(18, 2, 14), 'tin_plated', [M(-sp + 2, 20, 0), M(sp - 2, 20, 0)]));
  } else if (kind === 'mega' || kind === 'midi') {
    parts.push(part('fuse_body', at(box(sp * 1.2, 10, W * 0.5), 0, 19, 0), kind === 'mega' ? 'ceramic' : 'rca_red'));
    parts.push(part('fuse_tab', box(sp * 0.5, 1.5, W * 0.4), 'tin_plated', [M(-sp, 15, 0), M(sp, 15, 0)]));
  } else {
    parts.push(part('fuse_strip', at(box(sp * 2 + 14, 1.5, W * 0.5), 0, 15, 0), 'fuse_element'));
    parts.push(part('fuse_window', at(box(sp * 0.6, 4, W * 0.4), 0, 17, 0), 'clear_poly'));
  }
  parts.push(part('cover', at(box(L, kind === 'class_t' ? 36 : 22, W), 0, 14 + (kind === 'class_t' ? 18 : 11), 0), 'clear_poly'));
  const top = 34;
  return {
    parts,
    anchors: [anchor('power_in', 'power_in', [-sp, top, 0], [0, 1, 0], 2), anchor('power_out', 'power_out', [sp, top, 0], [0, 1, 0], 2),
      anchor('mount_01', 'mount', [-L / 2 + 8, 0, 0], [0, -1, 0]), anchor('mount_02', 'mount', [L / 2 - 8, 0, 0], [0, -1, 0])],
    origin: 'Base plate underside (panel-mount plane), centred; input stud −X, output stud +X.',
    extras: { fuse_family: kind === 'class_t' ? 'Class T' : kind.toUpperCase(), rating: 'not inferred; select from verified load and wire data' },
  };
}

export function buildDistribution(kind: 'block' | 'fused_block' | 'bus_bar', outputs = 4, detail = 1): BuiltAsset {
  const s = seg(16, detail);
  const parts: Part[] = [];
  const anchors: AnchorSpec[] = [];
  if (kind === 'bus_bar') {
    const L = 150;
    parts.push(part('bar', at(box(L, 6, 25), 0, 22, 0), 'tin_plated'));
    parts.push(part('insulator', cylY(8, 19, s), 'abs_black', [M(-L / 2 + 10, 9.5, 0), M(L / 2 - 10, 9.5, 0)]));
    const xs = Array.from({ length: outputs + 1 }, (_, i) => -L / 2 + 25 + (i * (L - 50)) / outputs);
    parts.push(part('stud', cylY(3, 14, s), 'tin_plated', xs.map((x) => M(x, 32, 0))));
    xs.forEach((x, i) => anchors.push(anchor(i === 0 ? 'power_in' : `power_out_${i}`, i === 0 ? 'power_in' : 'power_out', [x, 39, 0], [0, 1, 0], 2)));
    anchors.push(anchor('mount_01', 'mount', [-L / 2 + 10, 0, 0], [0, -1, 0]), anchor('mount_02', 'mount', [L / 2 - 10, 0, 0], [0, -1, 0]));
    return { parts, anchors, origin: 'Underside of the insulating standoffs (mount plane), centred.', extras: { studs: outputs + 1 } };
  }
  const fused = kind === 'fused_block';
  const L = fused ? 120 : 64, H = 30, W = fused ? 60 : 46;
  parts.push(part('body', at(box(L, H, W), 0, H / 2, 0), fused ? 'abs_black' : 'anodized_gunmetal'));
  parts.push(part('input_bore', cylX(7, 3, s), 'brass_gold', [M(-L / 2 - 1.5, H / 2, 0)]));
  const zs = Array.from({ length: outputs }, (_, i) => -W / 2 + 8 + (i * (W - 16)) / Math.max(outputs - 1, 1));
  parts.push(part('output_bore', cylX(4, 3, s), 'brass_gold', zs.map((z) => M(L / 2 + 1.5, H / 2, z))));
  parts.push(part('set_screw', cylY(3, 3, s), 'steel_zinc', [M(-L / 2 + 10, H + 1.5, 0), ...zs.map((z) => M(L / 2 - 8, H + 1.5, z))]));
  if (fused) {
    parts.push(part('fuse', box(20, 4, 8), 'rca_red', zs.map((z) => M(10, H + 2, z))));
    parts.push(part('cover', at(box(L - 4, 14, W - 4), 0, H + 7, 0), 'clear_poly'));
  }
  anchors.push(anchor('power_in', 'power_in', [-L / 2 - 4, H / 2, 0], [-1, 0, 0]));
  zs.forEach((z, i) => anchors.push(anchor(`power_out_${i + 1}`, 'power_out', [L / 2 + 4, H / 2, z], [1, 0, 0])));
  anchors.push(anchor('mount_01', 'mount', [-L / 2 + 6, 0, 0], [0, -1, 0]), anchor('mount_02', 'mount', [L / 2 - 6, 0, 0], [0, -1, 0]));
  return { parts, anchors, origin: 'Base mounting plane (y = 0), centred; input −X, outputs +X.', extras: { inputs: 1, outputs, fused } };
}

// ---------------------------------------------------------------------------
// Cables (sample runs; the runtime renders live splines from the same profile)
// ---------------------------------------------------------------------------
export type CableKind = 'power_awg' | 'rca_pair' | 'speaker_pair' | 'remote' | 'aux35_to_rca' | 'toslink' | 'usb';
/** Sample runs are looped into a U so both terminations sit side by side, facing −X. */
export const LOOP_SPACING_MM = 150;
export const LOOP_REACH_MM = 230;

function run(points: Vec3[], r: number, detail: number): BufferGeometry {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  return new TubeGeometry(curve, seg(64, detail), r, seg(12, detail), false);
}
/** U-loop from end A (x=0, z=o) out to +X and back to end B (x=0, z=S−o). */
const loop = (o = 0, S = LOOP_SPACING_MM, reach = LOOP_REACH_MM): Vec3[] => [
  [0, 0, o], [reach * 0.55, -8, o], [reach + o * 0.6, -14, S / 2], [reach * 0.55, -8, S - o], [0, 0, S - o],
];
export const loopLengthMm = (o = 0) => {
  const c = new CatmullRomCurve3(loop(o).map((p) => new Vector3(...p)));
  return c.getLength();
};

export function buildCable(kind: CableKind, awg = 4, detail = 1): BuiltAsset {
  const S = LOOP_SPACING_MM;
  const s = seg(14, detail);
  const parts: Part[] = [];
  const anchors: AnchorSpec[] = [];
  const end = (name: string, key: 'end_a' | 'end_b', pos: Vec3, carries: CableCarry, extra: Partial<AnchorSpec> = {}) =>
    anchors.push(anchor(name, key, pos, [-1, 0, 0], 1, { carries, ...extra }));
  /** Place a connector part at both ends (−X side), at the given z positions. */
  const atEnds = (zs: number[], x: number) => zs.map((z) => M(x, 0, z));
  let extras: Record<string, unknown> = { sample_run_mm: +loopLengthMm().toFixed(0) };
  if (kind === 'power_awg') {
    const od = illustrativeJacketOdMm(awg);
    const bare = awgBareDiameterMm(awg);
    parts.push(part('jacket', run(loop(), od / 2, detail), awg <= 4 ? 'jacket_red' : 'jacket_black'));
    const ringC = 14 + bare / 2 + 3;
    parts.push(part('lug_barrel', cylX(bare / 2 + 1.2, 14, s), 'copper', atEnds([0, S], -7)));
    parts.push(part('lug_ring', new TorusGeometry(bare / 2 + 3, 1.5, 8, s).rotateX(PI / 2), 'copper', atEnds([0, S], -ringC)));
    parts.push(part('heat_shrink', cylX(od / 2 + 0.6, 12, s), 'jacket_black', atEnds([0, S], 4)));
    end('end_a', 'end_a', [-ringC, 0, 0], 'power');
    end('end_b', 'end_b', [-ringC, 0, S], 'power');
    extras = { ...extras, awg: awgLabel(awg), bare_equiv_diameter_mm: +bare.toFixed(3), jacket_od_mm: null, preview_jacket_od_mm: od, conductor_material: 'OFC or CCA (set per SKU)', ampacity: 'not inferred from gauge' };
  } else if (kind === 'rca_pair' || kind === 'speaker_pair') {
    const rca = kind === 'rca_pair';
    const r = rca ? 3 : 1.6;
    const off = rca ? 3.5 : 1.7;
    // conductor "L/neg" starts at z=−off and ends at z=S+off; "R/pos" the reverse
    parts.push(part('jacket_l', run(loop(-off), r, detail), rca ? 'jacket_blue' : 'jacket_clear'));
    parts.push(part('jacket_r', run(loop(off), r, detail), rca ? 'jacket_blue' : 'jacket_clear'));
    const za = [-off, off], zb = [S + off, S - off];
    if (rca) {
      parts.push(part('plug_body', cylX(5, 26, s), 'anodized_black', atEnds([...za, ...zb], -13)));
      parts.push(part('plug_collar_l', cylX(5.4, 4, s), 'rca_white', atEnds([za[0]!, zb[0]!], -22)));
      parts.push(part('plug_collar_r', cylX(5.4, 4, s), 'rca_red', atEnds([za[1]!, zb[1]!], -22)));
      parts.push(part('plug_pin', cylX(1.5, 10, s), 'brass_gold', atEnds([...za, ...zb], -31)));
      end('end_a_L', 'end_a', [-36, 0, za[0]!], 'rca', { channel: 'L' });
      end('end_a_R', 'end_a', [-36, 0, za[1]!], 'rca', { channel: 'R' });
      end('end_b_L', 'end_b', [-36, 0, zb[0]!], 'rca', { channel: 'L' });
      end('end_b_R', 'end_b', [-36, 0, zb[1]!], 'rca', { channel: 'R' });
      extras = { ...extras, channels: 2, shielding: 'set per SKU' };
    } else {
      parts.push(part('stripe', run(loop(off).map(([x, y, z]) => [x, y + r * 0.9, z] as Vec3), 0.4, detail), 'jacket_black'));
      parts.push(part('bare_end', cylX(0.9, 10, 8), 'tin_plated', atEnds([...za, ...zb], -5)));
      end('end_a_neg', 'end_a', [-10, 0, za[0]!], 'speaker', { conductorPolarity: 'negative' });
      end('end_a_pos', 'end_a', [-10, 0, za[1]!], 'speaker', { conductorPolarity: 'positive' });
      end('end_b_neg', 'end_b', [-10, 0, zb[0]!], 'speaker', { conductorPolarity: 'negative' });
      end('end_b_pos', 'end_b', [-10, 0, zb[1]!], 'speaker', { conductorPolarity: 'positive' });
      extras = { ...extras, conductors: 2, gauge: 'set per SKU', polarity_marking: 'striped conductor = positive (illustrative)' };
    }
  } else if (kind === 'remote') {
    parts.push(part('jacket', run(loop(), illustrativeJacketOdMm(16) / 2, detail), 'jacket_blue'));
    parts.push(part('ferrule', cylX(1.2, 10, 8), 'tin_plated', atEnds([0, S], -5)));
    end('end_a', 'end_a', [-10, 0, 0], 'remote');
    end('end_b', 'end_b', [-10, 0, S], 'remote');
    extras = { ...extras, gauge: 'set per SKU (drawn with the 16 AWG preview jacket)' };
  } else if (kind === 'aux35_to_rca') {
    // single lead from the TRS plug (end A) to a Y boot, then two RCA legs (end B)
    const yb: Vec3 = [LOOP_REACH_MM * 0.5, -10, S];
    parts.push(part('jacket_main', run([[0, 0, 0], [LOOP_REACH_MM * 0.6, -10, 0], [LOOP_REACH_MM, -14, S / 2], [LOOP_REACH_MM * 0.75, -12, S]], 2, detail), 'jacket_black'));
    parts.push(part('split_boot', at(cylX(4.5, 16, s), LOOP_REACH_MM * 0.66, -12, S), 'abs_black'));
    parts.push(part('jacket_leg_l', run([[LOOP_REACH_MM * 0.6, -12, S], [yb[0] * 0.6, -6, S - 6], [0, 0, S - 6]], 2, detail), 'jacket_black'));
    parts.push(part('jacket_leg_r', run([[LOOP_REACH_MM * 0.6, -12, S], [yb[0] * 0.6, -6, S + 6], [0, 0, S + 6]], 2, detail), 'jacket_black'));
    parts.push(part('trs_body', cylX(4.5, 22, s), 'anodized_black', [M(-11, 0, 0)]));
    parts.push(part('trs_pin', cylX(1.75, 15, s), 'brass_gold', [M(-29.5, 0, 0)]));
    parts.push(part('rca_plug', cylX(5, 26, s), 'anodized_black', atEnds([S - 6, S + 6], -13)));
    parts.push(part('rca_pin', cylX(1.5, 10, s), 'brass_gold', atEnds([S - 6, S + 6], -31)));
    end('end_a', 'end_a', [-37, 0, 0], 'aux35');
    end('end_b_L', 'end_b', [-36, 0, S - 6], 'rca', { channel: 'L' });
    end('end_b_R', 'end_b', [-36, 0, S + 6], 'rca', { channel: 'R' });
  } else if (kind === 'toslink') {
    parts.push(part('jacket', run(loop(), 2.1, detail), 'fiber_optic'));
    parts.push(part('plug', box(16, 7, 9), 'abs_black', atEnds([0, S], -8)));
    parts.push(part('ferrule', cylX(1.25, 6, 8), 'steel_zinc', atEnds([0, S], -19)));
    end('end_a', 'end_a', [-22, 0, 0], 'optical');
    end('end_b', 'end_b', [-22, 0, S], 'optical');
  } else {
    parts.push(part('jacket', run(loop(), 2.0, detail), 'jacket_black'));
    parts.push(part('usb_a', box(20, 6.5, 13), 'abs_black', [M(-10, 0, 0)]));
    parts.push(part('usb_a_shell', box(12, 4.5, 12), 'steel_zinc', [M(-26, 0, 0)]));
    parts.push(part('usb_c', box(18, 5, 10), 'abs_black', [M(-9, 0, S)]));
    parts.push(part('usb_c_shell', box(7, 2.6, 8.3), 'steel_zinc', [M(-21.5, 0, S)]));
    end('end_a', 'end_a', [-32, 0, 0], 'usb');
    end('end_b', 'end_b', [-25, 0, S], 'usb');
    extras = { ...extras, ends: 'USB-A to USB-C (illustrative)' };
  }
  return { parts, anchors, origin: 'Centre of the end A conductor exit; sample run loops out along +X and returns to end B at z = +150 mm. Runtime cables are live splines.', extras };
}

// ---------------------------------------------------------------------------
// Hardware: ring terminal, battery terminal (no assumed electrical ports)
// ---------------------------------------------------------------------------
export function buildRingTerminal(awg = 4, detail = 1): BuiltAsset {
  const bare = awgBareDiameterMm(awg);
  const s = seg(20, detail);
  return {
    parts: [part('barrel', at(cylX(bare / 2 + 1.4, 18, s), 9, 0, 0), 'copper'),
      part('tongue', at(box(10, 2, bare + 6), 22, 0, 0), 'copper'),
      part('ring', new TorusGeometry(bare / 2 + 4, 2.2, 8, s).rotateX(PI / 2).translate(27 + bare / 2 + 4, 0, 0), 'copper'),
      part('inspection_window', at(cylY(1.2, bare + 3, 8), 4, 0, 0), 'steel_dark')],
    anchors: [anchor('mount_01', 'mount', [27 + bare / 2 + 4, 0, 0], [0, -1, 0])],
    origin: 'Barrel entry (cable side), on the barrel axis; stud ring +X.',
    extras: { sized_for: awgLabel(awg), stud_size: 'set per SKU', electrical_ports: 'none assumed (hardware template)' },
  };
}

export function buildBatteryTerminal(detail = 1): BuiltAsset {
  const s = seg(24, detail);
  return {
    parts: [part('clamp', at(cylY(14, 20, s), 0, 10, 0), 'tin_plated'),
      part('clamp_bolt', at(cylZ(4, 40, 12), 0, 10, 0), 'steel_zinc'),
      part('output_block', at(box(50, 20, 26), 36, 10, 0), 'tin_plated'),
      part('set_screw', cylY(3.5, 4, 12), 'steel_dark', [M(24, 22, 0), M(36, 22, 0), M(48, 22, 0)]),
      part('boot', at(box(76, 26, 34), 22, 13, 0), 'clear_poly')],
    anchors: [anchor('mount_01', 'mount', [0, 0, 0], [0, -1, 0])],
    origin: 'Clamp seat on the battery post axis (post top plane).',
    extras: { post: 'SAE taper (illustrative)', electrical_ports: 'none assumed (hardware template)' },
  };
}

// ---------------------------------------------------------------------------
// Enclosures and racks
// ---------------------------------------------------------------------------
export function buildEnclosure(kind: 'sealed' | 'slot', detail = 1): BuiltAsset {
  const t = 19.05; // MDF nominal (AA-202 DEFAULT_MDF_MM)
  const [W, H, D] = kind === 'sealed' ? [420, 380, 330] : [600, 380, 400];
  const cutR = 140; // illustrative 12" cutout
  const cx = kind === 'sealed' ? 0 : 50;
  const slotW = 60;
  const baffle = plateWithHoles(W, H, t, [
    (p) => { p.absarc(cx, 0, cutR, 0, 2 * PI, true); },
    ...(kind === 'slot' ? [(p: Path) => { p.moveTo(-W / 2 + t, -H / 2 + t); p.lineTo(-W / 2 + t + slotW, -H / 2 + t); p.lineTo(-W / 2 + t + slotW, H / 2 - t); p.lineTo(-W / 2 + t, H / 2 - t); p.lineTo(-W / 2 + t, -H / 2 + t); }] : []),
  ], seg(48, detail)).translate(0, H / 2, 0);
  const parts: Part[] = [
    part('baffle', baffle, 'mdf'),
    part('side_panel', box(t, H, D - t), 'carpet_black', [M(-W / 2 + t / 2, H / 2, (D - t) / 2), M(W / 2 - t / 2, H / 2, (D - t) / 2)]),
    part('cap_panel', box(W - 2 * t, t, D - t), 'carpet_black', [M(0, t / 2, (D - t) / 2), M(0, H - t / 2, (D - t) / 2)]),
    part('back_panel', at(box(W - 2 * t, H - 2 * t, t), 0, H / 2, D - t / 2), 'carpet_black'),
    part('terminal_cup', at(box(70, 50, 12), W * 0.25, H * 0.35, D + 6), 'abs_black'),
    part('cup_terminal', cylZ(4, 10, 12), 'brass_gold', [M(W * 0.25 - 12, H * 0.35, D + 15), M(W * 0.25 + 12, H * 0.35, D + 15)]),
  ];
  if (kind === 'slot') parts.push(part('slot_wall', at(box(t, H - 2 * t, D - t - 120), -W / 2 + t + slotW + t / 2, H / 2, (D - t - 120) / 2 + 0), 'mdf'));
  return {
    parts,
    anchors: [anchor('driver_mount', 'mount', [cx, H / 2, -t], [0, 0, -1]),
      anchor('speaker_in_pos', 'speaker_in_pos', [W * 0.25 + 12, H * 0.35, D + 20], [0, 0, 1], 2),
      anchor('speaker_in_neg', 'speaker_in_neg', [W * 0.25 - 12, H * 0.35, D + 20], [0, 0, 1], 2),
      anchor('mount_01', 'mount', [-W / 2 + 30, 0, D / 2], [0, -1, 0]), anchor('mount_02', 'mount', [W / 2 - 30, 0, D / 2], [0, -1, 0])],
    origin: 'Floor plane under the box (y = 0), centred left-right; front face of the baffle at z = −MDF thickness.',
    extras: { alignment: kind === 'sealed' ? 'Sealed' : 'Slot port', mdf_mm: t, net_volume: 'not computed for previews; use the Enclosure designer with a verified driver (Q09)' },
  };
}

export function buildRack(detail = 1): BuiltAsset {
  const [W, T, D] = [900, 18, 600];
  return {
    parts: [part('board', at(box(W, T, D), 0, 25 + T / 2, 0), 'birch_ply'),
      part('standoff', cylY(10, 25, seg(16, detail)), 'steel_zinc', [-1, 0, 1].flatMap((x) => [-1, 1].map((z) => M(x * (W / 2 - 40), 12.5, z * (D / 2 - 40))))),
      part('cable_pass', box(120, 1, 22), 'abs_black', [M(-W / 2 + 120, 25 + T + 0.5, 0), M(W / 2 - 120, 25 + T + 0.5, 0)]),
      part('edge_trim', box(W + 4, T + 4, 4), 'anodized_black', [M(0, 25 + T / 2, -D / 2 - 2), M(0, 25 + T / 2, D / 2 + 2)])],
    anchors: [-1, 0, 1].flatMap((x, i) => [-1, 1].map((z, j) => anchor(`mount_0${i * 2 + j + 1}`, 'mount', [x * (W / 2 - 40), 0, z * (D / 2 - 40)], [0, -1, 0]))),
    origin: 'Vehicle floor plane under the standoffs (y = 0), centred.',
    extras: { material: 'birch ply (illustrative)', engineering_gate: 'cooling, isolation, fuse access and crash anchoring are verified per install' },
  };
}
