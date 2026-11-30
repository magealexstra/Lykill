/**
 * socketSolid.loader.ts -- parses a socket GLB container into a welded Manifold template body.
 *
 * `parseSocketGlb` is a pure byte parser over a raw `ArrayBuffer`, the same in the browser app
 * (`fetchSocketGlbBytes`, `fetch().arrayBuffer()`) and in a Node-side script (`fs.readFileSync(path)`
 * sliced to an `ArrayBuffer`); no `Buffer` global is used anywhere (this project has no
 * `@types/node`; see `manifoldInit.ts`'s own note on the same constraint).
 *
 * What it does, in order: walk the GLB's scene graph applying each node's local transform (matrix,
 * or translation/rotation/scale composed) to accumulate one flat, world-in-local-GLB-space triangle
 * soup; weld positions at 1e-4 mm; build a `manifold-3d` `Mesh` and `Manifold` from it; flip every
 * triangle's winding if the signed volume reads negative.
 *
 * Depth: the GLB's own bounding box supplies the depth (`glbDepthMm`, e.g. 4.70 mm for the MX `mx`
 * body); the mesh is never resampled or stretched. `registryDepthMm` (the catalog's model height for the socket,
 * `socketModelHeightMmOf`: 5.00 mm for the MX `mx`, the calipers) is carried alongside, and a key's own socket
 * footprint reads its depth from it. The plate's thickness is neither: it is the socket's scanned band
 * (`socketSolid.band.ts`).
 *
 * `readGlbBounds` reads a GLB's bounding box without building a solid, and `fetchSocketGlbBytes`
 * fetches the bytes.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { SocketSolidBody } from './socketSolid.types';

const WELD_TOLERANCE_MM = 1e-4;
/** Decimal places a weld key rounds to, derived from `WELD_TOLERANCE_MM` so the two can never
 * silently drift apart (`10^-WELD_DECIMALS === WELD_TOLERANCE_MM`). */
const WELD_DECIMALS = Math.round(-Math.log10(WELD_TOLERANCE_MM));

// ---- GLB container structures (glTF 2.0 binary, the accessor/bufferView subset this loader reads)

interface GlbAccessor {
  bufferView: number;
  byteOffset?: number;
  componentType: number;
  count: number;
  type: string;
}
interface GlbBufferView {
  buffer: number;
  byteOffset?: number;
  byteLength: number;
  byteStride?: number;
}
interface GlbPrimitive {
  attributes: Record<string, number>;
  indices?: number;
  mode?: number;
}
interface GlbNode {
  mesh?: number;
  children?: number[];
  matrix?: number[];
  translation?: number[];
  rotation?: number[];
  scale?: number[];
}
interface GlbJson {
  accessors: GlbAccessor[];
  bufferViews: GlbBufferView[];
  meshes: { primitives: GlbPrimitive[] }[];
  nodes: GlbNode[];
  scenes: { nodes: number[] }[];
  scene?: number;
  extensionsRequired?: string[];
}

const COMPONENT_COUNT: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const COMPONENT_BYTE_SIZE: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

/** Reads a GLB accessor's rows as plain number arrays, honouring `byteStride`. Component type
 * codes are the glTF spec's: 5126 float32, 5123 uint16, 5125 uint32, 5121 uint8, 5122 int16, else int8. */
function readAccessor(json: GlbJson, view: DataView, accessorIndex: number): number[][] {
  const acc = json.accessors[accessorIndex];
  const bv = json.bufferViews[acc.bufferView];
  const comps = COMPONENT_COUNT[acc.type];
  const ctSize = COMPONENT_BYTE_SIZE[acc.componentType];
  const stride = bv.byteStride ?? comps * ctSize;
  const base = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const out: number[][] = [];
  for (let i = 0; i < acc.count; i++) {
    const row: number[] = [];
    for (let c = 0; c < comps; c++) {
      const o = base + i * stride + c * ctSize;
      let value: number;
      switch (acc.componentType) {
        case 5126: value = view.getFloat32(o, true); break;
        case 5123: value = view.getUint16(o, true); break;
        case 5125: value = view.getUint32(o, true); break;
        case 5121: value = view.getUint8(o); break;
        case 5122: value = view.getInt16(o, true); break;
        default: value = view.getInt8(o); break;
      }
      row.push(value);
    }
    out.push(row);
  }
  return out;
}

/**
 * Parses a socket GLB's raw bytes into a welded, placed-at-origin `SocketSolidBody`.
 * Pure and synchronous once `mf` (the initialized `manifold-3d` module, `getManifold()`) is in hand
 * -- no fetch, no filesystem access here.
 *
 * @param buffer The GLB v2 container's raw bytes.
 * @param mf The initialized Manifold WASM module (`getManifold()`, `manifoldInit.ts`).
 * @param registryDepthMm The catalog's model height for this socket (`socketModelHeightMmOf`), carried in the
 *   result alongside the GLB's own depth; it does not resample or stretch the loaded mesh.
 * @param sourceLabel A short label for error messages (the asset path is the natural choice).
 */
export function parseSocketGlb(
  buffer: ArrayBuffer,
  mf: ManifoldToplevel,
  registryDepthMm: number,
  sourceLabel: string
): SocketSolidBody {
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) {
    throw new Error(`${sourceLabel}: not a GLB v2 container`);
  }
  const total = view.getUint32(8, true);
  let offset = 12;
  let json: GlbJson | null = null;
  let binStart = -1;
  let binLength = 0;
  while (offset < total) {
    const chunkLength = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    offset += 8;
    if (chunkType === 0x4e4f534a) {
      const text = new TextDecoder('utf-8').decode(new Uint8Array(buffer, offset, chunkLength));
      json = JSON.parse(text) as GlbJson;
    } else if (chunkType === 0x004e4942) {
      binStart = offset;
      binLength = chunkLength;
    }
    offset += chunkLength;
  }
  if (!json || binStart < 0) throw new Error(`${sourceLabel}: missing JSON or BIN chunk`);
  if (json.extensionsRequired?.length) {
    throw new Error(`${sourceLabel}: requires extensions ${json.extensionsRequired.join(',')} (compressed?)`);
  }
  const binView = new DataView(buffer, binStart, binLength);

  const key = new Map<string, number>();
  const verts: number[] = [];
  const tris: number[] = [];

  const weld = (p: THREE.Vector3): number => {
    const k = `${p.x.toFixed(WELD_DECIMALS)}|${p.y.toFixed(WELD_DECIMALS)}|${p.z.toFixed(WELD_DECIMALS)}`;
    let id = key.get(k);
    if (id === undefined) {
      id = verts.length / 3;
      key.set(k, id);
      verts.push(p.x, p.y, p.z);
    }
    return id;
  };

  const visit = (nodeIndex: number, parent: THREE.Matrix4): void => {
    const node = json!.nodes[nodeIndex];
    const local = new THREE.Matrix4();
    if (node.matrix) {
      local.fromArray(node.matrix);
    } else {
      local.compose(
        new THREE.Vector3(...((node.translation ?? [0, 0, 0]) as [number, number, number])),
        new THREE.Quaternion(...((node.rotation ?? [0, 0, 0, 1]) as [number, number, number, number])),
        new THREE.Vector3(...((node.scale ?? [1, 1, 1]) as [number, number, number]))
      );
    }
    const world = new THREE.Matrix4().multiplyMatrices(parent, local);
    if (node.mesh !== undefined) {
      for (const prim of json!.meshes[node.mesh].primitives) {
        if ((prim.mode ?? 4) !== 4) throw new Error(`${sourceLabel}: primitive mode ${prim.mode} unsupported`);
        const positions = readAccessor(json!, binView, prim.attributes.POSITION).map((r) =>
          new THREE.Vector3(r[0], r[1], r[2]).applyMatrix4(world)
        );
        const ids = positions.map(weld);
        const indices = prim.indices !== undefined
          ? readAccessor(json!, binView, prim.indices).map((r) => r[0])
          : positions.map((_, i) => i);
        for (let t = 0; t + 2 < indices.length; t += 3) {
          const a = ids[indices[t]], b = ids[indices[t + 1]], c = ids[indices[t + 2]];
          if (a !== b && b !== c && a !== c) tris.push(a, b, c);
        }
      }
    }
    for (const child of node.children ?? []) visit(child, world);
  };
  for (const rootIndex of json.scenes[json.scene ?? 0].nodes) visit(rootIndex, new THREE.Matrix4());

  const buildManifold = (triList: number[]) =>
    new mf.Manifold(new mf.Mesh({ numProp: 3, vertProperties: new Float32Array(verts), triVerts: new Uint32Array(triList) }));

  let manifold = buildManifold(tris);
  if (manifold.getProperties().volume < 0) {
    manifold.delete();
    const flippedTris: number[] = [];
    for (let t = 0; t < tris.length; t += 3) flippedTris.push(tris[t], tris[t + 2], tris[t + 1]);
    manifold = buildManifold(flippedTris);
  }

  return bodyOf(manifold, registryDepthMm);
}

/** The body record of a built template: components, box, genus and depth. The box is read off
 * `manifold`. Takes ownership of `manifold`. */
function bodyOf(manifold: Manifold, registryDepthMm: number): SocketSolidBody {
  const parts = manifold.decompose();
  const components = parts.length;
  parts.forEach((p) => p.delete());
  const bbox = manifold.boundingBox();

  const halfExtentXMm = Math.max(Math.abs(bbox.min[0]), Math.abs(bbox.max[0]));
  const halfExtentYMm = Math.max(Math.abs(bbox.min[1]), Math.abs(bbox.max[1]));
  const glbDepthMm = -bbox.min[2];

  return {
    manifold,
    genus: manifold.genus(),
    halfExtentXMm,
    halfExtentYMm,
    depth: { glbDepthMm, registryDepthMm },
    components,
  };
}

/**
 * The bounding box of every triangle-list primitive in a GLB's default scene, node transforms applied, in
 * the file's own frame (an encoder part's lowest point, its pin tips). For a part model
 * that is not one closed solid, so no `Manifold` is built; the container is read as `parseSocketGlb` reads
 * it.
 */
export function readGlbBounds(buffer: ArrayBuffer, sourceLabel: string): { min: [number, number, number]; max: [number, number, number] } {
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) {
    throw new Error(`${sourceLabel}: not a GLB v2 container`);
  }
  const total = view.getUint32(8, true);
  let offset = 12;
  let json: GlbJson | null = null;
  let binView: DataView | null = null;
  while (offset < total) {
    const chunkLength = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    offset += 8;
    if (chunkType === 0x4e4f534a) json = JSON.parse(new TextDecoder('utf-8').decode(new Uint8Array(buffer, offset, chunkLength))) as GlbJson;
    else if (chunkType === 0x004e4942) binView = new DataView(buffer, offset, chunkLength);
    offset += chunkLength;
  }
  if (!json || !binView) throw new Error(`${sourceLabel}: missing JSON or BIN chunk`);
  const doc = json, bin = binView;
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const p = new THREE.Vector3();
  const visit = (nodeIndex: number, parent: THREE.Matrix4): void => {
    const node = doc.nodes[nodeIndex];
    const local = new THREE.Matrix4();
    if (node.matrix) local.fromArray(node.matrix);
    else local.compose(
      new THREE.Vector3(...((node.translation ?? [0, 0, 0]) as [number, number, number])),
      new THREE.Quaternion(...((node.rotation ?? [0, 0, 0, 1]) as [number, number, number, number])),
      new THREE.Vector3(...((node.scale ?? [1, 1, 1]) as [number, number, number])),
    );
    const world = new THREE.Matrix4().multiplyMatrices(parent, local);
    if (node.mesh !== undefined) {
      for (const prim of doc.meshes[node.mesh].primitives) {
        if ((prim.mode ?? 4) !== 4) continue;
        for (const r of readAccessor(doc, bin, prim.attributes.POSITION)) {
          p.set(r[0], r[1], r[2]).applyMatrix4(world);
          for (let k = 0; k < 3; k++) {
            min[k] = Math.min(min[k], p.getComponent(k));
            max[k] = Math.max(max[k], p.getComponent(k));
          }
        }
      }
    }
    for (const child of node.children ?? []) visit(child, world);
  };
  for (const rootIndex of doc.scenes[doc.scene ?? 0].nodes) visit(rootIndex, new THREE.Matrix4());
  if (!(min[2] <= max[2])) throw new Error(`${sourceLabel}: no triangle-list vertices`);
  return { min, max };
}

/** Browser-side: the raw bytes of a socket GLB at an app asset path (e.g.
 * `resolveSocketModelPath('mx', ...)` from `keyModels.socketLoader.tsx`). Separate from the parse so a
 * caller can cache the bytes -- plain data, no WASM handle to keep alive -- and construct the
 * template body per build (`useEnclosureGeometries.hook.ts` holds the bytes in state and parses
 * inside the build, so no `Manifold` outlives a render it was made in). */
export async function fetchSocketGlbBytes(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: fetch failed (${response.status})`);
  return response.arrayBuffer();
}
