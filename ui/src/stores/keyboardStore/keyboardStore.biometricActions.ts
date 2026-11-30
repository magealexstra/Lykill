/**
 * The keyboard store's hand actions: picking a profile (a preset or a personal skra) and the board's hand size preset,
 * each write solving the hand's kinematics again. A pick of another hand set is a hand change: the open board's working
 * copies follow it (`keyboardStore.handSetCopies.ts`).
 *
 * A pick is one action whichever profile it is: its facts become the hand (a preset's through its preset record, a
 * personal profile's measurements and resting tips as a custom hand) and every preference it sets is written; a
 * preference it leaves null stays as it stands.
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure ASCII.
 */

import { HAND_SIZE_PRESETS, MEASUREMENT_FACTS, factValue } from '@/data/handBiometrics';
import { resolveEffectiveBiometrics } from '@/data/handBiometrics.layering';
import { solveHandKinematicsFromBiometrics } from '@/data/handKinematics';
import { halfCompressionReferenceHeight } from '@/data/handKinematics/handKinematics.fingerRow';
import { loadSkra } from '@/data/skraLoader';
import type { KeyboardState, HandSizePreset, HandBiometrics } from './types';
import type { FingerRestingTipOffset, RestingTipOverrides } from '@/types/keyboardTypes.handBiometrics';
import {
  skraRestKeyOf, type LykillSkra, type SkraFacts, type SkraPreferences, type SkraRestAxis, type SkraRestDigit,
} from '@/types/lykillSkra';
import { SKRA_PRESET_IDS, isSkraPresetId, type SkraPresetId } from '@/data/skraLoader.presets';

/** What a pick reads of the state it is made over: the resting tip overrides, and the switch and keycap the seat
 * reference height is read from. */
type HandPickState = Pick<KeyboardState, 'restingTipOverrides' | 'switchType' | 'defaultKeycapProfile'>;

const REST_DIGITS: readonly SkraRestDigit[] = ['pointer', 'ring', 'pinky', 'thumb'];
const REST_AXES: readonly SkraRestAxis[] = ['spreadMm', 'setbackMm', 'heightMm'];

/**
 * Recomputes `hRef` from the state's
 * current switch type and keycap profile. Called at every site in this file
 * that touches `handKinematics`, since a biometric mutation always recomputes
 * the kinematics solution and the seat-placement reference height is part of
 * that same geometry pass.
 */
function resolveClearanceParams(state: HandPickState): { hRef: number } {
  return { hRef: halfCompressionReferenceHeight(state.switchType, state.defaultKeycapProfile) };
}

/**
 * `facts` with each resting tip fact read from `overrides`: an override that repeats the fact keeps the fact, any other
 * is a quick entry; a fact with no override takes `restBase`'s (a preset's own record), or null for a personal hand.
 */
function factsWithRestOverrides(facts: SkraFacts, overrides: RestingTipOverrides | undefined, restBase: SkraFacts | null): SkraFacts {
  const next = { ...facts };
  for (const digit of REST_DIGITS) {
    for (const axis of REST_AXES) {
      const key = skraRestKeyOf(digit, axis);
      const value = overrides?.[digit]?.[axis];
      if (value === undefined || value === null) {
        next[key] = restBase ? restBase[key] : null;
      } else if (facts[key]?.value !== value) {
        next[key] = { value, entry: 'quick' };
      }
    }
  }
  return next;
}

/**
 * THE SIZE OF A PERSONAL PROFILE: the preset nearest its hand length (Medium when it holds no hand length), the one its
 * missing measurements are taken from (`biometricsOfSkra`), and the size hand set its hand set falls back to
 * (`resolveHandSet`).
 */
export function nearestSizeOfSkra(skra: LykillSkra): SkraPresetId {
  const handLengthMm = factValue(skra, 'handLengthMm');
  return handLengthMm === null ? 'medium' : nearestSizeOfHandLength(handLengthMm);
}

/** The preset whose hand length is nearest `handLengthMm` (the first of the list on a tie). */
export function nearestSizeOfHandLength(handLengthMm: number): SkraPresetId {
  let nearest: SkraPresetId = 'medium';
  let bestDelta = Infinity;
  for (const id of SKRA_PRESET_IDS) {
    const delta = Math.abs(handLengthMm - HAND_SIZE_PRESETS[id].measurements.handLength);
    if (delta < bestDelta) {
      bestDelta = delta;
      nearest = id;
    }
  }
  return nearest;
}

/**
 * A personal profile's measurements: each entered length, and for a length it does not hold the measurement of its
 * size (`nearestSizeOfSkra`).
 */
function biometricsOfSkra(skra: LykillSkra): HandBiometrics {
  const fallback = HAND_SIZE_PRESETS[nearestSizeOfSkra(skra)].measurements;
  const biometrics = { ...fallback };
  for (const field of Object.keys(MEASUREMENT_FACTS) as (keyof HandBiometrics)[]) {
    biometrics[field] = factValue(skra, MEASUREMENT_FACTS[field]) ?? fallback[field];
  }
  return biometrics;
}

/** A personal profile's resting tips as overrides, per digit and axis entered; undefined when it holds none. */
function restOverridesOfSkra(skra: LykillSkra): RestingTipOverrides | undefined {
  const overrides: RestingTipOverrides = {};
  for (const digit of REST_DIGITS) {
    const entered: Partial<FingerRestingTipOffset> = {};
    for (const axis of REST_AXES) {
      const value = factValue(skra, skraRestKeyOf(digit, axis));
      if (value !== null) entered[axis] = value;
    }
    if (Object.keys(entered).length > 0) overrides[digit] = entered;
  }
  return Object.keys(overrides).length > 0 ? overrides : undefined;
}

/** The store fields of the preferences a profile sets; a null preference writes nothing. */
function preferenceFieldsOf(preferences: SkraPreferences): Partial<KeyboardState> {
  const fields: Partial<KeyboardState> = {};
  if (preferences.rowGapMm !== null) fields.rowGapMm = preferences.rowGapMm;
  if (preferences.columnGapMm !== null) fields.columnGapMm = preferences.columnGapMm;
  if (preferences.heightDisparityScale !== null) fields.heightDisparityScale = preferences.heightDisparityScale;
  if (preferences.staggerDisparityScale !== null) fields.staggerDisparityScale = preferences.staggerDisparityScale;
  if (preferences.fingerArcOffsetDeg !== null) fields.fingerArcOffsetDeg = { ...preferences.fingerArcOffsetDeg };
  if (preferences.fingerSplayDeg !== null) fields.fingerSplayDeg = { ...preferences.fingerSplayDeg };
  if (preferences.extendedSplayDeg !== null) fields.extendedSplayDeg = { ...preferences.extendedSplayDeg };
  if (preferences.tipOffsets !== null) fields.tipOffsets = preferences.tipOffsets;
  return fields;
}

/**
 * The fields a named hand size preset writes over `state`: the preset's measurements, its facts as the profile in
 * hand, and the hand kinematics solved from them: a preset's pick (`skraPickFields`), which clears the resting tip
 * overrides first and writes the preset's preferences over them.
 */
function handSizePresetFields(preset: SkraPresetId, state: HandPickState): Partial<KeyboardState> {
  const def = HAND_SIZE_PRESETS[preset];
  const effective = resolveEffectiveBiometrics(preset, def.measurements, state.restingTipOverrides);
  const presetFacts = loadSkra(preset).facts;
  const handKinematics = solveHandKinematicsFromBiometrics(
    def.measurements, effective.restingTip, effective.thumbSource,
  );
  return {
    handSizePreset: preset,
    biometrics: { ...def.measurements },
    skraId: preset,
    skraFacts: factsWithRestOverrides(presetFacts, state.restingTipOverrides, presetFacts),
    handKinematics,
    ...resolveClearanceParams(state),
  };
}

/**
 * The store fields picking profile `id` writes over `state`: its facts become the hand (a preset's through its preset
 * record, a personal profile's measurements and resting tips as a custom hand), the resting tip overrides of a preset
 * are cleared, and every preference the profile sets is written. Shared by a pick, a board that names a profile, and the
 * fresh app's start (`INITIAL_KEYBOARD_STATE`, the Medium profile picked).
 */
export function skraPickFields(id: string, state: HandPickState): Partial<KeyboardState> {
  const skra = loadSkra(id);
  const preferences = preferenceFieldsOf(skra.preferences);
  if (isSkraPresetId(id)) {
    return {
      ...handSizePresetFields(id, { ...state, restingTipOverrides: undefined }),
      restingTipOverrides: undefined,
      ...preferences,
    };
  }
  const biometrics = biometricsOfSkra(skra);
  const restingTipOverrides = restOverridesOfSkra(skra);
  const effective = resolveEffectiveBiometrics('custom', biometrics, restingTipOverrides);
  return {
    handSizePreset: 'custom',
    biometrics,
    restingTipOverrides,
    skraId: id,
    skraFacts: skra.facts,
    handKinematics: solveHandKinematicsFromBiometrics(
      biometrics, effective.restingTip, effective.thumbSource,
    ),
    ...resolveClearanceParams(state),
    ...preferences,
  };
}

export interface BiometricActions {
  setHandSizePreset: (preset: HandSizePreset) => void;
  pickSkra: (id: string) => void;
}

/**
 * The hand actions. `writeHand` writes a pick's fields: a change of the hand set swaps the open board's working copies
 * and clears the undo stacks, a pick of the hand in use again is an edit (`index.ts`).
 */
export function createBiometricActions(
  set: (partial: Partial<KeyboardState> | ((state: KeyboardState) => Partial<KeyboardState>)) => void,
  get: () => KeyboardState,
  writeHand: (handFields: Partial<KeyboardState>) => void,
): BiometricActions {
  return {
    setHandSizePreset: (preset: HandSizePreset) => {
      if (preset === 'custom') {
        set({ handSizePreset: 'custom' });
        return;
      }
      // A size is its profile: one hand under one id, the same as its pick.
      writeHand(skraPickFields(preset, get()));
    },

    pickSkra: (id: string) => writeHand(skraPickFields(id, get())),
  };
}
