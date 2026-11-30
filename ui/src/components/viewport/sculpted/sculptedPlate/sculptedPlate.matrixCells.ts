/**
 * sculptedPlate.matrixCells.ts -- each finger key's place in its hand's matrix, from the hand as it is posed (the
 * engine's unit is the socket; the plate's columns are the pose's finger columns, never the matrix `col` / `row`,
 * which stay the flat engine's matrix).
 *
 * A hand's nodes take a `matrixCell` here where the hand is posed (`poseAssignedHand`, and a stored pose's
 * `withStoredPoseMatrixCells`), on every board with an assignment. The hand's finger keys are the ones its pose
 * counted a row for (`rowFromDatum`): every finger key the file gives the hand, the ones the user deleted too, and
 * the keys added in the app, each as posed. The rows are the file's, so a deleted key's row stays empty and the keys
 * left keep the rows they have on the whole board. The caller drops the deleted keys' nodes after.
 *   - the hand: the one posed; the column: the finger column the pose resolved for the node (`anatomicalCol`, from
 *     the board's assignment);
 *   - the row of a column that holds its home key (the key the assignment names, on the board or deleted): counted
 *     from that key, row 0, as the pose counts rows (`fingerRowsFromHome`: +1 per key nearer the palm, -1 per key
 *     beyond it): the column's keys in order from the top, read along the column's own axis as the pose placed it
 *     (each key's position along the home key's local +y, the home key's whole quarter turns taken out);
 *   - the row of a column with no home key among its keys (a column made only of keys added in the app, one the
 *     assignment names no home key for): the
 *     pose's own count, from the home datum the pose gives the column (`rowFromDatum`). No key stands in for the home
 *     key: a column whose home key stands in another column keeps row 0 for that key's place, empty; in the others
 *     row 0 is empty where no key of the column sits at or below the datum.
 * A key's id is a name and is never read for its row: a key added in the app is counted in its column's order as
 * every other key is.
 * A thumb takes none (the thumb rule reads `isThumb`), and neither does a key in no column (a "neither" key: an
 * encoder, a key added in the app with no finger): the plate builds it as a lone piece (`sculptedPlate.map.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { KeyNode } from '@/types/keyboardTypes';
import type { LykillHand } from '@/types/lykillBoard';
import {
  extendedColumnN, extendedFingerOf, type AnatomicalColumnType, type HomeColumnCode,
} from '@/types/keyboardTypes.anatomicalColumn';

const HOME_ORDER = { pi: 0, ri: 1, mi: 2, po: 3 } as const;

/** A column's place across the hand, outermost first: extended pinkies below 0, the pointer's extensions above 3. */
export function fingerOrderOf(column: AnatomicalColumnType): number {
  const finger = extendedFingerOf(column);
  if (finger) return finger === 'pinky' ? -extendedColumnN(column) : 3 + extendedColumnN(column);
  return HOME_ORDER[column as HomeColumnCode];
}

const QUARTER_TURN = Math.PI / 2;

/**
 * The column's up through the node, in the half's frame: the node's local +y with its whole quarter turns about its own
 * normal taken out (KeyNode rotations are THREE Euler `'XYZ'`, the turn about the normal the innermost). A key spun by 90
 * or 180 still presents square faces to its column, so it ranks the column's rows as a key at 0 does.
 */
const axisOf = (n: KeyNode): THREE.Vector3 => {
  const [x, y, z] = n.rotation;
  return new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(x, y, z - QUARTER_TURN * Math.round(z / QUARTER_TURN), 'XYZ'));
};

/**
 * `nodes` with the `matrixCell` of every finger key of `hand` (see the file's head). `homeKeyOf` is each of the hand's
 * columns' home key, by column; `rowFromDatum` every finger key of the hand with its row from its column's home datum,
 * as the pose counts it. A node the map does not hold (a thumb, a "neither" key, another hand's key) is left as it is.
 */
export function withMatrixCells(
  nodes: KeyNode[], hand: LykillHand, homeKeyOf: ReadonlyMap<string, string>, rowFromDatum: ReadonlyMap<string, number>,
): KeyNode[] {
  const columns = new Map<AnatomicalColumnType, { key: KeyNode; datumRow: number }[]>();
  for (const key of nodes) {
    const column = key.anatomicalCol;
    const datumRow = rowFromDatum.get(key.keyId);
    if (column === undefined || datumRow === undefined) continue;
    if (!columns.has(column)) columns.set(column, []);
    columns.get(column)!.push({ key, datumRow });
  }
  const cell = new Map<string, NonNullable<KeyNode['matrixCell']>>();
  for (const [column, members] of columns) {
    const home = members.find((m) => m.key.keyId === homeKeyOf.get(column))?.key;
    if (!home) {
      for (const m of members) cell.set(m.key.keyId, { hand, column, rowFromHome: m.datumRow });
      continue;
    }
    const axis = axisOf(home);
    const along = (k: KeyNode): number => axis.x * k.position[0] + axis.y * k.position[1] + axis.z * k.position[2];
    const keys = members.map((m) => m.key).sort((a, b) => along(b) - along(a));
    const homeRank = keys.indexOf(home);
    keys.forEach((k, rank) => cell.set(k.keyId, { hand, column, rowFromHome: rank - homeRank }));
  }
  return nodes.map((n) => {
    const c = cell.get(n.keyId);
    return c ? { ...n, matrixCell: c } : n;
  });
}
