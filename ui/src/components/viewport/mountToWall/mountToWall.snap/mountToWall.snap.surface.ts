/**
 * mountToWall.snap.surface -- the surfaces a snap reads: the walls' triangles from a Manifold mesh, a part's attachment
 * face, what a ray from a face meets first (`surfaceAheadOf`), the square's turn, and the level seat.
 *
 * The public API is re-exported from `index.ts`.
 */

import * as THREE from 'three';
import type { LykillPartPlanSeat } from '@/types/lykillBoard';
import { firstHit, type WallTris } from '../mountToWall.rays';
import { mountPoseOf, movedSeat, seatSpanOf, seatTurnOf } from '../mountToWall.seat';
import { type WallsMesh, type SeatBoxMm } from '../mountToWall.types';

/** The walls a part is seated on, in the half's own frame, from a Manifold mesh in the build frame: reflected in x
 * (and their triangles turned back to face out) where the engine built the half mirrored. */
export function wallsMeshOf(mesh: { numProp: number; vertProperties: ArrayLike<number>; triVerts: ArrayLike<number> }, mirrored: boolean): WallsMesh {
  const np = mesh.numProp;
  const verts = new Float32Array((mesh.vertProperties.length / np) * 3);
  for (let i = 0, j = 0; i < mesh.vertProperties.length; i += np, j += 3) {
    verts[j] = mirrored ? -mesh.vertProperties[i] : mesh.vertProperties[i];
    verts[j + 1] = mesh.vertProperties[i + 1];
    verts[j + 2] = mesh.vertProperties[i + 2];
  }
  const tris = Uint32Array.from(mesh.triVerts);
  if (mirrored) for (let k = 0; k < tris.length; k += 3) [tris[k + 1], tris[k + 2]] = [tris[k + 2], tris[k + 1]];
  return { vertProperties: verts, triVerts: tris };
}

const trisOfMesh = new WeakMap<WallsMesh, WallTris>();

/** The rays' view of `mesh`: its triangles with their unit normals, made once per mesh. */
export function wallTrisOf(mesh: WallsMesh): WallTris {
  const known = trisOfMesh.get(mesh);
  if (known) return known;
  const { vertProperties: v, triVerts } = mesh;
  const n: THREE.Vector3[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let k = 0; k < triVerts.length; k += 3) {
    a.fromArray(v, triVerts[k] * 3); b.fromArray(v, triVerts[k + 1] * 3); c.fromArray(v, triVerts[k + 2] * 3);
    n.push(new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize());
  }
  const tris: WallTris = { v, t: Array.from(triVerts), n };
  trisOfMesh.set(mesh, tris);
  return tris;
}

/** A part's attachment face as posed in the half's frame: the seat point (the pivot), the face's point (where the depth
 * is read), its axis (out of the face, toward the wall), its two sides' directions and the half lengths its rays span. */
interface AttachFace {
  centre: THREE.Vector3;
  onFace: THREE.Vector3;
  axis: THREE.Vector3;
  u: THREE.Vector3;
  v: THREE.Vector3;
  halfU: number;
  halfV: number;
}

/** The seat point of a part posed by `pose` (`mountPoseOf`): the pivot and the gizmo's place. */
export const attachCentreOf = (pose: THREE.Matrix4, box: SeatBoxMm): THREE.Vector3 => new THREE.Vector3(...box.pointMm).applyMatrix4(pose);

/** The attachment face of a part on `seat` (see the header). */
export function attachFaceOf(seat: LykillPartPlanSeat, box: SeatBoxMm, datumZ: number): AttachFace {
  const pose = mountPoseOf(seat, box, datumZ);
  const turn = new THREE.Matrix3().setFromMatrix4(pose);
  return {
    centre: attachCentreOf(pose, box),
    onFace: new THREE.Vector3(box.pointMm[0], (box.min[1] + box.max[1]) / 2, box.min[2]).applyMatrix4(pose),
    axis: new THREE.Vector3(0, 0, -1).applyMatrix3(turn).normalize(),
    u: new THREE.Vector3(1, 0, 0).applyMatrix3(turn).normalize(),
    v: new THREE.Vector3(0, 1, 0).applyMatrix3(turn).normalize(),
    halfU: seatSpanOf(box).faceHalfMm,
    halfV: (box.max[1] - box.min[1]) / 2,
  };
}

/** The surface a ray meets ahead of a face (`surfaceAheadOf`): where, how far along the ray, mm, which triangle of the
 * surfaces read, and that triangle's normal (looking back at the ray). */
interface SurfaceAhead {
  at: THREE.Vector3;
  d: number;
  tri: number;
  normal: THREE.Vector3;
}

/**
 * THE SURFACE A FACE MEETS AHEAD, the one reading of what a part snaps to: the first face of `surfaces` the ray from
 * `origin` along `axis` (unit) meets within `reachMm`, met from in front (its normal looks back along the ray). `null`
 * where it meets none within the reach, or the first face it meets looks along it (the ray started inside a solid). The
 * keyboard's snap reads a wall's inner face by it at every ray over a part's face (`readWallAt`); a craft's Snap to
 * Surface reads the panel its part's face points at by it (`craftSnap.ts`).
 */
export function surfaceAheadOf(surfaces: WallTris, origin: THREE.Vector3, axis: THREE.Vector3, reachMm: number): SurfaceAhead | null {
  const hit = firstHit(surfaces, origin, axis);
  if (!hit || hit.d > reachMm) return null;
  const normal = surfaces.n[hit.tri];
  if (normal.dot(axis) > 0) return null;
  return { at: origin.clone().addScaledVector(axis, hit.d), d: hit.d, tri: hit.tri, normal };
}

/** THE SQUARE'S TURN (`squaredSeat`; a craft's Snap to Surface, `craftSnap.ts`): the least turn that lays a part's
 * `axis` on `normal` (both unit), its turn about the normal kept; where the two stand opposite, a half turn about `up`
 * (a unit direction square to the axis: the part's own up), so a part turned to face the other way keeps its up. */
export function squareTurnOf(axis: THREE.Vector3, normal: THREE.Vector3, up: THREE.Vector3): THREE.Quaternion {
  if (axis.dot(normal) < -1 + 1e-9) return new THREE.Quaternion().setFromAxisAngle(up, Math.PI);
  return new THREE.Quaternion().setFromUnitVectors(axis, normal);
}

/** `seat` laid level about its seat point: its pitch and roll turned to the board's 0, its yaw kept. */
export function levelledSeat(seat: LykillPartPlanSeat, box: SeatBoxMm, datumZ: number): LykillPartPlanSeat {
  if (!seat.pitchDeg && !seat.rollDeg) return seat;
  const centre = attachFaceOf(seat, box, datumZ).centre;
  const turn = seatTurnOf({ ...seat, pitchDeg: 0, rollDeg: 0 }).multiply(seatTurnOf(seat).invert());
  return movedSeat(seat, datumZ, centre, centre, turn);
}

/** The vector's plan direction (its z dropped), unit; `null` for a vertical one. */
export function planDirectionOf(v: THREE.Vector3): THREE.Vector3 | null {
  const flat = new THREE.Vector3(v.x, v.y, 0);
  return flat.lengthSq() < 1e-12 ? null : flat.normalize();
}
