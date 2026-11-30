/**
 * boardSave.file -- THE SAVE of a board file: the header's Save (the board shown, into its own file) and Save As (the
 * board shown, as a new layout board under another name; on a PCB board, its hand-wired copy). One function, one
 * request (`postBoardSave`); a PCB board's Save into its own file sends the same request with the PCB's marks on it
 * (`pcbMarksOf`: the mounting holes, the marks, the marks made, the pads named). The request carries the finger
 * assignment (the session's edit of the board's assignment, else the file's, whole or in part: the save never asks
 * whether it is complete), the welled layout (the board's seats and thumb shape), the active hand's set (everything
 * posed under the hand in use: its moves, neither places, parts' welled seats, Hand Pose moves and caches, stamped with
 * the hand; every other set the file has is kept by the build), the keys added and deleted, the file's keys Assign renamed
 * (`fileRenamesOf`: the file is written whole under the new ids), each key's own part, the board's parts, the pose
 * defaults and the board's case (a field the file leaves out written only where the user changed it, `boardSave.silent`), the keymap, the textures (the pieces off the default), the flat-only mark and the collisions bar's
 * accepted cautions as shown, and, with the picker's "Use switch spacing" checkbox on, the switch change's bake
 * (`partPicker.rescale.ts`). A save that cannot be written names why in the collisions bar (`saveRefusal.ts`), the one
 * failure channel, and writes nothing; a save that writes an assignment the well cannot be posed from names that in the
 * bar too (`boardSave.wellWarning.ts`) and writes it all the same. The same request built and written nowhere is the
 * board file an export carries (`buildShownBoardFile`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { loadBoard, isPcbTierBoard } from '@/data/boardLoader';
import { halvesOfBoard, halvesRefusalOf } from '@/data/boardHalves';
import type { BoardHalves } from '@/types/keyboardTypes.boardHalves';
import type { LykillBoard, LykillSwitch } from '@/types/lykillBoard';
import { deletedSwitchesOf } from '@/types/lykillBoard.deleted';
import { useBoardStore } from '@/stores/boardStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { partsOfStore, seedFromBoardAdjustments } from '@/stores/keyboardStore/selectionActions/selectionActions.boardAdjustments';
import { caseBlockToSave, poseDefaultsToSave } from './boardSave.silent';
import { shownKeymapOf } from '@/stores/keyboardStore/keyboardStore.keymapShown';
import { clearSavedKeymapEdit } from '@/stores/keyboardStore/keyboardStore.keymapShown.access';
import { texturesToSave } from '@/stores/keyboardStore/keyboardStore.textures';
import { bakeSwitchChange } from '@/components/viewport/PartPickerModal/partPicker.rescale';
import { publishSaveRefusal, publishSaveWarning } from '@/components/viewport/validation/saveRefusal';
import { shownAcceptedCautions } from '@/components/viewport/validation/acceptedCautions.store';
import {
  type BoardSaveRequest, buildBoardFile, type PcbMarksRequest, postBoardSave, type SaveOutcome,
  thumbShapesForSave, welledToSave,
} from './boardSave.request';
import type { BuiltBoard } from './boardSave.build';
import { clearSavedAssignmentEdit, workToSave } from './boardSave.work';
import { clearFileRenames, fileRenamesOf } from '@/stores/assignStore.renames';
import { workToAssignment } from '../edit/EditAssign.work';
import { wellWarningLines } from './boardSave.wellWarning';
import { announceBoardSaved } from './boardSave.seam';
import { addedFingerKeyMoves, movesWithAddedKeys } from './boardSave.riderMoves';
import { handStampOf, posedWelled, stampedMovesOf } from './boardSave.stamp';
import { neitherPlacesToSave } from './boardSave.neither';
// The load's re-solve of the saved moves registers itself with the store's board open.
import './boardSave.stampHold';
import { boardHeightsToSave } from '@/stores/keyboardStore/keyboardStore.boardHeight';
import {
  boardWithWorkingSet, type BoardWorkingSet, clearSavedHoleMarks, clearSavedMarkEdit, clearSavedMarkNames, clearSavedWorkingSet, holeMarksToSave,
  markNamesToSave, partRecordsToSave, pickedPartsToSave, storeWorkingSetOf,
} from './boardSave.workingSet';
import { handSetPartSeatsToSave } from './boardSave.partSeats';
import { activeHandSetOf } from '@/stores/keyboardStore/keyboardStore.handSetCopies';
import { promoteBoard } from './boardSave.promote';
import { placedKeyIds, placedSwitch, withKeyPlaces } from '@/stores/keyboardStore/selectionActions/selectionActions.keyPlaces';
import type { LykillPlacements } from '@/types/lykillBoard.welledLayout';
import type { LykillKeyAdjustment, LykillNeitherPlace } from '@/types/lykillBoard';
import type { LykillHandSet } from '@/types/lykillBoard.handSets';
import type { ThumbBoardAdjustments } from '@/types/keyboardTypes.thumbDeltas';

/** The file holds the board's part seats now (the flat seats, and the active hand's welled seats in its set): the
 * project's entries for them go. The project keeps one welled copy, the hand in use's, so the whole entry goes. */
function clearSavedPartSeats(boardId: string): void {
  const rest = { ...useKeyboardStore.getState().partSeatsByBoard };
  delete rest[boardId];
  useKeyboardStore.setState({ partSeatsByBoard: rest });
}

/** The finger moves `moves` with the keys `ids` taken out (a neither key's move is in its place, or nowhere). */
function withoutKeyMoves(moves: Record<string, LykillKeyAdjustment>, ids: readonly string[]): Record<string, LykillKeyAdjustment> {
  if (!ids.some((id) => id in moves)) return moves;
  return Object.fromEntries(Object.entries(moves).filter(([id]) => !ids.includes(id)));
}

/** True when a hand's thumb moves hold anything: a move, or a cluster tilt of its own. */
const thumbHoldsAny = (thumb: ThumbBoardAdjustments): boolean =>
  Object.keys(thumb.switches).length > 0 || Object.keys(thumb.clusterBySide).length > 0 || thumb.clusterTiltDeg !== undefined;

/** A save that wrote nothing: the lines go to the collisions bar for the board, and the outcome says the first. */
function refused(boardId: string, lines: readonly string[]): SaveOutcome {
  publishSaveRefusal({ boardId, lines });
  publishSaveWarning(null);
  return { ok: false, reason: lines[0] };
}

/**
 * THE SAVE (the header's Save and Save As, and the dev API's `saveWelled`): the loaded board as shown, written through
 * `postBoardSave` into the board's own file. A deleted key keeps its definition in the file: it stays in its switches
 * marked `removed`, in its group, with its seat, moves, part and keymap binding, so the file's plate leaves its spot
 * empty and no key takes another name. An added key the assignment does not name joins its hand's Neither. Once saved, the board is read again from its file, so every
 * reader sees what was written, and the adds, the deletes, the assignment edit and each saved key's own fields and
 * moves it now holds leave the project: the store's moves are the file's, so the board shows as it did and a project
 * saved after records nothing of it again by key id.
 *
 * A Save on a PCB board writes all of that into the PCB board's own file, with the PCB's marks on it (`pcbMarksOf`); the
 * board is read again from it, and the part seats and hole decisions the file holds now leave the project.
 *
 * With `asId`, SAVE AS, which is THE PROMOTE (`boardSave.promote.ts`): the cluster as shown becomes the board's own
 * cluster for every hand (its orientation folded into the thumb shape; every other set kept, its hand placing the new
 * cluster by its own pose), checked in place by the pose under the active hand, or refused by name with nothing written. Under the board's own id it rewrites the
 * original (the dialog asks first), and the board is read again as after a Save. Under another id it is a NEW layout
 * board of the source's category, or over the layout board of that name; on a PCB board that is its hand-wired copy: a
 * layout board of its own, its switches as the PCB file has them, no link to the PCB and none of its import files. The
 * source board, its file and the working set are left as they are. The new board is listed by the time the outcome is
 * returned (the save's reply carries its list record, `postBoardSave`). A Save never bakes.
 *
 * A key moved or spun on the flat level is saved as its switch's own `x`, `y` and `rotationDeg` (and its welled seat's,
 * `withKeyPlaces`); a key moved on the welled level is the active hand's set's own (its six move fields in
 * `adjustments`), and a key moved by the Hand Pose on the flat engine is the set's `handPoseMoves` (its `handMove` over
 * the file's); in both the switch stays where it was. A neither key is written as its place on its hand's anchor, as it
 * stands (the set's `neitherPlaces`, `boardSave.neither.ts`), its move in the place and none in the adjustments.
 *
 * `flatOnly` is the Flat only mark the file is written with (the save dialogs' checkbox: set, or taken off); left out,
 * the board's own mark as the store holds it is written as it stands.
 *
 * `halves` is the Save As choice of the halves the new board has (left, both or right; used only with `asId`): the plan
 * sends it when it differs from the halves the file has (`halvesOfBoard`), and the build writes the board in them
 * (`boardOfHalves`: one half kept, or both from the one half mirrored). Left out, the new board has the halves the file has.
 * What a kept half leaves of the other half's (its marks, case edits, PCB records, stored height, parts) and what a mirror
 * does not make is named in the outcome's `notCarried`, which the Save As toast reads after "Not carried:"; a choice
 * the file cannot take (Both on a PCB board file of one half, which has no model of the other half) is refused by name at
 * the plan, before anything is sent.
 */
export async function saveBoardFile(asId?: string, flatOnly?: boolean, halves?: BoardHalves): Promise<SaveOutcome> {
  const { activeBoard: board, activeBoardId } = useBoardStore.getState();
  if (!board || board.id !== activeBoardId) return { ok: false, reason: 'Save is off: no board is loaded.' };
  const copy = asId !== undefined && asId !== board.id;
  const plan = layoutSaveOf(board, copy ? asId : board.id, flatOnly, copy ? halves : undefined, true, asId !== undefined);
  if ('refusal' in plan) return refused(board.id, [plan.refusal]);
  const outcome = await postBoardSave(plan.request);
  if (!outcome.ok) return refused(board.id, [outcome.reason]);
  publishSaveWarning({ boardId: board.id, lines: wellWarningLines(board, workToAssignment(plan.request.work), plan.request.flatOnly) });
  if (copy) {
    publishSaveRefusal(null);
    return outcome;
  }
  return readAgainAfterSave(board, plan.ws, outcome, plan.savedKeyIds);
}

/** A layout board's save read from the store: the request, the working set it carries and the keys whose own fields
 * it writes. */
interface LayoutSave {
  request: BoardSaveRequest;
  ws: BoardWorkingSet;
  savedKeyIds: string[];
}

/**
 * `board` with the switches it carries as deleted (`deletedSwitchesOf`) back in `switches`, in the order of `file`'s
 * switches (the keys it does not hold after them): every key the file defines, written in the order it has them.
 */
function withDeletedIn(board: LykillBoard, file: LykillBoard): LykillBoard {
  const deleted = deletedSwitchesOf(board);
  if (deleted.length === 0) return board;
  const order = new Map(file.switches.map((sw, i) => [sw.id, i]));
  const at = (sw: LykillSwitch): number => order.get(sw.id) ?? file.switches.length;
  return { ...board, switches: [...board.switches, ...deleted].sort((a, b) => at(a) - at(b)) };
}

/**
 * The save of the loaded layout `board` under `name` (its own id, or another for Save As) as the store holds it (see
 * `saveBoardFile`), or why it cannot be read. A deleted key keeps its definition: its group, its seat, its moves, its
 * part and its keymap binding are written as any key's, and the build marks it `removed`. With `stamped` each move is
 * stamped with its default (`stampedMovesOf`) and each part seat written on its half's anchor and stamped with it
 * (`partRecordsToSave`, `handSetPartSeatsToSave`): a Save and an export; the unsaved reader reads the moves and the
 * seats alone. The set always carries its hand's stamp (`handStampOf`). With `promote` (Save As) the bake is laid on.
 */
function layoutSaveOf(
  board: LykillBoard, name: string, flatOnly: boolean | undefined, halves: BoardHalves | undefined, stamped: boolean, promote = false,
): LayoutSave | { refusal: string } {
  // The halves chosen must be ones the file offers; a choice that is the halves it has changes nothing.
  const why = halves === undefined ? null : halvesRefusalOf(board, halves);
  if (halves !== undefined && why !== null) {
    return { refusal: `${board.name} cannot be saved as ${halves === 'both' ? 'both halves' : `the ${halves} half`}: ${why}; nothing was written.` };
  }
  const k = useKeyboardStore.getState();
  const ws = storeWorkingSetOf(board);
  // The board as shown, the adds in and the deletes carried beside.
  const shown = boardWithWorkingSet(board, ws);
  const work = workToSave(board, shown, ws);
  // The keys as shown: a key's shift and spin are its switch's own `x`, `y` and `rotationDeg`, in the switch and its seat.
  const placedIds = placedKeyIds(k.keyOverrides);
  const turned = withKeyPlaces(shown, k.keyOverrides);
  // Every key the file defines, the deleted ones too: their moves and parts are written as they stand.
  const defined = withDeletedIn(turned, board);
  const stored = k.boardThumbShapes[board.id] ?? board.welled?.thumbShape;
  const shapes = stored && Object.keys(stored).length > 0 ? stored : undefined;
  const bake = bakeSwitchChange(turned, work, shapes);
  // An added finger key rides its column's saved move until it is saved: the save writes where it stands as its own.
  const riders = addedFingerKeyMoves(k, board);
  if (riders.unread.length > 0) {
    return { refusal: `The welled pose did not give ${riders.unread.join(', ')} before its moves; its saved move cannot be read, and ${__LYKILL_SITE__ ? 'nothing was exported' : 'nothing was written'}.` };
  }
  // Each neither key of the assignment written stands on its hand's anchor at its place as shown; its move is in the
  // place, so every neither key leaves the welled adjustments (the loader refuses a neither key's welled move).
  const neitherIds = new Set(Object.values(workToAssignment(work).hands).flatMap((h) => h?.neither ?? []));
  const neitherPlaces = neitherPlacesToSave(k, board, neitherIds, stamped, posedWelled);
  // The active hand's set as the store holds it (`activeHandSetOf`): what the Save writes into that hand's set.
  const active = activeHandSetOf(movesWithAddedKeys(k, riders.moves), defined);
  const keyOverrides = withoutKeyMoves(active.moves.adjustments?.keyOverrides ?? {}, [...neitherIds]);
  const handPoseMoves = active.handPoseMoves ?? {};
  // A Save stamps each move with the default it was laid on, as the board is shown under the active hand; the unsaved
  // reader's request carries the moves alone (the stamps are the pose's, not an edit).
  const stamps = stamped
    ? stampedMovesOf(k, board, { keyOverrides, handPoseMoves, thumb: active.moves.thumb }, active.resolved.deltas?.value)
    : null;
  let thumbShape = thumbShapesForSave(board, work, bake ? bake.thumbShapes : shapes);
  // The parts' welled seats under the active hand, each on its half's anchor and stamped with it by a Save.
  const partSeats = handSetPartSeatsToSave(board, stamped);
  const set: LykillHandSet = {
    stamp: handStampOf(k),
    ...(Object.keys(keyOverrides).length > 0 ? { adjustments: { keyOverrides: stamps ? stamps.keyOverrides : keyOverrides } } : {}),
    ...(thumbHoldsAny(active.moves.thumb) ? { thumb: stamps ? stamps.thumb : active.moves.thumb } : {}),
    // Stamped by a Save; the unsaved reader's request, never written, reads the places alone.
    ...(Object.keys(neitherPlaces).length > 0 ? { neitherPlaces: neitherPlaces as Record<string, LykillNeitherPlace> } : {}),
    ...(partSeats && Object.keys(partSeats).length > 0 ? { partSeats } : {}),
    ...(Object.keys(handPoseMoves).length > 0 ? { handPoseMoves: stamps ? stamps.handPoseMoves : handPoseMoves } : {}),
    ...(active.boardHeight ? { boardHeight: active.boardHeight } : {}),
    ...(active.height ? { height: active.height } : {}),
  };
  // SAVE AS IS THE PROMOTE (`boardSave.promote.ts`): the cluster as shown becomes the board's own; every other set is
  // kept as it is on disk, its hand placing the new cluster by its own pose. A Save never bakes.
  if (promote && thumbShape && posedWelled(k, board)) {
    if (bake) {
      return { refusal: __LYKILL_SITE__
        ? `${board.name} was not exported as the promote: the picker's switch spacing moves the thumb keys as it bakes; undo that switch change, then export the board file again; nothing was exported.`
        : `${board.name} was not saved as the promote: the picker's switch spacing moves the thumb keys as it bakes; Save the spacing first, then Save As; nothing was written.` };
    }
    const hands = workToAssignment(work).hands;
    const promoted = promoteBoard(k, board, {
      shapes: thumbShape, activeId: active.setId, activeThumb: active.moves.thumb,
      rowsBySide: { left: hands.left?.thumbRows, right: hands.right?.thumbRows },
    });
    if ('refusal' in promoted) return { refusal: promoted.refusal };
    thumbShape = promoted.shapes;
    set.thumb = promoted.activeThumb;
  }
  const welled = welledToSave(bake ? bake.seats : turned.welled?.seats, thumbShape);
  const heights = boardHeightsToSave(k, board.id);
  const holdsAny = Object.keys(set).some((field) => field !== 'stamp');
  const caseBlock = caseBlockToSave(k, board);
  const placed = placementsOfKeys(turned, placedIds, ws);
  const folded = Object.keys(placed).length > 0 ? { placements: placed } : {};
  const request: BoardSaveRequest = {
    boardId: board.id,
    // The board's id as the name: the file saves into itself (a display name would save a copy).
    name,
    work,
    welled,
    // The active hand's set, under its id; a hand that holds nothing has none.
    handSet: holdsAny ? { id: active.setId, set } : { id: active.setId },
    // The flat engine's board height, in its own section; none takes the file's section out.
    flat: heights.flat ? { boardHeight: heights.flat } : {},
    added: ws.added.map((sw) => placedSwitch(sw, k.keyOverrides[sw.id])),
    removed: ws.removed,
    // The file's keys Assign renamed: the build renames them in the file before it reads the rest against it.
    renamed: Object.fromEntries(fileRenamesOf(board.id)),
    // The board's parts, each with its flat seat (the board's, hand-free).
    boardParts: partRecordsToSave(board, stamped),
    // The board opens as it was saved: its own pose knobs as shown (tent, tilt, rise mode, gaps) and the keymap shown;
    // the default flag the file's on a Save, the hand in use on a Save As. A knob the file leaves out stays out unless
    // the user changed it (`boardSave.silent`).
    poseDefaults: poseDefaultsToSave(k, board, promote),
    // The board's case as the store holds it: every knob the file's block carries, and each it leaves out that the user changed.
    ...(caseBlock ? { caseBlock } : {}),
    keymap: shownKeymapOf(k.keymapEditsByBoard, board),
    // The textures as they stand, the pieces off the default alone; none off the default takes the file's block out.
    textures: texturesToSave(k),
    flatOnly: flatOnly ?? board.flatOnly === true,
    parts: partsOfStore(k, defined),
    pickedParts: pickedPartsToSave(),
    // A PCB board saved into its own file also writes its marks.
    ...(isPcbTierBoard(board.id) && name === board.id ? { pcb: pcbMarksOf(board) } : {}),
    ...(halves !== undefined && halves !== halvesOfBoard(board) ? { halves } : {}),
    // The bar's cautions the user accepted, as the session holds them.
    acceptedCautions: [...shownAcceptedCautions()],
    ...(bake ? { placements: bake.placements, switchCompatibility: bake.switchCompatibility } : folded),
  };
  return { request, ws, savedKeyIds: defined.switches.map((sw) => sw.id) };
}

/**
 * THE BUILD OF THE BOARD FILE an export carries: the file the header's Save would write of the loaded board as shown,
 * built in the page by the Save's own build from the same request (`buildBoardFile`) and written nowhere. The board
 * file on disk is only ever written by a Save. A PCB board's carries its marks; a refusal is answered.
 *
 * With `handWiredId` on a PCB board: its hand-wired copy under that id instead, built as Save As builds it (the same
 * request, the promote laid on), the PCB board's own file left as it is.
 */
export async function buildShownBoardFile(handWiredId?: string): Promise<BuiltBoard> {
  const { activeBoard: board, activeBoardId } = useBoardStore.getState();
  if (handWiredId !== undefined && board && board.id === activeBoardId && isPcbTierBoard(board.id) && handWiredId !== board.id) {
    const copy = layoutSaveOf(board, handWiredId, undefined, undefined, true, true);
    return 'refusal' in copy ? { ok: false, reason: copy.refusal } : buildBoardFile(copy.request);
  }
  const plan = shownSaveRequest(true);
  if (plan === null) return { ok: false, reason: 'No board is loaded.' };
  if ('refusal' in plan) return { ok: false, reason: plan.refusal };
  return buildBoardFile(plan.request);
}

/**
 * The request a Save of the loaded board into its own file would send now, built as the Save builds it, or why it
 * cannot be read; null while no board is loaded. The one request builder: the unsaved reader (`boardSave.unsaved`)
 * compares what it returns, so the request is the list of what a board's file takes. `stamped`: the moves stamped as a
 * Save stamps them (the export's build); the reader reads them unstamped.
 */
export function shownSaveRequest(stamped = false): { request: BoardSaveRequest } | { refusal: string } | null {
  const { activeBoard: board, activeBoardId } = useBoardStore.getState();
  if (!board || board.id !== activeBoardId) return null;
  const plan = layoutSaveOf(board, board.id, undefined, undefined, stamped);
  return 'refusal' in plan ? plan : { request: plan.request };
}

/** The placements a save writes for the file keys with a place of their own (the added keys carry their own record): each key's place and rotation as shown. */
function placementsOfKeys(turned: LykillBoard, placedIds: readonly string[], ws: BoardWorkingSet): LykillPlacements {
  const added = new Set(ws.added.map((sw) => sw.id));
  const placed = new Set(placedIds);
  return Object.fromEntries(turned.switches.filter((sw) => placed.has(sw.id) && !added.has(sw.id)).map((sw) => [sw.id, { x: sw.x, y: sw.y, rotationDeg: sw.rotationDeg }]));
}

/**
 * The file holds the saved keys' own fields now (`ids`: their moves, places, parts and cap sizes): the project's
 * overrides of them go, and the store's welled moves are the file's (`seedFromBoardAdjustments`: its curved
 * adjustments and thumb moves, no thumb delta over them; its thumb shape, which a Save As rewrites as the promote), so
 * the board shows as it did and nothing the file holds is recorded in the project again, keyed by id, to be laid on
 * twice when the project is loaded.
 */
function clearSavedKeyFields(fresh: LykillBoard, ids: readonly string[]): void {
  if (ids.length === 0) return;
  const k = useKeyboardStore.getState();
  const keyOverrides = { ...k.keyOverrides };
  for (const id of ids) delete keyOverrides[id];
  const boardThumbShapes = { ...k.boardThumbShapes };
  if (fresh.welled?.thumbShape) boardThumbShapes[fresh.id] = JSON.parse(JSON.stringify(fresh.welled.thumbShape)) as typeof boardThumbShapes[string];
  else delete boardThumbShapes[fresh.id];
  useKeyboardStore.setState({ keyOverrides, boardThumbShapes, ...seedFromBoardAdjustments(k, fresh) });
}

/**
 * The board read again from its file once a save wrote it, so every reader sees what was written, and what the file
 * holds now (the working set's adds and deletes, the keys' own fields and moves of `savedKeyIds`, the part seats and the
 * hole decisions) leaves the project: a deleted key is no switch of the file any more, so there is nothing left to
 * restore. The save is an undo boundary: the undo and redo stacks are cleared with it. The outcome is returned once
 * that is done; a file that cannot be read again is the bar's line.
 */
async function readAgainAfterSave(board: LykillBoard, ws: BoardWorkingSet, outcome: SaveOutcome, savedKeyIds: readonly string[] = []): Promise<SaveOutcome> {
  let fresh: LykillBoard;
  try {
    fresh = await loadBoard(board.id, { fresh: true });
    useBoardStore.setState((s) => ({
      boards: { ...s.boards, [board.id]: fresh },
      activeBoard: s.activeBoard?.id === board.id ? fresh : s.activeBoard,
    }));
  } catch (err) {
    return refused(board.id, [`${board.name} was saved but could not be read again: ${err instanceof Error ? err.message : String(err)}`]);
  }
  clearSavedWorkingSet(board.id, ws);
  clearFileRenames(board.id);
  clearSavedKeyFields(fresh, savedKeyIds);
  clearSavedAssignmentEdit(board.id);
  clearSavedKeymapEdit(board.id);
  clearSavedPartSeats(board.id);
  clearSavedHoleMarks(board.id);
  clearSavedMarkNames(board.id);
  clearSavedMarkEdit(board.id);
  // A save is an undo boundary: what the file holds now is the base, so no undo steps back past it to double a move
  // the file already carries; the stacks start again from here, as a board switch starts them.
  useKeyboardStore.setState({ past: [], future: [] });
  publishSaveRefusal(null);
  // The store holds what the file holds: the board is even with it, the reader's new baseline.
  announceBoardSaved(board.id);
  return outcome;
}

/**
 * The marks a Save of the loaded PCB `board` under its own id sends over a layout board's save: the mounting holes set
 * not built or built, the uses assigned, the marks made and the pads named (the open file's, edited in memory) and the
 * names given the marks.
 */
function pcbMarksOf(board: LykillBoard): PcbMarksRequest {
  return {
    holes: holeMarksToSave(board.id),
    names: markNamesToSave(board.id),
    marks: board.marks ?? [],
    userMarks: board.userMarks ?? [],
    padNames: board.padNames ?? [],
  };
}
