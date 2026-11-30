/**
 * The board file's checks of its stamps and its cached heights (`lykillBoard.stamp.ts`): a move's `stamp`, a hand
 * set's hand stamp (`LykillHandSet.stamp`), each engine's `boardHeight` (a hand set's, `flat.boardHeight`), and the
 * neither keys' stamped places (a hand set's `neitherPlaces`, `lykillBoard.neither.ts`). Each check names
 * what is wrong and where, or returns null; the caller refuses the file by name (`fail`). A move with no stamp is no
 * fault here: the load reads it over its default and names it in the log.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard } from '../types/lykillBoard';
import { HAND_STAMP_FIELDS } from '../types/lykillBoard.stamp';
import { SKRA_FACT_KEYS } from '../types/lykillSkra';
import { fail, isRecord } from './boardLoader.validation.fail';

/** A problem at a field below the one checked (`at`, starting with `.`), and why. */
export interface FieldProblem {
  at: string;
  detail: string;
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const triple = (v: unknown): boolean => Array.isArray(v) && v.length === 3 && v.every(finite);

/** What is wrong with a move's `stamp` (`LykillStampPose`: `position` and `rotationDeg`, three finite numbers each), or null. */
export function stampProblem(stamp: unknown): FieldProblem | null {
  if (!isRecord(stamp)) return { at: '', detail: 'must be an object' };
  for (const key of Object.keys(stamp)) {
    if (key !== 'position' && key !== 'rotationDeg') return { at: `.${key}`, detail: 'is not a stamp field (position, rotationDeg)' };
  }
  for (const key of ['position', 'rotationDeg'] as const) {
    if (!triple(stamp[key])) return { at: `.${key}`, detail: `must be three finite numbers; got ${JSON.stringify(stamp[key])}` };
  }
  return null;
}

/** What is wrong with a value that must be plain data of finite numbers (`allowNull`: or null), any depth, or null. */
function numbersProblem(v: unknown, at: string, allowNull = false): FieldProblem | null {
  if (finite(v) || (allowNull && v === null)) return null;
  if (!isRecord(v)) return { at, detail: `must be ${allowNull ? 'a finite number or null' : 'a finite number'} or an object of them; got ${JSON.stringify(v)}` };
  for (const [key, inner] of Object.entries(v)) {
    const problem = numbersProblem(inner, `${at}.${key}`, allowNull);
    if (problem) return problem;
  }
  return null;
}

const HAND_PRESETS: readonly string[] = ['small', 'medium', 'large', 'custom'];
const HAND_SCALES = ['heightDisparityScale', 'staggerDisparityScale'] as const;
const HAND_GAPS = ['rowGapMm', 'columnGapMm'] as const;
const HAND_RECORDS = ['biometrics', 'fingerArcOffsetDeg', 'fingerSplayDeg', 'extendedSplayDeg'] as const;
const HAND_FIELDS: readonly string[] = HAND_STAMP_FIELDS;

/** The range of a stamp's gaps, mm: the pose defaults' (`poseDefaults.rowGapMm`, `columnGapMm`). */
const HAND_GAP_RANGE_MM = { min: 0, max: 6 } as const;

/**
 * What is wrong with a hand set's hand stamp (`LykillHandStamp`), or null: every field present but the resting tip
 * overrides, and no other field (the store's Disparity and Offsets switches, `disparityOn` and `offsetsEnabled`, and
 * the old stamp hand's `thumbHome` are named: the switches are laid on the values, the thumb home is in the facts); a
 * known hand size preset, and a size that is the preset itself on a size hand; the facts by fact key, each a finite number; the two gaps from 0 to 6 mm; the two scales
 * from 0 to 1; the measurements and the person's settings objects of finite numbers (the tip offsets' links true or
 * false).
 */
export function handStampProblem(hand: unknown): FieldProblem | null {
  if (!isRecord(hand)) return { at: '', detail: 'must be an object' };
  for (const key of Object.keys(hand)) {
    if (key === 'disparityOn' || key === 'offsetsEnabled') {
      return { at: `.${key}`, detail: 'is a store switch, not the hand: a hand stamp holds the values as the pose reads them, the switch laid on' };
    }
    if (key === 'thumbHome') return { at: '.thumbHome', detail: 'is the old stamp hand\'s: the thumb home comes from the thumb rest' };
    if (!HAND_FIELDS.includes(key)) return { at: `.${key}`, detail: `is not a field of a hand stamp (${HAND_FIELDS.join(', ')})` };
  }
  for (const key of HAND_FIELDS) {
    if (key !== 'restingTipOverrides' && hand[key] === undefined) return { at: `.${key}`, detail: 'is missing' };
  }
  if (typeof hand.handSizePreset !== 'string' || !HAND_PRESETS.includes(hand.handSizePreset)) {
    return { at: '.handSizePreset', detail: `must be one of ${HAND_PRESETS.join(', ')}; got ${JSON.stringify(hand.handSizePreset)}` };
  }
  if (typeof hand.size !== 'string' || hand.size === 'custom' || !HAND_PRESETS.includes(hand.size)) {
    return { at: '.size', detail: `must be small, medium or large; got ${JSON.stringify(hand.size)}` };
  }
  if (hand.handSizePreset !== 'custom' && hand.size !== hand.handSizePreset) {
    return { at: '.size', detail: `must be the size preset itself (${String(hand.handSizePreset)}) on a size hand; got ${JSON.stringify(hand.size)}` };
  }
  if (!isRecord(hand.facts)) return { at: '.facts', detail: 'must be an object' };
  for (const [key, v] of Object.entries(hand.facts)) {
    if (!(SKRA_FACT_KEYS as readonly string[]).includes(key)) return { at: `.facts.${key}`, detail: 'is not a fact of a profile (SKRA_FACT_KEYS)' };
    if (!finite(v)) return { at: `.facts.${key}`, detail: `must be a finite number (a fact not entered is left out); got ${JSON.stringify(v)}` };
  }
  for (const key of HAND_GAPS) {
    const v = hand[key];
    if (!finite(v) || v < HAND_GAP_RANGE_MM.min || v > HAND_GAP_RANGE_MM.max) {
      return { at: `.${key}`, detail: `must be a number from ${HAND_GAP_RANGE_MM.min} to ${HAND_GAP_RANGE_MM.max}; got ${JSON.stringify(v)}` };
    }
  }
  for (const key of HAND_SCALES) {
    const v = hand[key];
    if (!finite(v) || v < 0 || v > 1) return { at: `.${key}`, detail: `must be a number from 0 to 1; got ${JSON.stringify(v)}` };
  }
  for (const key of HAND_RECORDS) {
    if (!isRecord(hand[key])) return { at: `.${key}`, detail: 'must be an object' };
    const problem = numbersProblem(hand[key], `.${key}`);
    if (problem) return problem;
  }
  if (hand.restingTipOverrides !== undefined) {
    if (!isRecord(hand.restingTipOverrides)) return { at: '.restingTipOverrides', detail: 'must be an object' };
    const problem = numbersProblem(hand.restingTipOverrides, '.restingTipOverrides');
    if (problem) return problem;
  }
  return tipOffsetsProblem(hand.tipOffsets);
}

/** What is wrong with the hand stamp's tip offsets (`TipOffsets`: `digits` of finite numbers, `extended` of finite numbers and true or false links), or null. */
function tipOffsetsProblem(tips: unknown): FieldProblem | null {
  if (!isRecord(tips) || !isRecord(tips.digits) || !isRecord(tips.extended)) {
    return { at: '.tipOffsets', detail: 'must be an object of digits and extended' };
  }
  const digits = numbersProblem(tips.digits, '.tipOffsets.digits');
  if (digits) return digits;
  for (const [code, entry] of Object.entries(tips.extended)) {
    if (!isRecord(entry)) return { at: `.tipOffsets.extended.${code}`, detail: 'must be an object' };
    for (const [key, v] of Object.entries(entry)) {
      if (typeof v === 'boolean') continue;
      const problem = numbersProblem(v, `.tipOffsets.extended.${code}.${key}`);
      if (problem) return problem;
    }
  }
  return null;
}

/**
 * What is wrong with a hand set's `neitherPlaces` (`LykillNeitherPlace` by key id), or null: each key a switch of
 * the board (`switchIds`) that the assignment puts in no finger column or thumb cluster (`grouped`) and that carries no
 * move in the same set's finger moves (`adjusted`: a neither key's move is in its place); each place a `position` and a
 * `rotationDeg` of three finite numbers and its anchor's `stamp` (`stampProblem`), no other field.
 */
export function neitherPlacesProblem(
  places: unknown, switchIds: ReadonlySet<string>, grouped: ReadonlySet<string>, adjusted: Readonly<Record<string, unknown>>,
): FieldProblem | null {
  if (!isRecord(places)) return { at: '', detail: 'must be an object' };
  for (const [keyId, place] of Object.entries(places)) {
    const at = `.${keyId}`;
    if (!switchIds.has(keyId)) return { at, detail: 'is not a switch of the board' };
    if (grouped.has(keyId)) return { at, detail: 'is a finger or thumb key of the assignment: only a neither key has a place on the anchor' };
    if (keyId in adjusted) return { at, detail: `has a move in the set's adjustments.keyOverrides too: a neither key's move is in its place alone` };
    if (!isRecord(place)) return { at, detail: 'must be an object' };
    for (const key of Object.keys(place)) {
      if (key !== 'position' && key !== 'rotationDeg' && key !== 'stamp') return { at: `${at}.${key}`, detail: 'is not a neither place field (position, rotationDeg, stamp)' };
    }
    for (const key of ['position', 'rotationDeg'] as const) {
      if (!triple(place[key])) return { at: `${at}.${key}`, detail: `must be three finite numbers; got ${JSON.stringify(place[key])}` };
    }
    if (place.stamp === undefined) return { at: `${at}.stamp`, detail: 'is missing: a place carries the anchor it was measured from' };
    const problem = stampProblem(place.stamp);
    if (problem) return { at: `${at}.stamp${problem.at}`, detail: problem.detail };
  }
  return null;
}

/** What is wrong with a `boardHeight` (`LykillBoardHeight`: a finite `leastMm` and `raiseMm`, no other field), or null. */
export function boardHeightProblem(height: unknown): FieldProblem | null {
  if (!isRecord(height)) return { at: '', detail: 'must be an object' };
  for (const key of Object.keys(height)) {
    if (key !== 'leastMm' && key !== 'raiseMm') return { at: `.${key}`, detail: 'is not a board height field (leastMm, raiseMm)' };
  }
  for (const key of ['leastMm', 'raiseMm'] as const) {
    if (!finite(height[key])) return { at: `.${key}`, detail: `must be a finite number; got ${JSON.stringify(height[key])}` };
  }
  return null;
}

/** The board's flat engine section (`flat`), when present: an object holding at most `boardHeight`, which passes `boardHeightProblem`. */
export function validateBoardFlat(board: LykillBoard, source: string): void {
  const id = board.id ?? '(missing id)';
  const flat: unknown = board.flat;
  if (flat === undefined) return;
  if (!isRecord(flat)) fail(id, source, 'flat', 'must be an object when present');
  for (const key of Object.keys(flat)) {
    if (key !== 'boardHeight') fail(id, source, `flat.${key}`, 'is not a field of the flat section (boardHeight)');
  }
  if (flat.boardHeight !== undefined) {
    const problem = boardHeightProblem(flat.boardHeight);
    if (problem) fail(id, source, `flat.boardHeight${problem.at}`, problem.detail);
  }
}
