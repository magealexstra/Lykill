/**
 * The Keyboard card: the board dropdown of a Matrix level, on the shared slider card (`common/SliderCard`) with the
 * dropdown as its one control. Which boards it lists is the level's (`groupLabel` and `boardIds`: the PCB boards, or the
 * layout boards of Flat or Welled); `onPick` opens the one picked. A pick has no declared value, so the card has no
 * Reset.
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure 7-bit ASCII.
 */

import React from 'react';
import { Keyboard } from 'lucide-react';
import { useBoardStore } from '@/stores/boardStore';
import { SliderCard } from '@/components/common/SliderCard';
import { PresetSelectorDropdown } from '@/components/common/PresetSelectorDropdown';

const CARD_INFO = 'The board the Matrix tab shows and builds. The list holds the boards of the level chosen above.';

interface BoardPickerCardProps {
  groupLabel: string;
  boardIds: readonly string[];
  onPick: (id: string) => void;
}

export const BoardPickerCard: React.FC<BoardPickerCardProps> = ({ groupLabel, boardIds, onPick }) => {
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const activeBoardId = useBoardStore((s) => s.activeBoardId);

  return (
    <SliderCard
      title="Keyboard"
      icon={Keyboard}
      info={{ content: CARD_INFO }}
      colorTheme="cobalt"
      lead={
        <>
          <PresetSelectorDropdown
            tone="cobalt"
            id="preset-dropdown-keyboard-trigger"
            value={activeBoardId}
            options={activeBoard ? [activeBoard] : []}
            groups={[{ label: groupLabel, items: [...boardIds] }]}
            onChange={onPick}
            placeholder="Pick a board"
            triggerClassName="bg-forest text-pastel text-sm rounded-lg p-2"
          />
          {!activeBoard && <div className="text-wool font-mono text-xs">No board currently loaded.</div>}
        </>
      }
    />
  );
};
