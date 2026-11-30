/**
 * boardHalves.helpers -- the shapes and small readers every part of the halves rewrite shares: untyped records, the
 * halves, the refusal error, the twin of a record's id, and the picks of a record by key.
 *
 * The public API is re-exported from `index.ts`.
 */

export type Obj = Record<string, unknown>;

export type Half = 'left' | 'right';

/**
 * A board as far as the halves care: its `topology.bodies` list, and, for a one-half file, whether it is a PCB board
 * (`sourceFormat` kicad) that holds the other half's model (`assets.<half>`).
 */
export interface HasBodies {
  topology?: { bodies?: readonly string[] };
  sourceFormat?: string;
  assets?: { left?: unknown; right?: unknown };
}

/** Why a board cannot be written in the halves chosen. */
export class BoardHalvesError extends Error {}

export const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

export const objOf = (v: unknown): Obj => (isObj(v) ? v : {});

export const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export const otherHalf = (half: Half): Half => (half === 'left' ? 'right' : 'left');

/** The records of `list` that stand on `half`. */
export const onHalf = (list: unknown, half: Half): Obj[] => listOf(list).map(objOf).filter((record) => record.side === half);

/** A place with its `x` negated (any other value as it is). */
export const mirroredX = (place: unknown): unknown => (isObj(place) ? { ...place, x: 0 - Number(place.x) } : place);

/** `rec` with only the entries whose key is in `keep`. */
export const pick = (rec: unknown, keep: ReadonlySet<string>): Obj => Object.fromEntries(Object.entries(objOf(rec)).filter(([id]) => keep.has(id)));

/** `rec` with only the named keys. */
export const pickKeys = (rec: unknown, keys: readonly string[]): Obj => Object.fromEntries(Object.entries(objOf(rec)).filter(([key]) => keys.includes(key)));

/** The twin of the record `id` (a key by default; `what` names another kind) of `from`'s half: its prefix swapped (`L_pi_0` and `R_pi_0`). */
export function twinIdOf(id: string, from: Half, what = 'key'): string {
  const have = from === 'left' ? 'L_' : 'R_';
  if (!id.startsWith(have)) throw new BoardHalvesError(`the ${what} ${id} does not start with ${have}: its twin on the ${otherHalf(from)} half cannot be named, so the ${from} half cannot be mirrored`);
  return `${from === 'left' ? 'R_' : 'L_'}${id.slice(have.length)}`;
}
