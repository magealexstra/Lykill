/**
 * lykillApi.holes.ts -- the dev API's Cutter: `holes` reads the project's holes, the chip's next one, the selection and
 * each half's surfaces as built (`holes/holes.frames.ts`), with the bar's lines on a hole that cuts nothing; `hole`
 * does what the chip, the dot and the gizmo do, headless:
 *   hole add <plate|wall|base> <circle|square> <size> [x y [height]] [left|right]   `addHole` on the halves in scope
 *        (one half named puts it there alone), at x, y (a wall hole: the wall's point nearest it, `height` mm over the
 *        floor), or where the chip starts a new hole's dot with no place given; selected
 *   hole select left|right <id>        `selectHole` (a tap on the dot), the Edit menu opened
 *   hole move <x> <y> [height]         `moveHole` of the selected hole (the gizmo's or the dot's release)
 *   hole size <mm> | shape <circle|square>   the chip's slider or shape on the selected hole
 *   hole remove                        the chip's Remove on the selected hole
 * `craft hole` does the same on the open craft's chosen panel (`craft select <panel>` first), each act one undo step of
 * the craft's history:
 *   craft hole add <circle|square> <size> [x y]   the card's Place Hole on the chosen panel at its centre, or at x, y;
 *        selected
 *   craft hole select <id>             a tap on the dot (its panel chosen), the Edit menu opened
 *   craft hole move <x> <y>            the selected hole at x, y on its panel (the gizmo's or the dot's release)
 *   craft hole size <mm> | shape <circle|square>   the card's slider or shape on the selected hole
 *   craft hole remove                  the card's Remove on the selected hole
 * The settings' `craft` carries the chosen panel's holes and the selected one.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useKeyboardStore } from '@/stores/keyboardStore';
import { holeStartOf, useHoleFrames } from '@/components/viewport/holes/holes.frames';
import { holeIssuesOf } from '@/components/viewport/holes/holes.issues';
import type { HolePlace, HoleShape, HoleSurface } from '@/types/keyboardTypes.holes';
import type { HalfSide } from '@/types/keyboardTypes.flatEdits';
import { useCraftStore } from '@/stores/craftStore';
import { craftHoleOf } from '@/components/studio/craft/craftHoleEdits';
import { addCraftHole, deleteSelectedCraftHole, placeSelectedCraftHole, shapeCraftHole } from '@/components/studio/craft/craftPlacing';

type Outcome = Record<string, unknown>;

const SURFACES: readonly HoleSurface[] = ['plate', 'wall', 'base'];
const SHAPES: readonly HoleShape[] = ['circle', 'square'];
const SIDES: readonly HalfSide[] = ['left', 'right'];

/** The holes, the chip's next one, the selection, the surfaces as built and the bar's lines on them. */
export function holesNow(): Outcome {
  const k = useKeyboardStore.getState();
  const frames = useHoleFrames.getState();
  return {
    holes: k.holes, draft: k.holeDraft, selectedHole: k.selectedHole,
    surfaces: Object.fromEntries(SIDES.map((s) => [s, { plate: !!frames[s].plate, wall: !!frames[s].wall, base: !!frames[s].base }])),
    issues: Object.fromEntries(SIDES.map((s) => [s, holeIssuesOf(k.holes.filter((h) => h.side === s), frames[s])])),
  };
}

const ok = (): Outcome => ({ ok: true, holes: holesNow() });

/** `hole add|select|move|size|shape|remove` (see the header). */
export function holeCommand(args: string[]): Outcome {
  const k = useKeyboardStore.getState();
  const [verb, ...rest] = args;
  if (verb === 'add') {
    const [surface, shape, size, ...more] = rest;
    const side = more.length > 0 && SIDES.includes(more[more.length - 1] as HalfSide) ? more.pop() as HalfSide : null;
    const nums = more.map(Number);
    const sizeMm = Number(size);
    if (!SURFACES.includes(surface as HoleSurface) || !SHAPES.includes(shape as HoleShape) || !(sizeMm >= 1 && sizeMm <= 30)
      || (nums.length !== 0 && nums.length !== 2 && nums.length !== 3) || !nums.every(Number.isFinite)) {
      return { error: 'hole add takes <plate|wall|base> <circle|square> <1 to 30 mm> [x y [height]] [left|right]' };
    }
    k.setHoleDraft({ surface: surface as HoleSurface, shape: shape as HoleShape, sizeMm: Math.round(sizeMm) });
    const frames = useHoleFrames.getState();
    const at: Partial<Record<HalfSide, HolePlace>> = {};
    for (const s of side ? [side] : SIDES) {
      const start = holeStartOf(frames[s], surface as HoleSurface, { sizeMm });
      const given = nums.length >= 2 ? { x: nums[0], y: nums[1], ...(nums.length === 3 ? { heightMm: nums[2] } : {}) } : null;
      const place = given ? { ...(start ?? {}), ...given } : start;
      if (place) at[s] = place;
    }
    if (Object.keys(at).length === 0) return { error: `no half in scope has built its ${surface}` };
    k.addHole(at);
    return ok();
  }
  if (verb === 'select') {
    const side = SIDES.find((s) => s === rest[0]);
    if (!side || rest.length !== 2) return { error: 'hole select takes left|right and the hole id' };
    k.selectHole({ side, id: rest[1] });
    k.openEditMenu();
    return ok();
  }
  const sel = k.selectedHole;
  if (!sel) return { error: 'no hole is selected' };
  if (verb === 'move') {
    const nums = rest.map(Number);
    if ((nums.length !== 2 && nums.length !== 3) || !nums.every(Number.isFinite)) return { error: 'hole move takes x y [height]' };
    k.moveHole(sel, { x: nums[0], y: nums[1], ...(nums.length === 3 ? { heightMm: nums[2] } : {}) });
    return ok();
  }
  if (verb === 'size' && rest.length === 1 && Number(rest[0]) >= 1 && Number(rest[0]) <= 30) {
    k.setHoleDraft({ sizeMm: Math.round(Number(rest[0])) });
    return ok();
  }
  if (verb === 'shape' && SHAPES.includes(rest[0] as HoleShape)) {
    k.setHoleDraft({ shape: rest[0] as HoleShape });
    return ok();
  }
  if (verb === 'remove' && rest.length === 0) {
    k.removeSelectedHole();
    return ok();
  }
  return { error: 'hole takes add, select, move, size, shape or remove' };
}

/** `craft hole add|select|move|size|shape|remove` (see the header). */
export function craftHoleCommand(args: string[]): Outcome {
  const c = useCraftStore.getState();
  const file = c.open?.file;
  if (!file) return { error: 'craft hole: no craft file is loaded (craft open <id> first)' };
  const [verb, ...rest] = args;
  if (verb === 'add') {
    const [shape, size, ...place] = rest;
    const sizeMm = Number(size);
    const at = place.map(Number);
    if (!SHAPES.includes(shape as HoleShape) || !(sizeMm >= 1 && sizeMm <= 30) || (at.length !== 0 && at.length !== 2) || !at.every(Number.isFinite)) {
      return { error: 'craft hole add takes <circle|square> <1 to 30 mm> [x y]' };
    }
    c.setHoleDraft({ shape: shape as HoleShape, sizeMm: Math.round(sizeMm) });
    addCraftHole(at.length === 2 ? { x: at[0], y: at[1] } : undefined);
    return craftHolesOk();
  }
  if (verb === 'select') {
    const held = rest.length === 1 ? craftHoleOf(file, rest[0]) : null;
    if (!held) return { error: 'craft hole select takes the id of a hole of the open craft' };
    c.chooseHole(held.face, held.hole.id);
    useKeyboardStore.getState().openEditMenu();
    return craftHolesOk();
  }
  if (c.selectedHoleId === null) return { error: 'craft hole: no hole is selected (craft hole add, or craft hole select)' };
  if (verb === 'move') {
    const [x, y] = rest.map(Number);
    if (rest.length !== 2 || !Number.isFinite(x) || !Number.isFinite(y)) return { error: 'craft hole move takes x and y (mm)' };
    placeSelectedCraftHole({ x, y });
    return craftHolesOk();
  }
  if (verb === 'size') {
    const mm = Number(rest[0]);
    if (rest.length !== 1 || !(mm >= 1 && mm <= 30)) return { error: 'craft hole size takes 1 to 30 mm' };
    shapeCraftHole({ sizeMm: Math.round(mm) });
    return craftHolesOk();
  }
  if (verb === 'shape') {
    if (rest.length !== 1 || !SHAPES.includes(rest[0] as HoleShape)) return { error: 'craft hole shape takes circle or square' };
    shapeCraftHole({ shape: rest[0] as HoleShape });
    return craftHolesOk();
  }
  if (verb === 'remove') {
    deleteSelectedCraftHole();
    return craftHolesOk();
  }
  return { error: 'craft hole takes add, select, move, size, shape or remove' };
}

/** A craft hole act's answer: the chosen panel's holes and the selected one. */
function craftHolesOk(): Outcome {
  const c = useCraftStore.getState();
  const file = c.open?.file ?? null;
  return {
    ok: true,
    chosenPanel: c.chosenPanel,
    selectedHole: file && c.selectedHoleId !== null ? craftHoleOf(file, c.selectedHoleId)?.hole ?? null : null,
    canUndo: c.history.past.length > 0,
  };
}
