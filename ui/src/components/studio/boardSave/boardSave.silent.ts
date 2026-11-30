/**
 * boardSave.silent -- THE FIELDS A FILE LEAVES OUT stay out at a Save, unless the user changed them. A field the file
 * carries is written as the store holds it, a figure the open raised to the stack's floors as raised. A field it leaves
 * out is filled at the open (a pose knob from the profile or the store's default, a case knob from the store's initial
 * one held to the floors on either engine, `caseHeldOnOpen`), and a Save writes it only where the store's value differs
 * from what an open of the written file would fill it with now: a value the board merely opened at, its floor among
 * them, is never frozen into the file. The floors on a saved figure are the flat engine's: a board shown on the
 * sculpted engine opens with its saved flat knobs as saved, so its Save writes them as saved unless the user changed
 * them (entering the flat engine holds them, and says so).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillPoseDefaults } from '@/types/lykillBoard';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import { poseDefaultsOfState, poseFieldsFor, profileOfBoard } from '@/stores/keyboardStore/keyboardStore.poseDefaults';
import { type BoardFields, caseBlockOfState, caseFieldsOfBoard } from '@/stores/projectStore.fields';
import { caseHeldOnOpen } from '@/stores/keyboardStore/keyboardStore.floorClamps';
import { INITIAL_KEYBOARD_STATE } from '@/stores/initialKeyboardState';

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** The pose-default fields an open fills where the file leaves them out, each with the store field it fills. */
const FILLED_POSE_FIELDS = [
  ['tentDeg', 'ergonomicsTentingDeg'], ['rowGapMm', 'rowGapMm'], ['columnGapMm', 'columnGapMm'],
] as const;

/**
 * The pose defaults a Save writes (`poseDefaultsOfState`), less each filled field the file leaves out whose value is
 * what an open of the written block fills it with: the tent's declared default, and the gaps of the profile the written
 * block opens with (the profile it names, else its hand size preset, else the profile in hand), else the store's.
 * `saveAs`: a Save As, which writes the hand in use as the default flag (`handSetFlagToSave`).
 */
export function poseDefaultsToSave(k: KeyboardState, board: LykillBoard, saveAs: boolean): LykillPoseDefaults {
  const written: LykillPoseDefaults = poseDefaultsOfState(k, board.poseDefaults, saveAs);
  const base = board.poseDefaults ?? {};
  const silent: LykillPoseDefaults = { ...written };
  for (const [field] of FILLED_POSE_FIELDS) if (!(field in base)) delete silent[field];
  const reopened = { ...board, poseDefaults: silent };
  const filled = poseFieldsFor(reopened, { skraId: profileOfBoard(reopened) ?? k.skraId });
  for (const [field, key] of FILLED_POSE_FIELDS) {
    if (!(field in base) && same(k[key], filled[key])) delete written[field];
  }
  return written;
}

/**
 * The case block a Save writes: every field the file's `case` block carries, as the store holds it (a figure the open
 * raised, as raised); each field it leaves out only where the store's value differs from the open's fill (the store's
 * initial one held to the floors, `caseHeldOnOpen`, as the open of the board shown reads them). Undefined where the
 * file has no block and nothing differs: none is written.
 */
export function caseBlockToSave(k: KeyboardState, board: LykillBoard): BoardFields | undefined {
  const state = caseBlockOfState(k) as Record<string, unknown>;
  const fileBlock = (board.case ?? {}) as Record<string, unknown>;
  const opened = { ...k, ...caseFieldsOfBoard(board.case, INITIAL_KEYBOARD_STATE) };
  const filled = { ...opened, ...caseHeldOnOpen(opened, board) } as unknown as Record<string, unknown>;
  const block = Object.fromEntries(Object.entries(state).filter(([key, value]) => key in fileBlock || !same(value, filled[key])));
  return board.case === undefined && Object.keys(block).length === 0 ? undefined : block as BoardFields;
}
