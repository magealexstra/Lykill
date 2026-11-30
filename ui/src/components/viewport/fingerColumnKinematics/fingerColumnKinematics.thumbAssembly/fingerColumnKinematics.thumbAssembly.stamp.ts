/**
 * The thumb moves' defaults, the places a saved thumb move is measured from, for the saved moves' stamp: each is
 * written beside its move at a save and read again at a load, where a change of it re-solves the move so the key draws
 * where it did.
 *
 * Read from the pose itself with no saved move at all (every key's own move, every thumb switch move and every cluster
 * move taken off, the board's and the user's), welled and untented, at the hand `state` holds:
 *   - A THUMB SWITCH MOVE is laid into the cluster's shape before the anchor places it (`buildThumbClusterShape`, in the
 *     half's flat frame), so its default is the key at the shape stage: the cluster on its anchor, rows stepped, the
 *     shape's lean laid on, before the drop and the push (the `shape` stage of the key's record, else its `anchor`, the
 *     primary's own place; a lean turns the primary, so a leaned primary records its shape stage). A key
 *     whose shape stage moved it nowhere from its flat seat is read off its final pose less the cluster's drop, push
 *     and hand's own move, which every posed thumb key shares; a key the pose does not place (a file that sets the
 *     pose) is its pose.
 *   - THE CLUSTER MOVE turns about its pivot after the drop and the hand's own move, before the pose's push, which runs
 *     over the cluster with the move (`applyThumbUserAdjustments`, `pushThumbClusterAlong`), so its default is that
 *     pivot (`KeyNode.thumbClusterPivot`: the primary's place there, or the cluster's mean on a hand with no primary)
 *     with the turn of the key it is read from (the primary; with none, the first thumb key by id). A move saved over
 *     the pivot after the push reads it as a changed default once, and is solved again so the cluster holds its place.
 *
 * Imported by its path, not through the folder's `index.ts`: it reads the shown layout, which reads this folder.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { fileSetsPose, type LykillBoard } from '@/types/lykillBoard';
import type { KeyNode } from '@/types/keyboardTypes';
import type { WellPose } from '@/types/keyboardTypes.poseStages';
import type { ThumbMovesByBoard } from '@/types/keyboardTypes.thumbPlacement';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import { welledNodesOf } from '@/components/studio/boardSave/boardSave.riderMoves';
import { overrideWithoutMoves } from '@/stores/keyboardStore/selectionActions/selectionActions.boardAdjustments';
import { wellRefusalLineOf } from '@/stores/keyboardStore/keyboardStore.wellRefusal';
import { resolveShownBoard } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { resolvePrimaryThumbKeys } from './fingerColumnKinematics.thumbAssembly.members';

const RAD2DEG = 180 / Math.PI;

/** A default placement: the half's untented frame, mm, and an XYZ Euler turn in degrees (the pose's own order). */
export interface StampPose {
  position: [number, number, number];
  rotationDeg: [number, number, number];
}

const stampOf = (pose: WellPose): StampPose => ({
  position: [...pose.position],
  rotationDeg: [pose.rotation[0] * RAD2DEG, pose.rotation[1] * RAD2DEG, pose.rotation[2] * RAD2DEG],
});

/** `moves` with `boardId`'s switch and cluster moves taken off, its cluster tilt kept (the tilt is a pose input, not a
 * move). */
function withoutThumbMovesOf(moves: ThumbMovesByBoard, boardId: string): ThumbMovesByBoard {
  const own = moves[boardId];
  if (!own) return moves;
  return { ...moves, [boardId]: { switches: {}, clusterBySide: {}, ...(own.clusterTiltDeg !== undefined ? { clusterTiltDeg: own.clusterTiltDeg } : {}) } };
}

/** `state` with every saved move of `boardId` taken off: the keys' own moves (their other fields kept), the board's
 * welled and Hand Pose moves, and the thumb switch and cluster moves, the board's and the user's. */
function withoutMoves(state: KeyboardState, boardId: string): KeyboardState {
  const keyOverrides = Object.fromEntries(Object.entries(state.keyOverrides).map(([id, o]) => [id, overrideWithoutMoves(o, true) ?? {}]));
  return {
    ...state,
    keyOverrides,
    boardCurvedAdjustments: {},
    boardHandPoseMoves: {},
    thumbSwitchDeltas: withoutThumbMovesOf(state.thumbSwitchDeltas, boardId),
    boardThumbMoves: withoutThumbMovesOf(state.boardThumbMoves, boardId),
  };
}

/** The pose stages after the shape that move a thumb key in the untented pose, each the cluster's one translation. */
const AFTER_SHAPE = ['drop', 'clearance', 'planKeepOut'] as const;

/** A key's shape stage as its record holds it: the `shape` entry, else the `anchor` (the primary on the tip, its shape
 * stage moving it nowhere further); undefined where neither moved it. */
const recordedShapeOf = (n: KeyNode): WellPose | undefined => n.poseTrace?.shape?.pose ?? n.poseTrace?.anchor?.pose;

/**
 * Each thumb switch's and the cluster's default placement for the saved moves' stamp (see the file's head), for the
 * half `side` of `board` posed under `state` at its hand; null for a half with no thumb cluster, or a board the well
 * refuses (it has no welled pose).
 */
export function thumbMoveDefaultsOf(
  state: KeyboardState, board: LykillBoard, side: 'left' | 'right',
): { cluster: StampPose; switches: Record<string, StampPose> } | null {
  if (!fileSetsPose(board) && wellRefusalLineOf(state, board) !== null) return null;
  const thumbs = welledNodesOf(withoutMoves(state, board.id), board, false)
    .filter((n) => n.side === side && n.isThumb && !n.isTrackball)
    .sort((a, b) => (a.keyId < b.keyId ? -1 : a.keyId > b.keyId ? 1 : 0));
  if (thumbs.length === 0) return null;
  // The cluster's drop, push and hand's own move, read off a key whose record holds its shape stage: every posed thumb
  // key takes the same translation after the shape (no turn: the tents are off).
  const reference = thumbs.find((n) => recordedShapeOf(n) !== undefined);
  const referenceShape = reference && recordedShapeOf(reference);
  const afterShape = reference && referenceShape
    ? [0, 1, 2].map((i) => reference.position[i] - referenceShape.position[i])
    : undefined;
  const switches: Record<string, StampPose> = {};
  for (const n of thumbs) {
    const recorded = recordedShapeOf(n);
    if (recorded) {
      switches[n.keyId] = stampOf(recorded);
      continue;
    }
    const moved = AFTER_SHAPE.some((stage) => n.poseTrace?.[stage] !== undefined);
    if (!moved) {
      switches[n.keyId] = stampOf(n);
      continue;
    }
    if (!afterShape) {
      throw new Error(`thumbMoveDefaultsOf: ${board.id}'s ${side} thumb key ${n.keyId} was moved after its shape stage and no thumb key of the half records that stage.`);
    }
    switches[n.keyId] = stampOf({
      position: [n.position[0] - afterShape[0], n.position[1] - afterShape[1], n.position[2] - afterShape[2]],
      rotation: n.rotation,
    });
  }
  const primaryId = resolvePrimaryThumbKeys(resolveShownBoard(state, board)).keyId[side];
  const frameKey = thumbs.find((n) => n.keyId === primaryId) ?? thumbs[0];
  const pivot = frameKey.thumbClusterPivot;
  if (!pivot) {
    throw new Error(`thumbMoveDefaultsOf: ${board.id}'s ${side} thumb key ${frameKey.keyId} carries no cluster pivot.`);
  }
  return { cluster: { position: [...pivot], rotationDeg: stampOf(frameKey).rotationDeg }, switches };
}
