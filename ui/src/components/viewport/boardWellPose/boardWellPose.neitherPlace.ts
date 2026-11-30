/**
 * A neither key on its hand's anchor (`lykillBoard.neither.ts`): the anchor's frame, a key's place in it and back, and
 * each board file's places as its load held them.
 *
 * THE ANCHOR of a welled hand is the thumb cluster's default placement in the half's untented frame: the primary thumb
 * as the cluster stands with no per-key move, after its drop, push and the hand's own move (the point the cluster's
 * move turns about), with that key's turn; on a hand with no primary, the mean of the cluster's keys with the turn of
 * its first key by id; on a hand whose cluster the pose does not place, the posed pointer home key, unturned. The
 * user's cluster move and every saved move are not in it, so a key's move, a thumb switch's move or the cluster's move
 * moves no key that rides it.
 *
 * A neither key with a place stands at the anchor's pose with its place laid on (`poseOnAnchor`), before the tent;
 * a Save reads the place back off the key as it stands (`placeOnAnchor`).
 *
 * THE HELD PLACES: a board file's places under a hand as its load held them (`holdNeitherPlaces`, the load's re-solve
 * where the anchor under a place changed), kept by the file's own object and the hand; every read of them
 * (`neitherPlacesOf`) gives the held places, else the active set's chain's.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { LykillBoard, NeitherPlace } from '@/types/lykillBoard';
import type { WellPose } from '@/types/keyboardTypes.poseStages';
import type { LykillHandSetId } from '@/types/lykillBoard.handSets';
import { resolvedHandSetOf } from '@/stores/keyboardStore/keyboardStore.handSets';

const DEG = 180 / Math.PI;

/** A pose's matrix: its turn (XYZ Euler, radians), then its position. */
export function poseMatrix(pose: WellPose): THREE.Matrix4 {
  return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...pose.rotation, 'XYZ')).setPosition(...pose.position);
}

/** A place's matrix (degrees). */
export function placeMatrix(place: NeitherPlace): THREE.Matrix4 {
  return poseMatrix({ position: place.position, rotation: [place.rotationDeg[0] / DEG, place.rotationDeg[1] / DEG, place.rotationDeg[2] / DEG] });
}

/** The pose a matrix holds (no scale). */
export function poseOfMatrix(m: THREE.Matrix4): WellPose {
  const p = new THREE.Vector3().setFromMatrixPosition(m);
  const e = new THREE.Euler().setFromRotationMatrix(m, 'XYZ');
  return { position: [p.x, p.y, p.z], rotation: [e.x, e.y, e.z] };
}

/** The place a matrix holds, mm and degrees. */
function placeOfMatrix(m: THREE.Matrix4): NeitherPlace {
  const pose = poseOfMatrix(m);
  return { position: pose.position, rotationDeg: [pose.rotation[0] * DEG, pose.rotation[1] * DEG, pose.rotation[2] * DEG] };
}

/** A key at `place` on `anchor`: its pose in the half's frame. */
export function poseOnAnchor(anchor: WellPose, place: NeitherPlace): WellPose {
  return poseOfMatrix(poseMatrix(anchor).multiply(placeMatrix(place)));
}

/** A key's place on `anchor`, from its pose in the half's frame (the inverse of `poseOnAnchor`). */
export function placeOnAnchor(anchor: WellPose, pose: WellPose): NeitherPlace {
  return placeOfMatrix(poseMatrix(anchor).invert().multiply(poseMatrix(pose)));
}

/** A place measured on the anchor `then` (a place's stamp), solved again over the anchor `now` so the key stands where it did. */
export function placeOverAnchor(place: NeitherPlace, then: NeitherPlace, now: NeitherPlace): NeitherPlace {
  return placeOfMatrix(placeMatrix(now).invert().multiply(placeMatrix(then)).multiply(placeMatrix(place)));
}

/** Each board file's places as its load held them, per hand, by the file's own object. */
const heldByBoard = new WeakMap<object, Map<LykillHandSetId, Readonly<Record<string, NeitherPlace>>>>();

/** Records `places` as `board`'s neither places under hand `hand` for every read of them (the load's hold, once per
 * board file and hand). */
export function holdNeitherPlaces(board: LykillBoard, hand: LykillHandSetId, places: Readonly<Record<string, NeitherPlace>>): void {
  const byHand = heldByBoard.get(board) ?? new Map<LykillHandSetId, Readonly<Record<string, NeitherPlace>>>();
  byHand.set(hand, places);
  heldByBoard.set(board, byHand);
}

/** The places of a board file with none. */
const NO_PLACES: Readonly<Record<string, NeitherPlace>> = {};

/**
 * `board`'s neither places under hand `hand` as the pose reads them: the load's held places, else the places the
 * active set's chain gives (`resolvedHandSetOf`: each entry from the first set of the chain that holds it, the place
 * alone, the stamp left off); none for a board with no file or none in its chain.
 */
export function neitherPlacesOf(board: LykillBoard | null, hand: LykillHandSetId): Readonly<Record<string, NeitherPlace>> {
  if (!board) return NO_PLACES;
  const held = heldByBoard.get(board)?.get(hand);
  if (held) return held;
  const picks = Object.entries(resolvedHandSetOf(board, hand).neitherPlaces);
  if (picks.length === 0) return NO_PLACES;
  const places = Object.fromEntries(picks.map(([id, p]) => [id, { position: p.value.position, rotationDeg: p.value.rotationDeg }]));
  holdNeitherPlaces(board, hand, places);
  return places;
}
