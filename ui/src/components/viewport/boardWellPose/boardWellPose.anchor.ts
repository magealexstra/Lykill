/**
 * THE HALF'S ANCHOR (`halfAnchorOf`): one frame a hand, the thumb cluster's default placement, which the hand's neither
 * keys and the parts set on the board ride (`boardWellPose.neitherPlace.ts` for what it is, `KeyNode.handAnchor` where
 * the pose writes it). It moves with the hand, the profile, the tents and every other input of the pose, and with no
 * saved move: a key's move, a thumb switch's or the cluster's own move leaves it where it is.
 *
 * It is the anchor the half takes when it is drawn welled, whatever level is shown (the welled engine, no PCB drawn),
 * at the board height the welled board is drawn at. A board the app never poses welled (its file sets the pose, it is
 * flat only, or the well refuses it) has none: the half's own frame, identity, `welled` false.
 *
 * AT OPEN (`halfAnchorAtOpen`, the load's hold of the seats stamped with it): the anchor at the height the hand's set
 * saved, the least it cached (`LykillHandSet.boardHeight.leastMm`) with the raise it saved over it. That is the height
 * the Save read the anchor at, and the height the board's first build holds (its reports re-solve the raise over the
 * least computed, `keyboardStore.boardHeight.ts`), so the anchor at open is the anchor at the build and no seat is
 * solved again for the height. A set that caches no least gives no anchor at open. The live read (`halfAnchorOf`) takes the height as the board stands (`welledLeastOf`: the cache until the
 * open's first report, then the reach).
 *
 * THE THUMB'S LINE (`thumbLineOf`): in plan, through the posed pointer home key and the anchor, both read off the same
 * pose with no saved move. The pose builds it from the anchor before the anchor's push (`placeThumbCluster`) and runs
 * its own push along it, the anchor's and the cluster's after the moves; the anchor's push keeps the anchor on it. The
 * line read here is the pose's own (`KeyNode.thumbClearance.along`): the line the bar's Push clear slides a cluster
 * along (`validation/pushClear.ts`) is the pose's, by construction.
 *
 * Imported by its path, not through the folder's `index.ts`: it reads the shown layout, which reads this folder.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { fileSetsPose, type LykillBoard } from '@/types/lykillBoard';
import type { ResolvedHandSet } from '@/types/lykillBoard.handSets';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import type { KeyNode } from '@/types/keyboardTypes';
import { wellRefusalLineOf } from '@/stores/keyboardStore/keyboardStore.wellRefusal';
import { resolveRenderBoard } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { overrideWithoutMoves } from '@/stores/keyboardStore/selectionActions/selectionActions.boardAdjustments';
import { buildShownHalfNodes } from '@/components/viewport/KeyboardCanvas/KeyboardCanvas.keyNodes';
import { EFFECTIVE_SWITCH_STATE_KEYS, SHOWN_LAYOUT_STATE_KEYS } from '@/components/viewport/KeyboardCanvas/KeyboardCanvas.stateKeys';
import { sculptedBoardHeightOf } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.height';
import { welledLeastOf, type WelledLeastRead } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.reach';
import type { ThumbMovesByBoard } from '@/types/keyboardTypes.thumbPlacement';
import * as THREE from 'three';
import { poseMatrix } from './boardWellPose.neitherPlace';
import { handTentInverseMatrix } from './boardWellPose.tent';

/**
 * A half's anchor: `drawn`, the anchor's frame in the half's frame as the half is drawn (the tents and the tilt laid
 * on), and `untented`, the same before the tents; each a `THREE.Matrix4`'s `elements` (16, column-major). `welled`
 * false, both identity, on a board with no welled pose.
 */
export interface HalfAnchor {
  drawn: number[];
  untented: number[];
  welled: boolean;
}

const IDENTITY: readonly number[] = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** The anchor of a board with no welled pose. */
const unwelled = (): HalfAnchor => ({ drawn: [...IDENTITY], untented: [...IDENTITY], welled: false });

/** `moves` with every board's switch and cluster moves taken off, the cluster's tilt kept (a pose input). */
function withoutThumbMoves(moves: ThumbMovesByBoard): ThumbMovesByBoard {
  return Object.fromEntries(Object.entries(moves).map(([id, m]) => [
    id, { switches: {}, clusterBySide: {}, ...(m.clusterTiltDeg !== undefined ? { clusterTiltDeg: m.clusterTiltDeg } : {}) },
  ]));
}

/**
 * `state` as the anchor is read at: welled, no PCB drawn, and no saved move (the keys' own moves, the board's welled
 * and Hand Pose moves, the thumb switch and cluster moves), none of which the anchor reads. So a drag finds the anchor
 * it read the time before.
 */
function anchorState(state: KeyboardState): KeyboardState {
  return {
    ...state,
    ergonomicMode: 'ergonomic',
    useStandardPcb: false,
    keyOverrides: Object.fromEntries(Object.entries(state.keyOverrides).map(([id, o]) => [id, overrideWithoutMoves(o, true) ?? {}])),
    boardCurvedAdjustments: {},
    boardHandPoseMoves: {},
    thumbSwitchDeltas: withoutThumbMoves(state.thumbSwitchDeltas),
    boardThumbMoves: withoutThumbMoves(state.boardThumbMoves),
  };
}

/** The slices `anchorState` writes, compared by value. */
const WRITTEN: ReadonlySet<string> = new Set(['keyOverrides', 'boardCurvedAdjustments', 'boardHandPoseMoves', 'thumbSwitchDeltas', 'boardThumbMoves']);

/** One read of a hand's anchor: the anchor, the hand's pointer home key as the same pose places it, untented, in the
 * half's frame (null where the pose gives no pointer home key a tip), and the thumb's line the pose pushed the hand's
 * cluster along (null where it pushed none, or read no line). */
interface AnchorRead {
  anchor: HalfAnchor;
  pointerHome: [number, number, number] | null;
  along: [number, number] | null;
}

/** The last anchor read of each half of each board, with what it was read from. */
const lastRead = new Map<string, { inputs: unknown[]; read: AnchorRead }>();

/**
 * CONTRACT A. The anchor of the half `side` of `board` under `state` (see the file's head). On a board of two bodies
 * `side` is the half and its hand; on a board of one body both hands stand in its one half, and `side` names the hand.
 * A hand the pose gives no anchor (no key of it on the board's assignment) has none: identity, `welled` false.
 */
export function halfAnchorOf(state: KeyboardState, board: LykillBoard, side: 'left' | 'right'): HalfAnchor {
  return copyOf(anchorAt(state, board, side, welledLeastOf(board.id)).anchor);
}

/**
 * THE THUMB'S LINE of the hand `side` of `board` under `state`, in plan, untented, in the half's frame: through the posed
 * pointer home key and the hand's anchor (`halfAnchorOf`), both read off the one pose with no saved move, so the line
 * never depends on a move. `direction` is the unit vector from the pointer home toward the anchor, away from the
 * pointer home, as the pose pushed the cluster along it (the cluster's note); a right hand's is its own frame's,
 * mirrored as everything is. Null on a hand with no welled anchor, no posed pointer home, or no line the pose read (no
 * cluster pushed, or the two at one place in plan).
 */
export function thumbLineOf(
  state: KeyboardState, board: LykillBoard, side: 'left' | 'right',
): { pointerHome: [number, number]; anchor: [number, number]; direction: [number, number] } | null {
  const { anchor, pointerHome, along } = anchorAt(state, board, side, welledLeastOf(board.id));
  if (!anchor.welled || !pointerHome || !along) return null;
  // The untented frame's translation: the anchor's place before the tents.
  const at: [number, number] = [anchor.untented[12], anchor.untented[13]];
  return { pointerHome: [pointerHome[0], pointerHome[1]], anchor: at, direction: [along[0], along[1]] };
}

/**
 * The anchor of the half `side` of `board` AT OPEN under the hand set `set` (see the file's head): `halfAnchorOf` at the
 * height the set's Save read it at, the least the set caches (`LykillHandSet.boardHeight`, its own: a cache is never
 * lent) with its saved raise over it, whatever reach a build reported and whatever raise `state` holds. Null where the
 * set caches no least: the height its seats were read at is not in the file, and the least computed is this hand's only
 * once its build reports (a reach reported before is another hand's or another open's), so nothing is read at open.
 */
export function halfAnchorAtOpen(state: KeyboardState, board: LykillBoard, side: 'left' | 'right', set: Pick<ResolvedHandSet, 'caches'>): HalfAnchor | null {
  const saved = set.caches?.value.boardHeight;
  if (!saved) return null;
  return copyOf(anchorAt({ ...state, boardHeightRaiseMm: saved.raiseMm }, board, side, { cachedLeastMm: saved.leastMm }).anchor);
}

/** The anchor read of the half `side` of `board` under `state`, the board height read on `least`; the cache's own,
 * never handed out unread. */
function anchorAt(state: KeyboardState, board: LykillBoard, side: 'left' | 'right', least: WelledLeastRead): AnchorRead {
  if (fileSetsPose(board) || wellRefusalLineOf(state, board) !== null) return { anchor: unwelled(), pointerHome: null, along: null };
  const posing = anchorState(state);
  const boardHeightMm = sculptedBoardHeightOf(posing, board, least);
  const keys = [...SHOWN_LAYOUT_STATE_KEYS, ...EFFECTIVE_SWITCH_STATE_KEYS] as const;
  const inputs: unknown[] = [board, boardHeightMm, ...keys.map((k) => (WRITTEN.has(k) ? JSON.stringify(posing[k]) : posing[k]))];
  const slot = `${board.id}|${side}`;
  const last = lastRead.get(slot);
  if (last && last.inputs.length === inputs.length && last.inputs.every((v, i) => v === inputs[i])) return last.read;
  const read = readAnchor(posing, board, side, boardHeightMm);
  lastRead.set(slot, { inputs, read });
  return read;
}

const copyOf = (a: HalfAnchor): HalfAnchor => ({ drawn: [...a.drawn], untented: [...a.untented], welled: a.welled });

/** The anchor read off the half as the pose draws it: the hand's anchor on its keys (`KeyNode.handAnchor`), the
 * hand's pointer home key (its tip's key, `tipDot`) turned back out of the hand's tent, and the line the pose pushed the
 * hand's cluster along (its thumb keys' note, untented: the push runs before the tents). */
function readAnchor(posing: KeyboardState, board: LykillBoard, side: 'left' | 'right', boardHeightMm: number): AnchorRead {
  const bodies = board.topology.bodies;
  const oneBody = bodies.length === 1;
  const params = { ...posing, isFlatBoard: false, boardHeightMm };
  const nodes: KeyNode[] = buildShownHalfNodes(oneBody ? 'left' : side, oneBody ? bodies[0] : side, params, board, resolveRenderBoard(posing, board));
  const anchor = nodes.find((n) => n.handAnchor?.hand === side)?.handAnchor;
  if (!anchor) return { anchor: unwelled(), pointerHome: null, along: null };
  const home = nodes.find((n) => n.tipDot === 'pointer' && n.handAnchor?.hand === side);
  const untented = home && new THREE.Vector3(...home.position);
  if (untented && home.handTent) untented.applyMatrix4(handTentInverseMatrix(home.handTent));
  const note = nodes.find((n) => n.isThumb && n.handAnchor?.hand === side && n.thumbClearance)?.thumbClearance;
  return {
    anchor: {
      drawn: poseMatrix(anchor.drawn).elements.slice(),
      untented: poseMatrix(anchor.untented).elements.slice(),
      welled: true,
    },
    pointerHome: untented ? [untented.x, untented.y, untented.z] : null,
    along: note?.along && !note.lineUnread ? [note.along[0], note.along[1]] : null,
  };
}
