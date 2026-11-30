/**
 * KeymapOverlay.placement -- where the overlay stands: across the top of the 3D viewport (the element carrying
 * `data-info-popover-anchor`, the same one the info cards are placed against), the window standing in when none is
 * mounted. Followed as the window or the viewport resizes.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useLayoutEffect, useState } from 'react';

interface OverlayBox {
  left: number;
  top: number;
  width: number;
}

function measure(): OverlayBox {
  const rect = document.querySelector('[data-info-popover-anchor]')?.getBoundingClientRect();
  return rect ? { left: rect.left, top: rect.top, width: rect.width } : { left: 0, top: 0, width: window.innerWidth };
}

export function useOverlayBox(): OverlayBox {
  const [box, setBox] = useState<OverlayBox>(measure);
  useLayoutEffect(() => {
    const place = () => setBox(measure());
    place();
    window.addEventListener('resize', place);
    const anchor = document.querySelector('[data-info-popover-anchor]');
    const observer = new ResizeObserver(place);
    if (anchor) observer.observe(anchor);
    return () => {
      window.removeEventListener('resize', place);
      observer.disconnect();
    };
  }, []);
  return box;
}
