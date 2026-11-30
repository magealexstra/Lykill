/**
 * boardHalves.parts -- a part's record as the one-body file of a half reads it, and as the file with both halves reads
 * the one-body file's: its seats, fits and flags per half, and the `both` seat's frame.
 *
 * The public API is re-exported from `index.ts`.
 */

import { mirrorPartSeat } from '../partSeatMirror';
import type { LykillPartSeat } from '../../types/lykillBoard';
import { isObj, objOf, type Half, type Obj } from './boardHalves.helpers';

/** A part's on / off flag (`cut`, `cutThrough`) as `half` reads it: its own entry, else `both`, else off. */
function flagOf(flag: unknown, half: Half): boolean {
  if (!isObj(flag)) return flag === true;
  return flag[half] === true || (flag[half] === undefined && flag.both === true);
}

/** A part's per-half record (`seat.<engine>`, `fit.<engine>`) as the one body reads it: `half`'s own entry over `both`. */
function bodyEntryOf(entries: Obj, half: Half, fromBoth: (v: unknown) => unknown): unknown {
  if (entries[half] !== undefined) return entries[half];
  return entries.both === undefined ? undefined : fromBoth(entries.both);
}

/** The part `part` of a two-body board as the one-body board of `half` holds it; null for a part on the other half. */
export function partOnOneBody(part: Obj, half: Half): Obj | null {
  if (part.halves !== 'both' && part.halves !== half) return null;
  const next: Obj = { ...part, halves: 'both' };
  const engines = (field: 'seat' | 'fit', fromBoth: (v: unknown) => unknown): void => {
    if (!isObj(part[field])) return;
    const kept: Obj = {};
    for (const [engine, entries] of Object.entries(part[field] as Obj)) {
      const value = bodyEntryOf(objOf(entries), half, fromBoth);
      if (value !== undefined) kept[engine] = { both: value };
    }
    if (Object.keys(kept).length > 0) next[field] = kept; else delete next[field];
  };
  // A `both` seat is the left half's, read mirrored on the right: the right half kept reads it mirrored into its own frame.
  engines('seat', (seat) => (half === 'right' ? mirrorPartSeat(seat as LykillPartSeat) : seat));
  engines('fit', (fit) => fit);
  if (isObj(part.cut)) next.cut = flagOf(part.cut, half);
  if (isObj(part.cutThrough)) {
    if (flagOf(part.cutThrough, half)) next.cutThrough = true; else delete next.cutThrough;
  }
  return next;
}

/** The part of a one-body board of `half` as the two-body board holds it: the `both` seat is the left half's frame. */
export function partOnTwoBodies(part: Obj, half: Half): Obj {
  if (half === 'left' || !isObj(part.seat)) return part;
  const seat = Object.fromEntries(Object.entries(part.seat).map(([engine, entries]) => {
    const e = objOf(entries);
    if (e.both === undefined) return [engine, e];
    return [engine, { ...e, both: mirrorPartSeat(e.both as LykillPartSeat) }];
  }));
  return { ...part, seat };
}
