/**
 * The canvas shell's overlay row, shared by the keyboard scene and the craft scene: the row along the viewport's top
 * edge with a card naming what is open on the left, the collisions bar in the centre and the layer buttons on the
 * right. The row owns where its three parts stand and how wide each may grow; each scene gives what stands in them.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';

interface CanvasShellOverlayRowProps {
  /** What is open, laid out by the scene; it stands in the row's card. Absent: no card, and the centre takes its room. */
  left?: React.ReactNode;
  /** The collisions bar (a `GeometryHealthBanner` given `fitsBar`) and anything that opens under the row beside it. */
  centre: React.ReactNode;
  /** The layer buttons. */
  right: React.ReactNode;
}

/**
 * THE ROW FITS ITS PANE, one row at every width, nothing pushed past the pane's edge. The right part keeps its width.
 * The centre takes the room between the other two: the collisions bar's summary line is the first thing cut short,
 * and its status and its arrow are never cut. The left card takes up to two fifths of the row, its content wraps
 * inside it, and it gives up width in turn once the collisions bar is down to its status. Every width is a share of
 * the row, never of the screen: the pane is only part of the screen. The row is the positioned ancestor of what hangs
 * under it (the open collisions drawer, the keyboard's heat-map legend), centred in it, so opening one moves nothing;
 * for that the centre's wrapper is not positioned, and nothing the scene puts between it and those may be.
 */
export const CanvasShellOverlayRow: React.FC<CanvasShellOverlayRowProps> = ({ left, centre, right }) => (
  <div className="absolute top-3 left-3 right-3 z-30 flex items-start justify-between gap-3 pointer-events-none">
    {left !== undefined && left !== null && (
      <div className="pointer-events-auto shrink min-w-min max-w-[40%] bg-card/85 backdrop-blur-md px-3.5 py-2 rounded-xl border border-glacier/25 shadow-nordic">
        {left}
      </div>
    )}

    <div className="pointer-events-auto flex flex-1 min-w-min items-start justify-center gap-3 flex-wrap">
      {centre}
    </div>

    <div className="pointer-events-auto flex-shrink-0">
      {right}
    </div>
  </div>
);
