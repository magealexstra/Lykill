/**
 * keyboardTypes.hotkeys -- the types of the hotkey table's rows and of the user's override map (the table itself is
 * `components/viewport/hotkeyBindings.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/**
 * The acts the step keys run: a step along the frame's axes, a turn about its Z (yaw) and the turns about X (pitch) and
 * Y (roll). Pitch and roll have no place in the home-row or W A S D cluster: they start with no key.
 */
export type StepKeyAct =
  | 'stepPlusY' | 'stepMinusY' | 'stepMinusX' | 'stepPlusX' | 'stepPlusZ' | 'stepMinusZ'
  | 'yawMinus' | 'yawPlus'
  | 'pitchMinus' | 'pitchPlus' | 'rollMinus' | 'rollPlus';

/** The name of a row of the table that is not a step row: unique per row, where an act may have several rows. */
export type HotkeyRowId =
  | 'scopeKey' | 'scopeColumn' | 'scopeCluster' | 'scopeRow'
  | 'toolTranslate' | 'toolRotate' | 'toolSelectNone' | 'toolTranslateNone' | 'toolRotateNone'
  | 'addFirst' | 'remove' | 'deselect'
  | 'undo' | 'redo' | 'redoShifted';

/** Every row of the table, the step rows and the others: the key of the override map. */
export type HotkeyBindId = StepKeyAct | HotkeyRowId;

/** The modifiers a key is pressed with: `ctrl` is Ctrl or Cmd. */
export interface KeyChord {
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
}

/**
 * A row's override: the key (a lower-case `KeyboardEvent.key`) with its chord, in place of the row's default keys.
 * `key` null is a row with no key; `takenBy` then names the row that took the key (a tap onto another row's key moves
 * it), and goes when that row is given another key.
 */
interface KeyBind {
  key: string | null;
  chord: KeyChord;
  takenBy?: HotkeyBindId;
}

/** The one override map of the whole table, saved with the project: a row absent from it runs on its default. */
export type HotkeyOverrides = Partial<Record<HotkeyBindId, KeyBind>>;
