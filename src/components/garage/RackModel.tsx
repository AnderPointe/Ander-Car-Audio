'use client';
/**
 * The amplifier rack in the 3D Garage. Positions derive from the same rig
 * anchors and the same placement rules the rack clearance check uses, so
 * the picture and the check agree. Part boxes are dimensional proxies.
 */
import type { Rack } from '@/store/schema';
import type { Rig } from '@/garage/rig';
import { footprint } from '@/rack/analyze';
import { PLANNING } from '@/rack/materials';

const M = 0.001;
const LOOK: Record<Rack['material'], { color: string; metalness: number; roughness: number; opacity?: number }> = {
  mdf: { color: '#8c6a43', metalness: 0, roughness: 0.9 },
  baltic_birch: { color: '#d2b48c', metalness: 0, roughness: 0.75 },
  acrylic: { color: '#cfe9ff', metalness: 0.1, roughness: 0.05, opacity: 0.35 },
  aluminum: { color: '#b9bec4', metalness: 0.9, roughness: 0.3 },
};

export function RackModel({ rack, rig, encDepthMm }: { rack: Rack; rig: Rig; encDepthMm: number }) {
  if (!rack.enabled) return null;
  const look = LOOK[rack.material];
  const anchor = rig.anchors.ANCHOR_TRUNK_FLOOR.position;
  const cargo = rig.colliders.COLLIDER_CARGO_BOUNDS;
  const t = rack.thicknessMm;
  const floor = rack.orientation === 'false_floor';
  // False floor: behind the enclosure, panel north (+y) toward the vehicle front (−Z).
  // Side wall: on the left cargo wall, panel +x toward the vehicle front (−Z), panel +y up.
  const center: [number, number, number] = floor
    ? [0, anchor[1] + rack.standoffMm + t / 2, anchor[2] + 12.7 + encDepthMm + PLANNING.rackGapMm + rack.depthMm / 2]
    : [-cargo.size[0] / 2 + rack.standoffMm + t / 2, anchor[1] + rack.depthMm / 2, cargo.center[2]];
  const rotation: [number, number, number] = floor ? [-Math.PI / 2, 0, 0] : [0, Math.PI / 2, 0];

  return (
    <group name="AMP_RACK" position={center.map((v) => v * M) as [number, number, number]} rotation={rotation}>
      {/* Panel lies in its local XY plane; local +Z is the mounting face normal. */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[rack.widthMm * M, rack.depthMm * M, t * M]} />
        <meshPhysicalMaterial color={look.color} metalness={look.metalness} roughness={look.roughness} transparent={!!look.opacity} opacity={look.opacity ?? 1} />
      </mesh>
      {rack.acrylicAccent.enabled &&
        [
          [0, rack.depthMm / 2, rack.widthMm, 6],
          [0, -rack.depthMm / 2, rack.widthMm, 6],
          [rack.widthMm / 2, 0, 6, rack.depthMm],
          [-rack.widthMm / 2, 0, 6, rack.depthMm],
        ].map(([x, y, w, h], i) => (
          <mesh key={i} position={[x! * M, y! * M, (t / 2 + 2) * M]}>
            <boxGeometry args={[w! * M, h! * M, 4 * M]} />
            <meshStandardMaterial color={rack.acrylicAccent.ledHex} emissive={rack.acrylicAccent.ledHex} emissiveIntensity={3} toneMapped={false} />
          </mesh>
        ))}
      {rack.placements.map((p) => {
        const f = footprint(p);
        const h = p.sizeMm.h;
        const z = t / 2 - p.recessMm + h / 2;
        return (
          <mesh key={p.id} name={`RACK_PART_${p.id}`} position={[p.xMm * M, p.yMm * M, z * M]} castShadow>
            <boxGeometry args={[f.w * M, f.l * M, h * M]} />
            <meshStandardMaterial color={f.verifiedGeometry ? '#3a4452' : '#6b4f1d'} roughness={0.55} metalness={0.25} />
          </mesh>
        );
      })}
    </group>
  );
}
