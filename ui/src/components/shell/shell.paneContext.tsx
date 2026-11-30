/**
 * Shell pane context.
 *
 * In pane mode (`usePaneMode`, coarse pointer) the shell shows one pane at a
 * time: the studio panel or the 3D viewport. `activePane` is local React
 * state owned here, provided from `App`, never a persisted store field --
 * which pane is showing is not part of the saved project.
 *
 * `studioScrollRef` points at the studio tab-content scroll `div`
 * (`StudioTabs.tsx`'s tab-content panel) and `viewportScrollRef` at the
 * viewport pane's own scroll wrapper (`App.tsx`'s `StudioViewportRow`) so
 * `MobileDpadNavigator`'s arrows can pan whichever pane is showing without
 * the navigator and the pane owners importing one another. `headerScrollRef`
 * points at `AppHeader`'s own scroll container: the header sits above both
 * panes, clipped by the shell's root `overflow-hidden`, so it pans in step
 * with the shown pane's horizontal panning.
 *
 * `headerContentWidth`: the header's own measured natural content width,
 * written by `AppHeader` from a `ResizeObserver` on its unclipped inner row.
 * The viewport pane's layout width is derived from it (`App.tsx`), and the
 * viewport's horizontal scroll mirrors the header's `scrollLeft` one-for-one
 * (`MobileDpadNavigator`): one measured width, one scroll position, so the
 * header and the viewport's own top modules reach their edges on the same
 * press.
 */

import React, { createContext, useContext, useMemo, useRef, useState } from 'react';

type ShellPane = 'studio' | 'viewport';

interface PaneContextValue {
  activePane: ShellPane;
  setActivePane: (pane: ShellPane) => void;
  studioScrollRef: React.RefObject<HTMLDivElement>;
  viewportScrollRef: React.RefObject<HTMLDivElement>;
  headerScrollRef: React.RefObject<HTMLElement>;
  headerContentWidth: number;
  setHeaderContentWidth: (width: number) => void;
}

const PaneContext = createContext<PaneContextValue | null>(null);

/** The shown pane for the dev channel: read and set outside React, through the provider's own setter. */
export const paneChannel: { get: () => ShellPane; set: (pane: ShellPane) => void } = {
  get: () => 'studio',
  set: () => undefined,
};

export const PaneProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activePane, setActivePane] = useState<ShellPane>('studio');
  paneChannel.get = () => activePane;
  paneChannel.set = setActivePane;
  const [headerContentWidth, setHeaderContentWidth] = useState(0);
  const studioScrollRef = useRef<HTMLDivElement>(null);
  const viewportScrollRef = useRef<HTMLDivElement>(null);
  const headerScrollRef = useRef<HTMLElement>(null);

  const value = useMemo<PaneContextValue>(
    () => ({
      activePane,
      setActivePane,
      studioScrollRef,
      viewportScrollRef,
      headerScrollRef,
      headerContentWidth,
      setHeaderContentWidth,
    }),
    [activePane, headerContentWidth]
  );

  return <PaneContext.Provider value={value}>{children}</PaneContext.Provider>;
};

/** Throws outside `PaneProvider`: `App` always mounts one at the shell root. */
export function usePaneContext(): PaneContextValue {
  const context = useContext(PaneContext);
  if (!context) {
    throw new Error('usePaneContext must be used within a PaneProvider');
  }
  return context;
}
