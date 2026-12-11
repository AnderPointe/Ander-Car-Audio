'use client';
/**
 * Procedural, clean-room vehicle hull built from a class shell. Every
 * node is in metres (1 unit = 1 m), Y-up, forward −Z. Standard ANCHOR_*
 * and COLLIDER_* nodes are emitted as named, invisible Object3Ds so later
 * GLB assets can replace the hull without changing any placement code.
 */
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import type { VehiclePreset } from '@/garage/presets';
import type { OpenPanels, Rig } from '@/garage/rig';
import type { PaintPreset } from '@/store/useGarageStore';

const M = 0.001;
type V3 = [number, number, number];
const mv = (v: V3): V3 => [v[0] * M, v[1] * M, v[2] * M];

/** Damped hinge: rotates its children toward `open ? angle : 0` about one axis. */
function Hinge({ position, axis, angle, open, children }: { position: V3; axis: 'x' | 'y'; angle: number; open: boolean; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const target = open ? angle : 0;
    g.rotation[axis] = THREE.MathUtils.damp(g.rotation[axis], target, 5, Math.min(dt, 0.1));
  });
  return (
    <group ref={ref} position={position}>
      {children}
    </group>
  );
}

function paintProps(paint: PaintPreset) {
  if (paint === 'matte') return { metalness: 0.15, roughness: 0.7, clearcoat: 0 };
  if (paint === 'gloss') return { metalness: 0.1, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 };
  return { metalness: 0.75, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 };
}

interface Props {
  preset: VehiclePreset;
  rig: Rig;
  panels: OpenPanels;
  paintHex: string;
  paint: PaintPreset;
  showHoodLabels: boolean;
  onGroundBolt: () => void;
  children?: React.ReactNode;
}

export function VehicleRig({ preset, rig, panels, paintHex, paint, showHoodLabels, onGroundBolt, children }: Props) {
  const s = preset.shell;
  const L = s.length * M, W = s.width * M, H = s.height * M;
  const belt = s.beltHeight * M, floor = s.floorHeight * M;
  const gc = s.wheelDia * 0.3 * M; // body bottom (visual)
  const front = -L / 2, rear = L / 2;
  const zH = front + s.hoodLength * M; // firewall
  const zD = zH + 1.15; // B-pillar
  const truck = preset.style === 'truck';
  const sedan = preset.style === 'sedan';
  const zCab = truck ? rear - s.rearLength * M : rear; // cab/cabin rear
  const zRoofEnd = sedan ? rear - s.rearLength * M + 0.25 : zCab;
  const wallT = 0.06;

  const paintMat = <meshPhysicalMaterial color={paintHex} {...paintProps(paint)} />;
  const glass = <meshPhysicalMaterial color="#0b1016" metalness={0.3} roughness={0.05} transparent opacity={0.5} />;
  const trim = <meshStandardMaterial color="#121418" roughness={0.6} />;

  // Tyre face sits 3 cm proud of the body side: coplanar faces z-fight (speckled wheels).
  const wheelX = W / 2 - 0.11;
  const wheelR = (s.wheelDia * M) / 2;
  const wheelZs = [-s.wheelbase * M / 2, s.wheelbase * M / 2];
  const sideH = belt - gc;
  const glassH = H - belt - 0.08;
  const wsRun = 0.75; // windshield horizontal run

  return (
    <group name={`VEHICLE_${preset.id}`}>
      {/* Wheels */}
      {wheelZs.flatMap((z) =>
        [-1, 1].map((side) => (
          <group key={`${z}-${side}`} position={[side * wheelX, wheelR, z]} rotation={[0, 0, Math.PI / 2]}>
            <mesh castShadow>
              <cylinderGeometry args={[wheelR, wheelR, 0.28, 40]} />
              <meshStandardMaterial color="#0c0c0d" roughness={0.9} />
            </mesh>
            <mesh position={[0, -side * 0.152, 0]}>
              <cylinderGeometry args={[wheelR * 0.62, wheelR * 0.62, 0.01, 32]} />
              <meshStandardMaterial color="#9aa1a9" metalness={0.9} roughness={0.25} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
            </mesh>
          </group>
        )),
      )}

      {/* Floor pan (cabin + cargo) */}
      <mesh position={[0, floor - 0.03, (zH + rear) / 2]} receiveShadow>
        <boxGeometry args={[W - 2 * wallT, 0.06, rear - zH]} />
        <meshStandardMaterial color="#1a1c20" roughness={0.95} />
      </mesh>

      {/* Front bumper + fenders + firewall (engine bay stays open under the hood) */}
      <RoundedBox args={[W, belt * 0.55, 0.18]} radius={0.05} position={[0, gc + belt * 0.275, front + 0.09]} castShadow>{paintMat}</RoundedBox>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (W / 2 - wallT / 2), gc + sideH / 2, (front + zH) / 2]} castShadow>
          <boxGeometry args={[wallT, sideH, zH - front]} />
          {paintMat}
        </mesh>
      ))}
      <mesh position={[0, (gc + belt) / 2, zH]}>
        <boxGeometry args={[W - 2 * wallT, belt - gc, 0.04]} />
        {trim}
      </mesh>

      {/* Hood: hinge at the firewall, front edge lifts */}
      <Hinge position={[0, belt, zH]} axis="x" angle={1.3} open={panels.hood}>
        <RoundedBox name="PANEL_HOOD" args={[W - 0.04, 0.04, zH - front - 0.02]} radius={0.015} position={[0, 0, -(zH - front) / 2]} castShadow>{paintMat}</RoundedBox>
      </Hinge>

      {/* Engine bay contents (illustrative, estimated positions) */}
      <mesh position={[0, floor + 0.25, front + (zH - front) * 0.55]} castShadow>
        <boxGeometry args={[W * 0.45, 0.45, (zH - front) * 0.5]} />
        <meshStandardMaterial color="#2a2d33" metalness={0.6} roughness={0.45} />
      </mesh>
      <mesh position={mv(rig.anchors.ANCHOR_ALT_MOUNT.position)} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.085, 0.085, 0.16, 28]} />
        <meshStandardMaterial color="#b9bec4" metalness={0.85} roughness={0.3} />
      </mesh>
      <mesh position={mv(rig.anchors.ANCHOR_BATTERY_PRIMARY.position)} castShadow>
        <boxGeometry args={[0.28, 0.2, 0.18]} />
        <meshStandardMaterial color="#1b1d21" roughness={0.6} />
      </mesh>
      <mesh
        name="MARKER_GROUND_BOLT_1"
        position={mv(rig.anchors.ANCHOR_GROUND_BOLT_1.position)}
        onClick={(e) => {
          e.stopPropagation();
          onGroundBolt();
        }}
        onPointerOver={() => (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <sphereGeometry args={[0.035, 20, 20]} />
        <meshStandardMaterial color="#ff8a18" emissive="#ff8a18" emissiveIntensity={3} toneMapped={false} />
      </mesh>
      {showHoodLabels && (
        <>
          <Html position={mv(rig.anchors.ANCHOR_ALT_MOUNT.position)} center distanceFactor={2.6} className="pointer-events-none select-none whitespace-nowrap rounded bg-black/75 px-1.5 py-0.5 text-[10px] text-neutral-300">
            Alternator · est. position
          </Html>
          <Html position={mv(rig.anchors.ANCHOR_BATTERY_PRIMARY.position)} center distanceFactor={2.6} className="pointer-events-none select-none whitespace-nowrap rounded bg-black/75 px-1.5 py-0.5 text-[10px] text-neutral-300">
            Battery · est. position
          </Html>
          <Html position={mv(rig.anchors.ANCHOR_GROUND_BOLT_1.position)} center distanceFactor={2.6} className="pointer-events-none select-none whitespace-nowrap rounded bg-black/75 px-1.5 py-0.5 text-[10px] text-orange">
            Chassis ground · click
          </Html>
        </>
      )}

      {/* Windshield */}
      <mesh position={[0, (belt + H) / 2, zH + wsRun / 2]} rotation={[-Math.atan2(wsRun, H - belt), 0, 0]}>
        <boxGeometry args={[W - 0.12, Math.hypot(wsRun, H - belt), 0.01]} />
        {glass}
      </mesh>

      {/* Roof */}
      <RoundedBox args={[W - 0.08, 0.06, zRoofEnd - (zH + wsRun)]} radius={0.025} position={[0, H - 0.03, (zH + wsRun + zRoofEnd) / 2]} castShadow>{paintMat}</RoundedBox>

      {/* Dash + head unit */}
      <mesh position={[0, belt - 0.12, zH + 0.25]}>
        <boxGeometry args={[W - 0.2, 0.22, 0.4]} />
        {trim}
      </mesh>
      <mesh position={mv(rig.anchors.ANCHOR_DASH_HU.position)}>
        <boxGeometry args={[0.24, 0.14, 0.02]} />
        <meshStandardMaterial color="#0a0f14" emissive="#19a39e" emissiveIntensity={1.6} toneMapped={false} />
      </mesh>

      {/* Front doors: hinge at the A-pillar, swing outward */}
      {[-1, 1].map((side) => (
        <Hinge key={side} position={[side * (W / 2 - wallT / 2), 0, zH + 0.05]} axis="y" angle={side * 1.05} open={panels.doors}>
          <group name={side < 0 ? 'PANEL_DOOR_FL' : 'PANEL_DOOR_FR'} rotation={[0, 0, 0]}>
            <mesh position={[0, gc + sideH / 2, (zD - zH) / 2]} castShadow>
              <boxGeometry args={[wallT, sideH, zD - zH - 0.02]} />
              {paintMat}
            </mesh>
            <mesh position={[0, belt + glassH / 2, (zD - zH) / 2 + 0.1]}>
              <boxGeometry args={[0.01, glassH, zD - zH - 0.3]} />
              {glass}
            </mesh>
            {/* Door pod (illustrative) */}
            <mesh position={[-side * 0.035, gc + sideH * 0.35, (zD - zH) * 0.55]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.09, 0.09, 0.02, 32]} />
              <meshStandardMaterial color="#16181c" emissive="#19a39e" emissiveIntensity={0.6} toneMapped={false} />
            </mesh>
          </group>
        </Hinge>
      ))}

      {/* Rear body sides: lower panel + glass (SUV/crossover/truck cab) */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * (W / 2 - wallT / 2), gc + sideH / 2, (zD + rear) / 2]} castShadow>
            <boxGeometry args={[wallT, sideH, rear - zD]} />
            {paintMat}
          </mesh>
          <mesh position={[side * (W / 2 - wallT / 2), belt + glassH / 2, (zD + zRoofEnd) / 2]}>
            <boxGeometry args={[0.01, glassH, Math.max(zRoofEnd - zD - 0.05, 0.05)]} />
            {glass}
          </mesh>
        </group>
      ))}

      {/* Rear seat (illustrative) */}
      <mesh position={[0, floor + 0.25, zD + 0.45]}>
        <boxGeometry args={[W - 0.3, 0.45, 0.55]} />
        <meshStandardMaterial color="#232529" roughness={0.9} />
      </mesh>

      {/* Rear access panel */}
      {preset.rearPanel === 'liftgate' && (
        <>
          <RoundedBox args={[W, belt * 0.35, 0.16]} radius={0.04} position={[0, gc + belt * 0.175, rear - 0.08]} castShadow>{paintMat}</RoundedBox>
          <Hinge position={[0, H - 0.02, rear - 0.05]} axis="x" angle={-1.45} open={panels.liftgate}>
            <group name="PANEL_LIFTGATE">
              <mesh position={[0, -(H - belt) / 2, 0]} castShadow>
                <boxGeometry args={[W - 0.08, H - belt - 0.02, 0.05]} />
                {glass}
              </mesh>
              <mesh position={[0, -(H - belt) - (belt - gc - belt * 0.35) / 2, 0]} castShadow>
                <boxGeometry args={[W - 0.08, belt - gc - belt * 0.35, 0.06]} />
                {paintMat}
              </mesh>
            </group>
          </Hinge>
        </>
      )}
      {preset.rearPanel === 'trunk' && (
        <>
          {/* Rear glass from roof end down to the trunk opening */}
          <mesh position={[0, (belt + H) / 2, zRoofEnd + 0.3]} rotation={[Math.atan2(0.6, H - belt), 0, 0]}>
            <boxGeometry args={[W - 0.14, Math.hypot(0.6, H - belt), 0.01]} />
            {glass}
          </mesh>
          <RoundedBox args={[W, belt - gc, 0.14]} radius={0.04} position={[0, (gc + belt) / 2, rear - 0.07]} castShadow>{paintMat}</RoundedBox>
          <Hinge position={[0, belt, zRoofEnd + 0.6]} axis="x" angle={-1.1} open={panels.liftgate}>
            <RoundedBox name="PANEL_TRUNK" args={[W - 0.04, 0.04, rear - zRoofEnd - 0.62]} radius={0.015} position={[0, 0, (rear - zRoofEnd - 0.6) / 2]} castShadow>{paintMat}</RoundedBox>
          </Hinge>
        </>
      )}
      {preset.rearPanel === 'tailgate' && (
        <>
          {/* Cab back wall: goes see-through when the rear is "open" so the under/behind-seat zone is visible */}
          <mesh position={[0, (gc + H) / 2, zCab]}>
            <boxGeometry args={[W - 2 * wallT, H - gc, 0.04]} />
            <meshPhysicalMaterial color={panels.liftgate ? '#0b1016' : paintHex} transparent opacity={panels.liftgate ? 0.25 : 1} {...paintProps(paint)} />
          </mesh>
          <mesh position={[0, floor + 0.05, (zCab + rear) / 2]} receiveShadow>
            <boxGeometry args={[W - 2 * wallT, 0.04, rear - zCab]} />
            <meshStandardMaterial color="#101113" roughness={1} />
          </mesh>
          <Hinge position={[0, floor + 0.05, rear - 0.03]} axis="x" angle={1.5} open={panels.liftgate}>
            <mesh name="PANEL_TAILGATE" position={[0, (belt - floor) / 2, 0]} castShadow>
              <boxGeometry args={[W - 0.08, belt - floor, 0.05]} />
              {paintMat}
            </mesh>
          </Hinge>
        </>
      )}

      {/* Standard anchor nodes (invisible) */}
      {Object.entries(rig.anchors).map(([name, a]) => (
        <object3D key={name} name={name} position={mv(a.position)} userData={{ estimated: a.estimated }} />
      ))}
      {/* Standard collider volumes (invisible; cargo bounds are drawn by the audio overlay) */}
      {Object.entries(rig.colliders).map(([name, c]) => (
        <mesh key={name} name={name} position={mv(c.center)} visible={false} userData={{ estimated: c.estimated }}>
          <boxGeometry args={mv(c.size)} />
          <meshBasicMaterial />
        </mesh>
      ))}

      {children}
    </group>
  );
}
