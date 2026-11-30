/**
 * boardHalves.marks -- a mirror's marks: each mark record, mark made and pad name of the kept half twinned onto the
 * other, and the parts standing on a mark made split between the halves.
 *
 * The public API is re-exported from `index.ts`.
 */

import { listOf, objOf, onHalf, otherHalf, type Half, type Obj } from './boardHalves.helpers';

/**
 * The mark records, user marks and pad names of the one-body file of `half`, each record of `half` twinned onto the other
 * half: an import's mark and a pad name by the same njosn id (the mirrored half names the same item), a mark the user made
 * with the same members, name, face, use and flip under the first free `mark-<n>`. `markIds`: the id of each mark made and
 * its twin's. A field the file lacks stays absent.
 */
export function twinMarkRecords(board: Obj, half: Half): { fields: Obj; markIds: Map<string, string> } {
  const to = otherHalf(half);
  const fields: Obj = {};
  const markIds = new Map<string, string>();
  for (const field of ['marks', 'padNames']) {
    if (board[field] !== undefined) fields[field] = [...listOf(board[field]), ...onHalf(board[field], half).map((record) => ({ ...record, side: to }))];
  }
  if (board.userMarks !== undefined) {
    const taken = new Set(listOf(board.userMarks).map((mark) => String(objOf(mark).id)));
    let n = 0;
    const twins = onHalf(board.userMarks, half).map((mark): Obj => {
      n += 1;
      while (taken.has(`mark-${n}`)) n += 1;
      taken.add(`mark-${n}`);
      markIds.set(String(mark.id), `mark-${n}`);
      return { ...mark, id: `mark-${n}`, side: to, members: [...listOf(mark.members)] };
    });
    fields.userMarks = [...listOf(board.userMarks), ...twins];
  }
  return { fields, markIds };
}

/**
 * `parts` with every part that stands on a mark the user made (`markIds`) split in two: the part stays on `half` and its
 * copy, under a new id, stands on the other half on the twin mark. A part's footprint is the same id on every half it goes to,
 * and a mark made is one half's. `twinIds`: the id of each part split and its copy's.
 */
export function partsOnTwinMarks(parts: Obj[], half: Half, markIds: ReadonlyMap<string, string>): { parts: Obj[]; twinIds: Map<string, string> } {
  const taken = new Set(parts.map((part) => String(part.id)));
  const twinIds = new Map<string, string>();
  const split = parts.flatMap((part): Obj[] => {
    const twinMark = typeof part.footprint === 'string' ? markIds.get(part.footprint) : undefined;
    if (twinMark === undefined) return [part];
    let n = 1;
    while (taken.has(`${String(part.kind)}_${n}`)) n += 1;
    const id = `${String(part.kind)}_${n}`;
    taken.add(id);
    twinIds.set(String(part.id), id);
    return [{ ...part, halves: half }, { ...part, id, halves: otherHalf(half), footprint: twinMark }];
  });
  return { parts: split, twinIds };
}
