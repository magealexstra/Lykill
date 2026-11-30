/**
 * Keymap Overlay, opened from the Edit menu's Keymap button.
 *
 * A window across the top of the 3D viewport that leaves the board below it clickable. The first tab is a 100% board,
 * a picture built from data; the other tabs hold the more common keys besides (more basic keys, the US shifted
 * symbols, media and system keys, the layer keys by name), each a matrix of key shapes. Every key prints what its keycap prints: a basic key the
 * character the keymap's language places on it, any other QMK's symbol. Under the keys a legend defines the
 * non-standard ones. The search field lights the matching keys green as it is typed and opens the tab of the closest
 * match.
 * TO ASSIGN: click a key here (it is picked), then click a keycap on the board; `assignKeymapKey` writes the key into
 * the open board's keymap edit (`keymapEditsByBoard`, one undo step; the file changes on Save) and
 * drops the pick, so a pick lands on one keycap. Escape drops the pick, and
 * closes the window when none is picked; closing the window drops it.
 * THE LAYOUT: the header's Language and Layout dropdowns, top left, lay a typing layout on the keymap or convert it
 * to another (`KeymapOverlay.layout.tsx`).
 * THE SHRINK: picking a key shrinks the window to its header strip (the title, the layout dropdowns, the search and
 * the pick), so the board is free for the second click; a click on the strip's bare surface, its
 * expand button or a typed search brings the window back, and so does the pick landing on a keycap or dropping (the
 * armed key going to none). The pick survives the shrink.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronUp, Keyboard, Search, X } from 'lucide-react';
import { OverlayCloseButton } from '@/components/common/OverlayCloseButton';
import { InfoPopover } from '@/components/common/InfoPopover';
import { QMK_TABS_IN_USE, findQmkKey, type QmkTabId } from '@/data/qmk';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { OVERLAY_INFO, SEARCH_INFO } from './KeymapOverlay.info';
import { KeymapLayoutPicker } from './KeymapOverlay.layout';
import { useKeymapCharacters } from './KeymapOverlay.keyShape';
import { KeymapLegend } from './KeymapOverlay.legend';
import { useOverlayBox } from './KeymapOverlay.placement';
import { KeymapPicture } from './KeymapOverlay.picture';
import { printedSymbol, searchKeys, tabAfterSearch } from './KeymapOverlay.search';
import { TONE_BORDER, TONE_HOVER, TONE_OPTION, TONE_SELECTED, TONE_TEXT, type StepTone } from '@/components/common/toneSteps';

interface KeymapOverlayProps {
  onClose: () => void;
}

export const KeymapOverlay: React.FC<KeymapOverlayProps> = ({ onClose }) => {
  const box = useOverlayBox();
  const armed = useKeyboardStore((s) => s.armedKeymapKey);
  const armKeymapKey = useKeyboardStore((s) => s.armKeymapKey);
  const [tab, setTab] = useState<QmkTabId>('board');
  const [query, setQuery] = useState('');
  const [shrunk, setShrunk] = useState(false);
  const characters = useKeymapCharacters();
  const search = useMemo(() => searchKeys(query, characters), [query, characters]);

  const armedRef = useRef(armed);
  armedRef.current = armed;
  // Escape drops the pick, and closes the window when none is picked.
  const escape = () => {
    if (armedRef.current !== null) armKeymapKey(null);
    else onClose();
  };
  const escapeRef = useRef(escape);
  escapeRef.current = escape;

  // The pick belongs to this window: it drops when the window closes, and so when the Edit menu is left.
  useEffect(() => () => useKeyboardStore.getState().armKeymapKey(null), []);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') escapeRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const pick = (binding: string) => {
    armKeymapKey(binding);
    setShrunk(true);
  };
  // The pick landing (`assignKeymapKey`) or dropping (Escape) brings the window back.
  useEffect(() => {
    if (armed === null) setShrunk(false);
  }, [armed]);
  const onQuery = (text: string) => {
    const typed = searchKeys(text, characters);
    setQuery(text);
    setTab((current) => tabAfterSearch(typed, current));
    setShrunk(false);
  };

  const armedKey = armed === null ? null : findQmkKey(armed) ?? null;
  const ShrinkIcon = shrunk ? ChevronDown : ChevronUp;

  return createPortal(
    <div className="fixed z-40 pointer-events-none p-3" style={{ left: box.left, top: box.top, width: box.width }}>
      <div
        role="dialog"
        aria-label="Keymap"
        // Keys typed here are the window's: none reaches the viewport's hotkeys (WASD, Delete). Escape is handled here
        // and, with focus elsewhere, by the document listener above.
        onKeyDown={(e) => {
          if (e.key === 'Escape') escape();
          e.stopPropagation();
        }}
        className="pointer-events-auto flex flex-col max-h-[62vh] rounded-lg bg-forest-surface/95 backdrop-blur-md border border-aurora/25 shadow-sm font-sans"
      >
        {/* The header strip: all that stays when the window shrinks. A click on its bare surface brings it back. */}
        <div
          onClick={(e) => {
            if (shrunk && !(e.target as HTMLElement).closest('button, input, select, label')) setShrunk(false);
          }}
          className={`shrink-0 px-3.5 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 ${shrunk ? 'cursor-pointer' : 'border-b border-aurora/25'}`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Keyboard className="w-3.5 h-3.5 text-aurora shrink-0" />
            <h2 className="text-2xs font-bold uppercase tracking-wider text-pastel">Keymap</h2>
            <InfoPopover title="Keymap" content={OVERLAY_INFO} />
          </div>
          <KeymapLayoutPicker />
          <div className="flex-1 min-w-[10rem] max-w-sm flex items-center gap-1.5 bg-void px-2.5 py-1.5 rounded-md border border-aurora/30 focus-within:border-aurora">
            <Search className="w-3.5 h-3.5 text-wool shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              aria-label="Search keys"
              placeholder="Search keys"
              className="w-full bg-transparent font-sans text-xs text-pastel font-medium placeholder:text-wool/60 focus:outline-none"
            />
            <InfoPopover title="Search" content={SEARCH_INFO} />
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-wool">Picked</span>
            {armedKey ? (
              <>
                <span className={`px-2 py-0.5 rounded-md ${TONE_SELECTED.aurora} ${TONE_TEXT.aurora} font-bold`}>{printedSymbol(armedKey, characters)}</span>
                <span className="text-pastel">{armedKey.label}</span>
                <button
                  type="button"
                  aria-label="Drop the pick"
                  onClick={() => armKeymapKey(null)}
                  className="p-1 rounded text-wool hover:text-pastel hover:bg-forest/60 transition cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <span className="text-wool/70">none</span>
            )}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              aria-label={shrunk ? 'Show the keys' : 'Shrink to the header'}
              aria-expanded={!shrunk}
              onClick={() => setShrunk((s) => !s)}
              className={`p-1 rounded-md bg-forest ${TONE_BORDER.aurora} ${TONE_HOVER.aurora} text-wool hover:text-pastel transition cursor-pointer`}
            >
              <ShrinkIcon className="w-3.5 h-3.5" />
            </button>
            <OverlayCloseButton onClick={onClose} ariaLabel="Close" />
          </div>
        </div>

        {!shrunk && (
          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3">
            <div role="tablist" aria-label="Key tabs" className="p-1 bg-forest-surface/80 border border-aurora/25 rounded-lg flex flex-wrap gap-1">
              {QMK_TABS_IN_USE.map((t) => {
                const active = t.id === tab;
                const holdsMatch = search.tabs.has(t.id);
                const tone: StepTone = holdsMatch ? 'sage' : 'aurora';
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(t.id)}
                    className={`px-2.5 py-1.5 rounded-md bg-forest text-xs font-sans transition cursor-pointer ${
                      active
                        ? `${TONE_SELECTED[tone]} ${TONE_TEXT[tone]} font-bold shadow-sm`
                        : holdsMatch
                          ? `${TONE_BORDER.sage} ${TONE_HOVER.sage} ${TONE_TEXT.sage}`
                          : TONE_OPTION.aurora
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            <KeymapPicture tab={tab} armed={armed} lit={search.lit} onPick={pick} />
            <KeymapLegend tab={tab} lit={search.lit} />
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
};
