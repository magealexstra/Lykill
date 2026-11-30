/**
 * Matrix's PCB level: the Board Halves card and the Keyboard card (`KeyMatrixTab.boardPickerCard.tsx`), where a PCB
 * board is opened in PCB mode (`selectPcbBoard`). Nothing else: a PCB board builds flat and its thumb is its own; Save As
 * makes its hand-wired copy, which Custom shapes.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useMemo, useSyncExternalStore } from 'react';
import { useBoardStore } from '@/stores/boardStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { isListedIn } from '@/stores/keyboardStore/keyboardStore.matrixLevel';
import { listBoards, readBoardFilesVersion, subscribeBoardFiles } from '@/data/boardLoader';
import { BoardHalvesCard } from './KeyMatrixTab.boardHalvesCard';
import { BoardPickerCard } from './KeyMatrixTab.boardPickerCard';

export const PcbLevel: React.FC = () => {
  const activeBoardId = useBoardStore((s) => s.activeBoardId);
  const selectPcbBoard = useKeyboardStore((s) => s.selectPcbBoard);
  // The list follows the board files: a loaded project's boards are listed without a page reload.
  const boardFilesVersion = useSyncExternalStore(subscribeBoardFiles, readBoardFilesVersion);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- file-version counter is the invalidation trigger
  const boards = useMemo(() => listBoards().filter((b) => isListedIn(b, 'pcb')), [boardFilesVersion]);

  return (
    <>
      {/* Which halves generate, above the dropdown it steers. */}
      {activeBoardId !== null && <BoardHalvesCard />}

      <BoardPickerCard groupLabel="PCB Boards" boardIds={boards.map((b) => b.id)} onPick={selectPcbBoard} />
    </>
  );
};
