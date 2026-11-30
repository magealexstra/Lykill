/**
 * craftBox.frames -- where each panel of a craft stands in the scene, as the matrix that carries its own plane (x right,
 * y up as seen from outside, z the outward normal, the origin at the centre of its outer face; `types/lykillSmid.ts`)
 * into the world. World: right-handed, Z up, mm, the box centred on x and y with its sides standing on z 0.
 *
 * BOX FLAT lays the net on the ground, the way a box unfolds: the top in the middle, the front and back along its edges
 * in y, the left and right along its edges in x, each with its outer face up and its edge toward the top, and a gap of
 * one panel thickness between each and the top: the width of the fold, so the panels read as separate parts that are
 * joined after printing. BOX stands them assembled by the edge rule (`data/smidLoader.extent.ts`): the four sides upright
 * on the footprint's edges with their outer faces out, the top resting on them with its outer face up.
 *
 * The corner blocks are the front's and the back's, built on them. The baseplate is a body of its own: assembled, it lies inside
 * the walls where it is built; in the net it lies beyond the right panel in the row of the top and the sides (it covers
 * the top's footprint less the walls, so it is the one panel that reads beside the top), turned over to show its
 * underside.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { SMID_PANEL_THICKNESS_MM, smidFaceExtentOf } from '@/data/smidLoader.extent';
import { SMID_BASEPLATE_TOP_MM } from '@/data/smidLoader.blocks';
import type { LykillSmid, SmidBoxFace } from '@/types/lykillSmid';

/** The gap between a side and the top in the net, mm: one panel thickness. */
const NET_GAP_MM = SMID_PANEL_THICKNESS_MM;

/** The matrix with columns `x`, `y` and `z` (the panel's axes in the world) and origin `at`. */
function frameOf(x: THREE.Vector3Tuple, y: THREE.Vector3Tuple, z: THREE.Vector3Tuple, at: THREE.Vector3Tuple): THREE.Matrix4 {
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)).setPosition(...at);
}

/**
 * The net: every panel flat with its outer face up. A side's y points at the top, so seen from above the front (below the
 * top) stands as it is, the back (above it) is turned half a turn, the left a quarter turn clockwise and the right a
 * quarter turn counter-clockwise.
 */
export function netFrameOf(craft: LykillSmid, face: SmidBoxFace): THREE.Matrix4 {
  const { lengthMm: length, widthMm: width } = craft.size;
  const { yMm: sideHeight } = smidFaceExtentOf(craft, face);
  const outsetY = width / 2 + NET_GAP_MM + sideHeight / 2;
  const outsetX = length / 2 + NET_GAP_MM + sideHeight / 2;
  switch (face) {
    case 'top': return frameOf([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]);
    case 'front': return frameOf([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, -outsetY, 0]);
    case 'back': return frameOf([-1, 0, 0], [0, -1, 0], [0, 0, 1], [0, outsetY, 0]);
    case 'left': return frameOf([0, -1, 0], [1, 0, 0], [0, 0, 1], [-outsetX, 0, 0]);
    case 'right': return frameOf([0, 1, 0], [-1, 0, 0], [0, 0, 1], [outsetX, 0, 0]);
  }
}

/**
 * The assembled box. The sides stand from z 0 to the box's height with their outer faces on the footprint's edges and
 * their bodies inside it; the top lies on them, its outer face up at the height plus its own thickness.
 */
export function assembledFrameOf(craft: LykillSmid, face: SmidBoxFace): THREE.Matrix4 {
  const { lengthMm: length, widthMm: width } = craft.size;
  const height = craft.kind === 'box' ? craft.size.heightMm : 0;
  switch (face) {
    case 'top': return frameOf([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, height + SMID_PANEL_THICKNESS_MM]);
    case 'front': return frameOf([1, 0, 0], [0, 0, 1], [0, -1, 0], [0, -width / 2, height / 2]);
    case 'back': return frameOf([-1, 0, 0], [0, 0, 1], [0, 1, 0], [0, width / 2, height / 2]);
    case 'left': return frameOf([0, -1, 0], [0, 0, 1], [-1, 0, 0], [-length / 2, 0, height / 2]);
    case 'right': return frameOf([0, 1, 0], [0, 0, 1], [1, 0, 0], [length / 2, 0, height / 2]);
  }
}

/**
 * The net's baseplate: beyond the right panel, in the row of the top and the sides, turned over (half a turn about x) so
 * its underside, with the screw recesses and the feet's pockets, faces up as every panel's outer face does. It is built
 * with its top face `SMID_BASEPLATE_TOP_MM` up, so turned over and raised by that it lies on the ground.
 */
export function netBaseplateFrameOf(craft: LykillSmid): THREE.Matrix4 {
  const { lengthMm: length } = craft.size;
  const height = craft.kind === 'box' ? craft.size.heightMm : 0;
  const x = length + height + 2 * NET_GAP_MM;
  return frameOf([1, 0, 0], [0, -1, 0], [0, 0, -1], [x, 0, SMID_BASEPLATE_TOP_MM]);
}
