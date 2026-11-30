/**
 * boardBuild.handSets -- the hand sets a save writes.
 *
 * A board file's `handSets` hold everything posed under a hand, one set per hand a Save wrote it under
 * (`lykillBoard.handSets.ts`). A save carries ONE set, the active hand's (`handSet`: its id, and the set, or none: the
 * hand holds nothing), and the build merges: every set the file has is kept as it is (its keys renamed with
 * the switches, `withRenamedSwitches`), and the request's set is written over its id. A save never drops a set it did
 * not write, and never makes one for a hand it was not under.
 *
 * Save As (the promote) merges the same way: the board's thumb shape takes the active cluster's orientation, and every
 * other set is kept as it is, its hand placing the new cluster by its own pose.
 *
 * The build holds no rule of its own for a set's content: the loader's rule (`validateBoardHandSets`) judges the file
 * the save writes (`assertWritable`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { isHandSetKey } from '../boardLoader.validation.handSets';
import { HAND_SET_WELLED_FIELDS, orderedHandSets, type LykillHandSets } from '../../types/lykillBoard.handSets';
import { THUMB_CLUSTER_TILT_RANGE } from '../../components/viewport/boardWellPose/boardWellPose.thumb';
import { BoardBuildError, isObject, without, type Json } from './boardBuild.types';

/** The active hand's set a save carries: its id, and the set (absent: the hand holds nothing, and no set is under it). */
export interface HandSetInput {
  id: string;
  set?: Json;
}

/** A save's hand set (`handSet`; absent: none sent, every set the file has is kept): a set id and, when it holds one, a set. */
export function checkHandSet(value: unknown): HandSetInput | undefined {
  if (value === undefined) return undefined;
  if (!isObject(value)) throw new BoardBuildError('handSet must be an object: { id, set }.');
  if (typeof value.id !== 'string' || !isHandSetKey(value.id)) {
    throw new BoardBuildError(`handSet.id must name a hand (a size, small, medium or large, or a profile's id); got ${JSON.stringify(value.id)}.`);
  }
  for (const field of Object.keys(value)) if (field !== 'id' && field !== 'set') throw new BoardBuildError(`handSet.${field} is not a field of the hand set ${__LYKILL_SITE__ ? 'an export' : 'a save'} carries (id, set).`);
  if (value.set !== undefined && !isObject(value.set)) throw new BoardBuildError('handSet.set must be an object.');
  return value.set === undefined ? { id: value.id } : { id: value.id, set: value.set };
}

/**
 * The sets the file is written with: `kept` (the file's, renamed with its switches), and `active` written over its id
 * (absent set: the hand holds nothing, so no set is under it). Undefined when none is left.
 */
export function mergedHandSets(kept: Json | undefined, active: HandSetInput | undefined): Json | undefined {
  let sets: Json = { ...(isObject(kept) ? kept : {}) };
  if (active !== undefined) {
    if (active.set === undefined) sets = without(sets, [active.id]);
    else sets = { ...sets, [active.id]: active.set };
  }
  return Object.keys(sets).length === 0 ? undefined : orderedHandSets(sets as unknown as LykillHandSets) as unknown as Json;
}

/** The board with its `handSets` block as `sets` (undefined: taken out); the board itself when it already holds them. */
export function withHandSets(board: Json, sets: Json | undefined): Json {
  if (JSON.stringify(board.handSets) === JSON.stringify(sets)) return board;
  return sets === undefined ? without(board, ['handSets']) : { ...board, handSets: sets };
}

/** Whether a set's thumb moves decide something: they move a switch or a cluster, or tilt the cluster off its declared value. */
function thumbSetDecides(thumb: unknown): boolean {
  if (!isObject(thumb)) return false;
  const tilt = thumb.clusterTiltDeg;
  return Object.keys(isObject(thumb.switches) ? thumb.switches : {}).length > 0
    || Object.keys(isObject(thumb.clusterBySide) ? thumb.clusterBySide : {}).length > 0
    || (typeof tilt === 'number' && tilt !== THUMB_CLUSTER_TILT_RANGE.defaultDeg);
}

/** What a set holds that needs the board's welled block, named for a line ("2 key moves, the thumb set"); empty: none. */
function welledEntriesOf(set: Json): string[] {
  const count = (v: unknown, one: string, many: string): string[] => {
    const n = isObject(v) ? Object.keys(v).length : 0;
    return n === 0 ? [] : [`${n} ${n === 1 ? one : many}`];
  };
  return [
    ...count(isObject(set.adjustments) ? set.adjustments.keyOverrides : undefined, 'key move', 'key moves'),
    ...(thumbSetDecides(set.thumb) ? ['the thumb set'] : []),
    ...count(set.neitherPlaces, 'neither place', 'neither places'),
    ...count(set.partSeats, 'part seat', 'part seats'),
    ...(set.height !== undefined ? ['the stored height'] : []),
  ];
}

/** Whether the active set holds a decision of the user's that needs a welled block (a PCB board's file takes one then). */
export function handSetHoldsWelledDecision(active: HandSetInput | undefined): boolean {
  return active?.set !== undefined && welledEntriesOf(active.set).length > 0;
}

/**
 * `sets` as a file with no welled block holds them (a flat-only board): every set's welled entries out
 * (`HAND_SET_WELLED_FIELDS`), a set left holding nothing but its stamp taken out; and the lines naming what was left out,
 * set by set (`reason`: why the board is flat only). Undefined when no set is left.
 */
export function handSetsWithoutWelled(sets: Json | undefined, reason: string): { sets: Json | undefined; notCarried: string[] } {
  if (!isObject(sets)) return { sets: undefined, notCarried: [] };
  const notCarried: string[] = [];
  const next: Json = {};
  for (const [id, raw] of Object.entries(sets)) {
    const set = raw as Json;
    const held = welledEntriesOf(set);
    if (held.length > 0) notCarried.push(`the ${id} hand's welled poses (${held.join(', ')}) were not written: ${reason}`);
    const flat = without(set, HAND_SET_WELLED_FIELDS);
    if (Object.keys(flat).some((field) => field !== 'stamp')) next[id] = flat;
  }
  return { sets: Object.keys(next).length === 0 ? undefined : next, notCarried };
}
