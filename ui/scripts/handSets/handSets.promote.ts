/**
 * handSets.promote -- THE PROMOTE on the four tuned boards (astvaldr, glofi, kappleikr, rot): per hand of the welled
 * thumb shape, the cluster's orientation, held today as moves in the file's default set, is folded into the board's
 * shape, so the cluster lands where it was with no turn left in any move.
 *
 * THE RULES (per hand, in the file's default set):
 * - THE PRIMARY'S OWN MOVE folds into the cluster's turn and offsets: every key of the shape is re-based on the moved
 *   primary, so the primary stands at the identity pose.
 * - THE CLUSTER MOVE'S WHOLE TURN (rotX, rotY, rotZ, with the primary's own turn folded in first) is the shape's lean
 *   (`leanXDeg`, `leanYDeg`, `leanZDeg`): a world-frame turn about the primary, after the anchor's tilt, where the
 *   cluster move turns (`ThumbClusterShape`). `primaryRotationDeg` stays the seeded heading.
 * - EACH PER-KEY THUMB MOVE folds into that key's pose in the shape.
 * - THE MOVE'S OFFSETS stay as the hand's cluster delta (the primary's own offset folded in), its turns zero.
 * - Kappleikr takes astvaldr's shape and lean outright; whatever differs from its own posed cluster is its set's delta:
 *   the cluster offsets, and a per-key move on each key the shape does not put where kappleikr had it.
 * The moves the promote writes carry no stamp: their defaults change with the shape, and a move read with no stamp
 * stands over its default (the next Save stamps it).
 *
 * THE PROOF (`promoteBoard`, on the promote's pure core `src/data/thumbPromote.ts`, which the app's Save As runs too),
 * against a dump of the posed cluster taken from the engine before the promote (`handSets.probe.ts`): the core's
 * `placeCluster` places a shape as the welled pose does, the anchor's frame (the primary's pose
 * on the thumb home, the tilt in it) put on the shape's keys, the rows stepped, then the turn about the primary and
 * the offsets. The anchor is read back from the dump's primary (its own move and the cluster move known). First the
 * placement reproduces the dump from the file AS IT IS (the model is the engine's); then from the promoted numbers. A
 * key off by more than 0.1 mm or 0.1 degree stops the board, named. Where the step of the rows is laid in the world
 * frame before the turn, a key the turn now carries differently is solved in the shape so it lands where it was (the
 * step's share is said per board).
 *
 * Then glofi reads against astvaldr (`compareToReference`): its promoted shape, lean and delta, key by key in the
 * shape's order, to 0.1 mm and 0.1 degree.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import fs from 'node:fs';
import path from 'node:path';
import { validateBoardFile } from '../../src/data/boardLoader.validation';
import { CATALOG_PART_KINDS } from '../../src/data/partCatalog';
import type { LykillBoard } from '../../src/types/lykillBoard';
import {
  type Json, type Dump, type HandRead, type Thumb, isRecord, DEFAULT_ROW_STEP_MM, type Shape, readHand, type HandProof, type Move, takeReferenceHand,
  promoteHand, READ_MM, READ_DEG,
} from '../../src/data/thumbPromote';

/** The four tuned boards, the reference first. */
export const PROMOTE_BOARDS = ['astvaldr', 'glofi', 'kappleikr', 'rot'] as const;
/** The board whose cluster the others are read against, and the one that takes its shape outright. */
const REFERENCE = 'astvaldr';
const TAKES_REFERENCE_SHAPE = 'kappleikr';
const READ_AGAINST_REFERENCE = 'glofi';

/** The thumb rows of `side`'s hand in the assignment. */
function rowsOf(file: Json, side: string): string[][] {
  const hands = (file.assignment as Json).hands as Record<string, { thumbRows: string[][] }>;
  return hands[side]?.thumbRows ?? [];
}

/** Each hand of `file`'s default set, read: the anchor recovered from the dump's primary. */
function readHands(file: Json, dump: Dump): HandRead[] {
  const setId = (file.poseDefaults as Json).handSet as string;
  const set = (file.handSets as Json)[setId] as Json;
  const thumb = set.thumb as Thumb;
  const caseStep = isRecord(file.case) ? (file.case as Json).thumbRowStepMm : undefined;
  const stepMm = typeof caseStep === 'number' ? caseStep : DEFAULT_ROW_STEP_MM;
  return Object.entries((file.welled as Json).thumbShape as Record<string, Shape>).map(([side, shape]) => {
    if (!thumb.clusterBySide[side]) throw new Error(`${String(file.id)}: the ${side} hand has a shape and no cluster move`);
    return readHand(String(file.id), side, shape, thumb, rowsOf(file, side), stepMm, dump);
  });
}

/** A board promoted, and its proof per hand. */
export interface BoardPromoted { board: Json; proofs: HandProof[]; perKeyMoves: number }

/** One board promoted by the rules (see the file's head), proven against `dump`, or throws naming the board. */
export function promoteBoard(file: Json, dump: Dump, reference?: Json): BoardPromoted {
  const id = String(file.id);
  const setId = isRecord(file.poseDefaults) ? file.poseDefaults.handSet : undefined;
  if (typeof setId !== 'string' || !isRecord(file.handSets) || !isRecord(file.handSets[setId])) {
    throw new Error(`${id}: the file has no set under its default hand (run the rename first)`);
  }
  const set = file.handSets[setId] as Json;
  const thumb = set.thumb as Thumb;
  const refShapes = reference ? ((reference.welled as Json).thumbShape as Record<string, Shape>) : undefined;
  const shapes: Record<string, Shape> = {};
  const clusterBySide: Record<string, Move> = { ...thumb.clusterBySide };
  const switches: Record<string, Move> = { ...thumb.switches };
  const proofs: HandProof[] = [];
  let perKeyMoves = 0;
  for (const hand of readHands(file, dump)) {
    const done = refShapes
      ? takeReferenceHand(id, hand, dump, refShapes[hand.side] ?? (() => { throw new Error(`${id}: the reference has no ${hand.side} shape`); })())
      : promoteHand(id, hand, dump);
    shapes[hand.side] = done.shape;
    clusterBySide[hand.side] = done.move;
    for (const k of hand.shape.keys) delete switches[k.keyId];
    Object.assign(switches, done.switches);
    perKeyMoves += Object.keys(done.switches).length;
    proofs.push(done.proof);
  }
  const nextThumb: Thumb = { ...thumb, switches, clusterBySide };
  return {
    board: { ...file, welled: { ...(file.welled as Json), thumbShape: shapes }, handSets: { ...(file.handSets as Json), [setId]: { ...set, thumb: nextThumb } } },
    proofs, perKeyMoves,
  };
}

/** Every figure of `board`'s promoted cluster that differs from the reference's past the printer's reading, as a line. */
export function compareToReference(reference: Json, board: Json): string[] {
  const figures = (file: Json): Record<string, { label: string; mm: number[]; deg: number[] }[]> => {
    const setId = (file.poseDefaults as Json).handSet as string;
    const thumb = ((file.handSets as Json)[setId] as Json).thumb as Thumb;
    const out: Record<string, { label: string; mm: number[]; deg: number[] }[]> = {};
    for (const [side, shape] of Object.entries((file.welled as Json).thumbShape as Record<string, Shape>)) {
      const c = thumb.clusterBySide[side];
      out[side] = [
        { label: 'lean', mm: [], deg: [shape.leanXDeg ?? 0, shape.leanYDeg ?? 0, shape.leanZDeg ?? 0] },
        ...shape.keys.map((k, i) => ({ label: `key ${i}`, mm: [...k.position], deg: [k.rotationDeg, k.tiltXDeg, k.tiltYDeg] })),
        { label: 'cluster delta', mm: [c.offsetX, c.offsetY, c.offsetZ], deg: [] },
      ];
    }
    return out;
  };
  const ref = figures(reference);
  const own = figures(board);
  const read = (v: number, step: number): number => Math.round(v / step) * step;
  const lines: string[] = [];
  for (const [side, rows] of Object.entries(own)) {
    const refRows = ref[side];
    if (!refRows || refRows.length !== rows.length) { lines.push(`${String(board.id)} ${side}: not the reference's keys`); continue; }
    rows.forEach((row, i) => {
      const mm = Math.max(0, ...row.mm.map((v, j) => Math.abs(read(v, READ_MM) - read(refRows[i].mm[j], READ_MM))));
      const deg = Math.max(0, ...row.deg.map((v, j) => Math.abs(read(v, READ_DEG) - read(refRows[i].deg[j], READ_DEG))));
      if (mm > READ_MM + 1e-9 || deg > READ_DEG + 1e-9) lines.push(`${String(board.id)} ${side} ${row.label}: differs from ${REFERENCE}'s by ${mm.toFixed(1)} mm, ${deg.toFixed(1)} degrees`);
    });
  }
  return lines;
}

/**
 * The promote's pass (`handSets.main.ts --promote`): every board promoted and proven against its dump in `beforeDir`
 * (`before.<id>.json`); the promoted files written to `outDir` when given, and into the tree only with `write` and
 * every proof passing. The exit code.
 */
export function runPromote(opts: {
  root: string; only?: string; io: { log: (line: string) => void }; boardFiles: string[]; beforeDir?: string; outDir?: string; write: boolean;
}): number {
  const { io } = opts;
  if (!opts.beforeDir) { io.log('--promote needs --before <dir>: the dumps of the posed clusters before the promote (before.<board id>.json)'); return 2; }
  const byId = new Map<string, { file: string; board: Json }>();
  for (const file of opts.boardFiles) {
    const board = JSON.parse(fs.readFileSync(file, 'utf8')) as Json;
    if ((PROMOTE_BOARDS as readonly string[]).includes(String(board.id))) byId.set(String(board.id), { file, board });
  }
  const dumpOf = (id: string): Dump => JSON.parse(fs.readFileSync(path.join(opts.beforeDir as string, `before.${id}.json`), 'utf8')) as Dump;
  const promoted = new Map<string, Json>();
  let code = 0;
  for (const id of PROMOTE_BOARDS) {
    if (opts.only && id !== opts.only && !(id === REFERENCE && opts.only === TAKES_REFERENCE_SHAPE)) continue;
    const entry = byId.get(id);
    if (!entry) { io.log(`NOT PROMOTED ${id}: no file`); code = 1; continue; }
    try {
      const reference = id === TAKES_REFERENCE_SHAPE ? promoted.get(REFERENCE) : undefined;
      if (id === TAKES_REFERENCE_SHAPE && !reference) throw new Error(`${id}: ${REFERENCE} was not promoted, and ${id} takes its shape`);
      const done = promoteBoard(entry.board, dumpOf(id), reference);
      validateBoardFile(done.board as unknown as LykillBoard, entry.file, CATALOG_PART_KINDS);
      promoted.set(id, done.board);
      for (const p of done.proofs) {
        io.log(`${id} ${p.side}: as the file holds it ${p.asIs.mm.toFixed(2)} mm, ${p.asIs.deg.toFixed(2)} degrees; promoted ${p.promoted.mm.toFixed(2)} mm, ${p.promoted.deg.toFixed(2)} degrees`
          + `; lean ${p.lean.map((v) => v.toFixed(3)).join(', ')} degrees; the rows' step moved the shape up to ${p.stepShareMm.toFixed(2)} mm past the bare re-base`);
      }
      if (done.perKeyMoves > 0) io.log(`${id}: ${done.perKeyMoves} per-key move(s) in its set put the reference's shape where its cluster was`);
      if (opts.outDir) fs.writeFileSync(path.join(opts.outDir, `${id}.promoted.json`), `${JSON.stringify(done.board, null, 2)}\n`);
    } catch (err) {
      code = 1;
      io.log(`NOT PROMOTED ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  const reference = promoted.get(REFERENCE);
  const other = promoted.get(READ_AGAINST_REFERENCE);
  if (reference && other) {
    const lines = compareToReference(reference, other);
    io.log(lines.length === 0 ? `${READ_AGAINST_REFERENCE}: its promoted cluster reads as ${REFERENCE}'s to 0.1 mm and 0.1 degree` : lines.join('\n'));
  }
  if (opts.write && code === 0) {
    for (const [id, board] of promoted) fs.writeFileSync(byId.get(id)!.file, `${JSON.stringify(board, null, 2)}\n`);
    io.log(`written: ${[...promoted.keys()].join(', ')}`);
  } else if (opts.write) {
    io.log('nothing written: a board did not promote');
  }
  return code;
}
