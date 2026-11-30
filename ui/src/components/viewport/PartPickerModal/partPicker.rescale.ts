/**
 * partPicker.rescale -- the bake of a switch change, for any board, when the picker's "Use switch spacing" checkbox
 * (`remapToSwitchPitch`) is on. The file records the switch, never the cap. With the checkbox on, a switch picked in the
 * picker moves every key to the new switch's pitch as a view (`pitchScaleOf`); the bake is what a save then writes: every
 * key re-pitched from the pitch of the switch the file names to the picked switch's, by the app's own maths
 * (`withPitchScaledBoard`: the matrix about the body origin, each thumb cluster in its own frame), the board's welled
 * seats and thumb shapes with them, and the file's `hardware.switchCompatibility` set to the picked switch, so a file is
 * always at the pitch of the switch it names and carries no cap. A cap picked moves nothing in the file: its push-out
 * stays a view over the positions. With the checkbox off a switch change moves nothing and the file keeps its switch.
 *
 * A PCB-tier board, and a board whose file sets the pose (`fileSetsPose`: the pitch reading, `pitchScaleOf`), is never
 * re-pitched: the switch changes, the positions do not.
 *
 * Pure but for the read of the keyboard store's switch and checkbox. Strictly zero emojis. 100% strict TypeScript.
 */

import { fileSetsPose, type LykillBoard, type LykillSwitchCompatibility } from '@/types/lykillBoard';
import { withWelledThumbShape } from '@/types/lykillBoard.welled';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { isPcbTierBoard } from '@/data/boardLoader';
import { nativeSwitchOf } from '@/data/boardSwitchStandard';
import { isUnitScale, pitchRatio, switchPitchMm, withPitchScaledBoard } from '@/data/keyPitch';
import { type AssignWork, workToAssignment } from '@/components/studio/edit/EditAssign.work';
import type { LykillPlacements, LykillSwitchPlacement, LykillThumbShapes } from '@/types/lykillBoard.welledLayout';

/** What a save writes for a switch change: the positions and seats at the picked switch, and the switch itself. */
export interface SwitchBake {
  /** Every key's flat position at the picked switch's pitch. */
  placements: LykillPlacements;
  /** The board's welled seats at that pitch; absent for a board with no welled layout (the server seats it from the placements). */
  seats?: Record<string, LykillSwitchPlacement>;
  /** The board's own welled thumb shapes at that pitch; absent when it has none. */
  thumbShapes?: LykillThumbShapes;
  /** The file's switch list: the picked switch alone. */
  switchCompatibility: LykillSwitchCompatibility[];
}

const trim = (v: number): number => Math.round(v * 1000) / 1000;

/**
 * The bake of the switch picked in the picker for `board` (the file's keys with the user's adds, its welled layout as the
 * file has it), under the assignment `work` the save writes (the clusters the scale reads) and the board's own thumb
 * `shapes`; null when nothing is baked: the checkbox is off, the board is never re-pitched, or the picked switch has
 * the pitch of the file's own.
 */
export function bakeSwitchChange(board: LykillBoard, work: AssignWork, shapes: LykillThumbShapes | undefined): SwitchBake | null {
  const k = useKeyboardStore.getState();
  if (!k.remapToSwitchPitch || isPcbTierBoard(board.id) || fileSetsPose(board)) return null;
  const to = k.switchType;
  const scale = pitchRatio(switchPitchMm(to), switchPitchMm(nativeSwitchOf(board)));
  if (isUnitScale(scale)) return null;
  const scaled = withPitchScaledBoard(withWelledThumbShape({ ...board, assignment: workToAssignment(work) }, shapes), scale);
  const seats = board.welled ? scaled.welled?.seats : undefined;
  return {
    placements: Object.fromEntries(scaled.switches.map((sw) => [sw.id, { x: trim(sw.x), y: trim(sw.y), rotationDeg: sw.rotationDeg }])),
    ...(seats ? {
      seats: Object.fromEntries(Object.entries(seats).map(([id, seat]) => [id, { x: trim(seat.x), y: trim(seat.y), rotationDeg: seat.rotationDeg }])),
    } : {}),
    ...(scaled.welled?.thumbShape ? { thumbShapes: scaled.welled.thumbShape } : {}),
    switchCompatibility: [to],
  };
}
