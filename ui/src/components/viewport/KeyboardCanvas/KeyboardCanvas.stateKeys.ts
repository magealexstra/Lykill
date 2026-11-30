/**
 * KeyboardCanvas.stateKeys -- the store fields the shown keys are built from, as runtime lists (the shown layout's and
 * the effective switches'), and the pick of exactly those fields for a subscription. It imports types alone, so the
 * canvas and the readers outside it (the faceplate hold) take them without reaching the key nodes.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyboardState } from '@/stores/keyboardStore/types';
import type { EffectiveSwitchState } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';

/**
 * The keyboard-state fields the shown key layout is generated from -- the
 * exact set `useKeyboardKeyNodes` feeds `generateHalfKeyNodes`. Exported as a
 * runtime list so a caller that regenerates the layout outside React
 * (the plus buttons evaluate a candidate add in the layout currently shown)
 * reads the same fields and can key a cache on them.
 */
export const SHOWN_LAYOUT_STATE_KEYS = [
  'columnSpacing', 'rowSpacing',
  // The half's tent as the flat side acts on it (`selectFlatTentDeg`): the angle, and the wedge that lets it act.
  'tentingAngle', 'showTentingWedge',
  'keyOverrides', 'isCustomErgoUnlocked',
  // The board's curved adjustments, the curved pose's input only.
  'boardCurvedAdjustments',
  // The board's Hand Pose key moves, the flat plan pose's input only.
  'boardHandPoseMoves',
  // The engine shown: which level's moves the nodes lay on (the level owns the move).
  'ergonomicMode',
  'useStandardPcb', 'handKinematics', 'hRef',
  // Whether the hand poses a flat board at all.
  'flatHandPose',
  'disparityOn', 'heightDisparityScale', 'staggerDisparityScale', 'fingerArcOffsetDeg', 'fingerSplayDeg', 'extendedSplayDeg', 'tipOffsets', 'offsetsEnabled',
  'rowGapMm', 'columnGapMm',
  'thumbRowStepMm',
  // Ergonomics Tent and Tilt, the last step of a curved hand's pose.
  'ergonomicsTentingDeg', 'ergonomicsTiltDeg',
  // The board's welled thumb set (the curved pose's input only: the moves and the cluster tilt), and the user's thumb deltas over it.
  'boardThumbMoves', 'thumbSwitchDeltas',
  // The finger assignment the session edited over the file's: the pose reads it through the keys' roles.
  'assignmentEditsByBoard',
  // The neither places the session wrote over the file's: a neither key stands on its hand's anchor at its place.
  'neitherPlacesByBoard',
  // The hand in use: the hand set the file's neither places are read from.
  'skraId',
  // The keymap the session edited over the file's: the keys' legends read it (the pose does not).
  'keymapEditsByBoard',
  // The project's thumb cluster, swapped in for the board's own.
  'thumbClusterId',
  // The board's own welled thumb shape, as the project holds it.
  'boardThumbShapes',
  // The keep-out selection the well's clearance solves box with.
  'switchType', 'defaultKeycapProfile', 'socketVariant',
  // The opt-in pitch remap, the shown pitch's scale.
  'remapToSwitchPitch',
] as const satisfies ReadonlyArray<keyof KeyboardState>;

/** The store's fields named by `keys` (a list built on `SHOWN_LAYOUT_STATE_KEYS`), for a subscription that selects
 * exactly them (`useShallow`). */
export function pickStateKeys<K extends keyof KeyboardState>(keys: readonly K[], state: KeyboardState): Pick<KeyboardState, K> {
  return Object.fromEntries(keys.map((key) => [key, state[key]])) as Pick<KeyboardState, K>;
}

/** The store fields a board's effective switches are made from (`EffectiveSwitchState`): what a row or column
 * scope's set and the ghost view's removed switches are read over. */
export const EFFECTIVE_SWITCH_STATE_KEYS = [
  'offPcbSwitchesByBoard', 'removedNativeSwitchIdsByBoard', 'assignmentEditsByBoard', 'keymapEditsByBoard', 'thumbClusterId',
  'ergonomicMode', 'useStandardPcb', 'isCustomErgoUnlocked', 'boardThumbShapes',
  'switchType', 'defaultKeycapProfile', 'remapToSwitchPitch',
] as const satisfies ReadonlyArray<keyof EffectiveSwitchState>;
