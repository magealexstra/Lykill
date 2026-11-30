/**
 * craftPanel.adds.ts -- a craft's source for the one overlay of plus and delete buttons (`AdjacencyOverlay.source.ts`,
 * drawn by `AdjacencyOverlay.view.tsx` in each panel's drawn frame, `craftPanel.scene.tsx`), and the `+`/`=` shortcut's
 * first plus on a craft (`performFirstCraftAdd`).
 *
 * THE PLUS: a craft has no grid, so it places by the MX pitch (19.05, `switchPitchMm('MX')`). For each direction, in
 * the overlay's order (above, below, left, right in the frame the Nudge Frame selector names: Panel the panel's axes,
 * Part each switch's own, turned by its yaw, `craftShiftOf`), every switch of the selection set (`craftGroupIdsOf`)
 * offers a new switch one pitch over, a copy of it (its standard, socket, cap style, cap size and yaw). A new switch is
 * dropped where a switch already stands, or another new one of the same plus, within half a pitch on both axes of its
 * frame (THE HALF-PITCH TEST the craft's scopes read, `isWithinHalfPitch`). The plus is offered where any are left: it
 * stands over their middle, in the panel's plane, lifted `MARKER_LIFT_MM` along the panel's normal; a click adds them
 * all in one undo step and they become the selection (`addCraftSwitchCopies`). A part that is no switch offers no
 * plus. What a new switch strikes is the collision check's to name (`craftBox.clearance.ts`), never the plus's.
 *
 * THE DELETE takes the whole selection set through the craft's own delete (handed in, `deleteCraftGroup`). It stands
 * at a free corner of a part of the set, the anchor's first, by the keyboard's rule (`chooseDeleteHome`, then
 * `diagonalDeleteHome`), every part of the panel a body its corners clear.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { craftGroupIdsOf, useCraftStore } from '@/stores/craftStore';
import { craftFramedIn, isWithinHalfPitch, type CraftScopeFrame } from '@/stores/craftStore.scope';
import { isSmidSwitch, type LykillSmid, type SmidBoxFace } from '@/types/lykillSmid';
import { switchPitchMm } from '@/data/keyPitch';
import { addCraftSwitchCopies, craftShiftOf } from '@/components/studio/craft/craftPlacing';
import { panelOf, type CraftSwitchCopy } from '@/components/studio/craft/craftPartEdits';
import { craftPartPlaceOf } from './craftPanel.corner';
import {
  ADD_DIRECTION_ORDER, useAddButtonsDrawn, type AddDirection, type AdjacencyAddSource, type OverlayPlus, type OverlayPoint,
} from '../AdjacencyOverlay.source';
import { MARKER_LIFT_MM, diagonalDeleteHome } from '../AdjacencyOverlay.placement';
import { chooseDeleteHome, keyCornerOrder, type DeleteHomeNode } from '../adjacencySolver/adjacencySolver.deleteHome';
import { performFirstAdd } from '../AdjacencyOverlay.firstAdd';

/** Each direction's step in its frame, in pitches along x and y. */
const STEP: Readonly<Record<AddDirection, readonly [number, number]>> = {
  above: [0, 1], below: [0, -1], left: [-1, 0], right: [1, 0],
};

/** The corner order a craft's delete tries: a craft has no hands, so every part is a left half's key (as its switches
 * are drawn). */
const CRAFT_SIDE = 'left';

const radOf = (deg: number): number => (deg * Math.PI) / 180;

/** One plus of a craft's selection set: its direction, the new switches it adds, and where it stands on the panel. */
export interface CraftAddPlan {
  direction: AddDirection;
  copies: CraftSwitchCopy[];
  position: OverlayPoint;
}

/** THE PLUS (see the header): every plus the set `ids` of panel `face` of `file` offers in `frame`, in the overlay's
 * order; a direction with no new switch left is absent. */
export function craftAddPlansOf(file: LykillSmid, face: SmidBoxFace, ids: readonly string[], frame: CraftScopeFrame): CraftAddPlan[] {
  const parts = panelOf(file, face).parts;
  const standing = parts.filter(isSmidSwitch).map((p) => craftPartPlaceOf(file, face, p));
  const parents = ids.flatMap((id) => parts.filter((p) => p.id === id).filter(isSmidSwitch));
  const pitch = switchPitchMm('MX');
  const nudgeFrame = frame === 'part' ? 'part' : 'board';
  return ADD_DIRECTION_ORDER.flatMap((direction) => {
    const [ux, uy] = STEP[direction];
    const copies: CraftSwitchCopy[] = [];
    for (const parent of parents) {
      const from = craftPartPlaceOf(file, face, parent);
      const shift = craftShiftOf({ part: parent, place: from }, nudgeFrame, { x: ux * pitch.x, y: uy * pitch.y });
      const place = { x: from.x + shift.x, y: from.y + shift.y, yawDeg: from.yawDeg };
      const framed = craftFramedIn(frame === 'part' ? radOf(from.yawDeg) : 0);
      const at = framed(place.x, place.y);
      const isTaken = [...standing, ...copies.map((c) => c.place)].some((q) => {
        const there = framed(q.x, q.y);
        return isWithinHalfPitch(at, there, 'along') && isWithinHalfPitch(at, there, 'across');
      });
      if (!isTaken) copies.push({ parentId: parent.id, place });
    }
    if (copies.length === 0) return [];
    const mean = (axis: 'x' | 'y') => copies.reduce((sum, c) => sum + c.place[axis], 0) / copies.length;
    return [{ direction, copies, position: [mean('x'), mean('y'), MARKER_LIFT_MM] }];
  });
}

/** THE DELETE's home (see the header) for the set `ids` of panel `face` of `file`; null for a set the panel does not
 * hold. */
export function craftDeleteHomeOf(file: LykillSmid, face: SmidBoxFace, ids: readonly string[]): OverlayPoint | null {
  const nodes = panelOf(file, face).parts.map((p): DeleteHomeNode => {
    const at = craftPartPlaceOf(file, face, p);
    return { keyId: p.id, position: [at.x, at.y, 0], rotation: [0, 0, radOf(at.yawDeg)] };
  });
  const tries = ids.flatMap((id) => nodes.filter((n) => n.keyId === id).map((anchor) => ({ anchor, corners: keyCornerOrder(CRAFT_SIDE) })));
  if (tries.length === 0) return null;
  const pitch = switchPitchMm('MX');
  const home = chooseDeleteHome([tries[0], ...tries.slice(1)], nodes, pitch, MARKER_LIFT_MM, []);
  return diagonalDeleteHome(home, nodes, CRAFT_SIDE, pitch);
}

/** The pluses of the craft's selection as the store holds it now, on its chosen panel; null with no file or nothing
 * selected. */
function craftAddPlansNow(): { face: SmidBoxFace; parentCount: number; plans: CraftAddPlan[] } | null {
  const s = useCraftStore.getState();
  const file = s.open?.file;
  const ids = craftGroupIdsOf(s);
  if (!file || ids.length === 0) return null;
  const parentCount = panelOf(file, s.chosenPanel).parts.filter((p) => ids.includes(p.id) && isSmidSwitch(p)).length;
  return { face: s.chosenPanel, parentCount, plans: craftAddPlansOf(file, s.chosenPanel, ids, s.frame) };
}

/** The plus in `direction` performed: planned again on the selection as it stands, as the keyboard's add plans its
 * cells again, and its new switches added. */
function performCraftAdd(direction: AddDirection): void {
  const now = craftAddPlansNow();
  const plan = now?.plans.find((p) => p.direction === direction);
  if (now && plan) addCraftSwitchCopies(now.face, plan.copies);
}

/** The `+`/`=` shortcut on a craft: its first plus (`performFirstAdd`), or the toast's reason. */
export function performFirstCraftAdd(): void {
  const now = craftAddPlansNow();
  const first = now?.plans[0];
  performFirstAdd(now && first ? () => addCraftSwitchCopies(now.face, first.copies) : null, () => (
    now === null ? 'no part is selected'
      : now.parentCount === 0 ? 'the selection holds no switch'
        : 'a switch stands one MX pitch over from every switch of the selection, on every side'
  ));
}

/** A CRAFT'S SOURCE for panel `face`'s overlay: the selection set's pluses (`craftAddPlansOf`) and its delete, `remove`
 * the craft's delete of the set. The set is held on the chosen panel alone. */
export function useCraftAddSource(face: SmidBoxFace, remove: () => void): AdjacencyAddSource {
  const draws = useAddButtonsDrawn();
  const file = useCraftStore((s) => s.open?.file ?? null);
  const chosenPanel = useCraftStore((s) => s.chosenPanel);
  const ids = useCraftStore(useShallow(craftGroupIdsOf));
  const frame = useCraftStore((s) => s.frame);
  const editing = useCraftStore((s) => s.history.transactionBase !== null);
  const heldFile = file !== null && chosenPanel === face && ids.length > 0 ? file : null;
  const home = useMemo(() => (draws && heldFile ? craftDeleteHomeOf(heldFile, face, ids) : null), [draws, heldFile, face, ids]);
  const pluses = (): OverlayPlus[] => (heldFile === null ? [] : craftAddPlansOf(heldFile, face, ids, frame)).map((plan) => ({
    key: `craft_add_${plan.direction}`, position: plan.position, add: () => performCraftAdd(plan.direction),
  }));
  return { held: heldFile !== null, editing, pluses, remove: home === null ? null : { key: 'craft_delete', position: home, remove } };
}
