/**
 * mountToWall.attach.ts -- AUTO ATTACH: a part on a wall seated on the wall NEAREST where it stands, square to that wall
 * with its face at its distance (the snap's seat, `mountToWall.snap/`: every wall mount's face flush with the wall's
 * outer face), then slid along that wall to the place where the MOST OF ITS PADS JOIN the walls, the nearest such place
 * to where it stood on a tie. Read once, on what the part's engine last built (the region inside the walls and the bare
 * walls, `mountToWall.standing.ts`), by the mount path's own readings and nothing of its own:
 *
 * - THE WALL (`readWallSeat`, `mountToWall.wallSeat/`): the part laid level about its seat point and read against the
 *   wall its end's point is nearest; its place along that wall and its height are where the slide starts.
 * - THE PLACES (`landingPlacesOf`): the landing's places on that wall (the part resolves there, its footprint stands
 *   inside the region and keeps clear of the other parts on the half, `othersTakenNow`), within `MOUNT_REACH_MM` of the
 *   start along the wall; each squared on the walls (`onWallPose`) and held only where the wall stands across the
 *   part's band (`wallAcrossBand`, the live check's reading).
 * - THE PADS (`armReach`, `mountToWall.arms.ts`): a pad joins where its arm reaches a wall at that pose, as the walls
 *   build the arms; on a welled half a face that looks down (the plate in the case) is reached, on a flat one it is
 *   left.
 *
 * A part with no pads is seated where it stands on that wall. Where no place holds the part across its band, it is
 * seated where it stands and its pads are read there; the collisions bar names what does not fit, as for any seat. A
 * part keeps Zero to Board's level hold where it has it.
 *
 * Pure of React; it reads the stores and writes nothing (the Edit menu's button writes the seat, `EditPartInfo.attach.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { LykillPartWallSeat } from '@/types/lykillBoard';
import type { SelectedPart } from '@/types/keyboardTypes.partSeat';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import { useGeometryStore } from '@/stores/geometryStore';
import { mountPoseOf } from './mountToWall.seat';
import { seatBoxOf } from './mountToWall.box';
import { seatedBandOf, wallAcrossBand } from './mountToWall.band';
import { armReach, poseArm, seatedArmsOf } from './mountToWall.arms';
import { trianglesNear, type WallTris } from './mountToWall.rays';
import { landingPlacesOf, readWallSeat } from './mountToWall.wallSeat';
import { anchorFieldOf } from './mountToWall.anchor';
import { levelledSeat, onWallPose, wallTrisOf } from './mountToWall.snap';
import { currentPartSeat, handNow, othersTakenNow, partBuiltNow, partLevelNow, partOptionNow, partWallFitNow, partWallsNow } from './mountToWall.standing';
import { MOUNT_REACH_MM, type SeatBoxMm, type MountArmRoot } from './mountToWall.types';

/** What Auto Attach found for a part: the seat to write, how many of its pads join the walls there and how many it
 * declares. */
export interface AutoAttach {
  seat: LykillPartWallSeat;
  padsJoined: number;
  padsDeclared: number;
}

/** Why Auto Attach found no seat for a part. */
export interface AutoAttachMiss {
  why: string;
}

/** How many of `arms` reach a wall with the part posed by `pose` on `tris` (the walls near it); `plateInCase`: a face
 * that looks down is the case's (a welled half); `marginMm`: how far short of the case's outer face a block stops. */
function padsJoinedAt(tris: WallTris, arms: readonly MountArmRoot[], pose: THREE.Matrix4, plateInCase: boolean, marginMm: number): number {
  return arms.filter((root) => armReach(tris, poseArm(root, pose), plateInCase, marginMm).reached).length;
}

/** The middle of `box` as posed by `pose`, and a radius round it that takes in every arm's reach. */
function reachSphereOf(box: SeatBoxMm, pose: THREE.Matrix4): { centre: THREE.Vector3; radius: number } {
  const centre = new THREE.Vector3((box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2).applyMatrix4(pose);
  const radius = Math.hypot(box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]) / 2 + MOUNT_REACH_MM + 5;
  return { centre, radius };
}

/**
 * THE AUTO ATTACH SEAT of `part` (see the header): the snapped seat on the nearest wall at the place where the most of
 * its pads join, or why there is none (its engine has not built it yet, it has no face to stand on a wall by, or no wall
 * holds it where it stands).
 */
export function autoAttachSeat(k: KeyboardState, part: SelectedPart): AutoAttach | AutoAttachMiss {
  const from = currentPartSeat(k, part);
  const built = partBuiltNow(part);
  const option = partOptionNow(k, part.id);
  const wallFit = partWallFitNow(k, part);
  const walls = partWallsNow(part.side);
  if (!from || !built?.region || !option || !wallFit || !walls) return { why: 'its case has not been built with it yet' };
  const box = seatBoxOf(option);
  const face = option.mount?.wallFace;
  if ('missing' in box || !face || !option.mount) return { why: 'it declares no face to stand on a wall by' };
  const hand = handNow(part.side);
  const { datumZ, region } = built;
  const read = readWallSeat(region, levelledSeat(from, box, datumZ), box, hand);
  if (!read) return { why: 'no wall holds it where it stands' };
  const level = partLevelNow(k, part);
  const hold = level ? { level: true as const } : {};
  const start: LykillPartWallSeat = { wall: read.wall, alongMm: read.alongMm, gapMm: -face.intoMm, turnDeg: 0, heightMm: read.heightMm, ...hold, ...anchorFieldOf(read) };
  const arms = seatedArmsOf(option.mount);
  const tris = wallTrisOf(walls);
  const plateInCase = useGeometryStore.getState()[part.side === 'right' ? 'halfEngineRight' : 'halfEngineLeft'] === 'sculpted';
  const startPose = onWallPose(region, tris, start, box, datumZ, face, hand);
  const sphere = reachSphereOf(box, mountPoseOf(startPose ?? from, box, datumZ));
  const near = trianglesNear(tris, sphere.centre, sphere.radius + MOUNT_REACH_MM);
  const padsAt = (pose: THREE.Matrix4): number => {
    const s = reachSphereOf(box, pose);
    return padsJoinedAt(trianglesNear(near, s.centre, s.radius), arms, pose, plateInCase, wallFit.blockOuterMargin);
  };
  const atStart = (): AutoAttach => ({
    seat: start, padsJoined: startPose ? padsAt(mountPoseOf(startPose, box, datumZ)) : 0, padsDeclared: arms.length,
  });
  if (arms.length === 0) return atStart();
  const band = seatedBandOf(option.mount);
  const places = [...landingPlacesOf(region, { label: option.label, landing: read.wall }, box, face.intoMm, hand, read.heightMm, othersTakenNow(k, part), wallFit.landing)]
    .filter((p) => Math.abs(p.alongMm - start.alongMm) <= MOUNT_REACH_MM)
    .sort((a, b) => Math.abs(a.alongMm - start.alongMm) - Math.abs(b.alongMm - start.alongMm));
  let best: AutoAttach | null = null;
  for (const place of places) {
    const seat: LykillPartWallSeat = { ...place, ...hold };
    const stood = onWallPose(region, tris, seat, box, datumZ, face, hand);
    if (!stood) continue;
    const pose = mountPoseOf(stood, box, datumZ);
    if (!wallAcrossBand(tris, band, pose)) continue;
    const padsJoined = padsAt(pose);
    if (!best || padsJoined > best.padsJoined) best = { seat, padsJoined, padsDeclared: arms.length };
    if (padsJoined === arms.length) break;
  }
  return best ?? atStart();
}

/** What the walls are called in a sentence. */
const WALL_NAMES: Record<LykillPartWallSeat['wall'], string> = {
  back: 'back wall', front: 'front wall', innerSide: 'inner side wall', outerSide: 'outer side wall',
};

/** The notice Auto Attach gives for `found`: where the part went and how many pads joined, or why it did not move. A
 * part none of whose pads reach a wall, and one that found no seat, are failures. */
export function autoAttachNotice(name: string, found: AutoAttach | AutoAttachMiss): { failed: boolean; text: string } {
  if ('why' in found) return { failed: true, text: `${name} was not attached: ${found.why}.` };
  const wall = WALL_NAMES[found.seat.wall];
  if (found.padsDeclared === 0) return { failed: false, text: `Attached to the ${wall}. Adjust with the gizmo.` };
  if (found.padsJoined === 0) return { failed: true, text: `Attached to the ${wall}: no pad reaches a wall there. Adjust with the gizmo.` };
  return { failed: false, text: `Attached to the ${wall}: ${found.padsJoined} pad${found.padsJoined === 1 ? '' : 's'} joined. Adjust with the gizmo.` };
}
