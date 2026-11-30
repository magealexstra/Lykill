/**
 * sculptedEdits/ -- the sculpted engine's persisted parameters and edits: the flange's four store fields; the
 * notch map (the user's toggles over the rule); the
 * wall sliders and the wall thickness range check (`refuseWallThicknessOutOfRange`); the store glue; the incremental rebuild's
 * stage cache and its mesh change measure.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export * from './sculptedEdits.types';
export * from './sculptedEdits.maps';
export * from './sculptedEdits.store';
export * from './sculptedEdits.rebuild';
export * from './sculptedEdits.meshChange';
export { DEFAULT_SCULPTED_EDITS_STORE_FIELDS, DEFAULT_SCULPTED_FLANGE_STORE_FIELDS, DEFAULT_SQUARE_FINE } from './sculptedEdits.defaults';
