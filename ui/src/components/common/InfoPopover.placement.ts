/**
 * Where a floating card opens: the info cards' placement: 24 px inside
 * the 3D viewport's left edge, vertically centred on it; the window stands in when no viewport is mounted.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** The card's inset from the viewport element's left edge, px. */
export const CARD_INSET_PX = 24;

/** The gap kept between the edit bar's right edge and a card that slides clear of it, px. */
const BAR_GAP_PX = 12;

/**
 * The card's fixed-position left/top: 24 px inside the 3D viewport element's left edge (the element carrying
 * `data-info-popover-anchor`, App.tsx's `<main>`), vertically centred on it. With no viewport mounted (pane
 * mode) the window stands in for it. The edit bar stands against that same edge (the element carrying
 * `data-edit-bar`, mounted only while the canvas shows it); when it is there the card slides right until it clears
 * the bar, so a card never covers it.
 */
export function measureCardPosition(cardHeightPx: number): { left: number; top: number } {
  const anchor = document.querySelector('[data-info-popover-anchor]');
  const rect = anchor?.getBoundingClientRect();
  const insetLeft = (rect ? rect.left : 0) + CARD_INSET_PX;
  const barRight = document.querySelector('[data-edit-bar]')?.getBoundingClientRect().right;
  const left = barRight === undefined ? insetLeft : Math.max(insetLeft, barRight + BAR_GAP_PX);
  const centreY = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
  return { left, top: centreY - cardHeightPx / 2 };
}
