/**
 * craftPlacing.ts -- the placing's acts on the open craft that the one edit module (the Edit menu's cards, the edit bar,
 * the part picker) and the dev channel share: a part added on the chosen panel, the selected part placed on its panel's
 * plane or seated in a corner with a face primary, the set snapped onto the panels its faces point at
 * (`snapSelectedCraftParts`), each one undo step of the craft's history (all but the first nothing
 * with no part selected); what a part and a panel are called; and the choice a picked part writes. A switch the picker
 * adds stands on the chosen panel with its standard's own cap at 1u (`addCraftSwitch`), a plus adds copies of the set's
 * switches one pitch over and selects them (`addCraftSwitchCopies`), and Change Switch makes every
 * switch of the selection set the standard, socket, cap style and cap size picked (`pickCraftSwitches`); the Part Fit
 * card gives the set's parts their box clearance (`fitCraftParts`). The Cutter's holes the same way
 * (`craftHoleEdits.ts`): a hole added on the chosen panel at its centre and selected, the selected hole moved, stepped,
 * shaped or taken off, each one undo step.
 *
 * THE SELECTION SET AS THE KEYBOARD'S: a craft's set (`craftGroupOf` of `craftGroupIdsOf`) moves by the keyboard's
 * rules, never a craft copy of them: its parts read as the keyboard's member frames (`craftMemberFrameOf`), so the
 * Nudge Frame is the keyboard's one frame definition (`frameQuaternionOf`, `aimedShiftOf`), and its turn goes about
 * the keyboard's pivot (`pivotCentreOf`, the Group / Solo pill) through one writer (`withCraftSetMoved`) the steppers
 * and the gizmo share.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { ACTION_FAILURES, craftGroupIdsOf, useCraftStore, type CraftFailure } from '@/stores/craftStore';
import {
  craftPartOf, craftSetCentreOf, placeMovedBy, round2, withPartAdded, withPartCornered, withPartFit, withPartMovedToPanel, withPartPlaced,
  withPartReplaced, withPartsPlaced, withSwitchCopiesAdded, type CraftPartChoice, type CraftPartPlace, type CraftSwitchCopy,
} from './craftPartEdits';
import { craftSnapOf } from './craftSnap';
import type { CornerPick } from '@/components/viewport/PartPickerModal/partPicker.corner';
import {
  SMID_SWITCH_KIND, isSmidSwitch,
  type CraftHolePlace, type CraftHoleShape, type LykillSmid, type SmidBoxFace, type SmidCutterHole, type SmidPart,
  type SmidPartPlace, type SmidSwitchCap, type SmidSwitchPart,
} from '@/types/lykillSmid';
import type { NudgeFrame, SelectionMemberFrame, SelectionPivot } from '@/types/keyboardTypes.selectionSet';
import { pivotCentreOf } from '@/stores/keyboardStore/selectionActions/selectionActions.group';
import { aimedShiftOf } from '@/stores/keyboardStore/selectionActions/selectionActions.frames';
import { craftPartPlaceOf } from '@/components/viewport/CraftCanvas/craftPanel.corner';
import type { SwitchType } from '@/types/keyboardTypes';
import type { LykillKeyPart, LykillKeySocket } from '@/types/lykillBoard.keyPart';
import { defaultKeycapProfileOf } from '@/data/boardSwitchStandard';
import { isSwitchFamily } from '@/components/viewport/keyModels/keyModels.keyPart';
import { pickerPartOf } from '@/components/viewport/PartPickerModal/partPicker.parts';
import type { PickerPick } from '@/components/viewport/PartPickerModal/partPicker.selection';
import { wallPickerPartOf } from '@/components/viewport/PartPickerModal/partPicker.wallParts';
import { optionInSocket } from '@/data/wallParts';
import {
  craftHoleOf, withCraftHoleAdded, withCraftHolePlaced, withCraftHoleRemoved, withCraftHoleShaped,
} from './craftHoleEdits';
import type { LykillPartFit } from '@/types/lykillBoard.partSeat';
import type { WallPickerPart } from '@/components/viewport/PartPickerModal/partPicker.wallParts.types';

/** A new part `choice` on the chosen panel, unturned, nearest its centre clear of the other parts (a corner part seated in
 * its corner by the corner's rule), and selected; its id, or null with no file open. */
export function addCraftPart(choice: CraftPartChoice): string | null {
  const { open, chosenPanel, editFile, choosePanel } = useCraftStore.getState();
  if (!open?.file) return null;
  const added = withPartAdded(open.file, chosenPanel, choice);
  editFile(added.file);
  choosePanel(chosenPanel, added.id);
  return added.id;
}

/** The open file and the selected part in it with the face it stands on; null with no file or no part selected. */
function selectedInFile(): { file: LykillSmid; face: SmidBoxFace; part: SmidPart } | null {
  const { open, selectedPartId } = useCraftStore.getState();
  if (!open?.file || selectedPartId === null) return null;
  const held = craftPartOf(open.file, selectedPartId);
  return held === null ? null : { file: open.file, ...held };
}

/** The selected part at `place` on its panel (any of x, y and yaw). */
export function placeSelectedCraftPart(place: Partial<CraftPartPlace>): void {
  const held = selectedInFile();
  if (held === null) return;
  useCraftStore.getState().editFile(withPartPlaced(held.file, held.face, held.part.id, place));
}

/** The selected part seated in `pick.corner` (null: in no corner, where it stood) with `pick.face` flush in its panel; in
 * a corner, the face the corner's rule stands upright there. */
export function cornerSelectedCraftPart(pick: CornerPick): void {
  const held = selectedInFile();
  if (held === null) return;
  useCraftStore.getState().editFile(withPartCornered(held.file, held.face, held.part.id, { corner: pick.corner, primaryFace: pick.face }));
}

/**
 * SNAP TO SURFACE ON A CRAFT (`craftSnap.ts`): each part of the selection set moved onto the panel its face points at,
 * flush there at the point the ray from its face meets it, now that panel's part, in one edit, one undo step; the set is
 * then the parts that went to the panel the first of them went to. A part whose ray meets no panel stays, and the
 * collisions bar says why (`ACTION_FAILURES`, cleared by the next edit).
 */
export function snapSelectedCraftParts(): void {
  const store = useCraftStore.getState();
  const file = store.open?.file;
  if (!file) return;
  const refused: CraftFailure[] = [];
  const landed: Array<{ id: string; to: SmidBoxFace }> = [];
  let snapped = file;
  for (const { face, part } of craftGroupOf(file, craftGroupIdsOf(store))) {
    const snap = craftSnapOf(file, face, part);
    if ('refused' in snap) {
      refused.push({ partId: part.id, message: `Snap to Surface: ${craftPartNameOf(part)} (${part.id}) stays where it is: ${snap.refused}.` });
      continue;
    }
    snapped = withPartMovedToPanel(snapped, face, snap.to, part.id, snap.place);
    landed.push({ id: part.id, to: snap.to });
  }
  if (landed.length > 0) {
    store.editFile(snapped);
    const to = landed[0].to;
    store.chooseParts(to, landed.filter((l) => l.to === to).map((l) => l.id));
  }
  useCraftStore.getState().setFailures(ACTION_FAILURES, refused);
}

/** The face selector's choice a part `part` holds: null for a part whose mount has one face. */
export function cornerPickHeld(part: SmidPart): CornerPick | null {
  const picked = wallPickerPartOf(`${part.kind}:${part.type}`);
  if (picked?.option.mount?.secondFace === undefined) return null;
  return { corner: part.corner ?? null, face: part.primaryFace ?? 'end' };
}

/** The parts `ids` each given the box clearance `write` makes of its own (`write` of undefined: from the declared
 * numbers; a `write` returning undefined puts them back), in one edit, one undo step; an id the file does not hold is
 * left out. */
export function fitCraftParts(ids: readonly string[], write: (fit: LykillPartFit | undefined) => LykillPartFit | undefined): void {
  useCraftStore.getState().editOpenFile((file) => ids.reduce((f, id) => {
    const held = craftPartOf(f, id);
    return held === null ? f : withPartFit(f, held.face, id, write(held.part.fit));
  }, file));
}

/** One part of a craft's selection set: the face of the panel it stands in, the part, and where it stands there. */
export interface CraftGroupMember {
  face: SmidBoxFace;
  part: SmidPart;
  place: SmidPartPlace;
}

/** The parts `ids` of `file` where they stand, in order; an id the file does not hold is left out. */
export function craftGroupOf(file: LykillSmid, ids: readonly string[]): CraftGroupMember[] {
  return ids.flatMap((id) => {
    const held = craftPartOf(file, id);
    return held === null ? [] : [{ ...held, place: craftPartPlaceOf(file, held.face, held.part) }];
  });
}

const IDENTITY: [number, number, number, number] = [0, 0, 0, 1];

/**
 * A craft's part as the keyboard's member frame (`SelectionMemberFrame`), so the keyboard's one frame definition
 * (`frameQuaternionOf`, `aimedShiftOf`) reads it: its half the panel's turn in the scene (`panel`, the identity where
 * only the panel's own axes matter), no pose turn, so Board is the panel's axes, and its own rotation its yaw about the
 * panel's normal, so Part is the part's axes as it stands. A part seated in a corner takes its corner's way along the
 * panel's y, so its own axes are the panel's.
 */
export function craftMemberFrameOf(
  member: Pick<CraftGroupMember, 'part' | 'place'>, panel: [number, number, number, number] = IDENTITY,
): SelectionMemberFrame {
  const yaw = member.part.corner === undefined ? (member.place.yawDeg * Math.PI) / 180 : 0;
  return {
    id: member.part.id, kind: 'part', side: 'left', half: panel, poseTurn: IDENTITY,
    rotation: [0, 0, Math.sin(yaw / 2), Math.cos(yaw / 2)],
  };
}

/** The keyboard frame a craft acts in for the store's Nudge Frame: Part, else Board (the panel's axes; World reads as
 * the panel on a craft). */
export const craftNudgeFrameOf = (frame: NudgeFrame): NudgeFrame => (frame === 'part' ? 'part' : 'board');

/** A step `step` (mm, read in `frame`'s axes for `member`) as the shift along its panel's x and y (`aimedShiftOf`). */
export function craftShiftOf(member: Pick<CraftGroupMember, 'part' | 'place'>, frame: NudgeFrame, step: { x: number; y: number }): { x: number; y: number } {
  const [x, y] = aimedShiftOf(craftMemberFrameOf(member), frame, [step.x, step.y, 0]);
  return { x, y };
}

/**
 * THE SET'S MOVE: `file` with the selection set `set` (one panel's parts, each where it stood when the move began)
 * shifted by `shiftOf` of each and turned `turnDeg` about the panel's normal, in one edit; a corner part takes its y
 * alone. What the turn goes about is the keyboard's pivot rule (`pivotCentreOf`, the Group / Solo pill's
 * `selectionPivot`): Group the set's centre (`craftSetCentreOf`), Solo each part's own centre.
 */
export function withCraftSetMoved(
  file: LykillSmid, set: readonly CraftGroupMember[], shiftOf: (member: CraftGroupMember) => { x: number; y: number },
  turnDeg: number, pivot: SelectionPivot,
): LykillSmid {
  if (set.length === 0) return file;
  const centre = craftSetCentreOf(set.map((m) => m.place));
  const about = pivotCentreOf(pivot, [centre.x, centre.y, 0]);
  return withPartsPlaced(file, set[0].face, new Map(set.map((m) => [m.part.id, placeMovedBy(m.place, {
    pivot: about === null ? null : { x: about[0], y: about[1] }, turnDeg, shift: shiftOf(m),
  })])));
}

/** What the Edit menu's readout calls a craft's part: its catalog label (a switch's, its standard's card's), else its
 * `kind:type`. */
export function craftPartNameOf(part: SmidPart): string {
  const name = isSmidSwitch(part) ? pickerPartOf(part.type)?.name : wallPickerPartOf(`${part.kind}:${part.type}`)?.name;
  return name ?? `${part.kind}:${part.type}`;
}

/** A switch picked in the picker: its standard and the socket it sits in. */
export interface CraftSwitchPick {
  part: LykillKeyPart;
  socket: LykillKeySocket;
}

/** The standard `part` names; a part that is no switch standard (a rotary part) is refused. */
function switchTypeOf(part: LykillKeyPart): SwitchType {
  if (!isSwitchFamily(part)) throw new Error(`${part} is no switch standard: a craft's switch is one`);
  return part;
}

/** A new switch `pick` on the chosen panel (`addCraftPart`): its standard's own cap at 1u. */
export function addCraftSwitch(pick: CraftSwitchPick): string | null {
  const type = switchTypeOf(pick.part);
  const choice: CraftPartChoice & SmidSwitchCap = {
    kind: SMID_SWITCH_KIND, type, socket: pick.socket, keycapProfile: defaultKeycapProfileOf(type), unitWidth: 1, unitHeight: 1,
  };
  return addCraftPart(choice);
}

/** A plus's add: the new switches `copies` on panel `face` (`withSwitchCopiesAdded`), one undo step, and they become the
 * selection, as a keyboard's add selects what it made; their ids, none with no file open or nothing to add. */
export function addCraftSwitchCopies(face: SmidBoxFace, copies: readonly CraftSwitchCopy[]): string[] {
  const { open, editFile, chooseParts } = useCraftStore.getState();
  if (!open?.file || copies.length === 0) return [];
  const added = withSwitchCopiesAdded(open.file, face, copies);
  editFile(added.file);
  chooseParts(face, added.ids);
  return added.ids;
}

/** What switch `sw` becomes under the picker's `pick` (Change Switch): the standard and socket picked, the cap style
 * picked, the cap size picked; each field not picked stays its own, but a new standard with no style picked takes its
 * standard's own cap. */
export function craftSwitchChoiceOf(sw: SmidSwitchPart, pick: PickerPick): CraftPartChoice & SmidSwitchCap {
  const type = pick.part ? switchTypeOf(pick.part.part) : sw.type;
  const keycapProfile = pick.style ?? (type !== sw.type ? defaultKeycapProfileOf(type) : sw.keycapProfile);
  const size = pick.cap ?? sw;
  return {
    kind: SMID_SWITCH_KIND, type, socket: pick.part ? pick.part.socket : sw.socket, keycapProfile,
    unitWidth: size.unitWidth, unitHeight: size.unitHeight,
  };
}

/** The switches `ids` on panel `face` each made what `pick` sets of it (`craftSwitchChoiceOf`), where it stands, in one
 * edit, one undo step; an id that is no switch of the file is left out. */
export function pickCraftSwitches(face: SmidBoxFace, ids: readonly string[], pick: PickerPick): void {
  useCraftStore.getState().editOpenFile((file) => ids.reduce((f, id) => {
    const sw = craftPartOf(f, id)?.part;
    return sw === undefined || !isSmidSwitch(sw) ? f : withPartReplaced(f, face, id, craftSwitchChoiceOf(sw, pick));
  }, file));
}

/** What the picker calls a craft's panel. */
export const panelNameOf = (kind: 'panel' | 'box', face: SmidBoxFace): string => (kind === 'panel' ? 'the panel' : `the ${face} panel`);

/** The choice `part` picked in `socket` writes: the socket only where it is not the one the part is made for; and for a
 * part with a second face the face selector's `corner` pick, its corner where it names one and its primary face where it
 * is the second. */
export function choiceOf(part: WallPickerPart, socket: string | undefined, corner?: CornerPick): CraftPartChoice {
  const inSocket = optionInSocket(part.option, socket).socket;
  return {
    kind: part.kind, type: part.option.value, ...(inSocket !== undefined && inSocket !== part.option.socket ? { socket: inSocket } : {}),
    ...(corner?.corner ? { corner: corner.corner } : {}), ...(corner?.face === 'second' ? { primaryFace: 'second' as const } : {}),
  };
}

/** A new hole of the card's shape and size on the chosen panel at `at` (its centre by default), and selected; its id,
 * or null with no file open. */
export function addCraftHole(at?: CraftHolePlace): string | null {
  const { open, chosenPanel, holeDraft, editFile, chooseHole } = useCraftStore.getState();
  if (!open?.file) return null;
  const added = withCraftHoleAdded(open.file, chosenPanel, holeDraft, at && { x: round2(at.x), y: round2(at.y) });
  editFile(added.file);
  chooseHole(chosenPanel, added.id);
  return added.id;
}

/** The open file and the selected hole in it with the face it stands on; null with no file or no hole selected. */
function selectedCraftHole(): { file: LykillSmid; face: SmidBoxFace; hole: SmidCutterHole } | null {
  const { open, selectedHoleId } = useCraftStore.getState();
  if (!open?.file || selectedHoleId === null) return null;
  const held = craftHoleOf(open.file, selectedHoleId);
  return held === null ? null : { file: open.file, ...held };
}

/** The selected hole taken off its panel, and let go. */
export function deleteSelectedCraftHole(): void {
  const held = selectedCraftHole();
  if (held === null) return;
  const { editFile, chooseHole } = useCraftStore.getState();
  editFile(withCraftHoleRemoved(held.file, held.face, held.hole.id));
  chooseHole(held.face, null);
}

/** The selected hole at `place` on its panel. */
export function placeSelectedCraftHole(place: Partial<CraftHolePlace>): void {
  const held = selectedCraftHole();
  if (held === null) return;
  useCraftStore.getState().editFile(withCraftHolePlaced(held.file, held.face, held.hole.id, { ...(place.x !== undefined ? { x: round2(place.x) } : {}), ...(place.y !== undefined ? { y: round2(place.y) } : {}) }));
}

/** The selected hole stepped `dxMm` and `dyMm` along its panel's x and y. */
export function stepSelectedCraftHole(dxMm: number, dyMm: number): void {
  const held = selectedCraftHole();
  if (held === null || (dxMm === 0 && dyMm === 0)) return;
  placeSelectedCraftHole({ x: held.hole.x + dxMm, y: held.hole.y + dyMm });
}

/** The card's shape and size for the next hole set; with a hole selected, that hole given them too, one undo step. */
export function shapeCraftHole(shape: Partial<CraftHoleShape>): void {
  const { setHoleDraft, editFile } = useCraftStore.getState();
  setHoleDraft(shape);
  const held = selectedCraftHole();
  if (held !== null) editFile(withCraftHoleShaped(held.file, held.face, held.hole.id, shape));
}
