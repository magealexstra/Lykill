/**
 * Can a board's key field be curved?
 *
 * A board is curved from its finger assignment and from nothing else; the verdict reads the assignment of the board it
 * is handed, so a board open in the session is handed with its assignment as shown (`withShownAssignment`), and a
 * board as it arrived in a project file is handed as it is. A board that carries an
 * assignment is curvable, however much of it is made, and is welled when the well is asked: what the assignment lacks
 * (a pointer column, a home key in a finger column, a key in no group) is named in the collisions bar
 * (`assignmentGapsNamedOf`).
 * A board with none is shown flat, and says why. A `flatOnly` board, and one body
 * whose assignment names two hands, are flat only whatever else they carry. A board whose file sets the
 * pose (`fileSetsPose`, the generator dactyls among them) takes its shape from its file, never from the
 * well, and keeps the grid verdict below.
 *
 * The verdict is separated at selection rather than fudged at render time: a board that cannot curve
 * greys out the Ergonomic mode. Nothing silently produces a wrong shape.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

// A relative path: the dev server loads this file for its config, where the `@/` alias does not resolve.
import { fileSetsPose, type LykillBoard } from '../types/lykillBoard';
import { carriesAssignment } from './boardLoader.assignment';
import type { LykillSide } from '../types/lykillBoard.side';

/** The reason a board with no saved assignment gives. */
const NOT_ASSIGNED_REASON =
  'This board has no saved finger assignment, so it is shown flat. '
  + 'Assign its keys to fingers with Homing and save, and it can take a key well.';

/**
 * No keyboard half has more than about six rows. A larger count does not mean a
 * tall board; it means column assignment failed and rows absorbed the keys --
 * `reviung61` emits 3 columns by 41 rows for 61 keys.
 */
const MAX_PLAUSIBLE_ROWS = 8;

/** The reason a board whose file says `flatOnly` gives. */
const FLAT_ONLY_REASON = 'This board is flat only: its file says it is never welled.';

/** The reason a one-body board whose assignment names two hands gives (the unibody rule). */
const UNIBODY_TWO_HANDS_REASON =
  'This board is one body for two hands, so it is flat only: a key well is one hand\'s, on a body of its own.';

/** Whether the board is one body for two hands: a single body whose assignment names a left and a right hand. */
function isOneBodyTwoHands(board: Pick<LykillBoard, 'topology' | 'assignment'>): boolean {
  const hands = board.assignment?.hands;
  return board.topology.bodies.length === 1 && Boolean(hands?.left && hands.right);
}

/**
 * Why a board is flat only, or null when it is not: its file says `flatOnly`, or (the unibody
 * rule, no field) it is one body and its assignment names two hands. Read first by `assessCurvability` and
 * `wellRefusalOf`, before the assignment, and by the Save dialog's Flat only checkbox.
 */
export function flatOnlyReasonOf(board: Pick<LykillBoard, 'flatOnly' | 'topology' | 'assignment'>): string | null {
  if (board.flatOnly === true) return FLAT_ONLY_REASON;
  return isOneBodyTwoHands(board) ? UNIBODY_TWO_HANDS_REASON : null;
}

/**
 * The line a board that can never be welled is refused with, or null when the well may be asked of it. A flat-only
 * board (`flatOnlyReasonOf`, read first, as `assessCurvability` reads it) is refused whatever it carries: its file says
 * `flatOnly`, or it is one body for two hands (rot-unibody, contra-handwired), not posed because a key well is one
 * hand's and its two hands' keys carry different tents on the one body. A board with no finger assignment (and no pose
 * of its file's) has no key with a declared column, so no key with a finger: nothing is guessed from the matrix, and it
 * is refused until it is assigned. Read by the mode's setter, by the board open and the headless check, so the welled
 * mode is never entered on it and nothing welled is built for it. Pass the board as shown (`withShownAssignment`) where
 * a session's assignment edit stands over the file's.
 */
export function wellRefusalOf(
  board: Pick<LykillBoard, 'topology' | 'assignment' | 'flatOnly' | 'posedBy'>,
): string | null {
  const flatOnly = flatOnlyReasonOf(board);
  if (flatOnly) return flatOnly;
  if (carriesAssignment(board) || fileSetsPose(board)) return null;
  return 'This board has no finger assignment, so it is not welled: assign its keys to fingers with Homing first';
}

export interface CurvabilityVerdict {
  curvable: boolean;
  /** Why not, in a sentence fit for the UI. Empty when curvable. */
  reason: string;
}

export function assessCurvability(
  board: LykillBoard | null | undefined,
): CurvabilityVerdict {
  if (!board || board.switches.length === 0) {
    return { curvable: false, reason: 'No board loaded.' };
  }
  const flatOnly = flatOnlyReasonOf(board);
  if (flatOnly) return { curvable: false, reason: flatOnly };
  if (carriesAssignment(board)) return { curvable: true, reason: '' };
  if (!fileSetsPose(board)) return { curvable: false, reason: NOT_ASSIGNED_REASON };

  // A board whose file sets the pose: its `col`/`row` grid must be sane.
  const sides = new Set<LykillSide>(board.switches.map((s) => s.side));
  for (const side of sides) {
    const keys = board.switches.filter((s) => s.side === side);
    if (keys.length === 0) continue;

    const rows = Math.max(...keys.map((k) => k.row)) + 1;
    if (rows > MAX_PLAUSIBLE_ROWS) {
      return {
        curvable: false,
        reason:
          'This board is row-staggered, so its keys do not form columns. '
          + 'It renders correctly but cannot take a key well.',
      };
    }

    const cells = new Set(keys.map((k) => `${k.col},${k.row}`));
    if (cells.size !== keys.length) {
      return {
        curvable: false,
        reason:
          'This board has keys sharing a matrix position, so its columns are '
          + 'ambiguous. It renders correctly but cannot take a key well.',
      };
    }
  }

  return { curvable: true, reason: '' };
}
