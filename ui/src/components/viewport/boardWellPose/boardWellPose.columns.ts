/**
 * The home columns' roll and an extended column's home column, for `boardWellPose`. How an extended column stands
 * beside its parent (Edge Meet) is in `boardWellPose.extended.ts`. A key's column is the one it declares (its
 * assignment's); none is guessed from its place in the matrix.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { FingerKey } from '@/data/handKinematics/handKinematics.types';
import { HOME_COLUMN_OF_FINGER, extendedFingerOf, type AnatomicalColumnType } from '@/types/keyboardTypes.anatomicalColumn';

const DEG2RAD = Math.PI / 180;

/**
 * The home columns' side roll, degrees, about board Y (left-hand sign: a positive roll tilts the key face toward the
 * thumb, +X). A key faces the way the fingertip arrives, and a home column is struck by curling with the knuckles
 * level, so the pointer and middle carry none; the pinky carries 7, the least that lets the walls pass its socket's
 * bottom corner where it stands high over the ring (measured on the lily58-pro-handwired at Medium: 6.5 pinches, 7
 * clears; the ring's own tilt does not move it); the ring leans 2.5 toward the middle finger's column. An extended
 * column is posed at its finger's and then moved by Edge Meet (`boardWellPose.extended.ts`).
 */
const HOME_PINKY_ROLL_DEG = 7;
const HOME_RING_ROLL_DEG = 2.5;

/** A column's home roll, radians, by its finger (`HOME_PINKY_ROLL_DEG`, `HOME_RING_ROLL_DEG`); an extended column
 * is posed at its finger's before Edge Meet moves it. */
export function homeColumnRollRad(finger: FingerKey | undefined): number {
  return finger === 'pinky' ? HOME_PINKY_ROLL_DEG * DEG2RAD : finger === 'ring' ? HOME_RING_ROLL_DEG * DEG2RAD : 0;
}

/** The home column an extended column extends from, its "primary": `pi` for `xpi...`, `po` for `xpo...`. Also the
 * key that column's own maps are keyed by (`WellParams.columnXOffsetMm` and friends key on the resolved
 * `AnatomicalColumnType`), so it doubles as the lookup key for the primary's placed X. `undefined` for a home column. */
export function primaryColumnKeyFor(anatomicalCol: AnatomicalColumnType | undefined): 'pi' | 'po' | undefined {
  const finger = extendedFingerOf(anatomicalCol);
  return finger === undefined ? undefined : HOME_COLUMN_OF_FINGER[finger];
}
