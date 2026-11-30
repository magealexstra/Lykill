/**
 * THE HAND SETS (`LykillBoard.handSets`): everything a board file holds that was posed under a hand, one set per hand
 * it was saved under, and the one resolver every reader takes the active set through (`resolveHandSet`).
 *
 * THE FILE IS THE BOARD, NOT THE POSE. The hand-free data (the switches, the welled seats and the thumb shape, the
 * assignment, the parts and their flat seats, the keymap, the case) is the board's, the same under every hand. What a
 * hand posed (the user's moves over the pose, the neither keys' places on the hand's anchor, the parts' welled seats,
 * the cached heights) is that hand's set, keyed by the hand's id (`LykillHandSetId`), with a stamp of the hand's content
 * it was recorded under (`LykillHandStamp`). A set exists only where a Save under that hand wrote it: nothing is made
 * for any other hand.
 *
 * ABSENT IS COMPUTED, PRESENT IS PLACED, by a short chain at open (`resolveHandSet`):
 * - PLACEMENTS (a part's welled seat, a neither key's place) ride the whole chain, entry by entry: the hand's own set,
 *   else its size's, else the set under the board's default hand (`LykillPoseDefaults.handSet`, where it has one). A
 *   placed part never vanishes between hands.
 * - DELTAS (the finger moves, the thumb moves, the flat Hand Pose moves) stop at the size: the hand's own set, else its
 *   size's set, else none (the pose as computed). A Large correction never reaches Small.
 * - CACHES (the least height and raise, the stored height) are the hand's own set's or none: never lent.
 *
 * Pure: no store, no engine. Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoardHeight, LykillHandStamp, LykillStampedKeyMove, LykillThumbMoves } from './lykillBoard.stamp';
import type { LykillNeitherPlace } from './lykillBoard.neither';
import type { LykillPartSeats } from './lykillBoard.partSeat';
import type { LykillBoardAdjustments, LykillWelledHeight } from './lykillBoard.welledLayout';

/** The three hand size presets, each a set id of its own, in the file's order. */
export const HAND_SIZE_SET_IDS = ['small', 'medium', 'large'] as const;

/** A hand size preset's set id. */
export type HandSizeSetId = (typeof HAND_SIZE_SET_IDS)[number];

/**
 * THE ID OF A HAND SET: the hand a Save wrote it under, a size preset (`small`, `medium`, `large`) or a profile's id
 * (the id of an `assets/skra` file, `FILE_ID_PATTERN`). Never a `LykillHand` (left or right: a body), never `custom`
 * (a hand with no id). A set id names a hand; the set's stamp says what that hand was when it saved.
 */
export type LykillHandSetId = string;

/** True when `id` is a size preset's set id. */
export const isHandSizeSetId = (id: string): id is HandSizeSetId => (HAND_SIZE_SET_IDS as readonly string[]).includes(id);

/**
 * ONE HAND'S SET: what a Save under the hand wrote, all of it posed under that hand. `stamp` alone is required.
 * - `stamp`: the hand's content the set was recorded under (`LykillHandStamp`), for comparison only.
 * - `adjustments`: the finger moves over the welled pose (`LykillBoardAdjustments`, each stamped).
 * - `thumb`: the thumb moves over the welled pose (`LykillThumbMoves`: per thumb switch, the cluster move per side, the
 *   cluster's tilt), each stamped.
 * - `neitherPlaces`: each neither key's place on the hand's anchor, by switch id (`LykillNeitherPlace`); a neither key
 *   with a place has no move in `adjustments`.
 * - `partSeats`: each part's welled seat, by part id (`LykillPartSeats`, per half as a part's seat is): measured from
 *   the half's anchor under this hand. A part's flat seat is the board's (`LykillPartRecord.seat.flat`). AN EMPTY ENTRY
 *   (`"part": {}`, no `both`, `left` or `right`) IS "NO SEAT UNDER THIS HAND": a placement like any other, so the chain
 *   stops at it and the part takes the seat its case finds by default, as a part with no seat anywhere does. A Save
 *   writes it where the user reset a seat the hand borrowed (`handSetPartSeatsToSave`), and never otherwise.
 * - `handPoseMoves`: the flat engine's Hand Pose moves, by switch id, laid on the key after the plan pose the Hand Pose
 *   gives a flat board under this hand; the welled pose never reads them.
 * - `boardHeight`: the welled board's least height as computed and the slider's raise over it (`LykillBoardHeight`).
 * - `height`: the welled board's stored height record (`LykillWelledHeight`).
 * The welled entries need the board's welled block (`LykillBoard.welled`); `handPoseMoves` alone may stand on a board
 * never saved welled.
 */
export interface LykillHandSet {
  stamp: LykillHandStamp;
  adjustments?: LykillBoardAdjustments;
  thumb?: LykillThumbMoves;
  neitherPlaces?: Record<string, LykillNeitherPlace>;
  partSeats?: Record<string, LykillPartSeats>;
  handPoseMoves?: Record<string, LykillStampedKeyMove>;
  boardHeight?: LykillBoardHeight;
  height?: LykillWelledHeight;
}

/** The fields of a hand set in the file's order (`LykillHandSet`): the order a writer lays a set out in. */
export const HAND_SET_FIELDS: readonly (keyof LykillHandSet)[] = [
  'stamp', 'adjustments', 'thumb', 'neitherPlaces', 'partSeats', 'handPoseMoves', 'boardHeight', 'height',
];

/** The welled entries of a hand set: the ones that need the board's welled block. */
export const HAND_SET_WELLED_FIELDS: readonly (keyof LykillHandSet)[] = [
  'adjustments', 'thumb', 'neitherPlaces', 'partSeats', 'boardHeight', 'height',
];

/** A board's hand sets, by set id (`LykillBoard.handSets`). */
export type LykillHandSets = Record<LykillHandSetId, LykillHandSet>;

/** Set ids in the file's order: the three sizes first, small to large, then the profiles' ids in alphabetical order. */
export function compareHandSetIds(a: LykillHandSetId, b: LykillHandSetId): number {
  const rank = (id: string): number => (isHandSizeSetId(id) ? HAND_SIZE_SET_IDS.indexOf(id) : HAND_SIZE_SET_IDS.length);
  return rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0);
}

/**
 * `sets` laid out as a file holds them, for a person to read: the sets in `compareHandSetIds` order, each set's fields
 * in `HAND_SET_FIELDS` order, an absent field left out. The values are the same objects.
 */
export function orderedHandSets(sets: Readonly<LykillHandSets>): LykillHandSets {
  return Object.fromEntries(Object.keys(sets).sort(compareHandSetIds).map((id) => {
    const set = sets[id];
    return [id, Object.fromEntries(HAND_SET_FIELDS.flatMap((f) => (set[f] === undefined ? [] : [[f, set[f]]]))) as unknown as LykillHandSet];
  }));
}

// ---------------------------------------------------------------------------
// The resolver
// ---------------------------------------------------------------------------

/** The step of the chain an entry came from: the hand's own set, its size's set, or the board's default set. */
export type HandSetStep = 'own' | 'size' | 'default';

/** One entry the chain gave: the value, the step and the set it came from, and that set's hand stamp. */
export interface HandSetPick<T> {
  value: T;
  from: HandSetStep;
  setId: LykillHandSetId;
  stamp: LykillHandStamp;
}

/** The delta blocks of a hand set: what stops at the size. */
export type HandSetDeltas = Pick<LykillHandSet, 'adjustments' | 'thumb' | 'handPoseMoves'>;

/** The cache blocks of a hand set: what is never lent. */
export type HandSetCaches = Pick<LykillHandSet, 'boardHeight' | 'height'>;

/** One step of the chain as it was read: the set it names, and whether the file has it. */
export interface HandSetChainStep {
  step: HandSetStep;
  setId: LykillHandSetId;
  present: boolean;
}

/**
 * The active set of a board under one hand, as the chain gives it (`resolveHandSet`).
 * - `hand`: the hand asked for; `size`: its size (the hand itself when it is a size; a profile's size from `sizeOf`;
 *   undefined where `sizeOf` gives none).
 * - `chain`: the steps read, in order, each once (a size hand's own step is its size step; a default that is the own or
 *   the size set is read once).
 * - `partSeats`, `neitherPlaces`: each entry the first set of the whole chain that holds it gave.
 * - `deltas`: the delta blocks of the first of the own and the size set the file has, or null (none: the pose as
 *   computed).
 * - `caches`: the cache blocks of the hand's own set, or null.
 * - `own`: the hand's own set, or undefined (the first Save under the hand writes it).
 * - `defaultSetId`: the board's default hand (`LykillPoseDefaults.handSet`, a set under it or not), or undefined.
 */
export interface ResolvedHandSet {
  hand: LykillHandSetId;
  size: HandSizeSetId | undefined;
  chain: HandSetChainStep[];
  partSeats: Record<string, HandSetPick<LykillPartSeats>>;
  neitherPlaces: Record<string, HandSetPick<LykillNeitherPlace>>;
  deltas: HandSetPick<HandSetDeltas> | null;
  caches: HandSetPick<HandSetCaches> | null;
  own: LykillHandSet | undefined;
  defaultSetId: LykillHandSetId | undefined;
}

/** What the resolver reads of a board file: its sets and its default flag. */
export interface HandSetSource {
  handSets?: Readonly<LykillHandSets>;
  poseDefaults?: { handSet?: LykillHandSetId };
}

/**
 * THE ACTIVE SET of `board` under the hand `hand` (a set id), by the chain (see the file's head). `sizeOf` gives a
 * profile's size (the size preset its measurements are read as, `biometricsOfSkra`), or undefined where it has none;
 * it is not asked of a size hand. Pure: reads `board` alone and writes nothing.
 */
export function resolveHandSet(
  board: HandSetSource, hand: LykillHandSetId, sizeOf: (skraId: string) => HandSizeSetId | undefined,
): ResolvedHandSet {
  const sets = board.handSets ?? {};
  const size = isHandSizeSetId(hand) ? hand : sizeOf(hand);
  const defaultSetId = board.poseDefaults?.handSet;
  const chain: HandSetChainStep[] = [];
  const read = (step: HandSetStep, setId: LykillHandSetId | undefined): void => {
    if (setId === undefined || chain.some((c) => c.setId === setId)) return;
    chain.push({ step, setId, present: Object.hasOwn(sets, setId) });
  };
  read('own', hand);
  read('size', size);
  read('default', defaultSetId);
  const present = chain.filter((c) => c.present);
  const pick = <T>(c: HandSetChainStep, value: T): HandSetPick<T> => ({ value, from: c.step, setId: c.setId, stamp: sets[c.setId].stamp });

  // Placements, entry by entry down the whole chain: the first set that holds an entry gives it.
  const partSeats: Record<string, HandSetPick<LykillPartSeats>> = {};
  const neitherPlaces: Record<string, HandSetPick<LykillNeitherPlace>> = {};
  for (const c of present) {
    // An empty seat entry (no seat under this hand) is a placement too: it is the first to hold the part's id, so the chain stops there.
    for (const [id, seat] of Object.entries(sets[c.setId].partSeats ?? {})) if (!(id in partSeats)) partSeats[id] = pick(c, seat);
    for (const [id, place] of Object.entries(sets[c.setId].neitherPlaces ?? {})) if (!(id in neitherPlaces)) neitherPlaces[id] = pick(c, place);
  }

  // Deltas, whole, from the own set, else the size's: never from the default step.
  const deltaStep = present.find((c) => c.step !== 'default');
  const deltas = deltaStep ? pick(deltaStep, deltaBlocksOf(sets[deltaStep.setId])) : null;

  // Caches, the own set's alone.
  const ownStep = present.find((c) => c.step === 'own');
  const own = ownStep ? sets[ownStep.setId] : undefined;
  const caches = ownStep && own ? pick(ownStep, cacheBlocksOf(own)) : null;

  return { hand, size, chain, partSeats, neitherPlaces, deltas, caches, own, defaultSetId };
}

/** The delta blocks of `set`, an absent block left out. */
function deltaBlocksOf(set: LykillHandSet): HandSetDeltas {
  return {
    ...(set.adjustments ? { adjustments: set.adjustments } : {}),
    ...(set.thumb ? { thumb: set.thumb } : {}),
    ...(set.handPoseMoves ? { handPoseMoves: set.handPoseMoves } : {}),
  };
}

/** The cache blocks of `set`, an absent block left out. */
function cacheBlocksOf(set: LykillHandSet): HandSetCaches {
  return {
    ...(set.boardHeight ? { boardHeight: set.boardHeight } : {}),
    ...(set.height ? { height: set.height } : {}),
  };
}
