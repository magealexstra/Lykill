/**
 * boardLoader.validation.welled -- the board file's hand-free welled block checked at load time (`validateBoardWelled`):
 * its seats and its thumb cluster shape with the shape's lean; and the stored height record a hand set caches
 * (`welledHeightProblem`), which the board-write server reads too.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { type LykillBoard, type LykillHand } from '../types/lykillBoard';
import { SHAPE_LEAN_FIELDS, shapeLeanProblem } from './thumbClusterLoader.validation';
import { fail, isRecord } from './boardLoader.validation.fail';
import { HANDS } from './boardLoader.validation.assignment';

/** The welled block's fields of the old shape, each now in a hand set: refused by name. */
const OLD_WELLED_FIELDS: readonly string[] = ['adjustments', 'thumb', 'height', 'boardHeight', 'neitherPlaces'];

/**
 * A board's welled layout (`welled`), hand-free: `seats` and `thumbShape` alone. `seats`: a seat for every switch of
 * the board (a file whose key has none is refused: the well poses a key from its seat), each seat naming a switch of
 * the board and holding a finite `x`, `y` and `rotationDeg`; `thumbShape` when present (`validateWelledThumbShape`).
 * A field of the old shape (the moves, the heights, the neither places at the block's top) is refused by name: each is
 * posed under a hand and is in that hand's set (`handSets`).
 */
export function validateBoardWelled(board: LykillBoard, source: string): void {
  const id = board.id ?? '(missing id)';
  const welled: unknown = board.welled;
  if (!isRecord(welled)) fail(id, source, 'welled', 'must be an object');
  for (const field of Object.keys(welled)) {
    if (OLD_WELLED_FIELDS.includes(field)) {
      fail(id, source, `welled.${field}`, `is the old shape: it is posed under a hand, so it is in that hand's set (handSets.<set id>.${field})`);
    }
    if (field !== 'seats' && field !== 'thumbShape') fail(id, source, `welled.${field}`, 'is not a field of the welled layout (seats, thumbShape)');
  }
  const switchIds = new Set(board.switches.map((sw) => sw.id));
  const seats = welled.seats;
  if (!isRecord(seats)) fail(id, source, 'welled.seats', 'must be an object');
  for (const [keyId, seat] of Object.entries(seats)) {
    const at = `welled.seats.${keyId}`;
    if (!switchIds.has(keyId)) fail(id, source, at, 'is not a switch of the board');
    if (!isRecord(seat)) fail(id, source, at, 'must be an object');
    for (const field of Object.keys(seat)) {
      if (field !== 'x' && field !== 'y' && field !== 'rotationDeg') fail(id, source, `${at}.${field}`, 'is not a seat field (x, y, rotationDeg)');
    }
    for (const f of ['x', 'y', 'rotationDeg'] as const) {
      if (typeof seat[f] !== 'number' || !Number.isFinite(seat[f])) fail(id, source, `${at}.${f}`, `must be a finite number; got ${JSON.stringify(seat[f])}`);
    }
  }
  for (const sw of board.switches) {
    if (!(sw.id in seats)) fail(id, source, `welled.seats.${sw.id}`, 'is missing: every key of a board with a welled layout has a seat');
  }
  if (welled.thumbShape !== undefined) validateWelledThumbShape(board, source, welled.thumbShape);
}

/**
 * What is wrong with a stored height (`LykillWelledHeight`, a hand set's `height`), the field and why, or `null`:
 * a finite `engine`; `halves` holding `left` and `right` at most, each with a `basis` text, an `outline` of four finite
 * numbers a point, a finite `floorDepthMm`, its `bosses` (finite `x`, `y`, `radiusMm`, `dirRad`, `toWallMm`,
 * `topOverFloorMm`, a finite or null `ceilingMm`) and its `parts` (an `id`, a `seat` with finite `x`, `y`, `z`,
 * `yawDeg` and `pitchDeg`, `rollDeg` when present, a finite or null `ceilingMm`). The board-write server reads the same.
 */
export function welledHeightProblem(value: unknown): { at: string; detail: string } | null {
  const finite = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v);
  const ceiling = (v: unknown): boolean => v === null || finite(v);
  if (!isRecord(value)) return { at: '', detail: 'must be an object' };
  if (!finite(value.engine)) return { at: '.engine', detail: 'must be a finite number' };
  if (!isRecord(value.halves)) return { at: '.halves', detail: 'must be an object' };
  for (const [side, half] of Object.entries(value.halves)) {
    const at = `.halves.${side}`;
    if (side !== 'left' && side !== 'right') return { at, detail: 'is not a half (left or right)' };
    if (!isRecord(half)) return { at, detail: 'must be an object' };
    if (typeof half.basis !== 'string') return { at: `${at}.basis`, detail: 'must be a string' };
    if (!finite(half.floorDepthMm)) return { at: `${at}.floorDepthMm`, detail: 'must be a finite number' };
    if (!Array.isArray(half.outline) || !half.outline.every((p) => Array.isArray(p) && p.length === 4 && p.every(finite))) {
      return { at: `${at}.outline`, detail: 'must be a list of four finite numbers a point' };
    }
    if (!Array.isArray(half.bosses)) return { at: `${at}.bosses`, detail: 'must be a list' };
    const bossBad = half.bosses.findIndex((b) => !isRecord(b)
      || !['x', 'y', 'radiusMm', 'dirRad', 'toWallMm', 'topOverFloorMm'].every((f) => finite(b[f])) || !ceiling(b.ceilingMm));
    if (bossBad >= 0) return { at: `${at}.bosses.${bossBad}`, detail: 'needs finite x, y, radiusMm, dirRad, toWallMm, topOverFloorMm and a finite or null ceilingMm' };
    if (!Array.isArray(half.parts)) return { at: `${at}.parts`, detail: 'must be a list' };
    const partBad = half.parts.findIndex((p) => !isRecord(p) || typeof p.id !== 'string' || !ceiling(p.ceilingMm) || !isRecord(p.seat)
      || !['x', 'y', 'z', 'yawDeg'].every((f) => finite((p.seat as Record<string, unknown>)[f]))
      || !['pitchDeg', 'rollDeg'].every((f) => (p.seat as Record<string, unknown>)[f] === undefined || finite((p.seat as Record<string, unknown>)[f])));
    if (partBad >= 0) return { at: `${at}.parts.${partBad}`, detail: 'needs an id, a seat with finite x, y, z, yawDeg (and pitchDeg, rollDeg when present) and a finite or null ceilingMm' };
  }
  return null;
}

/**
 * A board's own welled thumb cluster shape (`welled.thumbShape`). The board carries an
 * assignment; each entry is on a hand the assignment has; every key is one of that hand's assigned thumb keys,
 * listed once; the primary is among them at the identity pose; every number is finite; the lean, where present, in
 * its range (`shapeLeanProblem`).
 */
function validateWelledThumbShape(board: LykillBoard, source: string, block: unknown): void {
  const id = board.id ?? '(missing id)';
  if (!isRecord(block)) fail(id, source, 'welled.thumbShape', 'must be an object');
  const hands = board.assignment?.hands;
  if (!hands) fail(id, source, 'welled.thumbShape', 'needs an assignment');
  const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  for (const [hand, shape] of Object.entries(block)) {
    const at = `welled.thumbShape.${hand}`;
    if (!HANDS.includes(hand as LykillHand)) fail(id, source, at, 'is not a hand (left or right)');
    const thumbs = new Set(hands[hand as LykillHand]?.thumbs ?? []);
    if (!isRecord(shape)) fail(id, source, at, 'must be an object');
    for (const field of Object.keys(shape)) {
      if (!['primaryKeyId', 'primaryRotationDeg', ...SHAPE_LEAN_FIELDS, 'keys'].includes(field)) fail(id, source, `${at}.${field}`, `is not a thumb shape field (primaryKeyId, primaryRotationDeg, ${SHAPE_LEAN_FIELDS.join(', ')}, keys)`);
    }
    if (!finite(shape.primaryRotationDeg)) fail(id, source, `${at}.primaryRotationDeg`, 'must be a finite number');
    const lean = shapeLeanProblem(shape);
    if (lean) fail(id, source, `${at}${lean.at}`, lean.detail);
    if (!Array.isArray(shape.keys) || shape.keys.length === 0) fail(id, source, `${at}.keys`, 'must be a non-empty array');
    const seen = new Set<string>();
    for (const [i, key] of (shape.keys as unknown[]).entries()) {
      const k = `${at}.keys[${i}]`;
      if (!isRecord(key) || typeof key.keyId !== 'string') fail(id, source, k, 'must be an object with a keyId');
      for (const field of Object.keys(key)) {
        if (!['keyId', 'position', 'rotationDeg', 'tiltXDeg', 'tiltYDeg'].includes(field)) fail(id, source, `${k}.${field}`, 'is not a thumb shape key field (keyId, position, rotationDeg, tiltXDeg, tiltYDeg)');
      }
      if (!thumbs.has(key.keyId as string)) fail(id, source, `${k}.keyId`, `"${String(key.keyId)}" is not an assigned thumb key of the hand`);
      if (seen.has(key.keyId as string)) fail(id, source, `${k}.keyId`, `"${String(key.keyId)}" is repeated`);
      seen.add(key.keyId as string);
      const p = key.position;
      if (!Array.isArray(p) || p.length !== 3 || !p.every(finite)) fail(id, source, `${k}.position`, 'must be three finite numbers');
      for (const f of ['rotationDeg', 'tiltXDeg', 'tiltYDeg'] as const) {
        if (!finite(key[f])) fail(id, source, `${k}.${f}`, 'must be a finite number');
      }
    }
    const primary = (shape.keys as Array<Record<string, unknown>>).find((key) => key.keyId === shape.primaryKeyId);
    if (!primary) fail(id, source, `${at}.primaryKeyId`, `"${String(shape.primaryKeyId)}" is not one of the shape's keys`);
    const pose = [...(primary.position as number[]), primary.rotationDeg, primary.tiltXDeg, primary.tiltYDeg] as number[];
    if (pose.some((v) => Math.abs(v) > 1e-6)) fail(id, source, `${at}.primaryKeyId`, 'the primary is not at the identity pose');
  }
}
