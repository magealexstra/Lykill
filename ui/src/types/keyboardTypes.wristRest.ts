/**
 * keyboardTypes.wristRest.ts -- the wrist rest's edge treatment and its pose, the choices the store holds besides its
 * texture and its figures. The Wrist Rest card's options name the edge (`components/studio/plate/types.ts`); the
 * rest's solid reads both.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export type WristRestEdgeStyle = 'none' | 'chamfer' | 'fillet';

/**
 * Where the rest stands, one for the board, as the left half has it; the right half takes it mirrored in X. The rest
 * turns by `angleDeg` (counter-clockwise seen from above) about the middle of its back edge, then moves by the
 * offsets in the half's frame: `offsetXMm` along the case's front (+X), `offsetYMm` toward the user (the half's -Y).
 * No pose is the rest where the case puts it: no turn, no offsets.
 */
export interface WristRestPose {
  angleDeg: number;
  offsetXMm: number;
  offsetYMm: number;
}

/** The wrist rest as a selection: which half's rest is selected in the viewport (session), and the writers of its pose. */
export interface WristRestSelectionState {
  /** The half whose rest is selected; the pose is the board's one, so either half's rest acts on it. */
  selectedWristRest: 'left' | 'right' | null;
  /** Selects a half's rest (letting the keys', parts', feet's and holes' selection go), or none. */
  selectWristRest: (side: 'left' | 'right' | null) => void;
  /** Writes the board's stored pose (the left half's, as stored); `null` unsets it (no pose). One undo step, or part of
   * the open transaction. */
  setWristRestPose: (pose: WristRestPose | null) => void;
}
