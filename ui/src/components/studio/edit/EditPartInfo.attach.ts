/**
 * EditPartInfo.attach -- the part-info card's Auto Attach: the selected wall part's seat found once
 * (`autoAttachSeat`, `mountToWall.attach.ts`: the nearest wall, slid to where the most pads join), written through the
 * store's seat setter as the gizmo's moves are (`setPartSeat`, by the header's edit scope), so it is one undo step and
 * saves as any move; the app's toast says where it went and how many pads joined, or why it did not move.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useKeyboardStore } from '@/stores/keyboardStore';
import { showToast } from '@/components/common/Toast';
import { partNameOn } from '@/data/wallPartKinds';
import type { SelectedPart } from '@/types/keyboardTypes.partSeat';
import { autoAttachNotice, autoAttachSeat } from '@/components/viewport/mountToWall/mountToWall.attach';

/** AUTO ATTACH on `part`: its seat written where one is found, the toast shown; the toast's text is returned. */
export function autoAttachPart(part: SelectedPart): string {
  const store = useKeyboardStore.getState();
  const found = autoAttachSeat(store, part);
  if (!('why' in found)) store.setPartSeat(part, found.seat, store.activeBorderSide);
  const notice = autoAttachNotice(partNameOn(store.parts, part.id, part.side) || part.id, found);
  showToast(notice.failed ? 'failed' : 'saved', notice.text);
  return notice.text;
}
