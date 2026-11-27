'use client';
import { useMemo } from 'react';
import { Background, Controls, MarkerType, Position, ReactFlow, type Edge, type Node } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { wireLabel, type Derived } from '@/store/derive';
import type { Project } from '@/store/schema';

const nodeStyle = (accent: string) => ({
  background: '#080b0f',
  color: '#fafafa',
  border: `1px solid ${accent}`,
  borderRadius: 6,
  fontSize: 11,
  padding: 6,
  width: 150,
});

/** Auto-generated power / ground schematic (AA-213), rebuilt from derived state. */
export function WiringDiagram({ project, d }: { project: Project; d: Derived }) {
  const { nodes, edges } = useMemo(() => build(project, d), [project, d]);
  return (
    <div className="h-[420px] rounded border border-line">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        fitView
        nodesConnectable={false}
        elementsSelectable={false}
        proOptions={{ hideAttribution: true }}
        forceColorMode="dark"
      >
        <Background color="#263140" gap={16} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}

function build(project: Project, d: Derived): { nodes: Node[]; edges: Edge[] } {
  const e = project.electrical;
  const big3 = d.big3.runs[0]?.awg ?? '2/0×2';
  const n = (id: string, label: string, x: number, y: number, accent = '#263140'): Node => ({
    id,
    position: { x, y },
    data: { label },
    style: nodeStyle(accent),
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
  });
  const edge = (source: string, target: string, label: string, color: string, dashed = false): Edge => ({
    id: `${source}-${target}`,
    source,
    target,
    label,
    style: { stroke: color, strokeWidth: 2, strokeDasharray: dashed ? '5 4' : undefined },
    labelStyle: { fill: '#e5e5e5', fontSize: 10 },
    labelBgStyle: { fill: '#080b0f' },
    markerEnd: { type: MarkerType.ArrowClosed, color },
  });

  const RED = '#ef4444';
  const BLK = '#a3a3a3';
  const nodes: Node[] = [
    n('alt', `Alternator ${e.alternator.ratedAmps} A`, 0, 0, '#ff8a18'),
    n('bat', `Front battery${e.batteries[0] ? ` — ${e.batteries[0].chemistry} ${e.batteries[0].ampHours} Ah` : ''}`, 0, 120, '#ff8a18'),
    n('chassis', project.vehicle.hasBatteryMonitorSensor ? 'Chassis (via battery sensor)' : 'Chassis ground', 0, 260),
    n('fuse', `Main fuse ${d.mainWire.runs > 1 ? `${d.mainWire.runs}× ` : ''}${d.mainFuse?.fuseAmps ?? '—'} A`, 230, 120, RED),
    n('dist', 'Fused distribution', 460, 120, '#087d79'),
  ];
  const edges: Edge[] = [
    edge('alt', 'bat', `Big 3: ${big3} AWG`, RED),
    edge('bat', 'chassis', `Big 3: ${big3} AWG`, BLK, true),
    edge('bat', 'fuse', '≤18" to fuse', RED),
    edge('fuse', 'dist', `${wireLabel(d.mainWire.awg, d.mainWire.runs)} · ${e.powerRunFt} ft`, RED),
  ];

  e.batteries.slice(1).forEach((b, i) => {
    const id = `rbat${i}`;
    nodes.push(n(id, `${b.label} — ${b.chemistry} ${b.ampHours} Ah`, 460, -20 - i * 70, '#ff8a18'));
    edges.push(edge('dist', id, 'bank tie (fused both ends)', RED, true));
  });

  d.branches.forEach((br, i) => {
    const id = `amp${i}`;
    const y = 60 + i * 110;
    nodes.push(n(id, `${br.label} · ${br.fullTiltAmps.toFixed(0)} A peak`, 700, y, '#087d79'));
    edges.push(edge('dist', id, `${wireLabel(br.awg, br.runs)} · ${br.fuseAmps ?? '—'} A`, RED));
    nodes.push(n(`${id}g`, 'Local chassis ground', 920, y));
    edges.push(edge(id, `${id}g`, `${wireLabel(br.awg, br.runs)} · ${e.groundRunFt} ft`, BLK, true));
  });

  return { nodes, edges };
}
