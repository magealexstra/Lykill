/**
 * manifoldBufferGeometry.ts -- a three.js `BufferGeometry` into a Manifold (the reverse of
 * `manifoldToThree.ts`), and the union of two geometries. The case builders share these.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { ManifoldModule, ManifoldInstance } from './manifoldInit';
import { manifoldMeshToBufferGeometry } from './manifoldToThree';

/** The vertices a geometry holds: none for one built empty, which has no position attribute at all. */
export function vertexCountOf(geometry: THREE.BufferGeometry): number {
  return (geometry.getAttribute('position') as THREE.BufferAttribute | undefined)?.count ?? 0;
}

/**
 * The welded vertex pool: each position snapped to a 0.01 mm grid, then matched to any pooled vertex within
 * 0.02 mm (a 0.05 mm cell grid, searched one cell round), so faces built with their own copies of a shared
 * edge's vertices meet on one vertex each.
 */
class VertexPool {
  private exactMap = new Map<string, number>();
  private grid = new Map<string, number[]>();
  readonly positions: number[] = [];
  /** The weld distance, squared: 0.02 mm. */
  private readonly tolSq: number = 0.02 * 0.02;
  /** Cells per mm: 0.05 mm cells, wider than the weld distance, so a match is never more than one cell away. */
  private readonly invCell: number = 20;

  add(x: number, y: number, z: number): number {
    const sx = Math.round(x * 100) / 100 + 0;
    const sy = Math.round(y * 100) / 100 + 0;
    const sz = Math.round(z * 100) / 100 + 0;

    const key = `${sx.toFixed(2)},${sy.toFixed(2)},${sz.toFixed(2)}`;
    const exact = this.exactMap.get(key);
    if (exact !== undefined) return exact;

    const gx = Math.floor(sx * this.invCell);
    const gy = Math.floor(sy * this.invCell);
    const gz = Math.floor(sz * this.invCell);

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const cellKey = `${gx + dx},${gy + dy},${gz + dz}`;
          const bucket = this.grid.get(cellKey);
          if (bucket) {
            for (let i = 0; i < bucket.length; i++) {
              const idx = bucket[i];
              const px = this.positions[idx * 3];
              const py = this.positions[idx * 3 + 1];
              const pz = this.positions[idx * 3 + 2];
              if ((sx - px) ** 2 + (sy - py) ** 2 + (sz - pz) ** 2 <= this.tolSq) {
                this.exactMap.set(key, idx);
                return idx;
              }
            }
          }
        }
      }
    }

    const newIdx = this.positions.length / 3;
    this.positions.push(sx, sy, sz);
    this.exactMap.set(key, newIdx);

    const cellKey = `${gx},${gy},${gz}`;
    const bucket = this.grid.get(cellKey);
    if (bucket) {
      bucket.push(newIdx);
    } else {
      this.grid.set(cellKey, [newIdx]);
    }
    return newIdx;
  }
}

/**
 * `geometry` (indexed or not) as a Manifold: its vertices welded (`VertexPool`) and the triangles the weld
 * collapses dropped. A geometry with no positions is the empty Manifold; a mesh that is not closed once welded
 * makes the Manifold constructor throw ("Not manifold"). Caller owns it.
 */
export function bufferGeometryToManifold(
  geometry: THREE.BufferGeometry,
  mf: ManifoldModule
): ManifoldInstance {
  const posAttr = geometry.getAttribute('position');
  const indexAttr = geometry.getIndex();
  if (vertexCountOf(geometry) === 0) {
    const emptyMesh = new mf.Mesh({
      numProp: 3,
      vertProperties: new Float32Array(0),
      triVerts: new Uint32Array(0),
    });
    return new mf.Manifold(emptyMesh);
  }

  const pool = new VertexPool();
  const triIndices: number[] = [];

  if (indexAttr) {
    const oldToNew = new Int32Array(posAttr.count);
    for (let i = 0; i < posAttr.count; i++) {
      oldToNew[i] = pool.add(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
    }
    const idxArray = indexAttr.array;
    for (let i = 0; i < idxArray.length; i += 3) {
      const v0 = oldToNew[idxArray[i]];
      const v1 = oldToNew[idxArray[i + 1]];
      const v2 = oldToNew[idxArray[i + 2]];
      // Triangles whose corners the weld merged are skipped.
      if (v0 !== v1 && v1 !== v2 && v2 !== v0) {
        triIndices.push(v0, v1, v2);
      }
    }
  } else {
    for (let i = 0; i < posAttr.count; i += 3) {
      const v0 = pool.add(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
      const v1 = pool.add(posAttr.getX(i + 1), posAttr.getY(i + 1), posAttr.getZ(i + 1));
      const v2 = pool.add(posAttr.getX(i + 2), posAttr.getY(i + 2), posAttr.getZ(i + 2));
      if (v0 !== v1 && v1 !== v2 && v2 !== v0) {
        triIndices.push(v0, v1, v2);
      }
    }
  }

  const vertProperties = new Float32Array(pool.positions);
  const triVerts = new Uint32Array(triIndices);
  const mesh = new mf.Mesh({
    vertProperties,
    triVerts,
    numProp: 3,
  });

  return new mf.Manifold(mesh);
}

/** The union of two closed geometries, as a new geometry. */
export function unionBufferGeometries(
  geo1: THREE.BufferGeometry,
  geo2: THREE.BufferGeometry,
  mf: ManifoldModule
): THREE.BufferGeometry {
  const toDelete: ManifoldInstance[] = [];
  const track = <T extends ManifoldInstance>(m: T): T => {
    toDelete.push(m);
    return m;
  };
  try {
    const m1 = track(bufferGeometryToManifold(geo1, mf));
    const m2 = track(bufferGeometryToManifold(geo2, mf));
    const result = track(mf.Manifold.union([m1, m2]));
    return manifoldMeshToBufferGeometry(result.getMesh());
  } finally {
    for (const m of toDelete) m.delete();
  }
}
