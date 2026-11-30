/**
 * A finger column's anatomical identity: plain unions the board file, the store and the pose all read, and the pure
 * reads of a column's code.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** The four fingers' own columns, by code: pinky, ring, middle, pointer. */
export type HomeColumnCode = 'pi' | 'ri' | 'mi' | 'po';

/**
 * A finger column's code, from outboard to inboard `... xpi1 xpi pi ri mi po xpo xpo1 xpo2 ...`. `pi ri mi po` are the
 * four fingers' own columns; `xpi` and `xpo` the first extended pinky and pointer columns, beyond them `xpi1`,
 * `xpi2`, ... outboard and `xpo1`, `xpo2`, ... inboard, unbounded. A thumb is not a finger column and never carries
 * this type.
 */
export type AnatomicalColumnType = HomeColumnCode | ExtendedColumnCode;

/** The finger whose own column a home column is, and the reverse. */
export const FINGER_OF_HOME_COLUMN = { pi: 'pinky', ri: 'ring', mi: 'middle', po: 'pointer' } as const;
export const HOME_COLUMN_OF_FINGER = { pinky: 'pi', ring: 'ri', middle: 'mi', pointer: 'po' } as const;

/** The finger an extended column extends. */
export type ExtendingFinger = 'pinky' | 'pointer';

/** An extended column's code: `xpi`, `xpo`, `xpi1`, `xpo2`, ... */
export type ExtendedColumnCode = 'xpi' | 'xpo' | `xpi${number}` | `xpo${number}`;

const EXTENDED_CODE = /^xp([io])([1-9]\d*)?$/;
const HOME_CODES: ReadonlySet<string> = new Set(Object.keys(FINGER_OF_HOME_COLUMN));

/** True for a column code (`pi`, `xpo`, `xpi2`); false for anything else, an old column name among them. */
export function isAnatomicalColumn(name: string): name is AnatomicalColumnType {
  return HOME_CODES.has(name) || EXTENDED_CODE.test(name);
}

/** True for an extended column's code (`xpi`, `xpo1`); false for a home column's or any other name. */
export function isExtendedColumn(name: string): name is ExtendedColumnCode {
  return EXTENDED_CODE.test(name);
}

/** The extended column `n` columns (1, 2, ...) beyond `finger`'s own: 1 is `xpi` / `xpo`, 2 is `xpi1` / `xpo1`. */
export function extendedColumnOf(finger: ExtendingFinger, n: number): ExtendedColumnCode {
  const code = finger === 'pinky' ? 'xpi' : 'xpo';
  return n <= 1 ? code : `${code}${n - 1}`;
}

/** How many columns (1, 2, ...) an extended column stands beyond its finger's own; 0 for a home column. */
export function extendedColumnN(column: string | undefined): number {
  const m = column === undefined ? null : EXTENDED_CODE.exec(column);
  return m ? (m[2] === undefined ? 1 : Number(m[2]) + 1) : 0;
}

/** The finger an extended column extends; undefined for a home column or any name that is no extended column's. */
export function extendedFingerOf(column: string | undefined): ExtendingFinger | undefined {
  const m = column === undefined ? null : EXTENDED_CODE.exec(column);
  return m ? (m[1] === 'i' ? 'pinky' : 'pointer') : undefined;
}

/** The finger a column belongs to: a home column's own, an extended column's the finger it extends. */
export function columnFingerOf(column: AnatomicalColumnType): 'pinky' | 'ring' | 'middle' | 'pointer' {
  return extendedFingerOf(column) ?? FINGER_OF_HOME_COLUMN[column as HomeColumnCode];
}
