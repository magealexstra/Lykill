/**
 * selectionActions.keyPlaces -- A KEY'S PLACE: the shift and the spin a move gives a key on the flat level, held as the
 * switch's own fields. THE LEVEL OWNS THE MOVE. On the flat level a move of a finger key (a drag, a nudge, a turn, a
 * Zero) writes its shift in the half's plane and its spin about the plane's up into the key's override as `placeX`,
 * `placeY` and `placeDeg`, which are the switch's `x`, `y` and `rotationDeg` as shown; the flat layout lays them on
 * the file's switch (`withKeyPlaces`, its welled seat with it) and a save writes the shown switch (`placedSwitch`). On
 * the welled level a move is the key's own after the pose and writes the override's six fields (`offsetX`, `offsetY`,
 * `offsetZ`, `rotX`, `rotY`, `rotZ`) instead, so the pose never re-solves for it. On the flat engine with the Hand Pose
 * on, a move is the key's `handMove`, its own record laid after the plan pose (`MoveLevel`). No level applies another's.
 *
 * Pure: no store. Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { fileSetsPose, type LykillBoard, type LykillSwitch } from '@/types/lykillBoard';
import { deletedSwitchesOf, withDeletedSwitches } from '@/types/lykillBoard.deleted';
import type { KeyHandMove, KeyOverride } from '@/types/keyboardTypes.keyOverride';
import type { ThumbSwitchDelta } from '@/types/keyboardTypes.thumbDeltas';
import type { KeyboardState } from '../types';
import { isErgonomicMode } from '@/data/shapePresets';
import { wrappedDeg } from '@/data/wrappedDeg';
import { isPcbTierBoard } from '@/data/boardLoader';
import { selectIsPcbRendered } from '../keyboardStore.pcbMode';
import type { LykillSwitchPlacement } from '@/types/lykillBoard.welledLayout';

/** The override fields that are the key's place: the switch's `x`, `y` and `rotationDeg`. */
export const KEY_PLACE_FIELDS = ['placeX', 'placeY', 'placeDeg'] as const;

const UP = new THREE.Vector3(0, 0, 1);

/** A key's place as its override holds it. */
type KeyPlace = Partial<Pick<KeyOverride, 'placeX' | 'placeY' | 'placeDeg'>>;

/** Whether `override` holds a place that moves its key. */
export const hasKeyPlace = (override: KeyPlace | undefined): boolean =>
  (override?.placeX ?? 0) !== 0 || (override?.placeY ?? 0) !== 0 || (override?.placeDeg ?? 0) !== 0;

/** `deg` wrapped and rounded to a millionth, as a switch's rotation is written. */
const writtenDeg = (deg: number): number => Number(wrappedDeg(deg).toFixed(6));

/**
 * The level that owns the moves shown, each with its own record on a key (a move is per engine, like a seat):
 * - `welled`: the welled engine posing a board whose pose the app computes (the Ergonomic mode, no PCB rendered, the
 *   file not setting the pose). A move is the override's six fields, laid after the well pose.
 * - `handPose`: the flat engine with the Hand Pose on (`flatHandPose`) on a board the hand may pose (the app computes
 *   its pose, and it is not a PCB-tier board: the same test the generator's plan pose makes). A move is the override's
 *   `handMove`, laid after the plan pose; the welled pose never reads it.
 * - `place`: every other flat board (the Hand Pose off, a PCB-tier board, a board whose file sets the pose). A move is
 *   the key's place, laid on its switch.
 */
export type MoveLevel = 'welled' | 'handPose' | 'place';

/**
 * The level that owns the moves shown (`MoveLevel`). THE ONE READ of the level for a move's write, its draw, its
 * figure and its reset.
 */
export function moveLevelShown(
  state: Pick<KeyboardState, 'ergonomicMode' | 'useStandardPcb' | 'isCustomErgoUnlocked' | 'flatHandPose'>,
  board: Pick<LykillBoard, 'id' | 'posedBy'> | null,
): MoveLevel {
  if (board === null || fileSetsPose(board)) return 'place';
  if (isErgonomicMode(state.ergonomicMode) && !selectIsPcbRendered(state)) return 'welled';
  return state.flatHandPose && !isPcbTierBoard(board.id) ? 'handPose' : 'place';
}

/**
 * What a flat-level move of one key writes into its override: the shift added to its place (the half's plane) and the
 * turn `turn` (pre-multiplied onto the key's spin) as the spin about the plane's up added to `placeDeg`. The flat plane
 * has no lift and no tilt, so the shift's Z and the turn's swing are not written. `exact` leaves the figures unrounded.
 */
export function keyPlaceWrites(
  current: KeyOverride, shift: THREE.Vector3, turn: THREE.Quaternion, exact = false,
): Pick<KeyOverride, 'placeX' | 'placeY' | 'placeDeg'> {
  const mm = (v: number) => (exact ? v : parseFloat(v.toFixed(3)));
  const deg = (v: number) => (exact ? v : parseFloat(v.toFixed(4)));
  let placeDeg = current.placeDeg || 0;
  if (Math.abs(turn.w) < 1 - 1e-12) {
    const whole = turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, (placeDeg * Math.PI) / 180));
    // `whole` is a swing about an axis in the plane times the spin about up, and its z and w carry the spin alone.
    placeDeg = wrappedDeg((2 * Math.atan2(whole.z, whole.w) * 180) / Math.PI);
  }
  return { placeX: mm((current.placeX || 0) + shift.x), placeY: mm((current.placeY || 0) + shift.y), placeDeg: deg(placeDeg) };
}

/**
 * The move an override makes on the level shown, as the six figures the Edit menu shows and resets: on the welled level
 * the override as it is (its six), on the hand pose level its `handMove` (the six of its own record), on the place
 * level its place read as the offsets in the plane and the spin as the turn about up, with no lift and no tilt.
 */
export function keyMoveViewOf(override: KeyOverride | undefined, level: MoveLevel): KeyOverride | undefined {
  if (!override || level === 'welled') return override;
  if (level === 'handPose') return { ...override, offsetX: 0, offsetY: 0, offsetZ: 0, rotX: 0, rotY: 0, rotZ: 0, ...override.handMove };
  return {
    ...override, offsetX: override.placeX ?? 0, offsetY: override.placeY ?? 0, offsetZ: 0,
    rotX: 0, rotY: 0, rotZ: ((override.placeDeg ?? 0) * Math.PI) / 180,
  };
}

/** The override fields a per-axis reset of the move field `field` takes out on the level shown: the welled level's field itself, the hand pose level's none (its `handMove` is one record: `handMoveWithout` takes the field out), the place level's place on that axis (none for a lift or a tilt, which it has not). */
export function moveFieldsOfAxis(field: keyof ThumbSwitchDelta, level: MoveLevel): (keyof KeyOverride)[] {
  if (level === 'welled') return [field];
  if (level === 'handPose') return [];
  if (field === 'offsetX') return ['placeX'];
  if (field === 'offsetY') return ['placeY'];
  if (field === 'rotZ') return ['placeDeg'];
  return [];
}

/** `override` with the hand pose move's `field` taken out; the move itself goes when it is the last, and the override when nothing is left (undefined). */
export function handMoveWithout(override: KeyOverride, field: keyof KeyHandMove): KeyOverride | undefined {
  const { handMove, ...rest } = override;
  const left: KeyHandMove = { ...handMove };
  delete left[field];
  const next: KeyOverride = Object.keys(left).length > 0 ? { ...rest, handMove: left } : rest;
  return Object.keys(next).length > 0 ? next : undefined;
}

/** `sw` with its key's place laid on: shifted in its plane and turned (the same switch when there is none). */
export function placedSwitch<T extends LykillSwitch | LykillSwitchPlacement>(sw: T, override: KeyPlace | undefined): T {
  if (!hasKeyPlace(override)) return sw;
  return {
    ...sw,
    x: Number((sw.x + (override?.placeX ?? 0)).toFixed(3)),
    y: Number((sw.y + (override?.placeY ?? 0)).toFixed(3)),
    rotationDeg: writtenDeg(sw.rotationDeg + (override?.placeDeg ?? 0)),
  };
}

/**
 * `board` as shown with the keys' places laid on: each switch with a place, and its welled seat, at its shifted and
 * turned place. The same object when no key has one. A key's seat takes the place so the well reads the move from where
 * it reads every key.
 */
export function withKeyPlaces(board: LykillBoard, overrides: Readonly<Record<string, KeyOverride>>): LykillBoard {
  const placed = Object.keys(overrides).filter((id) => hasKeyPlace(overrides[id]));
  if (placed.length === 0) return board;
  const seats = board.welled?.seats;
  const laid = {
    ...board,
    switches: board.switches.map((sw) => placedSwitch(sw, overrides[sw.id])),
    ...(board.welled && seats ? {
      welled: { ...board.welled, seats: Object.fromEntries(Object.entries(seats).map(([id, seat]) => [id, placedSwitch(seat, overrides[id])])) },
    } : {}),
  };
  return withDeletedSwitches(laid, deletedSwitchesOf(board));
}

/** The ids of the keys whose override holds a place: the keys a save writes into their switches. */
export const placedKeyIds = (overrides: Readonly<Record<string, KeyOverride>>): string[] =>
  Object.keys(overrides).filter((id) => hasKeyPlace(overrides[id]));
