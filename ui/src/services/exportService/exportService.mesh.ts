/**
 * exportService -- mesh. The DAG stage keys the bundle manifest lists, and binary STL packing.
 */

import * as THREE from 'three';

/** The stage keys the bundle manifest lists (`dag_stages`). The gate's bodies (`shell/shellExport`) name their
 * files by `standalone_switch_plate`, `sculpted_case`, `case_walls`, `bottom_plate`, `tenting_wedge` and
 * `wrist_rest`; no body binds under `top_case_shell` today. */
export const DAG_STAGE_KEYS = [
  'top_case_shell',
  'case_walls',
  'bottom_plate',
  'standalone_switch_plate',
  'sculpted_case',
  'tenting_wedge',
  'wrist_rest',
] as const;

// -----------------------------------------------------------------------------
// Binary STL Exporter from BufferGeometry
// -----------------------------------------------------------------------------

/** The STL of one case component's gate geometry, headed by its file key: the bundle and a component's own download both write it so. */
export function caseComponentStlBytes(geometry: THREE.BufferGeometry, fileKey: string): Uint8Array {
  return exportBufferGeometryToBinarySTL(geometry, `Lykill ${fileKey}`);
}

export function exportBufferGeometryToBinarySTL(
  geometry: THREE.BufferGeometry,
  headerTitle: string = 'Lykill CAD Geometry'
): Uint8Array {
  const posAttr = geometry.getAttribute('position');
  if (!posAttr) return new Uint8Array(84);

  const indexAttr = geometry.getIndex();
  const triangleCount = indexAttr ? indexAttr.count / 3 : posAttr.count / 3;

  const bufferSize = 84 + triangleCount * 50;
  const buffer = new ArrayBuffer(bufferSize);
  const view = new DataView(buffer);
  const uint8View = new Uint8Array(buffer);

  // 1. 80-byte header
  const titleBytes = new TextEncoder().encode(headerTitle.slice(0, 79));
  uint8View.set(titleBytes, 0);

  // 2. 4-byte triangle count
  view.setUint32(80, triangleCount, true);

  let offset = 84;
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const pC = new THREE.Vector3();
  const cb = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i < triangleCount; i++) {
    let idxA: number, idxB: number, idxC: number;
    if (indexAttr) {
      idxA = indexAttr.getX(i * 3);
      idxB = indexAttr.getX(i * 3 + 1);
      idxC = indexAttr.getX(i * 3 + 2);
    } else {
      idxA = i * 3;
      idxB = i * 3 + 1;
      idxC = i * 3 + 2;
    }

    pA.fromBufferAttribute(posAttr, idxA);
    pB.fromBufferAttribute(posAttr, idxB);
    pC.fromBufferAttribute(posAttr, idxC);

    cb.subVectors(pC, pB);
    ab.subVectors(pA, pB);
    normal.crossVectors(cb, ab).normalize();

    view.setFloat32(offset, normal.x, true);
    view.setFloat32(offset + 4, normal.y, true);
    view.setFloat32(offset + 8, normal.z, true);
    view.setFloat32(offset + 12, pA.x, true);
    view.setFloat32(offset + 16, pA.y, true);
    view.setFloat32(offset + 20, pA.z, true);
    view.setFloat32(offset + 24, pB.x, true);
    view.setFloat32(offset + 28, pB.y, true);
    view.setFloat32(offset + 32, pB.z, true);
    view.setFloat32(offset + 36, pC.x, true);
    view.setFloat32(offset + 40, pC.y, true);
    view.setFloat32(offset + 44, pC.z, true);
    view.setUint16(offset + 48, 0, true);
    offset += 50;
  }

  return uint8View;
}
