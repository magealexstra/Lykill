/**
 * KeyboardCanvas.hintLine.tsx -- THE HINT LINE: one line at the bottom centre of the canvas saying what a click can do
 * next, shown while something is selected (a click selects) and gone with the selection.
 *
 * One key: Ctrl-click adds to the selection, a right-click opens its menu (Edit among it), and an Alt drag free moves
 * it. One part: the same, the multi-select named for Snap to Surface. A set of two or more: its count, the right-click
 * and the Alt drag. Each line ends with the step keys in use, the
 * letters the hotkey table gives them now (`useStepKeys`). A hint, never a failure: it never takes the collisions
 * bar's tone or place, and it takes no pointer. The mouse's line: not drawn where the pointer is touch.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { selectedKeySetOf, selectedPartsOf } from '@/stores/keyboardStore/selectionActions';
import { useCoarsePointer } from '@/components/shell/shell.pointer';
import { bindingLabelOf, useStepKeys } from '../hotkeyBindings';

const FREE_MOVE = 'Hold Alt and drag to free move.';
const RIGHT_CLICK = 'Right-click to edit.';

/** The hint for a selection of `keys` keys and `parts` parts; null with none. */
function hintOf(keys: number, parts: number): string | null {
  const count = keys + parts;
  if (count === 0) return null;
  if (count > 1) return `${count} selected. ${RIGHT_CLICK} ${FREE_MOVE}`;
  return parts === 1
    ? `Ctrl-click adds to the selection for Snap to Surface. ${RIGHT_CLICK} ${FREE_MOVE}`
    : `Ctrl-click adds to the selection. ${RIGHT_CLICK} ${FREE_MOVE}`;
}

export const KeyboardCanvasHintLine: React.FC = () => {
  const keys = useKeyboardStore((s) => selectedKeySetOf(s).length);
  const parts = useKeyboardStore((s) => selectedPartsOf(s).length);
  const stepKeys = useStepKeys();
  const coarse = useCoarsePointer();
  const hint = hintOf(keys, parts);
  if (!hint || coarse) return null;
  // The plane's four steps in the order the table lists them: plus and minus Y, minus and plus X.
  const plane = (['stepPlusY', 'stepMinusY', 'stepMinusX', 'stepPlusX'] as const)
    .flatMap((act) => { const key = stepKeys.keys[act]; return key ? [bindingLabelOf(key, stepKeys.chords[act])] : []; });
  return (
    <div
      className="absolute left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded-lg bg-card/85 backdrop-blur-md border border-glacier/25 text-xs font-sans text-wool shadow-md whitespace-nowrap pointer-events-none"
      style={{ bottom: 'var(--mobile-dpad-bottom, 1rem)' }}
    >
      {hint}
      {plane.length > 0 && (
        <>
          {' '}
          <span className="font-mono font-semibold text-pastel">{plane.join(' ')}</span>
          {keys + parts > 1 ? ' step them.' : ' step it.'}
        </>
      )}
    </div>
  );
};
