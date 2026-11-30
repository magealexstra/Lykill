/**
 * The application header: the brand, the project controls, the edit scope and viewport mode selectors, the
 * stage pills, undo / redo, Reset Board and the Options menu (the wrench), which holds the theme switcher.
 *
 * ONE HEADER in every mode: while a craft is open every control stands where it is. The edit scope and the viewport
 * mode selectors act on nothing of a craft (it has no halves and no thickness map); the stage pills read and
 * write the craft's stage (`AppHeader.stagePills.tsx`); undo / redo, the buttons and the keys alike, act on the craft's
 * file (`craftStore.ts`), the keyboard's history left as it stands. Reset Board is the keyboard's alone, so it is not
 * shown while a craft is open.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { AlertCircle, ListRestart, RotateCcw, RotateCw, Square } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useCraftStore } from '@/stores/craftStore';
import { StagePills } from './AppHeader.stagePills';
import { selectHalvesInPlay } from '@/stores/keyboardStore/helpers';
import { useBoardStore } from '@/stores/boardStore';
import { isSingleBodyBoard } from '@/components/viewport/flat/flatEdits/flatEdits.store';
import { AppOptions } from './AppOptions';
import { hasHotkeySelection, matchHotkey, rowLabelsOf, useHotkeyTable, type HotkeyTable } from '@/components/viewport/hotkeyBindings';
import { ViewportModeSelector } from '@/components/viewport/ViewportModeSelector';
import { ProjectControls } from '@/components/studio/ProjectControls';
import { usePaneContext, useCoarsePointer } from '@/components/shell';
import type { BorderSide } from '@/types/keyboardTypes.flatEdits';
import { TONE_BORDER, TONE_DISABLED, TONE_HOVER, TONE_OPTION, TONE_SELECTED, TONE_TEXT } from '@/components/common/toneSteps';

const EDIT_SCOPE_OPTIONS: ReadonlyArray<{ side: BorderSide; label: string; short: string }> = [
  { side: 'left', label: 'Left Half', short: 'Left' },
  { side: 'both', label: 'Both Halves', short: 'Both' },
  { side: 'right', label: 'Right Half', short: 'Right' },
];

/**
 * WHAT THE HEADER GIVES UP WHEN ITS ROW IS WIDER THAN THE SCREEN, the cheapest first; no control leaves. The row is
 * measured, not guessed: its width changes with the version (the repository version's save buttons), the board (a
 * one-body board's single scope label) and an open craft (no Reset Board), so no fixed width could name the step.
 */
const HEADER_FIT = { full: 0, iconSupport: 1, shortScope: 2, iconProject: 3, iconMode: 4, noVersion: 5 } as const;
const HEADER_FIT_LAST = HEADER_FIT.noVersion;

/** The keys of the table's undo or redo rows as a button's title prints them (`viewport/hotkeyBindings.ts`). */
const historyKeysText = (table: HotkeyTable, act: 'undo' | 'redo'): string =>
  table.rows.flatMap((row) => (row.kind === 'table' && row.act === act ? rowLabelsOf(row) : [])).join(' / ') || 'no key';

/** The input types that take typed text, and with it the browser's own undo of that text. */
const TEXT_INPUT_TYPES = new Set(['text', 'number', 'search', 'email', 'url', 'tel', 'password']);
const isTextEntry = (el: HTMLElement): boolean => el instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(el.type);

export const AppHeader: React.FC = () => {
  const {
    isSplit,
    activeBorderSide,
    setActiveBorderSide,
    undo: keyboardUndo,
    redo: keyboardRedo,
    resetBoard,
    canUndo: keyboardCanUndo,
    canRedo: keyboardCanRedo,
  } = useKeyboardStore(
    useShallow((s) => ({
      isSplit: s.isSplit,
      activeBorderSide: s.activeBorderSide,
      setActiveBorderSide: s.setActiveBorderSide,
      undo: s.undo,
      redo: s.redo,
      resetBoard: s.resetBoard,
      // An open gesture is undone too (the undo cancels it), as the craft's is.
      canUndo: s.past.length > 0 || s.isTransactionActive,
      canRedo: s.future.length > 0,
    })),
  );
  // The history undo and redo act on: the open craft's, else the keyboard's.
  const craft = useCraftStore(useShallow((s) => ({
    isOpen: s.open !== null,
    undo: s.undo,
    redo: s.redo,
    canUndo: s.history.past.length > 0 || s.history.transactionBase !== null,
    canRedo: s.history.future.length > 0,
  })));
  const undo = craft.isOpen ? craft.undo : keyboardUndo;
  const redo = craft.isOpen ? craft.redo : keyboardRedo;
  const canUndo = craft.isOpen ? craft.canUndo : keyboardCanUndo;
  const canRedo = craft.isOpen ? craft.canRedo : keyboardCanRedo;

  // The edit scope: which halves an edit acts on. A one-body board has one half, so it
  // reads Left and the choice is locked; the stored value comes back on a split board.
  const singleBody = useBoardStore((b) => isSingleBodyBoard(b.activeBoard));
  // Reset Board goes back to the open board's file: it waits for the file to load.
  const boardLoaded = useBoardStore((b) => b.activeBoard !== null && b.activeBoard.id === b.activeBoardId);
  const [confirmingReset, setConfirmingReset] = useState(false);
  // With one half in play (the Matrix tab) the scope is that half and the other two are locked;
  // the store holds `activeBorderSide` on it (`keyboardStore.boardHalves.ts`).
  const activeBoard = useBoardStore((b) => b.activeBoard);
  const halvesInPlay = useKeyboardStore((st) => selectHalvesInPlay(st, activeBoard));
  const lockedHalf: BorderSide | null = halvesInPlay === 'both' ? null : halvesInPlay;
  const editSide: BorderSide = singleBody ? 'left' : lockedHalf ?? activeBorderSide;

  const { headerScrollRef, setHeaderContentWidth } = usePaneContext();
  const isCoarsePointer = useCoarsePointer();
  // The unclipped inner row's own natural width: `headerScrollRef` (the `<header>`) is the scroll/clip container,
  // this ref is its content, measured live so the viewport pane sizes itself to match (`App.tsx`).
  const headerContentRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!isCoarsePointer) {
      return;
    }
    const contentEl = headerContentRef.current;
    if (!contentEl) {
      return;
    }
    const updateWidth = () => setHeaderContentWidth(contentEl.offsetWidth);
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(contentEl);
    return () => observer.disconnect();
  }, [isCoarsePointer, setHeaderContentWidth]);

  // THE ROW FITS THE SCREEN with a mouse: while it is wider than the header it takes the next step of `HEADER_FIT`,
  // and it takes a step back once the header is as wide as the row was when that step was left. Both run before the
  // browser paints. Below the last step the header scrolls sideways, as it always did. A touch screen keeps the full
  // row and that scroll: its pad pans the header and its viewport pane is sized from the row.
  const [fit, setFit] = useState<number>(HEADER_FIT.full);
  // The row's width when each step was last found too wide: what the header must reach before that step comes back.
  const widthNeeded = useRef<number[]>([]);
  useLayoutEffect(() => {
    if (isCoarsePointer) {
      if (fit !== HEADER_FIT.full) setFit(HEADER_FIT.full);
      return;
    }
    const headerEl = headerScrollRef.current;
    const contentEl = headerContentRef.current;
    if (!headerEl || !contentEl) {
      return;
    }
    const refit = () => {
      const room = headerEl.clientWidth;
      // `min-w-max` on a block: the row is as wide as the header, or wider when its controls need more.
      const rowWidth = contentEl.offsetWidth;
      if (rowWidth > room) {
        widthNeeded.current[fit] = rowWidth;
        if (fit < HEADER_FIT_LAST) setFit(fit + 1);
      } else if (fit > HEADER_FIT.full && (widthNeeded.current[fit - 1] ?? 0) <= room) {
        setFit(fit - 1);
      }
    };
    refit();
    const observer = new ResizeObserver(refit);
    observer.observe(headerEl);
    observer.observe(contentEl);
    return () => observer.disconnect();
  }, [fit, isCoarsePointer, headerScrollRef]);

  // Global Undo / Redo Keyboard Shortcut Listener: the keys are the one table's (`viewport/hotkeyBindings.ts`).
  const hotkeyTable = useHotkeyTable();
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      // A field the user types in keeps its own text undo; any other focus (a button, a slider, a select, a check)
      // leaves the keys to the board's undo.
      const target = e.target as HTMLElement | null;
      if (target && (isTextEntry(target) || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }

      // The table's row this key runs (its key and chord); the viewport's rows are the viewport's.
      const row = matchHotkey(e, hasHotkeySelection(), hotkeyTable);
      if (row?.kind !== 'table') return;
      if (row.act === 'undo') {
        if (canUndo) {
          e.preventDefault();
          undo();
        }
      } else if (row.act === 'redo') {
        if (canRedo) {
          e.preventDefault();
          redo();
        }
      }
    },
    [hotkeyTable, canUndo, canRedo, undo, redo]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleKeyDown]);

  return (
    // The header is a sideways scroll container of its own. `min-w-max` on the inner row keeps every control at its
    // natural width instead of crushing to fit a narrow screen, and the row scrolls in x (a touch swipe, Shift with
    // the wheel; the scrollbar itself is hidden on the header alone), so a control past the right edge is reached by
    // scrolling the header rather than lost. With a mouse the row first gives up what it can (`HEADER_FIT`) and its
    // gaps and padding shrink with the screen, so the scroll is the last resort.
    // `MobileDpadNavigator`'s left/right pan it in step with whichever pane is showing.
    <header
      ref={headerScrollRef}
      className="relative h-12 bg-card border-b border-glacier/20 z-20 select-none shadow-md overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <div
        ref={headerContentRef}
        className={`h-full min-w-max flex items-center justify-between ${
          isCoarsePointer ? 'gap-6 px-5' : 'gap-[clamp(0.75rem,1.25vw,1.25rem)] px-[clamp(0.75rem,1vw,1rem)]'
        }`}
      >
      {/* Left: the brand and the project controls */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-card/80 border border-glacier/25 flex items-center justify-center shadow-nordic">
            {/* The brand mark is the app's favicon, one drawing for the tab and the header. */}
            <img src="/favicon.svg" alt="" className="w-6 h-6" />
          </div>
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-bold tracking-wider uppercase text-pastel font-mono">
              LYKILL
            </h1>
            {fit < HEADER_FIT.noVersion && (
              <span className="px-1.5 py-0.5 rounded bg-forest border border-cobalt/30 text-cobalt text-xs font-mono font-semibold">
                v1.0
              </span>
            )}
          </div>
        </div>

        {/* Project Persistence Controls */}
        <ProjectControls iconOnly={fit >= HEADER_FIT.iconProject} supportIconOnly={fit >= HEADER_FIT.iconSupport} />
      </div>

      {/* Center: Edit Scope selector & Viewport Mode Selector */}
      <div className="flex items-center gap-2">
        {/* Edit scope (Left Half / Both Halves / Right Half): which halves an edit acts on. Hides nothing. */}
        <div className="flex items-center bg-forest rounded-lg p-1 border border-glacier/20 text-xs font-mono shadow-inner">
          {!isSplit && singleBody ? (
            <div className="px-3 py-1.5 text-cobalt font-semibold flex items-center gap-2">
              <Square className="w-3.5 h-3.5 text-sage" />
              <span>Unibody Monoblock</span>
            </div>
          ) : (
            <div className="flex items-center gap-1" role="group" aria-label="Edit scope">
              {EDIT_SCOPE_OPTIONS.map(({ side, label, short }) => (
                <button
                  key={side}
                  type="button"
                  disabled={singleBody || (lockedHalf !== null && side !== lockedHalf)}
                  aria-pressed={editSide === side}
                  aria-label={label}
                  title={singleBody
                    ? 'A one-body board has one half: edits act on it'
                    : lockedHalf !== null && side !== lockedHalf ? 'One half generates (Matrix tab): edits act on it' : undefined}
                  onClick={() => setActiveBorderSide(side)}
                  className={`px-3 py-1.5 rounded-md transition font-medium ${TONE_DISABLED} ${
                    editSide === side
                      ? `bg-card ${TONE_SELECTED.cobalt} ${TONE_TEXT.cobalt} font-bold shadow-sm`
                      : `${TONE_OPTION.cobalt} hover:bg-card/40`
                  }`}
                >
                  {fit >= HEADER_FIT.shortScope ? short : label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Viewport Mode Selector (3D, Thickness) */}
        <ViewportModeSelector iconOnly={fit >= HEADER_FIT.iconMode} />
      </div>

      {/* Right: the stage pills, undo / redo, the Options menu */}
      <div className="flex items-center gap-2">
        {/* The stage pills, [ (i) WALLS [x] ] [ (i) HARDWARE [x] ] : each builds its stage once
            on a click of its name, and keeps it live with its box; in a craft they read the craft's stage. */}
        <StagePills />

        {/* Temporal Undo / Redo */}
        <div className="flex items-center bg-form rounded-lg border border-glacier/25 shadow-sm">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            title={`Undo (${historyKeysText(hotkeyTable, 'undo')})`}
            className={`p-2 rounded-l-lg transition ${
              canUndo
                ? 'text-wool hover:text-pastel hover:bg-card/60 active:scale-95'
                : 'text-wool/30 cursor-not-allowed'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <div className="w-[1px] h-4 bg-glacier/25" />
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            title={`Redo (${historyKeysText(hotkeyTable, 'redo')})`}
            className={`p-2 rounded-r-lg transition ${
              canRedo
                ? 'text-wool hover:text-pastel hover:bg-card/60 active:scale-95'
                : 'text-wool/30 cursor-not-allowed'
            }`}
          >
            <RotateCw className="w-4 h-4" />
          </button>
        </div>

        {/* Reset Board: the keyboard's edits dropped, its settings kept, the history cleared. A craft has none. */}
        {!craft.isOpen && (
          <button
            type="button"
            onClick={() => setConfirmingReset(true)}
            disabled={!boardLoaded}
            title="Reset Board: drop every edit to the board, keep the settings"
            aria-label="Reset Board"
            className={`p-2 rounded-lg bg-form text-wool hover:text-coral transition ${TONE_BORDER.cobalt} ${TONE_HOVER.coral} ${TONE_DISABLED}`}
          >
            <ListRestart className="w-4 h-4" />
          </button>
        )}

        {/* The Options menu: the theme, the tips, the keyboard bindings */}
        <AppOptions />
      </div>
      </div>

      {confirmingReset && !craft.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-void/60 backdrop-blur-xs p-4">
          <div role="dialog" aria-modal="true" aria-label="Reset Board" className="bg-card border border-glacier/30 rounded-xl p-5 w-full max-w-sm shadow-nordic text-pastel font-mono space-y-4">
            <div className="flex items-center gap-2 text-coral border-b border-glacier/20 pb-2">
              <AlertCircle className="w-4 h-4" />
              <h3 className="text-sm font-bold uppercase tracking-wider">Reset Board</h3>
            </div>
            <p className="text-xs text-wool leading-relaxed">
              Every edit to this board is dropped and the undo history is cleared. The settings (hand size, tent, engine, theme and the sliders) stay.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button type="button" onClick={() => setConfirmingReset(false)} className="px-3 py-1.5 rounded-lg border border-glacier/20 text-wool hover:text-pastel text-xs transition">Cancel</button>
              <button
                type="button"
                onClick={() => { resetBoard(); setConfirmingReset(false); }}
                className={`px-3 py-1.5 rounded-lg bg-coral/20 ${TONE_BORDER.coral} ${TONE_HOVER.coral} ${TONE_TEXT.coral} hover:bg-coral/30 font-bold text-xs transition shadow-sm`}
              >
                Reset Board
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};

