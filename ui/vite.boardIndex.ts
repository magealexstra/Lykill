/**
 * The board index: `virtual:board-index`, one small record per board file under
 * `assets/keyboards/<tier>/<category>/<id>/lykill-board.json`, made when Vite builds the module (a production
 * build, or the dev server's first request) by reading each file once on the Node side. The record holds only
 * what the board list reads before any board is chosen: the id, category and tier from the path, the
 * curvability verdict (`assessCurvability`, the app's own function, so the rule lives in one place), whether the
 * board's file sets its pose (`isPrebuilt`, from `fileSetsPose`), and its keys and thumb keys per body
 * (`keyCountsOfFile`, the app's one count loop over the file with its assignment carried), and the board's credit
 * (`creditOfFile`: its name and its `catalog` block's author, repository, license and revision, as the file gives
 * them, for the Credits and licenses window). The board files themselves reach the browser only
 * through the lazy glob in `src/data/boardLoader.files.ts`, one file when that board is picked.
 *
 * Dev: a board file added, rewritten or removed invalidates the module, so the next page load reads the files again.
 * The dev server sends no hot update, so a page already open learns of a board a Save wrote from the Save's reply,
 * which carries the board's record (`boardIndexRecordOfFile`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import fs from 'fs';
import path from 'path';
import type { Plugin } from 'vite';
import { fileSetsPose, type LykillBoard } from './src/types/lykillBoard';
import { assessCurvability } from './src/data/boardCurvability';
import { keyCountsOfFile, type KeyCounts } from './src/data/boardKeyCounts';

const BOARD_FILE = 'lykill-board.json';
const BOARD_INDEX_ID = 'virtual:board-index';
const RESOLVED_BOARD_INDEX_ID = `\0${BOARD_INDEX_ID}`;

/** A board's credit: its file's name and what its `catalog` block says of whose work it is; a field the file leaves
 * out is the empty string, never a guess. */
export interface BoardCredit {
  name: string;
  author: string;
  repoUrl: string;
  license: string;
  commitSha: string;
}

function creditOfFile(board: LykillBoard): BoardCredit {
  const catalog = board.catalog;
  return {
    name: board.name,
    author: catalog?.author ?? '',
    repoUrl: catalog?.repoUrl ?? '',
    license: catalog?.license ?? '',
    commitSha: catalog?.commitSha ?? '',
  };
}

/** One board's record, as `virtual:board-index` exports it (typed for the app in `src/data/boardLoader.index.d.ts`). */
export interface BoardIndexRecord {
  id: string;
  category: string;
  tier: string;
  curvable: boolean;
  isPrebuilt: boolean;
  keyCounts: KeyCounts;
  credit: BoardCredit;
}

/**
 * The record of the board file at `<keyboardsDir>/<tier>/<category>/<id>/lykill-board.json`, read from disk now: the
 * one builder of a record, for the index below and for a save's reply (the app lists the board it just wrote from it).
 */
export function boardIndexRecordOfFile(keyboardsDir: string, file: string): BoardIndexRecord {
  const [tier, category, id] = path.relative(keyboardsDir, file).split(path.sep);
  if (!tier || !category || !id) throw new Error(`${file} is not a board file under ${keyboardsDir}.`);
  const board = JSON.parse(fs.readFileSync(file, 'utf8')) as LykillBoard;
  return {
    id,
    category,
    tier,
    curvable: assessCurvability(board).curvable,
    isPrebuilt: fileSetsPose(board),
    keyCounts: keyCountsOfFile(board),
    credit: creditOfFile(board),
  };
}

/** Every `<tier>/<category>/<id>/lykill-board.json` under `keyboardsDir`: its record and its file. */
function readBoardRecords(keyboardsDir: string): Array<{ record: BoardIndexRecord; file: string }> {
  const found: Array<{ record: BoardIndexRecord; file: string }> = [];
  const dirsOf = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  for (const tier of dirsOf(keyboardsDir)) {
    for (const category of dirsOf(path.join(keyboardsDir, tier))) {
      for (const id of dirsOf(path.join(keyboardsDir, tier, category))) {
        const file = path.join(keyboardsDir, tier, category, id, BOARD_FILE);
        if (fs.existsSync(file)) found.push({ file, record: boardIndexRecordOfFile(keyboardsDir, file) });
      }
    }
  }
  return found;
}

export function boardIndexPlugin(keyboardsDir: string): Plugin {
  return {
    name: 'board-index',
    resolveId(id) {
      return id === BOARD_INDEX_ID ? RESOLVED_BOARD_INDEX_ID : undefined;
    },
    load(id) {
      if (id !== RESOLVED_BOARD_INDEX_ID) return undefined;
      const boards = readBoardRecords(keyboardsDir);
      for (const { file } of boards) this.addWatchFile(file);
      return `export const boardIndex = ${JSON.stringify(boards.map((b) => b.record))};`;
    },
    configureServer(server) {
      const refresh = (file: string): void => {
        if (path.basename(file) !== BOARD_FILE || !file.startsWith(keyboardsDir)) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED_BOARD_INDEX_ID);
        if (!mod) return;
        server.moduleGraph.invalidateModule(mod);
      };
      server.watcher.on('add', refresh).on('change', refresh).on('unlink', refresh);
    },
  };
}
