/**
 * TentBodyWorker.protocol.ts -- what a half's wedge worker is asked for and answers with (`TentBodyWorker.ts`,
 * `TentBodyWorker.client.ts`): the wedge's inputs and its build. The job and its answer are the lane's
 * (`BodyLane.protocol.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { TentBodyInput } from '../enclosure/tentBody';

/** A wedge to build: everything `buildTentBody` reads, plain data. */
export type TentBodyJobInput = TentBodyInput;

/** A wedge as built: its triangles (three vertices of three numbers each, in the desk frame) and the height of its
 * bottom, or the words of why it was not built, with no triangles. */
export type TentBodyBuild =
  | { state: 'built'; positions: Float32Array; deskZ: number }
  | { state: 'failed'; positions: Float32Array; reason: string };
