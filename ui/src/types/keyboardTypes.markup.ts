/**
 * The markup tool of a PCB board in the store: whether Markup is on, with the HUD's layers it found, the Show Clean
 * toggle, the working face, the names the user gave the board's marks over its file, and the marks the user makes from
 * pads and sets aside. The marks and the items selected are members of the one selection
 * (`keyboardTypes.selectionSet.ts` `PcbMemberRef`), never a list of their own.
 *
 * - `markupLayers`: the HUD's layer flags as Markup found them when it was pressed; null while Markup is off. Markup on
 *   shows the PCB alone (every other layer off) and draws the dirty marks; pressed again it puts these flags back.
 *   Session state: not saved, not in the undo snapshot.
 * - `markupShowClean`: in Markup, the clean marks drawn with the dirty ones, selectable and editable as they are; off by
 *   default. Session.
 * - `markupFace`: the face of the PCB the user works on, front or back: the clicks, the box drag and the stack cycle
 *   reach the marks and items on it alone (a through-hole item and a hole are on both). Front by default. Session.
 * - `markNamesByBoard`: by board id, then half, then the mark's njosn id, the name the user gave a mark over the board
 *   file's (`LykillBoard.marks`); an empty name takes the file's off. Saved with the project (the open board's entry)
 *   and in the undo snapshot, written whole on every change, until the header's Save writes the names into the file.
 *
 * - `markEditsByBoard`: by board id, the marks the user made (`LykillBoard.userMarks`), the uses the user assigned the
 *   import's marks (`LykillMarkRecord.use`) and the names given pads (`LykillBoard.padNames`) as the session left them,
 *   whole. An entry is the board's marks as shown; a board with none has the marks of its file. Make a Mark, Add to and
 *   Remove from Mark, Unmake, Flip, Mirror, the Assign drop-down, a made mark's name and a pad's name each write it as
 *   one undo step, and it is saved with the project (the open board's entry), until the header's Save writes the marks
 *   into the board file and takes the entry off. The open board's file in the board store carries the entry's marks, set
 *   from it whenever it or the open board changes (`keyboardStore.markNames.ts`), so every reader of the board sees
 *   them at once.
 *
 * On a PCB board of two bodies the halves carry the same PCB, so every mark action below acts on both halves in its one
 * write and its one undo step (`linkedHalfOf`): a mark made is made on the other half too, from the same items, under an id
 * of its own; a name, a use, a member, a flip, Unmake and a pad's name follow it. Mirror is for halves that are apart.
 *
 * Family-prefixed sidecar for `keyboardTypes.ts`; `KeyboardState` picks it up through `extends`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillMarkUse, LykillPadNameRecord, LykillUserMarkRecord } from './lykillBoard';
import type { LykillSide } from './lykillBoard.side';

/** The HUD's layer flags Markup turns off and puts back. */
export type MarkupLayerFlag =
  | 'showKeycaps' | 'showPlate' | 'showWalls' | 'showBase' | 'showSwitches' | 'showPCB' | 'showHardware'
  | 'showParts' | 'showHat' | 'showSbc' | 'showWristRest' | 'showTentingWedge';

/** The HUD's layers as Markup found them. */
export type MarkupLayers = Readonly<Record<MarkupLayerFlag, boolean>>;

/** The items of the one selection (`selectedPcbItemsOf`): their half and ids, in the order selected. */
export interface MarkupPicks {
  side: LykillSide;
  ids: readonly string[];
}

/** One board's names: each half's, by the mark's njosn id. A half with none has no entry. */
export type BoardMarkNames = Readonly<Partial<Record<LykillSide, Readonly<Record<string, string>>>>>;

/** The use the user assigned a mark of the import: its half, its njosn id and the use. */
export interface MarkUseEdit {
  side: LykillSide;
  njosn: string;
  use: LykillMarkUse;
}

/** One board's marks as the session left them: the marks the user made in the order held, and the uses of the import's
 * marks and the pads' names in a fixed order. */
export interface BoardMarkEdit {
  userMarks: readonly LykillUserMarkRecord[];
  uses: readonly MarkUseEdit[];
  padNames: readonly LykillPadNameRecord[];
}

/** The face of a PCB the user works on. */
export type MarkupFace = 'front' | 'back';

export interface MarkupState {
  markupLayers: MarkupLayers | null;
  markupShowClean: boolean;
  markupFace: MarkupFace;
  markNamesByBoard: Record<string, BoardMarkNames>;
  markEditsByBoard: Record<string, BoardMarkEdit>;
  /** The Edit menu's Markup button: on, the layers found are kept and the PCB shown alone; off, they are put back. */
  toggleMarkup: () => void;
  /** Markup's Show Clean toggle. */
  setMarkupShowClean: (on: boolean) => void;
  /** The working face (`markupFace`). */
  setMarkupFace: (face: MarkupFace) => void;
  /** Makes a mark of the items selected, on their half and on `face` (absent: the members' face, else the working face),
   * named `name` (trimmed; empty: "Mark <n>"), sets every mark of the import it takes items from Unused in the same
   * step, and selects it in their place; resolves to its id, once the open board shows it. On a board that links its
   * halves the same mark is made on the other half. One undo step. Rejects, with the reason, with no board open, no item
   * selected, or an import's mark (on either half) that cannot be set Unused. */
  makeMark: (name: string, face?: MarkupFace) => Promise<string>;
  /** The items selected join the mark the user made `id` (their import's marks set Unused, as Make a Mark does), and its
   * twin where the board links its halves. One undo step. Rejects, with the reason, where none is new to it or they are
   * on the other half. */
  addToMark: (id: string) => Promise<void>;
  /** The items selected leave the mark the user made `id`, and its twin where the board links its halves. One undo step.
   * Rejects, with the reason, where none is its member or none would be left. */
  removeFromMark: (id: string) => Promise<void>;
  /** Unmakes the mark the user made `id`, and its twin where the board links its halves: the records go, the holes are not
   * built, and the members are selected on its half. One undo step. Rejects while a part stands on either. */
  unmakeMark: (id: string) => Promise<void>;
  /** Turns the flip of the mark the user made `id`, and its twin's where the board links its halves. One undo step. */
  flipMark: (id: string) => Promise<void>;
  /** Writes the twin of the mark the user made `id` on the other half: the same members, name, face, use and flip, the
   * parts on it with their faces, and its import's marks set Unused there; a twin there (a mark of the same members) is
   * overwritten. Resolves to the twin's id. One undo step. Rejects on a board of one body and on one that links its
   * halves, where every act already reaches both. */
  mirrorMark: (id: string) => Promise<string>;
  /** Assigns the mark `id` of the open board's `side` half (an import's or one the user made) as `use`, or takes its
   * use off (`null`): a mount use builds its holes, any other use or none leaves them not built; the same on its twin
   * where the board links its halves. One undo step. Rejects with the reason the Assign drop-down shows
   * (`linkedUseRefusal`). */
  assignMark: (side: LykillSide, id: string, use: LykillMarkUse | null) => Promise<void>;
  /** Names the pad `padId` (`<footprint>.p<n>`) of the open board's `side` half, and the same pad of the other half where
   * the board links its halves; `name` trimmed, empty takes the name off. One undo step. Throws with no board open or an
   * id that is no pad's. */
  setPadName: (side: LykillSide, padId: string, name: string) => void;
  /** Writes the name of the pad `padId` of `side`'s half on the same pad of the other half (none: takes it off there).
   * One undo step. Throws on a board of one body and on one that links its halves. */
  mirrorPadName: (side: LykillSide, padId: string) => void;
  /** Names the mark `njosn` of the active board's `side` half, and its twin where the board links its halves; `name`
   * trimmed, empty takes the file's name off (a mark the user made keeps its id for a name). One undo step. Throws with
   * no board open. */
  setMarkName: (side: LykillSide, njosn: string, name: string) => void;
}
