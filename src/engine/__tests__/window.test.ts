import { describe, expect, it } from 'vitest';
import { designEnclosure, enclosureGeometry, layoutParts, layoutToDxf, layoutToSvg, WINDOW_PLANNING_DEFAULTS, type EnclosureInput } from '@/engine';
import { defaultProject } from '@/store/defaults';
import { parseProject } from '@/store/schema';

const base = (over: Partial<EnclosureInput> = {}): EnclosureInput => ({
  externalMm: { width: 914.4, height: 381, depth: 508 },
  materialMm: 19.05,
  doubleBaffle: false,
  subs: { count: 2, displacementL: 4.25, mountDepthMm: 165, cutoutDiaMm: 282 },
  port: { type: 'slot', widthMm: 76.2, tuningHz: 33 },
  bracingL: 0,
  acrylicWindow: { enabled: true, sheetMm: { length: 609.6, width: 304.8, thickness: 6.35 }, lipMm: 19.05 },
  ...over,
});

const inside = (p: { x: number; y: number }, r: { x: number; y: number; w: number; h: number }) =>
  p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h;

describe('acrylic top window', () => {
  it('is off unless enabled and leaves the cut list unchanged', () => {
    const r = designEnclosure(base({ acrylicWindow: undefined }));
    expect(r.window).toBeNull();
    expect(r.cutList.find((c) => c.name === 'Top / bottom')?.qty).toBe(2);
  });

  it('routes a flush pocket, a through opening inside the ledge and splits top from bottom', () => {
    const r = designEnclosure(base());
    const w = r.window!;
    expect(w).not.toBeNull();
    expect(w.pocket.depthMm).toBeCloseTo(6.35, 2);
    expect(w.proudMm).toBe(0);
    expect(w.pocket.w).toBeCloseTo(609.6 + 2 * WINDOW_PLANNING_DEFAULTS.fitGapMm, 2);
    expect(w.opening.w).toBeCloseTo(609.6 - 2 * 19.05, 2);
    expect(w.opening.h).toBeCloseTo(304.8 - 2 * 19.05, 2);
    const top = r.cutList.find((c) => c.name === 'Top (acrylic window)')!;
    expect(top.qty).toBe(1);
    expect(top.features?.map((f) => f.kind)).toContain('pocket');
    expect(r.cutList.find((c) => c.name === 'Bottom')?.qty).toBe(1);
    expect(r.cutList.some((c) => c.name === 'Top / bottom')).toBe(false);
  });

  it('keeps the pocket over the air chamber, clear of the walls and the slot-port channel', () => {
    const r = designEnclosure(base());
    const t = 19.05;
    const p = r.window!.pocket;
    expect(p.x).toBeGreaterThanOrEqual(t);
    expect(p.x + p.w).toBeLessThanOrEqual(914.4 - t - (76.2 + t) + 1e-6);
    expect(p.y).toBeGreaterThanOrEqual(0);
    expect(p.y + p.h).toBeLessThanOrEqual(508 - 2 * t + 1e-6);
  });

  it('starts the chamber behind a double baffle', () => {
    const r = designEnclosure(base({ doubleBaffle: true, externalMm: { width: 914.4, height: 381, depth: 400 } }));
    expect(r.window!.pocket.y).toBeGreaterThanOrEqual(19.05);
  });

  it('puts every screw hole on the ledge — never in the viewing opening (regression: lip offset used (pocket + view)/4)', () => {
    const w = designEnclosure(base()).window!;
    expect(w.holes.length).toBeGreaterThanOrEqual(8);
    for (const h of w.holes) {
      expect(inside(h, w.sheet)).toBe(true);
      expect(inside(h, w.opening)).toBe(false);
      const fromEdge = Math.min(h.x - w.sheet.x, w.sheet.x + w.sheet.w - h.x, h.y - w.sheet.y, w.sheet.y + w.sheet.h - h.y);
      expect(fromEdge).toBeCloseTo(19.05 / 2, 1);
    }
    // No gap along an edge larger than the planning spacing.
    const front = w.holes.filter((h) => Math.abs(h.y - w.holes[0]!.y) < 0.01).map((h) => h.x).sort((a, b) => a - b);
    for (let i = 1; i < front.length; i++) expect(front[i]! - front[i - 1]!).toBeLessThanOrEqual(WINDOW_PLANNING_DEFAULTS.screwSpacingMm + 1e-6);
  });

  it('turns the sheet 90° when it only fits front-to-back', () => {
    const r = designEnclosure(base({ externalMm: { width: 500, height: 381, depth: 800 }, port: { type: 'sealed' }, subs: { count: 1, displacementL: 4.25, mountDepthMm: 165, cutoutDiaMm: 282 } }));
    expect(r.window!.rotated).toBe(true);
    expect(r.window!.sheet.h).toBeCloseTo(609.6, 2);
  });

  it('refuses a sheet larger than the chamber with a critical warning', () => {
    const r = designEnclosure(base({ acrylicWindow: { enabled: true, sheetMm: { length: 900, width: 600, thickness: 6.35 }, lipMm: 19.05 } }));
    expect(r.window).toBeNull();
    expect(r.warnings.find((x) => x.code === 'WINDOW_TOO_LARGE')?.severity).toBe('critical');
    expect(r.cutList.some((c) => c.name === 'Top / bottom')).toBe(true);
  });

  it('refuses a ledge wider than the sheet allows', () => {
    const r = designEnclosure(base({ acrylicWindow: { enabled: true, sheetMm: { length: 200, width: 100, thickness: 6.35 }, lipMm: 60 } }));
    expect(r.warnings.find((x) => x.code === 'WINDOW_LIP_TOO_WIDE')?.severity).toBe('critical');
  });

  it('warns when the sheet is too thick to sit flush and keeps the minimum wood under the pocket', () => {
    const r = designEnclosure(base({ acrylicWindow: { enabled: true, sheetMm: { length: 609.6, width: 304.8, thickness: 19.05 }, lipMm: 19.05 } }));
    expect(r.window!.pocket.depthMm).toBeCloseTo(19.05 - WINDOW_PLANNING_DEFAULTS.minRemainingMm, 2);
    expect(r.window!.proudMm).toBeCloseTo(WINDOW_PLANNING_DEFAULTS.minRemainingMm, 2);
    expect(r.warnings.find((x) => x.code === 'WINDOW_PROUD')?.severity).toBe('warning');
  });

  it('draws pocket, opening and holes in SVG and DXF with the Y axis flipped for DXF', () => {
    const r = designEnclosure(base());
    const layout = layoutParts(r.cutList);
    const svg = layoutToSvg(layout, 'mm');
    expect(svg).toContain('stroke-dasharray');
    expect((svg.match(/<circle /g) ?? []).length).toBe(r.window!.holes.length);
    const dxf = layoutToDxf(layout, 'mm', 'PLANNING ONLY');
    expect(dxf).toContain('POCKET_6_35MM');
    expect((dxf.match(/\nCIRCLE\n/g) ?? []).length).toBe(r.window!.holes.length);
    const top = layout.parts.find((p) => p.name === 'Top (acrylic window)')!;
    const h0 = r.window!.holes[0]!;
    const lines = dxf.split('\n');
    const i = lines.indexOf('CIRCLE');
    expect(Number(lines[i + 4])).toBeCloseTo(top.x + h0.x, 2);
    expect(Number(lines[i + 6])).toBeCloseTo(layout.heightMm - top.y - h0.y, 2);
    expect(dxf).not.toMatch(/CNC[- ]READY/i);
  });

  it('splits the 3D top around the opening and adds a clear pane', () => {
    const input = base();
    const r = designEnclosure(input);
    const g = enclosureGeometry(input, r);
    expect(g.panels.find((p) => p.name === 'Top')).toBeUndefined();
    expect(g.panels.find((p) => p.material === 'acrylic')).toBeDefined();
    const strips = g.panels.filter((p) => p.name.startsWith('Top ('));
    const area = strips.reduce((s, p) => s + p.size[0] * p.size[2], 0);
    const t = 19.05;
    expect(area).toBeCloseTo(914.4 * (508 - 2 * t) - r.window!.opening.w * r.window!.opening.h, 0);
  });

  it('loads older saved builds with the window off', () => {
    const p = defaultProject() as unknown as { enclosure: Record<string, unknown> };
    delete p.enclosure.acrylicWindow;
    const r = parseProject(p);
    expect(r.ok && r.project.enclosure.acrylicWindow.enabled).toBe(false);
  });
});
