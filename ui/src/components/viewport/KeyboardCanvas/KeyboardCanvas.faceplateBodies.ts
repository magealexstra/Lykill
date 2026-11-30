/**
 * KeyboardCanvas.faceplateBodies -- a part set in the faceplate as a keep-out body of the collisions bar's pair check:
 * the viewport's validation reads the half's placed ones, the picker's Add reads a place a copy might take.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { FaceplatePartReports } from '../mountToWall/mountToWall.types';
import { partNameOn, partOptionOf } from '@/data/wallPartKinds';
import type { KeyBodyObb } from '../boardWellPose/boardWellPose.bodies';
import { faceplateBandPoseOf, fileToBandOf, takesFaceplate } from '../mountToWall/mountToWall.faceplate';
import { faceplatePartBodyName } from '../mountToWall/mountToWall.faceplateBase';
import * as THREE from 'three';
import type { PartInstance } from '@/types/keyboardTypes.partSeat';

/**
 * Each part set in the faceplate on a half (`reports`, its engine's, by the instance's id) as a body under the plate:
 * its mount's declared body box (`bodyBoxMm`, the mount file's frame) in its band frame at its seat in its key's frame, in the
 * half's own frame. A STANDING part (`mountToWall.faceplateBase.ts`) is its keep-out box (`FaceplatePartReport.keepOut`:
 * its body with its clearance and the Part Fit sliders over it), named by its own name, a body whose strike is a caution
 * (`KeyBodyObb.caution`). With the half's parts on its walls (`partBodiesOf`) it is a body of the pair check, so a wall
 * part's body that strikes it is a collision the bar names as any other. A standing part has a report (so a body) only
 * from the Hardware stage, when its base is built; before it the half resolves none.
 */
export function faceplateBodiesOf(reports: FaceplatePartReports, parts: readonly PartInstance[], body: string): KeyBodyObb[] {
  return parts.flatMap((part) => {
    const report = reports[part.id];
    const option = partOptionOf(part);
    if (!report || !option || !takesFaceplate(option)) return [];
    const { min, max } = report.keepOut ?? option.mount.bodyBoxMm;
    const pose = faceplateBandPoseOf(report.seat, report.frame).multiply(fileToBandOf(option.mount));
    const centre = new THREE.Vector3((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2).applyMatrix4(pose);
    const turn = new THREE.Matrix3().setFromMatrix4(pose);
    const axis = (v: THREE.Vector3): [number, number, number] => { const a = v.applyMatrix3(turn).normalize(); return [a.x, a.y, a.z]; };
    return [{
      name: faceplatePartBodyName(partNameOn(parts, part.id, body), part),
      centre: [centre.x, centre.y, centre.z],
      axes: [axis(new THREE.Vector3(1, 0, 0)), axis(new THREE.Vector3(0, 1, 0)), axis(new THREE.Vector3(0, 0, 1))],
      halfExtents: [(max[0] - min[0]) / 2, (max[1] - min[1]) / 2, (max[2] - min[2]) / 2],
      ...(report.keepOut ? { caution: true as const } : {}),
    }];
  });
}
