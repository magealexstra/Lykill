/**
 * GeometryHealthBanner.easeBar.ts -- the Ease the bar of a Square the Top bar's card (`LineFix` `ease_bar`): one press
 * moves that bar's Fine Tune easing 5 points toward less easing, its own place, through the write the Square the Top
 * card's Fine Tune slider makes (`writeSquareFine`), one undo step. At the bottom of that slider's range it changes
 * nothing and says so. Either way a toast follows. The plate rebuilds as it does when the slider moves; nothing here
 * searches or rebuilds.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { showToast } from '@/components/common/Toast';
import { writeSquareFine } from '@/components/studio/plate/SquareTopCard.fineTune';
import { SQUARE_FINE_LIMITS } from '@/components/viewport/sculpted/sculptedPlate';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { SQUARE_BAR_LABELS, type SquareBarName } from '@/types/keyboardTypes.sculptedEdits';

/** How far one press moves the bar's easing fine tune, in percent of travel. */
const EASE_BAR_STEP_PCT = 5;

/** One press of Ease the bar for `bar`: its easing fine tune down one step, held at the bottom of the slider's range. */
export function easeBarOnce(bar: SquareBarName): void {
  const label = SQUARE_BAR_LABELS[bar];
  const bottom = -SQUARE_FINE_LIMITS.easePct;
  const now = useKeyboardStore.getState().sculptedSquareFine[bar].easePct;
  if (now <= bottom) {
    showToast('failed', `${label}: easing fine tune is at ${bottom}%, the bottom of its slider; there is no further to go`);
    return;
  }
  const next = Math.max(bottom, now - EASE_BAR_STEP_PCT);
  writeSquareFine(bar, { easePct: next });
  showToast('saved', `${label}: easing fine tune now ${next}%. It is the board's setting for every hand size; only the hand shown has been rebuilt`, 6000);
}
