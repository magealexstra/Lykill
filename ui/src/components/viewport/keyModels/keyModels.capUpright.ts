/**
 * A keycap is fitted upright to the board whichever way its switch is turned: a switch's stem takes a cap either
 * way round, and a PCB often places its switches half a turn about. The cap, and the legend printed on it, take one
 * of two turns on the stem: as the switch stands, or half a turn from it, whichever puts the bottom of the legend
 * nearer the board's near edge. A key up to a quarter turn from upright follows its switch; past that the cap is
 * turned back.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';

/** How far past a quarter turn a key must stand before its cap is turned: slack for a key set exactly sideways. */
const QUARTER_TURN_SLACK = Math.sin(THREE.MathUtils.degToRad(0.5));

const keyUp = new THREE.Vector3();
const keyTurn = new THREE.Euler();

/**
 * The cap's turn about the stem, radians: 0, or half a turn when the key's own up, laid on the board's plane, points
 * more than a quarter turn away from the board's up (+Y of the half's frame). `rotation` is the key's turn in that
 * frame, as its group takes it.
 */
export function capUprightTurnRad(rotation: readonly [number, number, number]): number {
  keyUp.set(0, 1, 0).applyEuler(keyTurn.set(rotation[0], rotation[1], rotation[2]));
  return keyUp.y < -QUARTER_TURN_SLACK ? Math.PI : 0;
}
