/**
 * vite.skraWrite -- handlers: the skra file a save writes. The public API is re-exported from `index.ts`.
 */

import fs from 'fs';
import path from 'path';
import { assertUnder } from '../vite.boardWrite/vite.boardWrite.boards';
import { BoardWriteError } from '../vite.boardWrite/vite.boardWrite.types';
import { FILE_ID_PATTERN, fileIdOf } from '../src/data/fileIdSlug';
import { isSkraPresetId } from '../src/data/skraLoader.presets';
import { validateSkra } from '../src/data/skraLoader.validation';
import { SKRA_FILE_SUFFIX } from '../src/types/lykillSkra';
import type { Json } from '../src/data/boardBuild/boardBuild.types';

/** A profile written: `assets/skra/<id>-lykill-skra.json` (see `index.ts`). */
export function handleSkraSave(skraRoot: string, body: Json): Json {
  if (typeof body.name !== 'string' || body.name.trim() === '') throw new BoardWriteError('The profile needs a name.');
  const id = fileIdOf(body.name.trim());
  if (!FILE_ID_PATTERN.test(id)) throw new BoardWriteError('The name needs at least one letter or digit.');
  if (isSkraPresetId(id)) throw new BoardWriteError(`${id} is a preset; save the profile under another name.`, 409);
  const fileName = `${id}${SKRA_FILE_SUFFIX}`;
  let skra;
  try {
    skra = validateSkra(body.skra, fileName);
  } catch (err) {
    throw new BoardWriteError(err instanceof Error ? err.message : String(err));
  }
  const file = path.join(skraRoot, fileName);
  assertUnder(skraRoot, file, 'assets/skra');
  const overwrite = body.overwrite === true;
  if (fs.existsSync(file) && !overwrite) throw new BoardWriteError(`A profile ${id} already exists.`, 409);
  fs.mkdirSync(skraRoot, { recursive: true });
  // Without overwrite: 'wx', so a file that appeared since the check is never replaced.
  fs.writeFileSync(file, `${JSON.stringify(skra, null, 2)}\n`, { encoding: 'utf8', flag: overwrite ? 'w' : 'wx' });
  return { ok: true, created: !overwrite, skraId: id, path: path.join('skra', fileName) };
}
