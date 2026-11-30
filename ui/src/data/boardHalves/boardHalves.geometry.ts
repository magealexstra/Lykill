/**
 * boardHalves.geometry -- the PCB records of a half mirrored onto the other in a Save As to both halves: the controllers
 * and mounting holes of `geometry`, the extents of each body, the `peripherals`, and the welled block's stored height.
 *
 * A record has a half (`side`) and a place in that half's own frame, so its twin is the same record on the other half
 * with `x` negated (and the turns that negate under a mirror), the same njosn id (the mirrored half names the same
 * item) and, for a peripheral, the `L_` / `R_` twin of its id. The stored height is a half's solve in the half's BUILD
 * frame, which is the left's own for a right half (`sculptedShell.mirror.ts`), so a left half's record is its twin's
 * as it is, the parts' seats mirrored; a right half's is not, since a one-body file builds the half in its own frame.
 *
 * The public API is re-exported from `index.ts`.
 */

import { mirrorPlanSeat } from '../partSeatMirror';
import type { LykillPartPlanSeat } from '../../types/lykillBoard';
import { BoardHalvesError, isObj, listOf, objOf, onHalf, otherHalf, twinIdOf, type Half, type Obj } from './boardHalves.helpers';

const negated = (value: unknown): number => 0 - Number(value ?? 0);

/** `list` with the twin (`make`) of each record of `half` after it. */
const withTwins = (list: unknown, half: Half, make: (record: Obj) => Obj): unknown[] => [...listOf(list), ...onHalf(list, half).map(make)];

/** A hole of the PCB on the other half: its `x` negated, the njosn id and everything else as it is. */
const twinHole = (hole: Obj, to: Half): Obj => ({ ...hole, side: to, x: negated(hole.x) });

/** A controller bay on the other half: its `x` and its turn negated (the bay's rows turn with the mirror). */
const twinMcu = (mcu: Obj, to: Half): Obj => ({ ...mcu, side: to, x: negated(mcu.x), rotationDeg: negated(mcu.rotationDeg) });

/** A peripheral on the other half: its id twinned, its `x`, its turn and its tilt about Y negated (the tilt about X stays). */
function twinPeripheral(peripheral: Obj, half: Half, taken: Set<string>): Obj {
  const id = twinIdOf(String(peripheral.id), half, 'peripheral');
  if (taken.has(id)) throw new BoardHalvesError(`the peripheral ${id} already exists: the ${half} half's peripheral ${String(peripheral.id)} cannot be mirrored onto it`);
  taken.add(id);
  return {
    ...peripheral, id, side: otherHalf(half), x: negated(peripheral.x), rotationDeg: negated(peripheral.rotationDeg),
    ...(typeof peripheral.tiltYDeg === 'number' ? { tiltYDeg: 0 - peripheral.tiltYDeg } : {}),
  };
}

/**
 * The fields of the one-body file of `half` that hold PCB records, each with the other half's twin of every record of
 * `half`: `peripherals` and `geometry` (`mcus`, `mountingHoles`, and the other body's extents where the file gives
 * none). A field the file lacks stays absent. Throws `BoardHalvesError` for a peripheral whose id names no half.
 */
export function twinPcbRecords(board: Obj, half: Half): Obj {
  const to = otherHalf(half);
  const out: Obj = {};
  if (board.peripherals !== undefined) {
    const taken = new Set(listOf(board.peripherals).map((p) => String(objOf(p).id)));
    out.peripherals = withTwins(board.peripherals, half, (p) => twinPeripheral(p, half, taken));
  }
  if (isObj(board.geometry)) {
    const g = board.geometry;
    const dimensions = objOf(g.dimensions);
    out.geometry = {
      ...g,
      ...(g.mcus !== undefined ? { mcus: withTwins(g.mcus, half, (m) => twinMcu(m, to)) } : {}),
      ...(g.mountingHoles !== undefined ? { mountingHoles: withTwins(g.mountingHoles, half, (h) => twinHole(h, to)) } : {}),
      ...(dimensions[half] !== undefined && dimensions[to] === undefined ? { dimensions: { ...dimensions, [to]: dimensions[half] } } : {}),
    };
  }
  return out;
}

/** The part entry of a stored height as the twin half holds it: the same room against the other half's seat. */
function twinHeightPart(entry: Obj, id: string): Obj {
  return { ...entry, id, seat: mirrorPlanSeat(entry.seat as LykillPartPlanSeat) };
}

/**
 * `height` (the welled block's stored height) with the other half's record made from `half`'s, and the lines naming what
 * was not made. A left half's record is the right's: the build frame, the outline, the floor and the bosses as they are,
 * each part (`parts`, as the mirror leaves them, with `twinIds` the ids of the parts it split) on the other half under its
 * twin id with its seat mirrored; a part on the kept half alone has none. A right half's record makes none (see the file's
 * head), and a half that has its twin's already is left as it is.
 */
export function twinHeight(height: unknown, half: Half, parts: readonly Obj[], twinIds: ReadonlyMap<string, string>): { height: unknown; notMade: string[] } {
  const halves = objOf(objOf(height).halves);
  const to = otherHalf(half);
  if (!isObj(height) || halves[half] === undefined || halves[to] !== undefined) return { height, notMade: [] };
  if (half === 'right') {
    return { height, notMade: ['the left half\'s stored height was not made: the right half\'s was solved in a one-body file\'s own frame, not as the left\'s mirror, so it cannot be mirrored; the left half is solved when opened'] };
  }
  const byId = new Map(parts.map((part) => [String(part.id), part]));
  const entry = objOf(halves[half]);
  const twinParts = listOf(entry.parts).flatMap((part): Obj[] => {
    const held = objOf(part);
    const id = String(held.id);
    const twinId = twinIds.get(id) ?? (byId.get(id)?.halves === 'both' ? id : undefined);
    return twinId === undefined ? [] : [twinHeightPart(held, twinId)];
  });
  return { height: { ...height, halves: { ...halves, [to]: { ...entry, parts: twinParts } } }, notMade: [] };
}
