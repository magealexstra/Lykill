/**
 * boardBuild.addedKeys -- the keys added.
 *
 * A save carries `added`, the switches the user added to the board (full switch records, at the pitch of the request's
 * placements). Checked here against the file (an added id must not be one of its switches, its body must be one of the
 * board's), then laid on the board: the file's switches plus the added (written in the file's switch shape), and in the
 * `welled` block each added key seated at its flat seat. An added key the user deleted is sent with the rest and marked
 * `removed` (`boardBuild.removedKeys.ts`); a deleted file key is the file's already.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { validateBoardFile } from '../boardLoader.validation';
import type { LykillBoard } from '../../types/lykillBoard';
import type { PartKindOptions } from '../boardLoader.validation.parts';
import { BoardBuildError, isObject, type Json } from './boardBuild.types';

const switchIdsOf = (board: Json): Set<string> =>
  new Set((Array.isArray(board.switches) ? board.switches : []).map((sw) => (sw as Json).id as string));

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * The keys added by a save (an absent list: none). Refused with the reason: an added switch that is not a record with an
 * id, a body of the board, a finite `x`, `y`, `rotationDeg` and an integer `col` and `row`; an added id the file already
 * has, or one listed twice. A board whose file sets its pose takes adds like any other.
 */
export function checkAddedSwitches(added: unknown, board: Json): Json[] {
  const ids = switchIdsOf(board);
  const bodies = new Set(isObject(board.topology) && Array.isArray(board.topology.bodies) ? board.topology.bodies as string[] : []);
  if (added !== undefined && !Array.isArray(added)) throw new BoardBuildError('added must be a list of switches.');
  const seen = new Set<string>();
  return (added ?? []).map((raw: unknown, i: number): Json => {
    if (!isObject(raw) || typeof raw.id !== 'string' || raw.id === '') throw new BoardBuildError(`added[${i}] is not a switch with an id.`);
    const at = `The added switch ${raw.id}`;
    if (ids.has(raw.id)) throw new BoardBuildError(`${at} is already a switch of the board.`);
    if (seen.has(raw.id)) throw new BoardBuildError(`${at} is listed twice.`);
    seen.add(raw.id);
    if (typeof raw.side !== 'string' || !bodies.has(raw.side)) throw new BoardBuildError(`${at} is on ${String(raw.side)}, which is not a body of the board.`);
    if (![raw.x, raw.y, raw.rotationDeg].every(finite)) throw new BoardBuildError(`${at} needs a finite x, y and rotationDeg.`);
    if (!Number.isInteger(raw.col) || !Number.isInteger(raw.row)) throw new BoardBuildError(`${at} needs an integer col and row.`);
    return raw;
  });
}

/**
 * An added switch in the file's switch shape: `id`, `side`, `x`, `y`, `z` (0: a flat board), `rotationDeg`, `col`,
 * `row`, `thumbGroupId`, `thumbGroupModular`, `unitWidth`, then the cap height and the part when it has them. What
 * the loader sets from the assignment (`isThumb`, `anatomicalCol`) and the app's own marks are left out.
 */
function fileSwitchOf(sw: Json): Json {
  return {
    id: sw.id, side: sw.side, x: sw.x, y: sw.y, z: 0, rotationDeg: sw.rotationDeg, col: sw.col, row: sw.row,
    thumbGroupId: typeof sw.thumbGroupId === 'string' ? sw.thumbGroupId : null,
    thumbGroupModular: sw.thumbGroupModular === true,
    unitWidth: finite(sw.unitWidth) && sw.unitWidth > 0 ? sw.unitWidth : 1,
    ...(finite(sw.unitHeight) && sw.unitHeight > 0 && sw.unitHeight !== 1 ? { unitHeight: sw.unitHeight } : {}),
    ...(sw.kind === 'encoder' ? { kind: sw.kind } : {}),
    ...(typeof sw.part === 'string' && typeof sw.socket === 'string' ? { part: sw.part, socket: sw.socket } : {}),
  };
}

/**
 * The switches with each body's matrix numbered from 0 again: an add above row 0 or outside column 0 is row or
 * column -1 in the app, and a file's `row` and `col` are non-negative. Every switch of that body moves by
 * the same step, so the rows and columns stay apart and in order. The switches themselves when nothing is below 0.
 */
function withMatrixFromZero(switches: Json[]): Json[] {
  const lowest = new Map<string, { col: number; row: number }>();
  for (const sw of switches) {
    const side = sw.side as string;
    const at = lowest.get(side) ?? { col: 0, row: 0 };
    lowest.set(side, { col: Math.min(at.col, sw.col as number), row: Math.min(at.row, sw.row as number) });
  }
  if ([...lowest.values()].every((l) => l.col >= 0 && l.row >= 0)) return switches;
  return switches.map((sw) => {
    const l = lowest.get(sw.side as string)!;
    return l.col >= 0 && l.row >= 0 ? sw : { ...sw, col: (sw.col as number) - l.col, row: (sw.row as number) - l.row };
  });
}

/**
 * The board with the added switches laid on, in the file's switch shape and the matrix numbered from 0
 * (`withMatrixFromZero`): what a save writes. The board itself when none was added.
 */
export function withAddedSwitches(board: Json, added: readonly Json[]): Json {
  if (added.length === 0) return board;
  const switches = [...(Array.isArray(board.switches) ? board.switches as Json[] : []), ...added.map(fileSwitchOf)];
  return { ...board, switches: withMatrixFromZero(switches) };
}

/**
 * The `welled` block with each added key of `seated` (the switches as written) seated at its flat `x`, `y`, `rotationDeg`
 * when the block has no seat for it. The block itself when none was added.
 */
export function welledWithAdds(welled: Json, added: readonly Json[], seated: readonly unknown[]): Json {
  if (added.length === 0) return welled;
  const addedIds = new Set(added.map((sw) => sw.id as string));
  const seats: Json = { ...(isObject(welled.seats) ? welled.seats : {}) };
  for (const raw of seated) {
    const sw = raw as Json;
    const id = sw.id as string;
    if (addedIds.has(id) && !seats[id]) seats[id] = { x: sw.x, y: sw.y, rotationDeg: sw.rotationDeg };
  }
  return { ...welled, seats };
}

/**
 * The board file about to be written, read as the app's loader reads it (`validateBoardFile`, the loader's own entry:
 * the required fields, the board's checks and the file's declarations): a file the loader would refuse is refused
 * here, with the loader's reason, and nothing is written. Run on every save. The loader's later steps that read the
 * switch catalog and the njosn (`validateSwitchStandard`, `validateOutlinePlace`, `validatePartFootprints`) load
 * through Vite's globs and are not run here.
 */
export function assertBoardLoads(content: Json, label: string, partKinds: PartKindOptions): void {
  try {
    validateBoardFile(content as unknown as LykillBoard, label, partKinds);
  } catch (err) {
    throw new BoardBuildError(`The saved board would not load: ${err instanceof Error ? err.message : String(err)}`);
  }
}
