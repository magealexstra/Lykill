/**
 * The Ergonomics tent a posed key carries (`KeyNode.handTent`): the turn through a pivot, the tent about board Y and
 * then the tilt about board X, that took the hand's frame to the pose as shown. `boardWellPose.tent.ts` makes and
 * applies it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** A point or an XYZ Euler rotation, mm or radians. */
export type Vec3 = [number, number, number];

/** What a tented pose carries (`KeyNode.handTent`): the turn that took the hand's frame to the pose as shown, about
 * `pivot`: by `aboutYRad` about board Y (the tent), then by `aboutXRad` about board X (the tilt). The plate is built in
 * the hand's frame and turned back by it (`sculptedPlate.tent.ts`). */
export interface HandTent {
  aboutYRad: number;
  aboutXRad: number;
  pivot: Vec3;
}
