'use client';
/**
 * Live audio layer inside the vehicle rig: the parametric enclosure from
 * the geometry worker (snapped to ANCHOR_TRUNK_FLOOR), dimensional proxies
 * for selected catalog parts, the cargo envelope coloured by clearance
 * state, and Demo Mode cone motion. Nothing here computes engineering
 * values — it only draws what the engine and worker already produced.
 */
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { EnclosureGeometry, FitResult } from '@/engine';
import type { ComponentProxy } from '@/catalog/catalog';
import { demoOffsetMm, type ClearanceState, type Rig } from '@/garage/rig';
import type { EnclosureFinish } from '@/store/useGarageStore';
import type { Rack } from '@/store/schema';
import { RackModel } from './RackModel';

const M = 0.001;

export const CLEARANCE_COLOR: Record<ClearanceState, string> = { clear: '#22c55e', clip: '#ef4444', estimated: '#f59e0b' };

function CargoEnvelope({ rig, state }: { rig: Rig; state: ClearanceState }) {
  const c = rig.colliders.COLLIDER_CARGO_BOUNDS;
  const dashed = state === 'estimated';
  const lines = useMemo(() => {
    const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(c.size[0] * M, c.size[1] * M, c.size[2] * M));
    const mat = dashed
      ? new THREE.LineDashedMaterial({ color: CLEARANCE_COLOR[state], dashSize: 0.05, gapSize: 0.035, toneMapped: false })
      : new THREE.LineBasicMaterial({ color: CLEARANCE_COLOR[state], toneMapped: false });
    const seg = new THREE.LineSegments(geo, mat);
    if (dashed) seg.computeLineDistances();
    return seg;
  }, [c.size, dashed, state]);
  return (
    <group name="CARGO_ENVELOPE" position={[c.center[0] * M, c.center[1] * M, c.center[2] * M]} userData={{ clearance: state }}>
      <primitive object={lines} />
      <mesh>
        <boxGeometry args={[c.size[0] * M, c.size[1] * M, c.size[2] * M]} />
        <meshBasicMaterial color={CLEARANCE_COLOR[state]} transparent opacity={0.05} depthWrite={false} />
      </mesh>
    </group>
  );
}

function finishMaterial(finish: EnclosureFinish, panelName: string, led: string) {
  if (finish === 'acrylic_window' && panelName === 'Top')
    return <meshPhysicalMaterial color="#cfe9ff" transparent opacity={0.28} roughness={0.05} emissive={led} emissiveIntensity={0.35} />;
  switch (finish) {
    case 'pearl_white':
      return <meshPhysicalMaterial color="#efece4" metalness={0.25} roughness={0.28} clearcoat={1} />;
    case 'bedliner':
      return <meshStandardMaterial color="#1c1d20" roughness={1} />;
    case 'carpet':
    case 'acrylic_window':
      return <meshStandardMaterial color="#2b2c30" roughness={1} />;
    default:
      return <meshStandardMaterial color="#a8865a" roughness={0.85} />;
  }
}

function Cone({ position, diameterMm, amplitudeMm, demo }: { position: [number, number, number]; diameterMm: number; amplitudeMm: number; demo: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.position.z = demo ? demoOffsetMm(amplitudeMm, clock.elapsedTime) * M : 0;
  });
  const r = (diameterMm * M) / 2;
  return (
    <group position={position}>
      <group ref={ref}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -r * 0.18]}>
          <coneGeometry args={[r * 0.98, r * 0.36, 48, 1, true]} />
          <meshStandardMaterial color="#131416" roughness={0.55} side={THREE.DoubleSide} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.004]}>
          <cylinderGeometry args={[r * 0.28, r * 0.28, 0.02, 32]} />
          <meshStandardMaterial color="#1d1f22" metalness={0.4} roughness={0.3} />
        </mesh>
      </group>
      {/* Surround ring stays fixed */}
      <mesh position={[0, 0, 0.006]}>
        <torusGeometry args={[r * 0.98, 0.012, 12, 64]} />
        <meshStandardMaterial color="#0d0e10" roughness={0.8} />
      </mesh>
    </group>
  );
}

interface Props {
  rig: Rig;
  geometry: EnclosureGeometry | null;
  fit: FitResult;
  clearance: ClearanceState;
  proxies: ComponentProxy[];
  finish: EnclosureFinish;
  ledHex: string;
  demo: boolean;
  amplitudeMm: number;
  rack: Rack;
}

export function AudioSlotOverlay({ rig, geometry, fit, clearance, proxies, finish, ledHex, demo, amplitudeMm, rack }: Props) {
  const anchor = rig.anchors.ANCHOR_TRUNK_FLOOR.position;
  const encDepth = geometry ? (fit.rotated ? geometry.bounds[0] : geometry.bounds[2]) : 0;
  const z = (anchor[2] + encDepth / 2 + 12.7) * M;

  return (
    <group name="AUDIO_SLOT_OVERLAY">
      <CargoEnvelope rig={rig} state={clearance} />
      <RackModel rack={rack} rig={rig} encDepthMm={encDepth} />

      {geometry && (
        <group name="ENCLOSURE" position={[anchor[0] * M, anchor[1] * M, z]} rotation={[0, fit.rotated ? Math.PI / 2 : 0, 0]}>
          {geometry.panels.map((p) => (
            <mesh key={p.name} position={p.position.map((v) => v * M) as [number, number, number]} castShadow receiveShadow>
              <boxGeometry args={p.size.map((v) => v * M) as [number, number, number]} />
              {finishMaterial(finish, p.name, ledHex)}
            </mesh>
          ))}
          {geometry.drivers.map((dr, i) => (
            <Cone key={i} position={[dr.position[0] * M, dr.position[1] * M, dr.position[2] * M]} diameterMm={dr.diameterMm} amplitudeMm={amplitudeMm} demo={demo} />
          ))}
          {/* RGB accent strip along the baffle base (emissive → bloom) */}
          <mesh position={[0, 0.012, (geometry.bounds[2] / 2) * M + 0.004]}>
            <boxGeometry args={[geometry.bounds[0] * M * 0.96, 0.008, 0.006]} />
            <meshStandardMaterial color={ledHex} emissive={ledHex} emissiveIntensity={demo ? 4 : 2.2} toneMapped={false} />
          </mesh>
        </group>
      )}

      {/* Dimensional proxies from published sizes, laid out on the cargo floor beside the box. */}
      {geometry &&
        proxies.reduce<{ x: number; els: React.ReactNode[] }>(
          (acc, p, i) => {
            const [sx, sy, sz] = p.sizeMm.map((v) => v * M) as [number, number, number];
            const x = acc.x + sx / 2;
            const pz = z + (encDepth * M) / 2 + 0.08 + sz / 2;
            acc.els.push(
              <group key={p.componentId + i} name={`PROXY_${p.componentId}`} position={[x, anchor[1] * M + sy / 2, pz]}>
                <mesh castShadow>
                  <boxGeometry args={[sx, sy, sz]} />
                  <meshStandardMaterial color="#3a4452" roughness={0.6} metalness={0.2} />
                </mesh>
                <Html center position={[0, sy / 2 + 0.04, 0]} distanceFactor={2} className="pointer-events-none select-none whitespace-nowrap rounded border border-neutral-600 bg-black/80 px-1 text-[9px] font-semibold uppercase tracking-wider text-neutral-300">
                  Proxy · {p.label}
                </Html>
              </group>,
            );
            acc.x = x + sx / 2 + 0.04;
            return acc;
          },
          { x: -((geometry.bounds[0] * M) / 2), els: [] },
        ).els}
    </group>
  );
}
