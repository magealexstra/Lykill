/**
 * handSets.main -- the one-time pass over every board file under `assets/keyboards/` into the hand sets' shape:
 * THE RENAME (`handSets.rename.ts`) on every file, then, with `--promote`, THE PROMOTE on the four tuned boards
 * (`handSets.promote.ts`). Loaded by `handSets.run.mjs` through Vite's SSR loader.
 *
 *   node scripts/handSets/handSets.run.mjs                 (the rename on every file; writes)
 *   node scripts/handSets/handSets.run.mjs --only rot      (the rename on one board, by id)
 *   node scripts/handSets/handSets.run.mjs --check         (the rename on every file; writes nothing; the paths each changes)
 *   node scripts/handSets/handSets.run.mjs --promote --before <dir> [--out <dir>] [--write] [--only <id>]
 *     (the promote proven against the dumps `<dir>/before.<id>.json`; the promoted files to `--out`; into the tree only
 *     with `--write`, every board proven)
 *
 * Each converted file is asserted before it is written: every field the rename does not move is the file's own, deep
 * equal; the set holds the moved blocks deep equal; and the board's own validation accepts it (`validateBoardFile`).
 * A file that fails is left alone and named, and the pass exits 1. A file is written as `JSON.stringify(_, null, 2)`
 * where that is its text as read; a file written otherwise (numbers as `0.0`) gets the rename cut into its text, only
 * where the rename drops `poseDefaults.handSize` and nothing else, and the text's parse is asserted.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { validateBoardFile } from '../../src/data/boardLoader.validation';
import { CATALOG_PART_KINDS } from '../../src/data/partCatalog';
import type { LykillBoard } from '../../src/types/lykillBoard';
import { renameBoard, unstampMoves, type RenameContext } from './handSets.rename';
import { renameContext } from './handSets.context';
import { runPromote } from './handSets.promote';

type Json = Record<string, unknown>;
const isRecord = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

interface Io {
  log: (line: string) => void;
}

/** Every `lykill-board.json` under `dir`. */
function boardFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return boardFiles(full);
    return entry.name === 'lykill-board.json' ? [full] : [];
  }).sort();
}

/** The paths of an added value: the value itself, and its fields two levels down (a set and its blocks). */
function addedPaths(v: unknown, where: string, depth = 2): string[] {
  if (!isRecord(v) || depth === 0) return [`+ ${where}`];
  return Object.entries(v).flatMap(([k, inner]) => addedPaths(inner, `${where}.${k}`, depth - 1));
}

/** The JSON paths at which `a` and `b` differ: a leaf changed, a field added, a field taken out; a list of the same
 * length read entry by entry (`[i]`). */
export function changedPaths(a: unknown, b: unknown, at = ''): string[] {
  if (isRecord(a) && isRecord(b)) {
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
    return keys.flatMap((k) => {
      const where = at === '' ? k : `${at}.${k}`;
      if (!(k in b)) return [`- ${where}`];
      if (!(k in a)) return addedPaths(b[k], where);
      return changedPaths(a[k], b[k], where);
    });
  }
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) return a.flatMap((v, i) => changedPaths(v, b[i], `${at}[${i}]`));
  return JSON.stringify(a) === JSON.stringify(b) ? [] : [`~ ${at}`];
}

/** `text` with the name of `field`'s entry inside the poseDefaults block renamed `to`, its value and place kept. */
function withPoseFieldRenamed(text: string, field: string, to: string): string {
  const start = text.search(/"poseDefaults":\s*\{/);
  if (start < 0) return text;
  const open = text.indexOf('{', start);
  const close = text.indexOf('}', open);
  const block = text.slice(open, close + 1).replace(`"${field}":`, `"${to}":`);
  return text.slice(0, open) + block + text.slice(close + 1);
}

/** The rename of one file, asserted; the text to write, or null where the file is already as converted. */
function renameOne(file: string, text: string, ctx: RenameContext, io: Io): { next: string | null; paths: string[]; notes: string[] } {
  const read = JSON.parse(text) as Json;
  const { board: after, setId, notes, unstamped } = renameBoard(read, ctx);
  const paths = changedPaths(read, after);
  // The blocks a set holds are the file's own; a set whose moves carry no stamp by ruling is read against the file's
  // moves with their stamps left out.
  const before = structuredClone(read);
  if (unstamped) {
    const moves: Json = { ...(isRecord(before.welled) ? before.welled : {}), handPoseMoves: before.handPoseMoves };
    unstampMoves(moves);
    if (isRecord(before.welled)) Object.assign(before.welled, { adjustments: moves.adjustments, thumb: moves.thumb });
    if (before.handPoseMoves !== undefined) before.handPoseMoves = moves.handPoseMoves;
  }
  // Every field the rename does not move is the file's own.
  const moved = new Set(['poseDefaults', 'welled', 'handPoseMoves', 'parts', 'handSets']);
  for (const k of Object.keys(before)) if (!moved.has(k)) assert.deepStrictEqual(after[k], before[k], `${k} changed`);
  const set = setId === null ? undefined : (after.handSets as Json)[setId] as Json;
  const welled = isRecord(before.welled) ? before.welled : undefined;
  if (welled && set) {
    for (const f of ['thumb', 'neitherPlaces', 'boardHeight', 'height']) assert.deepStrictEqual(set[f], welled[f], `the set's ${f}`);
    assert.deepStrictEqual((after.welled as Json).seats, welled.seats, 'welled.seats');
    assert.deepStrictEqual((after.welled as Json).thumbShape, welled.thumbShape, 'welled.thumbShape');
    const moves = isRecord(welled.adjustments) && isRecord(welled.adjustments.keyOverrides) && Object.keys(welled.adjustments.keyOverrides).length > 0;
    assert.deepStrictEqual(set.adjustments, moves ? welled.adjustments : undefined, 'the set\'s adjustments');
    for (const part of (before.parts ?? []) as Json[]) {
      const seat = isRecord(part.seat) ? part.seat : {};
      assert.deepStrictEqual((set.partSeats as Json | undefined)?.[String(part.id)], seat.welled, `the set's partSeats.${String(part.id)}`);
    }
  }
  if (set && isRecord(before.handPoseMoves)) assert.deepStrictEqual(set.handPoseMoves, before.handPoseMoves, 'the set\'s handPoseMoves');
  validateBoardFile(after as unknown as LykillBoard, file, CATALOG_PART_KINDS);
  if (paths.length === 0) return { next: null, paths, notes };
  const plain = `${JSON.stringify(read, null, 2)}\n`;
  if (plain === text) return { next: `${JSON.stringify(after, null, 2)}\n`, paths, notes };
  // A file in another number style: only the default size's rename to the default flag is cut into its text.
  if (setId !== null || paths.some((p) => p !== '- poseDefaults.handSize' && p !== '+ poseDefaults.handSet')) {
    throw new Error(`its text is not JSON.stringify's (numbers as 0.0) and the rename changes more than poseDefaults.handSize: ${paths.join(', ')}`);
  }
  const next = withPoseFieldRenamed(text, 'handSize', 'handSet');
  assert.deepStrictEqual(JSON.parse(next), after, 'the text cut');
  io.log(`  (text cut: ${path.basename(path.dirname(file))} keeps its number style)`);
  return { next, paths, notes };
}

/** The pass (see the file's head); the exit code. */
export async function run(args: string[], repoRoot: string, io: Io): Promise<number> {
  const check = args.includes('--check');
  const onlyAt = args.indexOf('--only');
  const only = onlyAt >= 0 ? args[onlyAt + 1] : undefined;
  if (onlyAt >= 0 && !only) { io.log('--only needs a board id'); return 2; }
  const root = path.join(repoRoot, 'assets', 'keyboards');
  const valueOf = (flag: string): string | undefined => { const at = args.indexOf(flag); return at >= 0 ? path.resolve(args[at + 1]) : undefined; };
  if (args.includes('--promote')) {
    return runPromote({ root, only, io, boardFiles: boardFiles(root), beforeDir: valueOf('--before'), outDir: valueOf('--out'), write: args.includes('--write') });
  }
  const ctx = renameContext();
  let code = 0;
  let edited = 0;
  for (const file of boardFiles(root)) {
    const text = fs.readFileSync(file, 'utf8');
    const id = String((JSON.parse(text) as Json).id);
    if (only && id !== only) continue;
    try {
      const { next, paths, notes } = renameOne(file, text, ctx, io);
      notes.forEach((n) => io.log(`  note ${n}`));
      if (next === null) continue;
      edited += 1;
      io.log(`${check ? 'would convert' : 'converted'} ${id} (${path.relative(root, file)})`);
      if (check || only) paths.forEach((p) => io.log(`    ${p}`));
      if (!check) fs.writeFileSync(file, next);
    } catch (err) {
      code = 1;
      io.log(`NOT CONVERTED ${id} (${path.relative(root, file)}): ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  io.log(`${check ? 'would convert' : 'converted'}: ${edited} file(s)`);
  return code;
}
