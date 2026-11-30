/**
 * The board loader: the board list (the shipped board index, the boards a save wrote this session and the loaded
 * project's boards), the tier test, and a board's load, validated, its outline set from its njosn, its
 * saved assignment applied. A change of the list tells the listeners.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { LykillBoard } from "../types/lykillBoard";
import type { LykillNjosn } from "../types/lykillNjosn";
import { validateNjosn, validateOutlinePlace, validatePartFootprints, withNjosnFootprintPlans, withNjosnOutline } from "./boardLoader.njosn";
import { applyBoardAssignment, seedEncoderKeys } from "./boardLoader.assignment";
import type { KeyCounts } from "./boardKeyCounts";
import { validateBoardFile } from "./boardLoader.validation";
import { expandKeySpecs } from "./boardLoader.keySpecs";
import { validateSwitchStandard } from "./boardSwitchStandard";
import { validateKeySockets } from "./boardLoader.validation.sockets";
import { CATALOG_PART_KINDS } from "./partCatalog";
import * as boardFiles from "./boardLoader.files";
import type { BoardIndexRecord } from "virtual:board-index";
import {
  type ProjectBoardPlace, type ProjectBoardRecord,
  addProjectBoards, isProjectBoard, projectBoardOf, projectBoardRecords,
} from "./boardLoader.projectBoards";

export { isProjectBoard };
export type { ProjectBoardPlace };

const { boardModules, njosnModules, boardIndex } = boardFiles;

/**
 * The boards a save wrote during this session, by id: the record the save's reply carried. The dev server sends no hot
 * update, so the board files and the index the page loaded do not hold a board written since; a record here lists the
 * board, and takes the index's record's place for a board rewritten (its key counts).
 */
const savedRecords = new Map<string, BoardIndexRecord>();

/** The tier test's answer per listed board id (`isPcbTierBoard`): read once per id from the listing. */
const pcbTierById = new Map<string, boolean>();

/** Raised by one at every change of the board files; a list that follows them re-reads on it. */
let boardFilesVersion = 0;
const boardFilesListeners = new Set<() => void>();

/** Called whenever the board files change (a board rewritten, or a new one written); returns the unsubscribe. */
export function subscribeBoardFiles(listener: () => void): () => void {
  boardFilesListeners.add(listener);
  return () => boardFilesListeners.delete(listener);
}

/** The board files' version (for `useSyncExternalStore` with `subscribeBoardFiles`). */
export const readBoardFilesVersion = (): number => boardFilesVersion;

function announceBoardFilesChanged(): void {
  pcbTierById.clear();
  boardFilesVersion += 1;
  boardFilesListeners.forEach((listener) => listener());
}

/**
 * A board a save wrote, listed at once from the record the save's reply carried: a new board joins the list (the
 * dropdown shows it and it opens), a rewritten board's record stands over the old one (its key counts), and the
 * listeners hear it as a change of the board files.
 */
export function listSavedBoard(record: BoardIndexRecord): void {
  savedRecords.set(record.id, record);
  announceBoardFilesChanged();
}

/**
 * A loaded project's boards join the list beside every board it has (their ids are ones it does not list,
 * `projectStore.boards`); the listeners hear it as a change of the board files.
 */
export function addLoadedProjectBoards(boards: Record<string, LykillBoard>, places?: Record<string, ProjectBoardPlace>): void {
  addProjectBoards(boards, places);
  announceBoardFilesChanged();
}

/** Every listed board's record: the shipped index, a saved board's record over (or beside) it, and the project
 * boards beside both. */
function listedRecords(): ReadonlyArray<ProjectBoardRecord> {
  const project = projectBoardRecords();
  if (savedRecords.size === 0 && project.length === 0) return boardIndex;
  const byId = new Map<string, ProjectBoardRecord>(boardIndex.map((record) => [record.id, record]));
  for (const [id, record] of savedRecords) byId.set(id, record);
  for (const record of project) byId.set(record.id, record);
  return [...byId.values()];
}

type BoardTier = 'pcbs' | 'layouts';

export interface BoardListing {
  id: string;
  /** Display name derived from the id. The board file's own `name` requires
   *  loading it; this list must stay cheap enough to render a dropdown. */
  name: string;
  /** Directory category: split, unibody, gamepad, macropad, plate. */
  category: string;
  /** `pcbs` = Tier 1, KiCad-backed. `layouts` = Tier 2, layout-only. */
  tier: BoardTier;
  /**
   * Whether this board can take an ergonomic key well.
   *
   * Row-staggered boards render correctly but cannot curve -- their keys do not
   * form columns, and the ergonomic engine is column-indexed. The picker uses
   * this to keep the two cleanly separated rather than producing a wrong shape.
   */
  curvable: boolean;
  /**
   * Does this board declare `geometrySource`? A Prebuilt
   * board's switches carry a stored 3D pose, so it builds welled only and Custom's Flat
   * level does not list it -- flattening a sculpted board's real geometry goes
   * against its nature. Cheap to compute:
   * the board index records it (`geometrySource` declared).
   */
  isPrebuilt: boolean;
  /** The board file's keys and thumb keys per body, as the board index counted them (`keyCountsOfFile`). */
  keyCounts: KeyCounts;
}

const prettify = (id: string): string =>
  id
    .split('-')
    .map(part => (/^\d/.test(part) ? part : part.charAt(0).toUpperCase() + part.slice(1)))
    .join(' ');

/**
 * Every board the project actually contains, from the board index (`vite.boardIndex.ts`): the asset tree
 * `assets/keyboards/<tier>/<category>/<board-id>/lykill-board.json` read once at build time, so listing
 * loads no board file.
 *
 * This is the only board list; there is no separate catalog.
 */
export function listBoards(): BoardListing[] {
  if (listedAt?.version !== boardFilesVersion) listedAt = { version: boardFilesVersion, listing: buildListing() };
  return listedAt.listing;
}

/** The list as last built and the version of the board files it was built at (`listBoards`): built again only after a change. */
let listedAt: { version: number; listing: BoardListing[] } | null = null;

/** The merged, sorted list built now. */
function buildListing(): BoardListing[] {
  return listedRecords()
    .map((record): BoardListing => {
      const tier = record.tier as BoardTier;
      // A PCB board is never curved itself; its hand-wired version, made with Save As, is.
      const isPcb = tier === 'pcbs';
      return {
        id: record.id,
        name: prettify(record.id),
        category: record.category,
        tier,
        curvable: isPcb ? false : record.curvable,
        isPrebuilt: record.isPrebuilt,
        keyCounts: record.keyCounts,
      };
    })
    .sort((a, b) =>
      a.tier === b.tier
        ? a.name.localeCompare(b.name)
        : a.tier === 'pcbs'
          ? -1
          : 1,
    );
}

/**
 * Is this board a Tier 1 PCB board (`pcbs`)? The one tier test: a `layouts`-tier board (a sculpted board
 * among them) has no PCB, so PCB mode is never entered for it by Matrix's PCB level.
 */
export function isPcbTierBoard(id: string | null | undefined): boolean {
  if (!id) return false;
  const known = pcbTierById.get(id);
  if (known !== undefined) return known;
  const tier = listBoards().find((b) => b.id === id)?.tier;
  if (tier === undefined) return false;
  pcbTierById.set(id, tier === 'pcbs');
  return tier === 'pcbs';
}

/**
 * The board file at `globPath` read from the server as it is on disk now, past every cache: the
 * `/assets/...` URL the dev server's `serve-root-assets` middleware answers (a build serves its copied
 * `assets/` at the same path). A module import of the same file would give the copy the page loaded.
 */
async function readBoardFileFresh(globPath: string): Promise<LykillBoard> {
  const url = `${import.meta.env.BASE_URL}${globPath.replace(/^(\.\.\/)+/, '')}`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Board file ${globPath} could not be read (${res.status}).`);
  return (await res.json()) as LykillBoard;
}

/**
 * The njosn the board's file points to (`assets.njosnPath`), validated: a PCB board's. `null` for a board that points
 * to none. A board that points to an njosn and has none beside it is refused.
 */
export async function loadBoardNjosn(board: LykillBoard, source = 'board'): Promise<LykillNjosn | null> {
  if (!board.assets.njosnPath) return null;
  const path = Object.keys(njosnModules).find(p => p.includes(`/${board.id}/lykill-njosn.json`));
  if (!path) {
    throw new Error(`Board "${board.id}" (${source}) points to an njosn and has no lykill-njosn.json beside it.`);
  }
  const njosn = ((await njosnModules[path]()) as { default: LykillNjosn }).default;
  validateNjosn(njosn, board.id, path);
  return njosn;
}

/** The board with its outline and footprint boxes set from its njosn, when it has one: a PCB board; every other board
 * comes back as it is. */
async function withOutline(board: LykillBoard, source: string): Promise<LykillBoard> {
  const njosn = await loadBoardNjosn(board, source);
  return njosn ? withNjosnFootprintPlans(withNjosnOutline(board, njosn), njosn) : board;
}

/**
 * Load board `id`, validated, its spec table laid into its keys (`expandKeySpecs`), its outline set (`withOutline`), its
 * saved assignment applied. `fresh`: read the file as it is on disk now (a save re-reading the board it just wrote), not the module the page imported.
 */
export function loadBoard(id: string, options: { fresh?: boolean } = {}): Promise<LykillBoard> {
  // A board change asks for the same board from the board store and the keyboard store at once: one load answers
  // both (a fresh read, and a load asked for after the first settled, read again).
  if (options.fresh) return readBoard(id, options);
  const shared = loadsInFlight.get(id);
  if (shared) return shared;
  const load = readBoard(id, options).finally(() => loadsInFlight.delete(id));
  loadsInFlight.set(id, load);
  return load;
}

/** The loads under way by board id (`loadBoard`). */
const loadsInFlight = new Map<string, Promise<LykillBoard>>();

/**
 * Board `id`'s file as the loader reads it, in the file's own shape and not yet checked: a loaded project's board (its
 * id is no other board's), else a file a save wrote this session (read from the server), else the module the page
 * imported. `fresh`: the file as it is on disk now. `path` names where it was read, for the loader's messages;
 * `project`: it is a loaded project's board.
 */
export async function readBoardFileOf(id: string, options: { fresh?: boolean } = {}): Promise<{ path: string; file: LykillBoard; project: boolean }> {
  // A project board has no file on disk (`fresh` has nothing to re-read): the copy the project carried is the board.
  const projectBoard = projectBoardOf(id);
  // A board a save wrote since the page loaded is not among the board modules (or its module is the older file): it is
  // read from the server, from the place its record gives.
  const saved = savedRecords.get(id);
  const path = projectBoard
    ? `project board ${id}`
    : saved
      ? `assets/keyboards/${saved.tier}/${saved.category}/${id}/lykill-board.json`
      : Object.keys(boardModules).find(p => p.includes(`/${id}/lykill-board.json`));

  if (!path) {
    throw new Error(`Board ID ${id} not found.`);
  }

  const file = projectBoard
    ?? (options.fresh || saved
      ? await readBoardFileFresh(path)
      : ((await boardModules[path]()) as { default: LykillBoard }).default);
  return { path, file, project: projectBoard !== undefined };
}

async function readBoard(id: string, options: { fresh?: boolean }): Promise<LykillBoard> {
  const { path, file, project } = await readBoardFileOf(id, options);

  // Validation at load time: a board failing any of these checks is not loaded -- no defaults, no
  // warn-and-continue. Enforced here so every caller of this loader gets the same guarantee.
  validateBoardFile(file, path, CATALOG_PART_KINDS);
  // The file's spec table laid into its keys: from here every reader sees each key's own part, socket, cap profile and
  // cap size.
  const board = expandKeySpecs(file);
  validateSwitchStandard(board, path);
  // Every socket a key names is one the catalog declares: a missing socket folder fails the load here, named.
  validateKeySockets(board, path);
  // A project board is a board as it was loaded, its outline with it.
  if (!project) validateOutlinePlace(board, path);

  // A board that carries a saved assignment takes its identity fields from it. A board without
  // one comes back as it is.
  const loaded = project ? board : await withOutline(board, path);
  validatePartFootprints(loaded, path);
  // An encoder key the assignment lists nowhere is `neither`, by its kind.
  return applyBoardAssignment(seedEncoderKeys(loaded));
}
