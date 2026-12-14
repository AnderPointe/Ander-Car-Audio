'use client';
/**
 * Lazy GLB viewer for the asset library. Loads LOD1 on coarse-pointer /
 * small screens, swaps every GLB material for one shared material per
 * library key (so all assets share materials), and draws typed anchors.
 */
import { Suspense, useEffect, useMemo } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Bounds, Grid, OrbitControls, useGLTF } from '@react-three/drei';
import * as THREE from 'three';

const SHARED = new Map<string, THREE.Material>();
function shared(m: THREE.Material): THREE.Material {
  const hit = SHARED.get(m.name);
  if (hit) return hit;
  SHARED.set(m.name, m);
  return m;
}

const DOMAIN_COLOR: Record<string, string> = {
  batt_pos: '#ef4444', power_in: '#ef4444', power_out: '#f97316', ground: '#a3a3a3', remote_in: '#3b82f6', remote_out: '#3b82f6',
  rca_in: '#22c55e', rca_out: '#16a34a', speaker_pos: '#eab308', speaker_neg: '#a16207', speaker_in_pos: '#eab308', speaker_in_neg: '#a16207',
  bt_rx: '#8b5cf6', bt_tx: '#8b5cf6', optical_in: '#ec4899', optical_out: '#ec4899', usb: '#06b6d4', antenna: '#14b8a6', mount: '#64748b',
  end_a: '#f5f5f5', end_b: '#f5f5f5', aux35_jack: '#22c55e',
};

function Model({ url, anchors }: { url: string; anchors: Array<{ name: string; key: string; pos: [number, number, number] }> }) {
  const gltf = useGLTF(url);
  const scene = useMemo(() => {
    const s = gltf.scene.clone(true);
    s.traverse((o) => { const mesh = o as THREE.Mesh; if (mesh.isMesh) mesh.material = shared(mesh.material as THREE.Material); });
    return s;
  }, [gltf]);
  const r = useMemo(() => new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3()).length() * 0.0065 + 0.0015, [scene]);
  return (
    <group>
      <primitive object={scene} />
      {anchors.map((a) => (
        <mesh key={a.name} position={a.pos.map((v) => v / 1000) as [number, number, number]} name={a.name}>
          <sphereGeometry args={[r, 12, 8]} />
          <meshBasicMaterial color={DOMAIN_COLOR[a.key] ?? '#fff'} depthTest={false} transparent opacity={0.9} />
        </mesh>
      ))}
    </group>
  );
}

function Ready() {
  const { gl } = useThree();
  useEffect(() => { gl.domElement.closest('[data-asset-canvas]')?.setAttribute('data-ready', '1'); }, [gl]);
  return null;
}

export default function AssetViewer({ url, lod1Url, anchors, showAnchors = true }: { url: string; lod1Url: string | null; anchors: Array<{ name: string; key: string; pos: [number, number, number] }>; showAnchors?: boolean }) {
  const lowPower = typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 768);
  const src = lowPower && lod1Url ? lod1Url : url;
  return (
    <div className="absolute inset-0" data-asset-canvas data-lod={src === url ? 0 : 1}>
      <Canvas dpr={[1, lowPower ? 1.5 : 2]} camera={{ position: [-0.75, 0.85, -1.05], fov: 32, near: 0.001, far: 50 }} gl={{ preserveDrawingBuffer: true, antialias: true }}>
        <color attach="background" args={['#0d1116']} />
        <hemisphereLight args={['#e6edf5', '#22262c', 1.5]} />
        <directionalLight position={[-1.5, 3, -2.5]} intensity={2.6} />
        <directionalLight position={[-2, 1.5, 2]} intensity={0.8} color="#9fb6d6" />
        <Suspense fallback={null}>
          <Bounds fit clip observe margin={1.25}>
            <Model url={src} anchors={showAnchors ? anchors : []} />
          </Bounds>
          <Ready />
        </Suspense>
        <Grid args={[4, 4]} cellSize={0.05} sectionSize={0.25} cellColor="#1f2833" sectionColor="#2c3a4a" fadeDistance={4} infiniteGrid position={[0, -0.0005, 0]} />
        <OrbitControls makeDefault enableDamping />
      </Canvas>
      <div className="pointer-events-none absolute bottom-3 left-3 rounded bg-black/60 px-2 py-1 text-[10px] text-orange">PREVIEW ONLY · illustrative geometry · front −Z · 1 grid cell = 50 mm</div>
    </div>
  );
}
