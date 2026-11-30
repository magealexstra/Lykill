/**
 * TentingWedgeSubtab.switch -- the Tenting Wedge card's On / Off as store writes, shared by the card and the dev channel.
 *
 * Turning the wedge on with the tent and the tilt both at 0 sets the tent to `WEDGE_TENT_ON_DEG`, so the wedge has a
 * turn to stand at; otherwise the angles stand. Turning it off leaves the angles to the store's hold
 * (`holdTentWithoutWedge`: both 0 while the wedge is off).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyboardState } from '@/types/keyboardTypes';

/** The tent the wedge is set to when it is turned on with both angles at 0, deg. */
const WEDGE_TENT_ON_DEG = 10;

/** The writes that turn the wedge `on` or off from `state`; null when it already stands so. */
export function tentingWedgeSwitchWrites(
  on: boolean,
  state: Pick<KeyboardState, 'showTentingWedge' | 'tentingAngle' | 'tiltAngle'>,
): Partial<Pick<KeyboardState, 'showTentingWedge' | 'tentingAngle'>> | null {
  if (on === state.showTentingWedge) return null;
  const level = state.tentingAngle === 0 && state.tiltAngle === 0;
  return { showTentingWedge: on, ...(on && level ? { tentingAngle: WEDGE_TENT_ON_DEG } : {}) };
}
