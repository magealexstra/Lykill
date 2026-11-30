/**
 * Live bottom gap between the layout viewport and the visual viewport.
 *
 * The shell lays out at `h-screen` (100vh, the layout viewport, effectively
 * the browser's largest viewport). On Android Chrome, tapping the page can
 * surface the browser's own chrome or the system navigation bar (back, home,
 * recent apps) as an overlay: `window.innerHeight` does not change, but
 * `window.visualViewport` shrinks and/or shifts (`offsetTop`) to describe the
 * area that is actually visible and not covered. The difference between the
 * two is exactly the height of whatever is now covering the bottom of the
 * page -- the gap the mobile D-pad needs to ride above.
 *
 * Tracked on the visual viewport's own `resize` and `scroll` events, not
 * `window`'s: `window` does not fire when only the visual viewport changes,
 * and `offsetTop` (the visual viewport's own scroll position within the
 * layout viewport) changes on the visual viewport's `scroll` event.
 *
 * Reads 0 when the webview has no `visualViewport`: the pad combines this
 * with a fixed floor (about 3vh) so it still clears a bar it cannot track.
 */

import { useEffect, useState } from 'react';

function readBottomGap(): number {
  if (!window.visualViewport) {
    return 0;
  }
  const vv = window.visualViewport;
  const gap = window.innerHeight - (vv.height + vv.offsetTop);
  return gap > 0 ? gap : 0;
}

/** Live px gap between `window.innerHeight` and the visible visual viewport. */
export function useVisualViewportBottomGap(): number {
  const [gap, setGap] = useState<number>(readBottomGap);

  useEffect(() => {
    if (!window.visualViewport) {
      return;
    }
    const vv = window.visualViewport;
    const handleChange = () => setGap(readBottomGap());
    handleChange();
    vv.addEventListener('resize', handleChange);
    vv.addEventListener('scroll', handleChange);
    return () => {
      vv.removeEventListener('resize', handleChange);
      vv.removeEventListener('scroll', handleChange);
    };
  }, []);

  return gap;
}
