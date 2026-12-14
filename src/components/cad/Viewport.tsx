'use client';
import { Canvas } from '@react-three/fiber';
import { Edges, Grid, OrbitControls } from '@react-three/drei';
import { mmToSceneM, type EnclosureGeometry, type FitResult } from '@/engine';
import type { ComponentProxy } from '@/catalog/catalog';

interface Props {
  geometry: EnclosureGeometry | null;
  cargoMm: { width: number | null; height: number | null; depth: number | null };
  fit: FitResult;
  proxies?: ComponentProxy[];
}

const m = mmToSceneM;

/**
 * Scene frame: metres, Y-up, vehicle forward = −Z. The enclosure sits at
 * the front of the cargo area and fires rearward (+Z, toward the tailgate).
 */
export default function Viewport({ geometry, cargoMm, fit, proxies = [] }: Props) {
  const known = cargoMm.width && cargoMm.height && cargoMm.depth;
  const edge = fit.fits === false ? '#ef4444' : fit.fits === true ? '#19a39e' : '#a3a3a3';
  const encDepth = geometry ? (fit.rotated ? geometry.bounds[0] : geometry.bounds[2]) : 0;
  const z = known && geometry ? -m(cargoMm.depth!) / 2 + m(encDepth) / 2 + m(12.7) : 0;

  return (
    <Canvas camera={{ position: [1.7, 1.2, 1.9], fov: 42 }} dpr={[1, 2]} frameloop="demand" gl={{ antialias: true }}>
      <color attach="background" args={['#0a0a0a']} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[2, 3, 2]} intensity={1.3} />
      <directionalLight position={[-2, 1.5, -1]} intensity={0.4} color="#19a39e" />
      <Grid infiniteGrid cellSize={0.0254 * 4} sectionSize={0.3048} cellColor="#151b23" sectionColor="#087d79" fadeDistance={7} />

      {known && (
        <mesh position={[0, m(cargoMm.height!) / 2, 0]}>
          <boxGeometry args={[m(cargoMm.width!), m(cargoMm.height!), m(cargoMm.depth!)]} />
          <meshBasicMaterial transparent opacity={0.04} color="#19a39e" depthWrite={false} />
          <Edges color="#ff8a18" />
        </mesh>
      )}

      {geometry && (
        <group position={[0, 0, z]} rotation={[0, fit.rotated ? Math.PI / 2 : 0, 0]}>
          {geometry.panels.map((p) => (
            <mesh key={p.name} position={p.position.map(m) as [number, number, number]}>
              <boxGeometry args={p.size.map(m) as [number, number, number]} />
              {p.material === 'acrylic' ? (
                <meshStandardMaterial color="#cfeaf7" roughness={0.05} metalness={0} transparent opacity={0.28} depthWrite={false} />
              ) : (
                <meshStandardMaterial color="#a8865a" roughness={0.85} />
              )}
              <Edges color={p.material === 'acrylic' ? '#7dd3fc' : edge} />
            </mesh>
          ))}
          {geometry.drivers.map((dr, i) => (
            <mesh key={i} position={[m(dr.position[0]), m(dr.position[1]), m(dr.position[2]) + 0.006]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[m(dr.diameterMm) / 2, m(dr.diameterMm) / 2, 0.012, 48]} />
              <meshStandardMaterial color="#171717" roughness={0.4} metalness={0.3} />
              <Edges color="#19a39e" />
            </mesh>
          ))}
        </group>
      )}

      {/* Dimensional proxies from published sizes, laid out beside the box for scale. Not manufacturer models. */}
      {geometry &&
        proxies.reduce<{ x: number; els: React.ReactNode[] }>(
          (acc, p) => {
            const [sx, sy, sz] = p.sizeMm.map(m) as [number, number, number];
            const x = acc.x + sx / 2;
            acc.els.push(
              <mesh key={p.componentId + acc.els.length} position={[x, sy / 2, z + m(geometry.bounds[2]) / 2 + 0.15 + sz / 2]}>
                <boxGeometry args={[sx, sy, sz]} />
                <meshStandardMaterial color="#3a4452" roughness={0.6} metalness={0.2} />
                <Edges color="#9ca3af" />
              </mesh>,
            );
            acc.x = x + sx / 2 + 0.05;
            return acc;
          },
          { x: -m(geometry.bounds[0]) / 2, els: [] },
        ).els}

      <OrbitControls makeDefault target={[0, 0.2, 0]} minDistance={0.4} maxDistance={6} />
    </Canvas>
  );
}
