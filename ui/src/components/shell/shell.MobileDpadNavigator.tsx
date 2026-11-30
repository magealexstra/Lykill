/**
 * The mobile D-pad: a small fixed pad, bottom-right, shown only for a coarse pointer.
 *
 * On a phone the studio panel and the 3D viewport each lay out at their real size, wider or taller than the
 * screen, with their scroll containers `overflow: hidden` to touch so a swipe on the canvas keeps driving the
 * camera. The pad reaches what a swipe cannot:
 *   - the four arrows pan the shown pane by 60% of its visible width or height a press; horizontal panning of the
 *     viewport pane scrolls the header, whose `scrollLeft` is mirrored onto the viewport's wrapper;
 *   - the centre button flips the shown pane (studio, viewport), never the studio tab;
 *   - zoom out and zoom in step the viewport pane's zoom; home puts it at the real size and centres the pane.
 * Nothing is ever disabled: a press with nowhere to go does nothing. The pad never moves the 3D camera.
 *
 * It rides above whatever covers the page's bottom (the browser's chrome or the system bar): its `bottom` is the
 * largest of a 3vh floor, the safe-area inset and the live visual-viewport gap (`shell.viewportInset.ts`). It
 * publishes its footprint as `--mobile-dpad-bottom` and `--mobile-dpad-inset` on the document root, measured
 * from its own rectangle, so the viewport's HUD and the studio panels' scroll ends stand clear of it.
 */

import React, { useLayoutEffect, useRef } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Home, PanelsLeftRight, ZoomIn, ZoomOut } from 'lucide-react';
import { useCoarsePointer } from './shell.pointer';
import { usePaneContext } from './shell.paneContext';
import { useViewportZoom } from './shell.viewportZoom';
import { useVisualViewportBottomGap } from './shell.viewportInset';

const DPAD_INSET_GAP_PX = 16;
const SCROLL_STEP_RATIO = 0.6;
const DPAD_CELL = '2.75rem'; // 44px, the minimum touch target.
// The floor: the pad stands about 3% of the screen height from the bottom when the covering bar can be tracked
// neither through the visual viewport nor the safe-area inset.
const DPAD_BOTTOM_FLOOR = '3vh';

/** Dev-only tap confirmation: visible in the phone's remote console. */
function debugTap(label: string): void {
  if (import.meta.env.DEV) {
    console.debug(`[MobileDpadNavigator] ${label} tapped`);
  }
}

export const MobileDpadNavigator: React.FC = () => {
  const isCoarsePointer = useCoarsePointer();
  const { activePane, setActivePane, studioScrollRef, viewportScrollRef, headerScrollRef } =
    usePaneContext();
  const stepViewportZoom = useViewportZoom((z) => z.step);
  const resetViewportZoom = useViewportZoom((z) => z.reset);
  // The live gap between the layout viewport (`h-screen`) and what the visual viewport reports visible: the
  // height of whatever browser or system bar covers the bottom of the page.
  const viewportBottomGapPx = useVisualViewportBottomGap();

  const padRef = useRef<HTMLDivElement>(null);

  // Publish the pad's footprint: its bottom offset (`--mobile-dpad-bottom`, the view selector's baseline) and its
  // height from the window's bottom (`--mobile-dpad-inset`, the studio panels' scroll-end padding). Both measured
  // from the pad's `getBoundingClientRect()`, so they carry whatever the pad's `bottom` resolved to (the 3vh floor,
  // the safe-area inset, or the live viewport gap).
  useLayoutEffect(() => {
    if (!isCoarsePointer) {
      return;
    }
    const root = document.documentElement;

    const updateInset = () => {
      const rect = padRef.current?.getBoundingClientRect();
      const bottom = rect ? window.innerHeight - rect.bottom : 0;
      root.style.setProperty('--mobile-dpad-bottom', `${bottom}px`);
      // The pad's height from the window's bottom: the studio panels pad their scroll end by it, so their last
      // control can be scrolled above the pad.
      const footprint = rect ? window.innerHeight - rect.top : 0;
      root.style.setProperty('--mobile-dpad-inset', `${footprint + DPAD_INSET_GAP_PX}px`);
    };

    updateInset();
    const observer = new ResizeObserver(updateInset);
    if (padRef.current) {
      observer.observe(padRef.current);
    }
    window.addEventListener('resize', updateInset);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateInset);
      root.style.removeProperty('--mobile-dpad-bottom');
      root.style.removeProperty('--mobile-dpad-inset');
    };
  }, [isCoarsePointer, viewportBottomGapPx]);

  // One scroll position for the header and the viewport pane. The header is the source of truth (the pad calls
  // `scrollBy` on it for the viewport pane's horizontal panning, below); this mirrors its `scrollLeft` onto the
  // viewport's own wrapper on every tick so the two stay pixel-locked. Depends on `activePane`: in pane mode `App.tsx` only
  // mounts the viewport pane's wrapper (`viewportScrollRef.current`) while
  // the viewport pane is showing, and a ref attaching after mount does not
  // by itself re-run an effect -- re-running on every pane flip is what
  // catches it the moment it exists.
  useLayoutEffect(() => {
    if (!isCoarsePointer) {
      return;
    }
    const headerEl = headerScrollRef.current;
    const viewportEl = viewportScrollRef.current;
    if (!headerEl || !viewportEl) {
      return;
    }
    const mirrorScrollLeft = () => {
      viewportEl.scrollLeft = headerEl.scrollLeft;
    };
    mirrorScrollLeft();
    headerEl.addEventListener('scroll', mirrorScrollLeft, { passive: true });
    return () => headerEl.removeEventListener('scroll', mirrorScrollLeft);
  }, [isCoarsePointer, activePane, headerScrollRef, viewportScrollRef]);

  if (!isCoarsePointer) {
    return null;
  }

  // The scroll container of the pane showing (the pad renders only in pane mode, one pane at a time).
  const activeScrollRef = activePane === 'studio' ? studioScrollRef : viewportScrollRef;

  const pan = (axis: 'x' | 'y', direction: 1 | -1, label: string) => {
    debugTap(label);

    if (axis === 'x' && activePane === 'viewport') {
      // Scroll the header only: the `scroll` listener above mirrors it onto the viewport's wrapper, and the
      // viewport's layout width is the header's measured content width, so the two reach their edges together.
      const headerEl = headerScrollRef.current;
      if (!headerEl) {
        return;
      }
      headerEl.scrollBy({ left: direction * SCROLL_STEP_RATIO * headerEl.clientWidth, behavior: 'smooth' });
      return;
    }

    const scrollEl = activeScrollRef.current;
    if (!scrollEl) {
      return;
    }
    if (axis === 'y') {
      scrollEl.scrollBy({ top: direction * SCROLL_STEP_RATIO * scrollEl.clientHeight, behavior: 'smooth' });
      return;
    }
    const delta = direction * SCROLL_STEP_RATIO * scrollEl.clientWidth;
    scrollEl.scrollBy({ left: delta, behavior: 'smooth' });
    // The header sits above both panes and is clipped the same way -- pan it
    // in step so a control pushed off its right edge is reachable too.
    headerScrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const flipPane = () => {
    const next = activePane === 'studio' ? 'viewport' : 'studio';
    debugTap(`pane-${next}`);
    setActivePane(next);
  };

  // Home: the zoom at the real size and the shown pane centred, the header with it. The pane's size settles on the
  // next frame, so the centring waits for it.
  const home = () => {
    debugTap('home');
    resetViewportZoom();
    window.requestAnimationFrame(() => {
      const centre = (el: HTMLElement | null) => {
        if (!el) return;
        el.scrollTo({
          left: Math.max(0, (el.scrollWidth - el.clientWidth) / 2),
          top: Math.max(0, (el.scrollHeight - el.clientHeight) / 2),
          behavior: 'smooth',
        });
      };
      centre(activeScrollRef.current);
      centre(headerScrollRef.current);
    });
  };

  // Stop the browser delaying or double-firing the tap while it waits to see
  // if a second tap makes a double-tap-to-zoom gesture.
  const touchManipulation: React.CSSProperties = { touchAction: 'manipulation' };

  const arrowButtonClass =
    'flex items-center justify-center w-11 h-11 rounded-lg border border-transparent text-wool ' +
    'hover:text-pastel hover:bg-forest/60 active:border-aurora/60 active:text-pastel transition';

  // Calm outline for the centre "switch view" button, no infill
  // (app-ui-theme-instruct.md Section 2.1.4: selection/active states stay
  // outline-first, never a saturated bg-<token> fill).
  const centreButtonClass =
    'flex items-center justify-center w-11 h-11 rounded-lg border border-glacier/25 text-wool ' +
    'hover:border-aurora/40 hover:text-pastel active:border-aurora/60 active:text-pastel transition';

  return (
    <div
      ref={padRef}
      className={
        // z-[60]: KeyboardCanvas.tsx's compass toggle/loading overlay top out at
        // z-40 -- clear of it here.
        'fixed z-[60] pointer-events-auto grid gap-1 p-1.5 rounded-lg ' +
        'border border-glacier/25 bg-card/85 backdrop-blur-md shadow-md select-none'
      }
      style={{
        // The pad stands clear of the viewport's view selector, which holds the bottom-right wall and publishes its
        // reach; 11 percent of the screen width is the floor where nothing stands there.
        right: `max(11vw, calc(var(--viewport-selector-reach, 0px) + ${DPAD_INSET_GAP_PX}px))`,
        // Ride above whatever covers the bottom of the page: the live visual-viewport gap, the device's safe area
        // or the 3vh floor, whichever is tallest.
        bottom: `max(${DPAD_BOTTOM_FLOOR}, env(safe-area-inset-bottom, 0px), ${viewportBottomGapPx}px)`,
        gridTemplateColumns: `${DPAD_CELL} ${DPAD_CELL} ${DPAD_CELL}`,
        gridTemplateRows: `${DPAD_CELL} ${DPAD_CELL} ${DPAD_CELL}`,
      }}
    >
      {/* The viewport pane's zoom, a step a tap: minus top left, plus top right. */}
      <div className="col-start-1 row-start-1 flex items-center justify-center">
        <button
          type="button"
          aria-label="Zoom the viewport out"
          data-testid="dpad-zoom-out"
          onClick={() => { debugTap('zoom-out'); stepViewportZoom(-1); }}
          className={arrowButtonClass}
          style={touchManipulation}
        >
          <ZoomOut className="w-5 h-5" />
        </button>
      </div>
      <div className="col-start-3 row-start-1 flex items-center justify-center">
        <button
          type="button"
          aria-label="Zoom the viewport in"
          data-testid="dpad-zoom-in"
          onClick={() => { debugTap('zoom-in'); stepViewportZoom(1); }}
          className={arrowButtonClass}
          style={touchManipulation}
        >
          <ZoomIn className="w-5 h-5" />
        </button>
      </div>

      <div className="col-start-2 row-start-1 flex items-center justify-center">
        <button
          type="button"
          aria-label="Pan up"
          data-testid="dpad-pan-up"
          onClick={() => pan('y', -1, 'pan-up')}
          className={arrowButtonClass}
          style={touchManipulation}
        >
          <ChevronUp className="w-5 h-5" />
        </button>
      </div>

      <div className="col-start-1 row-start-2 flex items-center justify-center">
        <button
          type="button"
          aria-label="Pan left"
          data-testid="dpad-pan-left"
          onClick={() => pan('x', -1, 'pan-left')}
          className={arrowButtonClass}
          style={touchManipulation}
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
      </div>

      <div className="col-start-2 row-start-2 flex items-center justify-center">
        <button
          type="button"
          aria-label={activePane === 'studio' ? 'Switch to 3D viewport' : 'Switch to studio panel'}
          data-testid="dpad-switch-view"
          onClick={flipPane}
          className={centreButtonClass}
          style={touchManipulation}
        >
          <PanelsLeftRight className="w-5 h-5" />
        </button>
      </div>

      <div className="col-start-3 row-start-2 flex items-center justify-center">
        <button
          type="button"
          aria-label="Pan right"
          data-testid="dpad-pan-right"
          onClick={() => pan('x', 1, 'pan-right')}
          className={arrowButtonClass}
          style={touchManipulation}
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Home, bottom left: the zoom at the real size, the pane centred. */}
      <div className="col-start-1 row-start-3 flex items-center justify-center">
        <button
          type="button"
          aria-label="Home: the real size, centred"
          data-testid="dpad-home"
          onClick={home}
          className={arrowButtonClass}
          style={touchManipulation}
        >
          <Home className="w-5 h-5" />
        </button>
      </div>

      <div className="col-start-2 row-start-3 flex items-center justify-center">
        <button
          type="button"
          aria-label="Pan down"
          data-testid="dpad-pan-down"
          onClick={() => pan('y', 1, 'pan-down')}
          className={arrowButtonClass}
          style={touchManipulation}
        >
          <ChevronDown className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
