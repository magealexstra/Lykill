/**
 * Candidate Adjacency Calculation Engine -- where the delete button stands.
 *
 * The add arrows are PINNED to the selection's open faces (one pitch out on a face, `AdjacencyOverlay.freeDirections.ts`)
 * and never move. The delete is the one that moves: its home is a CORNER of a key, diagonal, outside the key's own
 * footprint and outside every arrow seat, and never over a neighbour's key (the raycaster would pick the neighbour's
 * larger hit area over the button's sphere). A corner is `pitch + CORNER_MARGIN_MM` out on each axis of the key's own
 * frame, so it clears the four face seats (one pitch out on one axis, none on the other) by one pitch along the other.
 * The corners are tried in a fixed order, so the home never jumps between frames; with every corner taken the delete
 * stands straight up over the key's own footprint, which no neighbour can coincide with. The viewport's screen-space
 * fit (`AdjacencyOverlay.placement.ts`) runs after this as the last guard only.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { KeyNode } from '@/types/keyboardTypes';
import { computePinnedPosition } from './adjacencySolver.geometry';
import { PitchMm } from '@/data/keyPitch.footprints';

/**
 * Two buttons, or a button and a neighbour key, overlap when their centres are nearer than this on both axes of a key's
 * frame: two hit spheres of 0.65 x the 13 mm button scale are 16.9 mm apart at touching, and a key's half-footprint
 * (about 9 mm) plus a sphere is about 17.5.
 */
const OVERLAP_SPAN_MM = 17.0;
/** How far past one pitch a corner stands, so a corner clears the face seats by more than the overlap span. */
const CORNER_MARGIN_MM = 1.5;
/** Height over the key's own footprint when every corner is taken. */
const STRAIGHT_UP_MM = 18.0;

/** A corner of a key in its own frame: the sign of its offset along x and along y. */
type CornerSigns = readonly [sx: number, sy: number];

/** What the delete's home reads of a key, or of any body it must clear (a craft's part): its id, its centre and its
 * turn. */
export type DeleteHomeNode = Pick<KeyNode, 'keyId' | 'position' | 'rotation'>;

/** A key and the corners tried on it, in order. */
interface DeleteHomeTry {
  anchor: DeleteHomeNode;
  corners: readonly CornerSigns[];
}

/** `world` in `anchor`'s own frame, in plan (x, y). */
function toAnchorFrameXY(anchor: DeleteHomeNode, world: readonly [number, number, number]): [number, number] {
  const rot = anchor.rotation;
  const inverse = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'XYZ')).invert();
  const diff = new THREE.Vector3(
    world[0] - anchor.position[0], world[1] - anchor.position[1], world[2] - anchor.position[2],
  ).applyQuaternion(inverse);
  return [diff.x, diff.y];
}

/** The fixed corner order of a key: below before above, the outboard side before the inboard one. */
export function keyCornerOrder(side: 'left' | 'right'): readonly CornerSigns[] {
  const out = side === 'left' ? -1 : 1;
  return [[out, -1], [-out, -1], [out, 1], [-out, 1]];
}

/**
 * The delete's home: the first free corner of the first try that has one, else straight up over the first try's key. `nodes`: every key of the half. `seats`: world positions the arrows stand at
 * that the corners must also clear beyond the selected key's own face seats, which the corners clear by construction
 * (the thumb cluster's plus buttons on T1's faces). `liftMm`: the height over the key.
 */
export function chooseDeleteHome(
  tries: readonly [DeleteHomeTry, ...DeleteHomeTry[]],
  nodes: readonly DeleteHomeNode[],
  pitch: PitchMm,
  liftMm: number,
  seats: ReadonlyArray<readonly [number, number, number]>,
): [number, number, number] {
  for (const { anchor, corners } of tries) {
    const others = nodes.filter((n) => n.keyId !== anchor.keyId).map((n) => toAnchorFrameXY(anchor, n.position));
    const seatXY = seats.map((s) => toAnchorFrameXY(anchor, s));
    for (const [sx, sy] of corners) {
      const cx = sx * (pitch.x + CORNER_MARGIN_MM);
      const cy = sy * (pitch.y + CORNER_MARGIN_MM);
      const taken = [...others, ...seatXY].some(([x, y]) => Math.abs(x - cx) < OVERLAP_SPAN_MM && Math.abs(y - cy) < OVERLAP_SPAN_MM);
      if (!taken) return computePinnedPosition(anchor.position, anchor.rotation, [cx, cy, liftMm]);
    }
  }
  const { anchor: first } = tries[0];
  return computePinnedPosition(first.position, first.rotation, [0, 0, STRAIGHT_UP_MM]);
}
