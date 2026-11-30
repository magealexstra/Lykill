/**
 * Off-PCB switch placement primitives: the seat some pitches from a switch in a frame turned about board Z and in the
 * switch's own plane (flat where it is flat, along its tilt where the file sets its pose), a key's size along an axis
 * and the step between two keys side by side (half of each one's size), the row/column membership the store's scopes
 * act on, the finger column a step beside a column lies in (`columnBeside`), and how far a key stands from its
 * column's slots. Which cell an add makes, and the switch in it, is the grid's
 * (`keyboardStore.offPcbSwitches.cells.ts`).
 *
 * Kept apart from `keyboardStore.offPcbSwitches.ts` so the selection-set add builder
 * (`keyboardStore.offPcbSwitches.selectionAdd.ts`) and the store actions share these
 * without an import cycle. That module re-exports `resolveThumbClusterOutermost` for the selection actions.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillSwitch } from '@/types/lykillBoard';
import {
  anatomicalColumnAtOrder, chainOrder, resolveSwitchAnatomicalColumns,
} from '@/components/viewport/fingerColumnKinematics/fingerColumnKinematics.columnIdentity';
import { resolveThumbRows } from '@/components/viewport/boardWellPose/boardWellPose.thumb';
import type { ThumbClusterMember } from '@/components/viewport/boardWellPose/boardWellPose.types';
import { poseLocalToWorld } from '@/types/lykillBoard.pose';
import { SWITCH_PITCH_MM } from '@/data/keyPitch';
import { type PitchMm } from '@/data/keyPitch.footprints';
import type { AnatomicalColumnType } from '@/types/keyboardTypes.anatomicalColumn';
import type { LykillSide } from '@/types/lykillBoard.side';

/**
 * The tolerance two keys are matched within, mm: half of MX's pitch from the table (`keyPitch.ts`). The thumb column
 * scope's "stacked over the anchor" reads it. It is not a seat: an add is seated at the
 * current switch's effective pitch (`effectivePitchMm`), which every seat primitive below is GIVEN.
 */
const OFF_PCB_MATCH_TOLERANCE_MM = SWITCH_PITCH_MM.MX.x / 2;
/**
 * How near its slot a key stands to count as standing in it, mm; the same for a key's stored plane move. Beyond it the
 * key's adds carry its move (`keyboardStore.offPcbSwitches.freeAdd.ts`): no band between. A set figure of the design,
 * not derived from the pitch or from another tolerance in the add path.
 */
export const SLOT_TOLERANCE_MM = 0.5;

/**
 * The seat `across` pitches inboard and `along` pitches up from `anchor`, in the frame turned `turnDeg` about board Z
 * and tilted as the anchor's stored pose is (its tilts), from its stored place (x, y, z). A key with no tilt and z 0
 * (every board the well or the flat engine poses; the loader refuses either on such a board) steps flat, in the plane,
 * to z 0. `across > 0` is inboard (toward the pointer side) on either body, `along > 0` is above (away from the
 * typist). `pitch`: the current switch's effective pitch, per axis (`x` across the row, `y` along the column).
 */
export function seatInFrame(
  anchor: LykillSwitch, turnDeg: number, across: number, along: number, pitch: PitchMm,
): [number, number, number] {
  const inner = anchor.side === 'right' ? -1 : 1;
  const [ox, oy, oz] = poseLocalToWorld([across * inner * pitch.x, along * pitch.y, 0], turnDeg, anchor.tiltXDeg, anchor.tiltYDeg);
  return [anchor.x + ox, anchor.y + oy, anchor.z + oz];
}

/**
 * The seat `step` pitches from `anchor` in direction (dx, dy), in the anchor's own frame (its turn `rotationDeg`),
 * as `seatInFrame` takes it.
 */
export function offPcbSeatAt(
  anchor: LykillSwitch, dx: number, dy: number, step: number, pitch: PitchMm,
): [number, number, number] {
  return seatInFrame(anchor, anchor.rotationDeg, Math.sign(dx) * step, Math.sign(dy) * step, pitch);
}

/**
 * A key's size, in units, along the axis of a frame turned `frameTurnDeg` (`'across'` the frame's x, `'along'` its
 * y): its height along its own y, its width along its own x, the two exchanged where the key stands a quarter turn or
 * more from the frame (its turn less the frame's, taken within a half turn, beyond 45 degrees either way).
 */
export function unitsAlong(
  sw: Pick<LykillSwitch, 'rotationDeg' | 'unitWidth' | 'unitHeight'>, frameTurnDeg: number, axis: 'across' | 'along',
): number {
  const r = ((((sw.rotationDeg - frameTurnDeg) % 180) + 180) % 180);
  const square = r <= 45 || r >= 135;
  const width = sw.unitWidth ?? 1;
  const height = sw.unitHeight ?? 1;
  return (axis === 'along') === square ? height : width;
}

/**
 * The step, in pitches, between the centres of two keys side by side along an axis: half of each key's size along it
 * (`unitsAlong`). Two 1u keys stand one pitch apart; a 1u key beside a 1.25u key 1.125 pitches.
 */
export const halfSizesStep = (ownUnits: number, otherUnits: number): number => (ownUnits + otherUnits) / 2;

/** A new switch's place and pose from `seat`: the seat's z, and the anchor's tilts where it has them (a stored pose). */
export function seatedPoseOf(anchor: LykillSwitch, seat: readonly [number, number, number]): Pick<LykillSwitch, 'x' | 'y' | 'z' | 'rotationDeg' | 'tiltXDeg' | 'tiltYDeg'> {
  return {
    x: Number(seat[0].toFixed(3)),
    y: Number(seat[1].toFixed(3)),
    z: Number(seat[2].toFixed(3)),
    rotationDeg: anchor.rotationDeg,
    ...(anchor.tiltXDeg !== undefined ? { tiltXDeg: anchor.tiltXDeg } : {}),
    ...(anchor.tiltYDeg !== undefined ? { tiltYDeg: anchor.tiltYDeg } : {}),
  };
}

/**
 * Row membership on a loaded board: same side, sharing the anchor's matrix
 * `row` (finger keys), or the anchor's thumb row (thumb anchor --
 * `resolveThumbRowMembers`). Mirrors `getSelectionHighlight`'s row-scope
 * comparison (`KeyboardCanvas.keyNodes.ts`) exactly, so the store's row
 * scope acts on the same set the highlight shows.
 */
export function resolveRowMembers(all: readonly LykillSwitch[], anchor: LykillSwitch): LykillSwitch[] {
  if (anchor.isThumb) return resolveThumbRowMembers(all, anchor);
  return all.filter((sw) => sw.side === anchor.side && !sw.isThumb && sw.row === anchor.row);
}

/**
 * Column membership on a loaded board: same side, comparing `anatomicalCol`
 * when both the switch and the anchor carry one, else falling back to matrix
 * `col` (finger keys), or the thumb keys stacked over the anchor (thumb
 * anchor -- `resolveThumbColumnMembers`). Mirrors
 * `getSelectionHighlight`'s column-scope comparison exactly, so the
 * store's column scope acts on the same set the highlight shows.
 */
export function resolveColumnMembers(all: readonly LykillSwitch[], anchor: LykillSwitch): LykillSwitch[] {
  if (anchor.isThumb) return resolveThumbColumnMembers(all, anchor);
  return all.filter((sw) => {
    if (sw.side !== anchor.side || sw.isThumb) return false;
    return sw.anatomicalCol !== undefined && anchor.anatomicalCol !== undefined
      ? sw.anatomicalCol === anchor.anatomicalCol
      : sw.col === anchor.col;
  });
}

/**
 * The minimal shape row/column scope on a thumb anchor needs -- a
 * switch's id, side, thumb flag and a plan-view (x, y). Both the store's real
 * `LykillSwitch`es and the canvas's own `KeyNode` (its SOLVED position, since
 * `getSelectionHighlight` has no raw board data to hand -- see that
 * function's thumb branch) satisfy it structurally, so the one function below
 * serves both without either side reimplementing the grouping.
 */
interface ThumbMembershipPoint {
  id: string;
  side: LykillSide;
  isThumb?: boolean;
  x: number;
  y: number;
}

/** `all`'s thumb switches on `side`, mirrored into the left-hand space
 * `resolveThumbRows` numbers and rows in (a right half's x negated). */
function thumbMembershipPoints(
  all: readonly ThumbMembershipPoint[], side: LykillSide,
): Array<{ keyId: string; x: number; y: number }> {
  const mirror = side === 'right' ? -1 : 1;
  return all
    .filter((sw) => sw.isThumb && sw.side === side)
    .map((sw) => ({ keyId: sw.id, x: sw.x * mirror, y: sw.y }));
}

/**
 * Row scope on a thumb anchor -- the members of its own thumb row
 * (`resolveThumbRows`). The rows keep each row's along-path
 * distance from the primary at the row's own authored spacing, so grouping a
 * loaded board's authored (x, y) and grouping a canvas node's SOLVED (x, y)
 * read the same rows.
 */
export function resolveThumbRowMembers<T extends ThumbMembershipPoint>(all: readonly T[], anchor: T): T[] {
  const points = thumbMembershipPoints(all, anchor.side);
  const { byKeyId } = resolveThumbRows(points.map((p) => ({ ...p, z: 0, rotZRad: 0 })));
  const anchorRow = byKeyId.get(anchor.id)?.rowIndex;
  if (anchorRow === undefined) return [anchor];
  const ids = new Set([...byKeyId].filter(([, v]) => v.rowIndex === anchorRow).map(([keyId]) => keyId));
  return all.filter((sw) => sw.isThumb && sw.side === anchor.side && ids.has(sw.id));
}

/**
 * Column scope on a thumb anchor -- the thumb switches whose foot
 * lies within `OFF_PCB_MATCH_TOLERANCE_MM` (half a pitch) of the
 * anchor's along the row direction (`resolveThumbRows`), the stacked keys
 * (e.g. pinky4's T5 over T1).
 */
function resolveThumbColumnMembers<T extends ThumbMembershipPoint>(all: readonly T[], anchor: T): T[] {
  const points = thumbMembershipPoints(all, anchor.side);
  const anchorPoint = points.find((p) => p.keyId === anchor.id);
  if (!anchorPoint) return [anchor];
  const { rowDirection } = resolveThumbRows(points.map((p) => ({ ...p, z: 0, rotZRad: 0 })));
  const along = (p: { x: number; y: number }) => p.x * rowDirection[0] + p.y * rowDirection[1];
  const anchorAlong = along(anchorPoint);
  const ids = new Set(
    points.filter((p) => Math.abs(along(p) - anchorAlong) <= OFF_PCB_MATCH_TOLERANCE_MM).map((p) => p.keyId),
  );
  return all.filter((sw) => sw.isThumb && sw.side === anchor.side && ids.has(sw.id));
}

/** One representative switch per distinct finger column (`anatomicalCol ?? col`), first occurrence wins. */
export function onePerColumn(members: readonly LykillSwitch[]): LykillSwitch[] {
  const seen = new Map<string | number, LykillSwitch>();
  for (const sw of members) {
    const key = sw.anatomicalCol ?? sw.col;
    if (!seen.has(key)) seen.set(key, sw);
  }
  return [...seen.values()];
}

/** One representative switch per distinct matrix row, first occurrence wins. */
export function onePerRow(members: readonly LykillSwitch[]): LykillSwitch[] {
  const seen = new Map<number, LykillSwitch>();
  for (const sw of members) {
    if (!seen.has(sw.row)) seen.set(sw.row, sw);
  }
  return [...seen.values()];
}

/** The vector of one pitch along `member`'s column (its own frame's y), world. */
function columnStepOf(member: LykillSwitch, pitch: PitchMm): [number, number, number] {
  const [x, y, z] = offPcbSeatAt(member, 0, 1, 1, pitch);
  return [x - member.x, y - member.y, z - member.z];
}

/** The slot of `member`'s column nearest `point`: `member`'s place moved a whole number of pitches along its column. */
function columnSlotNear(
  member: LykillSwitch, point: readonly [number, number, number], pitch: PitchMm,
): [number, number, number] {
  const [ux, uy, uz] = columnStepOf(member, pitch);
  const along = ((point[0] - member.x) * ux + (point[1] - member.y) * uy + (point[2] - member.z) * uz) / (ux * ux + uy * uy + uz * uz);
  const steps = Math.round(along);
  return offPcbSeatAt(member, 0, steps, Math.abs(steps), pitch);
}

/** The finger switches of `side` that `column` holds, by the column identities the well groups by. */
function columnMembersOf(
  all: readonly LykillSwitch[], side: LykillSide, column: AnatomicalColumnType | undefined,
): LykillSwitch[] {
  if (column === undefined) return [];
  const columns = resolveSwitchAnatomicalColumns(all, side);
  return all.filter((sw) => sw.side === side && !sw.isThumb && columns.get(sw.id) === column);
}

/**
 * How far `anchor` stands from the nearest slot of its own column, mm: the slots are its column's other keys' places
 * moved whole pitches along the column (read from either key's frame, the nearer answer). A key alone in its column, or
 * in none, is its own slot: 0.
 */
export function slotDeviationMm(
  all: readonly LykillSwitch[], anchor: LykillSwitch, pitch: PitchMm,
): number {
  const own = resolveSwitchAnatomicalColumns(all, anchor.side).get(anchor.id);
  const others = columnMembersOf(all, anchor.side, own).filter((sw) => sw.id !== anchor.id);
  if (others.length === 0) return 0;
  const placeOf = (sw: LykillSwitch): [number, number, number] => [sw.x, sw.y, sw.z];
  const gapTo = (seat: readonly number[], point: readonly number[]) => Math.hypot(...seat.map((v, i) => v - point[i]));
  return Math.min(...others.map((other) => Math.min(
    gapTo(columnSlotNear(other, placeOf(anchor), pitch), placeOf(anchor)),
    gapTo(columnSlotNear(anchor, placeOf(other), pitch), placeOf(other)),
  )));
}

/** The side's thumb switches as cluster members in LEFT-hand space (a right
 * half's x mirrored), the frame `resolveThumbRows` numbers and rows in. */
function thumbMembersInLeftSpace(all: readonly LykillSwitch[], side: LykillSide): ThumbClusterMember[] {
  const mirror = side === 'right' ? -1 : 1;
  return all
    .filter((sw) => sw.isThumb && sw.side === side)
    .map((sw) => ({ keyId: sw.id, x: sw.x * mirror, y: sw.y, z: 0, rotZRad: 0 }));
}

/**
 * The side's `T1` (intake standard 12, "Thumb order": the innermost switch of
 * the lowest row), or null when the side has no thumb cluster. The anchor a
 * cluster-scope add uses when no key is selected.
 */
export function resolveThumbClusterT1(all: readonly LykillSwitch[], side: LykillSide): LykillSwitch | null {
  const members = thumbMembersInLeftSpace(all, side);
  if (members.length === 0) return null;
  const t1 = resolveThumbRows(members).rows[0]?.[0];
  return all.find((sw) => sw.id === t1) ?? null;
}

/**
 * The side's outermost thumb switch -- the highest T number,
 * `resolveThumbRows`'s last member of its last row -- the mirror of
 * `resolveThumbClusterT1` for cluster-scope DELETE (add anchors on
 * T1; delete undoes the most recent add by removing the opposite end of the
 * numbering, exactly the member a `dx`/`dy` add would have just created).
 * `null` when the side has no thumb cluster. T numbers are never stored on
 * a switch; this recomputes the ranking fresh from the layout shown, so it always finds
 * whichever real switch -- native or off-PCB -- currently ranks highest.
 */
export function resolveThumbClusterOutermost(all: readonly LykillSwitch[], side: LykillSide): LykillSwitch | null {
  const members = thumbMembersInLeftSpace(all, side);
  if (members.length === 0) return null;
  const { rows } = resolveThumbRows(members);
  const lastRow = rows[rows.length - 1];
  const outermostId = lastRow?.[lastRow.length - 1];
  return all.find((sw) => sw.id === outermostId) ?? null;
}

/**
 * The finger column one step (`dx`) beside the column `own`: with `dx` 0 the column itself; inboard (`dx > 0`) the
 * next column of the chain toward the pointer, outboard the next toward the pinky: an existing column, or one beyond
 * the last that the add creates. A key's own turn names no other column: beside is along its column's row. A key with
 * no finger column gives none (`undefined`).
 */
export function columnBeside(own: LykillSwitch['anatomicalCol'], dx: number): LykillSwitch['anatomicalCol'] {
  if (dx === 0) return own;
  const order = chainOrder(own);
  return order === undefined ? undefined : anatomicalColumnAtOrder(order + Math.sign(dx));
}
