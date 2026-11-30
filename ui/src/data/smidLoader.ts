/**
 * The craft loader: the crafts the Craft tab's picker lists (the craft index, `smidLoader.files.ts`, and the crafts
 * Load brought this session) and a craft's open, its file read and validated whole (`smidLoader.validation.ts`). A
 * file that fails is refused with one plain line; nothing is defaulted.
 *
 * A craft file Load opens (`registerLoadedCraft`) is held for the session only, beside the shipped crafts: an id the
 * app has loads beside it, under the next free id (`plain-panel-2`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillSmid, LykillSmidKind } from '../types/lykillSmid';
import { nextFreeId } from '../services/projectFileService.kinds';
import { smidIndex, smidModules } from './smidLoader.files';
import { SmidValidationError, validateSmidFile } from './smidLoader.validation';

/** One craft as the picker lists it. */
export interface CraftListing {
  id: string;
  name: string;
  /** Null where the file's kind cannot be read: listed under both kinds, and refused when opened. */
  kind: LykillSmidKind | null;
}

/** The crafts Load brought this session, by id: each file checked whole when it came in. */
const loadedCrafts = new Map<string, LykillSmid>();

/** Every listed craft: the index's, then the ones loaded this session. */
const listedCrafts = (): CraftListing[] => [
  ...smidIndex,
  ...[...loadedCrafts.values()].map((file) => ({ id: file.id, name: file.name, kind: file.kind })),
];

/** The crafts of `kind`, by id, with every craft whose kind cannot be read. */
export function listCrafts(kind: LykillSmidKind): CraftListing[] {
  return listedCrafts().filter((record) => record.kind === kind || record.kind === null);
}

/** A craft file whose kind could not be read: its id and why. */
export interface InvalidCraftFile {
  id: string;
  reason: string;
}

/** Every craft file the index could not read the kind of, with the reason the index recorded. */
export function invalidCraftFiles(): InvalidCraftFile[] {
  return smidIndex.flatMap((record) => (record.fault === undefined ? [] : [{ id: record.id, reason: record.fault }]));
}

/** The listing of craft `id`, or null when no craft has that id. */
export function craftListingOf(id: string): CraftListing | null {
  return listedCrafts().find((record) => record.id === id) ?? null;
}

const pathOf = (id: string): string => `../../../assets/smid/${id}/lykill-smid.json`;

/** Craft `id`'s file, validated whole; the refusal's line where it fails. A craft loaded this session is its own copy. */
export async function loadCraft(id: string): Promise<{ craft: LykillSmid } | { refusal: string }> {
  const loaded = loadedCrafts.get(id);
  if (loaded) return { craft: structuredClone(loaded) };
  const path = pathOf(id);
  const source = `assets/smid/${id}/lykill-smid.json`;
  const load = Object.prototype.hasOwnProperty.call(smidModules, path) ? smidModules[path] : undefined;
  if (!load) return { refusal: `Craft file ${source} is not found.` };
  // A file that is not JSON fails in the import itself.
  let raw: unknown;
  try {
    raw = ((await load()) as { default: unknown }).default;
  } catch {
    return { refusal: `Craft file ${source} is refused: it cannot be read as JSON.` };
  }
  try {
    return { craft: validateSmidFile(raw, id, source) };
  } catch (err) {
    if (err instanceof SmidValidationError) return { refusal: err.message };
    throw err;
  }
}

/** Is craft `id` one Load opened this session (held in the page, with no file of its own in `assets/smid`)? */
export function isLoadedCraft(id: string): boolean {
  return loadedCrafts.has(id);
}

/**
 * A craft file Load opened (`raw`, the file `fileName`'s content), checked whole and held for the session under its
 * id, or under the next free id where the app has that id (its `id` field rewritten to match). Returns the id and kind
 * it is listed under; throws, naming the file and the field, for a file that fails the check.
 */
export function registerLoadedCraft(raw: unknown, fileName: string): { id: string; kind: LykillSmidKind } {
  const ownId = typeof raw === 'object' && raw !== null && typeof (raw as { id?: unknown }).id === 'string' ? (raw as { id: string }).id : '';
  const id = ownId === '' ? ownId : nextFreeId(ownId, (candidate) => craftListingOf(candidate) !== null);
  const file = validateSmidFile(id === ownId ? raw : { ...(raw as object), id }, id, fileName);
  loadedCrafts.set(id, structuredClone(file));
  return { id, kind: file.kind };
}
