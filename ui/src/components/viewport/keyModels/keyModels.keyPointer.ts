/**
 * The pointer handlers every pickable wears (a key, a trackball, an encoder, a part, a PCB's marks, a craft's panels and
 * parts): a mouse click selects (ctrl or meta adds to the selection) and a finger tap selects (`touchTap.ts`: Fiber
 * drops a tap that rolled more than 2 px, so on touch the tap is read from pointer-down and pointer-up and the click
 * ignores touch). While the Assign panel shows with a group armed the click assigns the key, and with a Match armed a
 * click on a key or a part (`matchTarget` given) is its target (`useAssignAwareSelect`).
 * A group that is a member of the selection (`inSelection` given) arms the direct drag on a mouse press
 * (`SelectionGizmo.directDrag.ts`): a left drag from it moves the selection, selecting it first when it is not in it;
 * never while a Match or an Assign group is armed, where the press is that click alone.
 *
 * THE RIGHT-CLICK opens the menu (`KeyEditWindow.store.ts`) on the thing under the pointer: a key or a part by
 * `matchTarget`, else the `menu` seat given. It is read on the right button's POINTER-UP, the press short and still as a
 * click is (`CLICK_MAX_MS`, `CLICK_MAX_TRAVEL_PX`): the browser's contextmenu can fire on the press, and a right drag
 * orbits the camera and never opens it. A right-click on a member of the selection acts on the whole selection; on
 * anything else it selects that thing first (a thing the selection refuses, a key on a half the edit scope leaves out,
 * opens nothing).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useRef } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import { useAssignAwareSelect } from '@/stores/assignStore.edits';
import { useAssignStore } from '@/stores/assignStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import type { SelectionMember } from '@/types/keyboardTypes.selectionSet';
import { isTouchEvent, useTouchTap } from '../touchTap';
import { isGizmoClickGuarded } from '../SelectionGizmo/SelectionGizmo.clickGuard';
import { armDirectDrag } from '../SelectionGizmo/SelectionGizmo.directDrag';
import { useKeyEditWindowStore, type PickMenuTarget } from '../KeyEditWindow/KeyEditWindow.store';

/** A mouse press is a click only when it is short (under this many ms) and still (at most the px below). */
const CLICK_MAX_MS = 300;
const CLICK_MAX_TRAVEL_PX = 4;

/** The mouse's right button. */
const RIGHT_BUTTON = 2;

/** The right-click's seat on a pickable `matchTarget` does not name: what the menu opens on, and whether the thing is
 * in the selection now (absent: `inSelection`). */
export interface PickMenuSeat {
  target: PickMenuTarget;
  held?: () => boolean;
}

/** The menu's target a key or a part names by its member. */
function menuTargetOf(member: SelectionMember | undefined): PickMenuTarget | null {
  if (!member) return null;
  return member.kind === 'part' ? { kind: 'part', id: member.id, side: member.side } : { kind: 'key', keyId: member.id };
}

export function useKeyPointerHandlers(
  keyId: string,
  side: string,
  onSelectKey: (keyId: string, isCtrl?: boolean) => void,
  inSelection?: () => boolean,
  matchTarget?: SelectionMember,
  menu?: PickMenuSeat,
) {
  const onSelect = useAssignAwareSelect(onSelectKey, side, matchTarget);
  const touchTap = useTouchTap(() => onSelect(keyId, false));
  const downAt = useRef(0);
  // The right button's press: where and when, for the pointer-up that may open the menu.
  const rightDown = useRef<{ x: number; y: number; at: number } | null>(null);
  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    downAt.current = performance.now();
    const n = e.nativeEvent;
    rightDown.current = n.pointerType === 'mouse' && n.button === RIGHT_BUTTON ? { x: n.clientX, y: n.clientY, at: downAt.current } : null;
    touchTap.onPointerDown(e);
    // With a Match armed the next press picks its target, and with an Assign group armed it assigns the key: no drag
    // starts from it, so a press that travels never moves the selection while a pick or an assignment is armed.
    const assign = useAssignStore.getState();
    if (inSelection && !useKeyboardStore.getState().armedMatch && !(assign.open && assign.armed)) {
      armDirectDrag(e.nativeEvent, { kind: 'selection', isSelected: inSelection, select: (additive) => onSelect(keyId, additive) });
    }
  };
  const onPointerUp = (e: ThreeEvent<PointerEvent>) => {
    touchTap.onPointerUp(e);
    const down = rightDown.current;
    const n = e.nativeEvent;
    if (!down || n.button !== RIGHT_BUTTON) return;
    rightDown.current = null;
    e.stopPropagation();
    const target = menu?.target ?? menuTargetOf(matchTarget);
    if (!target || isGizmoClickGuarded()) return;
    // A right drag (the camera's orbit) or a long press is not a click.
    if (Math.hypot(n.clientX - down.x, n.clientY - down.y) > CLICK_MAX_TRAVEL_PX || performance.now() - down.at > CLICK_MAX_MS) return;
    const held = menu?.held ?? inSelection;
    if (held && !held()) {
      onSelectKey(keyId, false);
      if (!held()) return;
    }
    useKeyEditWindowStore.getState().openMenu(target, n.clientX, n.clientY);
  };
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    // A gizmo press, drag or release never selects the key behind the handle.
    if (isGizmoClickGuarded()) return;
    if (isTouchEvent(e.nativeEvent as unknown as { pointerType?: string })) return;
    // An orbit drag that began over the key, or a long press, is not a click.
    if (e.delta > CLICK_MAX_TRAVEL_PX || performance.now() - downAt.current > CLICK_MAX_MS) return;
    onSelect(keyId, Boolean(e.nativeEvent.ctrlKey || e.nativeEvent.metaKey || e.ctrlKey || e.metaKey));
  };
  return { ...touchTap, onPointerDown, onPointerUp, onClick };
}
