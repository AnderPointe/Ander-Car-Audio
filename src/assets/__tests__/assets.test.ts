import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { AWG_SIZES, awgBareDiameterMm, illustrativeJacketOdMm } from '../awg';
import { anchorWorld, bendCheck, benchReducer, initialHistory, polylineLengthMm, snapRotation, snapToAnchor, snapToGrid } from '../bench';
import { MM_TO_M, readGlbJson, writeGlb } from '../glb';
import { MATERIALS } from '../materials';
import { glbPath, PILOT } from '../pilot';
import { ANCHOR_KEYS, canJoin, PORT_TYPES, validateBench, type AnchorSpec, type BenchNode } from '../ports';
import { buildCable } from '../templates';

const root = path.resolve(__dirname, '../../..');
const data = (f: string) => JSON.parse(readFileSync(path.join(root, 'data/asset-library', f), 'utf8'));
const manifest: any[] = data('manifest.json');
const generated: any[] = data('generated.json');

describe('workbook import (brief §1)', () => {
  it('accounts for every manifest row with no invented dimensions or identities', () => {
    expect(manifest).toHaveLength(661);
    expect(new Set(manifest.map((m) => m.asset_id)).size).toBe(661);
    expect(manifest.every((m) => Object.values(m.dimensions_mm).every((v) => v === null))).toBe(true);
    expect(manifest.every((m) => m.dimension_status === 'unknown')).toBe(true);
    expect(manifest.filter((m) => m.asset_kind === 'sku_candidate').every((m) => m.identity_status === 'candidate')).toBe(true);
    expect(manifest.filter((m) => m.asset_kind !== 'sku_candidate').every((m) => m.brand_id === null && m.model === null)).toBe(true);
  });
  it('never turns a series into a SKU and resolves brand aliases', () => {
    expect(data('series.json').every((s: any) => s.is_sku === false)).toBe(true);
    const aliases = data('brand_aliases.json');
    const brands = new Set(data('brands.json').map((b: any) => b.brand_id));
    expect(aliases.every((a: any) => brands.has(a.brand_id))).toBe(true);
    expect(data('brands.json').some((b: any) => b.name === 'PPI')).toBe(false);
  });
  it('reports the EXT-PRO source-ID collision instead of merging rows', () => {
    const r = data('import_report.json');
    expect(r.source_id_collisions.map((c: any) => c.source_id)).toEqual(['EXT-PRO-01', 'EXT-PRO-02', 'EXT-PRO-03']);
  });
  it('keeps jacket OD and bend radius null (nominal AWG is not OD)', () => {
    const w = data('wire_profiles.json');
    expect(w).toHaveLength(17);
    expect(w.every((x: any) => x.jacket_od_mm === null && x.min_bend_radius_mm === null)).toBe(true);
  });
});

describe('AWG geometry', () => {
  it('matches the workbook bare-equivalent diameters for 0–16 AWG', () => {
    const w = data('wire_profiles.json');
    for (const n of AWG_SIZES) {
      const row = w.find((x: any) => x.awg_number === n);
      expect(awgBareDiameterMm(n)).toBeCloseTo(row.bare_equiv_diameter_mm, 6);
      expect(illustrativeJacketOdMm(n)).toBeGreaterThan(awgBareDiameterMm(n));
    }
  });
  it('builds a cable for every gauge', () => {
    for (const n of AWG_SIZES) expect(buildCable('power_awg', n, 0.5).parts.length).toBeGreaterThan(2);
  });
});

describe('generated GLBs (brief §2, QA Q03/Q04/Q05/Q11)', () => {
  it('pilot covers 25–50 generic assets across categories, one LOD0 + LOD1 each', () => {
    expect(PILOT.length).toBeGreaterThanOrEqual(25);
    expect(PILOT.length).toBeLessThanOrEqual(50);
    const cats = new Set(PILOT.map((p) => manifest.find((m) => m.asset_id === p.assetId).category));
    expect(cats.size).toBeGreaterThanOrEqual(14);
    expect(generated).toHaveLength(PILOT.length * 2);
  });

  for (const p of PILOT) {
    it(`${p.assetId} on disk matches a fresh build and is a valid preview-only GLB`, () => {
      const m = manifest.find((x) => x.asset_id === p.assetId);
      for (const lod of [0, 1]) {
        const v = generated.find((g) => g.asset_id === p.assetId && g.lod === lod);
        const bytes = readFileSync(path.join(root, 'public', glbPath(m.category, p.assetId, lod)));
        expect(createHash('sha256').update(bytes).digest('hex')).toBe(v.sha256);
        const gltf = readGlbJson(new Uint8Array(bytes));
        const rootNode: any = gltf.nodes.find((n: any) => n.name === p.assetId);
        expect(rootNode.extras.preview_only).toBe(true);
        expect(rootNode.extras.geometry_basis).toBe('illustrative');
        expect(rootNode.extras.units).toBe('m');
        expect(rootNode.extras.front).toBe('-Z');
        expect(gltf.materials.every((x: any) => x.name in MATERIALS)).toBe(true);
      }
      const l0 = generated.find((g) => g.asset_id === p.assetId && g.lod === 0);
      const l1 = generated.find((g) => g.asset_id === p.assetId && g.lod === 1);
      expect(l1.triangles).toBeLessThanOrEqual(l0.triangles);
    });
  }

  it('converts millimetres to metres exactly once', () => {
    const built = PILOT.find((p) => p.assetId === 'AST-0006')!.build(1);
    const { bboxM } = writeGlb(built, 'x');
    // A 12" generic sub: flange OD ≈ 0.32 m, never 320 m or 0.00032 m.
    const width = bboxM.max[0] - bboxM.min[0];
    expect(width).toBeGreaterThan(0.25);
    expect(width).toBeLessThan(0.4);
    for (const a of built.anchors) {
      const node: any = readGlbJson(writeGlb(built, 'x').glb).nodes.find((n: any) => n.name === a.name);
      expect(node.translation[0]).toBeCloseTo(a.positionMm[0] * MM_TO_M, 6);
    }
  });

  it('anchors are typed, unique, unit-normal and sit on (or next to) the mesh', () => {
    for (const v of generated.filter((g) => g.lod === 0)) {
      const names = v.anchors.map((a: AnchorSpec) => a.name);
      expect(new Set(names).size).toBe(names.length);
      for (const a of v.anchors as AnchorSpec[]) {
        expect(ANCHOR_KEYS).toContain(a.key);
        expect(a.name).toMatch(/^ANCHOR_[A-Za-z0-9_]+$/);
        expect(Math.hypot(...a.normal)).toBeCloseTo(1, 6);
        for (let c = 0; c < 3; c++) {
          expect(a.positionMm[c]! / 1000).toBeGreaterThanOrEqual(v.bbox_m.min[c] - 0.06);
          expect(a.positionMm[c]! / 1000).toBeLessThanOrEqual(v.bbox_m.max[c] + 0.06);
        }
      }
    }
  });

  it('each template family exposes the anchors its template sheet calls for', () => {
    const keysOf = (id: string) => new Set(generated.find((g) => g.asset_id === id && g.lod === 0).anchors.map((a: AnchorSpec) => a.key));
    expect([...keysOf('AST-0006')]).toEqual(expect.arrayContaining(['speaker_in_pos', 'speaker_in_neg', 'mount']));
    expect([...keysOf('AST-0401')]).toEqual(expect.arrayContaining(['batt_pos', 'ground', 'remote_in', 'rca_in', 'speaker_pos', 'speaker_neg', 'mount']));
    expect([...keysOf('AST-0226')]).toEqual(expect.arrayContaining(['batt_pos', 'ground', 'remote_out', 'rca_out', 'antenna', 'usb', 'bt_rx']));
    expect([...keysOf('AST-0485')]).toEqual(expect.arrayContaining(['batt_pos', 'ground']));
    expect([...keysOf('AST-0459')]).toEqual(expect.arrayContaining(['power_in', 'power_out']));
    expect([...keysOf('AST-0525')]).toContain('bt_rx');
    // hardware templates assume no electrical ports
    for (const id of ['AST-0545', 'AST-0555']) expect([...keysOf(id)]).toEqual(['mount']);
    // every cable end declares what it carries
    for (const v of generated.filter((g) => g.lod === 0 && g.role === 'cable')) {
      for (const a of v.anchors) expect(a.carries).toBeTruthy();
    }
  });
});

// ---------------------------------------------------------------------------
const A = (name: string, key: (typeof ANCHOR_KEYS)[number], extra: Partial<AnchorSpec> = {}): AnchorSpec => ({ name, key, positionMm: [0, 0, 0], normal: [0, 1, 0], maxConnections: 1, ...extra });

describe('connection rules (brief §3)', () => {
  it('mates cable ends only with ports of the same conductor type', () => {
    expect(canJoin(A('e', 'end_a', { carries: 'power' }), A('p', 'batt_pos')).ok).toBe(true);
    expect(canJoin(A('e', 'end_a', { carries: 'power' }), A('g', 'ground')).ok).toBe(false);
    expect(canJoin(A('e', 'end_a', { carries: 'rca' }), A('r', 'rca_in')).ok).toBe(true);
    expect(canJoin(A('e', 'end_a', { carries: 'rca' }), A('s', 'speaker_pos')).ok).toBe(false);
  });
  it('rejects reversed speaker polarity', () => {
    expect(canJoin(A('e', 'end_a', { carries: 'speaker', conductorPolarity: 'positive' }), A('s', 'speaker_in_neg')).ok).toBe(false);
    expect(canJoin(A('e', 'end_a', { carries: 'speaker', conductorPolarity: 'negative' }), A('s', 'speaker_in_neg')).ok).toBe(true);
  });
  it('treats Bluetooth as a logical link, never a cable', () => {
    expect(canJoin(A('t', 'bt_tx'), A('r', 'bt_rx'))).toEqual({ ok: true, kind: 'logical' });
    expect(canJoin(A('e', 'end_a', { carries: 'rca' }), A('r', 'bt_rx')).ok).toBe(false);
    expect(canJoin(A('r1', 'bt_rx'), A('r2', 'bt_rx')).ok).toBe(false);
  });
  it('blocks output→output and input→input', () => {
    expect(canJoin(A('a', 'rca_out'), A('b', 'rca_out')).ok).toBe(false);
    expect(canJoin(A('a', 'rca_in'), A('b', 'rca_in')).ok).toBe(false);
    expect(canJoin(A('a', 'rca_out'), A('b', 'rca_in')).ok).toBe(true);
  });
});

describe('bench graph validation', () => {
  const battery: BenchNode = { id: 'bat', assetId: 'AST-0485', role: 'source', electricallyVerified: false, anchors: [A('positive', 'batt_pos', { maxConnections: 4 }), A('negative', 'ground', { maxConnections: 4 })] };
  const fuse: BenchNode = { id: 'fuse', assetId: 'AST-0459', role: 'protection', electricallyVerified: false, anchors: [A('power_in', 'power_in', { maxConnections: 2 }), A('power_out', 'power_out', { maxConnections: 2 })] };
  const cable = (id: string): BenchNode => ({ id, assetId: 'AST-0574', role: 'cable', electricallyVerified: false, anchors: [A('end_a', 'end_a', { carries: 'power' }), A('end_b', 'end_b', { carries: 'power' })] });
  const amp: BenchNode = { id: 'amp', assetId: 'AST-0399', role: 'load', electricallyVerified: false, anchors: [A('batt_pos', 'batt_pos'), A('ground', 'ground')] };
  const L = (an: string, aa: string, bn: string, ba: string) => ({ a: { node: an, anchor: aa }, b: { node: bn, anchor: ba } });

  it('accepts a fused feed topologically but withholds electrical approval for unverified parts', () => {
    const r = validateBench([battery, fuse, cable('c1'), cable('c2'), amp], [
      L('bat', 'positive', 'c1', 'end_a'), L('c1', 'end_b', 'fuse', 'power_in'), L('fuse', 'power_out', 'c2', 'end_a'), L('c2', 'end_b', 'amp', 'batt_pos'),
    ]);
    expect(r.topologyOk).toBe(true);
    expect(r.issues.map((i) => i.code)).toContain('no_ground');
    expect(r.electricalApproval).toBe(false);
    expect(r.electricalBlockers.some((b) => b.includes('Q08'))).toBe(true);
  });
  it('blocks an unfused feed from the battery to a load', () => {
    const r = validateBench([battery, cable('c1'), amp], [L('bat', 'positive', 'c1', 'end_a'), L('c1', 'end_b', 'amp', 'batt_pos')]);
    expect(r.topologyOk).toBe(false);
    expect(r.issues.map((i) => i.code)).toContain('unfused_feed');
  });
  it('enforces per-anchor connection limits', () => {
    const r = validateBench([battery, cable('c1'), cable('c2'), amp], [L('c1', 'end_b', 'amp', 'batt_pos'), L('c2', 'end_b', 'amp', 'batt_pos')]);
    expect(r.issues.map((i) => i.code)).toContain('over_limit');
  });
  it('only approves electrically when every powered node is verified', () => {
    const v = (n: BenchNode) => ({ ...n, electricallyVerified: true });
    const r = validateBench([v(battery), v(fuse), v(cable('c1')), v(cable('c2')), v(amp)], [
      L('bat', 'positive', 'c1', 'end_a'), L('c1', 'end_b', 'fuse', 'power_in'), L('fuse', 'power_out', 'c2', 'end_a'), L('c2', 'end_b', 'amp', 'batt_pos'),
    ]);
    expect(r.electricalApproval).toBe(true);
  });
  it('port table has a type for every anchor key', () => {
    for (const k of ANCHOR_KEYS) expect(PORT_TYPES[k].key).toBe(k);
  });
});

describe('bench editing (placement, snapping, undo/redo)', () => {
  it('snaps to the grid and rotation steps', () => {
    expect(snapToGrid([12, 4, -16])).toEqual([10, 0, -20]);
    expect(snapRotation(-7)).toBe(0);
    expect(snapRotation(370)).toBe(15);
  });
  it('rotates anchors about +Y', () => {
    expect(anchorWorld({ id: 'a', assetId: 'x', position: [100, 0, 0], rotationYDeg: 90 }, [10, 5, 0]).map((v) => +v.toFixed(6))).toEqual([100, 5, -10]);
  });
  it('snaps a dragged cable end to the nearest anchor in range only', () => {
    const c = [{ id: 'p', world: [0, 0, 0] as [number, number, number] }, { id: 'q', world: [100, 0, 0] as [number, number, number] }];
    expect(snapToAnchor([10, 0, 0], c)?.id).toBe('p');
    expect(snapToAnchor([50, 0, 0], c)).toBeNull();
  });
  it('measures cable length and only passes bends against a documented radius', () => {
    const pts: [number, number, number][] = [[0, 0, 0], [100, 0, 0], [100, 100, 0]];
    expect(polylineLengthMm(pts)).toBe(200);
    expect(bendCheck(pts, null).status).toBe('unknown');
    expect(bendCheck(pts, 500).status).toBe('too_tight');
  });
  it('undoes and redoes edits, and removing a node drops its links', () => {
    let h = initialHistory();
    h = benchReducer(h, { type: 'place', node: { id: 'a', assetId: 'AST-0399', position: [3, 0, 7], rotationYDeg: 0 } });
    h = benchReducer(h, { type: 'place', node: { id: 'b', assetId: 'AST-0459', position: [200, 0, 0], rotationYDeg: 0 } });
    h = benchReducer(h, { type: 'link', link: { a: { node: 'a', anchor: 'ANCHOR_batt_pos' }, b: { node: 'b', anchor: 'ANCHOR_power_out' } } });
    h = benchReducer(h, { type: 'route', linkIndex: 0, points: [[0, 0, 0], [100, 0, 0]] });
    expect(h.present.nodes[0]!.position).toEqual([0, 0, 10]);
    h = benchReducer(h, { type: 'remove', id: 'b' });
    expect(h.present.links).toHaveLength(0);
    expect(h.present.routes).toHaveLength(0);
    h = benchReducer(h, { type: 'undo' });
    expect(h.present.links).toHaveLength(1);
    expect(h.present.routes).toHaveLength(1);
    h = benchReducer(h, { type: 'redo' });
    expect(h.present.nodes.map((n) => n.id)).toEqual(['a']);
  });
});
