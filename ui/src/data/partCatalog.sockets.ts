/**
 * partCatalog.sockets -- THE KEY SOCKET VARIANTS AND THE ENCODER SOCKETS, MADE FROM CATALOG ENTRIES (a pure function
 * of the entries, as `partCatalog.options.ts` is). Every folder whose `part` block is of kind `keySocket` declares one
 * model of a socket variant; a variant that spans several folders (the direct-solder socket's Choc V1 and Choc V2
 * bodies) is one option with one `SocketModelEntry` per folder. Every folder of kind `encoderSocket` is one rotary
 * socket. The options list by label, a plain string compare with case aside.
 *
 * The folders are checked whole when the catalog is built (`vite.peripheralCatalog.part.ts`); what the reader checks
 * again is what only it can: a standard a socket takes must be a switch standard the app knows.
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure 7-bit ASCII.
 */

import type { SocketBandScan, SocketModelEntry, SocketVariantOption, SwitchType } from '../types/keyboardTypes.catalogEnums';
import { ALL_SWITCH_TYPES } from './partCatalog.keyParts';
import type { PeripheralCatalogEntry } from './peripheralCatalog';
import {
  isKeySocketDeclaration,
  resolvedPartsOf,
  type PartKeySocketDeclaration,
  type ResolvedPart,
} from './peripheralCatalog.part';

const WEB_PERIPHERALS = '/assets/peripherals';

/** The socket variants and the rotary sockets the catalog declares. */
export interface SocketCatalog {
  variants: SocketVariantOption[];
  rotary: Readonly<Record<string, RotarySocketModel>>;
}

const byLabel = (a: { label: string }, b: { label: string }): number =>
  a.label.localeCompare(b.label, 'en', { numeric: true, sensitivity: 'base' });

const switchTypeOf = (entry: PeripheralCatalogEntry, part: ResolvedPart, name: string): SwitchType => {
  const found = ALL_SWITCH_TYPES.find((t) => t === name);
  if (!found) throw new Error(`${entry.relPath}/dimensions.json: part ${part.id} socket.takes names ${name}, which is not a switch standard (${ALL_SWITCH_TYPES.join(', ')})`);
  return found;
};

/** The model one key socket folder declares. */
function modelEntryOf(entry: PeripheralCatalogEntry, part: ResolvedPart, socket: PartKeySocketDeclaration): SocketModelEntry {
  const dir = `${WEB_PERIPHERALS}/${entry.relPath}`;
  return {
    folder: entry.relPath,
    takes: socket.takes.map((t) => switchTypeOf(entry, part, t)),
    clearanceMm: socket.clearanceMm,
    modelHeightMm: socket.modelHeightMm,
    path: part.model === '' ? '' : `${dir}/${part.model}`,
    ...(socket.ledSides ? { ledSides: { north: `${dir}/${socket.ledSides.north}`, south: `${dir}/${socket.ledSides.south}` } } : {}),
  };
}

/** One variant's declarations: the first folder's shared facts (the plugin checked every folder agrees on them), a model
 * per folder and the folders' band rows. */
interface VariantFolders {
  part: ResolvedPart;
  socket: PartKeySocketDeclaration;
  models: SocketModelEntry[];
  band: SocketBandScan[];
}

function optionOf(v: VariantFolders): SocketVariantOption {
  const { part, socket, models } = v;
  return {
    id: part.id,
    label: part.label,
    sublabel: socket.sublabel,
    clearanceMm: Math.max(...models.map((m) => m.clearanceMm)),
    supportedSwitches: [...new Set(models.flatMap((m) => m.takes))],
    models,
    modelHeightMm: models.length === 1 ? models[0].modelHeightMm : Object.fromEntries(models.flatMap((m) => m.takes.map((t) => [t, m.modelHeightMm]))),
    handWiredOnly: socket.handWiredOnly,
    pcbOnly: socket.pcbOnly,
    ...(socket.minBoardPitchMm !== undefined ? { minBoardPitchMm: socket.minBoardPitchMm } : {}),
    switchSeatAboveSocketMm: socket.seatAboveMm,
    band: v.band,
  };
}

/** The rotary socket an encoder socket folder declares. */
function rotarySocketOf(entry: PeripheralCatalogEntry, part: ResolvedPart): RotarySocketModel {
  const socket = part.socket;
  if (!socket || isKeySocketDeclaration(socket)) throw new Error(`${entry.relPath}/dimensions.json: part ${part.id} is kind encoderSocket and has no encoder socket block`);
  return {
    id: part.id,
    label: part.label,
    path: `${WEB_PERIPHERALS}/${entry.relPath}/${part.model}`,
    depthBelowPlateTopMm: socket.depthBelowPlateTopMm,
    pcbFirst: socket.pcbOnly,
    band: socket.band,
  };
}

/** Every key socket variant and rotary socket `entries` declare. */
export function socketCatalogOf(entries: readonly PeripheralCatalogEntry[]): SocketCatalog {
  const variants = new Map<string, VariantFolders>();
  const rotary: RotarySocketModel[] = [];
  for (const entry of entries) {
    if (!entry.part) continue;
    for (const part of resolvedPartsOf(entry.part)) {
      const socket = part.socket;
      if (!socket) continue;
      if (part.kind === 'encoderSocket') {
        rotary.push(rotarySocketOf(entry, part));
        continue;
      }
      if (!isKeySocketDeclaration(socket)) throw new Error(`${entry.relPath}/dimensions.json: part ${part.id} is kind ${part.kind} and has no key socket block`);
      const held = variants.get(part.id) ?? { part, socket, models: [], band: [] };
      held.models.push(modelEntryOf(entry, part, socket));
      held.band.push(...socket.band);
      variants.set(part.id, held);
    }
  }
  const options = [...variants.values()].map(optionOf).sort(byLabel);
  return { variants: options, rotary: Object.fromEntries(rotary.sort(byLabel).map((s) => [s.id, s])) };
}

/** A rotary socket asset, as its folder declares it: its GLB, and how deep its body reaches below the plate's top where it
 * meets the plate (its collar and its plate hole; a KY-040 breakout socket's bracket hangs further, below the slab). */
export interface RotarySocketModel {
  id: string;
  label: string;
  path: string;
  depthBelowPlateTopMm: number;
  /** Made for a PCB: a PCB board lists it first. A rotary socket sits on any board. */
  pcbFirst: boolean;
  /** The socket GLB's band, written by `npm run sockets:measure -- --bands`. */
  band: readonly SocketBandScan[];
}
