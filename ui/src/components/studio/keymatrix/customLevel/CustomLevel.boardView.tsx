/**
 * The Board view of Custom's Flat and Welled levels: the Board Halves card, the Keyboard card (the level's board
 * dropdown, `KeyMatrixTab.boardPickerCard.tsx`) directly below it, then the cards: on Welled the Tenting card
 * (`CustomLevel.tentingCard.tsx`), on Flat the Hand Pose card (`CustomLevel.handPoseCard.tsx`). The hand's sliders are
 * the Edit menu's Ergonomics card (`ergonomicsCard/ErgonomicsCard.tsx`).
 *
 * The level is the mode (`ergonomicMode`), and the board and the mode never disagree: the dropdown lists the layout
 * boards of its level (`isListedIn`), a board that cannot curve drops Welled to Flat, and Flat with a board that
 * builds welled only opens the first board of the Flat list in its place.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { isListedIn } from '@/stores/keyboardStore/keyboardStore.matrixLevel';
import { isErgonomicMode } from '@/data/shapePresets';
import { listBoards, readBoardFilesVersion, subscribeBoardFiles } from '@/data/boardLoader';
import { BoardHalvesCard } from '../KeyMatrixTab.boardHalvesCard';
import { BoardPickerCard } from '../KeyMatrixTab.boardPickerCard';
import { TentingCard } from './CustomLevel.tentingCard';
import { HandPoseCard } from './CustomLevel.handPoseCard';

export const BoardView: React.FC = () => {
  const setActiveBoardId = useKeyboardStore((s) => s.setActiveBoardId);
  const ergonomicMode = useKeyboardStore((s) => s.ergonomicMode);
  const setErgonomicMode = useKeyboardStore((s) => s.setErgonomicMode);
  const isErgonomic = isErgonomicMode(ergonomicMode);
  // The list follows the board files: a loaded project's boards are listed without a page reload.
  const boardFilesVersion = useSyncExternalStore(subscribeBoardFiles, readBoardFilesVersion);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- file-version counter is the invalidation trigger
  const allBoards = useMemo(() => listBoards(), [boardFilesVersion]);
  const activeBoard = useBoardStore((st) => st.activeBoard);
  const activeBoardId = useBoardStore((st) => st.activeBoardId);

  const activeListing = allBoards.find((b) => b.id === activeBoardId);
  // The board's Flat only mark as the store holds it (set by the save dialogs' checkbox, written with the save): a
  // marked board has the key well off at once, while the listing, made from the files, follows once the file is saved.
  const shownBoard = activeBoard && activeBoard.id === activeBoardId ? activeBoard : null;
  const markedFlatOnly = shownBoard?.flatOnly === true;
  const activeCurvable = !markedFlatOnly && (activeListing?.curvable ?? true);
  const boards = useMemo(
    () => allBoards.filter((b) => isListedIn(b, isErgonomic ? 'welled' : 'flat')),
    [allBoards, isErgonomic],
  );
  useEffect(() => {
    if (isErgonomic && activeListing && !activeCurvable) {
      setErgonomicMode('flat');
    } else if (!isErgonomic && activeListing?.isPrebuilt && boards[0]) {
      setActiveBoardId(boards[0].id);
    }
  }, [isErgonomic, activeListing, activeCurvable, boards, setErgonomicMode, setActiveBoardId]);

  return (
    <>
      {/* Which halves generate, first, with the level's board dropdown directly below it and the cards after. */}
      {activeBoardId !== null && <BoardHalvesCard />}

      <BoardPickerCard groupLabel="Layout Boards" boardIds={boards.map((b) => b.id)} onPick={setActiveBoardId} />

      {/* The well's own card: a flat well has no curvature. */}
      {isErgonomic && activeBoardId !== null && <TentingCard />}

      {/* Whether the hand poses the flat board at all: off, the board stands as its file draws it. */}
      {!isErgonomic && activeBoardId !== null && <HandPoseCard />}
    </>
  );
};
