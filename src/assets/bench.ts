/**
 * Bench layout model: placement, rotation, snapping, cable routing and
 * undo/redo for the interactive wiring bench. Pure — the UI and saved
 * builds both drive it through `benchReducer`.
 *
 * Units: mm, vehicle/bench frame Y-up, front −Z. Rotation is about +Y.
 */
import type { BenchLink, Vec3 } from './ports';

export const GRID_MM = 10;
export const ROT_STEP_DEG = 15;
export const ANCHOR_SNAP_MM = 25;

export interface PlacedAsset { id: string; assetId: string; position: Vec3; rotationYDeg: number }
export interface CableRoute { linkIndex: number; points: Vec3[] }
export interface BenchState { nodes: PlacedAsset[]; links: BenchLink[]; routes: CableRoute[] }
export interface BenchHistory { past: BenchState[]; present: BenchState; future: BenchState[] }

export type BenchAction =
  | { type: 'place'; node: PlacedAsset }
  | { type: 'move'; id: string; position: Vec3 }
  | { type: 'rotate'; id: string; deltaDeg: number }
  | { type: 'remove'; id: string }
  | { type: 'link'; link: BenchLink }
  | { type: 'unlink'; index: number }
  | { type: 'route'; linkIndex: number; points: Vec3[] }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'load'; state: BenchState };

export const EMPTY_BENCH: BenchState = { nodes: [], links: [], routes: [] };
export const initialHistory = (state: BenchState = EMPTY_BENCH): BenchHistory => ({ past: [], present: state, future: [] });
const HISTORY_LIMIT = 100;

export const snapToGrid = (p: Vec3, grid = GRID_MM): Vec3 => p.map((v) => Math.round(v / grid) * grid) as Vec3;
export const snapRotation = (deg: number, step = ROT_STEP_DEG) => ((Math.round(deg / step) * step) % 360 + 360) % 360;

/** World position of an anchor on a placed asset (rotation about +Y, then translation). */
export function anchorWorld(node: PlacedAsset, local: Vec3): Vec3 {
  const r = (node.rotationYDeg * Math.PI) / 180;
  const c = Math.cos(r), s = Math.sin(r);
  return [node.position[0] + c * local[0] + s * local[2], node.position[1] + local[1], node.position[2] - s * local[0] + c * local[2]];
}

const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Nearest candidate within `radius`, else null. Candidates are world-space anchors. */
export function snapToAnchor<T extends { world: Vec3 }>(p: Vec3, candidates: T[], radius = ANCHOR_SNAP_MM): T | null {
  let best: T | null = null;
  let bd = radius;
  for (const c of candidates) { const d = dist(p, c.world); if (d <= bd) { bd = d; best = c; } }
  return best;
}

export const polylineLengthMm = (pts: Vec3[]) => pts.slice(1).reduce((s, p, i) => s + dist(p, pts[i]!), 0);

/**
 * Tightest bend in a routed polyline, estimated from each interior vertex's
 * circumscribed circle. Compared only against a *documented* minimum bend
 * radius; with no datasheet value the result is 'unknown', never a pass.
 */
export function bendCheck(pts: Vec3[], minBendRadiusMm: number | null): { tightestMm: number; status: 'ok' | 'too_tight' | 'unknown' } {
  let tight = Infinity;
  for (let i = 1; i < pts.length - 1; i++) {
    const a = dist(pts[i - 1]!, pts[i]!), b = dist(pts[i]!, pts[i + 1]!), c = dist(pts[i - 1]!, pts[i + 1]!);
    const s = (a + b + c) / 2;
    const area = Math.sqrt(Math.max(s * (s - a) * (s - b) * (s - c), 0));
    if (area > 1e-9) tight = Math.min(tight, (a * b * c) / (4 * area));
  }
  if (minBendRadiusMm === null) return { tightestMm: tight, status: 'unknown' };
  return { tightestMm: tight, status: tight >= minBendRadiusMm ? 'ok' : 'too_tight' };
}

function apply(s: BenchState, a: Exclude<BenchAction, { type: 'undo' | 'redo' }>): BenchState {
  switch (a.type) {
    case 'load': return a.state;
    case 'place':
      if (s.nodes.some((n) => n.id === a.node.id)) return s;
      return { ...s, nodes: [...s.nodes, { ...a.node, position: snapToGrid(a.node.position), rotationYDeg: snapRotation(a.node.rotationYDeg) }] };
    case 'move': return { ...s, nodes: s.nodes.map((n) => (n.id === a.id ? { ...n, position: snapToGrid(a.position) } : n)) };
    case 'rotate': return { ...s, nodes: s.nodes.map((n) => (n.id === a.id ? { ...n, rotationYDeg: snapRotation(n.rotationYDeg + a.deltaDeg) } : n)) };
    case 'remove': {
      const keep = s.links.map((l) => l.a.node !== a.id && l.b.node !== a.id);
      const remap = new Map<number, number>();
      let k = 0;
      keep.forEach((ok, i) => { if (ok) remap.set(i, k++); });
      return {
        nodes: s.nodes.filter((n) => n.id !== a.id),
        links: s.links.filter((_, i) => keep[i]),
        routes: s.routes.filter((r) => remap.has(r.linkIndex)).map((r) => ({ ...r, linkIndex: remap.get(r.linkIndex)! })),
      };
    }
    case 'link': {
      const same = (x: BenchLink) => (x.a.node === a.link.a.node && x.a.anchor === a.link.a.anchor && x.b.node === a.link.b.node && x.b.anchor === a.link.b.anchor)
        || (x.a.node === a.link.b.node && x.a.anchor === a.link.b.anchor && x.b.node === a.link.a.node && x.b.anchor === a.link.a.anchor);
      return s.links.some(same) ? s : { ...s, links: [...s.links, a.link] };
    }
    case 'unlink':
      return { ...s, links: s.links.filter((_, i) => i !== a.index), routes: s.routes.filter((r) => r.linkIndex !== a.index).map((r) => (r.linkIndex > a.index ? { ...r, linkIndex: r.linkIndex - 1 } : r)) };
    case 'route':
      return { ...s, routes: [...s.routes.filter((r) => r.linkIndex !== a.linkIndex), { linkIndex: a.linkIndex, points: a.points }] };
  }
}

export function benchReducer(h: BenchHistory, a: BenchAction): BenchHistory {
  if (a.type === 'undo') return h.past.length ? { past: h.past.slice(0, -1), present: h.past[h.past.length - 1]!, future: [h.present, ...h.future] } : h;
  if (a.type === 'redo') return h.future.length ? { past: [...h.past, h.present], present: h.future[0]!, future: h.future.slice(1) } : h;
  const next = apply(h.present, a);
  if (next === h.present) return h;
  return { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present: next, future: [] };
}
