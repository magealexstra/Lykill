/**
 * handSets.context -- what the rename reads from the app (`RenameContext`): the profiles (`loadSkra`), a profile's
 * size, and a size preset's stamp as a fresh app holds the hand once the preset is picked (`skraPickFields` over the
 * store's initial state), the Disparity and Offsets switches laid on the values as the pose reads them. Loaded through
 * Vite's SSR loader (the skra loader's glob), by `handSets.run.mjs`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { hasSkra, loadSkra } from '@/data/skraLoader';
import { HAND_SIZE_PRESETS } from '@/data/handBiometrics';
import { INITIAL_KEYBOARD_STATE } from '@/stores/initialKeyboardState';
import { skraPickFields } from '@/stores/keyboardStore/keyboardStore.biometricActions';
import { effectiveDisparity, NEUTRAL_HEIGHT_DISPARITY_SCALE, NEUTRAL_STAGGER_DISPARITY_SCALE } from '@/components/viewport/boardWellPose/boardWellPose.disparity';
import { effectiveOffsets } from '@/components/viewport/boardWellPose/boardWellPose.tipOffset';
import { HAND_STAMP_FIELDS, type LykillHandStamp } from '@/types/lykillBoard.stamp';
import { HAND_SIZE_SET_IDS, type HandSizeSetId } from '@/types/lykillBoard.handSets';
import { SKRA_FACT_KEYS, type LykillSkra } from '@/types/lykillSkra';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import type { RenameContext } from './handSets.rename';

/** The preset nearest `skra`'s hand length (medium where it has none), as the store reads a profile's size. */
function sizeOfSkra(skra: LykillSkra): HandSizeSetId {
  const length = skra.facts.handLengthMm?.value;
  if (length === undefined) return 'medium';
  return [...HAND_SIZE_SET_IDS].sort((a, b) => Math.abs(length - HAND_SIZE_PRESETS[a].measurements.handLength)
    - Math.abs(length - HAND_SIZE_PRESETS[b].measurements.handLength))[0];
}

/** The stamp of a fresh app's hand at `size`, the board's gaps laid on where it sets them. */
function presetStamp(size: HandSizeSetId, gaps: { rowGapMm?: number; columnGapMm?: number }): LykillHandStamp {
  const initial = INITIAL_KEYBOARD_STATE as unknown as KeyboardState;
  const state = { ...initial, ...skraPickFields(size, initial) } as KeyboardState;
  const disparity = effectiveDisparity(state);
  const offsets = effectiveOffsets(state);
  const facts: Partial<Record<string, number>> = {};
  for (const key of SKRA_FACT_KEYS) {
    const fact = state.skraFacts[key];
    if (fact) facts[key] = fact.value;
  }
  const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  const stamp: LykillHandStamp = {
    handSizePreset: size,
    size,
    facts,
    biometrics: copy(state.biometrics),
    ...(state.restingTipOverrides ? { restingTipOverrides: copy(state.restingTipOverrides) } : {}),
    rowGapMm: gaps.rowGapMm ?? state.rowGapMm,
    columnGapMm: gaps.columnGapMm ?? state.columnGapMm,
    heightDisparityScale: disparity.heightDisparityScale,
    staggerDisparityScale: disparity.staggerDisparityScale,
    fingerArcOffsetDeg: copy(offsets.fingerArcOffsetDeg) as LykillHandStamp['fingerArcOffsetDeg'],
    fingerSplayDeg: copy(offsets.fingerSplayDeg) as LykillHandStamp['fingerSplayDeg'],
    extendedSplayDeg: copy(offsets.extendedSplayDeg),
    tipOffsets: copy(offsets.tipOffsets) as LykillHandStamp['tipOffsets'],
  };
  return Object.fromEntries(HAND_STAMP_FIELDS.flatMap((f) => (stamp[f] === undefined ? [] : [[f, stamp[f]]]))) as unknown as LykillHandStamp;
}

/** The rename's context, from the app's own modules. */
export function renameContext(): RenameContext {
  const initial = INITIAL_KEYBOARD_STATE as unknown as KeyboardState;
  return {
    skra: (id) => (hasSkra(id) ? loadSkra(id) : undefined),
    sizeOfSkra,
    presetStamp,
    defaultGapMm: { rowGapMm: initial.rowGapMm, columnGapMm: initial.columnGapMm },
    neutralDisparity: { heightDisparityScale: NEUTRAL_HEIGHT_DISPARITY_SCALE, staggerDisparityScale: NEUTRAL_STAGGER_DISPARITY_SCALE },
  };
}
