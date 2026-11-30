/**
 * The persisted record of one edited loop's dots (the plate outline's or the wall bottom's, flat or sculpted): the
 * key of the derivation the dots were made on, and each dot's offset. The store keeps it per half; `shellEdits`
 * applies it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/**
 * One dot's offset. `t` in [0, 1) is the normalised arc-length position on the derived loop, measured
 * CCW from the loop's canonical start (`shellEdits.apply.ts`). The offset is in the loop's local frame
 * at `t`, so it rides along when the loop re-derives:
 *   - `d >= 0`, mm along the outward normal. Outward only: an inward drag stops at the derived loop.
 *   - `s`, mm along the tangent, positive CCW in the canonical frame. On a right half (`mirrorX`) the
 *     canonical frame is the left's mirror, so the same `s` is the mirrored move. Absent means 0: a
 *     normal-only drag writes `{ t, d }`.
 */
export interface LoopDisplacement {
  t: number;
  d: number;
  s?: number;
}

/** The persisted edit record for one loop. */
export interface LoopEdits {
  derivationKey: string;
  displacements: LoopDisplacement[];
}
