/**
 * mountToWall.arms.ts -- THE ARMS of a part set in a wall: from each root its folder declares (`part.mount.arms`, a face
 * of the mount, its normal and its rectangle) a pristine block to the shell, so a screw boss merges with an arm and a
 * loop an arm closes with a boss and the wall is filled (`mountToWall.fill.ts`). Built live, both engines, on the
 * sleeved walls right after the sleeves and before any boss (`wallsWithArms`, `mountToWall.setIn.ts`), so the screen
 * and the export hold the same arms; on a welled case the bosses are unioned on the arms and drilled through both in
 * the real solid.
 *
 * - THE ROOTS (`seatedArmsOf`): the declared roots in the seated frame (`data/wallParts.ts`, turned with the mount by
 *   `mountFaceSign`).
 * - THE REACH (`armReach`): rays from the root's centre and its four corners along its normal against the case's
 *   triangles. The first face a ray meets decides: a face of the case's solid at most `MOUNT_REACH_MM` away is reached,
 *   a wall's own or its foot's (`isWallFace`, `mountToWall.rays.ts`); a face that looks down is the plate's, reached on
 *   a welled case (the plate is in the case's solid) and left on a flat one (the walls print apart from the plate). A
 *   root that meets nothing is left as it is.
 * - THE BLOCK (`armBlock`): the root's rectangle, inset `ARM_EDGE_INSET_MM` from its edges, from `BLOCK_INSET_MM` inside
 *   the root (in the mount) to `BLOCK_OVERSHOOT_MM` past the farthest wall face its rays meet (a wall that leans, the
 *   chamfer's slope: the whole far face in the solid), short of the case's outer face by the part's own margin
 *   (`LykillWallFit.blockOuterMargin`, its folder's) at every ray (an arm never shows through the outside); a wall too thin for any
 *   reach takes a block to its first face, touching (`BLOCK_TOUCH_MM`).
 *
 * Pure: no store, no React. Every Manifold handle made here is the caller's.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Manifold, ManifoldToplevel, Mat4 } from 'manifold-3d';
import { mountFaceSign, type WallPartMountSpec } from '@/data/wallParts';
import { type WallTris, firstHit, isWallFace, throughSolid } from './mountToWall.rays';
import { MOUNT_REACH_MM, type MountArms, type SeatBoxMm, type MountArmRoot } from './mountToWall.types';
/** The block's rectangle stands this far inside the root's edges, so its sides never lie in the mount's own faces, mm. */
const ARM_EDGE_INSET_MM = 0.2;
/** Each block starts this far inside its root (in the mount) and runs this far past the farthest wall face its rays
 * meet, into the wall, mm. */
const BLOCK_INSET_MM = 0.2;
const BLOCK_OVERSHOOT_MM = 0.6;
/** A block on a wall too thin for any reach stops at its first face, in by this (touching; the union still joins). */
const BLOCK_TOUCH_MM = 0.05;
/** The corner rays start this far inside the block's edges. */
const CORNER_INSET_MM = 0.1;

const AXIS: Record<'x' | 'y' | 'z', THREE.Vector3> = {
  x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1),
};

/** `spec`'s declared arm roots in the seated frame. */
export function seatedArmsOf(spec: WallPartMountSpec): MountArmRoot[] {
  const sign = mountFaceSign(spec);
  return spec.arms.map((a) => ({
    name: a.name,
    normal: [a.normal[0] * sign, a.normal[1], a.normal[2] * sign],
    centreMm: [a.centreMm[0] * sign, a.centreMm[1], a.centreMm[2] * sign],
    rectMm: [a.rectMm[0], a.rectMm[1]],
    rectAxes: [a.rectAxes[0], a.rectAxes[1]],
  }));
}

/** One root as posed: its centre, normal and rectangle axes in the build frame, the block's half sides. */
export interface PosedArm {
  root: MountArmRoot;
  centre: THREE.Vector3;
  normal: THREE.Vector3;
  u: THREE.Vector3;
  v: THREE.Vector3;
  halfU: number;
  halfV: number;
}

/** `root` posed by `pose` (the seated frame into the build frame), its block's rectangle inset from the root's edges. */
export function poseArm(root: MountArmRoot, pose: THREE.Matrix4): PosedArm {
  const turn = new THREE.Matrix3().setFromMatrix4(pose);
  return {
    root,
    centre: new THREE.Vector3(...root.centreMm).applyMatrix4(pose),
    normal: new THREE.Vector3(...root.normal).applyMatrix3(turn).normalize(),
    u: AXIS[root.rectAxes[0]].clone().applyMatrix3(turn).normalize(),
    v: AXIS[root.rectAxes[1]].clone().applyMatrix3(turn).normalize(),
    halfU: root.rectMm[0] / 2 - ARM_EDGE_INSET_MM,
    halfV: root.rectMm[1] / 2 - ARM_EDGE_INSET_MM,
  };
}

/** An arm's reach: how far its centre ray runs to a wall, the block's length from the root along its normal and the
 * least room left between the block's far face and the case's outer face over the five rays; or why it is left. */
type ArmReach =
  | { reached: true; centreMm: number; blockMm: number; marginMm: number }
  | { reached: false; why: string };

/** The reach of `p` on `tris` (the case's triangles near it, the build frame); `plateInCase`: a face that looks down
 * is the case's solid (a welled case, its plate in it), else it is left; `marginMm`: how far inside the case's outer
 * face at every ray the block's far face stays. */
export function armReach(tris: WallTris, p: PosedArm, plateInCase: boolean, marginMm: number): ArmReach {
  const cu = p.halfU - CORNER_INSET_MM, cv = p.halfV - CORNER_INSET_MM;
  const origins = [[0, 0], [cu, cv], [-cu, cv], [cu, -cv], [-cu, -cv]].map(([du, dv]) =>
    p.centre.clone().addScaledVector(p.u, du).addScaledVector(p.v, dv));
  const hits = origins.map((o) => firstHit(tris, o, p.normal));
  const reach = hits.map((hit) => {
    if (!hit || hit.d > MOUNT_REACH_MM) return { wall: false, d: Infinity, downFace: false };
    const fn = tris.n[hit.tri];
    if (!isWallFace(fn) && !plateInCase) return { wall: false, d: hit.d, downFace: true };
    // A face met from inside: the root already stands in the case's solid.
    return { wall: true, d: fn.dot(p.normal) > 0 ? 0 : hit.d, downFace: false };
  });
  const centre = reach[0];
  if (!centre.wall) return { reached: false, why: centre.downFace ? 'meets the plate first, left as it is' : `meets no wall within ${MOUNT_REACH_MM} mm` };
  // The block's far face is flat and the wall's face may not be square to it: the block runs past the FARTHEST wall
  // ray by the overshoot, short of the outer face by the margin at every ray (cast on through the solid each meets).
  const solids = origins.map((o, k) => throughSolid(tris, o, p.normal, hits[k]));
  const wallMm = reach.filter((r) => r.wall).map((r) => r.d);
  const firstWallMm = Math.min(...wallMm), lastWallMm = Math.max(...wallMm);
  const outerMm = Math.min(...solids.map((x) => (x ? x.outMm : Infinity)));
  const blockMm = Math.max(firstWallMm + BLOCK_TOUCH_MM, Math.min(lastWallMm + BLOCK_OVERSHOOT_MM, outerMm - marginMm));
  return { reached: true, centreMm: centre.d, blockMm, marginMm: outerMm - blockMm };
}

/** The block of `p`: its rectangle from `BLOCK_INSET_MM` inside the root to `lengthMm` along its normal. The caller
 * owns it. */
export function armBlock(mf: ManifoldToplevel, p: PosedArm, lengthMm: number): Manifold {
  const cube = mf.Manifold.cube([2 * p.halfU, 2 * p.halfV, lengthMm + BLOCK_INSET_MM], false);
  const local = new THREE.Matrix4().makeTranslation(-p.halfU, -p.halfV, -BLOCK_INSET_MM);
  const place = new THREE.Matrix4().makeBasis(p.u, p.v, p.normal).setPosition(p.centre);
  try {
    return cube.transform(Array.from(place.multiply(local).elements) as unknown as Mat4);
  } finally {
    cube.delete();
  }
}

/** The arms of a part as the fill reads them (`MountArms`): each built block by its root's centre, its normal and its
 * up (the rectangle's side nearest the vertical, turned to look up), and the seat box's corners as posed. A root that
 * looks up or down more than its sides do is a post, not an arm: it closes no loop in plan and is left out. */
export function armsOf(arms: readonly PosedArm[], box: SeatBoxMm, pose: THREE.Matrix4): MountArms {
  const out = arms.flatMap((p): MountArms['arms'] => {
    const [side, half] = Math.abs(p.u.z) >= Math.abs(p.v.z) ? [p.u, p.halfU] : [p.v, p.halfV];
    if (Math.abs(p.normal.z) > Math.abs(side.z)) return [];
    const up = side.clone().multiplyScalar(side.z < 0 ? -1 : 1);
    return [{ name: p.root.name, centreMm: p.centre.toArray(), normal: p.normal.toArray(), up: up.toArray(), halfThickMm: half }];
  });
  const boxCorners: MountArms['boxCorners'] = [];
  for (const x of [box.min[0], box.max[0]]) for (const y of [box.min[1], box.max[1]]) for (const z of [box.min[2], box.max[2]]) {
    boxCorners.push(new THREE.Vector3(x, y, z).applyMatrix4(pose).toArray());
  }
  return { arms: out, boxCorners };
}
