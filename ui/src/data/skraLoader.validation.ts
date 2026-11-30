/**
 * The skra loader's rule (`types/lykillSkra.ts`): a file is read into a whole `LykillSkra`. A field the file leaves out
 * reads as null; a field of the wrong kind is refused with the file and the field named. Shared by the app's loader
 * and the dev server's write endpoint (`vite.skraWrite`), so it imports nothing but the schema, by relative path.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import {
  SKRA_ARC_OFFSET_RANGE_DEG, SKRA_FACT_KEYS, SKRA_PREFERENCE_KEYS, SKRA_SPLAY_RANGE_DEG, SKRA_SPLAY_STEP_DEG, TIP_DIGITS,
  type ArcOffsetDeg, type LykillSkra, type SkraArcFinger, type SkraFact, type SkraFacts, type SkraPreferences,
  type TipOffsetMm, type TipOffsets,
} from '../types/lykillSkra';
import { isExtendedColumn } from '../types/keyboardTypes.anatomicalColumn';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function fail(file: string, field: string, reason: string): never {
  throw new Error(`${file}: ${field}: ${reason}`);
}

function readFact(file: string, key: string, raw: unknown): SkraFact | null {
  if (raw === undefined || raw === null) return null;
  if (!isRecord(raw)) fail(file, `facts.${key}`, `expected { value, entry } or null, got ${JSON.stringify(raw)}`);
  const { value, entry } = raw;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    fail(file, `facts.${key}.value`, `expected a finite number, got ${JSON.stringify(value)}`);
  }
  if (entry !== 'measured' && entry !== 'quick') {
    fail(file, `facts.${key}.entry`, `expected "measured" or "quick", got ${JSON.stringify(entry)}`);
  }
  return { value, entry };
}

function readFacts(file: string, raw: unknown): SkraFacts {
  if (raw !== undefined && raw !== null && !isRecord(raw)) fail(file, 'facts', 'expected an object');
  const source = isRecord(raw) ? raw : {};
  const known = new Set<string>(SKRA_FACT_KEYS);
  for (const key of Object.keys(source)) {
    if (!known.has(key)) fail(file, `facts.${key}`, 'not a fact of the skra schema');
  }
  const facts = {} as SkraFacts;
  for (const key of SKRA_FACT_KEYS) facts[key] = readFact(file, key, source[key]);
  return facts;
}

function readPreferences(file: string, raw: unknown): SkraPreferences {
  if (raw !== undefined && raw !== null && !isRecord(raw)) fail(file, 'preferences', 'expected an object');
  const source = isRecord(raw) ? raw : {};
  const known = new Set<string>(SKRA_PREFERENCE_KEYS);
  for (const key of Object.keys(source)) {
    if (!known.has(key)) fail(file, `preferences.${key}`, 'not a preference of the skra schema');
  }
  const number = (key: keyof SkraPreferences): number | null => {
    const value = source[key];
    if (value === undefined || value === null) return null;
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      fail(file, `preferences.${key}`, `expected a finite number or null, got ${JSON.stringify(value)}`);
    }
    return value;
  };
  const arc = source.fingerArcOffsetDeg;
  let fingerArcOffsetDeg: SkraPreferences['fingerArcOffsetDeg'] = null;
  if (arc !== undefined && arc !== null) {
    const field = 'preferences.fingerArcOffsetDeg';
    if (!isRecord(arc)) fail(file, field, 'expected { pointer, middle, ring, pinky } or null');
    const pairOf = (finger: SkraArcFinger): ArcOffsetDeg => readArcOffset(file, `${field}.${finger}`, arc[finger]);
    fingerArcOffsetDeg = { pointer: pairOf('pointer'), middle: pairOf('middle'), ring: pairOf('ring'), pinky: pairOf('pinky') };
  }
  const splay = source.fingerSplayDeg;
  let fingerSplayDeg: SkraPreferences['fingerSplayDeg'] = null;
  if (splay !== undefined && splay !== null) {
    const field = 'preferences.fingerSplayDeg';
    if (!isRecord(splay)) fail(file, field, 'expected { pointer, middle, ring, pinky } or null');
    const degOf = (finger: SkraArcFinger): number => readSplay(file, `${field}.${finger}`, splay[finger]);
    fingerSplayDeg = { pointer: degOf('pointer'), middle: degOf('middle'), ring: degOf('ring'), pinky: degOf('pinky') };
  }
  const extendedSplay = source.extendedSplayDeg;
  let extendedSplayDeg: SkraPreferences['extendedSplayDeg'] = null;
  if (extendedSplay !== undefined && extendedSplay !== null) {
    const field = 'preferences.extendedSplayDeg';
    if (!isRecord(extendedSplay)) fail(file, field, 'expected an object of extended columns or null');
    const own: NonNullable<SkraPreferences['extendedSplayDeg']> = {};
    for (const [column, entry] of Object.entries(extendedSplay)) {
      if (!isExtendedColumn(column)) fail(file, `${field}.${column}`, 'not an extended column\'s code (xpi, xpo, xpi1, xpo1, ...)');
      own[column] = readSplay(file, `${field}.${column}`, entry);
    }
    extendedSplayDeg = own;
  }
  const tips = source.tipOffsets;
  return {
    rowGapMm: number('rowGapMm'),
    columnGapMm: number('columnGapMm'),
    heightDisparityScale: number('heightDisparityScale'),
    staggerDisparityScale: number('staggerDisparityScale'),
    fingerArcOffsetDeg,
    fingerSplayDeg,
    extendedSplayDeg,
    tipOffsets: tips === undefined || tips === null ? null : readTipOffsets(file, tips),
  };
}

/** One column's splay at `field`: a whole number of splay steps in the range. */
function readSplay(file: string, field: string, raw: unknown): number {
  const { min, max } = SKRA_SPLAY_RANGE_DEG;
  if (typeof raw !== 'number' || !Number.isInteger(raw / SKRA_SPLAY_STEP_DEG) || raw < min || raw > max) {
    fail(file, field, `expected ${min} to ${max} in steps of ${SKRA_SPLAY_STEP_DEG}, got ${JSON.stringify(raw)}`);
  }
  return raw;
}

/** One column's arc offset at `field`: its near and far figures, each a whole number in the range. */
function readArcOffset(file: string, field: string, raw: unknown): ArcOffsetDeg {
  if (!isRecord(raw)) fail(file, field, 'expected { near, far }');
  const record = raw;
  const { min, max } = SKRA_ARC_OFFSET_RANGE_DEG;
  const degOf = (side: keyof ArcOffsetDeg): number => {
    const value = record[side];
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
      fail(file, `${field}.${side}`, `expected a whole number ${min} to ${max}, got ${JSON.stringify(value)}`);
    }
    return value;
  };
  return { near: degOf('near'), far: degOf('far') };
}

/** One tip offset at `field`: its three axes, each a finite number. */
function readTipOffset(file: string, field: string, raw: unknown): TipOffsetMm {
  if (!isRecord(raw)) fail(file, field, 'expected { spreadMm, setbackMm, heightMm }');
  const record = raw;
  const axis = (key: keyof TipOffsetMm): number => {
    const value = record[key];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      fail(file, `${field}.${key}`, `expected a finite number, got ${JSON.stringify(value)}`);
    }
    return value;
  };
  return { spreadMm: axis('spreadMm'), setbackMm: axis('setbackMm'), heightMm: axis('heightMm') };
}

/** The tip offsets: every digit's, and the extended columns' (none listed: every one linked). */
function readTipOffsets(file: string, raw: unknown): TipOffsets {
  const field = 'preferences.tipOffsets';
  if (!isRecord(raw)) fail(file, field, 'expected { digits, extended } or null');
  const digitsRaw = raw.digits;
  if (!isRecord(digitsRaw)) fail(file, `${field}.digits`, `expected { ${TIP_DIGITS.join(', ')} }`);
  const digitsRecord: Record<string, unknown> = digitsRaw;
  const digits = Object.fromEntries(
    TIP_DIGITS.map((digit) => [digit, readTipOffset(file, `${field}.digits.${digit}`, digitsRecord[digit])]),
  ) as TipOffsets['digits'];
  const extendedRaw = raw.extended ?? {};
  if (!isRecord(extendedRaw)) fail(file, `${field}.extended`, 'expected an object of extended columns');
  const extended: TipOffsets['extended'] = {};
  for (const [column, entry] of Object.entries(extendedRaw)) {
    const at = `${field}.extended.${column}`;
    if (!isExtendedColumn(column)) fail(file, at, 'not an extended column\'s code (xpi, xpo, xpi1, xpo1, ...)');
    if (!isRecord(entry)) fail(file, at, 'expected { linked, offset }');
    const linked = entry.linked;
    if (typeof linked !== 'boolean') fail(file, `${at}.linked`, `expected true or false, got ${JSON.stringify(linked)}`);
    extended[column] ={ linked, offset: readTipOffset(file, `${at}.offset`, entry.offset) };
  }
  return { digits, extended };
}

/** A skra file's content as a whole record; throws naming `file` and the field on anything of the wrong kind. */
export function validateSkra(raw: unknown, file: string): LykillSkra {
  if (!isRecord(raw)) fail(file, '(file)', 'expected a JSON object');
  const known = new Set(['name', 'description', 'facts', 'preferences']);
  for (const key of Object.keys(raw)) {
    if (!known.has(key)) fail(file, key, 'not a field of the skra schema');
  }
  const name = raw.name;
  if (typeof name !== 'string' || name.trim() === '') fail(file, 'name', `expected the profile's name, got ${JSON.stringify(name)}`);
  const description = raw.description;
  if (description !== undefined && description !== null && typeof description !== 'string') {
    fail(file, 'description', `expected a string or null, got ${JSON.stringify(description)}`);
  }
  return {
    name,
    description: description ?? null,
    facts: readFacts(file, raw.facts),
    preferences: readPreferences(file, raw.preferences),
  };
}
