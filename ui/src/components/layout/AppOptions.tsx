/**
 * The Options menu: a wrench at the header's right end opens a panel of the app's options in the cobalt tone (a
 * settings surface): the Appearance row (the theme), the Quick Tips page and the Keyboard page.
 *
 * The panel renders through the document-body portal root (`InfoPopover.portalStore.ts`), fixed below the header and
 * clamped to the viewport on both sides, so the header's sideways scroll never clips it and none of the header's
 * own controls sit under it. It scrolls inside itself when the viewport is short; the page never scrolls. It closes
 * on a press outside it (mouse or touch), on Escape (the key stops there, so the viewport's own Escape does not
 * clear the selection) and on the close button.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Moon, Sun, Wrench } from 'lucide-react';
import { useThemeStore } from '@/stores/themeStore';
import { OverlayCloseButton } from '@/components/common/OverlayCloseButton';
import { getInfoPopoverPortalRoot } from '@/components/common/InfoPopover.portalStore';
import { TONE_BORDER, TONE_HOVER, TONE_OPTION, TONE_SELECTED, TONE_TEXT } from '@/components/common/toneSteps';
import { OptionsTipsPage, sectionTitleClass } from './AppOptions.tips';
import { OptionsKeyboardPage } from './AppOptions.keyboard';

type OptionsPage = 'tips' | 'keyboard';

const PAGES: ReadonlyArray<{ id: OptionsPage; label: string }> = [
  { id: 'tips', label: 'Quick Tips' },
  { id: 'keyboard', label: 'Keyboard' },
];

const PANEL_MAX_WIDTH_PX = 384;
const PANEL_MARGIN_PX = 8;

interface PanelBox { left: number; top: number; width: number; maxHeight: number }

/** The panel's box: right edge on the wrench's, clamped inside the viewport, its top on the header's bottom edge. */
function panelBoxOf(trigger: HTMLElement): PanelBox {
  const rect = trigger.getBoundingClientRect();
  const headerBottom = trigger.closest('header')?.getBoundingClientRect().bottom ?? rect.bottom;
  const width = Math.min(PANEL_MAX_WIDTH_PX, window.innerWidth - 2 * PANEL_MARGIN_PX);
  const left = Math.max(PANEL_MARGIN_PX, Math.min(rect.right - width, window.innerWidth - width - PANEL_MARGIN_PX));
  const top = headerBottom + PANEL_MARGIN_PX / 2;
  return { left, top, width, maxHeight: Math.max(0, window.innerHeight - top - PANEL_MARGIN_PX) };
}

const AppearanceRow: React.FC = () => {
  const theme = useThemeStore((s) => s.theme);
  const cycleTheme = useThemeStore((s) => s.cycleTheme);
  return (
    <div className="flex items-center justify-between gap-3 bg-forest/60 border border-cobalt/20 rounded-lg p-3">
      <span className={sectionTitleClass}>Appearance</span>
      <button
        type="button"
        onClick={cycleTheme}
        title={`Active Theme: ${theme}`}
        className={`flex items-center gap-2 min-h-9 px-3 rounded-lg bg-forest font-mono text-xs text-wool hover:text-pastel transition ${TONE_BORDER.cobalt} ${TONE_HOVER.cobalt}`}
      >
        {theme === 'glacier-light' ? <Sun className="w-4 h-4 text-aurora" /> : <Moon className="w-4 h-4 text-waters" />}
        <span>{theme}</span>
      </button>
    </div>
  );
};

export const AppOptions: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<OptionsPage>('tips');
  const [box, setBox] = useState<PanelBox | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Place the panel when it opens and again on a resize or any scroll (the header scrolls sideways on a phone).
  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const trigger = triggerRef.current;
    const place = () => setBox(panelBoxOf(trigger));
    const placeOnOuterScroll = (event: Event) => {
      if (!panelRef.current?.contains(event.target as Node)) place();
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', placeOnOuterScroll, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', placeOnOuterScroll, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutside, true);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside, true);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Options"
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Options"
        className={`p-2 rounded-lg bg-form shadow-sm transition ${
          open ? `${TONE_SELECTED.cobalt} ${TONE_TEXT.cobalt}` : `${TONE_BORDER.cobalt} ${TONE_HOVER.cobalt} ${TONE_TEXT.cobalt}`
        }`}
      >
        <Wrench className="w-4 h-4" />
      </button>

      {open && createPortal(
        <div
          ref={panelRef}
          role="dialog"
          aria-label="Options"
          style={box ? { left: box.left, top: box.top, width: box.width, maxHeight: box.maxHeight } : { visibility: 'hidden' }}
          className="fixed z-[1000] flex flex-col rounded-xl bg-forest-surface/95 backdrop-blur-md border border-cobalt/45 shadow-xl text-pastel font-sans"
        >
          <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-2 border-b border-cobalt/20 flex-shrink-0">
            <div className="flex items-center gap-2">
              <Wrench className={`w-4 h-4 ${TONE_TEXT.cobalt}`} />
              <span className="font-bold text-xs font-mono uppercase tracking-wider">Options</span>
            </div>
            <OverlayCloseButton onClick={() => setOpen(false)} ariaLabel="Close options" />
          </div>

          <div className="overflow-y-auto overscroll-contain p-3 space-y-3 min-h-0">
            <AppearanceRow />
            <div className="flex items-center gap-1 bg-forest rounded-lg p-1 border border-cobalt/20" role="group" aria-label="Options page">
              {PAGES.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={page === id}
                  onClick={() => setPage(id)}
                  className={`flex-1 min-h-9 px-3 rounded-md font-mono text-xs transition ${
                    page === id ? `bg-card ${TONE_SELECTED.cobalt} ${TONE_TEXT.cobalt} font-bold shadow-sm` : `${TONE_OPTION.cobalt} hover:bg-card/40`
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {page === 'tips' ? <OptionsTipsPage /> : <OptionsKeyboardPage />}
          </div>
        </div>,
        getInfoPopoverPortalRoot(),
      )}
    </>
  );
};
