/**
 * Shell pointer hooks.
 *
 * `useCoarsePointer` tracks whether the primary pointer is coarse (touch), so
 * touch-only chrome like `MobileDpadNavigator` never renders on a mouse/trackpad
 * desktop. Pane mode is the coarse pointer, with no width test: a touch tablet
 * also gets one pane at a time.
 */

import { useEffect, useState } from 'react';

const COARSE_POINTER_QUERY = '(pointer: coarse)';

function readCoarsePointer(): boolean {
  return window.matchMedia(COARSE_POINTER_QUERY).matches;
}

/** True when the primary pointer is coarse (touch), tracked live on change. */
export function useCoarsePointer(): boolean {
  const [isCoarse, setIsCoarse] = useState<boolean>(readCoarsePointer);

  useEffect(() => {
    const mql = window.matchMedia(COARSE_POINTER_QUERY);
    const handleChange = () => setIsCoarse(mql.matches);
    handleChange();
    mql.addEventListener('change', handleChange);
    return () => mql.removeEventListener('change', handleChange);
  }, []);

  return isCoarse;
}

/**
 * True when the shell should show one pane at a time (the studio panel or the
 * viewport, full-width) instead of the side-by-side desktop layout. The same
 * value as `useCoarsePointer`, named for the layout question its callers
 * (`App`, `StudioTabs`, `AppHeader`) ask.
 */
export function usePaneMode(): boolean {
  return useCoarsePointer();
}
