/**
 * vite.boardWrite -- boards: the board files under `assets/keyboards`, found by tier, category and id, and the guards
 * every write goes through. The public API is re-exported from `index.ts`.
 */

import fs from 'fs';
import path from 'path';
import { FILE_ID_PATTERN } from '../src/data/fileIdSlug';
import { BOARD_FILE, BoardWriteError, TIERS, type BoardLocation } from './vite.boardWrite.types';
import { isObject, type Json } from '../src/data/boardBuild/boardBuild.types';

function listDirs(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
    .map((e) => e.name);
}

/** Every board under `assets/keyboards/<tier>/<category>/<id>/lykill-board.json`. */
export function scanBoards(root: string): BoardLocation[] {
  const found: BoardLocation[] = [];
  for (const tier of TIERS) {
    for (const category of listDirs(path.join(root, tier))) {
      for (const id of listDirs(path.join(root, tier, category))) {
        const dir = path.join(root, tier, category, id);
        const file = path.join(dir, BOARD_FILE);
        if (fs.existsSync(file)) found.push({ tier, category, id, dir, file });
      }
    }
  }
  return found;
}

export function requireName(value: unknown, what: string): string {
  if (typeof value !== 'string' || !FILE_ID_PATTERN.test(value)) {
    throw new BoardWriteError(`${what} must be lowercase ASCII letters, digits and hyphens (1 to 64 characters, not starting with a hyphen).`);
  }
  return value;
}

/** Inside `root`, after resolving: the guard every write goes through. */
export function assertUnder(root: string, target: string, what = 'assets/keyboards'): void {
  const rel = path.relative(root, path.resolve(target));
  if (rel.startsWith('..') || path.isAbsolute(rel)) throw new BoardWriteError(`Refusing to write outside ${what}.`, 403);
}

export function findSource(root: string, boardId: string): BoardLocation {
  const source = scanBoards(root).find((b) => b.id === boardId);
  if (!source) throw new BoardWriteError(`No board with id ${boardId}.`, 404);
  return source;
}

export function readBoardFile(file: string): { text: string; board: Json } {
  const text = fs.readFileSync(file, 'utf8');
  const board = JSON.parse(text) as unknown;
  if (!isObject(board)) throw new BoardWriteError('The board file is not a JSON object.', 500);
  return { text, board };
}
