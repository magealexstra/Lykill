/**
 * keyboardStore.handSets -- THE ACTIVE SET of a board file under the hand in use: the one read every reader of a
 * file's posed data takes (`resolveHandSet`, `lykillBoard.handSets.ts`), with this machine's profiles.
 *
 * THE HAND IN USE is the store's `skraId` (`handSetIdOf`): a size preset's id or a profile's, the id a Save writes its
 * set under. A profile's size is the preset nearest its hand length (`nearestSizeOfSkra`), the step the chain falls to.
 *
 * A SET OF A PROFILE NOT ON THIS MACHINE is passed over: the chain reads the file as if it had no such set (the set is
 * kept in the file, which this never writes), and the bar names it (`passedOverSetsLine`). A board whose default flag
 * names such a profile opens on the size its set's stamp names (`openingHandOf`), and the bar says both
 * (`missingDefaultProfileLine`).
 *
 * Pure over the file and the profiles on this machine: no store is read or written. Each file's resolve is kept per
 * hand by the file's own object (a file read again is resolved again).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { hasSkra, loadSkra } from '@/data/skraLoader';
import type { LykillBoard } from '@/types/lykillBoard';
import {
  isHandSizeSetId, resolveHandSet, type HandSetCaches, type HandSetPick, type HandSizeSetId, type LykillHandSetId,
  type LykillHandSets, type ResolvedHandSet,
} from '@/types/lykillBoard.handSets';
import type { LykillPartSeats } from '@/types/lykillBoard.partSeat';
import type { LykillWelledHeight } from '@/types/lykillBoard.welledLayout';
import type { KeyboardState } from './types';
import { nearestSizeOfSkra } from './keyboardStore.biometricActions';

/** The hand set the store's hand is: its profile's id (a size preset's, or a personal profile's). */
export const handSetIdOf = (state: Pick<KeyboardState, 'skraId'>): LykillHandSetId => state.skraId;

/** The size of hand `id`: a size's own; a profile on this machine, the preset nearest its hand length; else none. */
export function sizeOfHand(id: LykillHandSetId): HandSizeSetId | undefined {
  if (isHandSizeSetId(id)) return id;
  return hasSkra(id) ? nearestSizeOfSkra(loadSkra(id)) : undefined;
}

/** True when set id `id` names a profile this machine does not have. */
const isMissingProfile = (id: LykillHandSetId): boolean => !isHandSizeSetId(id) && !hasSkra(id);

/** The ids of `board`'s sets whose profile is not on this machine, in the file's order. */
export function missingProfileSetIds(board: Pick<LykillBoard, 'handSets'>): LykillHandSetId[] {
  return Object.keys(board.handSets ?? {}).filter(isMissingProfile);
}

/** `board`'s sets with every set of a profile not on this machine passed over. */
function setsOnThisMachine(board: Pick<LykillBoard, 'handSets'>): LykillHandSets {
  return Object.fromEntries(Object.entries(board.handSets ?? {}).filter(([id]) => !isMissingProfile(id)));
}

/** Each file's resolve, per hand, by the file's own object. */
const resolvedByBoard = new WeakMap<object, Map<LykillHandSetId, ResolvedHandSet>>();

/**
 * THE ACTIVE SET of `board` under hand `hand` (see the file's head): the chain over the sets this machine can read.
 * The same object for the same file and hand.
 */
export function resolvedHandSetOf(board: Pick<LykillBoard, 'handSets' | 'poseDefaults'>, hand: LykillHandSetId): ResolvedHandSet {
  let byHand = resolvedByBoard.get(board);
  if (!byHand) {
    byHand = new Map();
    resolvedByBoard.set(board, byHand);
  }
  const known = byHand.get(hand);
  if (known) return known;
  const resolved = resolveHandSet({ handSets: setsOnThisMachine(board), poseDefaults: board.poseDefaults }, hand, sizeOfHand);
  byHand.set(hand, resolved);
  return resolved;
}

/**
 * The parts' welled seats `board`'s file gives under hand `hand`, each with the set it came from and that set's stamp
 * (the chain's placements, `ResolvedHandSet.partSeats`): what the part seats' readers and their hold take.
 */
export function resolvedPartSeatsOf(
  board: Pick<LykillBoard, 'handSets' | 'poseDefaults'>, hand: LykillHandSetId,
): Readonly<Record<string, HandSetPick<LykillPartSeats>>> {
  return resolvedHandSetOf(board, hand).partSeats;
}

/** The caches of `board`'s file under hand `hand` (its own set's, never lent), or none. */
export function handSetCachesOf(board: Pick<LykillBoard, 'handSets' | 'poseDefaults'>, hand: LykillHandSetId): HandSetCaches {
  return resolvedHandSetOf(board, hand).caches?.value ?? {};
}

/** The welled board's stored height record `board`'s file holds under hand `hand` (its own set's), or undefined. */
export function fileWelledHeightOf(
  board: Pick<LykillBoard, 'handSets' | 'poseDefaults'> | null | undefined, hand: LykillHandSetId,
): LykillWelledHeight | undefined {
  return board ? handSetCachesOf(board, hand).height : undefined;
}

/**
 * The hand `board` opens under in a fresh app (its default flag, `LykillPoseDefaults.handSet`): the flag where it is a
 * size or a profile on this machine; where it names a profile this machine does not have, the size that profile's set's
 * stamp names, else none (the hand in use stays). `missing`: the profile not found, where it is one.
 */
export function openingHandOf(board: Pick<LykillBoard, 'handSets' | 'poseDefaults'>): { hand: LykillHandSetId | undefined; missing: LykillHandSetId | null } {
  const flag = board.poseDefaults.handSet;
  if (!isMissingProfile(flag)) return { hand: flag, missing: null };
  return { hand: board.handSets?.[flag]?.stamp.size, missing: flag };
}

/**
 * The bar's line for a board whose default flag names a profile not on this machine (see the file's head): the profile
 * is not here, and the hand it opened on instead (`openedOn`: the hand in use after the open); null where the flag's
 * profile is here.
 */
export function missingDefaultProfileLine(board: Pick<LykillBoard, 'id' | 'handSets' | 'poseDefaults'>, openedOn: LykillHandSetId): string | null {
  const { hand, missing } = openingHandOf(board);
  if (missing === null) return null;
  return hand !== undefined
    ? `The board opens under the hand profile '${missing}', which is not on this machine: it opened on the '${hand}' size its set was saved at instead.`
    : `The board opens under the hand profile '${missing}', which is not on this machine and has no set to name a size: it opened under the hand in use, '${openedOn}'.`;
}

/** The bar's line for `board`'s sets whose profile is not on this machine (see the file's head), or null with none. */
export function passedOverSetsLine(board: Pick<LykillBoard, 'id' | 'handSets'>): string | null {
  const passed = missingProfileSetIds(board);
  if (passed.length === 0) return null;
  return `The board holds ${passed.length === 1 ? 'a set' : 'sets'} posed under the hand ${passed.length === 1 ? 'profile' : 'profiles'} ${passed.map((id) => `'${id}'`).join(', ')}, not on this machine: passed over, and kept in the file.`;
}
