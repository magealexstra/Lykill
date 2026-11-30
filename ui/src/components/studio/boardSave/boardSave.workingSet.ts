/**
 * The project's working set for a board: what the keyboard store holds over a board file, and the parts a save writes.
 *
 * The WORKING SET is the switches the user added (`offPcbSwitchesByBoard`) and the switches the user deleted, the
 * file's and the added ones (`removedNativeSwitchIdsByBoard`). Read against the board it belongs to, an add whose id the
 * file already has is the file's (a save wrote it), so it does not count. A save writes the adds into the file and
 * marks the deleted keys `removed` there, their definitions kept; once the file holds that, the adds leave the set and
 * the deleted marks stay, the file's own.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillPartRecord, LykillSwitch } from '@/types/lykillBoard';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { withOffPcbSwitches } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { forgetMarkEdit } from '@/stores/keyboardStore/keyboardStore.markNames';
import type { LykillSide } from '@/types/lykillBoard.side';
import { anchorStampsOf, partSeatsAsShown, seatsStamped } from './boardSave.partSeats';

/** The working set of `board` from the store's two lists: the adds the file does not have, the deletes of keys it or
 * the adds have. */
function workingSetOf(
  board: LykillBoard, added: readonly LykillSwitch[] | undefined, removed: readonly string[] | undefined,
): BoardWorkingSet {
  const adds = (added ?? []).filter((sw) => !board.switches.some((own) => own.id === sw.id));
  const held = new Set([...board.switches, ...adds].map((sw) => sw.id));
  const deletes = (removed ?? []).filter((id) => held.has(id));
  return adds.length === 0 && deletes.length === 0 ? NO_WORKING_SET : { added: adds, removed: deletes };
}

/** The working set of `board` as the keyboard store holds it now. */
export function storeWorkingSetOf(board: LykillBoard): BoardWorkingSet {
  const k = useKeyboardStore.getState();
  return workingSetOf(board, k.offPcbSwitchesByBoard[board.id], k.removedNativeSwitchIdsByBoard[board.id]);
}

/** Does the working set hold an added key or a deleted file key? */
const hasWorkingSet = (ws: BoardWorkingSet): boolean => ws.added.length > 0 || ws.removed.length > 0;

/** The board as shown: its file's switches plus the added, minus the deleted (`withOffPcbSwitches`, the one merge). */
export const boardWithWorkingSet = (board: LykillBoard, ws: BoardWorkingSet): LykillBoard =>
  hasWorkingSet(ws) ? withOffPcbSwitches(board, ws.added, ws.removed) : board;

/** `record` without `boardId` when `list` is empty, else with it. */
function withBoardEntry<T>(record: Record<string, T[]> | undefined, boardId: string, list: T[]): Record<string, T[]> {
  const rest = { ...(record ?? {}) };
  if (list.length > 0) rest[boardId] = list;
  else delete rest[boardId];
  return rest;
}

/**
 * The file holds `saved` now: its adds leave the store's working set for `boardId` (they are the file's switches). The
 * deleted marks stay: the file marks those keys `removed`, which a later open reads back as these same marks
 * (`withFileRemovedMarks`). Anything added since the save was sent stays.
 */
export function clearSavedWorkingSet(boardId: string, saved: BoardWorkingSet): void {
  if (saved.added.length === 0) return;
  const k = useKeyboardStore.getState();
  const addedIds = new Set(saved.added.map((sw) => sw.id));
  k.updateParams({
    offPcbSwitchesByBoard: withBoardEntry(k.offPcbSwitchesByBoard, boardId,
      (k.offPcbSwitchesByBoard[boardId] ?? []).filter((sw) => !addedIds.has(sw.id))),
  });
}

/**
 * The board's parts a save of `board` writes: one record per instance of the store's list, in its order, each with its
 * FLAT seat, the board's (`partSeatsAsShown`: the project's seats over the file's, a part on Left or Right with that
 * half's seat alone); a part with no flat seat is written with none (the flat engine lands it at its landing point).
 * Its welled seat is the active hand's and goes into that hand's set (`handSetPartSeatsToSave`), never here. With
 * `stamped` (a Save and an export) each seat is stamped with its half's own origin (`seatsStamped`); the unsaved reader
 * reads the seats as they are.
 */
export function partRecordsToSave(board: LykillBoard, stamped: boolean): LykillPartRecord[] {
  const k = useKeyboardStore.getState();
  const origin = anchorStampsOf(k, board, 'flat');
  return k.parts.map((part): LykillPartRecord => {
    const flat = partSeatsAsShown(k, board, part, 'flat');
    if (!flat) return { ...part };
    return { ...part, seat: { flat: stamped ? seatsStamped(flat, part, board, origin) : flat } };
  });
}

/** The encoder the project holds for a PCB board's encoder records when the user chose it themself, with its halves;
 * one the app holds on its own is left out, so a save writes no default. */
export function pickedPartsToSave(): PickedPartTypes {
  const k = useKeyboardStore.getState();
  return k.encoderPicked ? { encoderType: k.encoderType, encoderHalves: k.encoderPlacement.halves ?? 'both' } : {};
}

/** The switches the user added (full switch records) and the ids of the file's own switches the user deleted. */
export interface BoardWorkingSet {
  added: LykillSwitch[];
  removed: string[];
}

/** An empty working set. */
const NO_WORKING_SET: BoardWorkingSet = { added: [], removed: [] };

/** The encoder the user chose themself for a PCB board's encoder records, as the save carries it: the rotary part (or
 * `none`) and the halves it goes to; left out when the app holds it on its own. */
export type PickedPartTypes = {
  encoderType?: string;
  encoderHalves?: 'left' | 'both' | 'right';
};

/** A hole of the PCB named by its half and its njosn id. */
interface SavedHoleRef {
  side: LykillSide;
  njosn: string;
}

/**
 * What the user decided of a PCB board's mounting holes over its file: the listed holes set not built (the save takes
 * them out of the file's list) and the holes the file does not list that were set built (the save adds each, as
 * the njosn gives it, as the user's).
 */
export interface SavedHoles {
  unbuilt: SavedHoleRef[];
  added: SavedHoleRef[];
}

/** The holes of the PCB board `boardId` that the project set not built or built over the file, as a save names them. */
export function holeMarksToSave(boardId: string): SavedHoles {
  const k = useKeyboardStore.getState();
  const halves = (ids: Partial<Record<LykillSide, unknown>> | undefined): LykillSide[] => (Object.keys(ids ?? {}) as LykillSide[]);
  const unbuilt = k.unbuiltHolesByBoard[boardId];
  const added = k.addedHolesByBoard[boardId];
  return {
    unbuilt: halves(unbuilt).flatMap((side) => (unbuilt?.[side] ?? []).map((njosn) => ({ side, njosn }))),
    added: halves(added).flatMap((side) => (added?.[side] ?? []).map(({ njosn }) => ({ side, njosn }))),
  };
}

/** A mark's name as a save sends it: the half, the mark's njosn id and the name; empty takes the file's name off. */
export interface SavedMarkName {
  side: LykillSide;
  njosn: string;
  name: string;
}

/** The names the project gave the marks of the PCB board `boardId` over its file, as a save sends them. */
export function markNamesToSave(boardId: string): SavedMarkName[] {
  const board = useKeyboardStore.getState().markNamesByBoard[boardId] ?? {};
  return (Object.keys(board) as LykillSide[]).flatMap((side) => Object.entries(board[side] ?? {}).map(([njosn, name]) => ({ side, njosn, name })));
}

/** The file holds the board's hole decisions now (a hole set not built is out of its list, a hole added is in it): the project's entries for them go. */
export function clearSavedHoleMarks(boardId: string): void {
  const k = useKeyboardStore.getState();
  const { [boardId]: unbuilt, ...restUnbuilt } = k.unbuiltHolesByBoard;
  const { [boardId]: added, ...restAdded } = k.addedHolesByBoard;
  if (unbuilt === undefined && added === undefined) return;
  useKeyboardStore.setState({ unbuiltHolesByBoard: restUnbuilt, addedHolesByBoard: restAdded });
}

/** The file holds the board's mark names now: the project's names for it go. */
export function clearSavedMarkNames(boardId: string): void {
  const { [boardId]: names, ...rest } = useKeyboardStore.getState().markNamesByBoard;
  if (names !== undefined) useKeyboardStore.setState({ markNamesByBoard: rest });
}

/** The file holds the marks the board showed now: the project's entry of them goes, and the marks its file had before are forgotten. */
export function clearSavedMarkEdit(boardId: string): void {
  forgetMarkEdit(boardId);
  const { [boardId]: edit, ...rest } = useKeyboardStore.getState().markEditsByBoard;
  if (edit !== undefined) useKeyboardStore.setState({ markEditsByBoard: rest });
}
