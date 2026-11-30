/**
 * KeymapOverlay.picture -- the keys of one tab: the 100% board as a picture built from data (each key a shape at its
 * place in key units), and every other tab as a matrix of key shapes.
 *
 * THE 100% BOARD FOLLOWS THE KEYMAP'S ARRANGEMENT: a cell of the typing block (letters, digits, punctuation) is named by
 * the position's own US key in `KeymapOverlay.boardLayout.ts` and holds the key the arrangement places at that position
 * (`keymapPositionKeys`: Workman's W stands where QWERTY has R), so the picture reads as the layout being made. A
 * position the arrangement leaves empty draws no cell. Every other cell is QMK's own.
 *
 * A key prints what its keycap prints: a basic key the keymap's language places a character on prints that character
 * (kana with Japanese chosen), every other key QMK's catalog symbol; a key the language gives two characters prints
 * the shifted one above the unshifted (`shiftedCharacterOf`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { keymapPositionKeys, shiftedCharacterOf } from '@/data/layouts';
import { findQmkKey, qmkKeysOfTab, type QmkKey, type QmkTabId } from '@/data/qmk';
import { useShownKeymap } from '@/stores/keyboardStore/keyboardStore.keymapShown.access';
import { BOARD_CELLS, BOARD_PICTURE_HEIGHT, BOARD_PICTURE_WIDTH, type BoardCell } from './KeymapOverlay.boardLayout';
import { KeymapKeyShape, useKeymapKeycaps } from './KeymapOverlay.keyShape';
import { bindingOfKey, printedSymbol } from './KeymapOverlay.search';

interface KeymapPictureProps {
  tab: QmkTabId;
  /** The pick: a binding as a keymap writes it. */
  armed: string | null;
  /** The names of the keys the search lights. */
  lit: ReadonlySet<string>;
  /** Picks a binding. */
  onPick: (binding: string) => void;
}

const pct = (units: number, whole: number): string => `${(units / whole) * 100}%`;

/**
 * The cells of the 100% board with their keys: a typing-block cell holds the key `positions` (the arrangement's) puts
 * at its place, the others their own. A cell the catalog has no key for is a defect and stops the picture.
 */
function boardPicture(positions: ReadonlyMap<string, string | null> | null): { cell: BoardCell; qmkKey: QmkKey }[] {
  return BOARD_CELLS.flatMap((cell) => {
    const placed = positions?.get(cell.name);
    const name = placed === undefined ? cell.name : placed;
    if (name === null) return [];
    const qmkKey = findQmkKey(name);
    if (!qmkKey) throw new Error(`The 100% board picture names '${name}', which the QMK catalog does not hold`);
    return [{ cell, qmkKey }];
  });
}

export const KeymapPicture: React.FC<KeymapPictureProps> = ({ tab, armed, lit, onPick }) => {
  const keycaps = useKeymapKeycaps();
  const characters = keycaps?.characters ?? null;
  const positions = keymapPositionKeys(useShownKeymap());
  const shapeOf = (qmkKey: QmkKey) => {
    const binding = bindingOfKey(qmkKey);
    return (
      <KeymapKeyShape
        symbol={printedSymbol(qmkKey, characters)}
        shifted={shiftedCharacterOf(keycaps, qmkKey)}
        label={qmkKey.label}
        armed={armed === binding}
        lit={lit.has(qmkKey.name)}
        onPick={() => onPick(binding)}
      />
    );
  };
  if (tab === 'board') {
    return (
      <div
        className="relative w-full max-w-5xl mx-auto"
        style={{ aspectRatio: `${BOARD_PICTURE_WIDTH} / ${BOARD_PICTURE_HEIGHT}` }}
      >
        {boardPicture(positions).map(({ cell, qmkKey }) => (
          <div
            key={cell.name}
            className="absolute p-px"
            style={{
              left: pct(cell.x, BOARD_PICTURE_WIDTH),
              top: pct(cell.y, BOARD_PICTURE_HEIGHT),
              width: pct(cell.w, BOARD_PICTURE_WIDTH),
              height: pct(cell.h, BOARD_PICTURE_HEIGHT),
            }}
          >
            {shapeOf(qmkKey)}
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="grid gap-1.5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(3.75rem, 1fr))' }}>
      {qmkKeysOfTab(tab).map((qmkKey) => (
        <div key={qmkKey.name} className="h-11">
          {shapeOf(qmkKey)}
        </div>
      ))}
    </div>
  );
};
