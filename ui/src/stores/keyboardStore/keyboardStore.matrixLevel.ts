/**
 * Matrix's drill-down in the store: the level it stands at (its breadcrumb), the boards each board level lists, and
 * the action a level's button or crumb calls. A board level is a mode and a list: entering PCB, Flat or Welled sets
 * its mode and, when the open board is not in its list, opens its entry board, so the crumb and the open board never
 * disagree. Every board open names the opened board's level (`matrixLevelOfBoard`), so a board opened outside the
 * drill-down (the header's project open, Save As, the dev API) moves the crumb to it. The launch's open alone leaves
 * the crumb where it stands, at the top (`openedBoardLevelFields`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { isErgonomicMode } from '@/data/shapePresets';
import { type BoardListing, isPcbTierBoard, listBoards } from '@/data/boardLoader';
import type { MatrixDestination, MatrixLevel, MatrixLevelTab } from '@/types/keyboardTypes';
import { useBoardStore } from '@/stores/boardStore';
import type { KeyboardState } from './types';
import { selectIsPcbRendered } from './keyboardStore.pcbMode';

/** The levels that list boards: PCB, and Custom's Flat and Welled. */
type MatrixBoardList = Extract<MatrixDestination, 'pcb' | 'flat' | 'welled'>;

/**
 * Whether `list`'s dropdown offers `board`. PCB lists the PCB boards. Flat lists the layout boards that build flat:
 * not one built from its own shell or generator (`isPrebuilt`), which builds welled only. Welled lists the ones that
 * curve: not a Flat only board, nor one with no finger assignment. A board that does both lists under both.
 */
export function isListedIn(board: BoardListing, list: MatrixBoardList): boolean {
  if (list === 'pcb') return board.tier === 'pcbs';
  if (board.tier !== 'layouts') return false;
  return list === 'welled' ? board.curvable : !board.isPrebuilt;
}

/** The level an opened board belongs to: a PCB board's is PCB; a layout board's is Custom's well level. */
export function matrixLevelOfBoard(boardId: string): MatrixLevel {
  return isPcbTierBoard(boardId) ? 'pcb' : 'well';
}

/**
 * The crumb's fields in a board open's one write: the opened board's level, and Board for the level's tab when the level
 * changes. `leaveCrumb` (the launch's open) writes none, so Matrix stays at its level.
 */
export function openedBoardLevelFields(
  boardId: string,
  current: Pick<KeyboardState, 'matrixLevel'>,
  leaveCrumb: boolean,
): Partial<Pick<KeyboardState, 'matrixLevel' | 'matrixLevelTab'>> {
  if (leaveCrumb) return {};
  const matrixLevel = matrixLevelOfBoard(boardId);
  return { matrixLevel, ...(matrixLevel !== current.matrixLevel ? { matrixLevelTab: 'board' as const } : {}) };
}

/** The board a list opens on entry: the last opened in its tier this session (store state, never browser storage)
 * when the list holds it, else the list's first. */
function entryBoardOf(list: MatrixBoardList, last: string | null): string | undefined {
  const listed = listBoards().filter((b) => isListedIn(b, list));
  return listed.find((b) => b.id === last)?.id ?? listed[0]?.id;
}

/** The level a destination stands at. */
const LEVEL_OF: Readonly<Record<MatrixDestination, MatrixLevel>> = {
  top: 'top', pcb: 'pcb', custom: 'custom', flat: 'well', welled: 'well',
};

interface MatrixLevelActions {
  enterMatrixLevel: (destination: MatrixDestination) => void;
  setMatrixLevelTab: (tab: MatrixLevelTab) => void;
}

export function createMatrixLevelActions(
  set: (partial: Partial<KeyboardState>) => void,
  get: () => KeyboardState,
): MatrixLevelActions {
  return {
    enterMatrixLevel: (destination: MatrixDestination) => {
      const level = LEVEL_OF[destination];
      const leaving = get().matrixLevel !== level;
      const activeBoardId = useBoardStore.getState().activeBoardId;
      // With no board open, a level opens none: the user picks one from its list.
      // A mode already standing is not written again: leaving PCB mode puts the tenting at zero, and a crumb back to
      // the level the user is on changes nothing.
      if (destination === 'pcb') {
        // PCB mode is entered on an open PCB board, and its shape is flat.
        if (get().topologyMode !== 'pcb' || !selectIsPcbRendered(get())) get().setTopologyMode('pcb');
        if (activeBoardId !== null && !isPcbTierBoard(activeBoardId)) {
          const entry = entryBoardOf('pcb', get().lastPcbBoardId);
          if (entry) get().selectPcbBoard(entry);
        }
      } else if (destination === 'flat' || destination === 'welled') {
        if (get().topologyMode !== 'custom' || selectIsPcbRendered(get())) get().setTopologyMode('custom');
        const open = listBoards().find((b) => b.id === activeBoardId);
        if (activeBoardId !== null && !(open && isListedIn(open, destination))) {
          const entry = entryBoardOf(destination, get().lastCustomBoardId);
          if (entry) get().setActiveBoardId(entry);
        }
        const mode = destination === 'welled' ? 'ergonomic' : 'flat';
        if (isErgonomicMode(get().ergonomicMode) !== isErgonomicMode(mode)) get().setErgonomicMode(mode);
      }
      set({ matrixLevel: level, ...(leaving ? { matrixLevelTab: 'board' as const } : {}) });
    },
    setMatrixLevelTab: (tab: MatrixLevelTab) => set({ matrixLevelTab: tab }),
  };
}
