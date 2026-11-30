/**
 * vite.boardWrite -- handlers.
 *
 * The handlers of the board write endpoints: the board save (the writer of a board file the page built) and the thumb
 * cluster save. The public API is re-exported from `index.ts`.
 */

import fs from 'fs';
import path from 'path';
import { FILE_ID_PATTERN, fileIdOf } from '../src/data/fileIdSlug';
import { boardIndexRecordOfFile } from '../vite.boardIndex';
import { validateThumbCluster } from '../src/data/thumbClusterLoader.validation';
import { assertUnder, requireName } from './vite.boardWrite.boards';
import { CLUSTER_FILE, HANDS, BoardWriteError } from './vite.boardWrite.types';
import { ownTarget, saveAsTarget, writeBoardFile } from './vite.boardWrite.write';
import { isObject, type Json } from '../src/data/boardBuild/boardBuild.types';

/**
 * THE WRITER of a board file (the header's Save and Save As): `file`, the board file the page built
 * (`src/data/boardBuild`), written under `id`. Without `saveAs` it is the board's own file, which must exist. With
 * `saveAs` ({ category, overwrite }) it is Save As's board under another name: a new layout board at
 * `layouts/<category>/<id>/`, or, with `overwrite`, the existing layout board of that id in its own folder; a PCB
 * board's id is refused. The place is all that is checked: the file's `id` is the id it is written under, and the
 * file is not judged again (the build hands back only a file the loader reads). A file whose content is the file's
 * already is left as it is.
 *
 * The reply carries `listed`, the written board's list record (`boardIndexRecordOfFile`, the builder the board index
 * uses): the open page lists a new board, and refreshes a rewritten board's key counts, from it, since the dev server
 * sends no hot update of the index.
 */
export function handleSave(root: string, body: Json): Json {
  const id = requireName(body.id, 'The board id');
  const file = body.file;
  if (!isObject(file)) throw new BoardWriteError('The board file must be a JSON object.');
  if (file.id !== id) throw new BoardWriteError(`The board file's id must be ${id}.`);
  const saveAs = body.saveAs;
  if (saveAs !== undefined && !isObject(saveAs)) throw new BoardWriteError('saveAs must be an object: { category, overwrite }.');
  const target = saveAs === undefined
    ? ownTarget(root, id)
    : saveAsTarget(root, id, requireName(saveAs.category, 'The category'), saveAs.overwrite === true);
  writeBoardFile(root, target, file);
  const created = !target.overwrite;
  const overwritten = saveAs !== undefined && target.overwrite;
  return { ok: true, created, overwritten, boardId: id, path: path.relative(root, target.file), listed: boardIndexRecordOfFile(root, target.file) };
}

/**
 * A thumb cluster file written (the Thumb tab's Save As Thumb Cluster): `assets/thumb_clusters/<id>/thumb-cluster.json`,
 * the id the ASCII kebab-case slug of the name, pretty JSON. Validated by the loader's own rules
 * (`validateThumbCluster`) and rebuilt from its known fields only. An id that exists is refused (409) unless the
 * request says `overwrite: true`; nothing is ever deleted.
 */
export function handleThumbClusterSave(clustersRoot: string, body: Json): Json {
  if (typeof body.name !== 'string' || body.name.trim() === '') throw new BoardWriteError('The cluster needs a name.');
  const name = body.name.trim();
  const id = fileIdOf(name);
  if (!FILE_ID_PATTERN.test(id)) throw new BoardWriteError('The id must be lowercase ASCII letters, digits and hyphens (a name with no letters or digits gives none).');
  let valid;
  try {
    valid = validateThumbCluster({ id, name, hands: body.hands }, id, 'the save request');
  } catch (err) {
    throw new BoardWriteError(err instanceof Error ? err.message : String(err));
  }
  const hands: Json = {};
  for (const side of HANDS) {
    const hand = valid.hands[side];
    if (!hand) continue;
    hands[side] = {
      primaryKeyId: hand.primaryKeyId,
      // The shape's lean, where it has one: the cluster's turn about its primary (`ThumbClusterShape`).
      ...(hand.leanXDeg !== undefined ? { leanXDeg: hand.leanXDeg } : {}),
      ...(hand.leanYDeg !== undefined ? { leanYDeg: hand.leanYDeg } : {}),
      ...(hand.leanZDeg !== undefined ? { leanZDeg: hand.leanZDeg } : {}),
      keys: hand.keys.map((k) => ({
        keyId: k.keyId, position: k.position, rotationDeg: k.rotationDeg, tiltXDeg: k.tiltXDeg, tiltYDeg: k.tiltYDeg,
        unitWidth: k.unitWidth, unitHeight: k.unitHeight, legend: k.legend,
        // The part the key holds, as a board key carries it; absent: the board's switch.
        ...(k.kind ? { kind: k.kind } : {}), ...(k.part ? { part: k.part } : {}), ...(k.socket ? { socket: k.socket } : {}),
      })),
    };
  }
  const dir = path.join(clustersRoot, id);
  const file = path.join(dir, CLUSTER_FILE);
  assertUnder(clustersRoot, file, 'assets/thumb_clusters');
  const overwrite = body.overwrite === true;
  if (fs.existsSync(file) && !overwrite) throw new BoardWriteError(`A thumb cluster ${id} already exists.`, 409);
  if (fs.existsSync(file)) {
    // A shipped style (`builtIn: true`) is never replaced.
    const existing = ((): Json | null => {
      try {
        return JSON.parse(fs.readFileSync(file, 'utf8')) as Json;
      } catch {
        return null;
      }
    })();
    if (existing?.builtIn === true) throw new BoardWriteError(`A thumb cluster ${id} is a built-in cluster; save under another name.`, 409);
  }
  fs.mkdirSync(dir, { recursive: true });
  // Without overwrite: 'wx', so a file that appeared since the check is never replaced.
  const content: Json = { id, name, hands };
  fs.writeFileSync(file, `${JSON.stringify(content, null, 2)}\n`, { encoding: 'utf8', flag: overwrite ? 'w' : 'wx' });
  // `cluster`: the file as written, for the open page to list and load the cluster at once.
  return { ok: true, created: !overwrite, clusterId: id, path: path.relative(path.dirname(clustersRoot), file), cluster: content };
}
