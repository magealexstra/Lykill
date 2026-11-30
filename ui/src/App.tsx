import React, { useLayoutEffect, useState } from 'react';
import { AppHeader } from './components/layout/AppHeader';
import { StudioTabs } from './components/studio/StudioTabs';
import { KeyboardCanvas } from './components/viewport/KeyboardCanvas';
import { CraftCanvas } from './components/viewport/CraftCanvas';
import { useCraftStore } from './stores/craftStore';
import { Toast } from './components/common/Toast';
import { MobileDpadNavigator, PaneProvider, usePaneContext, usePaneMode } from './components/shell';
import { useViewportZoom } from './components/shell/shell.viewportZoom';

// The viewport pane's minimum width before `AppHeader`'s `ResizeObserver` reports a real
// number (`headerContentWidth` in `PaneContext`, written by `AppHeader`). The viewport's width and
// its scrollLeft follow the header's (see `MobileDpadNavigator`), so both containers share one
// range and reach their edges together.
const VIEWPORT_PANE_MIN_WIDTH_FALLBACK_PX = 680;

/**
 * The studio/viewport row. On desktop and a wide touch tablet both panes render side by side; in
 * pane mode (coarse pointer) only the active pane renders, full width, studio by default.
 *
 * The viewport pane has its own scroll wrapper (`viewportScrollRef`), `overflow-hidden` so touch
 * swipes keep driving the 3D canvas's own orbit/pan/zoom instead of scrolling the page. Its
 * horizontal panning is driven entirely by `MobileDpadNavigator` mirroring the header's own
 * `scrollLeft`: one scroll position, shared with `AppHeader`, so the two never drift apart. The
 * wrapper's inner content is `w-full h-full` on desktop and wide tablets and takes the header's
 * measured content width as a floor only in pane mode, so a narrow phone gets a pannable canvas
 * exactly as wide as the header it is locked to.
 */
const StudioViewportRow: React.FC = () => {
  const isPaneMode = usePaneMode();
  const { activePane, viewportScrollRef, headerContentWidth } = usePaneContext();
  const viewportZoom = useViewportZoom((z) => z.factor);
  // The craft scene while a craft is open, the keyboard scene otherwise.
  const craftOpen = useCraftStore((s) => s.open !== null);
  const canvas = craftOpen ? <CraftCanvas /> : <KeyboardCanvas />;

  const showStudio = !isPaneMode || activePane === 'studio';
  const showViewport = !isPaneMode || activePane === 'viewport';
  const viewportPaneMinWidthPx = headerContentWidth || VIEWPORT_PANE_MIN_WIDTH_FALLBACK_PX;

  // The scroll wrapper's own size, the screen the zoomed pane fills.
  const [wrapper, setWrapper] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = viewportScrollRef.current;
    if (!el) return;
    const read = () => setWrapper({ width: el.clientWidth, height: el.clientHeight });
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, [viewportScrollRef]);
  // The pane is laid out at the screen over the zoom (at least the header's width) in explicit pixels and zoomed
  // by CSS, so what shows is the screen's size at every stop and the canvas sizes itself from its layout. (A
  // transform would scale the on-screen rect the canvas measures itself by, and the canvas would be scaled twice.)
  const paneLayout = isPaneMode && wrapper.width > 0
    ? { width: Math.max(wrapper.width / viewportZoom, viewportPaneMinWidthPx), height: wrapper.height / viewportZoom }
    : null;

  return (
    <div className="flex flex-1 overflow-hidden relative">
      {/* Left: Parametric Studio Tabs */}
      {showStudio && <StudioTabs />}

      {/* Center: 3D React Three Fiber Viewport. `isolate` makes it its own stacking context: the axis compass's
          end caps are drei `Html` overlays with very large z-indices, which must order only against the
          viewport's own content, never above the app's modals or an error overlay.
          ALWAYS MOUNTED: the case is built by the halves in this pane, and an export asks them for it. On a screen
          that shows one pane at a time the viewport stays behind the studio at its full size, unseen and untouched,
          so the builders live and the canvas keeps the size it is shown at. */}
      {(
        <main
          data-info-popover-anchor
          aria-hidden={!showViewport}
          className={`isolate overflow-hidden ${showViewport ? 'flex-1 h-full relative' : 'absolute inset-0 invisible pointer-events-none'}`}
        >
          <div ref={viewportScrollRef} data-viewport-scroll className="w-full h-full overflow-hidden">
            {/* On a phone the pane is zoomed as one (the pad's minus and plus), the canvas and every overlay in it
                together; the header above keeps its size. */}
            {paneLayout ? (
              <div
                data-viewport-pane
                style={{ width: paneLayout.width, height: paneLayout.height, zoom: viewportZoom }}
              >
                {canvas}
              </div>
            ) : (
              <div data-viewport-pane className="h-full" style={{ width: '100%' }}>
                {canvas}
              </div>
            )}
          </div>
          <Toast />
        </main>
      )}

      {/* Touch-only D-pad: pans whichever pane is showing, flips panes */}
      <MobileDpadNavigator />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <PaneProvider>
      {/* The visible height (`100dvh`), not `h-screen` (100vh is the toolbar-hidden height on a phone, so the
          scrolling panels' ends would sit under the browser's toolbar). */}
      <div className="flex flex-col h-[100dvh] w-screen bg-void text-pastel overflow-hidden">
        {/* Top Navigation & App Header */}
        <AppHeader />

        {/* Main Studio Viewport Workspace */}
        <StudioViewportRow />
      </div>
    </PaneProvider>
  );
};
