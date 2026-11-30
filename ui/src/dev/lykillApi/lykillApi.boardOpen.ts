/**
 * lykillApi.boardOpen -- a board opened, and its engine set, the way Matrix's levels do it, so the channel can never
 * show a board in a state the app's own pickers cannot reach. A PCB board is opened by the PCB level's pick
 * (`selectPcbBoard`: PCB mode, flat, its PCB drawn). A layout board is opened by the board list's pick
 * (`setActiveBoardId`) and stood on the Flat or Welled level (`enterMatrixLevel`), which that level must list
 * (`isListedIn`); the level is named every time, so nothing of the board open before is carried onto it.
 *
 *   loadBoard <id>               a PCB board; a level given with it answers an error
 *   loadBoard <id> flat|welled   a layout board on that level; no level, or a level that does not list the board,
 *                                answers an error. Either form answers an error when the switch waits on the leave
 *                                confirm (the open board differs from its file)
 *   engine flat|ergonomic        the open layout board stood on the Flat or the Welled level; a PCB board answers an
 *                                error for ergonomic (it is flat), and a board the level does not list answers one too
 *
 * Each answers `opened` (the board and the level asked for) with the settings as they stand after it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { isErgonomicMode } from '@/data/shapePresets';
import { type BoardListing, listBoards } from '@/data/boardLoader';
import { isListedIn } from '@/stores/keyboardStore/keyboardStore.matrixLevel';
import { useLeaveStore } from '@/components/studio/boardSave/boardSave.seam';
import { settingsNow } from './lykillApi.reads';
import { oneOf } from './lykillApi.args';
import type { CommandOutcome } from './lykillApi.types';

type LayoutLevel = 'flat' | 'welled';

/** Why `level` does not list `board`, in the level's own terms (`isListedIn`). */
const notListedLine = (board: BoardListing, level: LayoutLevel): string => (level === 'welled'
  ? `\`${board.id}\` is not on the Welled level: it does not curve (a Flat only board, or one with no finger assignment)`
  : `\`${board.id}\` is not on the Flat level: it is built from its own shell and builds welled only`);

/** The open layout board stood on `level`; an error when the engine the level asks for did not take. */
function standOn(command: string, board: BoardListing, level: LayoutLevel): CommandOutcome {
  useKeyboardStore.getState().enterMatrixLevel(level);
  const stands = useKeyboardStore.getState();
  if (isErgonomicMode(stands.ergonomicMode) !== (level === 'welled')) {
    return { error: `${command}: \`${board.id}\` did not take the ${level} engine: ${stands.boardMetadataError ?? 'no reason given'}` };
  }
  return { ok: true, opened: { boardId: board.id, level }, state: settingsNow() };
}

/** The leave confirm's line when a board switch waits on it, so the switch has not happened; null when it went through. */
function heldLine(id: string): string | null {
  const held = useLeaveStore.getState().held;
  if (held === null) return null;
  return `loadBoard: \`${id}\` is not open: ${held.what.toLowerCase()} waits on the confirm, the board differing from its file (${held.blocks.join(', ') || 'the project'}); read \`unsaved\``;
}

export const BOARD_OPEN_COMMANDS: Record<string, (args: string[]) => CommandOutcome> = {
  loadBoard: (args) => {
    if (args.length < 1 || args.length > 2) return { error: 'loadBoard takes a PCB board id, or a layout board id and flat or welled' };
    const board = listBoards().find((b) => b.id === args[0]);
    if (!board) return { error: `loadBoard: no board \`${args[0]}\`` };
    if (board.tier === 'pcbs') {
      if (args.length === 2) return { error: `loadBoard: \`${board.id}\` is a PCB board and takes no level: it is flat` };
      useKeyboardStore.getState().selectPcbBoard(board.id);
      const held = heldLine(board.id);
      if (held !== null) return { error: held };
      return { ok: true, opened: { boardId: board.id, level: 'pcb' }, state: settingsNow() };
    }
    const level = args.length === 2 ? oneOf([args[1]], ['flat', 'welled'] as const) : null;
    if (!level) return { error: `loadBoard: \`${board.id}\` is a layout board: name its level, flat or welled` };
    if (!isListedIn(board, level)) return { error: `loadBoard: ${notListedLine(board, level)}` };
    useKeyboardStore.getState().setActiveBoardId(board.id);
    const held = heldLine(board.id);
    if (held !== null) return { error: held };
    return standOn('loadBoard', board, level);
  },
  engine: (args) => {
    const mode = args.length === 1 ? oneOf(args, ['flat', 'ergonomic'] as const) : null;
    if (!mode) return { error: 'engine takes flat or ergonomic' };
    const id = useBoardStore.getState().activeBoardId;
    const board = listBoards().find((b) => b.id === id);
    if (!board) return { error: 'engine: no board is open' };
    if (board.tier === 'pcbs') {
      if (mode === 'ergonomic') return { error: `engine: \`${board.id}\` is a PCB board, which is flat; open a layout board with loadBoard <id> welled` };
      return { ok: true, opened: { boardId: board.id, level: 'pcb' }, state: settingsNow() };
    }
    const level: LayoutLevel = mode === 'ergonomic' ? 'welled' : 'flat';
    if (!isListedIn(board, level)) return { error: `engine: ${notListedLine(board, level)}` };
    return standOn('engine', board, level);
  },
};
