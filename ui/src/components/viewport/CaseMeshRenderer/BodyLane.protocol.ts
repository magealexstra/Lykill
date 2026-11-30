/**
 * BodyLane.protocol.ts -- what crosses between the main thread and a body's worker (`BodyLane.client.ts`,
 * `BodyLane.host.ts`), whatever the body: one job, the body's inputs, and one answer, its build. The wrist rest and
 * the tenting wedge are its two bodies; each names its own input and build.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** The part of every body's build the lane and its hook read: its triangles (three vertices of three numbers each)
 * and, for a failed build, the words of why. Each body's build adds its own fields. */
export type BodyBuild =
  | { state: 'built'; positions: Float32Array }
  | { state: 'failed'; positions: Float32Array; reason: string };

export interface BodyToWorker<I> {
  id: number;
  input: I;
}

/** The job's build; its positions' buffer is transferred. */
export interface BodyFromWorker<B extends BodyBuild> {
  id: number;
  build: B;
}
