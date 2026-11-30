/**
 * Custom's Flat and Welled level: Board and Thumb as a tab swap at its top (the store's `matrixLevelTab`, Board when
 * the level is entered), then the view chosen: the board's cards, the halves then the dropdown then the rest
 * (`CustomLevel.boardView.tsx`), or its thumb's (`CustomLevel.thumbView.tsx`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import type { MatrixLevelTab } from '@/types/keyboardTypes';
import { BoardView } from './CustomLevel.boardView';
import { ThumbView } from './CustomLevel.thumbView';
import { TONE_OPTION, TONE_SELECTED } from '@/components/common/toneSteps';

const VIEWS: ReadonlyArray<{ id: MatrixLevelTab; label: string }> = [
  { id: 'board', label: 'Board' },
  { id: 'thumb', label: 'Thumb' },
];

export const CustomLevel: React.FC = () => {
  const view = useKeyboardStore((s) => s.matrixLevelTab);
  const setView = useKeyboardStore((s) => s.setMatrixLevelTab);

  return (
    <>
      <div className="flex items-center gap-1.5 p-1 bg-card/80 rounded-lg border border-waters/45" role="tablist" aria-label="Board or Thumb">
        {VIEWS.map((option) => {
          const isActive = option.id === view;
          return (
            <button
              key={option.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`matrix-view-${option.id}`}
              onClick={() => setView(option.id)}
              className={`flex-1 px-3 py-1.5 text-xs font-mono font-medium rounded-md transition cursor-pointer ${
                isActive
                  ? `bg-transparent ${TONE_SELECTED.waters} text-waters shadow-sm font-semibold`
                  : `bg-transparent ${TONE_OPTION.waters} hover:bg-card`
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {view === 'board' ? <BoardView /> : <ThumbView />}
    </>
  );
};
