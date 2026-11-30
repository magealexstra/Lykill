/**
 * mountToWall.partFlags.ts -- A PART'S ON OR OFF FLAGS PER HALF (`LykillPartFlags`): `cut` and `cutThrough`. A part
 * placed on both halves is one record standing for two physical parts, so each half reads its own flag, as it reads its
 * own seat and fit. Pure: a reader asks `partFlagOf` for its half; a write goes to the selected half (`partFlagWith`),
 * the half chosen as the fit's is (`partFitScopeOf`, `keyboardStore.partSeat.ts`).
 *
 * A flag a record holds as one `boolean` (or `true`) reads as `both`; a half's entry, where it holds one, wins over
 * `both` for that half; an entry left out reads off. The half chosen and the entry read are `mountToWall.fit.ts`'s.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillPartFlags } from '@/types/lykillBoard';
import { fitOfHalf, type FitHalf } from './mountToWall.fit';
import type { MountHand } from './mountToWall.types';

/** A flag as a record holds it: one value for both halves, or per half. */
export type PartFlag = boolean | LykillPartFlags;

/** Whether `flag` is on for `half`; a flag left out reads off. */
export const partFlagOf = (flag: PartFlag | undefined, half: FitHalf | MountHand): boolean =>
  typeof flag === 'boolean' ? flag : fitOfHalf(flag, half) ?? false;

/** Whether `flag` is on for any half. */
export const partFlagAnywhere = (flag: PartFlag | undefined): boolean =>
  typeof flag === 'boolean' ? flag : Object.values(flag ?? {}).some(Boolean);

/**
 * `flag` after `scope` takes `on`. Both writes the one value both halves read and clears the halves' own, as a `both`
 * seat does; a half writes its own entry, left out where it reads what `both` gives (an entry equal to the shared one
 * says nothing); one `boolean` where no half has an entry of its own.
 */
export function partFlagWith(flag: PartFlag | undefined, scope: FitHalf, on: boolean): PartFlag {
  if (scope === 'both') return on;
  const held: LykillPartFlags = typeof flag === 'boolean' ? { both: flag } : { ...flag };
  if ((held.both ?? false) === on) delete held[scope];
  else held[scope] = on;
  return held.left === undefined && held.right === undefined ? held.both ?? false : held;
}
