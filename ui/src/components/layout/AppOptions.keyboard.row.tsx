/**
 * AppOptions.keyboard.row -- one row of the Keyboard page's hotkey table, and the tap that sets it.
 *
 * A row is a button: clicked it is ARMED (drawn with the selected tone, one row at a time), a second click on it
 * disarms it. While a row is armed `useKeyCapture` takes the next key pressed, with its modifiers, before any other
 * listener sees it (so a tapped Ctrl+Z runs no undo), and hands it to the page; Escape alone cancels and is not set. A
 * modifier pressed alone sets nothing: the key it modifies is waited for.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect } from 'react';
import type { KeyChord } from '@/types/keyboardTypes';
import {
  bindingLabelOf, chordOf, keyOf, rowLabelsOf, WHEN_LABELS, type BoundRow,
} from '@/components/viewport/hotkeyBindings';
import { TONE_OPTION, TONE_SELECTED, TONE_TEXT } from '@/components/common/toneSteps';
import { keyChipClass } from './AppOptions.tips';

/** Keys that are not a key to bind: a modifier alone, or a dead or composing key. */
const NOT_A_KEY: ReadonlySet<string> = new Set(['control', 'shift', 'alt', 'meta', 'altgraph', 'capslock', 'dead', 'process', 'unidentified']);

/**
 * While `armed`, the next key pressed is given to `onTap` with its chord and taken from every other listener; a plain
 * Escape calls `onCancel` instead. Both end the arming (the page clears `armed`).
 */
export function useKeyCapture(
  armed: boolean, onTap: (key: string, chord: KeyChord) => void, onCancel: () => void,
): void {
  useEffect(() => {
    if (!armed) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const key = keyOf(event);
      if (NOT_A_KEY.has(key)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const chord = chordOf(event);
      // The armed row's button keeps focus otherwise, and a Space tap would press it again on release.
      (document.activeElement as HTMLElement | null)?.blur();
      if (key === 'escape' && !chord.ctrl && !chord.shift && !chord.alt) onCancel();
      else onTap(key, chord);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [armed, onTap, onCancel]);
}

interface HotkeyRowProps {
  row: BoundRow;
  armed: boolean;
  /** True when another step row reads the same key and chord. */
  shared: boolean;
  /** The name of the row that took this row's key, while it has none because of it. */
  takenByName: string | null;
  onToggle: () => void;
}

/** A row of the table: its name, and its key (or no key, or the prompt while armed); a click arms or disarms it. */
export const HotkeyRow: React.FC<HotkeyRowProps> = ({ row, armed, shared, takenByName, onToggle }) => {
  const labels = rowLabelsOf(row);
  const defaults = row.defaultKeys.map((key) => bindingLabelOf(key, row.defaultChord)).join(' ');
  return (
    <li>
      <button
        type="button"
        aria-pressed={armed}
        onClick={onToggle}
        title={armed ? 'Press the key to set; Esc cancels; click again to stop' : 'Click, then press the key (with Ctrl, Shift or Alt for a chord)'}
        className={`w-full min-h-9 px-2 py-1 flex items-center justify-between gap-3 rounded-lg bg-forest text-left font-mono transition ${
          armed ? `${TONE_SELECTED.cobalt} ${TONE_TEXT.cobalt} font-bold` : TONE_OPTION.cobalt
        }`}
      >
        <span className="text-pastel">
          {row.label}
          {row.kind === 'table' && WHEN_LABELS[row.when] && <span className="text-wool font-normal">{`, ${WHEN_LABELS[row.when]}`}</span>}
          {row.plain && <span className="text-wool font-normal">, without Shift or Alt</span>}
        </span>
        {armed ? (
          <span>Press a key (Esc cancels)</span>
        ) : (
          <span className="flex flex-wrap items-center justify-end gap-1.5">
            {row.overridden && defaults && <span className="text-wool font-normal">{`default ${defaults}`}</span>}
            {labels.length === 0 && <span className="text-wool font-normal">no key</span>}
            {takenByName !== null && <span className={`${TONE_TEXT.coral} font-normal`}>{`taken by ${takenByName}`}</span>}
            {labels.map((label) => <span key={label} className={keyChipClass}>{label}</span>)}
            {shared && <span className={`${TONE_TEXT.coral} font-normal`} title="Another step is on this key: the first in the list runs">shared</span>}
          </span>
        )}
      </button>
    </li>
  );
};
