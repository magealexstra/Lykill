/**
 * partCatalog.keyParts -- THE PARTS THAT TAKE A KEY'S PLACE, MADE FROM CATALOG ENTRIES (a pure function of the entries,
 * as `partCatalog.options.ts` and `partCatalog.sockets.ts` are). Every folder whose `part` block is of kind `keySwitch`
 * (`peripheralCatalog.part.ts`) is one switch standard: its model, its placement and every measured figure the rules
 * read, in its `key` block. The folders are checked whole when the catalog is built (`vite.peripheralCatalog.part.ts`);
 * what the reader checks again is what only it can: the standard is one the app builds with, and a keycap's default
 * profile is one the app has caps for. Every folder of kind `keyRotary` is one rotary part (`rotary` block): its model,
 * the sockets it may take with each seat, and its measured body.
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure 7-bit ASCII.
 */

import type { KeycapProfile, SwitchType } from '../types/keyboardTypes.catalogEnums';
import type { PeripheralCatalogEntry } from './peripheralCatalog';
import { resolvedPartsOf, type PartKeyDeclaration, type PartMounting, type ResolvedPart, type PartBoxMm } from './peripheralCatalog.part';
import { KEYCAP_FOOTPRINT_MM } from './keyPitch.footprints';
import type { LykillRotaryFamily, LykillRotarySocket } from '@/types/lykillBoard.keyPart';

/** The switch standards the app builds with, as the store spells them, in the pickers' order. */
export const ALL_SWITCH_TYPES: readonly SwitchType[] = ['MX', 'ChocV2', 'ChocV1', 'KS33'];

const WEB_PERIPHERALS = '/assets/peripherals';

/** A switch standard's part (kind `keySwitch`). */
export interface KeySwitchOption {
  kind: 'keySwitch';
  /** The standard, the part's id. */
  id: SwitchType;
  label: string;
  desc: string;
  /** The part's folder in the peripheral catalog (`peripheralCatalog.ts` key). */
  folder: string;
  /** The part's model, a web path. */
  glbPath: string;
  thumbPath?: string;
  /** The measured facts; a keycap's default profile is one the app has caps for. */
  key: PartKeyDeclaration & { cap: { kind: 'keycap'; defaultProfile: KeycapProfile } | { kind: 'knob' } | { kind: 'none' } };
}

/** A part that takes a key's place. */
export type KeyPartOption = KeySwitchOption;

/** The rotary parts the app builds with, in the part picker's order. */
export const ALL_ROTARY_FAMILIES: readonly LykillRotaryFamily[] = ['ec11_rotary', 'ky040_sunfounder', 'wh148_potentiometer'];

/** The rotary sockets the app builds with. */
const ALL_ROTARY_SOCKETS: readonly LykillRotarySocket[] = ['ec11_handwired', 'ec11_pcb', 'ky040_sunfounder_handwired', 'wh148_handwired'];

/** A rotary part (kind `keyRotary`). */
export interface KeyRotaryOption {
  kind: 'keyRotary';
  /** The family, the part's id. */
  id: LykillRotaryFamily;
  label: string;
  desc: string;
  /** The part's folder in the peripheral catalog (`peripheralCatalog.ts` key). */
  folder: string;
  /** The part's model, a web path. */
  glbPath: string;
  thumbPath?: string;
  /** The sockets it may take with each seat and how the plate meets each (`PartMounting`), its default (the hand-wired
   * one) first. */
  fits: readonly { socket: LykillRotarySocket; seatAbovePlateTopMm: number; mounting: PartMounting }[];
  bodyUndersideBelowOriginMm?: number;
  modelBoundsMm: PartBoxMm;
}

const isKeycapProfile = (name: string): name is KeycapProfile => Object.prototype.hasOwnProperty.call(KEYCAP_FOOTPRINT_MM, name);

/** The switch part a `keySwitch` folder declares. Throws, naming the folder, for a standard or a cap profile the app does
 * not know. */
function keySwitchOf(entry: PeripheralCatalogEntry, part: ResolvedPart): KeySwitchOption {
  const key = part.key;
  if (!key) throw new Error(`${entry.relPath}/dimensions.json: part ${part.id} is kind keySwitch and has no key block`);
  const standard = ALL_SWITCH_TYPES.find((t) => t === key.standard);
  if (!standard) throw new Error(`${entry.relPath}/dimensions.json: part ${part.id} key.standard names ${key.standard}, which is not a switch standard (${ALL_SWITCH_TYPES.join(', ')})`);
  const cap = key.cap;
  if (cap.kind === 'keycap' && !isKeycapProfile(cap.defaultProfile)) {
    throw new Error(`${entry.relPath}/dimensions.json: part ${part.id} key.cap.defaultProfile names ${cap.defaultProfile}, which is not a keycap profile`);
  }
  const dir = `${WEB_PERIPHERALS}/${entry.relPath}`;
  return {
    kind: 'keySwitch',
    id: standard,
    label: part.label,
    desc: part.desc,
    folder: entry.relPath,
    glbPath: part.model === '' ? '' : `${dir}/${part.model}`,
    ...(part.thumb !== undefined ? { thumbPath: `${dir}/${part.thumb}` } : {}),
    key: key as KeySwitchOption['key'],
  };
}

/** The rotary part a `keyRotary` folder declares. Throws, naming the folder, for a family or a socket the app does not
 * know. */
function keyRotaryOf(entry: PeripheralCatalogEntry, part: ResolvedPart): KeyRotaryOption {
  const rotary = part.rotary;
  if (!rotary) throw new Error(`${entry.relPath}/dimensions.json: part ${part.id} is kind keyRotary and has no rotary block`);
  const family = ALL_ROTARY_FAMILIES.find((f) => f === part.id);
  if (!family) throw new Error(`${entry.relPath}/dimensions.json: part ${part.id} is not a rotary part the app builds with (${ALL_ROTARY_FAMILIES.join(', ')})`);
  const dir = `${WEB_PERIPHERALS}/${entry.relPath}`;
  return {
    kind: 'keyRotary',
    id: family,
    label: part.label,
    desc: part.desc,
    folder: entry.relPath,
    glbPath: part.model === '' ? '' : `${dir}/${part.model}`,
    ...(part.thumb !== undefined ? { thumbPath: `${dir}/${part.thumb}` } : {}),
    fits: rotary.fits.map((fit) => {
      const socket = ALL_ROTARY_SOCKETS.find((s) => s === fit.socket);
      if (!socket) throw new Error(`${entry.relPath}/dimensions.json: part ${part.id} rotary.fits names ${fit.socket}, which is not a rotary socket (${ALL_ROTARY_SOCKETS.join(', ')})`);
      return { socket, seatAbovePlateTopMm: fit.seatAbovePlateTopMm, mounting: fit.mounting };
    }),
    ...(rotary.bodyUndersideBelowOriginMm !== undefined ? { bodyUndersideBelowOriginMm: rotary.bodyUndersideBelowOriginMm } : {}),
    modelBoundsMm: rotary.modelBoundsMm,
  };
}

/** Every rotary part `entries` declare, by family. */
export function keyRotaryPartsOf(entries: readonly PeripheralCatalogEntry[]): Readonly<Record<string, KeyRotaryOption>> {
  const parts: Record<string, KeyRotaryOption> = {};
  for (const entry of entries) {
    if (!entry.part) continue;
    for (const part of resolvedPartsOf(entry.part)) {
      if (part.kind === 'keyRotary') parts[part.id] = keyRotaryOf(entry, part);
    }
  }
  return parts;
}

/** Every part `entries` declare that takes a key's place, by id. */
export function keyPartsOf(entries: readonly PeripheralCatalogEntry[]): Readonly<Record<string, KeyPartOption>> {
  const parts: Record<string, KeyPartOption> = {};
  for (const entry of entries) {
    if (!entry.part) continue;
    for (const part of resolvedPartsOf(entry.part)) {
      if (part.kind === 'keySwitch') parts[part.id] = keySwitchOf(entry, part);
    }
  }
  return parts;
}
