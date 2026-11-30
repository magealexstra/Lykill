/**
 * sculptedEdits.store.ts -- the store glue of the sculpted edit layer: the wall thickness cap and the Square the
 * Top toggle. Spread into the keyboard store by `keyboardStore.borderActions.ts`, beside the flat edit layer's
 * actions.
 *
 * The notch map's record is `sculptedEdits.maps.ts`: the store holds only the user's toggles, a build never
 * writes it. No action pushes history; the caller pushes one snapshot per gesture.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { SCULPTED_THICKNESS_RANGE_MM } from './sculptedEdits.types';
import type { SculptedEditsStoreActions, SculptedEditsStoreFields } from '@/types/keyboardTypes.sculptedEdits';

/**
 * The fields, refused when the sculpted wall thickness lies outside its slider's range
 * (`SCULPTED_THICKNESS_RANGE_MM`): the slider cannot write such a value, so one is a caller's fault and throws,
 * naming the value. Returns the same object otherwise. Called by the keyboard store's `updateParams`.
 */
export function refuseWallThicknessOutOfRange<T extends { sculptedWallThicknessMm?: number }>(fields: T): T {
  const mm = fields.sculptedWallThicknessMm;
  if (typeof mm !== 'number') return fields;
  const { min, max } = SCULPTED_THICKNESS_RANGE_MM;
  if (!(mm >= min && mm <= max)) throw new Error(`the sculpted wall thickness ${mm} mm is outside its range of ${min} to ${max} mm`);
  return fields;
}

/** The actions over any store that carries the sculpted slots. */
export function createSculptedEditsActions(
  update: (fn: (state: SculptedEditsStoreFields) => Partial<SculptedEditsStoreFields>) => void,
): SculptedEditsStoreActions {
  return {
    setSculptedSquareTop: (on) => update(() => ({ sculptedSquareTop: on })),
  };
}
