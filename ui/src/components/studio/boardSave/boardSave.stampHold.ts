/**
 * boardSave.stampHold -- THE LOAD'S RE-SOLVE of a board file's active set under the hand in use (`lykillBoard.stamp.ts`,
 * `lykillBoard.handSets.ts`).
 *
 * The active set comes from the chain (`resolvedHandSetOf`): its moves (the deltas) from the hand's own set, else its
 * size's, else none; its neither places and part seats entry by entry down the whole chain. Each set carries the hand
 * it was recorded under (`LykillHandSet.stamp`), and each stamped move the default it was measured from. At load each
 * default is computed again under THE SET'S OWN STAMP (`stateAtHand`: the board's own settings as its open leaves
 * them, the hand the stamp holds laid on; the live state itself where the stamp is the hand in use, `sameHandStamp`).
 * - Where a default is its stamp, the move is read as it is: under another hand than its set's (a borrowed set), its
 *   offset rides onto the hand in use's default (the move follows the hand).
 * - Where it is not, the computation under it changed, and the move is solved again over the new default so its
 *   absolute place holds (`moveOver`).
 * - A move with no stamp stands over its default as computed now, and is named in the log.
 * The moves so held are the store's under that hand from then on (`holdFileMoves`), so the board open, the hand change,
 * the project open, Reset Board and Reset to Board Defaults all read them.
 *
 * A thumb switch's move is laid in the cluster's flat frame before the anchor places it: it is solved in that frame
 * (`thumbMoveFrameOf`), and on a half whose cluster move is held it is held in the cluster's frame, carried by the
 * change the cluster's default took, so the cluster move and the switch moves together hold every key once.
 *
 * A neither key's place on its hand's anchor is held the same way, under the stamp of the set that gave it: where the
 * anchor computed again is not the place's stamp, the place is solved again over it (`placeOverAnchor`) and held
 * (`holdNeitherPlaces`), one log line naming the keys. The board's part seats are held beside them on every hand
 * posed, on the half's anchor they were measured from (`boardSave.partSeatHold.ts`); a seat that could not be held is
 * the bar's line.
 *
 * A re-solve writes one log line (the board and the moves, `logMovesResolved`). A held place that now collides is said
 * by the bar's own collision line, as any key's; these moves have no slider, so none falls past a range. A Hand Pose
 * move of a neither key is the flat engine's and is read as it is; a move whose key the pose does not give (a deleted
 * key) is kept as the file has it.
 *
 * The live hand's stamp and the state under a set's stamp are the save's (`handStampOf`, `stateAtHand`,
 * `boardSave.stamp.ts`): the stamp a Save writes is the one the hold compares.
 *
 * Imported for its registration (`registerFileMoveHolder`): the store's board open and hand change call it through
 * the seam, since the pose this reads cannot be imported by the store.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type * as THREE from 'three';
import type { LykillBoard, LykillKeyAdjustment, LykillStampPose, NeitherPlace } from '@/types/lykillBoard';
import type { KeyNode } from '@/types/keyboardTypes';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import type { ThumbBoardAdjustments, ThumbSwitchDelta } from '@/types/keyboardTypes.thumbDeltas';
import { sameHandStamp, type LykillHandStamp } from '@/types/lykillBoard.stamp';
import {
  curvedAdjustmentsOfBoard, handPoseMovesOfBoard, holdFileMoves, registerFileMoveHolder, thumbMovesOfBoard,
} from '@/stores/keyboardStore/selectionActions/selectionActions.boardAdjustments';
import { changeBetween, defaultShift, moveOver, sameDefault, sparseMove, stampOf, turnOfStamp, type PartialMove } from '@/stores/keyboardStore/keyboardStore.moveCompose';
import { logMovesResolved, logMovesUnstamped } from '@/stores/keyboardStore/keyboardStore.savedMoveStamp';
import { handSetIdOf, resolvedHandSetOf } from '@/stores/keyboardStore/keyboardStore.handSets';
import { appendLog } from '@/stores/logStore';
import { holdNeitherPlaces, placeOverAnchor } from '@/components/viewport/boardWellPose/boardWellPose.neitherPlace';
import {
  fingerDefaultsOf, handPoseDefaultsOf, handStampOf, neitherKeysOf, posedWelled, stateAtHand, thumbDefaultsOf, thumbMoveFrameOf,
} from './boardSave.stamp';
import { untentedNodes } from './boardSave.neither';
import { holdPartSeats } from './boardSave.partSeatHold';

/** One move of the file, by the name the log gives it: its six figures, its stamp and how to read its default now. */
interface FileMove {
  name: string;
  move: PartialMove;
  stamp: LykillStampPose | undefined;
  fresh: () => LykillStampPose | undefined;
  /** For a move laid in a frame of its own: that frame then and now (`moveOver`); null where it cannot be read. */
  frames?: (stamp: LykillStampPose, fresh: LykillStampPose) => { then: THREE.Quaternion; now: THREE.Quaternion } | null;
  /** For a move whose place rides another held move (a thumb switch's, its cluster's): the change that one's default took. */
  carry?: () => THREE.Matrix4 | undefined;
  write: (move: PartialMove) => void;
}

/** The figure of a shift for the log: mm to 0.01 and degrees to 0.01. */
const shiftText = (stamp: LykillStampPose, fresh: LykillStampPose): string => {
  const s = defaultShift(stamp, fresh);
  return `${s.mm.toFixed(2)} mm, ${s.deg.toFixed(2)} deg`;
};

/** A thumb move's six figures from a solved move. */
const sixOf = (m: PartialMove): ThumbSwitchDelta => ({
  offsetX: m.offsetX ?? 0, offsetY: m.offsetY ?? 0, offsetZ: m.offsetZ ?? 0, rotX: m.rotX ?? 0, rotY: m.rotY ?? 0, rotZ: m.rotZ ?? 0,
});

/** Reads a default lazily: the pose is built once, and only when a stamped move asks for it. */
function lazy<T>(build: () => T): () => T {
  let value: T | undefined;
  let built = false;
  return () => {
    if (!built) {
      value = build();
      built = true;
    }
    return value as T;
  };
}

/** The state under each set's stamp, read once a stamp: the live state where the stamp is the hand in use. */
function posingByStamp(state: KeyboardState): (stamp: LykillHandStamp) => KeyboardState {
  const live = lazy(() => handStampOf(state));
  const known: { stamp: LykillHandStamp; posing: KeyboardState }[] = [];
  return (stamp) => {
    const found = known.find((k) => k.stamp === stamp || sameHandStamp(k.stamp, stamp));
    if (found) return found.posing;
    const posing = sameHandStamp(stamp, live()) ? state : stateAtHand(state, stamp);
    known.push({ stamp, posing });
    return posing;
  };
}

/**
 * `board`'s neither places under the hand in use, held at load (see the file's head): each place's anchor computed
 * again under the stamp of the set it came from (`posingAt`), the place solved again where the anchor is not its stamp.
 */
function holdNeitherPlacesOfSet(state: KeyboardState, board: LykillBoard, posingAt: (stamp: LykillHandStamp) => KeyboardState): void {
  const hand = handSetIdOf(state);
  const picks = Object.entries(resolvedHandSetOf(board, hand).neitherPlaces);
  if (picks.length === 0) return;
  const welled = posedWelled(state, board);
  const nodesBy = new Map<KeyboardState, Map<string, KeyNode>>();
  const nodeOf = (posing: KeyboardState, id: string): KeyNode | undefined => {
    if (!welled) return undefined;
    if (!nodesBy.has(posing)) nodesBy.set(posing, new Map(untentedNodes(posing, board).map((n) => [n.keyId, n])));
    return nodesBy.get(posing)?.get(id);
  };
  const held: Record<string, NeitherPlace> = {};
  const resolved: string[] = [];
  for (const [id, pick] of picks) {
    const p = pick.value;
    held[id] = { position: p.position, rotationDeg: p.rotationDeg };
    const anchor = nodeOf(posingAt(pick.stamp), id)?.handAnchor?.untented;
    // A key the pose does not give (deleted, or no welled pose) keeps its place as the file has it.
    if (!anchor) continue;
    const fresh = stampOf(anchor.position, anchor.rotation);
    if (sameDefault(p.stamp, fresh)) continue;
    held[id] = placeOverAnchor(held[id], p.stamp, fresh);
    const shift = defaultShift(p.stamp, fresh);
    resolved.push(`${id} (neither place from the ${pick.setId} set, ${shift.mm.toFixed(2)} mm, ${shift.deg.toFixed(2)} deg)`);
  }
  holdNeitherPlaces(board, hand, held);
  if (resolved.length > 0) {
    appendLog({
      level: 'note', source: 'engine', boardId: board.id,
      message: `The anchor under ${resolved.length === 1 ? 'a neither place' : `${resolved.length} neither places`} changed; solved again so the key stands where it was saved: ${resolved.join(', ')}.`,
    });
  }
}

/**
 * `board`'s active set under the hand in use held at load (see the file's head), at `state` (the board's own settings
 * and the hand in use); the bar's lines of a move that could not be held.
 */
export function holdSavedMoves(state: KeyboardState, board: LykillBoard): string[] {
  const hand = handSetIdOf(state);
  const deltas = resolvedHandSetOf(board, hand).deltas;
  const keyOverrides: Record<string, LykillKeyAdjustment> = curvedAdjustmentsOfBoard(board, hand);
  const handPoseMoves: Record<string, LykillKeyAdjustment> = handPoseMovesOfBoard(board, hand);
  const thumb: ThumbBoardAdjustments | undefined = thumbMovesOfBoard(board, hand);
  const posingAt = posingByStamp(state);
  // The deltas' defaults, under the stamp of the set they came from.
  const posing = deltas ? posingAt(deltas.stamp) : state;
  const fingers = lazy(() => fingerDefaultsOf(posing, board));
  const plan = lazy(() => handPoseDefaultsOf(posing, board));
  const thumbs = lazy(() => thumbDefaultsOf(posing, board));
  const neither = neitherKeysOf(state, board);
  // The frame of each half's thumb switch moves, read once a switch's default is found changed (`thumbMoveFrameOf`).
  const frameBySide = new Map<'left' | 'right', THREE.Quaternion | null>();
  const frameOf = (side: 'left' | 'right', probeId: string): THREE.Quaternion | null => {
    if (!frameBySide.has(side)) frameBySide.set(side, thumbMoveFrameOf(posing, board, side, probeId));
    return frameBySide.get(side) ?? null;
  };

  const moves: FileMove[] = [];
  for (const [id, move] of Object.entries(deltas?.value.adjustments?.keyOverrides ?? {})) {
    moves.push({ name: id, move, stamp: move.stamp, fresh: () => fingers().get(id), write: (m) => { keyOverrides[id] = sparseMove(sixOf(m)); } });
  }
  for (const [id, move] of Object.entries(deltas?.value.handPoseMoves ?? {})) {
    if (neither.has(id)) continue;
    moves.push({ name: `${id} (Hand Pose)`, move, stamp: move.stamp, fresh: () => plan().get(id), write: (m) => { handPoseMoves[id] = sparseMove(sixOf(m)); } });
  }
  const fileThumb = deltas?.value.thumb;
  if (fileThumb && thumb) {
    for (const [id, move] of Object.entries(fileThumb.switches)) {
      const sideOf = (): 'left' | 'right' | undefined => (thumbs().left?.switches.has(id) ? 'left' : thumbs().right?.switches.has(id) ? 'right' : undefined);
      moves.push({
        name: `${id} (thumb)`, move, stamp: move.stamp,
        fresh: () => thumbs().left?.switches.get(id) ?? thumbs().right?.switches.get(id),
        // A switch's move is laid in the cluster's flat frame, before the anchor turns it: solved in that frame, as it
        // stood then and as it stands now (`thumbMoveFrameOf`; the frame then is the frame now carried by the turn the
        // default itself took, the key's flat seat being the file's).
        frames: (stamp, fresh) => {
          const side = sideOf();
          const now = side ? frameOf(side, id) : null;
          return now ? { then: turnOfStamp(stamp).multiply(turnOfStamp(fresh).invert()).multiply(now), now } : null;
        },
        // A half whose cluster move is held: the cluster move is solved to hold the cluster, and it carries every switch
        // with it, so a switch's place is held in the cluster's frame (carried by the change its cluster's default took).
        carry: () => {
          const side = sideOf();
          const cluster = side ? fileThumb.clusterBySide[side] : undefined;
          const fresh = side ? thumbs()[side]?.cluster : undefined;
          return cluster?.stamp && fresh && !sameDefault(cluster.stamp, fresh) ? changeBetween(cluster.stamp, fresh) : undefined;
        },
        write: (m) => { thumb.switches[id] = sixOf(m); },
      });
    }
    for (const side of ['left', 'right'] as const) {
      const move = fileThumb.clusterBySide[side];
      if (!move) continue;
      moves.push({
        name: `the ${side} thumb cluster`, move, stamp: move.stamp, fresh: () => thumbs()[side]?.cluster,
        write: (m) => { thumb.clusterBySide[side] = sixOf(m); },
      });
    }
  }

  const resolved: string[] = [];
  const unstamped: string[] = [];
  const unheld: string[] = [];
  for (const m of moves) {
    if (!m.stamp) {
      unstamped.push(m.name);
      continue;
    }
    const fresh = m.fresh();
    // A key the pose does not give (deleted) keeps its move as the file has it.
    if (!fresh) continue;
    const carry = m.carry?.();
    if (sameDefault(m.stamp, fresh) && !carry) continue;
    const frames = m.frames ? m.frames(m.stamp, fresh) : undefined;
    if (frames === null) {
      unheld.push(`The default under the saved ${m.name} changed, and the frame its move is laid in could not be read: the move is read as the file has it, so the key stands off where it was saved.`);
      continue;
    }
    m.write(moveOver(m.stamp, m.move, fresh, frames, carry));
    resolved.push(`${m.name} (${shiftText(m.stamp, fresh)})`);
  }
  holdFileMoves(board, hand, { keyOverrides, handPoseMoves, thumb });
  // The neither keys' places on their hand's anchor, each held under its own set's stamp.
  holdNeitherPlacesOfSet(state, board, posingAt);
  const from = deltas ? ` (the ${deltas.setId} set${deltas.from === 'own' ? '' : `, borrowed by ${hand}`})` : '';
  logMovesUnstamped(board.id, unstamped.map((name) => `${name}${from}`));
  logMovesResolved(board.id, resolved.map((name) => `${name}${from}`));
  return unheld;
}

// The part seats, each measured from its half's anchor, are held beside the moves on every hand posed, their lines
// joining the bar's (`boardSave.partSeatHold.ts`).
registerFileMoveHolder({ moves: holdSavedMoves, seats: holdPartSeats });
