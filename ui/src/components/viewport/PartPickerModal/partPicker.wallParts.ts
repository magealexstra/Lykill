/**
 * partPicker.wallParts -- the parts of the board, as the picker lists and sets them: the parts seated on a wall (the MCU and
 * the TRRS on their mounts, the power switch as a socket set through it) and a PCB board's encoders. One KIND of the picker
 * per kind (`data/wallPartKinds.ts`), its cards the kind's options (the part folders', `partCatalog.ts`, and
 * `encoderRegistry.ts`): no list of its own. A wall part sits in no key socket (it stands on its
 * mount, or is a socket itself, on a wall), so the panel's socket strip holds its one mount (`partPicker.sockets.ts`); a
 * rotary part of the board holds every socket it takes, the one it is made for first, and the pick is the instance's
 * `socket` (`LykillPartRecord.socket`, written only where it is not the part's own); an encoder of a PCB's record stands
 * in a faceplate socket of its part, the one made for the PCB marked.
 *
 * WHAT A PICK DOES. A board holds as many parts as fit, each an instance of the store's list (`parts`, `wallPartKinds.ts`)
 * with its own halves, mount and face. ADD always places a new instance of the part tapped, on the halves the selector
 * names, at its kind's landing point (a copy the bar would name there is written once at the first place beside it that it would not, `partPicker.addSpacing.ts`), from where the Edit menu's controls move it, whatever is selected. APPLY, with a placed
 * part selected (in the viewport, no key), puts the part tapped IN THAT INSTANCE'S PLACE, its seat and cut kept (a part of
 * another kind takes its place too); with none selected, in the place of the board's only part of that kind, and with none
 * or several of it Apply is greyed. With a footprint zone of a PCB board selected instead, Add places the new instance on
 * that footprint and Apply edits the part standing on it, one part a face (`partPicker.footprint.ts`).
 * With none selected, a tap on a part the board holds means its first instance
 * (`heldInstanceOf`) for Remove, which takes it out. One undo step each.
 * The Edit menu's Delete on the selected part takes it out the same way. A PCB board's PCB parts are instances of the
 * list as well, each on its file's record (`mountToWall.pcbSeat.ts`): MOUNT puts any PCB part (the MCU among them) on
 * the PCB's top or its underside, FACE turns a double-faced one up or down; a single-faced one's Face is greyed, its
 * declared stance alone (`stanceOf`). On a board whose parts stand on its walls, a part is offered the bodies its kind
 * has a mount for (`bodiesOf`) and opens on the one it lives in: BODY sets one that has both, on a wall or in the
 * faceplate (`mountToWall.faceplate.ts`), a move between the two leaving its seats behind; a kind with one body has no
 * toggle, and Add writes that body. A PCB
 * board's encoder records take the
 * project's one encoder pick (`encoderType`), on the halves the selector names.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo } from 'react';
import { PERIPHERAL_LIST, type PeripheralCatalogEntry } from '@/data/peripheralCatalog';
import { CATALOG_CATEGORIES } from '@/data/partCatalog';
import {
  BOARD_PART_KINDS, BOARD_PART_SPECS, isPcbPartOption, optionStandsOnSurface, stanceOf, takesPlacementChips,
  type BoardPartKind
} from '@/data/wallPartKinds';
import { boardMcuFit, describeBay, encoderRecordsOf, fileHalvesOf, isPcbBoardFile, mcuMountingOf, type BoardMcuFit } from '@/components/viewport/mountToWall/mountToWall.mcuBayFit';
import { pcbEncoderSocketOf } from '@/data/encoderRegistry';
import type { LykillBoard } from '@/types/lykillBoard';
import { optionInSocket, type PartBody, type WallPartOption } from '@/data/wallParts';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { selectedPartOf } from '@/stores/keyboardStore/selectionActions';
import { useBoardStore } from '@/stores/boardStore';
import type { InfoRow, SelectionInfo } from './partPicker.info';
import { McuOption } from '@/data/partCatalog.options';
import { inFaceplate, takesFaceplate } from '../mountToWall/mountToWall.faceplate';
import { addWallPart } from './partPicker.add';
import type { PartHalves, PartInstance, PartMount, PartPlacement } from '@/types/keyboardTypes.partSeat';
import type { WallPickerPart, PlacementView } from './partPicker.wallParts.types';

/** The catalog entry that carries `option`'s model or its mount's. */
function entryOf(option: WallPartOption): PeripheralCatalogEntry | undefined {
  const paths = [option.glbPath, option.mount?.glbPath].filter((p): p is string => !!p);
  return PERIPHERAL_LIST.find((e) => paths.some((p) => e.glbPath === p || (e.glbPaths ?? []).includes(p)));
}

/** Every wall part the picker lists, by kind: its registry's options in order. Only real parts are listed; a part is
 * taken off the board by the Edit menu's Delete. A part's thumbnail is its own (`option.thumbPath`, made from its model
 * by `npm run parts:thumbs`). */
const WALL_PICKER_PARTS: readonly WallPickerPart[] = BOARD_PART_KINDS.flatMap((kind) => {
  const spec = BOARD_PART_SPECS[kind];
  return spec.options.map((option): WallPickerPart => ({
    id: `${kind}:${option.value}`, kind, option, name: option.label, thumbPath: option.thumbPath ?? '', entry: entryOf(option),
  }));
});

/** One card of the grid: a part that stands alone, or the variants of one folder (the lemon's wired and wireless, the
 * KF128's pin counts) as ONE card whose dropdown lists them in the order the folder declares. */
export interface WallPickerGroup {
  /** The folder for a card of variants, else the part's own id. */
  id: string;
  kind: BoardPartKind;
  /** The card's name: the folder's for a card of variants, else the part's. */
  name: string;
  /** The parts the card holds, in the folder's declared order; one for a part that stands alone. */
  parts: readonly WallPickerPart[];
}

/** The picker's wall-part cards: each part that stands alone, and each folder's variants together, in the order of the
 * parts' list (the folder's variants where its first one stands). */
export const WALL_PICKER_GROUPS: readonly WallPickerGroup[] = (() => {
  const groups: { id: string; kind: BoardPartKind; name: string; parts: WallPickerPart[] }[] = [];
  for (const part of WALL_PICKER_PARTS) {
    const folder = part.option.group;
    const held = folder ? groups.find((g) => g.id === `${part.kind}:${folder.id}`) : undefined;
    if (held) held.parts.push(part);
    else groups.push({ id: folder ? `${part.kind}:${folder.id}` : part.id, kind: part.kind, name: folder ? folder.name : part.name, parts: [part] });
  }
  return groups;
})();

/** Whether the parts of `group` are the faces one part is mounted by (its folder's `variantsAre: 'mountings'`): the card
 * holds no dropdown, and the bar's Mounting entries choose among them. */
export const choosesMountings = (group: Pick<WallPickerGroup, 'parts'>): boolean =>
  group.parts.length > 1 && group.parts[0].option.group?.variantsAre === 'mountings';

/** The kind a rotary part is as a part of the board (its folders' `kind`, `partCatalog.options.ts`). */
export const ROTARY_PART_KIND = 'keyRotary';

/** Whether a kind's cards are the grid's rotary cards (`PICKER_PARTS`'s): a PCB board's encoder records, and a rotary part
 * added to a hand-wired board. It takes no card and no chip of its own. */
export const isRotaryCardKind = (kind: string): boolean => kind === 'pcbEncoder' || kind === ROTARY_PART_KIND;

/** Whether the part of `kind` and registry value `type` is listed under the category `category`. */
export const partInCategory = (kind: string, type: string, category: string): boolean =>
  wallPickerPartOf(`${kind}:${type}`)?.option.categories?.includes(category) ?? false;

/** The first category the part of `kind` and registry value `type` is listed under; undefined for none. */
export const firstCategoryOf = (kind: string, type: string): string | undefined => wallPickerPartOf(`${kind}:${type}`)?.option.categories?.[0];

/** The wall part `id` names. */
export const wallPickerPartOf = (id: string | null | undefined): WallPickerPart | undefined => WALL_PICKER_PARTS.find((p) => p.id === id);

/** What the active board's controller bay takes (`mountToWall.mcuBayFit.ts`); `null` on a board that is not a PCB board, whose MCU is
 * any the picker lists. */
export function useBoardMcuFit(): BoardMcuFit | null {
  const board = useBoardStore((s) => s.activeBoard);
  return useMemo(() => boardMcuFit(board), [board]);
}

/** Whether `part` is an MCU the board's bay takes; `null` where the board has no bay rule (not a PCB board, or not an MCU). */
function mcuFitsBoard(part: WallPickerPart, fit: BoardMcuFit | null): boolean | null {
  if (!fit || part.kind !== 'mcu') return null;
  return fit.fitting.some((o) => o.value === part.option.value);
}

/** Whether `part` fits the board's record for its kind (the MCU's bay, the encoder's socket); `null` where the board has
 * no such rule. */
export function partFitsBoard(part: WallPickerPart, fit: BoardMcuFit | null, board: LykillBoard | null): boolean | null {
  return part.kind === 'pcbEncoder' ? encoderFitsBoard(part, board) : mcuFitsBoard(part, fit);
}

/** The picker's one line when a PCB board takes no supported MCU; `null` where it takes one or more, or is no PCB board. */
export function noMcuFitLine(fit: BoardMcuFit | null): string | null {
  return fit && fit.fitting.length === 0 ? 'No supported microcontroller fits this board\'s rows.' : null;
}

/** Why the board does not take `part`, or null when it does. Two refusals: an encoder on a board whose file has no encoder
 * record (an encoder on a hand-wired board is a key's part with keys selected, else a part of the board,
 * `ROTARY_PART_KIND`); and a WALL-MOUNT part on a PCB board (`isPcbBoardFile`), which carries only its MCUs on the PCB's bays
 * and its PCB parts. A wall-mount part is one that is not an MCU, not an encoder and not a PCB part (`isPcbPartOption`, the
 * test the bar used). The bay fit marks the MCUs that fit, and a part that does not fit the case is named by the collisions
 * bar. */
export function wallPartRefusal(part: WallPickerPart, board?: LykillBoard | null): string | null {
  if (part.kind === 'pcbEncoder') {
    return isPcbBoardFile(board) && encoderRecordsOf(board).length > 0
      ? null
      : 'This board\'s file has no encoder record, so none can be added to its PCB. An encoder here is a key\'s part: select keys in the viewport, then tap it.';
  }
  const wallMount = part.kind !== 'mcu' && part.kind !== ROTARY_PART_KIND && !isPcbPartOption(part.kind, part.option);
  return wallMount && isPcbBoardFile(board)
    ? 'A PCB board carries its MCUs and PCB parts; wall parts go on its hand-wired copy.'
    : null;
}

/** Whether `part`, an encoder, has a socket made for the PCB; `null` where the part is no encoder or the board has no
 * encoder record. */
function encoderFitsBoard(part: WallPickerPart, board: LykillBoard | null): boolean | null {
  if (part.kind !== 'pcbEncoder' || !isPcbBoardFile(board) || encoderRecordsOf(board).length === 0) return null;
  return pcbEncoderSocketOf(part.option.value) !== null;
}

/** Why `part`, an MCU, does not fit a PCB board's bay, for its info panel; null where it fits or there is no bay rule. */
function mcuFitNote(part: WallPickerPart, fit: BoardMcuFit | null): string | null {
  if (mcuFitsBoard(part, fit) !== false || !fit) return null;
  return `Its pins do not stand on this board's controller rows (${describeBay(fit.bays[0].bay)}); chosen, it is not drawn on the bay, but it stands on any footprint or mark selected.`;
}

/** Whether `part` matches the search text (its name, its value, its kind's names and its description). */
function wallPartMatches(part: WallPickerPart, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const spec = BOARD_PART_SPECS[part.kind];
  const categories = (part.option.categories ?? []).map((id) => CATALOG_CATEGORIES.find((c) => c.id === id)?.name ?? '');
  const haystack = [part.name, part.option.value, spec.name, ...categories, part.option.desc].join(' ').toLowerCase();
  return words.every((w) => haystack.includes(w));
}

/** Whether a card matches the search text: any of its variants does, or the card's own name. */
export const wallGroupMatches = (group: WallPickerGroup, query: string): boolean =>
  group.parts.some((p) => wallPartMatches(p, query)) || wallPartMatches({ ...group.parts[0], name: group.name }, query);

const isMcuOption = (option: WallPartOption): option is McuOption => 'pinCount' in option;

/** The panel's facts for a wall part: an MCU's as the Matrix tab's card showed them (architecture, connection, pin
 * count), the mount it is set in the wall by and the body behind it (a PCB part on a PCB board: the face of the PCB it
 * is set on, `onFace`, the toggles' value), and how many of it the board holds (`heldTypes`: the registry values the
 * board holds of its kind, one per instance). */
export function describeWallPart(
  part: WallPickerPart, heldTypes: readonly string[], mcuFit: BoardMcuFit | null, board: LykillBoard | null, onFace: PartMount = 'top',
  body: PartBody = 'wall',
): SelectionInfo {
  const { option } = part;
  const spec = BOARD_PART_SPECS[part.kind];
  const encoder = part.kind === 'pcbEncoder';
  const specs: InfoRow[] = [];
  if (isMcuOption(option)) {
    specs.push({ label: 'Architecture', value: option.architecture });
    specs.push({ label: 'Connection', value: option.connectivity === 'wireless' ? 'Wireless BLE' : 'Wired USB-C' });
    specs.push({ label: 'Pin count', value: `${option.pinCount} pin I/O` });
  }
  if (option.boardHeightMm !== undefined) specs.push({ label: 'Height over its board\'s underside', value: `${option.boardHeightMm} mm` });
  const mount = option.mount;
  const mm = (v: number): string => v.toFixed(1);
  // A part that stands on the base (`optionStandsOnSurface`) is its own body: no mount, nothing behind a wall.
  const standing = optionStandsOnSurface(option);
  if (standing && mount) {
    const box = mount.bodyBoxMm;
    specs.push({
      label: 'Body', value: `${mm(box.max[0] - box.min[0])} x ${mm(box.max[1] - box.min[1])} x ${mm(box.max[2] - box.min[2])} mm`,
      why: 'The part\'s own body, length x width x height: the room it occupies on the baseplate, kept clear with the room its keep-out box holds over it (Part Fit).',
    });
  }
  if (!encoder && !standing) {
    const box = mount?.boxMm;
    specs.push({
      label: 'Mount',
      value: box ? `${mm(box.max[0] - box.min[0])} x ${mm(box.max[2] - box.min[2])} x ${mm(box.max[1] - box.min[1])} mm` : 'None',
      why: box
        ? 'The mount the part is set in the wall by, width x length x height. The wall is cut for its section and the mount is set in whole, its end face flush with the wall\'s outside; its own windows and bores are the openings.'
        : 'This part has no mount model yet: it is drawn alone on its seat and is not joined to the case.',
    });
  }
  if (mount && !standing) {
    const body = mount.bodyBoxMm;
    specs.push({
      label: 'Body behind the wall', value: `${mm(body.max[0] - body.min[0])} x ${mm(body.max[2] - body.min[2])} x ${mm(body.max[1] - body.min[1])} mm`,
      why: 'The mount and the part on its seat behind the end face, from its folder: the space the keys keep clear of.',
    });
  }
  specs.push({ label: 'About', value: option.desc });
  const held = heldTypes.filter((type) => type === option.value).length;
  const fit: InfoRow[] = [
    { label: 'Kind', value: spec.name },
    encoder
      ? { label: 'Stands in', value: 'The faceplate', why: 'The encoder record of the PCB is a socket in the faceplate, like a key\'s: the EC11 PCB socket, at the record\'s place and turn, cut into the plate.' }
      : showsMount(board, part)
      ? {
        label: 'Set on', value: onFace === 'bottom' ? 'The PCB\'s underside' : 'The PCB\'s top face',
        why: 'Soldered on the PCB at its seat (the board file\'s record for it), on the face Mount names: on the top face the case is cut for its box and its ports; on the underside it is turned over through the PCB and the case keeps room for it below.',
      }
      : standing
      ? { label: 'Stands on', value: 'The baseplate', why: 'It is not printed and not joined: it stands on the baseplate\'s inner face, drawn as the room it occupies, and lands at the half\'s centre with its long side along the rows. The baseplate takes an insert bore under its centre hole; a key or a part over its keep-out is named in the collisions bar as a caution.' }
      : body === 'faceplate'
      ? { label: 'Set in', value: 'The faceplate', why: `The mount is a socket of the faceplate: its band's top flush with the faceplate's top and its footprint the plate's hole, the plate thickened or pocketed round it to its band's depth. It is moved by its gizmo in the faceplate's plane and kept clear of every key by its keep-out box (Part Fit); a place nearer a key is named in the collisions bar.` }
      : { label: 'Set in', value: 'A wall of the case', why: 'The wall is cut for the mount\'s section and the mount is set through it at the Hardware stage, at any height of any wall, never on the baseplate: the baseplate is a lid. A wall lower than the section is named in the collisions bar, and the mount stands proud of it.' },
    { label: 'On this board', value: held > 0 ? (held === 1 ? 'Yes' : `Yes, ${held}`) : heldTypes.length > 0 ? `No: the board holds ${heldTypes.map((type) => spec.optionOf(type)?.label ?? type).join(', ')}` : `No: the board has no ${spec.name}` },
  ];
  const refusal = wallPartRefusal(part, board);
  const fitsBoard = mcuFitsBoard(part, mcuFit);
  if (fitsBoard !== null) fit.push({ label: 'Fits this board\'s rows', value: fitsBoard ? 'Yes' : 'No', why: mcuFitNote(part, mcuFit) ?? undefined });
  const fitsSocket = encoderFitsBoard(part, board);
  if (fitsSocket !== null) {
    fit.push({
      label: 'Has a PCB socket', value: fitsSocket ? 'Yes' : 'No',
      why: fitsSocket ? undefined : 'Only the EC11 has a socket made for the PCB; chosen, this part is not drawn on the PCB.',
    });
  }
  if (refusal) fit.push({ label: 'For this board', value: 'No', why: refusal });
  const source: InfoRow[] = [];
  const add = (label: string, value: unknown) => {
    if (typeof value === 'string' && value.trim() !== '') source.push({ label, value });
  };
  add('Part author', part.entry?.author);
  add('Part licence', part.entry?.license);
  add('Datasheet', (part.entry?.dimensions as Record<string, unknown> | undefined)?.datasheet_reference);
  return { partName: part.name, partThumb: part.thumbPath, socketName: '', capName: '', specs, fit, source };
}

/** The toggles' values for `part`: the user's picks in the open picker where made, else the placement held (the selected
 * instance's, or the encoder's), else the file's reading (an MCU's stand face: the selected footprint's or mark's,
 * `footprint`, else the half's first bay; any other part the face the selected footprint is drawn on, else the PCB's top). A board of
 * one body goes to `both` only. A single-faced part's face is its stance on the face it mounts to (`stanceOf`). The
 * body (`bodies`) is always one the part is offered (`bodiesOf`): the pick, else the held instance's, else the body its
 * kind lives in; a body outside the offered ones is passed over, never written. */
export function placementViewOf(
  board: LykillBoard | null, part: Pick<WallPickerPart, 'kind' | 'option'>, held: PartPlacement & { footprint?: string }, picks: PartPlacement,
  bodies: { picked: PartBody | null; held: PartBody | null } = { picked: null, held: null },
  footprint: { id: string; drawn: PartMount } | null = null,
): PlacementView {
  const { kind, option } = part;
  const split = Boolean(board?.topology.bodies.includes('left') && board.topology.bodies.includes('right'));
  const halves = split ? picks.halves ?? fileHalvesOf(board, kind, held) : 'both';
  if (kind === 'pcbEncoder') return { halves, mount: 'top', components: 'up', body: 'wall' };
  const body = split ? (halves === 'right' ? 'right' : 'left') : 'center';
  const mount = kind === 'mcu'
    ? mcuMountingOf(board, body, { ...held, mount: picks.mount ?? held.mount, components: null, footprint: footprint?.id ?? held.footprint }).mount
    : picks.mount ?? held.mount ?? footprint?.drawn ?? 'top';
  const offered = bodiesOf(board, part);
  const offeredOr = (body: PartBody | null): PartBody | null => (body !== null && offered.includes(body) ? body : null);
  return {
    halves, mount, components: stanceOf(option, mount, picks.components ?? held.components ?? 'up'),
    body: offeredOr(bodies.picked) ?? offeredOr(bodies.held) ?? offered[0],
  };
}

/** The bodies `part` is offered, the one its kind lives in first: those its kind has a mount for (`BoardPartSpec.bodies`),
 * the faceplate only where its option declares a band and a rule for it (`takesFaceplate`). A PCB board's parts and an
 * encoder record have no Body: a wall. Throws, naming the part, where its kind has no body its option can stand in. */
function bodiesOf(board: LykillBoard | null, part: Pick<WallPickerPart, 'kind' | 'option'>): readonly PartBody[] {
  if (isPcbBoardFile(board) || part.kind === 'pcbEncoder') return ['wall'];
  const offered = BOARD_PART_SPECS[part.kind].bodies.filter((body) => body === 'wall' || takesFaceplate(part.option));
  if (offered.length === 0) throw new Error(`part ${part.kind}:${part.option.value}: its kind lives in the faceplate and its folder declares no mount band and mounting rule for it`);
  return offered;
}

/** Whether the Mount toggle applies: a PCB part (an MCU, or a part soldered on the PCB) on a PCB board. */
const showsMount = (board: LykillBoard | null, part: Pick<WallPickerPart, 'kind' | 'option'>): boolean =>
  isPcbBoardFile(board) && (part.kind === 'mcu' || isPcbPartOption(part.kind, part.option));

/** Whether the Body toggle applies: the part is offered both bodies (`bodiesOf`); a choice of one is not a choice. */
const showsBody = (board: LykillBoard | null, part: Pick<WallPickerPart, 'kind' | 'option'>): boolean =>
  bodiesOf(board, part).length > 1;

/** The body `part` stands in. */
export const bodyOf = (part: Pick<PartInstance, 'faceplate'>): PartBody => (inFaceplate(part) ? 'faceplate' : 'wall');

/** The placement toggles `part` is offered beside Apply: Mount and Face withheld for a kind that takes no placement chips
 * (`takesPlacementChips`: an option that is a bored part, whose face is the surface it is set in); Body as `showsBody` reads it. */
export const placementChipsOf = (board: LykillBoard | null, part: Pick<WallPickerPart, 'kind' | 'option'>): { mount: boolean; body: boolean; face: boolean } => {
  const chips = takesPlacementChips(part.option);
  return { mount: chips && showsMount(board, part), body: showsBody(board, part), face: chips };
};

/** Whether the Face toggle is locked: a single-faced part has its declared stance alone. */
export const faceLocked = (part: Pick<WallPickerPart, 'option'>): boolean => part.option.faced === 'single';

/** The board's first instance of `part`'s kind and registry value; none when the board holds none (or `part` is an encoder). */
export function heldInstanceOf(parts: readonly PartInstance[], part: WallPickerPart | undefined): PartInstance | null {
  if (!part || part.kind === 'pcbEncoder') return null;
  return parts.find((p) => p.kind === part.kind && p.type === part.option.value) ?? null;
}

/** The socket `part` is set in on `instance` (the board's instance of that part: its own, else the part's default); `undefined`
 * for a part that takes one socket. */
export const wallSocketOf = (part: WallPickerPart, instance: Pick<PartInstance, 'type' | 'socket'> | null | undefined): string | undefined =>
  optionInSocket(part.option, instance?.type === part.option.value ? instance.socket : undefined).socket;

export interface WallPartSelection {
  /** The board's parts, the store's list. */
  parts: readonly PartInstance[];
  /** The placed part selected in the viewport (no key selected); `null` with none. */
  selected: PartInstance | null;
  /** The encoder the PCB board's records take, its halves and its socket. */
  encoderType: string;
  encoderPlacement: PartPlacement;
  encoderSocket: string;
  /** Applies `part` with `placement` in `socket` (absent: the part's own): `target`, the instance it goes to, takes it in
   * place (its seat and cut kept); with none (Add), it is added as a new instance at its kind's landing point. With
   * `footprint` (the footprint zone selected), the instance stands on that footprint (`PartInstance.footprint`). An
   * encoder sets the project's encoder pick, its halves and its socket. */
  apply: (part: WallPickerPart, placement: PlacementView, target: PartInstance | null, socket?: string, footprint?: string) => void;
  /** Takes `target` off `halves` (the picker's half selector, once touched); with none, off the half it is selected on in
   * the viewport, else off both. */
  remove: (target: PartInstance, halves: PartHalves | null) => void;
}

/** The board's parts, the placed part selected, and the picks that add, replace and remove. */
export function useWallPartSelection(): WallPartSelection {
  const parts = useKeyboardStore((s) => s.parts);
  const selectedId = useKeyboardStore((s) => (s.selectedKeyId ? null : selectedPartOf(s)?.id ?? null));
  const encoderType = useKeyboardStore((s) => s.encoderType);
  const encoderSocket = useKeyboardStore((s) => s.encoderSocket);
  const encoderPlacement = useKeyboardStore((s) => s.encoderPlacement);
  return useMemo(() => {
    const selected = parts.find((p) => p.id === selectedId) ?? null;
    return {
      parts,
      selected,
      encoderType,
      encoderPlacement,
      encoderSocket,
      apply: (part, placement, target, socket, footprint) => {
        const store = useKeyboardStore.getState();
        if (part.kind === 'pcbEncoder') {
          // A pick is the user's own: a board save writes it.
          store.updateParams({
            encoderType: part.option.value,
            encoderPicked: true,
            encoderPlacement: { ...store.encoderPlacement, halves: placement.halves },
            ...(socket !== undefined ? { encoderSocket: socket } : {}),
          });
          return;
        }
        addWallPart(part, placement, target, socket, footprint);
      },
      remove: (target, halves) => {
        const store = useKeyboardStore.getState();
        const selected = selectedPartOf(store);
        store.removePart(target.id, halves ?? (selected?.id === target.id ? selected.side : 'both'));
      },
    };
  }, [parts, selectedId, encoderType, encoderSocket, encoderPlacement]);
}
