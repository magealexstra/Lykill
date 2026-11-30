/**
 * The thumb adjustments over a solved home: one key's or one cluster's rigid move, and one board's set of them. The
 * store keeps one set per board (`keyboardTypes.thumbPlacement.ts`); a welled board file saves it
 * (`LykillWelledLayout.thumb`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** One rigid adjustment: translation in mm, rotation in radians as an XYZ Euler that is
 * pre-multiplied onto the home orientation about the key's own centre
 * (about the primary for a cluster move) -- the same composition the
 * viewport gizmo measures a drag in (`end * start^-1`). A cluster move is in the HALF (board) frame, over the
 * cluster as the push leaves it; a switch's own move on a posed cluster is in the half's flat frame its shape is
 * built in, laid before the anchor (`fingerColumnKinematics.thumbAssembly.adjust.ts`). */
export interface ThumbSwitchDelta {
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
}

/**
 * One board's thumb set (see `thumbSwitchDeltas` above): the per-switch moves, the cluster move per side, and the
 * cluster's tilt. `clusterTiltDeg` is the board's own (the pose input that turns the thumb keys toward the palm,
 * degrees off vertical, 0 to 35): only the board's set (`boardThumbMoves`, the file's `welled.thumb`) carries it, never
 * the user's moves laid over it. Absent, the board is at the tilt's declared value.
 */
export interface ThumbBoardAdjustments {
  switches: Record<string, ThumbSwitchDelta>;
  clusterBySide: Partial<Record<'left' | 'right', ThumbSwitchDelta>>;
  clusterTiltDeg?: number;
}
