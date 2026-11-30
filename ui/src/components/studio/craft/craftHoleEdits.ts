/**
 * craftHoleEdits.ts -- the Cutter's edits of a craft panel's holes (`SmidPanel.cutter`), each a pure function from the
 * file to the edited file, as the parts' are (`craftPartEdits.ts`): a hole added on a panel at its centre, a hole moved
 * on its panel's plane, a hole given its shape and size, a hole taken off. A hole's place is the user's: nothing here
 * holds it to its panel; one that cuts nothing is drawn where it was put and named in the collisions bar by the build.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { CraftHolePlace, CraftHoleShape, LykillSmid, SmidBoxFace, SmidCutterHole } from '@/types/lykillSmid';
import { facePanelsOf } from './craftPartEdits';

/** The hole `id` of `file` and the face it stands on; null where the file holds no such hole. */
export function craftHoleOf(file: LykillSmid, id: string): { face: SmidBoxFace; hole: SmidCutterHole } | null {
  for (const { face, panel } of facePanelsOf(file.panels)) {
    const hole = panel.cutter?.find((h) => h.id === id);
    if (hole !== undefined) return { face, hole };
  }
  return null;
}

/** `file` with panel `face`'s holes made `edit` of them; a panel left with none writes no list. */
function withHoles(file: LykillSmid, face: SmidBoxFace, edit: (holes: SmidCutterHole[]) => SmidCutterHole[]): LykillSmid {
  const next = <P extends { cutter?: SmidCutterHole[] }>(panel: P): P => {
    const holes = edit(panel.cutter ?? []);
    const rest = { ...panel };
    delete rest.cutter;
    return holes.length > 0 ? { ...rest, cutter: holes } : rest;
  };
  if (file.kind === 'panel') {
    if (face !== 'top') throw new Error(`craft ${file.id} has no ${face} panel`);
    return { ...file, panels: { top: next(file.panels.top) } };
  }
  return { ...file, panels: { ...file.panels, [face]: next(file.panels[face]) } };
}

/** The first id of the form `hole-<n>` no hole of `file` holds. */
function newCraftHoleId(file: LykillSmid): string {
  const taken = new Set(facePanelsOf(file.panels).flatMap(({ panel }) => (panel.cutter ?? []).map((h) => h.id)));
  let n = 1;
  while (taken.has(`hole-${n}`)) n += 1;
  return `hole-${n}`;
}

/** `file` with a new hole `shape` on panel `face` at `at` (its centre by default); and the new hole's id. */
export function withCraftHoleAdded(
  file: LykillSmid, face: SmidBoxFace, shape: CraftHoleShape, at: CraftHolePlace = { x: 0, y: 0 },
): { file: LykillSmid; id: string } {
  const id = newCraftHoleId(file);
  const hole: SmidCutterHole = { id, x: at.x, y: at.y, shape: shape.shape, sizeMm: shape.sizeMm };
  return { file: withHoles(file, face, (holes) => [...holes, hole]), id };
}

/** `file` with hole `id` on panel `face` at `place`. */
export function withCraftHolePlaced(file: LykillSmid, face: SmidBoxFace, id: string, place: Partial<CraftHolePlace>): LykillSmid {
  return withHoles(file, face, (holes) => holes.map((h) => (h.id === id ? { ...h, ...place } : h)));
}

/** `file` with hole `id` on panel `face` given `shape` (either of its shape and size). */
export function withCraftHoleShaped(file: LykillSmid, face: SmidBoxFace, id: string, shape: Partial<CraftHoleShape>): LykillSmid {
  return withHoles(file, face, (holes) => holes.map((h) => (h.id === id ? { ...h, ...shape } : h)));
}

/** `file` with hole `id` taken off panel `face`. */
export function withCraftHoleRemoved(file: LykillSmid, face: SmidBoxFace, id: string): LykillSmid {
  return withHoles(file, face, (holes) => holes.filter((h) => h.id !== id));
}
