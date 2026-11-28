/**
 * Rack mounting template / fabrication drawing at 1:1 millimetres.
 * Every drawing is stamped PLANNING ONLY — NOT CNC-READY, and lists any
 * unverified geometry. Pure string builders: run them in the rack worker.
 */
import type { Rack } from '@/store/schema';
import type { RackAnalysis } from './analyze';
import { MATERIALS } from './materials';

export const RACK_STAMP = 'PLANNING ONLY — NOT CNC-READY. Verify every dimension against the actual parts before cutting.';

const f = (n: number) => (Math.round(n * 10) / 10).toString();
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function rackSvg(rack: Rack, a: RackAnalysis): string {
  const W = rack.widthMm, D = rack.depthMm;
  const m = 60; // margin for dimensions and notes
  const notesH = 40 + 14 * (a.unverified.length + 3);
  const vw = W + 2 * m, vh = D + 2 * m + notesH;
  // SVG y grows downward: panel +y (north) is drawn at the top.
  const X = (x: number) => m + x + W / 2;
  const Y = (y: number) => m + D / 2 - y;
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${f(vw)}mm" height="${f(vh)}mm" viewBox="0 0 ${f(vw)} ${f(vh)}" font-family="sans-serif">`);
  out.push(`<title>Amplifier rack template</title><rect x="${m}" y="${m}" width="${f(W)}" height="${f(D)}" fill="none" stroke="#000" stroke-width="0.8"/>`);
  // Overall dimensions.
  out.push(`<line x1="${m}" y1="${m - 20}" x2="${f(m + W)}" y2="${m - 20}" stroke="#000" stroke-width="0.3"/><text x="${f(m + W / 2)}" y="${m - 24}" font-size="10" text-anchor="middle">${f(W)} mm</text>`);
  out.push(`<line x1="${m - 20}" y1="${m}" x2="${m - 20}" y2="${f(m + D)}" stroke="#000" stroke-width="0.3"/><text x="${m - 24}" y="${f(m + D / 2)}" font-size="10" text-anchor="middle" transform="rotate(-90 ${m - 24} ${f(m + D / 2)})">${f(D)} mm</text>`);
  for (const c of rack.channels) {
    const pts = c.points.map((p) => `${f(X(p.x))},${f(Y(p.y))}`).join(' ');
    out.push(`<polyline points="${pts}" fill="none" stroke="#2563eb" stroke-opacity="0.35" stroke-width="${f(c.widthMm)}" stroke-linejoin="round" stroke-linecap="round"/>`);
    out.push(`<polyline points="${pts}" fill="none" stroke="#2563eb" stroke-width="0.4" stroke-dasharray="4 2"/>`);
  }
  for (const fp of a.footprints) {
    const p = rack.placements.find((x) => x.id === fp.id)!;
    const b = fp.body;
    out.push(`<rect x="${f(X(b.x0))}" y="${f(Y(b.y1))}" width="${f(b.x1 - b.x0)}" height="${f(b.y1 - b.y0)}" fill="none" stroke="${fp.verifiedGeometry ? '#000' : '#d97706'}" stroke-width="0.6" ${p.recessMm ? 'stroke-dasharray="6 3"' : ''}/>`);
    out.push(`<text x="${f(X((b.x0 + b.x1) / 2))}" y="${f(Y((b.y0 + b.y1) / 2))}" font-size="9" text-anchor="middle">${esc(p.label)}${fp.verifiedGeometry ? '' : ' (EST.)'}${p.recessMm ? ` · recess ${f(p.recessMm)}` : ''}</text>`);
    out.push(`<text x="${f(X((b.x0 + b.x1) / 2))}" y="${f(Y((b.y0 + b.y1) / 2) + 11)}" font-size="7" text-anchor="middle">${f(fp.w)} × ${f(fp.l)} @ (${f(p.xMm)}, ${f(p.yMm)})</text>`);
    if (p.holePattern) {
      const sx = (p.rotation % 180 === 0 ? p.holePattern.spacingXMm : p.holePattern.spacingYMm) / 2;
      const sy = (p.rotation % 180 === 0 ? p.holePattern.spacingYMm : p.holePattern.spacingXMm) / 2;
      for (const [dx, dy] of [[-sx, -sy], [sx, -sy], [sx, sy], [-sx, sy]] as const)
        out.push(`<circle cx="${f(X(p.xMm + dx))}" cy="${f(Y(p.yMm + dy))}" r="${f(p.holePattern.holeDiaMm / 2)}" fill="none" stroke="#000" stroke-width="0.4"/>`);
    }
  }
  const ny = m + D + 30;
  const notes = [
    `Material: ${MATERIALS[rack.material].label} ${rack.thicknessMm} mm · standoff ${rack.standoffMm} mm · ${rack.orientation === 'false_floor' ? 'false floor' : 'side wall'}`,
    RACK_STAMP,
    a.unverified.length ? 'Unverified geometry (orange / EST.):' : 'All part dimensions are manufacturer or user-measured.',
    ...a.unverified.map((u) => `• ${u}`),
  ];
  notes.forEach((n, i) => out.push(`<text x="${m}" y="${ny + i * 14}" font-size="${i === 1 ? 10 : 9}" ${i === 1 ? 'font-weight="bold"' : ''}>${esc(n)}</text>`));
  out.push('</svg>');
  return out.join('\n');
}

export function rackDxf(rack: Rack, a: RackAnalysis): string {
  const out: (string | number)[] = [];
  const push = (...kv: (string | number)[]) => out.push(...kv);
  const line = (layer: string, x1: number, y1: number, x2: number, y2: number) => push(0, 'LINE', 8, layer, 10, x1.toFixed(3), 20, y1.toFixed(3), 30, 0, 11, x2.toFixed(3), 21, y2.toFixed(3), 31, 0);
  const rect = (layer: string, x0: number, y0: number, x1: number, y1: number) => {
    line(layer, x0, y0, x1, y0); line(layer, x1, y0, x1, y1); line(layer, x1, y1, x0, y1); line(layer, x0, y1, x0, y0);
  };
  const text = (layer: string, x: number, y: number, h: number, s: string) => push(0, 'TEXT', 8, layer, 10, x.toFixed(3), 20, y.toFixed(3), 30, 0, 40, h, 1, s.replace(/[\r\n]/g, ' '));
  push(0, 'SECTION', 2, 'HEADER', 9, '$INSUNITS', 70, 4, 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
  rect('PANEL', -rack.widthMm / 2, -rack.depthMm / 2, rack.widthMm / 2, rack.depthMm / 2);
  for (const fp of a.footprints) {
    const p = rack.placements.find((x) => x.id === fp.id)!;
    rect(p.recessMm ? 'POCKET' : fp.verifiedGeometry ? 'PARTS' : 'PARTS_ESTIMATED', fp.body.x0, fp.body.y0, fp.body.x1, fp.body.y1);
    text('TEXT', fp.body.x0 + 4, fp.body.y0 + 4, 8, `${p.label}${fp.verifiedGeometry ? '' : ' (EST.)'}`);
    if (p.holePattern) {
      const sx = (p.rotation % 180 === 0 ? p.holePattern.spacingXMm : p.holePattern.spacingYMm) / 2;
      const sy = (p.rotation % 180 === 0 ? p.holePattern.spacingYMm : p.holePattern.spacingXMm) / 2;
      for (const [dx, dy] of [[-sx, -sy], [sx, -sy], [sx, sy], [-sx, sy]] as const) push(0, 'CIRCLE', 8, 'HOLES', 10, (p.xMm + dx).toFixed(3), 20, (p.yMm + dy).toFixed(3), 30, 0, 40, (p.holePattern.holeDiaMm / 2).toFixed(3));
    }
  }
  for (const c of rack.channels) for (let i = 0; i + 1 < c.points.length; i++) line('CHANNEL_CENTERLINE', c.points[i]!.x, c.points[i]!.y, c.points[i + 1]!.x, c.points[i + 1]!.y);
  text('NOTES', -rack.widthMm / 2, -rack.depthMm / 2 - 30, 12, RACK_STAMP);
  if (a.unverified.length) text('NOTES', -rack.widthMm / 2, -rack.depthMm / 2 - 50, 10, `Unverified: ${a.unverified.join('; ')}`.slice(0, 250));
  push(0, 'ENDSEC', 0, 'EOF');
  return out.join('\n');
}
