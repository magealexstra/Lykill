/**
 * THE TABLE of a board: every key's cell, read from the assignment and where the keys stand, and the key's NAME from
 * it (`keyboardStore.offPcbSwitches.keyName.ts`); the cell an add makes and the switch that stands in it, and the
 * assignment entry the cell writes.
 *
 * THE READ (`cellsOf`, `keyNamesOf`; one hand's cells `keyboardStore.offPcbSwitches.cellRead.ts`), over every switch of a board, the deleted ones too, so a delete never renumbers
 * a cell, and the keys added in the app as every other key. Nothing is read from an id.
 * - A FINGER key: its column is the one the assignment lists it in; its row is counted by order within the column
 *   from the column's home key, `0` the home key, `+1` the next key up (away from the user), `-1` the next down
 *   (`fingerRowsFromHome`, the pose's own count). A column with no home key among its keys counts from the home row of
 *   the nearest column in the chain that has one (`homelessRows`): the key at that row is row 0, and with none there
 *   row 0 is empty and the nearest key on each side of it stands its own distance from it, in rows.
 * - A THUMB key: in its hand's primary thumb's frame (its inboard and its up, the up away from the user), or on a hand
 *   whose rows hold a RING, about the ring's centre (`boardWellPose.thumbRing.ts`, the one detector of ring or rows:
 *   rows by their distance from the centre, the outermost nearest the user, and keys along the ring). The rows the
 *   assignment lists are ordered by where they stand, the mean of their keys along the up (on a ring, toward the
 *   centre), never by the order stored; the primary's row is `0`, a row further from the user `+1`. The primary's row
 *   counts its keys by order along the inboard (along the ring) from the primary, `0`, inboard `+1`, `+2`, outboard
 *   `-1`, `-2`. Every other row counts on the primary row's
 *   positions (`linedUpKeys`): a key standing on a primary-row key's line across the rows takes that key's position (the
 *   key above `R_pri_+2` is `R_pri+1_+2`; on a ring, the nearest key's radial line within half the ring's step), a key
 *   on no such line counts by order from the nearest one that is, and a row
 *   with none counts from the primary's place (the key there `0`, inboard `+1`, outboard `-1`). A hand with no primary
 *   thumb has no thumb cells: its thumb keys are named nowhere.
 * - A key in `neither` is in no cell; its name is its place in `neither` (`neitherNames`). A key in no group has no
 *   name and keeps its id.
 * The read is the one source of a key's name: Assign shows it, an add names its new key by it, and the conversion of
 * the board files maps the old ids to it.
 *
 * AN ADD IS ONE CELL FROM ITS PARENT along the grid (`planCellAdd`): above or below, the next row of its column (of
 * its thumb rows); beside, the next column of the chain on that side, inboard toward the pointer (the next key along
 * its thumb row), a column beyond the last one created there at the parent's row. A thumb add goes beside, above or
 * below, never diagonally. A finger cell its column cannot reach IN ORDER (past the column's next row up or down, row 0 the
 * home cell always counted) is that next row (`inOrder`): beside `R_xpo_+2` into an `xpo1` holding row 0 alone is
 * `R_xpo1_+1`, at its place, so a key's name never disagrees with where it stands. Only a column that holds a key fills
 * down so: into a column with no key (a new one) the new key takes its parent's row, beside it (`R_xpo1_+2` into an
 * empty `xpo2` is `R_xpo2_+2`). THE CELL ALONE DECIDES the add:
 * - a switch stands in it: the add is refused, "<id> stands there";
 * - it is the cell of a switch of the file the user deleted (the read counts it there, `withDeletedKeys`): that switch
 *   comes back, its own id and place;
 * - otherwise a new switch with the cell's finger column, one unit at the parent's turn. A finger cell stands along
 *   its column from the column's key nearest it in rows; a cell of a column with no key beside the parent along its
 *   column's row. The column's line is read from its keys, never from a key's own turn (`columnTurnDeg`). A thumb
 *   cell stands one step from the parent in the table's frame, the primary thumb's, the frame its cells are read in.
 *   Each step is half of each key's size along it, so a 1u key stands one pitch from a 1u key and 1.125 pitches from
 *   a 1.25u key. On a ring a thumb cell beside stands along the ring, by the ring's own angle (a key alone in its row:
 *   the angle its cap clears the new one at, by the cap gap), turned with it; above or below, on the next ring in or out along the parent's line
 *   from the centre (`newRingSwitchIn`). Its NAME is the read's, over the board with the new key in its cell, so an add and Assign never
 *   disagree; a name another key already holds as its id refuses the add, the reason naming both (renaming a key is
 *   Assign's).
 * A THUMB ADD NEVER GROWS TOWARD THE FINGER TABLE, the box round the footprints of its hand's finger keys
 * (`towardFingerTable`): a new thumb cell whose centre stands in the box, or whose line from a parent outside the box
 * runs into it, is refused, the reason saying which. A finger add has no such rule. Where the new key lands in the well
 * is the pose's (`boardWellPose.thumbShape.ts`).
 * Nothing posed is measured: what the new switch strikes once added is the collisions bar's to name. A parent in no
 * cell makes no cell add (`noCellAdd`): a key in its hand's `neither` group adds another `neither` key one key from it
 * in the board's frame, never toward the hand's table (`keyboardStore.offPcbSwitches.neither.ts`), named the next
 * `neither` name of its hand (`nextNeitherName`); a thumb key of a hand with no primary thumb, or a key in no group,
 * makes none, the reason naming why.
 *
 * THE ASSIGNMENT ENTRY IS THE CELL'S (`cellAssignment`): a finger key joins its column, as the column's home key when
 * its row is 0; a thumb key joins the stored row its cell row names, in key order, or a new row on the side of the
 * cluster its cell row lies; a switch of the file brought back is its file's primary thumb again where the hand has
 * none; a new `neither` key joins its hand's `neither` group.
 *
 * Pure but for the places an add records on its grid (`AddGrid.place`). Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillAssignment, LykillBoard, LykillHand, LykillHandAssignment, LykillSwitch } from '@/types/lykillBoard';
import type { AnatomicalColumnType } from '@/types/keyboardTypes.anatomicalColumn';
import type { PitchMm } from '@/data/keyPitch.footprints';
import { MIN_CAP_GAP_MM, switchPitchMm } from '@/data/keyPitch';
import { defaultKeycapProfileOf, nativeSwitchOf } from '@/data/boardSwitchStandard';
import { deletedSwitchesOf } from '@/types/lykillBoard.deleted';
import { chainOrder } from '@/components/viewport/fingerColumnKinematics/fingerColumnKinematics.columnIdentity';
import {
  ASSIGN_HANDS, applyAdd, isKeyAssigned, normalizeHand, type AssignAddGroup, type AssignWork,
} from '@/components/studio/edit/EditAssign.work';
import { nameOfCell, neitherNames, nextNeitherName, type GridCell, type ThumbCell } from './keyboardStore.offPcbSwitches.keyName';
import {
  boxRoundOf, neitherDirectionRefusal, neitherHandOf, neitherSeatOf, tableBoxOf,
} from './keyboardStore.offPcbSwitches.neither';
import {
  columnBeside, halfSizesStep, seatInFrame, seatedPoseOf, unitsAlong,
} from './keyboardStore.offPcbSwitches.placement';
import {
  capClearAngleRad, turnedOnRing, type ThumbRing, type ThumbTableFrame,
} from '@/components/viewport/boardWellPose/boardWellPose.thumbRing';
import { KEYCAP_FOOTPRINT_MM } from '@/data/keyPitch.footprints';
import { fingerCells, thumbCells, thumbFrameOf } from './keyboardStore.offPcbSwitches.cellRead';

/** Where a new switch an add made goes: a cell of the table, or its hand's `neither` group. */
type AddPlace = GridCell | { kind: 'neither'; hand: LykillHand };

/** A finger key's cell. */
type FingerGridCell = Extract<GridCell, { kind: 'finger' }>;

/** A board's table as an add reads it: the cell of each switch, and what an add records of the places it makes. */
export interface AddGrid {
  /** The cell of a switch by its id (see the file's head); undefined: the switch is in no cell. */
  cellOf(id: string): GridCell | undefined;
  /** The primary thumb of each hand of the assignment the grid reads. */
  primaryThumbs: ReadonlySet<string>;
  /** The switches the grid was read over and the assignment it read, at the board's pitch. */
  readonly switches: readonly LykillSwitch[];
  readonly assignment: LykillAssignment | undefined;
  readonly pitch: PitchMm;
  /** The 1u footprint of the cap `sw` wears, mm (a ring's step clears it). */
  capOf(sw: LykillSwitch): PitchMm;
  /** The new switches this grid's adds made, in order, each with its place. */
  readonly placed: ReadonlyArray<{ sw: LykillSwitch; place: AddPlace }>;
  /** Records a new switch an add made in `place`, so the next add and the commit's entry read it there. */
  place(sw: LykillSwitch, place: AddPlace): void;
  /** Whether `id` is a new switch this grid's adds put in a hand's `neither` group. */
  isNeitherAdd(id: string): boolean;
}

/** The cells of every switch of `switches` by `assignment` at `pitch` (see the file's head). */
function cellsOf(
  switches: readonly LykillSwitch[], assignment: LykillAssignment | undefined, pitch: PitchMm,
): Map<string, GridCell> {
  const cells = new Map<string, GridCell>();
  const switchOf = new Map(switches.map((sw) => [sw.id, sw]));
  for (const hand of ASSIGN_HANDS) {
    const h = assignment?.hands[hand];
    if (!h) continue;
    fingerCells(hand, h, switchOf, pitch, cells);
    thumbCells(hand, h, switchOf, pitch, cells);
  }
  return cells;
}

/** Every switch of `board` with its deleted ones (`deletedSwitchesOf`), and the board's pitch. */
const tableOf = (board: LykillBoard): { switches: LykillSwitch[]; pitch: PitchMm } => ({
  switches: [...board.switches, ...deletedSwitchesOf(board)],
  pitch: switchPitchMm(nativeSwitchOf(board)),
});

/**
 * The grid an add reads (see the file's head): `switches` every switch of the board, the file's (the deleted ones
 * too) and the ones added in the app, by `assignment` (the one the board shows), at `pitch`, each key wearing the cap
 * `capOf` gives.
 */
function addGridOf(
  switches: readonly LykillSwitch[], assignment: LykillAssignment | undefined, pitch: PitchMm,
  capOf: (sw: LykillSwitch) => PitchMm,
): AddGrid {
  const cells = cellsOf(switches, assignment, pitch);
  const placed: Array<{ sw: LykillSwitch; place: AddPlace }> = [];
  const primaryThumbs = new Set(ASSIGN_HANDS.flatMap((hand) => assignment?.hands[hand]?.primaryThumb ?? []));
  return {
    cellOf: (id) => cells.get(id),
    primaryThumbs, switches, assignment, pitch, placed, capOf,
    place: (sw, place) => {
      placed.push({ sw, place });
      if (place.kind !== 'neither') cells.set(sw.id, place);
    },
    isNeitherAdd: (id) => placed.some((p) => p.sw.id === id && p.place.kind === 'neither'),
  };
}

/** The cell of every key of `board` in a cell, its deleted ones too, by `assignment` (see the file's head). */
export function keyCellsOf(board: LykillBoard, assignment: LykillAssignment | undefined): Map<string, GridCell> {
  const { switches, pitch } = tableOf(board);
  return cellsOf(switches, assignment, pitch);
}

/**
 * THE NAMES of a board's keys (see the file's head), by id: every switch of `board`, its deleted ones too, by
 * `assignment`. A finger or thumb key by its cell, a `neither` key by its place there, a key in no group not at all
 * (it keeps its id).
 */
export function keyNamesOf(board: LykillBoard, assignment: LykillAssignment | undefined): Map<string, string> {
  const { switches } = tableOf(board);
  const names = new Map<string, string>();
  for (const [id, cell] of keyCellsOf(board, assignment)) names.set(id, nameOfCell(cell));
  const ids = switches.map((sw) => sw.id);
  for (const hand of ASSIGN_HANDS) {
    const neither = assignment?.hands[hand]?.neither ?? [];
    for (const [id, name] of neitherNames(hand, neither.filter((k) => ids.includes(k)), ids)) names.set(id, name);
  }
  return names;
}

/**
 * `assignment` with each key of the file the user deleted (`deletedIds`) that it holds in no group read where the file's
 * assignment (`file`) puts it. A delete takes a key out of its group; the grid still counts it in its cell, so a delete
 * never renumbers a cell and the add onto that cell brings the key back.
 * - A finger key: in the column the file lists it in, and as that column's home key where the file names it so and
 *   `assignment` names none.
 * - A thumb key: in the row that holds a key of the file's row it stood in, or, where none does (the delete closed the
 *   row), in a row of its own; and as the hand's primary thumb where the file names it so and `assignment` names none.
 */
function withDeletedKeys(
  assignment: LykillAssignment | undefined, file: LykillAssignment | undefined, deletedIds: readonly string[],
): LykillAssignment | undefined {
  if (!assignment || !file || deletedIds.length === 0) return assignment;
  const held = (id: string) => ASSIGN_HANDS.some((hand) => {
    const h = assignment.hands[hand];
    return h !== undefined && (Object.values(h.columns).some((ids) => ids?.includes(id)) || h.thumbs.includes(id) || h.neither.includes(id));
  });
  const backOf = (ids: readonly string[]) => ids.filter((id) => deletedIds.includes(id) && !held(id));
  const hands = { ...assignment.hands };
  for (const hand of ASSIGN_HANDS) {
    const fileHand = file.hands[hand];
    for (const [column, ids] of Object.entries(fileHand?.columns ?? {}) as Array<[AnatomicalColumnType, string[]]>) {
      const h = hands[hand];
      const back = backOf(ids);
      if (!h || back.length === 0) continue;
      const home = fileHand?.homeKeys[column];
      hands[hand] = {
        ...h,
        columns: { ...h.columns, [column]: [...(h.columns[column] ?? []), ...back] },
        homeKeys: home !== undefined && back.includes(home) && h.homeKeys[column] === undefined ? { ...h.homeKeys, [column]: home } : h.homeKeys,
      };
    }
    for (const fileRow of fileHand?.thumbRows ?? []) {
      const h = hands[hand];
      const back = backOf(fileRow);
      if (!h || back.length === 0) continue;
      const joined = h.thumbRows.findIndex((row) => row.some((id) => fileRow.includes(id)));
      const primary = fileHand?.primaryThumb;
      hands[hand] = {
        ...h,
        thumbRows: joined >= 0 ? h.thumbRows.map((row, i) => (i === joined ? [...row, ...back] : row)) : [...h.thumbRows, back],
        thumbs: [...h.thumbs, ...back],
        ...(primary !== undefined && back.includes(primary) && h.primaryThumb === undefined ? { primaryThumb: primary } : {}),
      };
    }
  }
  return { ...assignment, hands };
}

/** The grid of a loaded board (`board`, its file as loaded, every switch it gives) with the switches `added` in the
 * app, by `assignment`, the file's keys the user deleted (`deletedIds`) read in their cells (`withDeletedKeys`). A key
 * wears its own cap, else the board's, else its switch family's. */
export function boardGridOf(
  board: LykillBoard, added: readonly LykillSwitch[], assignment: LykillAssignment | undefined, deletedIds: readonly string[],
): AddGrid {
  const { switches, pitch } = tableOf(board);
  const own = new Set(switches.map((sw) => sw.id));
  const capOf = (sw: LykillSwitch) =>
    KEYCAP_FOOTPRINT_MM[sw.keycapProfile ?? board.keycapProfile ?? defaultKeycapProfileOf(nativeSwitchOf(board))];
  return addGridOf(
    [...switches, ...added.filter((sw) => !own.has(sw.id))], withDeletedKeys(assignment, board.assignment, deletedIds), pitch, capOf,
  );
}

const sameCell = (a: GridCell | undefined, b: GridCell): boolean => a !== undefined && nameOfCell(a) === nameOfCell(b);

/** The cell one step (`sdx`, `sdy`) from `from`, a parent's cell; undefined where the chain has no column there. */
function cellBeside(from: GridCell, sdx: number, sdy: number): GridCell | undefined {
  if (from.kind === 'thumb') return { ...from, row: from.row + sdy, key: from.key + sdx };
  const column = columnBeside(from.column, sdx);
  return column === undefined ? undefined : { ...from, column, row: from.row + sdy };
}

/** What a switch made beside its parent carries from it: the body, the thumb group, one unit wide. */
function madeFrom(parent: LykillSwitch, id: string, isThumb: boolean): Pick<LykillSwitch, 'id' | 'side' | 'isThumb' | 'thumbGroupId' | 'thumbGroupModular' | 'unitWidth'> {
  return { id, side: parent.side, isThumb, thumbGroupId: isThumb ? parent.thumbGroupId ?? null : null, thumbGroupModular: false, unitWidth: 1 };
}

/**
 * The turn, degrees about board Z, of `cell`'s finger column among `standing` (see the file's head): the line from its
 * key of the lowest row to its key of the highest; a column with keys in fewer than two rows reads the nearest column
 * of its hand and body in the chain that has such a line (of two as near, the one nearer the pointer column, then the
 * inboard one); a hand with none is square to the board (0). A key's own turn moves no cell.
 */
function columnTurnDeg(grid: AddGrid, cell: FingerGridCell, standing: readonly LykillSwitch[]): number {
  const lineOf = (column: AnatomicalColumnType): number | undefined => {
    const keys = columnCellsOf(grid, { ...cell, column }, standing);
    if (keys.length < 2) return undefined;
    const low = keys.reduce((a, b) => (b.row < a.row ? b : a));
    const high = keys.reduce((a, b) => (b.row > a.row ? b : a));
    if (low.row === high.row) return undefined;
    return (Math.atan2(-(high.sw.x - low.sw.x), high.sw.y - low.sw.y) * 180) / Math.PI;
  };
  const orderOf = (column: AnatomicalColumnType): number => chainOrder(column) ?? 0;
  const own = orderOf(cell.column);
  const columns = new Set([cell.column, ...standing.flatMap((sw) => {
    const c = grid.cellOf(sw.id);
    return c?.kind === 'finger' && c.hand === cell.hand && c.side === cell.side ? [c.column] : [];
  })]);
  const byNearness = [...columns].sort((a, b) => Math.abs(orderOf(a) - own) - Math.abs(orderOf(b) - own)
    || Math.abs(orderOf(a)) - Math.abs(orderOf(b)) || orderOf(b) - orderOf(a));
  for (const column of byNearness) {
    const turn = lineOf(column);
    if (turn !== undefined) return turn;
  }
  return 0;
}

/** The size of a new switch: one unit, at its parent's turn. */
const newKeyOf = (parent: LykillSwitch): Pick<LykillSwitch, 'rotationDeg' | 'unitWidth'> => ({ rotationDeg: parent.rotationDeg, unitWidth: 1 });

/**
 * The pitches from `from` to a new key `rows` rows along a frame turned `turnDeg` (`'along'`) or one column across it
 * (`'across'`, `rows` the side, +1 inboard): the first step is half of each key's size along that axis
 * (`halfSizesStep`), each row past it one pitch, a cell between two keys holding a key of one unit.
 */
function stepsFrom(
  from: LykillSwitch, made: Pick<LykillSwitch, 'rotationDeg' | 'unitWidth'>, turnDeg: number, axis: 'across' | 'along', rows: number,
): number {
  if (rows === 0) return 0;
  return Math.sign(rows) * (halfSizesStep(unitsAlong(from, turnDeg, axis), unitsAlong(made, turnDeg, axis)) + Math.abs(rows) - 1);
}

/** The key a new finger switch is seated beside where its column holds no key, and that key's cell. */
interface Seat {
  sw: LykillSwitch;
  cell: FingerGridCell;
}

/**
 * The new switch of an empty thumb cell (see the file's head), its id `id`, one step (`sdx`, `sdy`) from `parent` in
 * the table's frame, the frame its cells are read in (turned `tableTurnDeg`, the hand's primary thumb's), so a new key
 * above or below a key lines up with it and a key's own turn moves no cell; half of each key's size along the step
 * (`stepsFrom`), at the parent's turn.
 */
function newThumbSwitchIn(
  id: string, parent: LykillSwitch, sdx: number, sdy: number, tableTurnDeg: number, pitch: PitchMm,
): LykillSwitch {
  const made = newKeyOf(parent);
  const turn = tableTurnDeg;
  const at = seatInFrame(parent, turn, stepsFrom(parent, made, turn, 'across', sdx), stepsFrom(parent, made, turn, 'along', sdy), pitch);
  return { ...madeFrom(parent, id, true), ...seatedPoseOf(parent, at), col: Math.max(0, parent.col + sdx), row: Math.max(0, parent.row - sdy) };
}

/** A ring hand's table as an add reads it: its frame, its ring, and the thumb row `from` (the parent's cell) is in. */
interface RingAdd {
  frame: ThumbTableFrame;
  ring: ThumbRing;
  from: ThumbCell;
}

/**
 * The ring `from`'s hand's thumb table is read about (`thumbTableFrame`), over the grid's switches and its earlier adds
 * as the read counts them, `primary` the hand's primary thumb; undefined for a hand whose rows are rows.
 */
function ringOfHand(grid: AddGrid, from: ThumbCell, primary: LykillSwitch): RingAdd | undefined {
  const h = grid.assignment?.hands[from.hand];
  const switchOf = new Map([...grid.switches, ...grid.placed.map((p) => p.sw)].map((sw) => [sw.id, sw]));
  const rows = (h?.thumbRows ?? []).map((row) => row.flatMap((id) => switchOf.get(id) ?? [])).filter((row) => row.length > 0);
  const frame = thumbFrameOf(rows, switchOf.get(primary.id) ?? primary, from.hand, grid.pitch);
  return frame.ring && { frame, ring: frame.ring, from };
}

/** An angle, radians, taken within half a turn either way. */
const withinHalfTurn = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * The new switch of an empty thumb cell of a ring hand (see the file's head), its id `id`, one step (`sdx`, `sdy`)
 * from `parent`; `standing` the switches present and deleted.
 * - Beside: along the ring, about its centre by the ring's own angle, the angle from `parent` to the key beside it in
 *   its row (the one behind it, else the one ahead), its turn turned with it, so a key facing the centre still faces
 *   it. A key alone in its row steps by the angle at which its cap and the new one clear by the cap gap
 *   (`MIN_CAP_GAP_MM`) at its radius (`capClearAngleRad`), by the cap's size along the ring and across it; a ring no
 *   wider than half a cap takes no key beside, and says so.
 * - Above or below: the next ring in or out, along `parent`'s line from the centre, half of each key's size along it
 *   (`stepsFrom`), at the parent's turn. A ring in that would stand no further from the centre than half a cap (the
 *   key would cover the centre, or pass it) is none, and says so.
 */
function newRingSwitchIn(
  id: string, parent: LykillSwitch, sdx: number, sdy: number, { frame, ring, from }: RingAdd,
  standing: readonly LykillSwitch[], grid: AddGrid, pitch: PitchMm,
): LykillSwitch | { reason: string } {
  const [cx, cy] = ring.centre;
  const angleOf = (sw: Pick<LykillSwitch, 'x' | 'y'>) => Math.atan2(sw.y - cy, sw.x - cx);
  const base = { ...madeFrom(parent, id, true), col: Math.max(0, parent.col + sdx), row: Math.max(0, parent.row - sdy) };
  const radialDeg = (angleOf(parent) * 180) / Math.PI;
  const radius = Math.hypot(parent.x - cx, parent.y - cy);
  // The cap's size along the ring and across it: its width along where the key's own x runs along the ring.
  const cap = grid.capOf(parent);
  const square = ((((parent.rotationDeg - radialDeg - 90) % 180) + 180) % 180);
  const [capMm, capAcrossMm] = square <= 45 || square >= 135 ? [cap.x, cap.y] : [cap.y, cap.x];
  if (sdy !== 0) {
    // The frame whose up is the parent's line out from the centre: the next ring in is down it.
    const turn = radialDeg - 90;
    const at = seatInFrame(parent, turn, 0, -sdy * stepsFrom(parent, newKeyOf(parent), turn, 'along', 1), pitch);
    const out = ((at[0] - cx) * (parent.x - cx) + (at[1] - cy) * (parent.y - cy)) / radius;
    if (out <= capMm / 2) {
      return { reason: `no ring fits inside ${parent.id}: it stands ${radius.toFixed(1)} mm from its ring's centre, and a key one step in would cover the centre` };
    }
    return { ...base, ...seatedPoseOf(parent, at) };
  }
  const row = standing.filter((sw) => {
    const c = grid.cellOf(sw.id);
    return c?.kind === 'thumb' && c.hand === from.hand && c.side === from.side && c.row === from.row;
  }).sort((a, b) => frame.along(a) - frame.along(b));
  const at = row.findIndex((sw) => sw.id === parent.id);
  const beside = at < 0 ? undefined : row[at - sdx] ?? row[at + sdx];
  let angle: number | undefined;
  if (beside) {
    angle = Math.abs(withinHalfTurn(angleOf(beside) - angleOf(parent)));
  } else {
    angle = capClearAngleRad(radius, capMm, capAcrossMm, MIN_CAP_GAP_MM);
    if (angle === undefined) {
      return { reason: `${parent.id} stands ${radius.toFixed(1)} mm from its ring's centre, within half a cap: no key fits beside it on the ring` };
    }
  }
  // Counter-clockwise is inboard along the ring where it carries the key's place along its row up.
  const ccwInboard = frame.along(turnedOnRing(ring, parent, 0, 1e-3)) > frame.along(parent);
  const turned = turnedOnRing(ring, parent, parent.rotationDeg, (ccwInboard === sdx > 0 ? 1 : -1) * angle);
  const turnDeg = (withinHalfTurn((turned.rotationDeg * Math.PI) / 180) * 180) / Math.PI;
  return { ...base, ...seatedPoseOf(parent, [turned.x, turned.y, parent.z]), rotationDeg: Number(turnDeg.toFixed(3)) };
}

/**
 * The new switch of an empty finger cell (see the file's head), its id `id`, made by an add from `parent` (it keeps
 * the parent's turn); `standing` are the switches present and deleted.
 * - A column that holds keys: along that column (`columnTurnDeg`) from its key nearest in rows.
 * - A column with no key: beside the seat key (`seatParentOf`) along its column's row, square to that column's line
 *   (`sdx` the side), and up or down that line by the rows between them.
 * Each step is half of each key's size along its axis (`stepsFrom`).
 */
function newFingerSwitchIn(
  grid: AddGrid, cell: FingerGridCell, id: string, parent: LykillSwitch, seat: Seat, sdx: number,
  standing: readonly LykillSwitch[], pitch: PitchMm,
): LykillSwitch {
  const made = newKeyOf(parent);
  const ref = columnCellsOf(grid, cell, standing).reduce<{ sw: LykillSwitch; row: number } | undefined>(
    (best, c) => (!best || Math.abs(c.row - cell.row) < Math.abs(best.row - cell.row) ? c : best), undefined,
  );
  if (!ref) {
    const turn = columnTurnDeg(grid, seat.cell, standing);
    const rows = cell.row - seat.cell.row;
    const at = seatInFrame(seat.sw, turn, stepsFrom(seat.sw, made, turn, 'across', sdx), stepsFrom(seat.sw, made, turn, 'along', rows), pitch);
    return { ...madeFrom(parent, id, false), ...seatedPoseOf(parent, at), col: seat.sw.col + sdx, row: seat.sw.row - rows, anatomicalCol: cell.column };
  }
  // Rows count up, so a cell above its reference is `steps` rows up its column.
  const steps = cell.row - ref.row;
  const turn = columnTurnDeg(grid, cell, standing);
  const at = seatInFrame(ref.sw, turn, 0, stepsFrom(ref.sw, made, turn, 'along', steps), pitch);
  return { ...madeFrom(parent, id, false), ...seatedPoseOf(parent, at), col: ref.sw.col, row: ref.sw.row - steps, anatomicalCol: cell.column };
}

/** The id a new switch is read under before it has its name: no board's id. */
const UNNAMED = '\u0000unnamed';

/**
 * The cell the read gives `sw`, a new switch put in `cell`'s group: the grid's board with its earlier adds and `sw` in
 * their cells' groups, read again. It is where the key lands, and its name; on a ring it can differ from `cell` (a key
 * stepped round an inner ring stands beside another key of the primary ring than the step counts). Undefined where the
 * read leaves it in no cell.
 */
function cellAfterAdd(grid: AddGrid, sw: LykillSwitch, cell: GridCell): GridCell | undefined {
  const switches = [...grid.switches, ...grid.placed.map((p) => p.sw), sw];
  const work0: AssignWork = {
    left: normalizeHand(grid.assignment?.hands.left), right: normalizeHand(grid.assignment?.hands.right),
  };
  const switchById = new Map(switches.map((s) => [s.id, s]));
  const work = [...grid.placed, { sw, place: cell }].reduce(
    (acc, p) => entryOf(grid, p.sw, p.place, switchById)(acc), work0,
  );
  return cellsOf(switches, { hands: work }, grid.pitch).get(sw.id);
}

/** One add's switch, or why the cell takes none (`inBar`: a reason the screen does not show, for the collisions bar). */
type CellAdd = { ok: true; switch: LykillSwitch } | { ok: false; reason: string; inBar?: boolean };

/** The finger cells among `standing` of `cell`'s column, hand and body. */
const columnCellsOf = (grid: AddGrid, cell: GridCell, standing: readonly LykillSwitch[]) => standing.flatMap((sw) => {
  const c = grid.cellOf(sw.id);
  return c?.kind === 'finger' && cell.kind === 'finger' && c.column === cell.column && c.hand === cell.hand && c.side === cell.side
    ? [{ sw, row: c.row }] : [];
});

/**
 * `cell` as its column can take it IN ORDER (see the file's head): rows are counted by order within a column, so a
 * finger cell past the column's next row up or down (its rows among `standing`, with row 0, the home cell, always
 * among them) is that next row. A cell of a column with no key among `standing` (a new column) and a thumb cell as
 * they are.
 */
function inOrder(grid: AddGrid, cell: GridCell, standing: readonly LykillSwitch[]): GridCell {
  if (cell.kind !== 'finger') return cell;
  const held = columnCellsOf(grid, cell, standing);
  if (held.length === 0) return cell;
  const rows = [0, ...held.map((c) => c.row)];
  return { ...cell, row: Math.min(Math.max(cell.row, Math.min(...rows) - 1), Math.max(...rows) + 1) };
}

/**
 * The key a new switch in `cell` is seated beside where its column holds no key, with its cell: `parent` in `from`, or
 * where the cell lies in another row than `parent`'s (a diagonal add), the key of `parent`'s column in that row.
 * Undefined where that column has no key there.
 */
function seatParentOf(
  grid: AddGrid, from: FingerGridCell, cell: FingerGridCell, parent: LykillSwitch, standing: readonly LykillSwitch[],
): Seat | undefined {
  if (cell.row === from.row || columnCellsOf(grid, cell, standing).length > 0) return { sw: parent, cell: from };
  const there = columnCellsOf(grid, from, standing).find((c) => c.row === cell.row);
  return there && { sw: there.sw, cell: { ...from, row: there.row } };
}

/**
 * The add from `parent`, a key in no cell (see the file's head): a key in its hand's `neither` group adds another
 * `neither` key beside it in the board's frame (`keyboardStore.offPcbSwitches.neither.ts`), named the next `neither`
 * name of its hand; a thumb key of a hand with no primary thumb, or a key in no group, makes none, and says why.
 */
function noCellAdd(
  grid: AddGrid, parent: LykillSwitch, sdx: number, sdy: number,
  present: readonly LykillSwitch[], deleted: readonly LykillSwitch[], pitch: PitchMm,
): CellAdd {
  const hand = neitherHandOf(grid.assignment, parent.id);
  if (!hand) {
    const thumbOf = ASSIGN_HANDS.find((h) => {
      const assigned = grid.assignment?.hands[h];
      return assigned?.thumbs.includes(parent.id) && assigned.primaryThumb === undefined;
    });
    return {
      ok: false,
      inBar: thumbOf !== undefined,
      reason: thumbOf
        ? `${parent.id} is a thumb key of the ${thumbOf} hand, which has no primary thumb: its thumbs have no cells; name a primary thumb in Assign`
        : `${parent.id} is in no cell; assign it first`,
    };
  }
  const switches = [...grid.switches, ...grid.placed.map((p) => p.sw), ...present, ...deleted];
  const ids = [...new Set(switches.map((sw) => sw.id))];
  const neither = grid.assignment?.hands[hand]?.neither ?? [];
  const read = neitherNames(hand, neither.filter((id) => ids.includes(id)), ids);
  // Along the board's axes: inboard is -X on a right body, +X on any other.
  const sx = sdx * (parent.side === 'right' ? -1 : 1);
  const refusal = neitherDirectionRefusal(parent, tableBoxOf(grid.assignment, hand, present, pitch), sx, sdy);
  if (refusal) return { ok: false, ...refusal };
  const id = nextNeitherName(hand, [...ids, ...read.values()]);
  const made: LykillSwitch = {
    ...madeFrom(parent, id, false), ...seatedPoseOf(parent, neitherSeatOf(parent, sx, sdy, pitch)), col: parent.col, row: parent.row,
  };
  grid.place(made, { kind: 'neither', hand });
  return { ok: true, switch: made };
}

/** An add's direction in words: `above`, `below`, `inboard of`, `outboard of`. */
const addWords = (sdx: number, sdy: number): string => (sdy > 0 ? 'above' : sdy < 0 ? 'below' : sdx > 0 ? 'inboard of' : 'outboard of');

/**
 * Why a thumb add from `parent` to `made` (its new switch) is not offered toward its hand's FINGER TABLE (see the file's
 * head), or undefined where it is: the box round the footprints of `hand`'s finger keys standing (`present`). The new
 * key's centre stands in the box; or the parent stands outside it and the line from the parent through the new key
 * runs into it.
 */
function towardFingerTable(
  grid: AddGrid, hand: LykillHand, parent: LykillSwitch, made: LykillSwitch, present: readonly LykillSwitch[],
  sdx: number, sdy: number, pitch: PitchMm,
): string | undefined {
  const h = grid.assignment?.hands[hand];
  const fingers = new Set(Object.values(h?.columns ?? {}).flatMap((ids) => ids ?? []));
  const box = boxRoundOf(present.filter((sw) => fingers.has(sw.id)), pitch);
  if (!box) return undefined;
  const inside = (x: number, y: number) => x > box.minX && x < box.maxX && y > box.minY && y < box.maxY;
  const words = `the add ${addWords(sdx, sdy)} ${parent.id}`;
  if (inside(made.x, made.y)) return `${words} stands in the finger table (the box round the hand's finger keys): a thumb key never grows into it`;
  if (inside(parent.x, parent.y)) return undefined;
  // The line from the parent through the new key, entering each axis's band of the box: it runs into the box where
  // the stretches it spends in the two bands meet.
  let enter = 0;
  let leave = Number.POSITIVE_INFINITY;
  for (const [from, step, lo, hi] of [[parent.x, made.x - parent.x, box.minX, box.maxX], [parent.y, made.y - parent.y, box.minY, box.maxY]]) {
    if (step === 0) {
      if (from <= lo || from >= hi) return undefined;
      continue;
    }
    const [a, b] = [(lo - from) / step, (hi - from) / step].sort((p, q) => p - q);
    enter = Math.max(enter, a);
    leave = Math.min(leave, b);
  }
  return enter < leave ? `${words} faces the finger table (the box round the hand's finger keys): a thumb key never grows toward it` : undefined;
}

/**
 * The switch an add from `parent` one step (`dx`, `dy`) makes (see the file's head): `dx > 0` inboard on either body,
 * `dy > 0` above. `present` are the switches standing, the ones this add already made among them; `deleted` the
 * file's switches the user deleted, as the same layout shows them; `pitch` the add's. A new switch is recorded on
 * `grid` with its cell (`AddGrid.place`).
 */
export function planCellAdd(
  grid: AddGrid, parent: LykillSwitch, dx: number, dy: number,
  present: readonly LykillSwitch[], deleted: readonly LykillSwitch[], pitch: PitchMm,
): CellAdd {
  const sdx = Math.sign(dx);
  const sdy = Math.sign(dy);
  if (sdx === 0 && sdy === 0) return { ok: false, reason: 'no add direction given' };
  const from = grid.cellOf(parent.id);
  if (!from) return noCellAdd(grid, parent, sdx, sdy, present, deleted, pitch);
  if (from.kind === 'thumb' && sdx !== 0 && sdy !== 0) return { ok: false, reason: 'a thumb key add goes beside the key, not diagonally' };
  const beside = cellBeside(from, sdx, sdy);
  if (!beside) return { ok: false, reason: `${parent.id}'s column has no column beside it in the chain` };
  const standingAll = [...present, ...deleted];
  const cell = inOrder(grid, beside, standingAll);
  const standing = present.find((sw) => sameCell(grid.cellOf(sw.id), cell));
  if (standing) return { ok: false, reason: `${standing.id} stands there` };
  const back = deleted.find((sw) => sameCell(grid.cellOf(sw.id), cell));
  if (back) return { ok: true, switch: back };
  let unnamed: LykillSwitch;
  if (cell.kind === 'finger' && from.kind === 'finger') {
    const seat = seatParentOf(grid, from, cell, parent, standingAll);
    if (!seat) return { ok: false, reason: `no key of ${parent.id}'s column stands in row ${cell.row} to seat ${nameOfCell(cell)} beside` };
    unnamed = newFingerSwitchIn(grid, cell, UNNAMED, parent, seat, sdx, standingAll, pitch);
  } else {
    const primaryId = grid.assignment?.hands[cell.hand]?.primaryThumb;
    const primary = [...grid.switches, ...standingAll].find((sw) => sw.id === primaryId);
    if (!primary) return { ok: false, reason: `the ${cell.hand} hand's primary thumb ${primaryId ?? '(none)'} is not on the board: its thumb table has no frame` };
    const onRing = from.kind === 'thumb' ? ringOfHand(grid, from, primary) : undefined;
    const made = onRing
      ? newRingSwitchIn(UNNAMED, parent, sdx, sdy, onRing, standingAll, grid, pitch)
      : newThumbSwitchIn(UNNAMED, parent, sdx, sdy, primary.rotationDeg, pitch);
    if ('reason' in made) return { ok: false, reason: made.reason };
    unnamed = made;
    const toward = towardFingerTable(grid, cell.hand, parent, unnamed, present, sdx, sdy, pitch);
    if (toward) return { ok: false, reason: toward };
  }
  const landed = cellAfterAdd(grid, unnamed, cell);
  if (landed === undefined) return { ok: false, reason: `the table reads no cell for a key at ${nameOfCell(cell)}` };
  const name = nameOfCell(landed);
  const holder = [...grid.switches, ...present, ...deleted].find((sw) => sw.id === name);
  if (holder) return { ok: false, reason: `the new key's name ${name} is the id of another key; Assign renames keys` };
  const made = { ...unnamed, id: name };
  // recorded in the cell it stands in, the one its name says, so the next add and the entry read it there
  grid.place(made, landed);
  return { ok: true, switch: made };
}

/** The thumb row group a thumb cell joins in the hand `h` (see the file's head). */
function thumbRowGroupOf(grid: AddGrid, h: LykillHandAssignment, cell: ThumbCell): AssignAddGroup {
  const cellsOfRow = (row: readonly string[]) => row.flatMap((id) => {
    const c = grid.cellOf(id);
    return c?.kind === 'thumb' ? [c] : [];
  });
  const rowOf = h.thumbRows.map((row) => cellsOfRow(row)[0]?.row);
  const joined = rowOf.indexOf(cell.row);
  if (joined >= 0) {
    const keys = cellsOfRow(h.thumbRows[joined]);
    const descending = keys.length > 1 && keys[0].key > keys[keys.length - 1].key;
    const at = keys.filter((c) => (descending ? c.key > cell.key : c.key < cell.key)).length;
    return { kind: 'thumbRow', row: joined, newRow: false, at };
  }
  const known = rowOf.flatMap((row, index) => (row === undefined ? [] : [{ row, index }]));
  const descending = known.length > 1 && known[0].row > known[known.length - 1].row;
  const past = known.find(({ row }) => (descending ? row < cell.row : row > cell.row));
  return { kind: 'thumbRow', row: past ? past.index : (known[known.length - 1]?.index ?? -1) + 1, newRow: true, at: 0 };
}

/** The work with `sw` put where `cell` says (see the file's head); a switch already in a group stays where it is. */
function entryOf(
  grid: AddGrid, sw: LykillSwitch, cell: AddPlace, switchById: ReadonlyMap<string, LykillSwitch>,
): (work: AssignWork) => AssignWork {
  return (work) => {
    if (ASSIGN_HANDS.some((hand) => isKeyAssigned(work[hand], sw.id))) return work;
    if (cell.kind === 'neither') return applyAdd(work, cell.hand, sw.id, { kind: 'neither' }, switchById);
    const h = work[cell.hand];
    if (cell.kind === 'finger') {
      return {
        ...work,
        [cell.hand]: {
          ...h,
          columns: { ...h.columns, [cell.column]: [...(h.columns[cell.column] ?? []), sw.id] },
          homeKeys: cell.row === 0 ? { ...h.homeKeys, [cell.column]: sw.id } : h.homeKeys,
        },
      };
    }
    const next = applyAdd(work, cell.hand, sw.id, thumbRowGroupOf(grid, h, cell), switchById);
    const primary = grid.primaryThumbs.has(sw.id) && next[cell.hand].primaryThumb === undefined;
    return primary ? { ...next, [cell.hand]: { ...next[cell.hand], primaryThumb: sw.id } } : next;
  };
}

/**
 * The assignment entry of an add's switch (see the file's head): the work with `sw` put where its cell says, or
 * undefined for a switch in no cell. A switch already in a group stays where it is.
 */
export function cellAssignment(grid: AddGrid, sw: LykillSwitch): ((work: AssignWork) => AssignWork) | undefined {
  const place = grid.cellOf(sw.id) ?? grid.placed.find((p) => p.sw.id === sw.id)?.place;
  return place ? entryOf(grid, sw, place, new Map()) : undefined;
}
