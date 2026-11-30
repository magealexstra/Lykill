/**
 * mountToWall.faceplateBore -- a bored part's bore (a heat insert's, see the header of `mountToWall.faceplate.ts`): the
 * insert's hole at the Export tab's bore tolerance and M3 length (`boredInsertHoleOf`), the bore the half publishes with
 * its dot and the surface it faces (`faceplateBoreOf`), and the dot's seat on the plate as built (`boredSeatOnPlate`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { PartInstance } from '@/types/keyboardTypes.partSeat';
import { insertHoleProfile, type CavityProfile } from '../shell/shellCavity';
import { facedSurfaceOf, plateSurfaceAlong, type PartBore, type PlateSurfaceGrid } from '../holes/holes.cut';
import * as THREE from 'three';
import { frameNormalOf } from './mountToWall.faceplatePlan';
import { resolveInsertHardware, type InsertBoreTolerances } from '@/data/hardwareCatalog';
import type { LykillPartPlanSeat } from '@/types/lykillBoard';
import type { FaceplateFrame } from './mountToWall.types';
import { faceplateBandPoseOf, type FaceplateOption, type FaceplatePart } from './mountToWall.faceplate';

/**
 * A BORED PART'S BORE (see the header): its dot the band frame's origin at `pose` (its face's centre), the surface it
 * faces read off the band frame's z against the up of the key it rides (`frame`), its diameter its hole's
 * (`faceplateHoleOf`: the fastener card's insert bore with the Export tab's tolerance), blind to `cavity`: the insert's
 * hole, its length and the melt chamber at that bore (`insertHoleProfile`, the card's M3 length the Export tab chose).
 */
export function faceplateBoreOf(fp: Pick<FaceplatePart, 'name' | 'pose' | 'frame' | 'hole'> & { part: Pick<PartInstance, 'id'>; cavity: CavityProfile }): PartBore {
  const at = new THREE.Vector3().setFromMatrixPosition(fp.pose);
  const up = frameNormalOf(fp.frame);
  return {
    partId: fp.part.id, name: fp.name, surface: facedSurfaceOf(new THREE.Vector3().setFromMatrixColumn(fp.pose, 2), up),
    at: [at.x, at.y, at.z], plateNormal: [up.x, up.y, up.z], sizeMm: fp.hole.maxXMm - fp.hole.minXMm, cavity: fp.cavity,
  };
}

/** A bored part's insert hole (see `faceplateBoreOf`): the screw's insert at the Export tab's bore tolerance and M3 length,
 * its pocket and melt chamber. Throws, named, for a part that names no insert screw (its folder's `part.insert`). */
export function boredInsertHoleOf(option: FaceplateOption, name: string, tolerances: InsertBoreTolerances | undefined): CavityProfile {
  if (option.insertScrew === undefined) throw new Error(`${name} is bored and names no insert screw (its folder's part.insert)`);
  return insertHoleProfile(resolveInsertHardware(option.insertScrew, tolerances));
}

/**
 * A BORED PART ON THE PLATE AS BUILT (see the header, A BORED PART): `seat` in `frame` with its dot carried along the
 * frame's up onto the top of `plate` (the half's plate as last built, `plateSurfaceAlong`): its height in its key's frame
 * is the plate's under its dot, never the key's top plane, so it stands on a curved web between keys and stays on it
 * when its key moves. `seat` as it is for a part that faces a wall or the base, with no plate built, and where no top of
 * the plate stands on that line (the bar names a bore over a key's socket, and one off the plate).
 */
export function boredSeatOnPlate(seat: LykillPartPlanSeat, frame: FaceplateFrame, plate: { z: number; surface?: PlateSurfaceGrid } | null): LykillPartPlanSeat {
  if (!plate) return seat;
  const pose = faceplateBandPoseOf(seat, frame);
  const up = frameNormalOf(frame);
  if (facedSurfaceOf(new THREE.Vector3().setFromMatrixColumn(pose, 2), up) !== 'plate') return seat;
  const at = new THREE.Vector3().setFromMatrixPosition(pose);
  const laid = plateSurfaceAlong(plate, at, up);
  return laid ? { ...seat, z: seat.z + laid.at.sub(at).dot(up) } : seat;
}
