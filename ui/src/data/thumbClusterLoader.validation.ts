/**
 * Load-time validation of a thumb-cluster.json file. A file failing any check is not loaded: no defaults, no
 * warn-and-continue (the board loader's rule).
 *
 * Checks: no field the schema (`ThumbClusterFile`) does not have, at any level; the id matches its folder; a
 * non-empty name; at least one hand, and no hand but left and right;
 * per hand a non-empty key list with unique key ids, finite numbers everywhere, a positive size and a string
 * legend; the primary key present in the hand's keys, at the identity pose; the hand's lean, where present, in its
 * range (`shapeLeanProblem`, which a board's own thumb shape is checked by too).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ThumbClusterFile, ThumbClusterHandSide } from '../types/thumbCluster';
import { THUMB_SHAPE_LEAN_RANGE_DEG, THUMB_SHAPE_LEAN_Z_RANGE_DEG } from '../types/thumbCluster.shape';

/** Tolerance for "the primary's own pose is the identity" and for "level, no tilt" (mm and degrees). */
export const THUMB_CLUSTER_POSE_EPSILON = 1e-6;

/** Thrown when a thumb-cluster.json fails validation; names the file and the field. */
class ThumbClusterValidationError extends Error {
  constructor(public readonly source: string, public readonly field: string, detail: string) {
    super(`Thumb cluster (${source}) failed validation: ${field} ${detail}`);
    this.name = 'ThumbClusterValidationError';
  }
}

const SIDES: readonly ThumbClusterHandSide[] = ['left', 'right'];

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * What is wrong with a shape's lean (`ThumbClusterShape.leanXDeg`, `leanYDeg`, `leanZDeg`), the field below the shape
 * and why, or null: each, where present, a finite number, `leanXDeg` and `leanYDeg` within `THUMB_SHAPE_LEAN_RANGE_DEG`,
 * `leanZDeg` within `THUMB_SHAPE_LEAN_Z_RANGE_DEG`. A cluster file's hand and a board's own thumb shape are both
 * checked by it.
 */
export function shapeLeanProblem(shape: Record<string, unknown>): { at: string; detail: string } | null {
  const ranges = [['leanXDeg', THUMB_SHAPE_LEAN_RANGE_DEG], ['leanYDeg', THUMB_SHAPE_LEAN_RANGE_DEG], ['leanZDeg', THUMB_SHAPE_LEAN_Z_RANGE_DEG]] as const;
  for (const [field, { min, max }] of ranges) {
    const v = shape[field];
    if (v === undefined) continue;
    if (!isFiniteNumber(v) || v < min || v > max) return { at: `.${field}`, detail: `must be a number from ${min} to ${max} degrees; got ${JSON.stringify(v)}` };
  }
  return null;
}

/** The lean's three fields, as a shape (a cluster file's hand, a board's thumb shape) may carry them. */
export const SHAPE_LEAN_FIELDS: readonly string[] = ['leanXDeg', 'leanYDeg', 'leanZDeg'];

/**
 * `raw` as a `ThumbClusterFile`, or a `ThumbClusterValidationError`. `folderId` is the name of the folder the
 * file sits in; `source` names the file in the error.
 */
export function validateThumbCluster(raw: unknown, folderId: string, source: string): ThumbClusterFile {
  const fail = (field: string, detail: string): never => {
    throw new ThumbClusterValidationError(source, field, detail);
  };
  const onlyFields = (at: string, record: Record<string, unknown>, known: readonly string[]): void => {
    for (const field of Object.keys(record)) {
      if (!known.includes(field)) fail(at === '' ? field : `${at}.${field}`, 'is not a field of a thumb cluster file');
    }
  };
  if (!isRecord(raw)) return fail('(root)', 'is not an object');
  onlyFields('', raw, ['id', 'name', 'builtIn', 'hands']);
  if (raw.id !== folderId) fail('id', `is ${JSON.stringify(raw.id)}, its folder is "${folderId}"`);
  if (typeof raw.name !== 'string' || raw.name.trim() === '') fail('name', 'is missing or empty');
  const hands = raw.hands;
  if (!isRecord(hands)) return fail('hands', 'is not an object');
  for (const side of Object.keys(hands)) {
    if (!SIDES.includes(side as ThumbClusterHandSide)) fail(`hands.${side}`, 'is not a hand (left or right)');
  }
  if (!SIDES.some((side) => hands[side] !== undefined)) fail('hands', 'holds no hand');

  for (const side of SIDES) {
    const hand = hands[side];
    if (hand === undefined) continue;
    const at = `hands.${side}`;
    if (!isRecord(hand)) return fail(at, 'is not an object');
    onlyFields(at, hand, ['primaryKeyId', 'keys', ...SHAPE_LEAN_FIELDS]);
    if (typeof hand.primaryKeyId !== 'string' || hand.primaryKeyId === '') fail(`${at}.primaryKeyId`, 'is missing');
    const lean = shapeLeanProblem(hand);
    if (lean) fail(`${at}${lean.at}`, lean.detail);
    if (!Array.isArray(hand.keys) || hand.keys.length === 0) return fail(`${at}.keys`, 'is not a non-empty array');
    const ids = new Set<string>();
    hand.keys.forEach((key: unknown, i: number) => {
      const k = `${at}.keys[${i}]`;
      if (!isRecord(key)) return fail(k, 'is not an object');
      onlyFields(k, key, ['keyId', 'position', 'rotationDeg', 'tiltXDeg', 'tiltYDeg', 'unitWidth', 'unitHeight', 'legend', 'kind', 'part', 'socket']);
      if (typeof key.keyId !== 'string' || key.keyId === '') fail(`${k}.keyId`, 'is missing');
      if (ids.has(key.keyId as string)) fail(`${k}.keyId`, `"${String(key.keyId)}" is repeated`);
      ids.add(key.keyId as string);
      const p = key.position;
      if (!Array.isArray(p) || p.length !== 3 || !p.every(isFiniteNumber)) fail(`${k}.position`, 'is not three finite numbers');
      for (const f of ['rotationDeg', 'tiltXDeg', 'tiltYDeg'] as const) {
        if (!isFiniteNumber(key[f])) fail(`${k}.${f}`, 'is not a finite number');
      }
      for (const f of ['unitWidth', 'unitHeight'] as const) {
        const v = key[f];
        if (!isFiniteNumber(v) || v <= 0) fail(`${k}.${f}`, 'is not a positive finite number');
      }
      if (typeof key.legend !== 'string') fail(`${k}.legend`, 'is not a string');
    });
    const primary = (hand.keys as Array<Record<string, unknown>>).find((key) => key.keyId === hand.primaryKeyId);
    if (!primary) return fail(`${at}.primaryKeyId`, `"${String(hand.primaryKeyId)}" is not one of the hand's keys`);
    const pose = [...(primary.position as number[]), primary.rotationDeg, primary.tiltXDeg, primary.tiltYDeg] as number[];
    if (pose.some((v) => Math.abs(v) > THUMB_CLUSTER_POSE_EPSILON)) {
      fail(`${at}.primaryKeyId`, `"${String(hand.primaryKeyId)}" is not at the identity pose`);
    }
  }
  return raw as unknown as ThumbClusterFile;
}
