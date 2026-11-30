/**
 * keyboardTypes.skra -- the profile in hand: which skra file the hand came from and its facts (`lykillSkra.ts`).
 */

import type { SkraFacts } from './lykillSkra';

/** The two `KeyboardState` fields of the profile in hand. */
export interface SkraState {
  /**
   * The id of the profile in hand: a preset (`small`, `medium`, `large`) or a personal profile's file name before
   * `-lykill-skra.json`.
   */
  skraId: string;
  /**
   * The facts of the profile in hand, each with how it was entered; what the measurement window opens with and saves.
   * The hand's measurements (`biometrics`) and resting tip overrides are read from them when a profile is picked; a
   * Resting Tip Position slider writes its fact here as a quick entry.
   */
  skraFacts: SkraFacts;
}
