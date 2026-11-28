import { describe, expect, it } from 'vitest';
import { defaultProject } from '@/store/defaults';
import { defaultRack, parseProject, type Rack, type RackPlacement } from '@/store/schema';
import { derive } from '@/store/derive';
import { exportGate, routeWarnings, appliesToRackGate, isRackWarning } from '@/store/warningRoutes';
import { buildBom } from '@/catalog/bom';
import { analyzeRack, cableOdMm, footprint, rotatedSide, rotatedSize, snap, type RackContext } from '../analyze';
import { rackBom } from '../bom';
import { RACK_STAMP, rackDxf, rackSvg } from '../drawing';
import { MATERIALS, PLANNING } from '../materials';

const part = (over: Partial<RackPlacement> = {}): RackPlacement => ({
  id: 'p1', componentId: null, label: 'Amp A', kind: 'amp', sizeMm: { w: 300, l: 200, h: 60 }, dimsSource: 'manufacturer',
  xMm: 0, yMm: 0, rotation: 0, recessMm: 0, ventClearanceMm: 0, ventSource: 'manufacturer', terminalSide: 'south', terminalAccessMm: 0,
  holePattern: { spacingXMm: 280, spacingYMm: 180, holeDiaMm: 5, source: 'manufacturer' }, ...over,
});
const rack = (over: Partial<Rack> = {}): Rack => ({ ...defaultRack(), enabled: true, ...over });
const ctx = (over: Partial<RackContext> = {}): RackContext => ({
  cargoMm: { width: 1300, height: 900, depth: 1200 }, cargoVerified: true, enclosureMm: [900, 380, 500], enclosureFit: null,
  mainCableOdMm: null, mainCableAwgAreaMm2: 53.5, partMassKg: { p1: 2.6, p2: 1.5 }, ...over,
});
const codes = (r: ReturnType<typeof analyzeRack>) => r.warnings.map((w) => w.code);

describe('rack geometry', () => {
  it('rotation swaps the footprint and turns the terminal side clockwise', () => {
    expect(rotatedSize(part({ rotation: 90 }))).toEqual({ w: 200, l: 300 });
    expect(rotatedSize(part({ rotation: 180 }))).toEqual({ w: 300, l: 200 });
    expect(rotatedSide('south', 90)).toBe('west');
    expect(rotatedSide('north', 270)).toBe('west');
    expect(rotatedSide('east', 180)).toBe('west');
  });
  it('footprint is centred on the placement and the terminal zone sits on the rotated side', () => {
    const f = footprint(part({ xMm: 100, yMm: -50, terminalAccessMm: 75 }));
    expect(f.body).toEqual({ x0: -50, y0: -150, x1: 250, y1: 50 });
    expect(f.terminal).toEqual({ x0: -50, y0: -225, x1: 250, y1: -150 });
    const g = footprint(part({ rotation: 90, terminalAccessMm: 75 })); // south → west
    expect(g.terminal.x1).toBe(g.body.x0);
  });
  it('snapping is deterministic and grid-aligned', () => {
    expect(snap(123.4, 10)).toBe(120);
    expect(snap(-126, 10)).toBe(-130);
    expect(snap(7, 0)).toBe(7);
  });
});

describe('rack checks', () => {
  it('a clean, verified layout has no warnings and is fabrication-eligible (still planning-stamped)', () => {
    const a = analyzeRack(rack({ placements: [part()] }), ctx());
    expect(a.warnings).toEqual([]);
    expect(a.fabricationEligible).toBe(true);
  });
  it('overlapping bodies are critical; touching edges are not', () => {
    const overlap = analyzeRack(rack({ placements: [part(), part({ id: 'p2', label: 'Amp B', xMm: 250 })] }), ctx());
    expect(codes(overlap)).toContain('RACK_COLLISION');
    expect(overlap.fabricationEligible).toBe(false);
    const touching = analyzeRack(rack({ placements: [part(), part({ id: 'p2', label: 'Amp B', xMm: 300 })] }), ctx());
    expect(codes(touching)).not.toContain('RACK_COLLISION');
  });
  it('ventilation and terminal-access zones are checked against other parts', () => {
    const vent = analyzeRack(rack({ placements: [part({ ventClearanceMm: 50 }), part({ id: 'p2', label: 'DSP', xMm: 330 })] }), ctx());
    expect(codes(vent)).toContain('RACK_VENT_BLOCKED');
    const term = analyzeRack(rack({ placements: [part({ terminalAccessMm: 75 }), part({ id: 'p2', label: 'Fuse block', yMm: -140, sizeMm: { w: 100, l: 60, h: 40 } })] }), ctx());
    expect(codes(term)).toContain('RACK_TERMINAL_ACCESS');
  });
  it('parts must stay on the panel; pockets and channels must leave a web', () => {
    expect(codes(analyzeRack(rack({ placements: [part({ xMm: 400 })] }), ctx()))).toContain('RACK_OUT_OF_PANEL');
    expect(codes(analyzeRack(rack({ thicknessMm: 19.05, placements: [part({ recessMm: 17 })] }), ctx()))).toContain('RACK_RECESS_DEPTH');
    expect(codes(analyzeRack(rack({ thicknessMm: 19.05, placements: [part({ recessMm: 6 })] }), ctx()))).not.toContain('RACK_RECESS_DEPTH');
    const ch = { id: 'c1', points: [{ x: -450, y: 250 }, { x: 450, y: 250 }], widthMm: 30, depthMm: 18, cornerRadiusMm: 0, carries: 'main_power' as const };
    expect(codes(analyzeRack(rack({ channels: [ch] }), ctx()))).toContain('RACK_CHANNEL_DEPTH');
  });
  it('channels under a surface-mounted part are flagged; under a recessed part they are not', () => {
    const ch = { id: 'c1', points: [{ x: -450, y: 0 }, { x: 450, y: 0 }], widthMm: 30, depthMm: 8, cornerRadiusMm: 0, carries: 'signal' as const };
    expect(codes(analyzeRack(rack({ channels: [ch], placements: [part()] }), ctx()))).toContain('RACK_CHANNEL_BLOCKED');
    expect(codes(analyzeRack(rack({ channels: [ch], placements: [part({ recessMm: 6 })] }), ctx()))).not.toContain('RACK_CHANNEL_BLOCKED');
  });
  it('bend radius uses the published cable OD when known, otherwise an estimate that is labelled', () => {
    expect(cableOdMm({ mainCableOdMm: 12.7, mainCableAwgAreaMm2: 53.5 })).toEqual({ od: 12.7, source: 'published_od' });
    const est = cableOdMm({ mainCableOdMm: null, mainCableAwgAreaMm2: 53.5 })!;
    expect(est.source).toBe('estimated_od');
    expect(est.od).toBeCloseTo(2 * Math.sqrt(53.5 / Math.PI) + 2 * PLANNING.insulationWallMm, 1);
    const bend = { id: 'c1', points: [{ x: -400, y: 200 }, { x: 0, y: 200 }, { x: 0, y: -200 }], widthMm: 20, depthMm: 8, cornerRadiusMm: 30, carries: 'main_power' as const };
    const a = analyzeRack(rack({ channels: [bend] }), ctx({ mainCableOdMm: 12.7 }));
    expect(a.minBendRadiusMm).toBe(76);
    expect(codes(a)).toEqual(expect.arrayContaining(['RACK_BEND_RADIUS']));
    expect(codes(analyzeRack(rack({ channels: [{ ...bend, cornerRadiusMm: 80 }] }), ctx({ mainCableOdMm: 12.7 })))).not.toContain('RACK_BEND_RADIUS');
    expect(codes(analyzeRack(rack({ channels: [{ ...bend, widthMm: 10, cornerRadiusMm: 80 }] }), ctx({ mainCableOdMm: 12.7 })))).toContain('RACK_CHANNEL_NARROW');
  });
  it('vehicle clearance is checked only against measured cargo, for both orientations', () => {
    const big = rack({ depthMm: 700 }); // 500 enclosure + 12.7 + 20 + 700 > 1200
    expect(codes(analyzeRack(big, ctx()))).toContain('RACK_VEHICLE_CLEARANCE');
    expect(codes(analyzeRack(big, ctx({ cargoMm: { width: null, height: null, depth: null } })))).not.toContain('RACK_VEHICLE_CLEARANCE');
    const side = analyzeRack(rack({ orientation: 'side_wall', placements: [part({ sizeMm: { w: 300, l: 200, h: 250 } })] }), ctx());
    // side wall: enclosure 900 wide + 2 × (50 + 19.05 + 250) > 1300
    expect(codes(side)).toContain('RACK_VEHICLE_CLEARANCE');
  });
  it('estimated or retailer dimensions, missing holes or unmeasured cargo keep the rack ineligible', () => {
    const est = analyzeRack(rack({ placements: [part({ dimsSource: 'estimated' })] }), ctx());
    expect(codes(est)).toContain('RACK_UNVERIFIED_GEOMETRY');
    expect(est.fabricationEligible).toBe(false);
    expect(analyzeRack(rack({ placements: [part({ dimsSource: 'retailer' })] }), ctx()).fabricationEligible).toBe(false);
    const holes = analyzeRack(rack({ placements: [part({ holePattern: null })] }), ctx());
    expect(codes(holes)).toContain('RACK_HOLES_UNVERIFIED');
    expect(holes.fabricationEligible).toBe(false);
    expect(analyzeRack(rack({ placements: [part()] }), ctx({ cargoVerified: false })).fabricationEligible).toBe(false);
  });
});

describe('rack export gate and integration', () => {
  it('rack warnings reach the HUD but never change the enclosure gate; critical rack issues block rack drawings', () => {
    const p = defaultProject();
    p.rack = rack({ placements: [part(), part({ id: 'p2', label: 'Amp B', xMm: 100 })] });
    const d = derive(p, null);
    expect(d.rack!.warnings.map((w) => w.code)).toContain('RACK_COLLISION');
    expect(d.warnings.some((w) => isRackWarning(w.code))).toBe(false);
    const routed = routeWarnings([...d.warnings, ...d.rack!.warnings]);
    expect(exportGate(routed.filter((w) => appliesToRackGate(w.code))).state).toBe('blocked');
    expect(routed.find((w) => w.code === 'RACK_COLLISION')).toMatchObject({ targetTab: 'garage', targetControl: 'ctl-rack-canvas' });
  });
  it('unverified rack geometry is acknowledgeable for a planning-only drawing', () => {
    const routed = routeWarnings(analyzeRack(rack({ placements: [part({ dimsSource: 'estimated' })] }), ctx()).warnings);
    expect(exportGate(routed).state).toBe('planning_only');
  });
  it('a disabled rack adds nothing anywhere', () => {
    const p = defaultProject();
    const d = derive(p, null);
    expect(d.rack).toBeNull();
    expect(buildBom(p, d).lines.some((l) => l.key.startsWith('rack:'))).toBe(false);
  });
});

describe('rack BOM and drawings', () => {
  it('BOM counts material and hardware without inventing prices', () => {
    const lines = rackBom(rack({ widthMm: 1000, depthMm: 600, acrylicAccent: { enabled: true, ledHex: '#ffffff' }, placements: [part(), part({ id: 'p2', holePattern: null, xMm: 320 })], channels: [{ id: 'c', points: [{ x: 0, y: 0 }, { x: 1, y: 1 }], widthMm: 20, depthMm: 6, cornerRadiusMm: 0, carries: 'signal' }] }));
    const by = Object.fromEntries(lines.map((l) => [l.key, l]));
    expect(by['rack:panel']!.qty).toBe(1);
    expect(by['rack:standoffs']!.qty).toBe(4 + 2 * 2 + 2 * 1);
    expect(by['rack:fasteners']!.qty).toBe(4);
    expect(by['rack:fasteners-tbd']!.qty).toBe(1);
    expect(by['rack:led']!.qty).toBe(Math.ceil(3200 / 304.8));
    expect(lines.every((l) => l.unitPrice === null && l.total === null)).toBe(true);
    expect(rackBom(defaultRack())).toEqual([]);
  });
  it('every thickness option is a nominal stock size for its material', () => {
    for (const m of Object.values(MATERIALS)) expect(m.nominalThicknessMm.every((t) => t > 0 && t < 30)).toBe(true);
  });
  it('drawings are 1:1 mm, always stamped planning-only, and name unverified parts', () => {
    const r = rack({ placements: [part(), part({ id: 'p2', label: 'Guess', dimsSource: 'estimated', holePattern: null, xMm: 330 })] });
    const a = analyzeRack(r, ctx());
    const svg = rackSvg(r, a);
    expect(svg).toContain(`width="${1000 + 120}mm"`);
    expect(svg).toContain('PLANNING ONLY');
    expect(svg).toContain('Guess (EST.)');
    expect(svg.replace(/NOT CNC-READY/g, '')).not.toMatch(/CNC[- ]READY/i); // only ever in the negative
    expect((svg.match(/<circle/g) ?? []).length).toBe(4); // holes only for the verified pattern
    const dxf = rackDxf(r, a);
    expect(dxf).toContain('PARTS_ESTIMATED');
    expect(dxf).toContain(RACK_STAMP);
    expect(dxf.trim().endsWith('EOF')).toBe(true);
  });
});

describe('rack persistence', () => {
  it('older builds without a rack load with a disabled default; a rack round-trips', () => {
    const old = defaultProject() as unknown as Record<string, unknown>;
    delete old.rack;
    const r = parseProject(old);
    expect(r.ok && r.project.rack).toEqual(defaultRack());
    const p = defaultProject();
    p.rack = rack({ placements: [part()], channels: [{ id: 'c', points: [{ x: 0, y: 0 }, { x: 10, y: 0 }], widthMm: 20, depthMm: 6, cornerRadiusMm: 0, carries: 'signal' }] });
    const back = parseProject(JSON.parse(JSON.stringify(p)));
    expect(back.ok && back.project.rack).toEqual(p.rack);
  });
  it('hostile rack data is rejected', () => {
    for (const bad of [{ thicknessMm: -1 }, { placements: [part({ xMm: 1e9 })] }, { acrylicAccent: { enabled: true, ledHex: 'red' } }, { placements: Array.from({ length: 25 }, (_, i) => part({ id: `p${i}` })) }]) {
      const p = defaultProject() as unknown as Record<string, unknown>;
      p.rack = { ...rack(), ...bad };
      expect(parseProject(p).ok).toBe(false);
    }
  });
});

describe('rack parts', async () => {
  const { genericPart, partFromCatalog, findFreeSpot, kindForCategory } = await import('../parts');
  const { catalog } = await import('@/catalog/catalog');
  it('catalog parts copy published dimensions and their verification; holes start unknown', () => {
    const amps = catalog().components.filter((c) => kindForCategory(c.category) === 'amp' && c.dimensionsMm);
    expect(amps.length).toBeGreaterThan(0);
    for (const c of amps) {
      const p = partFromCatalog(c, 'x')!;
      expect(p.sizeMm).toEqual({ w: c.dimensionsMm!.l, l: c.dimensionsMm!.w, h: c.dimensionsMm!.h });
      expect(p.dimsSource).toBe(c.verification === 'manufacturer_spec' ? 'manufacturer' : 'retailer');
      expect(p.holePattern).toBeNull();
      expect(p.ventSource).toBe('planning_default');
    }
    const sub = catalog().components.find((c) => c.category === 'subwoofer')!;
    expect(partFromCatalog(sub, 'x')).toBeNull();
  });
  it('generic parts are estimated placeholders', () => {
    expect(genericPart('fuse_holder', 'f').dimsSource).toBe('estimated');
  });
  it('free-spot search avoids existing parts and stays on the panel', () => {
    const p = genericPart('amp', 'a');
    const first = findFreeSpot(p, { w: 1000, d: 600 }, [], 10);
    const body = { x0: first.x - 150, y0: first.y - 100, x1: first.x + 150, y1: first.y + 100 };
    const second = findFreeSpot(p, { w: 1000, d: 600 }, [body], 10);
    expect(Math.abs(second.x - first.x) >= 300 || Math.abs(second.y - first.y) >= 200).toBe(true);
    expect(Math.abs(second.x) + 150).toBeLessThanOrEqual(500);
  });
});

describe('rack grid safety', async () => {
  const { gridPositions } = await import('../analyze');
  it('grid lines are bounded for any step, including hostile tiny ones', () => {
    expect(gridPositions(1000, 100)).toHaveLength(9);
    expect(gridPositions(1000, 100)[0]).toBe(-400);
    expect(gridPositions(1000, 1e-9).length).toBe(200);
    expect(gridPositions(1000, 0)).toEqual([]);
    expect(gridPositions(1000, Number.NaN)).toEqual([]);
    expect(gridPositions(1000, 5000)).toEqual([]);
  });
  it('imported racks with a sub-millimetre grid are rejected', () => {
    const p = defaultProject() as unknown as Record<string, unknown>;
    p.rack = { ...rack(), gridMm: 1e-9 };
    expect(parseProject(p).ok).toBe(false);
  });
});

describe('rack engineering corrections', async () => {
  const { holePositions, standoffLayout } = await import('../analyze');
  const sig = (pts: [number, number][]) => ({ id: 's', points: pts.map(([x, y]) => ({ x, y })), widthMm: 15, depthMm: 6, cornerRadiusMm: 0, carries: 'signal' as const });
  const pwr = (pts: [number, number][]) => ({ id: 'p', points: pts.map(([x, y]) => ({ x, y })), widthMm: 25, depthMm: 8, cornerRadiusMm: 0, carries: 'main_power' as const });

  it('standalone fit: the rack alone is checked even when the enclosure is absent, and reported once', () => {
    const big = rack({ widthMm: 1400 });
    const alone = analyzeRack(big, ctx({ enclosureMm: null }));
    expect(codes(alone)).toContain('RACK_STANDALONE_FIT');
    expect(alone.standaloneNeedMm.x).toBe(1400);
    expect(codes(analyzeRack(big, ctx()))).not.toContain('RACK_VEHICLE_CLEARANCE'); // not double-reported
    expect(codes(analyzeRack(rack({ orientation: 'side_wall', depthMm: 1000 }), ctx({ enclosureMm: null })))).toContain('RACK_STANDALONE_FIT'); // 1000 mm tall > 900
    expect(codes(analyzeRack(big, ctx({ cargoMm: { width: null, height: null, depth: null } })))).not.toContain('RACK_STANDALONE_FIT');
  });

  it('mounting holes: rotate with the part, must sit inside it, clear of edges and channels', () => {
    expect(holePositions(part({ xMm: 100, rotation: 90 }))).toEqual([{ x: 10, y: -140 }, { x: 190, y: -140 }, { x: 190, y: 140 }, { x: 10, y: 140 }]);
    const tooWide = analyzeRack(rack({ placements: [part({ holePattern: { spacingXMm: 300, spacingYMm: 180, holeDiaMm: 5, source: 'user_measured' } })] }), ctx());
    expect(codes(tooWide)).toContain('RACK_HOLE_PATTERN');
    expect(tooWide.warnings.find((x) => x.code === 'RACK_HOLE_PATTERN')!.severity).toBe('critical');
    const edgeHole = { spacingXMm: 280, spacingYMm: 180, holeDiaMm: 8, source: 'user_measured' as const };
    expect(codes(analyzeRack(rack({ placements: [part({ xMm: 345, holePattern: edgeHole })] }), ctx()))).toContain('RACK_HOLE_EDGE'); // 15 mm < 2 × Ø8
    expect(codes(analyzeRack(rack({ placements: [part({ xMm: 345 })] }), ctx()))).not.toContain('RACK_HOLE_EDGE'); // 15 mm ≥ 2 × Ø5
    const ch = { ...pwr([[-450, 90], [450, 90]]), depthMm: 8 };
    expect(codes(analyzeRack(rack({ placements: [part()], channels: [ch] }), ctx()))).toContain('RACK_HOLE_IN_CHANNEL');
  });

  it('structural: span heuristic per material, acrylic and side-wall load, battery restraint, unknown mass', () => {
    expect(codes(analyzeRack(rack({ depthMm: 800 }), ctx()))).toContain('RACK_SPAN'); // 800 > 35 × 19.05
    expect(codes(analyzeRack(rack({ depthMm: 800, material: 'baltic_birch', thicknessMm: 18 }), ctx()))).not.toContain('RACK_SPAN'); // 45 × 18 = 810
    expect(codes(analyzeRack(rack({ material: 'acrylic', thicknessMm: 12.7, placements: [part()] }), ctx()))).toContain('RACK_ACRYLIC_LOAD');
    const bat = part({ id: 'b', kind: 'battery', label: 'Battery' });
    const wall = analyzeRack(rack({ orientation: 'side_wall', placements: [bat] }), ctx());
    expect(codes(wall)).toEqual(expect.arrayContaining(['RACK_WALL_LOAD', 'RACK_BATTERY_RESTRAINT', 'RACK_MASS_UNKNOWN']));
    const mass = analyzeRack(rack({ placements: [part(), part({ id: 'p2', xMm: 320 })] }), ctx());
    expect(mass.massKg).toEqual({ known: 4.1, unknownParts: 0 });
  });

  it('standoff layout is shared by the check, the BOM and the drawing', () => {
    const r = rack({ placements: [part()] });
    const s = standoffLayout(r);
    expect(s).toHaveLength(10);
    expect(s.every((p) => Math.abs(p.x) <= 475 && Math.abs(p.y) <= 275)).toBe(true);
    expect(rackBom(r).find((l) => l.key === 'rack:standoffs')!.qty).toBe(s.length);
    expect((rackSvg(r, analyzeRack(r, ctx())).match(/class="standoff"/g) ?? []).length).toBe(s.length);
    expect(standoffLayout(rack({ standoffMm: 0 }))).toEqual([]);
  });

  it('cable clearances: signal runs keep away from power unless they cross near 90°; channels keep an edge margin', () => {
    const parallel = analyzeRack(rack({ channels: [pwr([[-400, 0], [400, 0]]), sig([[-400, 40], [400, 40]])] }), ctx());
    expect(codes(parallel)).toContain('RACK_SIGNAL_NEAR_POWER');
    const square = analyzeRack(rack({ channels: [pwr([[-400, 0], [400, 0]]), sig([[0, -250], [0, 250]])] }), ctx());
    expect(codes(square)).not.toContain('RACK_SIGNAL_NEAR_POWER');
    const shallow = analyzeRack(rack({ channels: [pwr([[-400, 0], [400, 0]]), sig([[-400, -100], [400, 100]])] }), ctx());
    expect(codes(shallow)).toContain('RACK_SIGNAL_NEAR_POWER'); // ~14° crossing
    const far = analyzeRack(rack({ channels: [pwr([[-400, -200], [400, -200]]), sig([[-400, 200], [400, 200]])] }), ctx());
    expect(codes(far)).not.toContain('RACK_SIGNAL_NEAR_POWER');
    expect(codes(analyzeRack(rack({ channels: [pwr([[-400, 285], [400, 285]])] }), ctx()))).toContain('RACK_CHANNEL_EDGE');
  });
});

describe('rack import integrity', () => {
  it('duplicate part or channel ids are rejected (they would make edits ambiguous)', () => {
    const p = defaultProject() as unknown as Record<string, unknown>;
    p.rack = { ...rack(), placements: [part(), part()] };
    expect(parseProject(p).ok).toBe(false);
    const ch = { id: 'c', points: [{ x: 0, y: 0 }, { x: 1, y: 0 }], widthMm: 10, depthMm: 5, cornerRadiusMm: 0, carries: 'signal' };
    p.rack = { ...rack(), channels: [ch, ch] };
    expect(parseProject(p).ok).toBe(false);
  });
});
