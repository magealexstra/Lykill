/**
 * boardSave.riderMoves -- the saved move a save writes for each finger key the user added. In the welled pose such a key
 * rides a key of its column, carried by that key's saved welled move (`withFingerRidersCarried`); once saved it is a
 * file key and rides nothing, so the save writes the move that stands it where it stood as its own saved move
 * (`welled.adjustments.keyOverrides`), its own move in it.
 *
 * The move is read from the pose itself, untented (the tents and the tilt are laid after every move, and the pose
 * before the moves is kept apart from them): the key as posed now, against the key as posed with no finger key's
 * saved move and no move of its own, which is where it stands before any move (a finger key's moves never enter the
 * pose before the moves). The move between the two is the one a saved move lays (`applyKeyOverride`: a shift, and a
 * turn about the key's own centre pre-multiplied on its turn), so the saved key is posed where it stood. A save in Flat
 * reads the welled pose all the same: the key rides in the well whichever level is shown when it is saved. An added
 * key the user deleted is read as it stands when brought back, so the file keeps its place with its definition.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { fileSetsPose, type LykillBoard, type LykillKeyAdjustment } from '@/types/lykillBoard';
import type { KeyNode } from '@/types/keyboardTypes';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import { resolveRenderBoard } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { overrideWithoutMoves } from '@/stores/keyboardStore/selectionActions/selectionActions.boardAdjustments';
import { buildShownHalfNodes } from '@/components/viewport/KeyboardCanvas/KeyboardCanvas.keyNodes';
import { wellRefusalLineOf } from '@/stores/keyboardStore/keyboardStore.wellRefusal';

/** Every key node of `board` posed welled and untented under `state`, each half of a board with two bodies. */
const untentedWelledNodes = (state: KeyboardState, board: LykillBoard): KeyNode[] => welledNodesOf(state, board, false);

/**
 * Every key node of `board` posed welled under `state` (whatever level is shown), each half of a board with two bodies,
 * at no board height: with `tented` the tents and the tilt `state` holds laid on, as the welled board is drawn; without,
 * the pose under them, where every move is laid. The pose reads three of them: the ergonomics tent and tilt, and the
 * flat tent (`tentingAngle`, which a neither key and a key in no hand's group stand upright through). The flat tilt
 * (`tiltAngle`) is no input of the pose (it turns the half's frame alone, `selectFlatTiltDeg`), so there is none of it to
 * take off.
 */
export function welledNodesOf(state: KeyboardState, board: LykillBoard, tented: boolean): KeyNode[] {
  const posing: KeyboardState = tented
    ? { ...state, ergonomicMode: 'ergonomic' }
    : { ...state, ergonomicMode: 'ergonomic', ergonomicsTentingDeg: 0, ergonomicsTiltDeg: 0, tentingAngle: 0 };
  const renderBoard = resolveRenderBoard(posing, board);
  const params = { ...posing, isFlatBoard: false, boardHeightMm: 0 };
  const bodies = board.topology.bodies;
  if (bodies.length === 1) return buildShownHalfNodes('left', bodies[0], params, board, renderBoard);
  return [
    ...buildShownHalfNodes('left', 'left', params, board, renderBoard),
    ...buildShownHalfNodes('right', 'right', params, board, renderBoard),
  ];
}

const matrixOf = (n: KeyNode): THREE.Matrix4 =>
  new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...n.rotation, 'XYZ'));

/** The saved move that takes a key from `from` (its place before any move) to `to` (its place as posed). */
function moveBetween(from: KeyNode, to: KeyNode): LykillKeyAdjustment {
  const turn = new THREE.Euler().setFromRotationMatrix(matrixOf(to).multiply(matrixOf(from).invert()), 'XYZ');
  return {
    offsetX: to.position[0] - from.position[0], offsetY: to.position[1] - from.position[1],
    offsetZ: to.position[2] - from.position[2], rotX: turn.x, rotY: turn.y, rotZ: turn.z,
  };
}

/** `overrides` with the moves of the keys `ids` taken off (their other fields stay). */
function withoutMovesOf(overrides: KeyboardState['keyOverrides'], ids: readonly string[]): KeyboardState['keyOverrides'] {
  const next = { ...overrides };
  for (const id of ids) {
    const rest = overrideWithoutMoves(next[id], true);
    if (rest && Object.keys(rest).length > 0) next[id] = rest;
    else delete next[id];
  }
  return next;
}

/** The added finger keys' saved moves by id, and the added finger keys the second pose did not give (none, unless the pose drops one). */
interface AddedKeyMoves {
  moves: Record<string, LykillKeyAdjustment>;
  unread: string[];
}

/**
 * The saved move of each finger key the user added to `board` (see the file's head); none where the board is never
 * welled (its file sets the pose, or it is refused the well) or it has no such key.
 */
export function addedFingerKeyMoves(state: KeyboardState, board: LykillBoard): AddedKeyMoves {
  if (fileSetsPose(board) || wellRefusalLineOf(state, board) !== null) return { moves: {}, unread: [] };
  // A key the user added is one of the board's off-PCB switches: with none, no pose is built to find out.
  if ((state.offPcbSwitchesByBoard[board.id] ?? []).length === 0) return { moves: {}, unread: [] };
  const shown = movesOfAdded(state, board, () => true);
  // An added key the user deleted is read as it stands when brought back (the board as shown with its delete undone):
  // the file keeps its definition. The keys standing are read as they are shown.
  const addedIds = new Set((state.offPcbSwitchesByBoard[board.id] ?? []).map((sw) => sw.id));
  const marks = state.removedNativeSwitchIdsByBoard[board.id] ?? [];
  const deletedAdded = new Set(marks.filter((id) => addedIds.has(id)));
  if (deletedAdded.size === 0) return shown;
  const restored: KeyboardState = {
    ...state, removedNativeSwitchIdsByBoard: { ...state.removedNativeSwitchIdsByBoard, [board.id]: marks.filter((id) => !deletedAdded.has(id)) },
  };
  const back = movesOfAdded(restored, board, (id) => deletedAdded.has(id));
  return { moves: { ...shown.moves, ...back.moves }, unread: [...shown.unread, ...back.unread] };
}

/** The saved moves of the added finger keys `state` poses that `wanted` names (see the file's head). */
function movesOfAdded(state: KeyboardState, board: LykillBoard, wanted: (id: string) => boolean): AddedKeyMoves {
  const posed = untentedWelledNodes(state, board);
  const added = posed.filter((n) => n.userAdded && !n.isThumb && n.anatomicalCol !== undefined && wanted(n.keyId)).map((n) => n.keyId);
  if (added.length === 0) return { moves: {}, unread: [] };
  // The same pose with no finger key's saved move (nothing carries) and no move of an added key's own.
  const fingers = new Set(posed.filter((n) => !n.isThumb).map((n) => n.keyId));
  const boardCurvedAdjustments = Object.fromEntries(Object.entries(state.boardCurvedAdjustments).filter(([id]) => !fingers.has(id)));
  const unmoved = untentedWelledNodes({ ...state, boardCurvedAdjustments, keyOverrides: withoutMovesOf(state.keyOverrides, added) }, board);
  const before = new Map(unmoved.map((n) => [n.keyId, n]));
  const now = new Map(posed.map((n) => [n.keyId, n]));
  const moves: Record<string, LykillKeyAdjustment> = {};
  const unread: string[] = [];
  for (const id of added) {
    const from = before.get(id);
    const to = now.get(id);
    if (from && to) moves[id] = moveBetween(from, to);
    else unread.push(id);
  }
  return { moves, unread };
}

/**
 * The store's moves as a save writes them with the added finger keys' saved moves (`moves`) in: each one the key's
 * curved adjustment, its own move (already in it) taken off its override, so `movesToSave` writes it whole.
 */
export function movesWithAddedKeys<S extends Pick<KeyboardState, 'keyOverrides' | 'boardCurvedAdjustments'>>(
  state: S, moves: Readonly<Record<string, LykillKeyAdjustment>>,
): S {
  const ids = Object.keys(moves);
  if (ids.length === 0) return state;
  return {
    ...state,
    boardCurvedAdjustments: { ...state.boardCurvedAdjustments, ...moves },
    keyOverrides: withoutMovesOf(state.keyOverrides, ids),
  };
}
