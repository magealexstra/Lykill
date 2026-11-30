/**
 * The board's pose defaults in the store: the one action that returns the project to them.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export interface PoseDefaultsActions {
  /**
   * Reset to Board Defaults: the board's knobs (tent, tilt) back at the active board's `poseDefaults`, the
   * profile it opens with selected (the skra it names, else its hand size; when it has either), the person's settings
   * (the extended mode, the gaps, the disparities, the arc offsets) back at the selected profile's, and the board's
   * welled moves (the finger moves and the thumb
   * moves) back at the file's; one undo step. Nothing is pushed when nothing differs, or
   * when no board is loaded.
   */
  resetToBoardDefaults: () => void;
}
