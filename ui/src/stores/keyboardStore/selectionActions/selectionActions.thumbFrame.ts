/**
 * selectionActions.thumbFrame -- a thumb key's edit carried into its rigid cluster's frame. On an assigned
 * loaded board, curved, a thumb switch's own delta is read in the FLAT half frame
 * (`buildThumbClusterShape`), and the key is drawn at `L * G`: L turns by `R_L = R_M * S`, the cluster move as posed
 * (the board's with the user's on top) after the shape's own turn into the half (`assignedThumbShapeTurn`: the
 * primary's flat turn undone, the anchor's pose -- the primary on the resting tip with the cluster's tilt -- and the
 * shape's lean, the one turn the assembly lays the cluster by). An edit read in the half frame (offset o, turn R about
 * the key's centre) is the same edit as offset `R_L^-1 o` and turn `R_L^-1 R R_L` in the flat frame. Every writer of a
 * thumb switch delta (the one writer, `groupMoveWrites`) goes through here, so the key moves as made at any cluster
 * tilt and lean. A key not drawn rigidly (Flat, PCB, Prebuilt, an unassigned board, no hand-model thumb) is drawn in
 * the half frame: no change.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { KeyboardState } from '../types';
import { isErgonomicMode } from '@/data/shapePresets';
import { assignedThumbShapeTurn } from '@/components/viewport/fingerColumnKinematics/fingerColumnKinematics.thumbAssembly';
import { resolveLoadedBoard, resolveShownBoard } from '../keyboardStore.offPcbSwitches';
import { posedThumbDeltasOf, thumbClusterTiltOf } from '../keyboardStore.thumbMoves';
import { selectIsPcbRendered } from '../keyboardStore.pcbMode';
import { fileSetsPose } from '@/types/lykillBoard';

/**
 * `R_L^-1` for one thumb switch, from the store as the canvas draws it (`buildShownHalfNodes`: the board with
 * its off-PCB keys, curved in Ergonomic mode unless PCB or Prebuilt). Null when the key is not drawn rigidly.
 */
export function thumbShapeFrameTurn(state: KeyboardState, switchId: string): THREE.Matrix4 | null {
  const loaded = resolveLoadedBoard();
  if (!loaded || fileSetsPose(loaded) || selectIsPcbRendered(state) || !isErgonomicMode(state.ergonomicMode)) return null;
  // The board as drawn (its own welled thumb shape, the shown cluster swapped in).
  const board = resolveShownBoard(state, loaded);
  const sw = board.switches.find((s) => s.id === switchId);
  if (!sw) return null;
  const bodySide = sw.side === 'right' ? 'right' : 'left';
  for (const hand of [bodySide, bodySide === 'left' ? 'right' : 'left'] as const) {
    const shape = assignedThumbShapeTurn({
      board, bodySide, hand, handKinematics: state.handKinematics,
      keyOverrides: state.keyOverrides,
      thumbClusterTiltDeg: thumbClusterTiltOf(state, board.id),
    });
    if (!shape || !shape.keyIds.includes(switchId)) continue;
    const move = posedThumbDeltasOf(state)[board.id]?.clusterBySide[hand];
    return new THREE.Matrix4()
      .makeRotationFromEuler(new THREE.Euler(move?.rotX ?? 0, move?.rotY ?? 0, move?.rotZ ?? 0, 'XYZ'))
      .multiply(shape.turn)
      .invert();
  }
  return null;
}

/**
 * One edit -- a shift and a turn about the key's centre -- read in the half frame, carried by `toFlat`
 * (`thumbShapeFrameTurn`) into the cluster's flat frame; unchanged when null: the shift is carried as a vector, the
 * turn conjugated (`toFlat * R * toFlat^-1`).
 */
export function thumbMoveIntoShapeFrame(
  shift: THREE.Vector3, turn: THREE.Quaternion, toFlat: THREE.Matrix4 | null,
): { shift: THREE.Vector3; turn: THREE.Quaternion } {
  return toFlat
    ? {
      shift: shift.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(toFlat)),
      turn: new THREE.Quaternion().setFromRotationMatrix(
        toFlat.clone().multiply(new THREE.Matrix4().makeRotationFromQuaternion(turn)).multiply(toFlat.clone().invert()),
      ),
    }
    : { shift, turn };
}
