/**
 * craftPanel.taps.ts -- the taps of the craft scene, read by the one pointer seat every pickable wears
 * (`keyModels.keyPointer.ts`): a mouse click that is short and still, or a finger tap, on a panel chooses it and on a
 * part selects it alone, and either opens the Edit menu (the one opener the keyboard's taps call); a Ctrl-click (or
 * Cmd-click) on a part adds it to the group or takes it out (`toggleGroupPart`, THE GROUP in `craftStore.ts`), the
 * gesture keys use; a right-click on a part of the group opens the viewport's right-click menu on the group (Edit,
 * Delete), on any other part selects it first; a tap on nothing lets the group go. A gizmo press, drag or release never
 * chooses or selects (`SelectionGizmo.clickGuard.ts`). The Del key (the one hotkey handler, `useViewportHotkeys.ts`) and
 * the menu's Delete take every part of the group off its panel in one undo step (`deleteCraftGroup`).
 *
 * THE STACK PICK (`stackPickOf`): a tap on a part reads every part under the pointer, nearest first (each part's group
 * carries its id, `CRAFT_PART_ID_KEY`). A tap selects the nearest, and a tap again on the same place the one under the
 * selected part, round to the nearest after the last, so every part stacked there can be selected. A right-click
 * selects the part it is on. A part whose model is its mount (a fan socket, a battery holder) has no solid of its own,
 * the panel drawing the mount as its socket: it is tapped by an unseen box round the mount (`craftMountTapBoxOf`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useCallback, useRef } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { mountFileInSeated } from '../mountToWall/mountToWall.seat';
import type { FaceplateOption } from '../mountToWall/mountToWall.faceplate';
import { craftGroupIdsOf, useCraftStore } from '@/stores/craftStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import type { SmidBoxFace } from '@/types/lykillSmid';
import { craftPartOf, withPartsRemoved } from '@/components/studio/craft/craftPartEdits';
import { isGizmoClickGuarded } from '../SelectionGizmo';
import { useKeyPointerHandlers } from '../keyModels/keyModels.keyPointer';
import { isTouchEvent } from '../touchTap';

/** The key a craft part's group carries its id under (its `userData`), read off the hits under the pointer. */
export const CRAFT_PART_ID_KEY = 'craftPartId';

/** How far the tap box of a part whose model is its mount stands out past the mount's box all round, mm: its face stands
 * proud of the panel's face the mount is flush with, so the pointer's ray meets the part before the panel. */
const TAP_BOX_PROUD_MM = 0.1;

/** The tap box of a part whose model is its mount (`option.glbPath` ''; the panel draws the mount as its socket): the
 * mount's box grown `TAP_BOX_PROUD_MM` all round, its centre's frame in the part's seated frame and its size. */
export function craftMountTapBoxOf(option: FaceplateOption): { matrix: THREE.Matrix4; size: THREE.Vector3 } {
  const { min, max } = option.mount.boxMm;
  const centre = new THREE.Matrix4().makeTranslation((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
  const size = new THREE.Vector3(max[0] - min[0], max[1] - min[1], max[2] - min[2]).addScalar(2 * TAP_BOX_PROUD_MM);
  return { matrix: mountFileInSeated(option).multiply(centre), size };
}

/** The craft parts under the pointer of event `e`, nearest first, each once. */
function partsUnder(e: ThreeEvent<MouseEvent> | ThreeEvent<PointerEvent>): string[] {
  const ids: string[] = [];
  for (const hit of e.intersections) {
    const id: unknown = hit.eventObject.userData[CRAFT_PART_ID_KEY];
    if (typeof id === 'string' && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/** THE STACK PICK (see the header): the part a tap on the parts `under` the pointer (nearest first) selects, the part
 * `selectedId` selected now; null for none under it. */
export function stackPickOf(under: readonly string[], selectedId: string | null): string | null {
  if (under.length === 0) return null;
  const at = selectedId === null ? -1 : under.indexOf(selectedId);
  return under[(at + 1) % under.length];
}

/** The pointer handlers of a panel (`partId` null) or of a part on it: the tap chooses the panel, selects the part alone
 * (or none; of parts stacked under the pointer, THE STACK PICK's) and opens the Edit menu; a Ctrl-click on a part adds it
 * to the group or takes it out; a right-click on a part opens the right-click menu on the group. */
export function useCraftTap(face: SmidBoxFace, partId: string | null) {
  // The parts under the pointer while a tap is read; empty otherwise, when the tap takes the part itself.
  const under = useRef<readonly string[]>([]);
  const tap = useCallback((_id: string, isCtrl?: boolean) => {
    if (isGizmoClickGuarded()) return;
    const { open, selectedPartId, choosePanel, toggleGroupPart } = useCraftStore.getState();
    // A Ctrl-click takes the part it is on, never one stacked under it.
    if (isCtrl && partId !== null) {
      toggleGroupPart(face, partId);
      useKeyboardStore.getState().openEditMenu();
      return;
    }
    const picked = partId === null ? null : stackPickOf(under.current.length > 0 ? under.current : [partId], selectedPartId);
    // A part stacked under this one may stand on another panel: that panel is chosen with it.
    const pickedFace = picked === null || !open?.file ? face : craftPartOf(open.file, picked)?.face ?? face;
    choosePanel(pickedFace, picked);
    useKeyboardStore.getState().openEditMenu();
  }, [face, partId]);
  const handlers = useKeyPointerHandlers(partId ?? `panel-${face}`, 'left', tap, undefined, undefined, partId === null ? undefined : {
    target: { kind: 'craftPart', partId },
    held: () => craftGroupIdsOf(useCraftStore.getState()).includes(partId),
  });
  if (partId === null) return handlers;
  return {
    ...handlers,
    onClick: (e: ThreeEvent<MouseEvent>) => {
      under.current = partsUnder(e);
      handlers.onClick(e);
      under.current = [];
    },
    onPointerUp: (e: ThreeEvent<PointerEvent>) => {
      // A finger's tap is read on its pointer-up; a mouse's on its click, and its right button selects the part itself.
      under.current = isTouchEvent(e.nativeEvent) ? partsUnder(e) : [];
      handlers.onPointerUp(e);
      under.current = [];
    },
  };
}

/** A click or a tap on nothing: the group let go, the panel kept. */
export function letCraftPartGo(): void {
  if (isGizmoClickGuarded()) return;
  const { chosenPanel, choosePanel } = useCraftStore.getState();
  choosePanel(chosenPanel, null);
}

/** Every part of the group taken off its panel, one undo step of the craft's history, and let go; nothing with none
 * selected. */
export function deleteCraftGroup(): void {
  const store = useCraftStore.getState();
  const file = store.open?.file;
  const ids = craftGroupIdsOf(store);
  const held = file && ids.length > 0 ? craftPartOf(file, ids[0]) : null;
  if (!file || held === null) return;
  store.editFile(withPartsRemoved(file, held.face, ids));
  store.choosePanel(held.face, null);
}
