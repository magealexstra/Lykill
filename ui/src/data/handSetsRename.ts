/**
 * handSetsRename -- a board's hand sets with keys renamed: every block of every set that is keyed by switch id (the
 * finger moves, the thumb switch moves, the neither places, the flat Hand Pose moves) under the new ids. A set's part
 * seats, caches and stamp name no key and stand as they are. The board file's build renames the sets a save keeps in
 * the file with it (`boardBuild.renamedKeys.ts`).
 *
 * Pure. Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillHandSet, LykillHandSets } from '../types/lykillBoard.handSets';

/** `record` with each key `renamed` names under its new id; the record itself when it names none. */
function renamedRecord<T>(record: Readonly<Record<string, T>>, renamed: ReadonlyMap<string, string>): Record<string, T> {
  if (!Object.keys(record).some((id) => renamed.has(id))) return record as Record<string, T>;
  return Object.fromEntries(Object.entries(record).map(([id, value]) => [renamed.get(id) ?? id, value]));
}

/** One set with its key-keyed blocks renamed; the set itself when none names a renamed key. */
function renamedSet(set: LykillHandSet, renamed: ReadonlyMap<string, string>): LykillHandSet {
  const next: LykillHandSet = { ...set };
  if (set.adjustments?.keyOverrides) next.adjustments = { ...set.adjustments, keyOverrides: renamedRecord(set.adjustments.keyOverrides, renamed) };
  if (set.thumb) next.thumb = { ...set.thumb, switches: renamedRecord(set.thumb.switches, renamed) };
  if (set.neitherPlaces) next.neitherPlaces = renamedRecord(set.neitherPlaces, renamed);
  if (set.handPoseMoves) next.handPoseMoves = renamedRecord(set.handPoseMoves, renamed);
  return next;
}

/** `sets` with the keys `renamed` names (id on disk to new id) renamed in every set; `sets` itself when none is renamed. */
export function handSetsRenamed(sets: Readonly<LykillHandSets>, renamed: ReadonlyMap<string, string>): LykillHandSets {
  if (renamed.size === 0) return sets as LykillHandSets;
  return Object.fromEntries(Object.entries(sets).map(([id, set]) => [id, renamedSet(set, renamed)]));
}
