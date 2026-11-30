/**
 * boardSave.build -- THE BOARD FILE BUILT IN THE PAGE from a save's request: the one build a Save, a Save As and an
 * export of the board share (`buildBoardFileOf`, `src/data/boardBuild`). The source is what the page already has: the
 * board file as the loader reads it (`readBoardFileOf`), the njosn beside a PCB board's file (`njosnModules`), the
 * board's place in the list (its tier and category) and the part catalog (`PERIPHERAL_LIST`). Nothing here reaches a
 * server: in a version with no server the export builds the same file.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { listBoards, readBoardFileOf } from '@/data/boardLoader';
import { njosnModules } from '@/data/boardLoader.files';
import { PERIPHERAL_LIST } from '@/data/peripheralCatalog';
import { buildBoardFileOf, type BoardBuildSource } from '@/data/boardBuild/boardBuild.build';
import type { Json } from '@/data/boardBuild/boardBuild.types';
import type { LykillBoard } from '@/types/lykillBoard';

/** A board file built: the file a save of the request writes, and the lines naming what it does not carry; or why not. */
export type BuiltBoard = { ok: true; board: LykillBoard; notCarried: string[] } | { ok: false; reason: string };

/** The JSON value `value` as a save carries it: its own copy, with every undefined field left out, as JSON text has it. */
const asJson = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The njosn beside board `id`'s file (a PCB board's), as the page imports it; null where there is none. */
async function njosnBesideOf(id: string): Promise<Json | null> {
  const path = Object.keys(njosnModules).find((p) => p.includes(`/${id}/lykill-njosn.json`));
  if (!path) return null;
  return ((await njosnModules[path]()) as { default: Json }).default;
}

/** What the build of a save of board `id` reads: the board as the page holds it, and the catalog. */
async function buildSourceOf(id: string): Promise<BoardBuildSource> {
  const listed = listBoards().find((b) => b.id === id);
  if (!listed) throw new Error(`Board ${id} is not in the board list; its file cannot be built.`);
  const { file } = await readBoardFileOf(id);
  return {
    id, tier: listed.tier, category: listed.category, file: asJson(file) as unknown as Json,
    njosn: listed.tier === 'pcbs' ? asJson(await njosnBesideOf(id)) : null,
    catalog: PERIPHERAL_LIST,
  };
}

/**
 * The board file the save whose body is `body` (`saveBodyOf` in `boardSave.request.ts`) writes, built in the page from
 * the board as loaded, or why it was refused: under the board's own id, its own file (what an export carries); under
 * another, Save As's board.
 */
export async function builtFileOfBody(body: object): Promise<BuiltBoard> {
  const request = asJson(body) as Json;
  try {
    const built = buildBoardFileOf(request, await buildSourceOf(String(request.boardId)));
    return built.ok ? { ok: true, board: built.board as unknown as LykillBoard, notCarried: built.notCarried } : built;
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}
