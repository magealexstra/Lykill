/**
 * boardLoader.validation.parts -- the board file's `parts` checked at load time (`validateBoardParts`): each record's
 * fields, its on or off flags, its fit and its seat per engine and per half. A part's fit is a craft part's too
 * (`FIT_BOX_FACES`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard } from '../types/lykillBoard';
import { fail, isRecord } from './boardLoader.validation.fail';
import { stampProblem } from './boardLoader.validation.stamp';
import type { LykillSide } from '../types/lykillBoard.side';

/** The walls a seat relative to its wall names (`LykillPartWallSeat`). */
const PART_SEAT_WALLS: readonly string[] = ['back', 'innerSide', 'outerSide', 'front'];

/** The part kinds the app has and the options each lists: what a part record's `kind` and `type` are checked against.
 * The catalog's kinds (`partCatalog.ts`) in the app; the Vite side makes the same from the folders
 * (`partCatalog.options.ts`), since the catalog module is the app bundle's alone. */
export type PartKindOptions = readonly { kind: string; options: readonly { value: string; socketOptions?: readonly { socket?: string }[] }[] }[];

/** The fields a part record carries (`LykillPartRecord`). */
const PART_RECORD_FIELDS: readonly string[] = ['id', 'kind', 'type', 'halves', 'mount', 'components', 'cut', 'cutThrough', 'faceplate', 'fit', 'socket', 'seat', 'footprint'];

/**
 * The board's parts (`parts`): a list of records, each with a non-empty `id` no other record carries; a `kind` of
 * `partKinds` and a `type` it lists; `halves` left, both or right (a one-body board:
 * both); `mount` top or bottom; `components` up or down; `cut` true or false, or per half (`validatePartFlag`);
 * `cutThrough` true where set, or per half; `faceplate` true where set; a `socket` the part's option takes; where
 * present, a `seat` (`validatePartSeat`); and a `footprint` on a PCB board only, naming a footprint or mark of the PCB
 * on every half it goes to (`validatePartFootprints`, once the plans are set).
 * Any other field is refused by name.
 */
export function validateBoardParts(board: LykillBoard, source: string, partKinds: PartKindOptions): void {
  const id = board.id ?? '(missing id)';
  const parts: unknown = board.parts;
  if (!Array.isArray(parts)) fail(id, source, 'parts', 'must be a list');
  const bodies = new Set<LykillSide>(board.topology?.bodies ?? []);
  const split = bodies.has('left') && bodies.has('right');
  const seen = new Set<string>();
  parts.forEach((record: unknown, i) => {
    const at = `parts[${i}]`;
    if (!isRecord(record)) fail(id, source, at, 'must be an object');
    for (const key of Object.keys(record)) {
      if (!PART_RECORD_FIELDS.includes(key)) fail(id, source, `${at}.${key}`, `is not a field of a part (${PART_RECORD_FIELDS.join(', ')})`);
    }
    if (typeof record.id !== 'string' || record.id === '') fail(id, source, `${at}.id`, `must be a non-empty string; got ${JSON.stringify(record.id)}`);
    if (seen.has(record.id)) fail(id, source, `${at}.id`, `is carried by another part: ${JSON.stringify(record.id)}`);
    seen.add(record.id);
    const options = partKinds.find((k) => k.kind === record.kind)?.options;
    if (!options) fail(id, source, `${at}.kind`, `must be one of ${partKinds.map((k) => k.kind).join(', ')}; got ${JSON.stringify(record.kind)}`);
    if (!options.some((o) => o.value === record.type)) fail(id, source, `${at}.type`, `must be a ${String(record.kind)} the app lists; got ${JSON.stringify(record.type)}`);
    if (record.halves !== 'left' && record.halves !== 'both' && record.halves !== 'right') fail(id, source, `${at}.halves`, `must be left, both or right; got ${JSON.stringify(record.halves)}`);
    if (record.halves !== 'both' && !split) fail(id, source, `${at}.halves`, 'names one half on a board with one body: it goes to both only');
    if (record.mount !== 'top' && record.mount !== 'bottom') fail(id, source, `${at}.mount`, `must be top or bottom; got ${JSON.stringify(record.mount)}`);
    if (record.components !== 'up' && record.components !== 'down') fail(id, source, `${at}.components`, `must be up or down; got ${JSON.stringify(record.components)}`);
    validatePartFlag(id, source, `${at}.cut`, record.cut, split, false);
    if (record.cutThrough !== undefined) validatePartFlag(id, source, `${at}.cutThrough`, record.cutThrough, split, true);
    if (record.faceplate !== undefined && record.faceplate !== true) fail(id, source, `${at}.faceplate`, `must be true where it is set; got ${JSON.stringify(record.faceplate)}`);
    if (record.socket !== undefined) {
      const socketOf = options.find((o) => o.value === record.type)?.socketOptions?.map((o) => o.socket);
      if (typeof record.socket !== 'string' || !socketOf?.includes(record.socket)) fail(id, source, `${at}.socket`, `must be one of ${socketOf?.join(', ') ?? 'none: the part takes one socket'}; got ${JSON.stringify(record.socket)}`);
    }
    if (record.fit !== undefined) validatePartFit(id, source, `${at}.fit`, record.fit, split);
    if (record.seat !== undefined) validatePartSeat(id, source, `${at}.seat`, record.seat, split, record.faceplate === true);
    if (record.footprint !== undefined) validatePartFootprint(board, source, at, record.footprint);
  });
}

/**
 * A part's on or off flag (`at`, `cut` or `cutThrough`): one value both halves read (`cut`: true or false;
 * `cutThrough`, `onlyTrue`: true where set), or per half, an object of `both`, `left` and `right` (a one-body board:
 * `both` only), each true or false.
 */
function validatePartFlag(id: string, source: string, at: string, flag: unknown, split: boolean, onlyTrue: boolean): void {
  if (typeof flag === 'boolean' || !isRecord(flag)) {
    if (flag !== true && (onlyTrue || flag !== false)) fail(id, source, at, `must be ${onlyTrue ? 'true where it is set' : 'true or false'}, or an object of both, left, right; got ${JSON.stringify(flag)}`);
    return;
  }
  for (const [key, on] of Object.entries(flag)) {
    if (key !== 'both' && key !== 'left' && key !== 'right') fail(id, source, `${at}.${key}`, 'is not both, left or right');
    if (!split && key !== 'both') fail(id, source, `${at}.${key}`, 'names a half on a board with one body: it reads both only');
    if (typeof on !== 'boolean') fail(id, source, `${at}.${key}`, `must be true or false; got ${JSON.stringify(on)}`);
  }
}

/** A part's `footprint` (`at`): on a PCB board only (its file points to an njosn), a non-empty id. */
function validatePartFootprint(board: LykillBoard, source: string, at: string, footprint: unknown): void {
  const id = board.id ?? '(missing id)';
  if (!board.assets?.njosnPath) fail(id, source, `${at}.footprint`, 'is set on a board with no njosn: only a PCB board has footprints');
  if (typeof footprint !== 'string' || footprint === '') fail(id, source, `${at}.footprint`, `must be a non-empty string; got ${JSON.stringify(footprint)}`);
}

/** The faces of a part's box clearance (`LykillPartFit`), a board's part's and a craft's part's alike. */
export const FIT_BOX_FACES: readonly string[] = ['sides', 'face', 'back', 'below', 'over'];

/** The wall figures of a part's fit (`LykillWallFit`), a board's part's alone (a craft's part is set in no wall). */
const FIT_WALL_FIGURES: readonly string[] = ['landing', 'keepOutOver', 'blockOuterMargin'];

/** The engines a part's fit and seat are written for (`LykillPartEngine`). */
const PART_ENGINES: readonly string[] = ['flat', 'welled'];

/**
 * An engine block of a part's `fit` or `seat` (`at`): an object of `flat` and `welled` only. The one-record forms (a fit
 * with `box` or `wall` at its top, a fit or a seat with `both`, `left` or `right` at its top) are refused, each naming
 * what it must be moved under: the file holds a figure or a seat for each engine, the flat board and the welled board
 * being built apart. `each` checks one engine's entry.
 */
function validateEngineBlock(
  id: string, source: string, at: string, block: unknown, what: 'fit' | 'seat', each: (where: string, entry: unknown) => void,
): void {
  if (!isRecord(block)) fail(id, source, at, 'must be an object');
  for (const [key, entry] of Object.entries(block)) {
    const where = `${at}.${key}`;
    if (what === 'seat' && key === 'welled') {
      fail(id, source, where, 'is the old shape: a part\'s welled seat is posed under a hand, so it is in that hand\'s set (handSets.<set id>.partSeats.<part id>); a part record holds its flat seat alone');
    }
    if (!PART_ENGINES.includes(key)) {
      const old = key === 'both' || key === 'left' || key === 'right' || key === 'box' || key === 'wall';
      fail(id, source, where, old
        ? `is the one-record form of a ${what}: a ${what} is per engine, so it goes under ${at}.flat and ${at}.welled`
        : `is not an engine (${PART_ENGINES.join(', ')})`);
    }
    each(where, entry);
  }
}

/**
 * A part's fit (`at`): per engine, an object of `flat` and `welled`, each per half, an object of `both`, `left` and `right`
 * (a one-body board: `both` only), each one fit record (`validatePartFitRecord`).
 */
function validatePartFit(id: string, source: string, at: string, block: unknown, split: boolean): void {
  validateEngineBlock(id, source, at, block, 'fit', (engineAt, halves) => {
    if (!isRecord(halves)) fail(id, source, engineAt, 'must be an object');
    for (const [key, record] of Object.entries(halves)) {
      if (key !== 'both' && key !== 'left' && key !== 'right') fail(id, source, `${engineAt}.${key}`, 'is not a field of a fit (both, left, right)');
      if (!split && key !== 'both') fail(id, source, `${engineAt}.${key}`, 'names a half on a board with one body: it reads both only');
      validatePartFitRecord(id, source, `${engineAt}.${key}`, record);
    }
  });
}

/**
 * One fit record, a part's own numbers over the declared ones (`at`): an object of `box`, `wall` and `insertLengthMm`. `box` names faces of the clearance
 * (`sides`, `face`, `back`, `below`, `over`); `wall` names the figures of the room a part on a wall keeps (`landing`,
 * `keepOutOver`, `blockOuterMargin`); each a finite number not below 0. `insertLengthMm` (a part standing on the
 * baseplate: the insert length its base is cut for) is a finite number over 0.
 */
function validatePartFitRecord(id: string, source: string, at: string, block: unknown): void {
  if (!isRecord(block)) fail(id, source, at, 'must be an object');
  for (const [key, value] of Object.entries(block)) {
    if (key === 'insertLengthMm') {
      if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) fail(id, source, `${at}.${key}`, `must be a finite number over 0; got ${JSON.stringify(value)}`);
      continue;
    }
    if (key !== 'box' && key !== 'wall') fail(id, source, `${at}.${key}`, 'is not a field of a fit (box, wall, insertLengthMm)');
    if (!isRecord(value)) fail(id, source, `${at}.${key}`, 'must be an object');
    const names = key === 'box' ? FIT_BOX_FACES : FIT_WALL_FIGURES;
    for (const [name, entry] of Object.entries(value)) {
      const where = `${at}.${key}.${name}`;
      if (!names.includes(name)) fail(id, source, where, key === 'box' ? `is not a face of a box clearance (${names.join(', ')})` : `is not a wall figure (${names.join(', ')})`);
      if (typeof entry !== 'number' || !Number.isFinite(entry) || entry < 0) fail(id, source, where, `must be a finite number not below 0; got ${JSON.stringify(entry)}`);
    }
  }
}

/**
 * A part's seat (`at`): per engine, an object of `flat` alone (`validateEngineBlock`; its `welled` seat is a hand set's,
 * `validateHalfSeats` there), its entry an object of `both`, `left` and `right` only (a one-body board: `both` only). Each entry is a
 * wall seat or a plan seat. A wall seat (it names a `wall`) is relative to its wall: `wall` one of back, innerSide,
 * outerSide, front; a finite `alongMm`, `gapMm`, `turnDeg` and `heightMm`. The height (the mount's bottom over the
 * baseplate's top) may be any value: a placed part stands at any height. A plan seat is a pose in the half's frame: a
 * finite `x`, `y`, `z` and `yawDeg`. `pitchDeg`, `rollDeg` and `proudMm` (wall seat only), where present, finite;
 * `level` (wall seat only), where present, `true`; `anchor` (the half's anchor the seat was measured from,
 * `LykillPartSeat.anchor`) a stamp (`stampProblem`), present on every wall seat and on every seat of a part set in the
 * faceplate (`faceplate`), and where present on a wall part held as a pose. A seat without the anchor it needs, or with a
 * field the schema does not name (the old form's `keyId`), is refused.
 */
function validatePartSeat(id: string, source: string, at: string, block: unknown, split: boolean, faceplate: boolean): void {
  validateEngineBlock(id, source, at, block, 'seat', (engineAt, halves) => validateHalfSeats(id, source, engineAt, halves, split, faceplate));
}

/** The fields a wall seat holds, and a plan seat. */
const WALL_SEAT_FIELDS = ['wall', 'alongMm', 'gapMm', 'turnDeg', 'heightMm', 'pitchDeg', 'rollDeg', 'level', 'proudMm', 'anchor'];
const PLAN_SEAT_FIELDS = ['x', 'y', 'z', 'yawDeg', 'pitchDeg', 'rollDeg', 'anchor'];

/** One engine's seats of a part (`validatePartSeat`; a hand set's welled seat of the part): the `both`, `left` and `right` entries. */
export function validateHalfSeats(id: string, source: string, at: string, block: unknown, split: boolean, faceplate: boolean): void {
  if (!isRecord(block)) fail(id, source, at, 'must be an object');
  for (const [key, seat] of Object.entries(block)) {
    const where = `${at}.${key}`;
    if (key !== 'both' && key !== 'left' && key !== 'right') fail(id, source, where, 'is not both, left or right');
    if (key !== 'both' && !split) fail(id, source, where, 'is a half\'s own seat on a board with one body: it reads both only');
    if (!isRecord(seat)) fail(id, source, where, 'must be an object');
    const onWall = 'wall' in seat;
    if (onWall && !PART_SEAT_WALLS.includes(seat.wall as string)) fail(id, source, `${where}.wall`, `must be one of ${PART_SEAT_WALLS.join(', ')}; got ${JSON.stringify(seat.wall)}`);
    const required = onWall ? ['alongMm', 'gapMm', 'turnDeg', 'heightMm'] : ['x', 'y', 'z', 'yawDeg'];
    for (const f of required) {
      if (typeof seat[f] !== 'number' || !Number.isFinite(seat[f])) fail(id, source, `${where}.${f}`, `must be a finite number; got ${JSON.stringify(seat[f])}`);
    }
    for (const f of onWall ? ['pitchDeg', 'rollDeg', 'proudMm'] : ['pitchDeg', 'rollDeg']) {
      if (seat[f] !== undefined && (typeof seat[f] !== 'number' || !Number.isFinite(seat[f]))) fail(id, source, `${where}.${f}`, `must be a finite number when present; got ${JSON.stringify(seat[f])}`);
    }
    if (onWall && seat.level !== undefined && seat.level !== true) fail(id, source, `${where}.level`, `must be true when present; got ${JSON.stringify(seat.level)}`);
    const fields = onWall ? WALL_SEAT_FIELDS : PLAN_SEAT_FIELDS;
    for (const f of Object.keys(seat)) {
      if (!fields.includes(f)) fail(id, source, `${where}.${f}`, `is not a field of a ${onWall ? 'wall' : 'plan'} seat (${fields.join(', ')})`);
    }
    if (seat.anchor === undefined && (onWall || faceplate)) {
      fail(id, source, `${where}.anchor`, `is missing: a ${onWall ? 'wall seat' : 'faceplate seat'} is measured from the half's anchor and carries it`);
    }
    if (seat.anchor !== undefined) {
      const problem = stampProblem(seat.anchor);
      if (problem) fail(id, source, `${where}.anchor${problem.at}`, problem.detail);
    }
  }
}
