/**
 * craftPartEdits.ts -- the placing's edits of a craft's parts, each a pure function from the file to the edited file: a
 * part added on a panel nearest its centre clear of the other parts (`craftLandingOf`), a plus's copies of switches each
 * at its own place (`withSwitchCopiesAdded`), a part swapped for another part or socket in its place, a part moved on its
 * panel's plane (x, y and its yaw about the normal), a set of parts each set at its own place in one edit
 * (`withPartsPlaced`, a move's place `placeMovedBy`), a part moved onto another panel (`withPartMovedToPanel`, Snap to
 * Surface's), a part given its own box clearance, a part or a group taken off; and the
 * place's precision as written. A part's place is the user's: nothing here holds it to its panel; a part placed off its
 * panel is drawn and named in the collisions bar by the build.
 *
 * A PART SEATED IN A CORNER writes no x and no yaw (`SmidCornerPart`): its corner sets both, read off the box as it is
 * every time it is placed (`craftPanel.corner.ts`, `craftPartPlaceOf`), so a move writes its y alone and it slides up
 * and down its corner. An edit that names a part's corner (an add, a part made another, a corner given) seats it there
 * (`cornerSeated`): the face that stands it upright there primary, and on a new corner centred between the corner
 * blocks. A part taken out of its corner keeps the x and yaw it stood at, now its own.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import {
  SMID_BOX_FACES, SMID_CORNERS_OF, isSmidSwitch, type LykillSmid, type SmidBoxFace, type SmidCornerPart, type SmidPanel, type SmidPanelPart, type SmidPart,
  type SmidPartPlace, type SmidSwitchCap,
} from '@/types/lykillSmid';
import { craftPartPlaceOf, cornerSeated } from '@/components/viewport/CraftCanvas/craftPanel.corner';
import { craftLandingOf, craftSwitchPartOf } from '@/components/viewport/CraftCanvas/craftPanel.parts';
import type { LykillPartFit } from '@/types/lykillBoard.partSeat';

/** A part's place on its panel's plane: its centre, mm, and its turn about the panel's normal, degrees. */
export type CraftPartPlace = SmidPartPlace;

/** What a part is: its catalog kind and option, the socket it is set in (absent: the one it is made for), and for a mount
 * with a second face the corner it is seated in and the face that is primary (absent: none, and its end face); for a
 * switch its standard, its socket and its own cap (`SmidSwitchCap`). */
export type CraftPartChoice = Pick<SmidPart, 'kind' | 'type' | 'socket' | 'corner' | 'primaryFace'> & Partial<SmidSwitchCap>;

/** The panels of a craft by face: a Panel's `top`, a Box's five in their order. */
export function facePanelsOf(panels: LykillSmid['panels']): Array<{ face: SmidBoxFace; panel: SmidPanel }> {
  return 'front' in panels
    ? SMID_BOX_FACES.map((face) => ({ face, panel: panels[face] }))
    : [{ face: 'top', panel: panels.top }];
}

/** The panel `face` of `file`; a face the craft does not have is refused. */
export function panelOf(file: LykillSmid, face: SmidBoxFace): SmidPanel {
  const found = facePanelsOf(file.panels).find((p) => p.face === face);
  if (found === undefined) throw new Error(`craft ${file.id} has no ${face} panel`);
  return found.panel;
}

/** The part `id` of `file` and the face it stands on; null where the file holds no such part. */
export function craftPartOf(file: LykillSmid, id: string): { face: SmidBoxFace; part: SmidPart } | null {
  for (const { face, panel } of facePanelsOf(file.panels)) {
    const part = panel.parts.find((p) => p.id === id);
    if (part !== undefined) return { face, part };
  }
  return null;
}

/** `file` with panel `face`'s parts made `edit` of them: the one place every edit of a panel's parts writes. */
function withParts(file: LykillSmid, face: SmidBoxFace, edit: (parts: SmidPart[]) => SmidPart[]): LykillSmid {
  if (file.kind === 'panel') {
    if (face !== 'top') throw new Error(`craft ${file.id} has no ${face} panel`);
    return { ...file, panels: { top: { ...file.panels.top, parts: edit(file.panels.top.parts) } } };
  }
  const panel = file.panels[face];
  return { ...file, panels: { ...file.panels, [face]: { ...panel, parts: edit(panel.parts) } } };
}

/** The part `id` made `choice` on panel `face` of `file`: a switch at `place` with its own cap (`craftSwitchPartOf`),
 * seated in the corner `choice` names (`cornerSeated`, at `y`, centred between the blocks where `isNewCorner`), else a
 * part of its panel alone at `place`. */
function partOfChoice(
  file: LykillSmid, face: SmidBoxFace, id: string, choice: CraftPartChoice, place: SmidPartPlace, isNewCorner: boolean,
): SmidPart {
  const asSwitch = craftSwitchPartOf(id, choice, { x: round2(place.x), y: round2(place.y), yawDeg: round2(place.yawDeg) });
  if (asSwitch !== null) return asSwitch;
  const common = {
    id, kind: choice.kind, type: choice.type,
    ...(choice.socket !== undefined ? { socket: choice.socket } : {}),
    ...(choice.primaryFace !== undefined ? { primaryFace: choice.primaryFace } : {}),
  };
  if (choice.corner === undefined) return { ...common, x: round2(place.x), y: round2(place.y), yawDeg: round2(place.yawDeg) } satisfies SmidPanelPart;
  return cornerSeated(file, face, { ...common, corner: choice.corner, y: place.y } satisfies SmidCornerPart, isNewCorner);
}

/** The first id of the form `<kind>-<n>` no part of `file` holds. */
function newCraftPartId(file: LykillSmid, kind: string): string {
  const taken = new Set(facePanelsOf(file.panels).flatMap(({ panel }) => panel.parts.map((p) => p.id)));
  let n = 1;
  while (taken.has(`${kind}-${n}`)) n += 1;
  return `${kind}-${n}`;
}

/** `file` with a new part `choice` on panel `face`, unturned, where it lands clear of the panel's other parts
 * (`craftLandingOf`: nearest the centre), or a corner part seated in its corner (`cornerSeated`); and the new part's id. */
export function withPartAdded(file: LykillSmid, face: SmidBoxFace, choice: CraftPartChoice): { file: LykillSmid; id: string } {
  const id = newCraftPartId(file, choice.kind);
  const unplaced = partOfChoice(file, face, id, choice, { x: 0, y: 0, yawDeg: 0 }, true);
  const part = unplaced.corner !== undefined ? unplaced : { ...unplaced, ...craftLandingOf(file, face, panelOf(file, face).parts, unplaced) };
  return { file: withParts(file, face, (parts) => [...parts, part]), id };
}

/** A new switch a plus adds: the switch of the panel it is a copy of, and where it stands. */
export interface CraftSwitchCopy {
  parentId: string;
  place: SmidPartPlace;
}

/** `file` with a new switch on panel `face` for each of `copies`, a copy of its parent (its standard, socket, cap
 * style, cap size and own box clearance) at its place and yaw, in one edit; and the new switches' ids, in order. A parent that is no switch
 * of the panel is refused. */
export function withSwitchCopiesAdded(
  file: LykillSmid, face: SmidBoxFace, copies: readonly CraftSwitchCopy[],
): { file: LykillSmid; ids: string[] } {
  const parts = panelOf(file, face).parts;
  const ids: string[] = [];
  const added = copies.reduce((f, { parentId, place }) => {
    const parent = parts.find((p) => p.id === parentId);
    if (parent === undefined || !isSmidSwitch(parent)) throw new Error(`craft ${file.id}: ${parentId} is no switch of the ${face} panel`);
    const id = newCraftPartId(f, parent.kind);
    const { kind, type, socket, keycapProfile, unitWidth, unitHeight } = parent;
    ids.push(id);
    // The copy takes its parent's own box clearance too, so a row widened on the Part Fit card stays widened as it grows.
    const made = partOfChoice(f, face, id, { kind, type, socket, keycapProfile, unitWidth, unitHeight }, place, false);
    const copy = parent.fit === undefined ? made : { ...made, fit: parent.fit };
    return withParts(f, face, (ps) => [...ps, copy]);
  }, file);
  return { file: added, ids };
}

/** `file` with part `id` on panel `face` made `choice`, standing where it stood, or seated in the corner it names
 * (`cornerSeated`, centred between the blocks where the corner is new). */
export function withPartReplaced(file: LykillSmid, face: SmidBoxFace, id: string, choice: CraftPartChoice): LykillSmid {
  return withParts(file, face, (parts) => parts.map((p) => (p.id !== id ? p
    : partOfChoice(file, face, id, choice, craftPartPlaceOf(file, face, p), choice.corner !== p.corner))));
}

/** `file` with part `id` on panel `face` at `place`; a corner part takes its y alone, its corner setting the rest. */
export function withPartPlaced(file: LykillSmid, face: SmidBoxFace, id: string, place: Partial<CraftPartPlace>): LykillSmid {
  return withPartsPlaced(file, face, new Map([[id, place]]));
}

/** `file` with each part of panel `face` that `places` names at its place there, in one edit; a corner part takes its y
 * alone, its corner setting the rest. */
export function withPartsPlaced(file: LykillSmid, face: SmidBoxFace, places: ReadonlyMap<string, Partial<CraftPartPlace>>): LykillSmid {
  return withParts(file, face, (parts) => parts.map((p) => {
    const place = places.get(p.id);
    if (place === undefined) return p;
    if (p.corner === undefined) return { ...p, ...place };
    return place.y === undefined ? p : { ...p, y: place.y };
  }));
}

/** A MOVE of a part on its panel's plane: turned `turnDeg` (counter-clockwise) about `pivot`, then shifted by `shift`,
 * mm along the panel's x and y. A pivot of null turns the part about its own centre. */
export interface CraftGroupMove {
  pivot: { x: number; y: number } | null;
  turnDeg: number;
  shift: { x: number; y: number };
}

/** `place` carried by `move`: its centre turned about the pivot (its own centre with none) and shifted, its yaw turned,
 * at the file's precision. */
export function placeMovedBy(place: CraftPartPlace, move: CraftGroupMove): CraftPartPlace {
  const pivot = move.pivot ?? place;
  const r = (move.turnDeg * Math.PI) / 180;
  const [c, s] = [Math.cos(r), Math.sin(r)];
  const [dx, dy] = [place.x - pivot.x, place.y - pivot.y];
  return {
    x: round2(pivot.x + c * dx - s * dy + move.shift.x),
    y: round2(pivot.y + s * dx + c * dy + move.shift.y),
    yawDeg: round2(normalisedYaw(place.yawDeg + move.turnDeg)),
  };
}

/** The centre of the places `places` on their panel's plane: the mean of their centres, as a keyboard's group's centre
 * is the mean of its members; the origin with none. */
export function craftSetCentreOf(places: readonly CraftPartPlace[]): { x: number; y: number } {
  if (places.length === 0) return { x: 0, y: 0 };
  return {
    x: places.reduce((sum, p) => sum + p.x, 0) / places.length,
    y: places.reduce((sum, p) => sum + p.y, 0) / places.length,
  };
}

/** `file` with part `id` on panel `face` seated in `seat.corner` (null: in no corner, at the x and yaw it stood at) with
 * the mount's `seat.primaryFace` flush in its panel; in a corner, the face the rule stands upright there (`cornerSeated`,
 * centred between the blocks where the corner is new). Its box clearance stays. */
export function withPartCornered(
  file: LykillSmid, face: SmidBoxFace, id: string, seat: { corner: SmidBoxFace | null; primaryFace: 'end' | 'second' },
): LykillSmid {
  return withParts(file, face, (parts) => parts.map((p) => {
    if (p.id !== id) return p;
    const choice: CraftPartChoice = {
      kind: p.kind, type: p.type, ...(p.socket !== undefined ? { socket: p.socket } : {}),
      ...(seat.corner !== null ? { corner: seat.corner } : {}), ...(seat.primaryFace === 'second' ? { primaryFace: 'second' as const } : {}),
    };
    const next = partOfChoice(file, face, id, choice, craftPartPlaceOf(file, face, p), choice.corner !== p.corner);
    return p.fit === undefined ? next : { ...next, fit: p.fit };
  }));
}

/**
 * `file` with part `id` taken off panel `from` and made a part of panel `to` at `place` (Snap to Surface on a craft,
 * `craftSnap.ts`), its box clearance kept, in one edit. A corner part stays in its corner where `to` meets it
 * (`cornerSeated`, at `place`'s y), and leaves it for `place` where `to` does not; any other part stands at `place`. A
 * part `from` does not hold leaves the file as it is.
 */
export function withPartMovedToPanel(file: LykillSmid, from: SmidBoxFace, to: SmidBoxFace, id: string, place: SmidPartPlace): LykillSmid {
  const part = panelOf(file, from).parts.find((p) => p.id === id);
  if (part === undefined) return file;
  const keepsCorner = part.corner !== undefined && file.kind === 'box' && SMID_CORNERS_OF[to].includes(part.corner);
  const choice: CraftPartChoice = {
    kind: part.kind, type: part.type, ...(part.socket !== undefined ? { socket: part.socket } : {}),
    ...(keepsCorner && part.corner !== undefined ? { corner: part.corner } : {}),
    ...(part.primaryFace !== undefined ? { primaryFace: part.primaryFace } : {}),
    ...(isSmidSwitch(part) ? { keycapProfile: part.keycapProfile, unitWidth: part.unitWidth, unitHeight: part.unitHeight } : {}),
  };
  const made = partOfChoice(file, to, id, choice, place, false);
  const moved = part.fit === undefined ? made : { ...made, fit: part.fit };
  return withParts(withParts(file, from, (parts) => parts.filter((p) => p.id !== id)), to, (parts) => [...parts, moved]);
}

/** `file` with part `id` on panel `face` given its own box clearance `fit` (absent: the declared numbers). */
export function withPartFit(file: LykillSmid, face: SmidBoxFace, id: string, fit: LykillPartFit | undefined): LykillSmid {
  return withParts(file, face, (parts) => parts.map((p) => {
    if (p.id !== id) return p;
    const next = { ...p };
    if (fit === undefined) delete next.fit;
    else next.fit = fit;
    return next;
  }));
}

/** `file` with part `id` taken off panel `face`. */
export function withPartRemoved(file: LykillSmid, face: SmidBoxFace, id: string): LykillSmid {
  return withPartsRemoved(file, face, [id]);
}

/** `file` with the parts `ids` taken off panel `face`, in one edit. */
export function withPartsRemoved(file: LykillSmid, face: SmidBoxFace, ids: readonly string[]): LykillSmid {
  return withParts(file, face, (parts) => parts.filter((p) => !ids.includes(p.id)));
}

/** The place's precision as written to the file: a hundredth of a mm, a hundredth of a degree. */
export const round2 = (v: number): number => Math.round(v * 100) / 100;

/** The yaw `deg` brought into (-180, 180]. */
export function normalisedYaw(deg: number): number {
  const turned = ((deg % 360) + 360) % 360;
  return turned > 180 ? turned - 360 : turned;
}
