/**
 * Align's frame: the axes the Align buttons read a set in and the turn that carries their shifts back into the half.
 * It is the DOF card's Nudge Frame (`nudgeFrame`: World, Board or Part), with the one definition the steppers, the
 * gizmo and the hotkeys read (`frameQuaternionOf`). The frame is one for the whole set: World the desk (identity),
 * Board and Part the anchor key's, the anchor being the one a stepper's Group act takes (`anchorFrameOf`: the primary
 * key when it is in the set, else the first drawn member). A key is read where the shown layout has it, carried into
 * the scene by its half and into the frame; its cap axes are read in the frame too, so a cluster whose keys share the
 * frame's yaw reads square in it. A shift the maths comes to in the frame is carried into each key's own Board frame
 * (`Q_board(key)^-1 * Q_frame`, the frame `shiftMembers` takes a shift in), so the written move is the record a nudge of
 * that key writes. A faceplate part in the set is read the same way by its band (`framedPartsOf`): the band frame's
 * centre and axes in the scene, its Board the one a nudge of the part writes in (`partMemberFrameOf`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { membersOfIds } from '@/stores/keyboardStore/selectionActions/selectionActions.group';
import { frameQuaternionOf, memberFramesOf } from '@/stores/keyboardStore/selectionActions/selectionActions.frames';
import { anchorFrameOf } from '@/stores/keyboardStore/selectionActions/selectionActions.move';
import { readShownKeyPoses, shownKeyFramesOf, shownSelectionKeyFrames } from '@/components/viewport/SelectionGizmo';
import { halfMatrixOf } from '@/components/viewport/SelectionGizmo/SelectionGizmo.shownKeys';
import { faceplatePartNow, halfPointInScene, partMemberFrameOf } from '@/components/viewport/mountToWall/mountToWall.standing';
import { faceplateBandPoseOf, faceplateBandRectOf } from '@/components/viewport/mountToWall/mountToWall.faceplate';
import type { SelectedPart } from '@/types/keyboardTypes.partSeat';
import type { AlignKey } from './EditNudgeSection.alignMath';

/** The frame a set is read in: its orientation in the scene, and the anchor key it came from (null in World). */
export interface AlignFrame {
  quat: THREE.Quaternion;
  anchorId: string | null;
}

/** A set read in a frame: the keys as the maths reads them, and each key's turn from a vector in the frame to its Board. */
export interface FramedKeys {
  keys: AlignKey[];
  toBoard: Map<string, THREE.Quaternion>;
}

/**
 * The frame the Nudge Frame selector names for the set `ids`. World is the desk. Board and Part are the anchor key's:
 * `preferId` when it is drawn (the twin of the first set's anchor, so a mirrored set reads in the mirrored frame), else
 * the anchor a stepper's Group act takes. Null when the selector names a key frame and no key of the set is drawn.
 */
export function alignFrameOf(ids: readonly string[], parts: readonly SelectedPart[], preferId?: string): AlignFrame | null {
  const state = useKeyboardStore.getState();
  if (state.nudgeFrame === 'world') return { quat: new THREE.Quaternion(), anchorId: null };
  const members = [
    ...membersOfIds(state, ids).map(({ id, kind, side }) => ({ id, kind, side })),
    ...parts.map(({ id, side }) => ({ id, kind: 'part' as const, side })),
  ];
  const frames = memberFramesOf(state, members, shownSelectionKeyFrames);
  const anchor = (preferId ? frames.get(preferId) : undefined) ?? anchorFrameOf(state, members, frames);
  if (!anchor) return null;
  return { quat: frameQuaternionOf(anchor, state.nudgeFrame), anchorId: anchor.id };
}

/**
 * `ids` read in `frame`: each drawn key's place (the scene place carried into the frame), its cap axes in the frame's
 * plan and its cap size, with the turn that carries a vector of the frame into the key's Board frame. A key not drawn
 * is left out; none drawn reads empty.
 */
export function framedKeysOf(ids: readonly string[], frame: AlignFrame): FramedKeys {
  const shown = readShownKeyPoses();
  const none: FramedKeys = { keys: [], toBoard: new Map() };
  if (!shown) return none;
  const nodes = new Map([...shown.leftNodes, ...shown.rightNodes].map((n) => [n.keyId, n]));
  const halves = { left: halfMatrixOf(shown.leftTransform), right: halfMatrixOf(shown.rightTransform) };
  const intoFrame = frame.quat.clone().invert();
  const out: FramedKeys = { keys: [], toBoard: new Map() };
  for (const key of shownKeyFramesOf(ids, shown)) {
    const node = nodes.get(key.id);
    if (!node) continue;
    const at = new THREE.Vector3(...node.position).applyMatrix4(halves[key.side]).applyQuaternion(intoFrame);
    const turn = intoFrame.clone().multiply(frameQuaternionOf(key, 'part'));
    const a = new THREE.Vector3(1, 0, 0).applyQuaternion(turn);
    const b = new THREE.Vector3(0, 1, 0).applyQuaternion(turn);
    out.keys.push({
      id: key.id, x: at.x, y: at.y, z: at.z, rotationDeg: (Math.atan2(a.y, a.x) * 180) / Math.PI,
      unitWidth: node.unitWidth, unitHeight: node.unitHeight, plan: { ax: a.x, ay: a.y, bx: b.x, by: b.y },
    });
    out.toBoard.set(key.id, frameQuaternionOf(key, 'board').invert().multiply(frame.quat));
  }
  return out;
}

/**
 * `parts`, faceplate parts, read in `frame` as `framedKeysOf` reads keys: each part's band centre in the frame's plan, its
 * band's axes there and its band's size (`AlignKey.band`), with the turn from a vector of the frame into the part's Board
 * (`partMemberFrameOf`: the key it rides under it in a welled half). A part not set in the faceplate, or not yet resolved
 * by its engine, is left out.
 */
export function framedPartsOf(parts: readonly SelectedPart[], frame: AlignFrame): FramedKeys {
  const state = useKeyboardStore.getState();
  const intoFrame = frame.quat.clone().invert();
  const out: FramedKeys = { keys: [], toBoard: new Map() };
  for (const part of parts) {
    const inPlate = faceplatePartNow(state, part);
    const member = partMemberFrameOf(state, part);
    if (!inPlate || !member) continue;
    const band = faceplateBandRectOf(inPlate.option.mount);
    const centre = new THREE.Vector3().setFromMatrixPosition(faceplateBandPoseOf(inPlate.seat, inPlate.frame));
    const at = halfPointInScene(centre, part.side).applyQuaternion(intoFrame);
    const turn = intoFrame.clone().multiply(frameQuaternionOf(member, 'part'));
    const a = new THREE.Vector3(1, 0, 0).applyQuaternion(turn);
    const b = new THREE.Vector3(0, 1, 0).applyQuaternion(turn);
    out.keys.push({
      id: part.id, x: at.x, y: at.y, z: at.z, rotationDeg: (Math.atan2(a.y, a.x) * 180) / Math.PI,
      unitWidth: 0, unitHeight: 0, plan: { ax: a.x, ay: a.y, bx: b.x, by: b.y },
      band: { widthMm: band.maxXMm - band.minXMm, heightMm: band.maxYMm - band.minYMm },
    });
    out.toBoard.set(part.id, frameQuaternionOf(member, 'board').invert().multiply(frame.quat));
  }
  return out;
}
