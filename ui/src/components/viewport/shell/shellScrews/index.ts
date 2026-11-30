/**
 * shellScrews/ -- the screw rule both engines share, the band rule (`shellScrews.bandRule.ts`): a band stretched round
 * a body's wall loop (its convex hull in plan), a screw wherever the band turns more than `SCREW_CORNER_MIN_DEG` (a
 * rounded corner one corner, a cut corner two), one from the part for an encoder on the band, and one at the centre of
 * any run of wall over `SCREW_LONG_RUN_MM`; the count asked adds past the rule's own. It runs on the loop with the
 * taken spans out (`shellScrews.taken.ts`: a part's box or a cutter's hole meeting the boss's box), so every screw
 * lands in free wall; the boss's box (`BOSS_BOX_MM`) is declared here. Every body is solved on its own loop.
 * Engine-neutral: pure functions, no store, no three.js, no WASM.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export * from './shellScrews.types';
export { screwAnchorsOnLoop } from './shellScrews.bandRule';
export { takenSpansOnLoop, type TakenRead } from './shellScrews.taken';
