/**
 * KeymapOverlay.keyShape -- one key of the overlay: an outlined key shape holding its symbol. Lit green by the search, outlined in the accent while it is the
 * pick. The one control the board picture and the tab matrices draw their keys with; each
 * prints its key as the keycap does, in the open board's keymap's language (`useKeymapCharacters`, `printedSymbol`): a
 * key the language gives two characters prints the shifted one above the unshifted, as a keycap does.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { keymapKeycaps, type KeymapKeycaps } from '@/data/layouts';
import { useShownKeymap } from '@/stores/keyboardStore/keyboardStore.keymapShown.access';
import type { KeymapCharacters } from './KeymapOverlay.search';
import { TONE_OPTION, TONE_SELECTED, TONE_TEXT } from '@/components/common/toneSteps';

/** What the open board's shown keymap prints on its basic keys: the maps the keycaps read; null when it names no language. */
export const useKeymapKeycaps = (): KeymapKeycaps | null => keymapKeycaps(useShownKeymap());

/** The characters the open board's shown keymap prints on its basic keys: the same map the keycaps read. */
export const useKeymapCharacters = (): KeymapCharacters => useKeymapKeycaps()?.characters ?? null;

interface KeymapKeyShapeProps {
  /** The main legend. */
  symbol: string;
  /** The shifted character, printed above the main legend; absent for a key with one character. */
  shifted?: string | null;
  /** The key's name for assistive technology. */
  label: string;
  /** The key is the pick. */
  armed: boolean;
  /** The search lights the key. */
  lit: boolean;
  onPick: () => void;
}

export const KeymapKeyShape: React.FC<KeymapKeyShapeProps> = ({ symbol, shifted, label, armed, lit, onPick }) => (
  <button
    type="button"
    aria-label={label}
    aria-pressed={armed}
    onClick={onPick}
    className={`w-full h-full min-w-0 flex flex-col items-center justify-center overflow-hidden rounded-md bg-forest font-sans text-2xs leading-none transition cursor-pointer ${
      armed
        ? `${TONE_SELECTED.aurora} ${TONE_TEXT.aurora} font-bold shadow-sm`
        : lit
          ? `${TONE_SELECTED.sage} ${TONE_TEXT.sage} font-semibold`
          : TONE_OPTION.aurora
    }`}
  >
    {shifted ? <span className="max-w-full truncate px-0.5 pb-0.5">{shifted}</span> : null}
    <span className="max-w-full truncate px-0.5">{symbol}</span>
  </button>
);
