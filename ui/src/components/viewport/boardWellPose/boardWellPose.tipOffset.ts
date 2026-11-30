/**
 * The tip offsets (`TipOffsets`, a person's preference): which offset a column takes, the move it makes, and the writes
 * the fingertip dots make.
 *
 * A finger's offset moves its own column, one rigid piece, in the left hand's frame before the tent:
 * - SETBACK: the knuckle stays put and the fingertip rests further along its arc, so the column turns about the
 *   finger's knuckle (its MCP joint as the hand model places it against the home key) along its unchanged arc, every
 *   key with it: the fingertip travels the setback along the circle about the knuckle, positive away from the typist.
 * - HEIGHT: the column lifts as one piece, as if the knuckle sat higher.
 * - SPREAD: the column walk moves the column sideways and pushes the columns on both sides clear, outward and inward
 *   toward the pointer (`fingerColumnKinematics.columnXOffsets.ts`).
 * An extended column takes its finger's offset while linked (the default), its own when not, and an unlinked one's
 * spread moves it alone (`isUnlinkedExtended`: its parent and the other columns stay). Under Edge Meet an unlinked
 * extended column's own setback and height do not turn it about the knuckle: the column is met from its parent without
 * them, then slid along board Y by its setback and lifted by its height as one piece, its turns as met
 * (`ColumnClearanceColumn.ownShift`). An unlinked one may carry its own splay in place of its finger's
 * (`columnSplayDeg`); every extended column takes its finger's arc offset. The thumb cluster's anchor follows the pointer home key's seat,
 * never these offsets. The Offsets toggle off, the pose reads every offset as zero (`effectiveOffsets`).
 *
 * The SPLAY is the column's yaw about its home key's up axis (the hand frame's +Z through the home key's seat), whole
 * degrees, positive turning the far end away from the pointer side: in the left hand's frame a turn about +Z, the far
 * rows toward -X; the right hand is the left's mirror, so its far rows go toward +X. The same sense holds on every
 * column, the extended pointer columns included.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { FingerKey, FingerReachCurve } from '@/data/handKinematics/handKinematics.types';
import { homeSeatOf } from '@/data/handKinematics/handKinematics.fingerRow';
import {
  extendedFingerOf, isExtendedColumn, type AnatomicalColumnType, type ExtendedColumnCode,
} from '@/types/keyboardTypes.anatomicalColumn';
import { TIP_DIGITS, type ArcOffsetDeg, type TipOffsetMm, type TipOffsets, type TipTarget } from '@/types/lykillSkra';
import type { ExtendedColumnTurn } from './boardWellPose.extended';

/** No offset. */
const ZERO_TIP_OFFSET: Readonly<TipOffsetMm> = { spreadMm: 0, setbackMm: 0, heightMm: 0 };

/** Every digit at no offset, every extended column linked. */
export const NO_TIP_OFFSETS: Readonly<TipOffsets> = {
  digits: { pointer: ZERO_TIP_OFFSET, middle: ZERO_TIP_OFFSET, ring: ZERO_TIP_OFFSET, pinky: ZERO_TIP_OFFSET, thumb: ZERO_TIP_OFFSET },
  extended: {},
};

/** No arc offset on either side. */
export const NO_ARC_OFFSET: Readonly<ArcOffsetDeg> = { near: 0, far: 0 };

/** Every finger's arc offset at 0: each column lays its finger's own curve. */
export const NO_ARC_OFFSETS: Readonly<Record<FingerKey, Readonly<ArcOffsetDeg>>> = {
  pointer: NO_ARC_OFFSET, middle: NO_ARC_OFFSET, ring: NO_ARC_OFFSET, pinky: NO_ARC_OFFSET,
};

/** Every finger's splay at 0: each column straight. */
export const NO_SPLAYS: Readonly<Record<FingerKey, number>> = { pointer: 0, middle: 0, ring: 0, pinky: 0 };

/** The person's offsets as the pose reads them. */
interface EffectiveOffsets {
  fingerArcOffsetDeg: Readonly<Record<FingerKey, Readonly<ArcOffsetDeg>>>;
  fingerSplayDeg: Readonly<Record<FingerKey, number>>;
  extendedSplayDeg: Readonly<Partial<Record<ExtendedColumnCode, number>>>;
  tipOffsets: Readonly<TipOffsets>;
}

/**
 * The offsets the pose reads: the store's while the Offsets toggle is on; off, every tip offset, arc offset and splay at
 * 0 (the bare measurements), whatever is stored.
 */
export function effectiveOffsets(state: EffectiveOffsets & { offsetsEnabled: boolean }): EffectiveOffsets {
  return state.offsetsEnabled
    ? {
        fingerArcOffsetDeg: state.fingerArcOffsetDeg,
        fingerSplayDeg: state.fingerSplayDeg, extendedSplayDeg: state.extendedSplayDeg, tipOffsets: state.tipOffsets,
      }
    : {
        fingerArcOffsetDeg: NO_ARC_OFFSETS, fingerSplayDeg: NO_SPLAYS, extendedSplayDeg: {},
        tipOffsets: NO_TIP_OFFSETS,
      };
}

/**
 * The splay a finger column takes, degrees (see this file's header): an unlinked extended column's own where it carries
 * one (`extendedSplayDeg`), else its finger's.
 */
export function columnSplayDeg(
  offsets: Pick<EffectiveOffsets, 'fingerSplayDeg' | 'extendedSplayDeg' | 'tipOffsets'>,
  finger: FingerKey, anatomicalCol: AnatomicalColumnType | undefined,
): number {
  const own = isUnlinkedExtended(offsets.tipOffsets, anatomicalCol)
    ? offsets.extendedSplayDeg[anatomicalCol as ExtendedColumnCode]
    : undefined;
  return own ?? offsets.fingerSplayDeg[finger];
}

/** A splay as a rigid move: the turn of `rad` about the frame's +Z through `pivot` (the column's home key's seat),
 * which stays where it is. */
export function splayTurn(rad: number, pivot: readonly [number, number, number]): ExtendedColumnTurn {
  return { quat: [0, 0, Math.sin(rad / 2), Math.cos(rad / 2)], from: [...pivot], to: [...pivot] };
}

const isZero = (o: Readonly<TipOffsetMm>): boolean => o.spreadMm === 0 && o.setbackMm === 0 && o.heightMm === 0;

/** Does any digit or unlinked extended column carry an offset? None: every board is placed as with no offsets. */
export function hasTipOffsets(offsets: Readonly<TipOffsets>): boolean {
  return TIP_DIGITS.some((d) => !isZero(offsets.digits[d]))
    || Object.values(offsets.extended).some((e) => e !== undefined && !e.linked && !isZero(e.offset));
}

/** The extended column's finger: the pinky's or the pointer's. */
const fingerOfExtended = (column: ExtendedColumnCode): FingerKey => extendedFingerOf(column)!;

/** The offset a dot stands at: a digit's own; an extended column's finger's while linked, else its own. */
export function tipOffsetOf(offsets: Readonly<TipOffsets>, target: TipTarget): TipOffsetMm {
  if (!isExtendedColumn(target)) return offsets.digits[target];
  const own = offsets.extended[target];
  return own && !own.linked ? own.offset : offsets.digits[fingerOfExtended(target)];
}

/** Is the column an extended column with its own dot (unlinked)? It moves alone: its spread is its own move, never
 * its parent's. */
export function isUnlinkedExtended(offsets: Readonly<TipOffsets>, anatomicalCol: AnatomicalColumnType | undefined): boolean {
  return anatomicalCol !== undefined && isExtendedColumn(anatomicalCol)
    && offsets.extended[anatomicalCol]?.linked === false;
}

/** The offset a finger column takes: its anatomical column's dot (an extended column by its link), else its finger's. */
export function columnTipOffset(
  offsets: Readonly<TipOffsets>, finger: FingerKey, anatomicalCol: AnatomicalColumnType | undefined,
): TipOffsetMm {
  return anatomicalCol !== undefined && isExtendedColumn(anatomicalCol)
    ? tipOffsetOf(offsets, anatomicalCol)
    : offsets.digits[finger];
}

/**
 * The offsets with `target`'s dot at `offset`: the gizmo's write. A linked extended column's dot is its finger's, so
 * moving it moves the finger's (both move together).
 */
export function withTipOffset(offsets: Readonly<TipOffsets>, target: TipTarget, offset: TipOffsetMm): TipOffsets {
  if (!isExtendedColumn(target)) return { ...offsets, digits: { ...offsets.digits, [target]: { ...offset } } };
  const own = offsets.extended[target];
  if (!own || own.linked) return withTipOffset(offsets, fingerOfExtended(target), offset);
  return { ...offsets, extended: { ...offsets.extended, [target]: { linked: false, offset: { ...offset } } } };
}

/**
 * The offsets with an extended column linked to its finger or not. Unlinked, its dot starts where it stands (its
 * finger's offset), so nothing moves until its dot does; linked, it takes its finger's.
 */
export function withTipLink(offsets: Readonly<TipOffsets>, column: ExtendedColumnCode, linked: boolean): TipOffsets {
  const offset = linked ? (offsets.extended[column]?.offset ?? ZERO_TIP_OFFSET) : tipOffsetOf(offsets, column);
  return { ...offsets, extended: { ...offsets.extended, [column]: { linked, offset: { ...offset } } } };
}

/**
 * A column's setback and height as one rigid move in the plane along the column (Y along it, Z up), from its home
 * key's seat: a turn of `turnRad` about the knuckle (`knuckle`, Y and Z from the home seat), then a lift of `liftMm`.
 * A positive turn is about +X (the far side up), so a key's pitch (`rotX`) grows by it.
 */
export interface ColumnTipMove {
  turnRad: number;
  knuckle: [number, number];
  liftMm: number;
}

/**
 * The move a column's offset makes, from its finger's curve (the rows are laid on it, so the knuckle stands where the
 * column's arc was laid from): the knuckle is the curve's MCP origin turned into the home key's frame by the rest
 * pitch, against the home seat (`homeSeatOf`); the turn is the setback over the fingertip's distance from the knuckle,
 * the way that carries the fingertip away from the typist. Undefined for no setback and no height.
 */
export function columnTipMove(curve: FingerReachCurve, hRef: number, offset: Readonly<TipOffsetMm>): ColumnTipMove | undefined {
  if (offset.setbackMm === 0 && offset.heightMm === 0) return undefined;
  const p = curve.restPitchRad;
  const toHomeFrame = (along: number, up: number): [number, number] => [
    along * Math.cos(p) - up * Math.sin(p), along * Math.sin(p) + up * Math.cos(p),
  ];
  const seat = homeSeatOf(curve, hRef);
  const knuckle = toHomeFrame(-seat[0], -seat[1]);
  const tip = toHomeFrame(curve.restTip[0], curve.restTip[1]);
  const radiusMm = Math.hypot(tip[0], tip[1]);
  // A turn about +X carries a point below the knuckle away from the typist.
  const awaySign = tip[1] <= 0 ? 1 : -1;
  const turnRad = radiusMm > 0 ? awaySign * offset.setbackMm / radiusMm : 0;
  return { turnRad, knuckle, liftMm: offset.heightMm };
}

/** A point of the column (Y along it, Z up, from its home seat) moved by the column's move. */
export function tipMovedYZ(move: ColumnTipMove, yz: readonly [number, number]): [number, number] {
  const [ky, kz] = move.knuckle;
  const dy = yz[0] - ky;
  const dz = yz[1] - kz;
  const c = Math.cos(move.turnRad);
  const s = Math.sin(move.turnRad);
  return [ky + c * dy - s * dz, kz + s * dy + c * dz + move.liftMm];
}

/** A column's tip move in plan (a flat board the hand poses: no turn, no height): how far its home seat goes along the
 * column, mm. */
export const tipPlanShiftMm = (move: ColumnTipMove | undefined): number => (move ? tipMovedYZ(move, [0, 0])[0] : 0);
