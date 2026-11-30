/**
 * PartsList.card -- THE PARTS CARD of the Edit menu: every part the board carries, seated or not, so a part with
 * nothing drawn to click is still selected from here. It lists `state.parts` per half of the edit scope
 * (`activeBorderSide`): a part on both halves is listed for the half in scope, and twice under Both. The rows are the
 * one parts list (`PartsList.tsx`); Delete stays the part card's own. Nothing while a craft is open, which has no board
 * parts.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { partOnHalf } from '@/data/wallPartKinds';
import { borderSidesOf, isSingleBodyBoard } from '@/components/viewport/flat/flatEdits/flatEdits.store';
import { useCraftEditSource } from './EditKeyTab.group';
import { PartsList, type ListedPart, type PartsListInfo } from './PartsList';

const INFO: PartsListInfo = {
  title: 'Parts',
  content: 'Every part the board carries on the half the edit scope names (both halves under Both), drawn or not. A part with no place on its half has nothing to click in the viewport and is marked not seated: Select hands it to the DOF card, and the part card\'s Delete takes it off.',
};

export const PartsListCard: React.FC = () => {
  const craft = useCraftEditSource();
  const parts = useKeyboardStore((s) => s.parts);
  const scope = useKeyboardStore((s) => s.activeBorderSide);
  const board = useBoardStore((s) => s.activeBoard);
  if (craft) return null;
  const single = isSingleBodyBoard(board);
  const sides = borderSidesOf(scope, single);
  const rows: ListedPart[] = sides.flatMap((side) => parts
    .filter((part) => partOnHalf(part, single ? 'center' : side))
    .map((part) => ({ part, side })));
  if (rows.length === 0) return null;
  return (
    <div className="p-3.5 rounded-lg bg-forest-surface/80 border border-cobalt/25 shadow-sm space-y-2 font-mono">
      <PartsList title="Parts" info={INFO} rows={rows} showHalf={sides.length > 1} />
    </div>
  );
};
