/**
 * wallPartKinds -- THE KINDS OF PART A BOARD CARRIES, and the board's parts as ONE LIST of instances. The kinds: every
 * part that goes through a wall or mounts under the keyboard, each on its mount (the MCU, the TRRS, the power
 * switches, any kind a part folder declares); one entry per kind, its name and its options. A board carries any number
 * of each: every part is an instance (`PartInstance`) with its own id, kind,
 * part, halves, mount, components and cut, and its own seat (the project's, keyed by the id, over the board file's
 * record of the same id). The store holds the list (`parts`), the file holds it (`LykillBoard.parts`), and everything
 * that seats, moves, saves, draws and cuts a part (`components/viewport/mountToWall/`, the stores, the picker) reads it
 * through the one code path; a new kind is a part folder that declares it (`CATALOG_PART_KINDS`).
 *
 * THE CONTROLLER is the first MCU in the list: the export reads it; every other MCU is hardware.
 *
 * A PCB PART (`isPcbPartOption`: a connector, a toggle, a button soldered on a PCB) on a PCB board is an instance of the
 * list like any other, its seat the file's record (`mountToWall/mountToWall.pcbSeat.ts`), as the controller's is its bay.
 * Every PCB part mounts on the PCB's top or its underside (`mount`); a double-faced one also faces up or down
 * (`components`), a single-faced one its declared stance alone (`stanceOf`).
 *
 * The kinds' order is the order the parts are seated in.
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure 7-bit ASCII.
 */

import { ENCODER_OPTIONS, getEncoderDefinition } from './encoderRegistry';
import { CATALOG_PART_KINDS } from './partCatalog';
import { optionInSocket, type PartBody, type WallPartOption } from './wallParts';
import type { WallPartKind, PartInstance, PartMount, PartComponents, PartPlacement } from '@/types/keyboardTypes.partSeat';

/** The wall part kinds the folders declare, in the order the parts are seated in. */
export const WALL_PART_KINDS: readonly WallPartKind[] = CATALOG_PART_KINDS.map((k) => k.kind);

export interface WallPartKindSpec {
  kind: WallPartKind;
  /** What the bar, the cards and the buttons call the part (the folders' `kindName`: `MCU`, `TRRS`, `Power switch`). */
  name: string;
  options: readonly WallPartOption[];
  /** The bodies a part of the kind has a mount for, the one it lives in first (`KIND_BODIES`). */
  bodies: readonly PartBody[];
  /** The option `type` names; `null` for a name the kind does not list. */
  optionOf: (type: string | null | undefined) => WallPartOption | null;
}

/** THE BODIES OF A KIND, where it is not the common pair. A heat insert lives in the faceplate alone (a BORED part,
 * `isBoredPart`: its round bore is cut into the surface its face is set in; a wall has no mount for it), and so does a
 * battery holder (a STANDING part, `standsOnSurface`, on the base); a rotary part lives in the faceplate and keeps the wall, whose mount its
 * options declare (`rotaryOptionIn`: its socket flush with the wall's outside), for a shaft that leaves through the wall.
 * Any other kind lives on a wall and may be set in the faceplate where its option declares a band and a rule for it
 * (`takesFaceplate`). */
const KIND_BODIES: Readonly<Record<string, readonly PartBody[]>> = {
  heatInsert: ['faceplate'],
  batteryHolder: ['faceplate'],
  keyRotary: ['faceplate', 'wall'],
};

const COMMON_BODIES: readonly PartBody[] = ['wall', 'faceplate'];

export const WALL_PART_KIND_SPECS: Readonly<Record<WallPartKind, WallPartKindSpec>> = Object.fromEntries(
  CATALOG_PART_KINDS.map((k): [WallPartKind, WallPartKindSpec] => [k.kind, {
    kind: k.kind,
    name: k.name,
    options: k.options,
    bodies: KIND_BODIES[k.kind] ?? COMMON_BODIES,
    optionOf: (type) => k.options.find((o) => o.value === type) ?? null,
  }]),
);

/**
 * HOW A PART MEETS THE PLATE comes from its folder's `attach`, never from its kind. `plate`: a BORED part, a blind hole
 * cut into the finished surface it faces, the plate, the walls and the keys built as if it were not there, nothing of it
 * drawn (a heat insert, `mountToWall.faceplateBore.ts` `faceplateBoreOf`). `floor`: a STANDING part, a bored part that
 * stands ON its surface where a heat insert is set in it, its face (its base) flat on the surface's inner face and its body
 * over it on the case side, not printed and not joined: drawn in place as the room it occupies, the surface taking only its
 * insert's bore under its dot (the battery holder, `mountToWall.faceplateBase.ts`). A bored or standing part has no Mount and
 * no Face chip: a round bore has no face to mount on a PCB and none to turn up or down (`takesPlacementChips`). Any other
 * option is SET IN: a socket of the plate, as a key's is, the plate built round it (the TRRS, the joystick, a rotary part).
 */

/** Whether `option` STANDS ON the baseplate: its folder says `attach: floor`. */
export const optionStandsOnSurface = (option: WallPartOption | null): boolean => option?.attach === 'floor';

/** Whether `option` is a hole cut of the finished surface it faces: its folder says `attach: plate`, or it stands. */
export const optionIsBored = (option: WallPartOption | null): boolean => option?.attach === 'plate' || optionStandsOnSurface(option);

/** The option `part` names in its kind's list; `null` for a kind or a name the catalog does not list. */
const optionNamedBy = (part: Pick<PartInstance, 'kind' | 'type'>): WallPartOption | null => WALL_PART_KIND_SPECS[part.kind]?.optionOf(part.type) ?? null;

/** Whether `part` meets the case as a hole cut of the finished surface it faces (`optionIsBored`): a BORED part, or a
 * STANDING one, whose surface takes its insert's bore and nothing else of it. */
export const isBoredPart = (part: Pick<PartInstance, 'kind' | 'type'>): boolean => optionIsBored(optionNamedBy(part));

/** Whether `part` STANDS ON its surface (`optionStandsOnSurface`, `mountToWall.faceplateBase.ts`). */
export const standsOnSurface = (part: Pick<PartInstance, 'kind' | 'type'>): boolean => optionStandsOnSurface(optionNamedBy(part));

/** The spec of the kind `kind` names. Throws, naming it, for a kind no part folder declares. */
function wallKindSpecOf(kind: WallPartKind): WallPartKindSpec {
  const spec = WALL_PART_KIND_SPECS[kind];
  if (!spec) throw new Error(`no part kind ${kind} in the peripheral catalog`);
  return spec;
}

/** The option `part` names, set in its socket (`optionInSocket`); `null` for a name its kind does not list. */
export const partOptionOf = (part: Pick<PartInstance, 'kind' | 'type' | 'socket'>): WallPartOption | null => {
  const option = wallKindSpecOf(part.kind).optionOf(part.type);
  return option && optionInSocket(option, part.socket);
};

/** Whether a part of `kind` with `option` is A PCB PART at a seat of its own: soldered on a PCB board's PCB, with no
 * mount, and no MCU (an MCU stands on its bay). Its seat is the board file's record (`mountToWall.pcbSeat.ts`). */
export const isPcbPartOption = (kind: string, option: WallPartOption): boolean => kind !== 'mcu' && option.mount === null;

/** Which way a part of `option` mounted on `mount` points its components (the desk's way, `PartComponents`): its own
 * `components`, but a single-faced part (its folder's `faced`) its declared stance alone: up on the PCB's top, down on
 * the underside (turned over, its pins up through the board). */
export const stanceOf = (option: WallPartOption, mount: PartMount, components: PartComponents): PartComponents =>
  (option.faced === 'single' ? (mount === 'bottom' ? 'down' : 'up') : components);

/** Whether `part` is on `body`'s half: a one-body board's single body takes every part; a half, the parts its halves name. */
export const partOnHalf = (part: Pick<PartInstance, 'halves'>, body: string): boolean =>
  body === 'center' || part.halves === 'both' || part.halves === body;

/** The board's controller: the first MCU in the list; `null` with none. */
export const controllerOf = (parts: readonly PartInstance[]): PartInstance | null => parts.find((p) => p.kind === 'mcu') ?? null;

/** The controller's option value; `none` with no MCU. */
export const controllerTypeOf = (parts: readonly PartInstance[]): string => controllerOf(parts)?.type ?? 'none';

/** The list as the engines seat it: the kinds' order, the list's own order within a kind. */
export const partsInSeatOrder = (parts: readonly PartInstance[]): PartInstance[] =>
  WALL_PART_KINDS.flatMap((kind) => parts.filter((p) => p.kind === kind));

/** A new instance's id: its kind and the first number no part of the list carries (`mcu_1`, `mcu_2`). */
export function newPartId(parts: readonly PartInstance[], kind: WallPartKind): string {
  const taken = new Set(parts.map((p) => p.id));
  let n = 1;
  while (taken.has(`${kind}_${n}`)) n += 1;
  return `${kind}_${n}`;
}

/**
 * What the bar, the cards and the buttons call `part`: its option's label (`KY-040 rotary encoder`); where two or more
 * parts of the same kind and type stand on one half (`onHalf`: the parts of that half), its place among them too
 * (`MCU 2`). Throws, naming it, for a type its kind does not list.
 */
export function partNameOf(part: PartInstance, onHalf: readonly PartInstance[]): string {
  const option = partOptionOf(part);
  if (!option) throw new Error(`part ${part.id}: no ${part.kind} named ${part.type} in the peripheral catalog`);
  const alike = onHalf.filter((p) => p.kind === part.kind && p.type === part.type);
  return alike.length > 1 ? `${option.label} ${alike.findIndex((p) => p.id === part.id) + 1}` : option.label;
}

/** The name (`partNameOf`) of the instance `id` on `body`'s half (`center` on a one-body board); empty where the list
 * holds no such instance. */
export function partNameOn(parts: readonly PartInstance[], id: string, body: string): string {
  const part = parts.find((p) => p.id === id);
  return part ? partNameOf(part, parts.filter((p) => partOnHalf(p, body))) : '';
}

/** The kinds of part the picker takes: the parts on the walls, and a PCB board's encoder records (`pcbEncoder`: a socket
 * in the faceplate, not a part on a wall). */
export const BOARD_PART_KINDS: readonly BoardPartKind[] = [...WALL_PART_KINDS, 'pcbEncoder'];

export type BoardPartKind = string;

/** One kind of the picker: what the cards, the chips and the buttons call it, and its options. */
export interface BoardPartSpec {
  kind: BoardPartKind;
  name: string;
  options: readonly WallPartOption[];
  /** The bodies a part of the kind has a mount for, the one it lives in first (`KIND_BODIES`). */
  bodies: readonly PartBody[];
  /** The option `type` names; `null` for none. */
  optionOf: (type: string | null | undefined) => WallPartOption | null;
}

export const BOARD_PART_SPECS: Record<BoardPartKind, BoardPartSpec> = {
  ...WALL_PART_KIND_SPECS,
  pcbEncoder: {
    kind: 'pcbEncoder',
    name: 'Encoder',
    options: ENCODER_OPTIONS,
    bodies: ['wall'],
    optionOf: (type) => (!type || type === 'none' ? null : getEncoderDefinition(type)),
  },
};

/** Whether the picker offers `option` its Mount and Face chips: every option SET IN, never a bored or a standing one. */
export const takesPlacementChips = (option: WallPartOption): boolean => !optionIsBored(option);
export const NO_PLACEMENT: PartPlacement = { halves: null, mount: null, components: null };
