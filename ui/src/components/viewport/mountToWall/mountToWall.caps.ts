/**
 * mountToWall.caps.ts -- every part's printed cap as the STL bundle writes it: a part whose mount declares a cap (its
 * folder's `part.mount.cap`, `WallPartMountSpec.capGlbPath`: the hw-504 joystick socket's lid) ships the cap as its own
 * file per half, named after the part and the half. A part with no cap adds nothing.
 *
 * The cap is posed as the part stands: the pose its node draws the part at (`drawnPartPose` of `partSeatPoseNow`), with
 * the mount file's turn into the seated frame (`mountFileInSeated`), the frame `KeyboardCanvas.partNode.tsx` draws the
 * cap in, in the half's own frame as every other body of the bundle. Then it is laid the way it prints: its own up (its
 * file's +z, as posed) turned onto +Z about the place it stands, stood on z 0, and on its larger flat face
 * (`printOrientedGeometry`, `flat-face-down`).
 *
 * A cap that cannot be written (the part has no seat on the half yet, its model does not load or is not one solid) is
 * named in the export's message, never left out silently; it stops nothing else.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { ManifoldToplevel, Mat4 } from 'manifold-3d';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { partNameOn, partOnHalf, partOptionOf } from '@/data/wallPartKinds';
import { partHandOf } from '@/stores/keyboardStore/keyboardStore.partSeat';
import { fetchSocketGlbBytes, parseSocketGlb } from '../shell/socketSolid';
import { manifoldMeshToBufferGeometry } from '../manifold';
import { printOrientedGeometry } from '../shell/shellExport/shellExport.orientation';
import { hasOneBody, mountFileInSeated } from './mountToWall.seat';
import { drawnPartPose, partSeatPoseNow } from './mountToWall.hook';

/** One cap file: its name in the bundle (after the bundle's prefix) and its geometry, the caller's to dispose. */
export interface PartCapFile {
  key: string;
  geometry: THREE.BufferGeometry;
}

/** A part's name as a file name's piece: lower case, every run of other characters one underscore. */
const fileSlug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9-]+/g, '_').replace(/^_+|_+$/g, '');

/** The cap at `path` placed by `placed` (the half's frame), laid to print (see the header). Throws, named, when its
 * model is not one solid. */
async function capGeometryOf(mf: ManifoldToplevel, path: string, placed: THREE.Matrix4): Promise<THREE.BufferGeometry> {
  const body = parseSocketGlb(await fetchSocketGlbBytes(path), mf, 0, path);
  let posed: ReturnType<typeof body.manifold.transform> | null = null;
  try {
    if (body.components !== 1) throw new Error(`its model is ${body.components} bodies, not one solid`);
    const at = new THREE.Vector3().setFromMatrixPosition(placed);
    const up = new THREE.Vector3(0, 0, 1).transformDirection(placed);
    const turn = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(0, 0, 1)));
    const laid = new THREE.Matrix4().makeTranslation(at.x, at.y, at.z).multiply(turn).multiply(new THREE.Matrix4().makeTranslation(-at.x, -at.y, -at.z)).multiply(placed);
    posed = body.manifold.transform(Array.from(laid.elements) as unknown as Mat4);
    const geometry = manifoldMeshToBufferGeometry(posed.getMesh());
    geometry.computeBoundingBox();
    geometry.translate(0, 0, -(geometry.boundingBox?.min.z ?? 0));
    const printed = printOrientedGeometry(geometry, 'flat-face-down');
    if (printed !== geometry) geometry.dispose();
    return printed;
  } finally {
    body.manifold.delete();
    posed?.delete();
  }
}

/** Every cap of the parts on `sides` (see the header), and a line for each that could not be written. */
export async function partCapFiles(mf: ManifoldToplevel, sides: readonly ('left' | 'right')[]): Promise<{ caps: PartCapFile[]; notWritten: string[] }> {
  const { parts } = useKeyboardStore.getState();
  const bodies = useBoardStore.getState().activeBoard?.topology.bodies;
  const caps: PartCapFile[] = [];
  const notWritten: string[] = [];
  for (const part of parts) {
    const option = partOptionOf(part);
    const capPath = option?.mount?.capGlbPath;
    if (!option || !capPath) continue;
    for (const side of sides) {
      const body = partHandOf(bodies, side);
      const suffix = hasOneBody(bodies) ? '' : ` (${side})`;
      if (!partOnHalf(part, body)) continue;
      const name = partNameOn(parts, part.id, body);
      const pose = drawnPartPose(partSeatPoseNow(part.id, side));
      if (!pose) {
        notWritten.push(`${name}${suffix}: the part has no seat yet`);
        continue;
      }
      try {
        const geometry = await capGeometryOf(mf, capPath, pose.clone().multiply(mountFileInSeated(option)));
        caps.push({ key: `${fileSlug(name)}_cap${hasOneBody(bodies) ? '' : `_${side}`}`, geometry });
      } catch (err) {
        notWritten.push(`${name}${suffix}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }
  return { caps, notWritten };
}
