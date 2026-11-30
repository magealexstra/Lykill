/**
 * boardWellPose.reflect -- the reflection of a left-hand pose into a right hand's (and back): x negated, the roll and
 * every heading negated. The thumb's mirror reads it, and so does the board-halves rewrite (`data/boardHalves/`),
 * which is why it stands in a file of its own with relative imports only (the board write endpoint, node side, imports it).
 */

import type { WellPose } from '../../../types/keyboardTypes.poseStages';

/** A left-hand pose reflected through the board's YZ plane. For a pose,
 * `M * R * M` (M = diag(-1, 1, 1)) keeps an X rotation's sign and flips Y and
 * Z -- so the normal's pitch (about X) carries over unchanged and its roll
 * (about Y) and every heading mirror, which is what a right hand's thumb is. */
export function reflectPose(pose: WellPose): WellPose {
  return {
    position: [-pose.position[0], pose.position[1], pose.position[2]],
    rotation: [pose.rotation[0], -pose.rotation[1], -pose.rotation[2]],
  };
}
