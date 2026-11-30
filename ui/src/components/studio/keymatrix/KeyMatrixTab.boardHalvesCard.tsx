/**
 * Board Halves card: the Matrix tab's Left / Both / Right, which halves of a board generate.
 *
 * On the shared slider card (`common/SliderCard`), the three halves as its selector. Writes `boardHalves`
 * (`setBoardHalves`) and shows the choice as the form factor lets it stand (`selectHalvesChoice`): a unibody has no
 * halves to pick, so its selector holds Both alone, and a file of one half offers that half alone (`matrixHalvesOffered`).
 * Reset returns the halves the file has. A board change sets the choice to what the file has (`applyBoardFile`).
 * Distinct from the header's edit scope, which hides nothing.
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure 7-bit ASCII.
 */

import React from 'react';
import { Columns2 } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { selectHalvesChoice } from '@/stores/keyboardStore/helpers';
import { INITIAL_KEYBOARD_STATE } from '@/stores/initialKeyboardState';
import type { BoardHalves } from '@/types/keyboardTypes.boardHalves';
import { SliderCard } from '@/components/common/SliderCard';
import { useBoardStore } from '@/stores/boardStore';
import { halvesOfBoard, matrixHalvesOffered } from '@/data/boardHalves';

const HALVES_OPTIONS: ReadonlyArray<{ id: BoardHalves; label: string }> = [
  { id: 'left', label: 'Left' },
  { id: 'both', label: 'Both' },
  { id: 'right', label: 'Right' },
];

const CARD_INFO =
  "Which halves of the board are generated: keys, plate, walls and baseplate. Left or Right builds that half alone, the board's own half, not a mirror; Both builds the whole board. Picking a board sets the choice to the halves its file has: Both for a two-body file, the one half of a file that has one half, which offers that half alone. The other half is kept, and Both brings it back as it was. A unibody is always Both. While one half is generated, the header's edit scope is held on it.";

export const BoardHalvesCard: React.FC = () => {
  const choice = useKeyboardStore(selectHalvesChoice);
  const isUnibody = useKeyboardStore((s) => s.formFactor === 'unibody');
  const setBoardHalves = useKeyboardStore((s) => s.setBoardHalves);
  // The halves the open file has: a one-half file offers its half alone, and Reset returns what the file has.
  const board = useBoardStore((s) => s.activeBoard);
  const offered = matrixHalvesOffered(board);
  const declared = board ? halvesOfBoard(board) : INITIAL_KEYBOARD_STATE.boardHalves;

  return (
    <SliderCard
      title="Board Halves"
      icon={Columns2}
      info={{ content: CARD_INFO }}
      colorTheme="cobalt"
      selector={{
        options: isUnibody ? HALVES_OPTIONS.filter((o) => o.id === 'both') : HALVES_OPTIONS.filter((o) => offered.includes(o.id)),
        activeId: choice,
        onSelect: (id) => setBoardHalves(id as BoardHalves),
      }}
      onReset={() => setBoardHalves(declared)}
      resetDisabled={choice === declared}
    />
  );
};
