/**
 * flatEdits.outline.ts -- the flat plate's outline with its edits applied.
 *
 * `deriveFlatOutline` -> `applyLoopEdits` (the eased falloff on the `borderDotCount` grid) -> the
 * edited outer loop, which is what the plate section and the walls are built from and what
 * `geometryStore.plateOutline{Side}` carries. The stored record is seeded against the current
 * `derivationKey` first (`seedLoopEdits`): a record written on an older derivation keeps its offsets
 * and they are applied to the loop derived now.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import {
  applyLoopEdits,
  hasLoopEdit,
  loopEditsSignature,
  seedLoopEdits,
  type LoopEdits,
} from '../../shell/shellEdits';
import type { FlatOutline } from '../flatOutline';
import {
  FLAT_LOOP_EDIT_OPTIONS,
  type PlateEditFastenerInput,
  type PlateOutline,
} from './flatEdits.types';
import type { FlatEditsStoreFields, HalfSide } from '@/types/keyboardTypes.flatEdits';

/**
 * The dot grid a half's edited loops are built on: `borderDotCount` when the half
 * has a plate or a wall-bottom edit, 0 when it has none. An unedited half's loops do not depend on the
 * dot count, so a store selector built on this does not rebuild them when the slider moves.
 */
export function flatEditsGridDotCount(state: FlatEditsStoreFields & { borderDotCount: number }, side: HalfSide): number {
  const edited = side === 'right'
    ? hasLoopEdit(state.plateLoopEditsRight) || hasLoopEdit(state.wallBottomEditsRight)
    : hasLoopEdit(state.plateLoopEditsLeft) || hasLoopEdit(state.wallBottomEditsLeft);
  return edited ? state.borderDotCount : 0;
}

/** The edited plate outline for one half, and the key a plate built from it is stamped with. */
export interface EditedPlateOutline {
  /** The derived outline with the edited loop as its `outer`. Its `derivationKey` is the derivation's key plus the
   * edits' signature (with the dot count, the eased field's grid), so the plate's export stamp
   * (`computeFlatPlateStamp`) changes with an edit and a stale mesh never exports. */
  outline: FlatOutline;
  /** What the half publishes to `geometryStore`. */
  published: PlateOutline;
  /** What the screw holes read: the derived outline and the edits' signature. */
  fastenerInput: PlateEditFastenerInput;
}

export function resolveEditedPlateOutline(
  derived: FlatOutline,
  stored: LoopEdits | null | undefined,
  side: HalfSide,
  dotCount: number,
): EditedPlateOutline {
  const mirrorX = side === 'right';
  const edits = seedLoopEdits(stored, derived.derivationKey);
  const { loop } = applyLoopEdits(derived.outer, edits, dotCount, { ...FLAT_LOOP_EDIT_OPTIONS, mirrorX });
  const signature = loopEditsSignature(edits, dotCount);
  return {
    outline: {
      ...derived,
      outer: loop,
      derivationKey: `${derived.derivationKey}|e:${signature}`,
    },
    fastenerInput: { derivedOuter: derived.outer, signature },
    published: {
      outer: loop,
      derived: derived.outer,
      derivationKey: derived.derivationKey,
      mirrorX,
    },
  };
}
