/**
 * One key's app-side overrides over the board file (`KeyboardState.keyOverrides`): its cap, its move, and the part and
 * socket chosen in the app; and the fingers a key can be assigned to (`FingerScope`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeycapProfile } from './keyboardTypes.catalogEnums';
import type { LykillKeyPart, LykillKeySocket } from './lykillBoard.keyPart';

export type FingerScope = 'pinky' | 'ring' | 'middle' | 'pointer' | 'thumb';

/** A key's move after a pose: a shift (mm) and a turn (radians) about its own centre, any absent read as zero. */
export interface KeyHandMove {
  offsetX?: number;
  offsetY?: number;
  offsetZ?: number;
  rotX?: number;
  rotY?: number;
  rotZ?: number;
}

export interface KeyOverride {
  profile?: KeycapProfile;
  unitWidth?: number;
  /** The cap's size along the column (the picker's cap size; the other axis stays 1). */
  unitHeight?: number;
  /** The welled level's move of the key alone, laid on its placed pose after the pose is solved: a shift and a turn
   * about its own centre. Only the welled engine applies it; the flat engine's moves are `handMove` (Hand Pose on) and
   * `placeX`, `placeY` and `placeDeg` (Hand Pose off). */
  offsetX?: number;
  offsetY?: number;
  offsetZ?: number;
  rotX?: number;
  rotY?: number;
  rotZ?: number;
  /** The flat engine's move with the Hand Pose off: the shift (mm, in the half's plane) and the spin (degrees about the plane's up) the user
   * gave the key: the switch's own `x`, `y` and `rotationDeg` as shown, laid on the file's by `withKeyPlaces`, and what
   * a save writes there. No other level applies it. */
  placeX?: number;
  placeY?: number;
  placeDeg?: number;
  /** The Hand Pose's move of the key on the flat engine: the same six figures as the welled level's move, its own
   * record. It is laid on the key after the flat plan pose (`overridesOfLevel`) and a save writes it as the file's
   * `handPoseMoves`. The welled pose never reads it, and the welled move above is never read by the flat plan pose. */
  handMove?: KeyHandMove;
  /** The key's part and socket, chosen in the app; over the board file's `LykillSwitch.part` / `socket`, both
   * together. `null`: cleared back to the board's, the file's two read as absent and a save removes them
   * (`keyPartFieldsOf`, `keyModels.keyPart.ts`). */
  part?: { id: LykillKeyPart; socket: LykillKeySocket } | null;
}
