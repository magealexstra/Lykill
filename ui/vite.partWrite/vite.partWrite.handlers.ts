/**
 * vite.partWrite -- handlers: the fit write. The public API is re-exported from `index.ts`.
 */

import fs from 'fs';
import path from 'path';
import { assertUnder } from '../vite.boardWrite/vite.boardWrite.boards';
import { BoardWriteError } from '../vite.boardWrite/vite.boardWrite.types';
import { resolvedPartsOf, type PartDeclaration } from '../src/data/peripheralCatalog.part';
import { DIMENSIONS_FILE, FIT_KEYS, MAX_FIGURE_MM, SOURCE_KEY, type FitFigures } from './vite.partWrite.types';
import { withFitFigures } from './vite.partWrite.text';
import { isObject, type Json } from '../src/data/boardBuild/boardBuild.types';

/** Whether two parsed JSON values are the same, whatever the order of an object's keys. */
function sameJson(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => sameJson(v, b[i]));
  if (isObject(a) && isObject(b)) {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((k) => k in b && sameJson(a[k], b[k]));
  }
  return a === b;
}

function figuresOf(body: Json): FitFigures {
  const out: Partial<FitFigures> = {};
  for (const key of FIT_KEYS) {
    const v = body[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > MAX_FIGURE_MM) throw new BoardWriteError(`${key} must be a number within ${MAX_FIGURE_MM} mm.`);
    out[key] = v;
  }
  return out as FitFigures;
}

/** Today as `YYYY-MM-DD`, in the server's own time. */
function today(): string {
  const d = new Date();
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** Every folder under `dir` that holds a `dimensions.json` declaring a `part` block, as its path relative to `root`
 * (posix) and the block; hidden and underscore folders are not part folders (the catalog's own walk skips them). */
function* partBlocks(root: string, dir: string): Generator<{ relPath: string; part: PartDeclaration }> {
  const file = path.join(dir, DIMENSIONS_FILE);
  if (fs.existsSync(file)) {
    const dimensions = JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
    if (isObject(dimensions) && isObject(dimensions.part)) yield { relPath: path.relative(root, dir).split(path.sep).join('/'), part: dimensions.part as unknown as PartDeclaration };
  }
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory() && !e.name.startsWith('.') && !e.name.startsWith('_')) yield* partBlocks(root, path.join(dir, e.name));
  }
}

/** The mount block of the option `partOptionId` in its folder's file, as the keys that reach it. The folder is found by
 * reading the files' `part` blocks (as the catalog does), never by the catalog's whole build, which refuses on any
 * folder that is not whole. */
function mountPathOf(peripheralsDir: string, partOptionId: string): { relPath: string; keys: string[] } {
  for (const { relPath, part } of partBlocks(peripheralsDir, peripheralsDir)) {
    const option = resolvedPartsOf(part).find((p) => p.id === partOptionId);
    if (!option) continue;
    if (!option.mount) throw new BoardWriteError(`${partOptionId} has no mount block, so it has no board seat to write: it is its own mount (the keystone, a socket).`);
    return { relPath, keys: option.ownMount ? ['part', 'variants', option.variant as string, 'mount'] : ['part', 'mount'] };
  }
  throw new BoardWriteError(`No part option with id ${partOptionId}.`, 404);
}

/**
 * A part's fit written into its folder (the Part fit card's Save): `assets/peripherals/<folder>/dimensions.json`, the
 * three figures set in the option's mount block and a `boardSeatSource` line saying when. The rewrite is checked
 * against the file as read: it must be the same file with only those four members of the mount block changed, or
 * nothing is written. A part with no mount block is refused with the reason.
 */
export function handleFitSave(peripheralsDir: string, body: Json): Json {
  if (typeof body.partOptionId !== 'string' || body.partOptionId === '') throw new BoardWriteError('The fit needs a partOptionId.');
  const figures = figuresOf(body);
  const { relPath, keys } = mountPathOf(peripheralsDir, body.partOptionId);
  const file = path.join(peripheralsDir, relPath, DIMENSIONS_FILE);
  assertUnder(peripheralsDir, file, 'assets/peripherals');
  const text = fs.readFileSync(file, 'utf8');
  const source = `fitted by hand in the app on ${today()}`;
  const next = withFitFigures(text, keys, figures, source);
  if (next === null) throw new BoardWriteError(`${relPath}/${DIMENSIONS_FILE} has no mount block with a boardSeatYMm to set the figures beside.`, 500);
  const expected = JSON.parse(text) as Json;
  let block: unknown = expected;
  for (const key of keys) block = isObject(block) ? block[key] : undefined;
  if (!isObject(block)) throw new BoardWriteError(`${relPath}/${DIMENSIONS_FILE}'s mount block is not an object.`, 500);
  Object.assign(block, figures, { [SOURCE_KEY]: source });
  if (!sameJson(JSON.parse(next), expected)) throw new BoardWriteError('The rewrite would change more than the fit figures; nothing written.', 500);
  fs.writeFileSync(file, next, 'utf8');
  return { ok: true, partOptionId: body.partOptionId, path: path.join('peripherals', relPath, DIMENSIONS_FILE), ...figures };
}
