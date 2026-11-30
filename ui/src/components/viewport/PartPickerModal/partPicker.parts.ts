/**
 * partPicker.parts -- the parts a key can take, as the picker's grid reads them. Pure data and
 * rules, no React: the grid is built from the parts' one list, never a list of its own. The switch standards are
 * `KEY_PARTS`, the rotary parts `KEY_ROTARY_PART_LIST` (`partCatalog.ts`), each part's sockets the registries' (`socketVariants.ts`,
 * `keyModels.rotaryParts.ts`), and the catalog (`peripheralCatalog.ts`) names each one's thumbnail and name: a card
 * finds its catalog entry by the entry's storehouse path, never as the first entry of a family.
 *
 * The board's mode decides which parts and sockets are listed. On a PCB board in PCB mode only the universal sockets
 * and the sockets made for the PCB (`pcbFirst`) are listed, the PCB one first as the part's default; off one, only the
 * universal and the hand-wired ones (a socket a mode refuses is not listed at all; a rotary part's sockets, the EC11's
 * PCB socket among them, sit on every board and are always listed, the PCB one first on a PCB board). A switch standard the PCB's file
 * does not list has no footprint on it, and a socket built for a larger pitch than the board's (`minBoardPitchMm`:
 * the One-for-All, MX pitch) is not for a smaller-pitch board. A part left with no socket is SHOWN, greyed, with its
 * reason (the card's info popover).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { PERIPHERAL_CATALOG, PERIPHERAL_LIST, type PeripheralCatalogEntry } from '@/data/peripheralCatalog';
import { getDefaultSocketVariant, getSocketVariantsForSwitch, socketVariantRefusal } from '@/data/socketVariants';
import { KEY_ROTARY_PART_LIST, keySwitchPartOf, ROTARY_SOCKETS } from '@/data/partCatalog';
import type { KeyRotaryOption } from '@/data/partCatalog.keyParts';
import { resolveSocketModelPath } from '@/components/viewport/keyModels/keyModels.socketPaths';
import type { SwitchType } from '@/types/keyboardTypes';
import type { SwitchFamily } from '@/types/keyboardTypes.catalogEnums';
import type { LykillKeyPart, LykillKeySocket } from '@/types/lykillBoard.keyPart';

/** What a part of the grid is: a switch, an encoder or a potentiometer. */
type PartKind = 'switch' | 'encoder' | 'potentiometer';

export const PART_KIND_LABEL: Record<PartKind, string> = {
  switch: 'Switches',
  encoder: 'Encoders',
  potentiometer: 'Potentiometers',
};

/** The switch standards, in the order the second row of the Key switches chip shows them. */
export const STANDARD_ORDER: readonly SwitchFamily[] = ['MX', 'KS33', 'ChocV1', 'ChocV2'];

export const STANDARD_LABEL: Record<SwitchFamily, string> = {
  MX: 'MX',
  KS33: 'KS-33',
  ChocV1: 'Choc V1',
  ChocV2: 'Choc V2',
};

/** One socket a part can sit in. */
export interface PickerSocket {
  id: LykillKeySocket;
  label: string;
  /** The catalog's thumbnail for this socket; '' when it has none. */
  thumbPath: string;
  /** Made for hand wiring only: it has no seat on a PCB. */
  handWiredOnly: boolean;
  /** Made for a PCB: a PCB board lists it first (a switch's socket made for one is also refused on any other board). */
  pcbFirst: boolean;
  /** The catalog entry of the socket's model (its name, source and figures). */
  entry?: PeripheralCatalogEntry;
}

/** One part of the grid. */
export interface PickerPart {
  id: LykillKeyPart;
  kind: PartKind;
  /** The switch standard, for a switch part. */
  standard?: SwitchFamily;
  name: string;
  thumbPath: string;
  /** The catalog entry of the part (its name, figures and source). */
  entry?: PeripheralCatalogEntry;
  /** The part's sockets, its default first. */
  sockets: PickerSocket[];
}

/** What the board lets a key take. */
export interface PickerMode {
  /** A PCB board in PCB mode. */
  pcb: boolean;
  /** The switch standards the board offers (the PCB's file list on a PCB board, else all). */
  standards: readonly SwitchType[];
  /** The board's key pitch, mm: the smaller axis of its switch standard's pitch (`switchPitchMm`), as the keep-out reads it. */
  boardPitchMm: number;
}

/** Each switch standard's card, by its catalog entry's storehouse path. */
const SWITCH_CATALOG_PATH: Record<SwitchFamily, string> = {
  MX: 'switches/mx/kailh_mx',
  KS33: 'switches/gateron_ks33/gateron_ks33_low_profile',
  ChocV1: 'switches/choc_v1/kailh_choc_v1',
  ChocV2: 'switches/choc_v2/kailh_choc_v2',
};

/** The catalog entry at storehouse path `path`. */
function catalogEntryAt(path: string): PeripheralCatalogEntry | undefined {
  return PERIPHERAL_CATALOG[path];
}

/** The socket entry whose GLB is `path` (a folder that declares a socket: under `sockets/`, or in its part's folder). */
function socketEntryOfPath(path: string): PeripheralCatalogEntry | undefined {
  return PERIPHERAL_LIST.find((e) => e.part?.socket !== undefined && (e.glbPath === path || (e.glbPaths ?? []).includes(path)));
}

function switchPart(type: SwitchType): PickerPart {
  const entry = catalogEntryAt(SWITCH_CATALOG_PATH[type]);
  const fallback = getDefaultSocketVariant(type);
  const sockets = getSocketVariantsForSwitch(type)
    .map((v): PickerSocket => {
      const socketEntry = socketEntryOfPath(resolveSocketModelPath(v.id, type, 'right'));
      return { id: v.id, label: v.label, thumbPath: socketEntry?.thumbPath ?? '', handWiredOnly: v.handWiredOnly, pcbFirst: v.pcbOnly, entry: socketEntry };
    })
    .sort((a, b) => Number(b.id === fallback) - Number(a.id === fallback));
  return {
    id: type, kind: 'switch', standard: type, name: entry?.name ?? keySwitchPartOf(type).label,
    thumbPath: entry?.thumbPath ?? '', entry, sockets,
  };
}

function rotaryPart(part: KeyRotaryOption): PickerPart {
  const family = part.id;
  const entry = catalogEntryAt(`encoders/${family}`);
  return {
    id: family,
    kind: family.includes('potentiometer') ? 'potentiometer' : 'encoder',
    name: entry?.name ?? part.label,
    thumbPath: entry?.thumbPath ?? '',
    entry,
    sockets: part.fits.map((fit): PickerSocket => {
      const socket = ROTARY_SOCKETS[fit.socket];
      const socketEntry = socketEntryOfPath(socket.path);
      return {
        id: fit.socket, label: socket.label, thumbPath: socketEntry?.thumbPath ?? '',
        handWiredOnly: fit.socket.endsWith('_handwired'), pcbFirst: socket.pcbFirst, entry: socketEntry,
      };
    }),
  };
}

/** Every part a key can take: the switch standards, then the rotary parts. */
export const PICKER_PARTS: readonly PickerPart[] = [
  ...STANDARD_ORDER.map(switchPart),
  ...KEY_ROTARY_PART_LIST.map(rotaryPart),
];

/** The part `id` names. */
export function pickerPartOf(id: LykillKeyPart | undefined): PickerPart | undefined {
  return PICKER_PARTS.find((p) => p.id === id);
}

/** Whether the board's mode lists `socket` of `part`. A switch socket follows `socketVariantRefusal` (made for hand
 * wiring on a PCB in PCB mode, made for a PCB anywhere else, built for a larger pitch than the board's); a rotary
 * socket sits on every board and is always listed. */
function socketListed(part: PickerPart, socket: PickerSocket, mode: PickerMode): boolean {
  if (part.standard) return socketVariantRefusal(socket.id, { pcb: mode.pcb, boardPitchMm: mode.boardPitchMm }) === null;
  return true;
}

/** The sockets of `part` the board's mode lists (none when the board does not offer the part's switch standard), its
 * default first: on a PCB board in PCB mode the sockets made for the PCB lead, else the part's own default. A socket
 * the mode refuses is not in the list. */
export function socketsForMode(part: PickerPart, mode: PickerMode): PickerSocket[] {
  if (part.standard && !mode.standards.includes(part.standard)) return [];
  const listed = part.sockets.filter((socket) => socketListed(part, socket, mode));
  return mode.pcb ? [...listed.filter((s) => s.pcbFirst), ...listed.filter((s) => !s.pcbFirst)] : listed;
}

/** Why `part` cannot be picked on this board, or null when it can (the greyed card's reason). */
export function unpickableReason(part: PickerPart, mode: PickerMode): string | null {
  if (socketsForMode(part, mode).length > 0) return null;
  if (part.standard) {
    const listed = mode.standards.map((t) => STANDARD_LABEL[t]).join(', ');
    return `This board is a PCB board, and its PCB takes ${listed || 'no switch standard'} only: ${STANDARD_LABEL[part.standard]} has no footprint on it.`;
  }
  return 'This board is a PCB board, and this part has no PCB socket: it is made for hand wiring only.';
}

/** Whether `part` matches the search text (its name, its id and its kind's label, every word of the query). */
export function partMatches(part: PickerPart, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = [part.name, part.id, PART_KIND_LABEL[part.kind], part.standard ? STANDARD_LABEL[part.standard] : '']
    .join(' ').toLowerCase();
  return words.every((w) => haystack.includes(w));
}
