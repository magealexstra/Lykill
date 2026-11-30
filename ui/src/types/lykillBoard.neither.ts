/**
 * The board file's neither places (`LykillHandSet.neitherPlaces`): where each "neither" key of a welled board
 * stands, in its hand's anchor.
 *
 * THE ANCHOR is one frame a hand: the thumb cluster's default placement (the posed pointer home with the hand's thumb
 * home, the cluster's drop and push, no saved move), in the half's untented frame (`KeyNode.handAnchor`). A neither key
 * (a key the assignment lists in its hand's `neither`: an encoder, a lone key) stores its place in that frame and rides
 * it rigidly: a hand, profile or pose change that moves the anchor carries the key with it; a key's move, a thumb
 * switch's or the cluster's own move moves nothing. The tent is laid after the ride, the key kept upright through it.
 *
 * Each place carries the anchor it was measured from (`stamp`, absolute, at the hand its set was recorded under,
 * `LykillHandSet.stamp`): at load the anchor is computed again at that hand, and where it is not the stamp the
 * computation changed, so the place is solved again over the new anchor and the key stands where it was saved. A hand
 * with no place of its own for a key borrows one down the chain (`resolveHandSet`) and rides its own anchor.
 *
 * A neither key with no place (a key made neither since the last Save, or a file saved before the places) is placed
 * by the facing-edge rule (`boardWellPose.neither.ts`): its seat's X and Y, its height from the finger keys beside it;
 * the next Save writes that place in the anchor's frame.
 *
 * Pure. Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillStampPose } from './lykillBoard.stamp';

/**
 * One neither key's place: `position` (mm) and `rotationDeg` (an XYZ Euler, degrees) in its hand's anchor's untented
 * frame, and the anchor it was measured from (`stamp`: the anchor in the half's untented frame).
 */
export type LykillNeitherPlace = LykillStampPose & { stamp: LykillStampPose };

/** A neither key's place as the pose reads it: the place alone (the stamp is the load's). */
export type NeitherPlace = LykillStampPose;
