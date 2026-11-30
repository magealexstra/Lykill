/**
 * boardLoader.validation.handSets -- the board file's hand sets checked at load time (`validateBoardHandSets`): the
 * set ids, each set's stamp and blocks, and the default flag that names the hand the board opens under; and the file of the
 * old shape, refused by name (`validateNoOldPoseShape`): the moves, the heights, the neither places, the parts' welled
 * seats and the stamp hand held once for every hand.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { type LykillBoard, type LykillHand } from '../types/lykillBoard';
import { HAND_SET_FIELDS, HAND_SET_WELLED_FIELDS, isHandSizeSetId } from '../types/lykillBoard.handSets';
import { FILE_ID_PATTERN } from './fileIdSlug';
import { fail, isRecord } from './boardLoader.validation.fail';
import { boardHeightProblem, handStampProblem, neitherPlacesProblem, stampProblem } from './boardLoader.validation.stamp';
import { validateHalfSeats } from './boardLoader.validation.parts';
import { welledHeightProblem } from './boardLoader.validation.welled';
import { THUMB_CLUSTER_TILT_RANGE } from '../components/viewport/boardWellPose/boardWellPose.thumb';
import { HANDS } from './boardLoader.validation.assignment';

/** The keys `board`'s assignment puts in a finger column or the thumb cluster: no neither place may name one. */
function groupedKeysOf(board: LykillBoard): Set<string> {
  const grouped = new Set<string>();
  for (const hand of Object.values(board.assignment?.hands ?? {})) {
    if (!hand) continue;
    for (const keys of Object.values(hand.columns ?? {})) (keys ?? []).forEach((k) => grouped.add(k));
    (hand.thumbs ?? []).forEach((k) => grouped.add(k));
  }
  return grouped;
}

/**
 * A FILE IN THE OLD SHAPE is refused by name, each field naming where it now goes: a top-level `handPoseMoves`; the
 * pose defaults' `handSize`, `skra` and `stampHand` (the default flag, `poseDefaults.handSet`, stands for the three,
 * and each set carries its hand's stamp). The welled block's old fields and a part's welled seat are refused where
 * those blocks are checked (`validateBoardWelled`, `validateBoardParts`). No compatibility: the file is converted once
 * (`ui/scripts/handSets/`).
 */
export function validateNoOldPoseShape(board: LykillBoard, source: string): void {
  const id = board.id ?? '(missing id)';
  const raw = board as unknown as Record<string, unknown>;
  if ('handPoseMoves' in raw) {
    fail(id, source, 'handPoseMoves', 'is the old shape: the flat Hand Pose moves are posed under a hand, so they are in that hand\'s set (handSets.<set id>.handPoseMoves)');
  }
  const pose = raw.poseDefaults;
  if (!isRecord(pose)) return;
  if ('stampHand' in pose) fail(id, source, 'poseDefaults.stampHand', 'is the old shape: each hand set carries the stamp of the hand it was recorded under (handSets.<set id>.stamp)');
  for (const field of ['handSize', 'skra'] as const) {
    if (field in pose) fail(id, source, `poseDefaults.${field}`, 'is the old shape: the hand the board opens under is named by the default flag alone (poseDefaults.handSet)');
  }
}

/** Ids no hand set takes: `custom` (a hand with no id), and a body's `left` and `right` (`LykillHand`), never a hand. */
const NOT_SET_IDS: readonly string[] = ['custom', 'left', 'right'];

/** True when `id` may key a hand set: a size preset's id, or a profile's id (`FILE_ID_PATTERN`), never `NOT_SET_IDS`. */
export const isHandSetKey = (id: string): boolean => isHandSizeSetId(id) || (!NOT_SET_IDS.includes(id) && FILE_ID_PATTERN.test(id));

/**
 * The board's hand sets (`handSets`) and the default flag (`poseDefaults.handSet`). `handSets`, when present: an object
 * of at least one set, each key a set id (`isHandSetKey`), each set an object of `HAND_SET_FIELDS` alone, its `stamp`
 * present (`handStampProblem`), its blocks each checked (`validateHandSet`). THE DEFAULT FLAG names the hand the board
 * opens under in a fresh app: required on every board, a size or a profile's id (`isHandSetKey`), a set under it not
 * required (the hand computed). A profile the flag or a key names that is not on this machine is no fault here: the
 * loader names it.
 */
export function validateBoardHandSets(board: LykillBoard, source: string): void {
  const id = board.id ?? '(missing id)';
  const sets: unknown = board.handSets;
  const pose: unknown = board.poseDefaults;
  const flag: unknown = isRecord(pose) ? pose.handSet : undefined;
  if (sets !== undefined) {
    if (!isRecord(sets)) fail(id, source, 'handSets', 'must be an object');
    if (Object.keys(sets).length === 0) fail(id, source, 'handSets', 'holds no set: a file with none leaves the block out');
    for (const [setId, set] of Object.entries(sets)) {
      if (!isHandSetKey(setId)) {
        fail(id, source, `handSets.${setId}`, 'is not a set id: a hand size (small, medium, large) or a profile\'s id (lowercase letters, digits and hyphens; never custom, never a body\'s left or right side)');
      }
      validateHandSet(board, source, `handSets.${setId}`, set);
    }
  }
  if (flag === undefined) fail(id, source, 'poseDefaults.handSet', 'is missing: every board names the hand it opens under in a fresh app (a hand size, small, medium or large, or a profile\'s id)');
  if (typeof flag !== 'string' || !isHandSetKey(flag)) {
    fail(id, source, 'poseDefaults.handSet', `must name a hand: a hand size (small, medium, large) or a profile's id (lowercase letters, digits and hyphens; never custom, left or right); got ${JSON.stringify(flag)}`);
  }
}

/**
 * One hand set (`at`, `LykillHandSet`): an object of `HAND_SET_FIELDS` alone; its `stamp` (`handStampProblem`);
 * `adjustments` (`validateSetAdjustments`); `thumb` (`validateSetThumbMoves`); `neitherPlaces` (`neitherPlacesProblem`:
 * each a switch of the board in no finger column or thumb cluster of the assignment, with no move in the set's
 * `adjustments`), and no neither key of the assignment with a move in `adjustments`; `partSeats` (each a part of the
 * board's `parts`, its seats per half as a part's flat seat is, `validateHalfSeats`); `handPoseMoves`; `boardHeight`
 * (`boardHeightProblem`); `height` (`welledHeightProblem`). A welled entry on a board with no welled block is refused:
 * the well poses from its seats.
 */
function validateHandSet(board: LykillBoard, source: string, at: string, set: unknown): void {
  const id = board.id ?? '(missing id)';
  if (!isRecord(set)) fail(id, source, at, 'must be an object');
  for (const field of Object.keys(set)) {
    if (!(HAND_SET_FIELDS as readonly string[]).includes(field)) fail(id, source, `${at}.${field}`, `is not a field of a hand set (${HAND_SET_FIELDS.join(', ')})`);
    if (board.welled === undefined && (HAND_SET_WELLED_FIELDS as readonly string[]).includes(field)) {
      fail(id, source, `${at}.${field}`, 'is a welled entry on a board with no welled block: the well poses from its seats (welled.seats)');
    }
  }
  if (set.stamp === undefined) fail(id, source, `${at}.stamp`, 'is missing: a set carries the stamp of the hand it was recorded under');
  const stamp = handStampProblem(set.stamp);
  if (stamp) fail(id, source, `${at}.stamp${stamp.at}`, stamp.detail);
  const switchIds = new Set(board.switches.map((sw) => sw.id));
  if (set.adjustments !== undefined) validateSetAdjustments(board, source, `${at}.adjustments`, set.adjustments);
  // A neither key's move is in its place on its hand's anchor (`neitherPlaces`), never in the set's finger moves.
  const moved = isRecord(set.adjustments) && isRecord(set.adjustments.keyOverrides) ? set.adjustments.keyOverrides : {};
  for (const hand of Object.values(board.assignment?.hands ?? {})) {
    for (const keyId of hand?.neither ?? []) {
      if (keyId in moved) fail(id, source, `${at}.adjustments.keyOverrides.${keyId}`, `is a neither key's move: a neither key stands at its place on its hand's anchor (${at}.neitherPlaces), never on a move`);
    }
  }
  if (set.thumb !== undefined) validateSetThumbMoves(board, source, `${at}.thumb`, set.thumb);
  if (set.neitherPlaces !== undefined) {
    const problem = neitherPlacesProblem(set.neitherPlaces, switchIds, groupedKeysOf(board), moved);
    if (problem) fail(id, source, `${at}.neitherPlaces${problem.at}`, problem.detail);
  }
  if (set.partSeats !== undefined) validateSetPartSeats(board, source, `${at}.partSeats`, set.partSeats);
  if (set.handPoseMoves !== undefined) validateSetHandPoseMoves(board, source, `${at}.handPoseMoves`, set.handPoseMoves);
  if (set.boardHeight !== undefined) {
    const problem = boardHeightProblem(set.boardHeight);
    if (problem) fail(id, source, `${at}.boardHeight${problem.at}`, problem.detail);
  }
  if (set.height !== undefined) {
    const problem = welledHeightProblem(set.height);
    if (problem) fail(id, source, `${at}.height${problem.at}`, problem.detail);
  }
}

/**
 * A hand set's parts' welled seats (`at`): an object whose keys are the ids of the board's parts and whose values are
 * each a part's seats per half (`validateHalfSeats`: `both`, `left`, `right`, each a wall seat or a plan seat with its
 * anchor where it needs one), as the part's flat seat is. An empty object is the entry for NO SEAT UNDER THIS HAND
 * (`LykillHandSet.partSeats`): accepted, and read as a placement that holds no seat.
 */
function validateSetPartSeats(board: LykillBoard, source: string, at: string, seats: unknown): void {
  const id = board.id ?? '(missing id)';
  if (!isRecord(seats)) fail(id, source, at, 'must be an object');
  const bodies = new Set<string>(board.topology?.bodies ?? []);
  const split = bodies.has('left') && bodies.has('right');
  const parts = new Map((board.parts ?? []).map((p) => [p.id, p]));
  for (const [partId, halves] of Object.entries(seats)) {
    const part = parts.get(partId);
    if (!part) fail(id, source, `${at}.${partId}`, 'is not a part of the board (parts[].id)');
    validateHalfSeats(id, source, `${at}.${partId}`, halves, split, part.faceplate === true);
  }
}

const MOVE_FIELDS: readonly string[] = ['offsetX', 'offsetY', 'offsetZ', 'rotX', 'rotY', 'rotZ'];

/**
 * A move block (`move` at `at`): an object whose every field is a move field holding a finite number, and the default
 * it was measured from (`stamp`, `stampProblem`), when present.
 */
function checkMoveBlock(id: string, source: string, at: string, move: unknown): void {
  if (!isRecord(move)) fail(id, source, at, 'must be an object');
  for (const [field, value] of Object.entries(move)) {
    if (field === 'stamp') {
      const problem = stampProblem(value);
      if (problem) fail(id, source, `${at}.stamp${problem.at}`, problem.detail);
      continue;
    }
    if (!MOVE_FIELDS.includes(field)) fail(id, source, `${at}.${field}`, 'is not a move field');
    if (typeof value !== 'number' || !Number.isFinite(value)) fail(id, source, `${at}.${field}`, `must be a finite number; got ${JSON.stringify(value)}`);
  }
}

/**
 * A hand set's finger moves (`at`, `adjustments`): `keyOverrides` alone. Every key it names is a switch of the board
 * and every move field present is a finite number.
 */
function validateSetAdjustments(board: LykillBoard, source: string, at: string, a: unknown): void {
  const id = board.id ?? '(missing id)';
  if (!isRecord(a)) fail(id, source, at, 'must be an object');
  for (const field of Object.keys(a)) {
    if (field !== 'keyOverrides') fail(id, source, `${at}.${field}`, 'is not an adjustments field (keyOverrides alone)');
  }
  const switchIds = new Set(board.switches.map((sw) => sw.id));
  const keys = a.keyOverrides;
  if (keys !== undefined) {
    if (!isRecord(keys)) fail(id, source, `${at}.keyOverrides`, 'must be an object');
    for (const [keyId, move] of Object.entries(keys)) {
      if (!switchIds.has(keyId)) fail(id, source, `${at}.keyOverrides.${keyId}`, 'is not a switch of the board');
      checkMoveBlock(id, source, `${at}.keyOverrides.${keyId}`, move);
    }
  }
}

/**
 * A hand set's flat Hand Pose moves (`at`, `handPoseMoves`): an object whose keys are switches of the board and whose
 * values hold move fields that are finite numbers.
 */
function validateSetHandPoseMoves(board: LykillBoard, source: string, at: string, moves: unknown): void {
  const id = board.id ?? '(missing id)';
  if (!isRecord(moves)) fail(id, source, at, 'must be an object');
  const switchIds = new Set(board.switches.map((sw) => sw.id));
  for (const [keyId, move] of Object.entries(moves)) {
    if (!switchIds.has(keyId)) fail(id, source, `${at}.${keyId}`, 'is not a switch of the board');
    checkMoveBlock(id, source, `${at}.${keyId}`, move);
  }
}

/**
 * A hand set's thumb moves (`at`, `thumb`): a switch delta per thumb switch of the board (`switches`), a cluster move
 * per hand (`clusterBySide`), every move field a finite number, and the cluster's tilt (`clusterTiltDeg`, within its
 * range). `switches` and `clusterBySide` are both present (empty when nothing moves).
 */
function validateSetThumbMoves(board: LykillBoard, source: string, at: string, moves: unknown): void {
  const id = board.id ?? '(missing id)';
  if (!isRecord(moves)) fail(id, source, at, 'must be an object');
  const switchIds = new Set(board.switches.map((sw) => sw.id));
  for (const key of Object.keys(moves)) {
    if (key !== 'switches' && key !== 'clusterBySide' && key !== 'clusterTiltDeg') {
      fail(id, source, `${at}.${key}`, 'is not a thumb set field (switches, clusterBySide or clusterTiltDeg)');
    }
  }
  if (moves.clusterTiltDeg !== undefined) {
    const tilt = moves.clusterTiltDeg;
    if (typeof tilt !== 'number' || !Number.isFinite(tilt) || tilt < THUMB_CLUSTER_TILT_RANGE.minDeg || tilt > THUMB_CLUSTER_TILT_RANGE.maxDeg) {
      fail(id, source, `${at}.clusterTiltDeg`, `must be a number from ${THUMB_CLUSTER_TILT_RANGE.minDeg} to ${THUMB_CLUSTER_TILT_RANGE.maxDeg}; got ${JSON.stringify(tilt)}`);
    }
  }
  const switches = moves.switches;
  if (!isRecord(switches)) fail(id, source, `${at}.switches`, 'must be an object');
  for (const [keyId, delta] of Object.entries(switches)) {
    if (!switchIds.has(keyId)) fail(id, source, `${at}.switches.${keyId}`, 'is not a switch of the board');
    checkMoveBlock(id, source, `${at}.switches.${keyId}`, delta);
  }
  const clusters = moves.clusterBySide;
  if (!isRecord(clusters)) fail(id, source, `${at}.clusterBySide`, 'must be an object');
  for (const [side, delta] of Object.entries(clusters)) {
    if (!HANDS.includes(side as LykillHand)) fail(id, source, `${at}.clusterBySide.${side}`, 'is not a hand (left or right)');
    checkMoveBlock(id, source, `${at}.clusterBySide.${side}`, delta);
  }
}
