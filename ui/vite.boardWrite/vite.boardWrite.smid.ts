/**
 * vite.boardWrite -- smid: the craft file a save writes. The public API is re-exported from `index.ts`.
 */

import fs from 'fs';
import path from 'path';
import { assertUnder, requireName } from './vite.boardWrite.boards';
import { BoardWriteError } from './vite.boardWrite.types';
import { isObject, type Json } from '../src/data/boardBuild/boardBuild.types';

const SMID_FILE = 'lykill-smid.json';

/**
 * A craft's file replaced whole (the header's Save in a craft): `assets/smid/<id>/lykill-smid.json`, 2-space JSON. The
 * craft must exist and the file must carry its own id; the app checks the file against its schema before it sends it
 * (`validateSmidFile`). A craft is only ever replaced here, never created.
 */
export function handleSmidSave(smidRoot: string, body: Json): Json {
  const id = requireName(body.id, 'The craft id');
  const file = body.file;
  if (!isObject(file)) throw new BoardWriteError('The craft file must be a JSON object.');
  if (file.id !== id) throw new BoardWriteError(`The craft file's id must be ${id}.`);
  const target = path.join(smidRoot, id, SMID_FILE);
  assertUnder(smidRoot, target, 'assets/smid');
  if (!fs.existsSync(target)) throw new BoardWriteError(`No craft with id ${id}.`, 404);
  fs.writeFileSync(target, `${JSON.stringify(file, null, 2)}\n`, 'utf8');
  return { ok: true, craftId: id, path: path.join('smid', id, SMID_FILE) };
}
