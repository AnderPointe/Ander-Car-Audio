/**
 * Minimal, dependency-free glTF 2.0 binary (GLB) writer + reader for the
 * asset generator. Runs in Node and the browser (no FileReader/Blob).
 *
 * Unit contract (QA Q03): builders work in millimetres; this writer is the
 * ONLY place that converts to metres (× MM_TO_M). Scene frame: +Y up,
 * front −Z (repo AA-202 convention), origin on the documented mount plane.
 */
import type { BufferGeometry, Matrix4 } from 'three';
import type { AnchorSpec } from './ports';
import { MATERIALS, type Mat, type MaterialKey } from './materials';

export const MM_TO_M = 0.001;

export interface Part {
  name: string;
  geometry: BufferGeometry;
  material: MaterialKey;
  /** Placements in mm (asset frame). One mesh, many nodes = shared mesh instancing. */
  instances?: Matrix4[];
}

export interface BuiltAsset {
  parts: Part[];
  anchors: AnchorSpec[];
  /** Plain-text description of where the origin sits. */
  origin: string;
  extras: Record<string, unknown>;
}

interface Json { [k: string]: unknown }

const pad4 = (n: number) => (n + 3) & ~3;

/** Column-major 4×4 with the translation converted to metres. */
function nodeMatrix(m: Matrix4): number[] {
  const e = m.elements.slice();
  e[12]! *= MM_TO_M; e[13]! *= MM_TO_M; e[14]! *= MM_TO_M;
  return e.map((v) => +v.toFixed(9));
}

const isIdentity = (m: Matrix4) => m.elements.every((v, i) => Math.abs(v - (i % 5 === 0 ? 1 : 0)) < 1e-12);

export interface GlbOutput { glb: Uint8Array; bboxM: { min: [number, number, number]; max: [number, number, number] }; triangles: number }

export function writeGlb(asset: BuiltAsset, rootName: string): GlbOutput {
  const chunks: Uint8Array[] = [];
  let byteLength = 0;
  const bufferViews: Json[] = [];
  const accessors: Json[] = [];
  const meshes: Json[] = [];
  const nodes: Json[] = [];
  const children: number[] = [];
  const usedMats = new Map<MaterialKey, number>();
  const materials: Json[] = [];
  const bmin: [number, number, number] = [Infinity, Infinity, Infinity];
  const bmax: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  let triangles = 0;

  const push = (data: ArrayBufferView, target?: number): number => {
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    const offset = byteLength;
    chunks.push(bytes);
    byteLength += bytes.byteLength;
    const padded = pad4(byteLength);
    if (padded > byteLength) { chunks.push(new Uint8Array(padded - byteLength)); byteLength = padded; }
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.byteLength, ...(target ? { target } : {}) });
    return bufferViews.length - 1;
  };

  const matIndex = (k: MaterialKey) => {
    const hit = usedMats.get(k);
    if (hit !== undefined) return hit;
    const m: Mat = MATERIALS[k];
    materials.push({
      name: k,
      pbrMetallicRoughness: { baseColorFactor: [...m.color, m.opacity ?? 1], metallicFactor: m.metal, roughnessFactor: m.rough },
      ...(m.emissive ? { emissiveFactor: m.emissive } : {}),
      ...(m.opacity !== undefined && m.opacity < 1 ? { alphaMode: 'BLEND' } : {}),
      doubleSided: true,
      extras: { variant_slot: m.slot ?? null },
    });
    usedMats.set(k, materials.length - 1);
    return materials.length - 1;
  };

  for (const part of asset.parts) {
    const g = part.geometry;
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const pos = g.getAttribute('position');
    const nrm = g.getAttribute('normal');
    const n = pos.count;
    const p = new Float32Array(n * 3);
    const nn = new Float32Array(n * 3);
    const lmin = [Infinity, Infinity, Infinity];
    const lmax = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 3; c++) {
        const v = pos.getComponent(i, c) * MM_TO_M;
        p[i * 3 + c] = v;
        if (v < lmin[c]!) lmin[c] = v;
        if (v > lmax[c]!) lmax[c] = v;
        nn[i * 3 + c] = nrm.getComponent(i, c);
      }
    }
    const attributes: Json = {
      POSITION: accessors.push({ bufferView: push(p, 34962), componentType: 5126, count: n, type: 'VEC3', min: lmin.map((v) => Math.fround(v)), max: lmax.map((v) => Math.fround(v)) }) - 1,
      NORMAL: accessors.push({ bufferView: push(nn, 34962), componentType: 5126, count: n, type: 'VEC3' }) - 1,
    };
    const prim: Json = { attributes, material: matIndex(part.material), mode: 4 };
    const idx = g.getIndex();
    const tri = idx ? idx.count / 3 : n / 3;
    if (idx) {
      const big = n > 65535;
      const arr = big ? new Uint32Array(idx.count) : new Uint16Array(idx.count);
      for (let i = 0; i < idx.count; i++) arr[i] = idx.getX(i);
      prim.indices = accessors.push({ bufferView: push(arr, 34963), componentType: big ? 5125 : 5123, count: idx.count, type: 'SCALAR' }) - 1;
    }
    meshes.push({ name: part.name, primitives: [prim] });
    const meshIdx = meshes.length - 1;
    const inst = part.instances?.length ? part.instances : [null];
    inst.forEach((m, k) => {
      const node: Json = { name: inst.length > 1 ? `${part.name}_${k + 1}` : part.name, mesh: meshIdx };
      if (m && !isIdentity(m)) node.matrix = nodeMatrix(m);
      nodes.push(node);
      children.push(nodes.length - 1);
      triangles += tri;
      // world bbox of this instance: transform the 8 local corners
      for (let cx = 0; cx < 2; cx++) for (let cy = 0; cy < 2; cy++) for (let cz = 0; cz < 2; cz++) {
        const v = [cx ? lmax[0]! : lmin[0]!, cy ? lmax[1]! : lmin[1]!, cz ? lmax[2]! : lmin[2]!];
        let w = v;
        if (m) {
          const e = m.elements;
          w = [0, 1, 2].map((r) => e[r]! * v[0]! + e[4 + r]! * v[1]! + e[8 + r]! * v[2]! + e[12 + r]! * MM_TO_M);
        }
        for (let c = 0; c < 3; c++) { bmin[c] = Math.min(bmin[c]!, w[c]!); bmax[c] = Math.max(bmax[c]!, w[c]!); }
      }
    });
  }

  for (const a of asset.anchors) {
    nodes.push({
      name: a.name,
      translation: a.positionMm.map((v) => +(v * MM_TO_M).toFixed(6)),
      extras: { anchor: true, key: a.key, normal: a.normal, channel: a.channel ?? null, max_connections: a.maxConnections, carries: a.carries ?? null },
    });
    children.push(nodes.length - 1);
  }

  const size = [0, 1, 2].map((c) => bmax[c]! - bmin[c]!);
  const center = [0, 1, 2].map((c) => (bmax[c]! + bmin[c]!) / 2);
  nodes.push({
    name: rootName,
    children,
    extras: { ...asset.extras, origin: asset.origin, units: 'm', up: '+Y', front: '-Z', collider: { type: 'box', center_m: center, size_m: size } },
  });
  const root = nodes.length - 1;

  const gltf: Json = {
    asset: { version: '2.0', generator: 'AnderAudio asset-library generator' },
    scene: 0,
    scenes: [{ name: rootName, nodes: [root] }],
    nodes, meshes, materials, accessors, bufferViews,
    buffers: [{ byteLength }],
  };
  const jsonBytes = new TextEncoder().encode(JSON.stringify(gltf));
  const jsonLen = pad4(jsonBytes.byteLength);
  const total = 12 + 8 + jsonLen + 8 + byteLength;
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); // 'glTF'
  dv.setUint32(4, 2, true);
  dv.setUint32(8, total, true);
  dv.setUint32(12, jsonLen, true);
  dv.setUint32(16, 0x4e4f534a, true); // 'JSON'
  out.set(jsonBytes, 20);
  out.fill(0x20, 20 + jsonBytes.byteLength, 20 + jsonLen);
  let o = 20 + jsonLen;
  dv.setUint32(o, byteLength, true);
  dv.setUint32(o + 4, 0x004e4942, true); // 'BIN\0'
  o += 8;
  for (const c of chunks) { out.set(c, o); o += c.byteLength; }
  return { glb: out, bboxM: { min: bmin, max: bmax }, triangles };
}

/** Parse the JSON chunk of a GLB (validation/tests). */
export function readGlbJson(glb: Uint8Array): Json & { nodes: Json[]; accessors: Json[]; meshes: Json[]; materials: Json[] } {
  const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB');
  if (dv.getUint32(4, true) !== 2) throw new Error('not glTF 2.0');
  if (dv.getUint32(8, true) !== glb.byteLength) throw new Error('length mismatch');
  const len = dv.getUint32(12, true);
  if (dv.getUint32(16, true) !== 0x4e4f534a) throw new Error('first chunk is not JSON');
  return JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + len)));
}
