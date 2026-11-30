/**
 * The Disparity section's two scales and its switch.
 *
 * THE SWITCH: the section is off until the user switches it on, and off the well is built at the neutral scales
 * (`NEUTRAL_HEIGHT_DISPARITY_SCALE`, `NEUTRAL_STAGGER_DISPARITY_SCALE`) whatever the sliders hold. `effectiveDisparity`
 * is the one place that reads the switch; every reader of the two fields takes them through it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/**
 * The height scale while the Disparity section is off, and the Height Disparity slider's starting value: half. The
 * resting home key sits mid-stroke, so a finger lifts to its full height difference and presses past rest, never
 * rising above the knuckles.
 */
export const NEUTRAL_HEIGHT_DISPARITY_SCALE = 0.5;

/**
 * The stagger scale while the Disparity section is off, and the Stagger Disparity slider's starting value: the full
 * measured setback (a printed board at full strength matched the measured setbacks).
 */
export const NEUTRAL_STAGGER_DISPARITY_SCALE = 1.0;

/** The Disparity fields as the pose reads them. */
interface EffectiveDisparity {
  heightDisparityScale: number;
  staggerDisparityScale: number;
}

/**
 * The Disparity fields the engine reads: the store's while the section's switch is on, the neutral scale of each axis
 * while it is off, whatever the sliders hold.
 */
export function effectiveDisparity(state: EffectiveDisparity & { disparityOn: boolean }): EffectiveDisparity {
  if (state.disparityOn) return state;
  return {
    heightDisparityScale: NEUTRAL_HEIGHT_DISPARITY_SCALE,
    staggerDisparityScale: NEUTRAL_STAGGER_DISPARITY_SCALE,
  };
}
