'use client';
/**
 * The single persistent R3F canvas for the 3D Garage. Loaded with
 * next/dynamic (ssr: false) so other routes never pay for three.js.
 *
 * Scene frame: metres, Y-up, vehicle forward −Z. ACES Filmic tone mapping.
 * Quality steps down (reflections, bloom, DPR) when PerformanceMonitor
 * reports a sustained frame-rate decline.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { CameraControls, ContactShadows, Environment, Lightformer, MeshReflectorMaterial, PerformanceMonitor } from '@react-three/drei';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import * as THREE from 'three';
import type { EnclosureGeometry, FitResult } from '@/engine';
import type { ComponentProxy } from '@/catalog/catalog';
import type { VehiclePreset } from '@/garage/presets';
import { zoneCamera, type ClearanceState, type Rig } from '@/garage/rig';
import { useGarageStore, type LightingPreset } from '@/store/useGarageStore';
import { VehicleRig } from './VehicleRig';
import type { Rack } from '@/store/schema';
import { AudioSlotOverlay } from './AudioSlotOverlay';

export interface ShowroomProps {
  preset: VehiclePreset;
  rig: Rig;
  geometry: EnclosureGeometry | null;
  fit: FitResult;
  clearance: ClearanceState;
  proxies: ComponentProxy[];
  amplitudeMm: number;
  onGroundBolt: () => void;
  onContextLost: () => void;
  rack: Rack;
  /** 'dashboard': transparent background, studio light, ground shadow, no showroom set, no turntable. */
  variant?: 'showroom' | 'dashboard';
  /** Receives the camera controls so outside buttons can zoom and rotate. */
  onControls?: (c: CameraControls | null) => void;
  /** Paint override for this view only (cosmetic). */
  paintOverride?: string;
  /** Dashboard colour scheme (ground ring and light balance). */
  tone?: 'light' | 'dark';
}

const LOOK: Record<LightingPreset, { bg: string; floor: string; fog: [number, number] }> = {
  audio_shop: { bg: '#0d1116', floor: '#1a1d21', fog: [12, 28] },
  midnight_street: { bg: '#05070b', floor: '#121317', fog: [10, 24] },
  clean_studio: { bg: '#cfd4da', floor: '#b8bec5', fog: [14, 30] },
};

function Lighting({ preset }: { preset: LightingPreset }) {
  if (preset === 'midnight_street')
    return (
      <>
        <ambientLight intensity={0.15} />
        <hemisphereLight args={['#6b7da8', '#0b0c0f', 0.35]} />
        <spotLight position={[1.8, 6.5, 0.5]} angle={0.62} penumbra={0.55} intensity={420} color="#ffb46b" castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} />
        <pointLight position={[-4, 1.2, -3]} intensity={6} color="#3b82f6" distance={10} />
        {/* Streetlight pole + lamp head (emissive → bloom) */}
        <mesh position={[3.6, 3.2, 0.5]}>
          <cylinderGeometry args={[0.05, 0.07, 6.4, 12]} />
          <meshStandardMaterial color="#1b1d21" roughness={0.7} />
        </mesh>
        <mesh position={[2.6, 6.45, 0.5]}>
          <boxGeometry args={[2.1, 0.08, 0.3]} />
          <meshStandardMaterial color="#ffcf8f" emissive="#ffb46b" emissiveIntensity={4} toneMapped={false} />
        </mesh>
        <Environment resolution={128} frames={1}>
          <Lightformer form="rect" intensity={4} color="#ffb46b" position={[2, 5, 0]} scale={[3, 0.4, 1]} rotation-x={Math.PI / 2} />
          <Lightformer form="rect" intensity={1.2} color="#3b82f6" position={[-5, 1, -2]} scale={[4, 2, 1]} rotation-y={Math.PI / 2} />
        </Environment>
      </>
    );
  if (preset === 'clean_studio')
    return (
      <>
        <hemisphereLight args={['#ffffff', '#9aa3ad', 1.4]} />
        <directionalLight position={[3, 6, 4]} intensity={2.6} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-5} shadow-camera-right={5} shadow-camera-top={5} shadow-camera-bottom={-5} shadow-bias={-0.0004} />
        <directionalLight position={[-4, 3, -3]} intensity={1.1} />
        <Environment resolution={128} frames={1}>
          <Lightformer form="rect" intensity={2.5} position={[0, 5, 0]} scale={[8, 8, 1]} rotation-x={Math.PI / 2} />
          <Lightformer form="rect" intensity={1.2} position={[6, 2, 0]} scale={[6, 3, 1]} rotation-y={-Math.PI / 2} />
          <Lightformer form="rect" intensity={1.2} position={[-6, 2, 0]} scale={[6, 3, 1]} rotation-y={Math.PI / 2} />
        </Environment>
      </>
    );
  // Custom Audio Shop (default): overhead cool-white LED bars, teal/amber rims, graphite bay walls.
  return (
    <>
      <ambientLight intensity={0.45} />
      <hemisphereLight args={['#dfe9ff', '#1a1d22', 0.9]} />
      <directionalLight position={[1.5, 6, 2]} intensity={3.2} color="#e8f1ff" castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-5} shadow-camera-right={5} shadow-camera-top={5} shadow-camera-bottom={-5} shadow-bias={-0.0004} />
      <pointLight position={[-5, 1.6, 4.5]} intensity={30} color="#19a39e" distance={10} />
      <pointLight position={[5, 1.6, -4.5]} intensity={30} color="#ff8a18" distance={10} />
      <spotLight position={[0, 4.5, 6]} angle={0.5} penumbra={0.6} intensity={60} color="#ffffff" />
      {[-1.4, 0, 1.4].map((x) => (
        <mesh key={x} position={[x, 3.6, 0]}>
          <boxGeometry args={[0.08, 0.04, 6.5]} />
          <meshStandardMaterial color="#e8f1ff" emissive="#e8f1ff" emissiveIntensity={3} toneMapped={false} />
        </mesh>
      ))}
      <mesh position={[0, 2.5, -7.5]} receiveShadow>
        <boxGeometry args={[18, 5, 0.2]} />
        <meshStandardMaterial color="#1a1d22" roughness={0.9} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 8, 2.5, 0]} receiveShadow>
          <boxGeometry args={[0.2, 5, 15]} />
          <meshStandardMaterial color="#16191d" roughness={0.9} />
        </mesh>
      ))}
      <Environment resolution={128} frames={1}>
        {[-1.4, 0, 1.4].map((x) => (
          <Lightformer key={x} form="rect" intensity={5} color="#e8f1ff" position={[x, 4, 0]} scale={[0.3, 7, 1]} rotation-x={Math.PI / 2} />
        ))}
        <Lightformer form="rect" intensity={2} color="#19a39e" position={[-6, 1.5, 3]} scale={[4, 1.5, 1]} rotation-y={Math.PI / 2} />
        <Lightformer form="rect" intensity={1.5} color="#ffffff" position={[0, 2, 7]} scale={[8, 2, 1]} />
        <Lightformer form="rect" intensity={2} color="#ff8a18" position={[6, 1.5, -3]} scale={[4, 1.5, 1]} rotation-y={-Math.PI / 2} />
      </Environment>
    </>
  );
}

/** Minimal studio light for the light dashboard: soft key, fill and reflections, no set pieces. */
function DashboardLighting() {
  return (
    <>
      <hemisphereLight args={['#ffffff', '#d8d4ce', 1.3]} />
      <directionalLight position={[-3, 6, -4]} intensity={2.4} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-4} shadow-camera-right={4} shadow-camera-top={4} shadow-camera-bottom={-4} shadow-bias={-0.0004} shadow-normalBias={0.03} />
      <directionalLight position={[4, 3, 3]} intensity={0.9} />
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={2.2} position={[0, 5, 0]} scale={[8, 8, 1]} rotation-x={Math.PI / 2} />
        <Lightformer form="rect" intensity={1.1} position={[-6, 2, -2]} scale={[6, 3, 1]} rotation-y={Math.PI / 2} />
        <Lightformer form="rect" intensity={0.8} position={[6, 2, 2]} scale={[6, 3, 1]} rotation-y={-Math.PI / 2} />
      </Environment>
    </>
  );
}

function Floor({ color, low }: { color: string; low: boolean }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[40, 40]} />
      {low ? (
        <meshStandardMaterial color={color} roughness={0.85} metalness={0.1} />
      ) : (
        <MeshReflectorMaterial resolution={512} blur={[300, 90]} mixBlur={1} mixStrength={18} roughness={0.85} depthScale={0.8} minDepthThreshold={0.4} maxDepthThreshold={1.3} color={color} metalness={0.4} mirror={0} />
      )}
    </mesh>
  );
}

/** Damped zone transitions + idle exterior turntable. Publishes the pose to the DOM for tests. */
function CameraRig({ preset, variant, onControls }: { preset: VehiclePreset; variant: 'showroom' | 'dashboard'; onControls?: (c: CameraControls | null) => void }) {
  const ref = useRef<CameraControls>(null);
  const zone = useGarageStore((s) => s.activeZone);
  const nonce = useGarageStore((s) => s.cameraNonce);
  const interacting = useRef(false);
  const frame = useRef(0);
  const { gl, size } = useThree();
  // Narrow cards (portrait phones) pull the camera back so the whole vehicle stays in frame.
  const aspect = Math.round((size.width / Math.max(1, size.height)) * 10) / 10;
  const pose = useMemo(() => {
    const p = zoneCamera(zone, preset);
    if (variant !== 'dashboard' || zone !== 'exterior') return p;
    // Reference framing: front three-quarter, slightly above, no turntable.
    const L = preset.shell.length / 1000, H = preset.shell.height / 1000;
    const target: [number, number, number] = [0.4, H * 0.55, -0.3];
    const k = aspect < 1.25 ? Math.min(1.8, 1.25 / Math.max(0.5, aspect)) : 1;
    const base = [-L * 0.9, H * 0.5, -L * 1.22];
    const position = base.map((v, i) => target[i]! + (v - target[i]!) * k) as [number, number, number];
    return { position, target, turntable: false };
  }, [zone, preset, variant, aspect]);

  useEffect(() => {
    onControls?.(ref.current);
    return () => onControls?.(null);
  }, [onControls]);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    interacting.current = false;
    void c.setLookAt(...pose.position, ...pose.target, true);
  }, [pose, nonce]);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const onStart = () => (interacting.current = true);
    c.addEventListener('controlstart', onStart);
    return () => c.removeEventListener('controlstart', onStart);
  }, []);

  useFrame((_, dt) => {
    const c = ref.current;
    if (!c) return;
    if (pose.turntable && !interacting.current) c.azimuthAngle += Math.min(dt, 0.1) * 0.15;
    if (++frame.current % 20 === 0) {
      const p = c.getPosition(new THREE.Vector3());
      const t = c.getTarget(new THREE.Vector3());
      const el = gl.domElement.closest('[data-garage-viewport]');
      el?.setAttribute('data-camera', JSON.stringify({ zone, p: p.toArray().map((v) => +v.toFixed(2)), t: t.toArray().map((v) => +v.toFixed(2)) }));
    }
  });

  return <CameraControls ref={ref} makeDefault smoothTime={0.55} minDistance={1.2} maxDistance={16} maxPolarAngle={Math.PI / 2 - 0.04} />;
}

/**
 * Frame-time probe for hardware acceptance (targets: 60 FPS desktop, ≥30 FPS mobile).
 * Publishes once a second to the viewport's data-perf attribute and #garage-perf
 * without React re-renders, so measuring does not change what is measured.
 */
function PerfProbe({ low }: { low: boolean }) {
  const { gl } = useThree();
  const frames = useRef<number[]>([]);
  const last = useRef(0);
  useFrame((_, dt) => {
    frames.current.push(dt * 1000);
    const now = performance.now();
    if (now - last.current < 1000) return;
    last.current = now;
    const f = frames.current;
    frames.current = [];
    if (f.length < 2) return;
    const total = f.reduce((a, b) => a + b, 0);
    const p95 = [...f].sort((a, b) => a - b)[Math.floor(f.length * 0.95)] ?? 0;
    const data = { fps: Math.round((f.length * 1000) / total), p95ms: Math.round(p95 * 10) / 10, quality: low ? 'reduced' : 'full', dpr: Math.round(gl.getPixelRatio() * 100) / 100 };
    const host = gl.domElement.closest('[data-garage-viewport]');
    host?.setAttribute('data-perf', JSON.stringify(data));
    const el = host?.querySelector('#garage-perf');
    if (el) el.textContent = `${data.fps} FPS · p95 ${data.p95ms} ms · ${data.quality} quality · DPR ${data.dpr}`;
  });
  return null;
}

export default function ShowroomCanvas(props: ShowroomProps) {
  const { preset, rig, geometry, fit, clearance, proxies, amplitudeMm, onGroundBolt, onContextLost, rack, variant = 'showroom', onControls, paintOverride, tone = 'light' } = props;
  const dash = variant === 'dashboard';
  const lighting = useGarageStore((s) => s.lightingPreset);
  const panels = useGarageStore((s) => s.openPanels);
  const finish = useGarageStore((s) => s.finishState);
  const demo = useGarageStore((s) => s.demoMode);
  const zone = useGarageStore((s) => s.activeZone);
  const [low, setLow] = useState(false);
  const [dpr, setDpr] = useState<[number, number] | number>([1, 2]);
  const look = LOOK[lighting];
  // R3F deliberately drops the WebGL context when the canvas unmounts (e.g. switching to the
  // rack tab). Only a loss while we are still mounted is a real GPU/driver failure.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    // Coarse-pointer (phone/tablet) devices start in the lighter profile for the 30 FPS mobile target.
    if (window.matchMedia?.('(pointer: coarse)').matches) {
      setLow(true);
      setDpr([1, 1.5]);
    }
  }, []);

  return (
    <Canvas
      shadows="percentage"
      dpr={dpr}
      camera={{ position: [5, 2.2, 5.5], fov: 38, near: 0.05, far: 80 }}
      gl={{ antialias: true, alpha: dash, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: dash ? 1.05 : 1.15, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          setTimeout(() => {
            if (mounted.current) onContextLost();
          }, 0);
        });
      }}
    >
      <PerformanceMonitor
        onDecline={() => {
          setLow(true);
          setDpr(1);
        }}
      />
      {!dash && <color attach="background" args={[look.bg]} />}
      {!dash && <fog attach="fog" args={[look.bg, ...look.fog]} />}
      {dash ? <DashboardLighting /> : <Lighting preset={lighting} />}
      {!dash && <Floor color={look.floor} low={low} />}
      {dash && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]}>
          <ringGeometry args={[preset.shell.length * 0.00068, preset.shell.length * 0.0007, 96]} />
          <meshBasicMaterial color={tone === 'dark' ? '#3a4048' : '#c9c5bf'} transparent opacity={0.55} />
        </mesh>
      )}
      <ContactShadows position={[0, 0.002, 0]} scale={[preset.shell.width * 0.0016, preset.shell.length * 0.0013]} opacity={dash ? 0.5 : 0.65} blur={dash ? 2.8 : 2.4} far={1.2} resolution={low ? 256 : 512} />

      <VehicleRig
        preset={preset}
        rig={rig}
        panels={panels}
        paintHex={finish.paintHex ?? paintOverride ?? preset.paint}
        paint={dash && !finish.paintHex && paintOverride ? (tone === 'dark' ? 'metallic' : 'gloss') : finish.paint}
        showHoodLabels={zone === 'under_hood'}
        onGroundBolt={onGroundBolt}
      >
        <AudioSlotOverlay rig={rig} geometry={geometry} fit={fit} clearance={clearance} proxies={proxies} finish={finish.enclosure} ledHex={finish.ledHex} demo={demo} amplitudeMm={amplitudeMm} rack={rack} />
      </VehicleRig>

      <CameraRig preset={preset} variant={variant} onControls={onControls} />
      <PerfProbe low={low} />
      {!low && !dash && (
        <EffectComposer multisampling={4}>
          <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.2} intensity={0.85} />
        </EffectComposer>
      )}
    </Canvas>
  );
}
