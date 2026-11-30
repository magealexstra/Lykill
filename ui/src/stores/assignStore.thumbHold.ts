/**
 * ASSIGNMENT NEVER MOVES A THUMB KEY. A welled thumb cluster is placed on its anchor (the primary thumb's pose on the
 * thumb tip; with no primary, the half's origin), and the board's cluster move (`welled.thumb.clusterBySide[hand]`)
 * is an offset from that anchor. An Assign act that changes a hand's primary (sets it, moves it, takes it off) moves
 * the anchor, so the act re-solves that hand's cluster move from the new anchor in the same undo step, and every thumb
 * key draws where it drew.
 *
 * THE SOLVE, per hand, in the welled pose under the tents (the cluster move is laid before them, `poseAssignedHand`):
 * the keys as they stood before the act (`thumbHoldOf`), and after the act with the hand's cluster move taken off. The
 * anchor's change is one rigid move of the whole cluster; the cluster move that takes the keys from where they now
 * stand back to where they stood is that move's inverse, written about the pivot the pose turns the cluster about
 * (`KeyNode.thumbClusterPivot`), the inverse of how the pose lays it on (`adjustPose`): a turn R and an offset o with
 * `R (x - p) + p + o`, read on the keys before the pose's push (`beforeThumbPush`), where the move is laid. The solved move goes into the board's thumb moves whole, and the user's cluster move for the
 * hand comes off, so the pose reads the solved move exactly (two moves composed are rounded, `posedThumbDeltasOf`).
 *
 * THE CHECK: the keys drawn after the act, tents laid on, against the keys drawn before it. A key further off than
 * `HOLD_TOLERANCE_MM` or turned more than `HOLD_TOLERANCE_DEG`, or a key the solve could not read, is said in the
 * collisions bar with its figures (`AssignMoved`): the act stands, the keys where it left them, and an undo takes it
 * back.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { fileSetsPose, type LykillBoard, type LykillHand } from '@/types/lykillBoard';
import type { KeyNode } from '@/types/keyboardTypes';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import type { ThumbBoardAdjustments, ThumbSwitchDelta } from '@/types/keyboardTypes.thumbDeltas';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { welledNodesOf } from '@/components/studio/boardSave/boardSave.riderMoves';
import { beforeThumbPush } from '@/components/viewport/fingerColumnKinematics/fingerColumnKinematics.thumbAssembly';
import { wellRefusalLineOf } from '@/stores/keyboardStore/keyboardStore.wellRefusal';
import { withThumbMovesChanged, type ThumbMoveChange } from '@/stores/keyboardStore/keyboardStore.thumbMoves';
import { ASSIGN_HANDS, type AssignWork } from '@/components/studio/edit/EditAssign.work';
import type { KeyRenameMap } from '@/stores/keyboardStore/keyboardStore.renameKeys';
import type { AssignMoved } from './assignStore';

/** How far a held thumb key may stand from where it stood, mm, and turn, degrees: the solve's own precision is far
 * finer; anything past these is a solve that did not hold. */
const HOLD_TOLERANCE_MM = 1e-3;
const HOLD_TOLERANCE_DEG = 1e-3;

/** One hand the act holds: its thumb keys by their ids before the act, as posed then (under the tents and not). */
interface HeldHand {
  hand: LykillHand;
  ids: readonly string[];
  untented: ReadonlyMap<string, KeyNode>;
  drawn: ReadonlyMap<string, KeyNode>;
}

/** The thumb keys an act holds, read before it is made. */
export interface ThumbHold {
  boardId: string;
  hands: readonly HeldHand[];
}

const handName = (hand: LykillHand): string => (hand === 'right' ? 'right hand' : 'left hand');

const byId = (nodes: readonly KeyNode[]): Map<string, KeyNode> => new Map(nodes.map((n) => [n.keyId, n]));

const matrixOf = (n: KeyNode): THREE.Matrix4 =>
  new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...n.rotation, 'XYZ')).setPosition(...n.position);

const quaternionOf = (n: KeyNode): THREE.Quaternion => new THREE.Quaternion().setFromEuler(new THREE.Euler(...n.rotation, 'XYZ'));

/** Board `boardId` as the session holds it, when the well poses it (a file that sets its pose, or a board refused the
 * well, has no welled cluster to hold). */
function welledBoardOf(state: KeyboardState, boardId: string): LykillBoard | undefined {
  const board = useBoardStore.getState().boards[boardId];
  return board && !fileSetsPose(board) && wellRefusalLineOf(state, board) === null ? board : undefined;
}

/**
 * What an act from `before` to `after` (the assignments by the ids before the act) must hold, read before it is made:
 * every hand whose primary thumb it changes, with its thumb keys as posed now. Null when it changes no hand's primary or
 * the board is not welled.
 */
export function thumbHoldOf(boardId: string, before: AssignWork, after: AssignWork): ThumbHold | null {
  const changed = ASSIGN_HANDS.filter((hand) => before[hand].primaryThumb !== after[hand].primaryThumb && before[hand].thumbs.length > 0);
  if (changed.length === 0) return null;
  const state = useKeyboardStore.getState();
  const board = welledBoardOf(state, boardId);
  if (!board) return null;
  const untented = byId(welledNodesOf(state, board, false));
  const drawn = byId(welledNodesOf(state, board, true));
  return {
    boardId,
    hands: changed.map((hand) => ({ hand, ids: before[hand].thumbs.filter((id) => untented.has(id)), untented, drawn })),
  };
}

/** A change that takes the cluster moves of `hands` off a board's thumb moves (the same move when it holds none). */
const withoutClusters = (hands: readonly LykillHand[]): ThumbMoveChange => (move) => {
  if (!hands.some((hand) => move.clusterBySide[hand])) return move;
  const clusterBySide = { ...move.clusterBySide };
  for (const hand of hands) delete clusterBySide[hand];
  return { ...move, clusterBySide };
};

/**
 * The cluster move that takes `now` (a key as posed with no cluster move, turned about `pivot`) to `was` (where it
 * stood): the rigid move between the two, as the pose lays a cluster move on (`adjustPose`).
 */
function clusterMoveBetween(now: KeyNode, was: KeyNode, pivot: readonly [number, number, number]): ThumbSwitchDelta {
  const move = matrixOf(was).multiply(matrixOf(now).invert());
  const turn = new THREE.Matrix4().extractRotation(move);
  const p = new THREE.Vector3(...pivot);
  const offset = new THREE.Vector3().setFromMatrixPosition(move).sub(p).add(p.clone().applyMatrix4(turn));
  const e = new THREE.Euler().setFromRotationMatrix(turn, 'XYZ');
  return { offsetX: offset.x, offsetY: offset.y, offsetZ: offset.z, rotX: e.x, rotY: e.y, rotZ: e.z };
}

/**
 * After the act is written (its renames `renames` made): each held hand's cluster move re-solved from its new anchor
 * and written into the same undo step, then the keys checked where they are drawn (see the file's head). What the bar
 * says of the keys it did not hold; null when every key stands where it stood.
 */
export function holdThumbKeys(hold: ThumbHold, renames: KeyRenameMap): AssignMoved | null {
  const rename = (id: string): string => renames.get(id) ?? id;
  const state = useKeyboardStore.getState();
  const board = welledBoardOf(state, hold.boardId);
  if (!board) return { line: 'Assign: the thumb keys were not held through the change of primary: the board is no longer welled', keyIds: [] };
  const hands = hold.hands.map((h) => h.hand);
  // The keys as the act leaves them with the held hands' cluster moves off.
  const bare = withThumbMovesChanged(state, hold.boardId, withoutClusters(hands), withoutClusters(hands));
  const unmoved = byId(welledNodesOf({ ...state, ...bare }, board, false));
  const problems: string[] = [];
  const clusterBySide: ThumbBoardAdjustments['clusterBySide'] = {};
  for (const held of hold.hands) {
    const ref = held.ids.find((id) => unmoved.has(rename(id)));
    // The move is laid on the cluster before the pose's push, so it is solved from the key there: laid so, the keys
    // stand where they stood, which was clear, and the push moves them no further.
    const posed = ref === undefined ? undefined : unmoved.get(rename(ref));
    const now = posed && beforeThumbPush(posed);
    const pivot = now?.thumbClusterPivot;
    if (ref === undefined || !now || !pivot) {
      problems.push(`the ${handName(held.hand)}'s thumb keys could not be read after the act, so their offsets were not re-solved`);
      continue;
    }
    clusterBySide[held.hand] = clusterMoveBetween(now, held.untented.get(ref)!, pivot);
  }
  // A hand that was solved takes its solved move in the board's thumb moves, and its user's move comes off; a hand
  // that could not be keeps its moves as they were.
  const solved = hold.hands.map((h) => h.hand).filter((hand) => clusterBySide[hand] !== undefined);
  if (solved.length > 0) {
    const written = withThumbMovesChanged(state, hold.boardId, withoutClusters(solved), withoutClusters(solved));
    const base = written.boardThumbMoves[hold.boardId] ?? { switches: {}, clusterBySide: {} };
    useKeyboardStore.setState({
      thumbSwitchDeltas: written.thumbSwitchDeltas,
      boardThumbMoves: { ...written.boardThumbMoves, [hold.boardId]: { ...base, clusterBySide: { ...base.clusterBySide, ...clusterBySide } } },
    });
  }
  // The check, where the keys are drawn.
  const drawn = byId(welledNodesOf(useKeyboardStore.getState(), board, true));
  const movedIds: string[] = [];
  for (const held of hold.hands) {
    let worstMm = 0;
    let worstDeg = 0;
    const off: string[] = [];
    for (const id of held.ids) {
      const was = held.drawn.get(id);
      const is = drawn.get(rename(id));
      if (!was || !is) {
        off.push(rename(id));
        continue;
      }
      const mm = new THREE.Vector3(...was.position).distanceTo(new THREE.Vector3(...is.position));
      const deg = THREE.MathUtils.radToDeg(quaternionOf(was).angleTo(quaternionOf(is)));
      if (mm > HOLD_TOLERANCE_MM || deg > HOLD_TOLERANCE_DEG) off.push(rename(id));
      worstMm = Math.max(worstMm, mm);
      worstDeg = Math.max(worstDeg, deg);
    }
    if (off.length === 0) continue;
    movedIds.push(...off);
    problems.push(`the ${handName(held.hand)}'s ${off.join(', ')} moved up to ${worstMm.toFixed(3)} mm and ${worstDeg.toFixed(3)} degrees`);
  }
  if (problems.length === 0) return null;
  return {
    line: `Assign: the change of primary thumb moved thumb keys: ${problems.join('; ')}. The act stands; undo takes it back`,
    keyIds: movedIds,
  };
}
