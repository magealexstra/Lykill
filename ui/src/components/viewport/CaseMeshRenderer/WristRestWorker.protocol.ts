/**
 * WristRestWorker.protocol.ts -- what a half's rest worker is asked for (`WristRestWorker.ts`,
 * `WristRestWorker.client.ts`): the rest's inputs. The job and its answer are the lane's (`BodyLane.protocol.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { WristRestPose } from '@/types/keyboardTypes.wristRest';
import type { WristRestStartShift } from './WristRestPlan';
import type { WristRestParams } from './WristRestSolid';

/** A rest to build: the settled case's walls' bottom outer loop and floor, in the half's frame, the rest's settings
 * and the half's own pose (mirrored already). */
export interface WristRestJobInput {
  contour: ReadonlyArray<{ x: number; y: number }>;
  floorZ: number;
  /** How high the case's wall stands over the floor at its front, mm; `null` where the case gave none. */
  caseFrontHeightMm: number | null;
  params: WristRestParams;
  pose: WristRestPose;
  /** Where the rest starts across the case's width: 0 one rest centred, -1 and 1 the pair's left and right. */
  startShift: WristRestStartShift;
}
