/**
 * THE ONE SELECTION: the keys and the parts selected together, in click order. Ctrl-click (Cmd-click on a Mac) adds
 * a key or a part to the selection or removes it; a plain click selects one. A selection holds one kind of
 * connection: free (keys, faceplate parts), parts on a wall, or PCB parts; Ctrl-click on a member of another kind
 * starts a new selection. The second member sets the frame to Board and the act to Group.
 *
 * Family-prefixed sidecar for `keyboardTypes.ts`; `KeyboardState` picks it up
 * through `extends`, as `BoardHalvesState` (`keyboardTypes.boardHalves.ts`) does.
 *
 * A member is a key by its id, a part by its instance id and half, or a mark or an item of a PCB's model by its id and
 * half (`SelectionMemberRef`, `PcbMemberRef`). `selectedKeyId` stays the primary key (the last key clicked), so every
 * single-key reader keeps working unchanged; `selectedZone` is the primary mark (the last mark of the set), so every
 * single-mark reader does too. A PCB selection is never held with a key or a part, and holds one half: a click, a
 * Ctrl-click and a box drag on the PCB write it (`selectionActions.pcb.ts`), and the key and part readers never see it. The set is valid only while
 * its last key is `selectedKeyId` (with no key selected, while it holds no key), so a writer that sets `selectedKeyId`
 * alone (a removal, an add, the health banner) collapses the selection to that one key without knowing about the set.
 * Read it through `selectionMembersOf`, `selectedKeySetOf` and `selectedPartsOf` (`selectionActions.group.ts`), never
 * directly. Session state: not saved (`projectStore.fields`), not in the undo snapshot.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { SelectedPart, SelectedZone } from './keyboardTypes.partSeat';
import type { KeyOverride } from './keyboardTypes.keyOverride';
import type { LykillSide } from './lykillBoard.side';

/** A mark of a PCB's model (`PcbZone`) or an item of it (a pad or a hole, `PcbItem`) as a member of the one selection:
 * a mark by its id, kind and half, an item by its id and half. */
export type PcbMemberRef =
  | { pcb: 'mark'; id: string; kind: SelectedZone['kind']; side: LykillSide }
  | { pcb: 'item'; id: string; side: LykillSide };

/** A member of the one selection as the store holds it: a key by its id, a part by its instance id and half, or a mark
 * or an item of a PCB's model. */
export type SelectionMemberRef = string | SelectedPart | PcbMemberRef;

/** What a member is: a key, a loaded board's thumb key (written as its thumb delta), or a part. */
type SelectionMemberKind = 'key' | 'thumb' | 'part';

/** A member of the one selection as the edits read it: its id (a key's, or a part's instance id), its kind, its half. */
export interface SelectionMember {
  id: string;
  kind: SelectionMemberKind;
  side: 'left' | 'right';
}

/** Where one shown key stands for a group turn: its position in the move frame and the rotation (x, y, z, w)
 * taking a vector in that frame into the key's own half frame. */
export interface SelectionGroupPose {
  keyId: string;
  position: [number, number, number];
  toHalf: [number, number, number, number];
}

/**
 * Where the shown keys of `keyIds` stand, from where poses are known (the viewport's shown key nodes: the store
 * holds no key poses), placed in one move frame -- the half frame of `anchorId` when it is drawn, else of the
 * first drawn key -- and their centre, the mean of their positions; null when none is drawn. Two or more keys
 * turn as one rigid group about that centre (`rotateSelection`, the gizmo).
 */
export type SelectionGroupPoses = (
  keyIds: readonly string[], anchorId: string | null,
) => { poses: SelectionGroupPose[]; centre: [number, number, number] } | null;

/**
 * Where one member stands for a frame-aware edit, as the three frames read it (`frameQuaternionOf`): its id, kind and
 * half; its rotation as shown in its own half frame (x, y, z, w); the half's rotation into the scene (the split angle
 * and the wedge tent, `HalfTransform.rotation`); and the turn about board Y the pose gave it, radians (`tentRad`).
 * A key: its rotation is the pose with its adjustment included, and `tentRad` is `poseTurnAboutYRad` (the
 * Ergonomics tent a curved key carries, the counter-turn of the half's tent for an upright key; 0 when it has none);
 * its adjustment sits inside that turn: shown = turn * own. A part: its rotation is its seat's turn as it stands
 * (`partMemberFrameOf`, from `standingPose`) and its `poseTurn` is the identity, so its Board is its half's own axes;
 * a part set in a welled half's faceplate takes the pose turn of the key its plane is read from (`partBoardTurnOf`).
 */
export interface SelectionMemberFrame {
  id: string;
  kind: SelectionMemberKind;
  side: 'left' | 'right';
  rotation: [number, number, number, number];
  half: [number, number, number, number];
  /** The hand's pose turn the key carries, the tent about board Y then the tilt about board X (an upright key its
   * counter-turn alone), as a quaternion; on a part the identity, or the key's under it in a welled faceplate. */
  poseTurn: [number, number, number, number];
}

/** The frames of the shown keys of `keyIds` (a key not drawn is left out): the viewport's, as the store holds no key
 * poses. A part's frame is the store's own (`partMemberFrameOf`, `mountToWall.standing.ts`). */
export type SelectionMemberFrames = (keyIds: readonly string[]) => SelectionMemberFrame[];

/**
 * The axes the nudge card's six steppers, the gizmo's handles and the hotkeys act in, one definition for all
 * (`frameQuaternionOf`): 'world' the desk, the cant of the halves and the tent taken out; 'board' the board as a
 * whole, the half's rotation with the member's pose turn about Y (the cant, the tent, the pose; Y follows the
 * columns, X the rows); 'part' each member's own axes as shown.
 */
export type NudgeFrame = 'world' | 'board' | 'part';

/**
 * The act of a move or a turn: 'group' moves the selection as one piece and turns it about its centre, 'each' (the
 * Solo pill) moves every member in its own axes and turns it about its own centre.
 */
export type SelectionPivot = 'group' | 'each';

/** The plane a Zero levels each member to: the desk ('world') or the board's own plane in its half ('board'). */
export type ZeroTarget = 'world' | 'board';

/** A stepper's frame and the shown key frames it reads (`translateSelection`, `rotateSelection`). */
export interface NudgeAim {
  frame: NudgeFrame;
  frames: SelectionMemberFrames;
}

export interface SelectionSetState {
  /** THE ONE SELECTION in click order: key ids and parts; its last key is `selectedKeyId`. */
  selectedMembers: SelectionMemberRef[];
  /** Ctrl-click: adds `keyId` to the selection or removes it. A key on a half outside the edit scope is refused. */
  toggleSelectedKey: (keyId: string) => void;
  /** Ctrl-click on a part: adds `part` to the selection or removes it. A part on a half outside the edit scope is refused. */
  toggleSelectedPart: (part: SelectedPart) => void;
  /** A plain click on an item of a PCB's model: the selection becomes that item alone. */
  selectPcbItem: (item: { id: string; side: LykillSide }) => void;
  /** Ctrl-click on a mark or an item of a PCB's model: adds it to the PCB selection or takes it out; a member of the
   * other half, or a selection of keys or parts, gives way to it alone. */
  togglePcbMember: (ref: PcbMemberRef) => void;
  /** The box drag over a PCB's model: the items `ids` of `side`'s half become the selection, or with `add` join the PCB
   * selection of that half; none, without `add`, clears it. */
  selectPcbItems: (side: LykillSide, ids: readonly string[], add: boolean) => void;
  /**
   * The part picker's pick: `part` (when given) and the cap size `cap` (when given) written on every selected key and,
   * under Both, on each one's twin; one undo step. A cap writes both axes, the one that does not grow at 1. With
   * `keys`, exactly those keys are written (the picker's board scope: every key holding the part tapped) and no twin is
   * added. `profile` (when given) is the cap style written as each of those keys' own (`KeyOverride.profile`).
   * `part` `'board'` clears each key's own part and socket back to the board's (`KeyOverride.part` `null`).
   */
  setSelectionKeyPart: (
    part: NonNullable<KeyOverride['part']> | 'board' | null, cap?: { unitWidth: number; unitHeight: number }, keys?: readonly string[],
    profile?: KeyOverride['profile'],
  ) => void;
  /** Reset Overrides on a selection: every selected key's override and thumb delta cleared, one undo step. */
  resetSelectedKeyOverrides: () => void;
  /** THE ONE FRAME STATE: the card's World / Board / Part selector, read by the card, the gizmo and the hotkeys;
   * default 'part'. A UI preference: not saved, not in undo. */
  nudgeFrame: NudgeFrame;
  /** Sets the frame alone: which up a turn is about and which axes a step reads. What turns about where is the
   * GROUP / SOLO pill (`selectionPivot`). */
  setNudgeFrame: (frame: NudgeFrame) => void;
  /** The act (the GROUP / SOLO pill), default 'each'. Session state: not saved, not in undo. */
  selectionPivot: SelectionPivot;
  /** The GROUP / SOLO pill: sets the act by hand; a frame pick or a selection's second member sets it again. */
  setSelectionPivot: (pivot: SelectionPivot) => void;
  /**
   * The edit tool under the pointer: a floating-bar button's name (`tool_translate`, `tool_rotate`,
   * ...) set by the bar and by the nudge card's twin rows, null when none. Drives the twins' outline and the bar's
   * flyout. Session state: not saved, not in undo.
   */
  hoveredEditTool: string | null;
  setHoveredEditTool: (tool: string | null) => void;
  /**
   * Zero to World / Zero to Board: each member of the selection (a group, a scope's keys, a cluster's keys, a part)
   * has its pitch and roll set so its up is the desk's (+Z after everything that turns it) or the board's own plane's
   * (Board's +Z); its yaw about its own up and its place kept. Each member on its own; mirrored under Both; one undo
   * step.
   */
  zeroSelection: (target: ZeroTarget, frames: SelectionMemberFrames) => void;
  /** Align in the app: each named key, and each part of `parts` (a faceplate part, named by its instance id in `shifts`),
   * moved by its own shift in its Board frame (mm; the half's plane with the pose's tent taken out, the half's plane
   * itself in the flat view), one undo step; the caller names the twins it aligned under Both. True when it wrote; a shift
   * that changes no record (held to nothing, or rounded away) writes no step. */
  shiftMembers: (shifts: Readonly<Record<string, [number, number, number]>>, parts: readonly SelectedPart[]) => boolean;
}
