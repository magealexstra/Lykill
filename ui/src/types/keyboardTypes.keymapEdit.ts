/**
 * The keymap editor's session state and its actions: the key picked in the overlay and waiting for a keycap, and the
 * session's edits of the open board's keymap, held in the keyboard store (`keymapEditsByBoard`) so the undo snapshot carries them and Reset Board drops them. The same
 * arm-and-pick seat holds the edit card's Match tools: the selection armed, and the next click on a key or a part,
 * which is the target.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillKeymap } from './lykillBoard';
import type { SelectionMember } from './keyboardTypes.selectionSet';

/** What a pick takes from its target: its angles (pitch, roll and yaw, the place kept) or its plane (the Z, the angles
 * kept). */
export type MatchKind = 'matchAngles' | 'matchPlane';

/** A Match armed: its kind, and the members it acts on (the selection when it was armed). */
export interface MatchArm {
  kind: MatchKind;
  members: readonly SelectionMember[];
}

export interface KeymapEditState {
  /**
   * By board id, the whole keymap of the board as the session has edited it (its one layer, its layout, the keys
   * assigned by hand). A board with no entry shows its file's keymap; one with an entry shows the entry. Every keymap edit
   * writes it, one undo step each; the loaded board is never written. Saved with the project (the open board's entry)
   * and in the undo snapshot, written whole on every change, until the header's Save writes the keymap into the file.
   * Every reader of the shown keymap reads it through `keyboardStore.keymapShown.ts`.
   */
  keymapEditsByBoard: Record<string, LykillKeymap>;
  /**
   * The key picked in the keymap overlay, as a keymap writes it (`KC_ENT`); null when none is picked. Every assignment drops it, so a pick lands on one keycap; Escape, picking
   * another key and closing the overlay drop it too. A session view, not an edit.
   */
  armedKeymapKey: string | null;
  /**
   * The Match armed in the edit card (Match Angles or Match Plane) with the members it will move, or null. The next
   * click on a key or a part in the viewport is its target (`matchSelection`); it drops with that click, with Escape,
   * and when the selection changes or the Edit menu closes. A session view, not an edit.
   */
  armedMatch: MatchArm | null;
  /** Arms `kind` on the selection (the members a move acts on), or drops the arm with null. A selection with no shown
   * frame arms nothing and the log says so. */
  armMatch: (kind: MatchKind | null) => void;
  /**
   * THE CLICK ON A KEY OR A PART with a Match armed: the armed members take the target's angles, or its plane, through
   * the one writer every move takes (a mirrored twin follows under Both), one undo step; the arm drops and the
   * selection stays. True when a Match is armed (the click was the target's, written, unchanged or refused); false
   * when none is. A refusal is named in the log and writes nothing.
   */
  matchSelection: (target: SelectionMember) => boolean;
  /** Picks `binding`, or drops the pick with null. */
  armKeymapKey: (binding: string | null) => void;
  /**
   * THE CLICK ON A KEYCAP with a key picked: the key is written as the binding of switch `keyId` (one undo step) and
   * the pick drops. True when a pick is armed (the click was the assignment's, written or refused); false when none
   * is. A refusal (a key not on the board file) is named in the log, writes nothing and drops the pick.
   */
  assignKeymapKey: (keyId: string) => boolean;
  /**
   * THE LAYOUT ASSIGNER, in one write to the open board's keymap (`keymapWithLayout`), one undo step: language `languageId` with
   * arrangement `arrangementId` (null: the language's choice). A board with no keymap gets one laid by position; a
   * keymap naming no layout is read as the choice; a keymap naming its layout is converted, the keys assigned by hand
   * kept. A refusal is named in the log and writes nothing.
   */
  setKeymapLayout: (languageId: string, arrangementId: string | null) => void;
}
