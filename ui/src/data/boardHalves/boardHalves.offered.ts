/**
 * boardHalves.offered -- the halves a board file has, the ones the Matrix selector and Save As offer on it, and why a
 * choice is refused.
 *
 * The public API is re-exported from `index.ts`.
 */

import type { BoardHalves } from '../../types/keyboardTypes.boardHalves';
import { listOf, objOf, type HasBodies, type Obj } from './boardHalves.helpers';

/** The halves a board file has: Both for a two-body file, the half for a one-half file, Both for a body that is no half. */
export function halvesOfBoard(board: HasBodies | null | undefined): BoardHalves {
  const bodies = board?.topology?.bodies ?? [];
  if (bodies.length === 1 && (bodies[0] === 'left' || bodies[0] === 'right')) return bodies[0];
  return 'both';
}

/** The halves the Matrix selector offers on `board`: all three on a two-body file, its half alone on a one-half file. */
export function matrixHalvesOffered(board: HasBodies | null | undefined): readonly BoardHalves[] {
  const has = halvesOfBoard(board);
  return has === 'both' ? ['left', 'both', 'right'] : [has];
}

/**
 * Whether `board` is a PCB board file of one half whose other half has no model: a PCB board (`sourceFormat` kicad)
 * needs a model for each body it lists, and the other half's does not exist to be mirrored from the first.
 */
function isPcbWithoutOtherHalf(board: HasBodies | null | undefined): boolean {
  const has = halvesOfBoard(board);
  if (board?.sourceFormat !== 'kicad' || (has !== 'left' && has !== 'right')) return false;
  return board.assets?.[has === 'left' ? 'right' : 'left'] === undefined;
}

/** The halves Save As offers on `board`: all three on a two-body file; a one-half file its own half and Both, except a
 * PCB board file, which has no model for the other half (Both is refused there, `halvesRefusalOf`); none on a body that
 * is no half (a unibody has no halves to choose). */
export function saveHalvesOffered(board: HasBodies | null | undefined): readonly BoardHalves[] {
  const bodies = board?.topology?.bodies ?? [];
  if (bodies.includes('left') && bodies.includes('right')) return ['left', 'both', 'right'];
  const has = halvesOfBoard(board);
  if (has === 'both') return [];
  return isPcbWithoutOtherHalf(board) ? [has] : [has, 'both'];
}

/**
 * Why `board` cannot be saved as `halves`, naming the file's halves and, for Both on a PCB board file of one half, the
 * missing model; null when it can (the halves it has, or one `saveHalvesOffered` lists). The one reason the Save As plan
 * and the board write endpoint both give.
 */
export function halvesRefusalOf(board: HasBodies | null | undefined, halves: BoardHalves): string | null {
  if (halves === halvesOfBoard(board) || saveHalvesOffered(board).includes(halves)) return null;
  const has = halvesOfBoard(board);
  if (halves === 'both' && isPcbWithoutOtherHalf(board)) {
    const other = has === 'left' ? 'right' : 'left';
    return `it is a PCB board file with the ${has} half's model alone: no model of the ${other} half exists to mirror it from, and a PCB board needs one for each half it lists`;
  }
  return `its file has ${has === 'both' ? 'no such half' : `the ${has} half alone`}`;
}

/**
 * The bar's line for a half of a two-body board that has no keymap, or null when each half has a binding (or the board has
 * no keymap at all, which the keymap editor lays by position). A half made by a Save As (`boardOfHalves`) has an empty
 * layer until the user assigns it. `keymap` is the keymap as shown.
 */
export function keymapGapLine(
  board: { topology?: { bodies?: readonly string[] }; switches: readonly { id: string; side: string; removed?: true }[] } | null | undefined,
  keymap: { layers: readonly { bindings: Record<string, string> }[] } | undefined,
): string | null {
  const bindings = keymap?.layers[0]?.bindings;
  const bodies = board?.topology?.bodies ?? [];
  if (!board || !bindings || Object.keys(bindings).length === 0 || !(bodies.includes('left') && bodies.includes('right'))) return null;
  const bare = (['left', 'right'] as const).filter((half) => !board.switches.some((sw) => sw.side === half && sw.removed !== true && bindings[sw.id] !== undefined));
  return bare.length === 0 ? null : bare.map((half) => `The ${half} half has no keymap: assign it`).join('; ');
}

/** The halves Save As starts on: what the matrix shows (`shown`) when the file offers it, else the half the file has. */
export function saveHalvesDefault(board: HasBodies | null | undefined, shown: BoardHalves): BoardHalves {
  return saveHalvesOffered(board).includes(shown) ? shown : halvesOfBoard(board);
}

/**
 * Where `board`'s topology and its switches disagree, named; null when they agree: every switch stands on a body the
 * topology lists, every body listed has a switch, and `isSplit` says whether both halves are listed.
 */
export function bodiesDisagreement(board: Obj): string | null {
  const bodies = listOf(objOf(board.topology).bodies).map(String);
  const sides = new Set<string>();
  for (const sw of listOf(board.switches)) {
    const key = objOf(sw);
    const side = String(key.side);
    sides.add(side);
    if (!bodies.includes(side)) return `topology.bodies is [${bodies.join(', ')}] but the switch ${String(key.id)} stands on the ${side} body`;
  }
  const empty = bodies.find((body) => !sides.has(body));
  if (empty !== undefined) return `topology.bodies lists the ${empty} body but no switch stands on it`;
  const split = bodies.includes('left') && bodies.includes('right');
  if (objOf(board.topology).isSplit !== split) return `topology.isSplit is ${String(objOf(board.topology).isSplit)} but topology.bodies is [${bodies.join(', ')}]`;
  return null;
}
