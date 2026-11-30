/**
 * vite.boardWrite -- write: the place a board file the page built is written to, and the write. The public API is
 * re-exported from `index.ts`.
 *
 * The writer checks the place only: the file lands under `assets/keyboards/`, the id is a valid file id, a PCB board's
 * file is never the target of a copy, and a Save As never writes over a board without its flag. It does not judge the
 * file: the page's build (`src/data/boardBuild`) hands back only a file the loader reads.
 */

import fs from 'fs';
import path from 'path';
import { assertUnder, findSource, readBoardFile, scanBoards } from './vite.boardWrite.boards';
import { BOARD_FILE, BoardWriteError } from './vite.boardWrite.types';
import type { Json } from '../src/data/boardBuild/boardBuild.types';

/** Where a save writes a board file. */
export interface SaveTarget {
  file: string;
  dir: string;
  /** An existing board's own file, replaced whole; false: a new board, its folder made. */
  overwrite: boolean;
}

/** The board's own file (a Save into it): the board of that id must exist. */
export function ownTarget(root: string, id: string): SaveTarget {
  const source = findSource(root, id);
  return { file: source.file, dir: source.dir, overwrite: true };
}

/**
 * The layout board file a Save As under `name` (not the source's own id) writes. A PCB board's id is refused (those
 * files are the import's). An existing layout board of that name is written over, in its own folder, only with
 * `overwrite` (the page asked the user); without it the name is refused as taken. Any other name is a new board at
 * `layouts/<category>/<name>/`.
 */
export function saveAsTarget(root: string, name: string, category: string, overwrite: boolean): SaveTarget {
  const existing = scanBoards(root).find((b) => b.id === name);
  if (existing && existing.tier === 'pcbs') throw new BoardWriteError(`${name} is a PCB board; its files are the import's, so a copy needs another name.`, 409);
  if (existing && !overwrite) throw new BoardWriteError(`A board ${name} already exists; the save did not say to write over it, so nothing was written.`, 409);
  if (existing) return { file: existing.file, dir: existing.dir, overwrite: true };
  const dir = path.join(root, 'layouts', category, name);
  return { file: path.join(dir, BOARD_FILE), dir, overwrite: false };
}

/**
 * `content` written to `target` whole, 2-space JSON. A new board: its folder made, flag 'wx' (never over a file that
 * appeared since the check). An existing file whose content is the same is left exactly as it is (its bytes untouched);
 * returns whether the file was written.
 */
export function writeBoardFile(root: string, target: SaveTarget, content: Json): boolean {
  assertUnder(root, target.file);
  if (target.overwrite && JSON.stringify(readBoardFile(target.file).board) === JSON.stringify(content)) return false;
  if (!target.overwrite) fs.mkdirSync(target.dir, { recursive: true });
  fs.writeFileSync(target.file, `${JSON.stringify(content, null, 2)}\n`, { encoding: 'utf8', flag: target.overwrite ? 'w' : 'wx' });
  return true;
}
