/**
 * boardHalves.rewrite -- the rewrite of a board into the halves a Save As chooses: one half kept from two bodies
 * (`keepHalf`), or both made from one half by mirroring it (`mirrorHalf`). `boardOfHalves` is the one entry.
 *
 * The public API is re-exported from `index.ts`.
 */

import type { BoardHalves } from '../../types/keyboardTypes.boardHalves';
import type { LykillPartSeat } from '../../types/lykillBoard';
import { mirrorPartSeat } from '../partSeatMirror';
import { caseOfOneBody, caseOfTwoBodies } from './boardHalves.caseEdits';
import { droppedByKeeping } from './boardHalves.dropped';
import { twinHeight, twinPcbRecords } from './boardHalves.geometry';
import { BoardHalvesError, isObj, listOf, objOf, otherHalf, pick, pickKeys, twinIdOf, type Half, type HasBodies, type Obj } from './boardHalves.helpers';
import { partsOnTwinMarks, twinMarkRecords } from './boardHalves.marks';
import { halvesOfBoard, halvesRefusalOf } from './boardHalves.offered';
import { partOnOneBody, partOnTwoBodies } from './boardHalves.parts';
import { mappedHand, reflectedMove, reflectedPlace, reflectedShape } from './boardHalves.poses';

/** `obj` with each field that holds an empty record left out. */
const withoutEmpty = (obj: Obj): Obj => Object.fromEntries(Object.entries(obj).filter(([, v]) => !(isObj(v) && Object.keys(v).length === 0)));

/**
 * One hand set of a two-body board as the one-body file of `half` holds it: the moves, neither places and Hand Pose
 * moves of the kept keys (`keep`), the kept half's cluster move, each kept part's welled seat as the one body reads it
 * (its own entry for the half, else `both`, mirrored into the right half's own frame), and the left half's stored
 * height (the right half's is a two-body build's, in the left's mirror frame, and the one-body file of the right half
 * builds in its own, so it is not kept; named by `droppedByKeeping`). `partHalves`: each part's halves.
 */
function setOnOneBody(set: Obj, half: Half, keep: ReadonlySet<string>, partHalves: ReadonlyMap<string, unknown>): Obj {
  const next: Obj = { ...set };
  if (set.adjustments !== undefined) next.adjustments = withoutEmpty({ ...objOf(set.adjustments), keyOverrides: pick(objOf(set.adjustments).keyOverrides, keep) });
  if (set.thumb !== undefined) next.thumb = { ...objOf(set.thumb), switches: pick(objOf(set.thumb).switches, keep), clusterBySide: pickKeys(objOf(set.thumb).clusterBySide, [half]) };
  if (set.neitherPlaces !== undefined) next.neitherPlaces = pick(set.neitherPlaces, keep);
  if (set.handPoseMoves !== undefined) next.handPoseMoves = pick(set.handPoseMoves, keep);
  if (set.partSeats !== undefined) {
    next.partSeats = Object.fromEntries(Object.entries(objOf(set.partSeats)).flatMap(([id, raw]): [string, Obj][] => {
      const halves = partHalves.get(id);
      if (halves !== 'both' && halves !== half) return [];
      const entries = objOf(raw);
      const seat = entries[half] ?? (entries.both === undefined ? undefined : half === 'right' ? mirrorPartSeat(entries.both as LykillPartSeat) : entries.both);
      // An empty entry (no seat under this hand) stays empty: the one body still takes no seat there.
      if (seat === undefined) return Object.keys(entries).length === 0 ? [[id, {}]] : [];
      return [[id, { both: seat }]];
    }));
  }
  delete next.height;
  if (isObj(set.height) && half === 'left' && objOf(set.height.halves).left !== undefined) next.height = { ...set.height, halves: pickKeys(set.height.halves, ['left']) };
  return withoutEmpty(next);
}

/**
 * A one-body set's part seats as the two-body board holds them: a right half's `both` seat mirrored into the left
 * half's frame (`partOnTwoBodies`), and each part the mirror split onto the other half (`twinIds`) given the same seat.
 */
function seatsOnTwoBodies(seats: Obj, half: Half, twinIds: ReadonlyMap<string, string>): Obj {
  const out: Obj = {};
  for (const [id, raw] of Object.entries(seats)) {
    const e = objOf(raw);
    out[id] = half === 'right' && e.both !== undefined ? { ...e, both: mirrorPartSeat(e.both as LykillPartSeat) } : e;
    const twin = twinIds.get(id);
    if (twin !== undefined) out[twin] = out[id];
  }
  return out;
}

/** Everything on `board` that stands on one half, reduced to `half`; `board` is a two-body board. */
function keepHalf(board: Obj, half: Half): Obj {
  const other = otherHalf(half);
  const switches = listOf(board.switches).filter((sw) => objOf(sw).side === half);
  if (switches.length === 0) throw new BoardHalvesError(`the board has no switch on the ${half} half: nothing is left to save`);
  const keep = new Set(switches.map((sw) => String(objOf(sw).id)));
  const next: Obj = { ...board, topology: { ...objOf(board.topology), isSplit: false, bodies: [half] }, switches };
  const bySide = (list: unknown): unknown[] => listOf(list).filter((r) => objOf(r).side !== other);
  for (const field of ['peripherals', 'marks', 'userMarks', 'padNames']) if (board[field] !== undefined) next[field] = bySide(board[field]);
  if (isObj(board.geometry)) {
    const g = board.geometry;
    next.geometry = {
      ...g,
      ...(g.mcus !== undefined ? { mcus: bySide(g.mcus) } : {}), ...(g.mountingHoles !== undefined ? { mountingHoles: bySide(g.mountingHoles) } : {}),
      ...Object.fromEntries(['contours', 'dimensions', 'footprintPlans'].filter((f) => g[f] !== undefined).map((f) => [f, pickKeys(g[f], [half])])),
    };
  }
  if (isObj(board.assets)) next.assets = Object.fromEntries(Object.entries(board.assets).filter(([key]) => key !== other));
  if (isObj(board.welled)) {
    const w = board.welled;
    next.welled = { ...w, seats: pick(w.seats, keep), ...(w.thumbShape !== undefined ? { thumbShape: pickKeys(w.thumbShape, [half]) } : {}) };
  }
  if (isObj(board.handSets)) {
    const partHalves = new Map(listOf(board.parts).map((p) => [String(objOf(p).id), objOf(p).halves]));
    next.handSets = Object.fromEntries(Object.entries(board.handSets).map(([id, set]) => [id, setOnOneBody(objOf(set), half, keep, partHalves)]));
  }
  if (isObj(board.assignment)) next.assignment = { ...board.assignment, hands: pickKeys(board.assignment.hands, [half]) };
  if (isObj(board.keymap)) {
    const km = board.keymap;
    next.keymap = {
      ...km,
      layers: listOf(km.layers).map((layer) => ({ ...objOf(layer), bindings: pick(objOf(layer).bindings, keep) })),
      ...(km.handAssigned !== undefined ? { handAssigned: listOf(km.handAssigned).filter((id) => keep.has(String(id))) } : {}),
    };
  }
  if (board.parts !== undefined) next.parts = listOf(board.parts).flatMap((p) => { const q = partOnOneBody(objOf(p), half); return q ? [q] : []; });
  if (isObj(board.case)) next.case = caseOfOneBody(board.case, half);
  return next;
}

/** A one-body board of `half` with the other half mirrored into it: two bodies; and the lines naming what the mirror did not make. */
function mirrorHalf(board: Obj, half: Half): { board: Obj; notCarried: string[] } {
  const to = otherHalf(half);
  const map = (id: string): string => twinIdOf(id, half);
  const mineSwitches = listOf(board.switches).map(objOf);
  const have = new Set(mineSwitches.map((sw) => String(sw.id)));
  const twins = mineSwitches.map((sw): Obj => {
    const id = map(String(sw.id));
    if (have.has(id)) throw new BoardHalvesError(`the key ${id} already exists: the ${half} half's key ${String(sw.id)} cannot be mirrored onto it`);
    return {
      ...sw, id, side: to, x: 0 - Number(sw.x), rotationDeg: 0 - Number(sw.rotationDeg),
      ...(typeof sw.tiltYDeg === 'number' ? { tiltYDeg: 0 - sw.tiltYDeg } : {}),
    };
  });
  const marks = twinMarkRecords(board, half);
  const notCarried: string[] = [];
  const next: Obj = { ...board, ...marks.fields, ...twinPcbRecords(board, half), topology: { ...objOf(board.topology), isSplit: true, bodies: ['left', 'right'] }, switches: [...mineSwitches, ...twins] };
  const withTwins = (rec: unknown, make: (v: unknown) => unknown): Obj => {
    const r = objOf(rec);
    return { ...r, ...Object.fromEntries(Object.entries(r).filter(([id]) => have.has(id)).map(([id, v]) => [map(id), make(v)])) };
  };
  if (isObj(board.welled)) {
    const w = board.welled;
    next.welled = {
      ...w,
      seats: withTwins(w.seats, reflectedPlace),
      ...(isObj(w.thumbShape) ? { thumbShape: { ...w.thumbShape, ...(w.thumbShape[half] !== undefined ? { [to]: reflectedShape(w.thumbShape[half], half) } : {}) } } : {}),
    };
  }
  if (isObj(board.assignment)) {
    const hands = objOf(board.assignment.hands);
    next.assignment = { ...board.assignment, hands: hands[half] === undefined ? hands : { ...hands, [to]: mappedHand(hands[half], map) } };
  }
  const split = partsOnTwinMarks(listOf(board.parts).map((p) => partOnTwoBodies(objOf(p), half)), half, marks.markIds);
  if (board.parts !== undefined) next.parts = split.parts;
  if (isObj(board.case)) next.case = caseOfTwoBodies(board.case, half);
  if (isObj(board.handSets)) {
    // Every hand set mirrored the same way: its moves twinned, its cluster move reflected onto the other half, its
    // parts' welled seats as the two-body file reads them, its stored height made for the other half.
    const sets: Obj = {};
    for (const [id, raw] of Object.entries(board.handSets)) {
      const set = objOf(raw);
      const thumb = objOf(set.thumb);
      const cluster = objOf(thumb.clusterBySide);
      const adjustments = objOf(set.adjustments);
      const mirrored: Obj = {
        ...set,
        ...(set.adjustments !== undefined ? { adjustments: { ...adjustments, ...(adjustments.keyOverrides !== undefined ? { keyOverrides: withTwins(adjustments.keyOverrides, reflectedMove) } : {}) } } : {}),
        ...(set.thumb !== undefined ? {
          thumb: {
            ...thumb, switches: withTwins(thumb.switches, reflectedMove),
            clusterBySide: cluster[half] === undefined ? cluster : { ...cluster, [to]: reflectedMove(cluster[half]) },
          },
        } : {}),
        ...(set.handPoseMoves !== undefined ? { handPoseMoves: withTwins(set.handPoseMoves, reflectedMove) } : {}),
        ...(set.partSeats !== undefined ? { partSeats: seatsOnTwoBodies(objOf(set.partSeats), half, split.twinIds) } : {}),
      };
      if (set.height !== undefined) {
        const stored = twinHeight(set.height, half, split.parts, split.twinIds);
        mirrored.height = stored.height;
        notCarried.push(...stored.notMade.map((line) => `the ${id} hand's set: ${line}`));
      }
      sets[id] = mirrored;
    }
    next.handSets = sets;
  }
  return { board: next, notCarried };
}

/** The board file `board` as far as `halvesRefusalOf` reads it. */
const hasOf = (board: Obj): HasBodies => ({
  topology: { bodies: listOf(objOf(board.topology).bodies).map(String) },
  ...(typeof board.sourceFormat === 'string' ? { sourceFormat: board.sourceFormat } : {}),
  assets: objOf(board.assets),
});

/**
 * `board` (a composed board file) written in the halves `halves`, and the lines naming what the rewrite left out of it
 * (`notCarried`: what a kept half dropped of the other half's, what a mirror did not make); see the file's head. `board`
 * itself, with no lines, when it has the halves already; throws `BoardHalvesError` naming why it cannot.
 */
export function boardOfHalves(board: Obj, halves: BoardHalves): { board: Obj; notCarried: string[] } {
  const has = hasOf(board);
  if (halves === halvesOfBoard(has)) return { board, notCarried: [] };
  const refusal = halvesRefusalOf(has, halves);
  if (refusal !== null) throw new BoardHalvesError(`the board is [${(has.topology?.bodies ?? []).join(', ')}]: it cannot be saved as ${halves === 'both' ? 'both halves' : `the ${halves} half`}: ${refusal}`);
  if (halves === 'both') return mirrorHalf(board, halvesOfBoard(has) as Half);
  return { board: keepHalf(board, halves), notCarried: droppedByKeeping(board, halves) };
}
