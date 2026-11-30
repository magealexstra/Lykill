/**
 * boardHalves.caseEdits -- the case's per-half edits (`<name>Left` / `<name>Right`) across a Save As: a mirror writes the
 * kept half's onto the other, a kept half moves its own into the slot a one-body file reads, and what a kept half leaves
 * is named (`caseEditsOf`).
 *
 * The public API is re-exported from `index.ts`.
 */

import { BoardHalvesError, isObj, listOf, mirroredX, objOf, otherHalf, twinIdOf, type Half, type Obj } from './boardHalves.helpers';

/**
 * The per-half case fields (`<name>Left` / `<name>Right`) that are places as the half is drawn: a foot, the mount leg and a
 * baseplate screw, each an `x`, `y` in the half's own frame. A twin half holds them with `x` negated.
 */
const CASE_PLACED_FIELDS = ['baseplateFastenerPositions', 'placedFeet', 'mountLegAt'] as const;

/**
 * The per-half case fields held against the half's build frame (the right half is built as the left's mirror): the two
 * loops' dots (`t` from the loop's start, `d` along its normal, `s` along its tangent) and the notch map (the notches
 * named by their keys). A twin half holds the dots as they are and the notch map with its keys twinned.
 */
const CASE_BUILT_FIELDS = ['plateLoopEdits', 'wallBottomEdits', 'sculptedNotchMap'] as const;

const CASE_HALF_FIELDS = [...CASE_PLACED_FIELDS, ...CASE_BUILT_FIELDS] as const;

type CaseHalfField = typeof CASE_HALF_FIELDS[number];

/** Whether a case edit holds nothing: no value, an empty list or record, a loop record with no dots, a notch map with no notch. */
const isEmptyEdit = (v: unknown): boolean => {
  if (v === null || v === undefined) return true;
  if (Array.isArray(v)) return v.length === 0;
  if (!isObj(v)) return false;
  if ('displacements' in v) return listOf(v.displacements).length === 0;
  if ('modes' in v) return Object.keys(objOf(v.modes)).length === 0;
  return Object.keys(v).length === 0;
};

const isBuiltField = (name: CaseHalfField): boolean => (CASE_BUILT_FIELDS as readonly string[]).includes(name);

const emptyLike = (v: unknown): unknown => (Array.isArray(v) ? [] : null);

const slotOf = (name: CaseHalfField, half: Half): string => `${name}${half === 'left' ? 'Left' : 'Right'}`;

/** What each per-half case field is called in the lines that name a dropped edit. */
const CASE_FIELD_LABELS: Record<CaseHalfField, string> = {
  baseplateFastenerPositions: 'baseplate screws',
  placedFeet: 'feet',
  mountLegAt: 'mount leg',
  plateLoopEdits: 'plate loop dots',
  wallBottomEdits: 'wall-bottom dots',
  sculptedNotchMap: 'notch map',
};

/** The case edits `half`'s slots hold (non-empty), by name: what a kept other half leaves behind. */
export function caseEditsOf(block: Obj, half: Half): string[] {
  return CASE_HALF_FIELDS.filter((name) => !isEmptyEdit(block[slotOf(name, half)])).map((name) => CASE_FIELD_LABELS[name]);
}

/** A notch map with its keys twinned: a notch is named by its keys joined with `/`, a bay by `bay ` and its keys. */
function twinNotchMap(map: unknown, from: Half): Obj {
  const m = objOf(map);
  const name = (notch: string): string => notch.replace(/[^ /]+/g, (word) => (word === 'bay' ? word : twinIdOf(word, from)));
  return { ...m, modes: Object.fromEntries(Object.entries(objOf(m.modes)).map(([notch, mode]) => [name(notch), mode])) };
}

/** The case edit `name` of the half `from` as its twin half holds it (see `CASE_PLACED_FIELDS`, `CASE_BUILT_FIELDS`). */
function twinCaseEdit(name: CaseHalfField, edit: unknown, from: Half): unknown {
  if (isEmptyEdit(edit)) return emptyLike(edit);
  if (name === 'mountLegAt') return mirroredX(edit);
  if (name === 'baseplateFastenerPositions' || name === 'placedFeet') return listOf(edit).map(mirroredX);
  if (name === 'sculptedNotchMap') return twinNotchMap(edit, from);
  return edit;
}

/** The refusal of a right half's `field`, which a one-body file cannot hold against its own build frame. */
const frameRefusal = (field: string, where: string): BoardHalvesError => new BoardHalvesError(
  `the right half's ${field} are held against the loop of the right half's build, which is the left's mirror; ${where} builds it in its own frame, so they cannot be carried: clear them, or save the left half`,
);

/**
 * `block` (the case) for the one-body file of `half`: the half's own edits in the slot a one-body file reads (the Left
 * one, whichever half it is) and the other half's dropped. The right half's places move as they are; its loop dots and notch
 * map are refused (`frameRefusal`). The faceplate's one screw placement is turned to the half's own frame.
 */
export function caseOfOneBody(block: Obj, half: Half): Obj {
  const out: Obj = { ...block };
  for (const name of CASE_HALF_FIELDS) {
    const [left, right] = [slotOf(name, 'left'), slotOf(name, 'right')];
    if (!(left in block) || !(right in block)) continue;
    if (half === 'right' && !isEmptyEdit(block[right]) && isBuiltField(name)) throw frameRefusal(right, 'a one-body file');
    if (half === 'right') out[left] = block[right];
    out[right] = emptyLike(block[right]);
  }
  if (half === 'right' && Array.isArray(block.fastenerPositions)) out.fastenerPositions = block.fastenerPositions.map(mirroredX);
  return out;
}

/**
 * `block` (the case) of the one-body file of `half`, for the two bodies: the half's own edits (in the Left slot, whichever
 * half it is) stand on `half`, and its twin's are the kept half's mirrored. The right half's loop dots and notch map are
 * refused (`frameRefusal`).
 */
export function caseOfTwoBodies(block: Obj, half: Half): Obj {
  const out: Obj = { ...block };
  for (const name of CASE_HALF_FIELDS) {
    const [left, right] = [slotOf(name, 'left'), slotOf(name, 'right')];
    if (!(left in block) || !(right in block)) continue;
    const own = block[left];
    if (half === 'right' && !isEmptyEdit(own) && isBuiltField(name)) throw frameRefusal(left, 'the file with both halves');
    out[slotOf(name, half)] = own;
    out[slotOf(name, otherHalf(half))] = twinCaseEdit(name, own, half);
  }
  if (half === 'right' && Array.isArray(block.fastenerPositions)) out.fastenerPositions = block.fastenerPositions.map(mirroredX);
  return out;
}
