'use client';
/**
 * Top-down rack editor (1:1 mm in an SVG viewBox). Drag parts with the
 * pointer, or select and use the keyboard: arrows move one grid step
 * (Shift ×10), R rotates 90°, Delete removes. Positions snap to the grid
 * and are committed once per gesture, so a drag is one build revision.
 */
import { useRef, useState } from 'react';
import type { Rack, RackPlacement } from '@/store/schema';
import { footprint, gridPositions, overlaps, snap, type RackAnalysis } from '@/rack/analyze';

interface Props {
  rack: Rack;
  analysis: RackAnalysis;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onMove: (id: string, x: number, y: number) => void;
  onRotate: (id: string) => void;
  onRemove: (id: string) => void;
}

export function RackCanvas({ rack, analysis, selected, onSelect, onMove, onRotate, onRemove }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number; x: number; y: number } | null>(null);
  const W = rack.widthMm, D = rack.depthMm;
  const pad = Math.max(W, D) * 0.06;

  /** Screen → panel mm (panel +y is up on screen). */
  const toPanel = (e: React.PointerEvent) => {
    const s = svg.current!;
    const pt = s.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(s.getScreenCTM()!.inverse());
    return { x: p.x, y: -p.y };
  };

  const colliding = new Set<string>();
  for (const a of analysis.footprints) for (const b of analysis.footprints) if (a.id !== b.id && overlaps(a.body, b.body)) colliding.add(a.id);

  const parts: RackPlacement[] = rack.placements.map((p) => (drag && drag.id === p.id ? { ...p, xMm: drag.x, yMm: drag.y } : p));

  const onKey = (e: React.KeyboardEvent) => {
    const p = rack.placements.find((x) => x.id === selected);
    if (!p) return;
    const step = rack.gridMm * (e.shiftKey ? 10 : 1);
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[e.key]) {
      e.preventDefault();
      onMove(p.id, snap(p.xMm + moves[e.key]![0], rack.gridMm), snap(p.yMm + moves[e.key]![1], rack.gridMm));
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      onRotate(p.id);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      onRemove(p.id);
    } else if (e.key === 'Escape') onSelect(null);
  };

  const g = rack.gridMm * 10;
  const gridLines = [
    ...gridPositions(W, g).map((x, i) => <line key={`x${i}`} x1={x} y1={-D / 2} x2={x} y2={D / 2} />),
    ...gridPositions(D, g).map((y, i) => <line key={`y${i}`} x1={-W / 2} y1={y} x2={W / 2} y2={y} />),
  ];

  return (
    <svg
      ref={svg}
      id="ctl-rack-canvas"
      role="application"
      aria-label={`Rack layout ${W} by ${D} millimetres. Select a part, then use arrow keys to move, R to rotate, Delete to remove.`}
      tabIndex={0}
      onKeyDown={onKey}
      viewBox={`${-W / 2 - pad} ${-D / 2 - pad} ${W + 2 * pad} ${D + 2 * pad}`}
      className="h-full w-full touch-none select-none rounded-lg bg-[#0b0f14] outline-none focus-visible:ring-2 focus-visible:ring-teal"
      data-parts={rack.placements.length}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onSelect(null);
      }}
      onPointerMove={(e) => {
        if (!drag) return;
        const p = toPanel(e);
        setDrag({ ...drag, x: snap(p.x - drag.dx, rack.gridMm), y: snap(p.y - drag.dy, rack.gridMm) });
      }}
      onPointerUp={() => {
        if (drag) onMove(drag.id, drag.x, drag.y);
        setDrag(null);
      }}
      onPointerCancel={() => setDrag(null)}
    >
      {/* Panel-space group: y flipped so +y (north) is up. */}
      <g transform="scale(1,-1)">
        <rect x={-W / 2} y={-D / 2} width={W} height={D} fill="#151b23" stroke="#3a4452" strokeWidth={2} />
        <g stroke="#1f2833" strokeWidth={1}>{gridLines}</g>
        {analysis.standoffs.map((st, i) => (
          <rect key={`s${i}`} data-standoff x={st.x - 8} y={st.y - 8} width={16} height={16} fill="none" stroke="#6b7280" strokeWidth={2} />
        ))}
        {rack.channels.map((c) => (
          <polyline key={c.id} data-channel={c.id} points={c.points.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#2563eb" strokeOpacity={0.45} strokeWidth={c.widthMm} strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {parts.map((p) => {
          const f = footprint(p);
          const sel = p.id === selected;
          const bad = colliding.has(p.id);
          return (
            <g key={p.id} data-part={p.id} data-x={p.xMm} data-y={p.yMm} data-rotation={p.rotation}>
              {p.ventClearanceMm > 0 && <rect x={f.vent.x0} y={f.vent.y0} width={f.vent.x1 - f.vent.x0} height={f.vent.y1 - f.vent.y0} fill="none" stroke="#19a39e" strokeOpacity={0.35} strokeDasharray="6 6" strokeWidth={1.5} />}
              {p.terminalAccessMm > 0 && <rect x={f.terminal.x0} y={f.terminal.y0} width={f.terminal.x1 - f.terminal.x0} height={f.terminal.y1 - f.terminal.y0} fill="#ff8a18" fillOpacity={0.12} />}
              <rect
                x={f.body.x0}
                y={f.body.y0}
                width={f.w}
                height={f.l}
                rx={4}
                fill={f.verifiedGeometry ? '#3a4452' : '#3b2f1d'}
                stroke={bad ? '#ef4444' : sel ? '#19e0d8' : f.verifiedGeometry ? '#9ca3af' : '#f59e0b'}
                strokeWidth={sel || bad ? 4 : 2}
                strokeDasharray={p.recessMm ? '10 6' : undefined}
                className="cursor-grab"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.currentTarget.ownerSVGElement as SVGSVGElement).setPointerCapture(e.pointerId);
                  onSelect(p.id);
                  const at = toPanel(e);
                  setDrag({ id: p.id, dx: at.x - p.xMm, dy: at.y - p.yMm, x: p.xMm, y: p.yMm });
                }}
              />
              <text x={p.xMm} y={-p.yMm} transform="scale(1,-1)" textAnchor="middle" dominantBaseline="middle" fontSize={Math.max(10, Math.min(f.w, f.l) / 7)} fill="#e5e7eb" pointerEvents="none">
                {p.label.slice(0, 24)}
                {f.verifiedGeometry ? '' : ' (est.)'}
              </text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
