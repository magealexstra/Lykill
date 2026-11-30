/**
 * boardHalves -- the halves a board file has, and the rewrite of a board into the halves a Save As chooses.
 *
 * WHAT THE FILE HAS: `topology.bodies` is what a board has (`halvesOfBoard`): both halves, one half alone, or a body
 * that is neither (a unibody). The matrix selector is a view of it and never the file's (`matrixHalvesOffered`); Save As
 * offers a one-half file its own half and Both, a two-body file all three (`saveHalvesOffered`). A PCB board file of one
 * half (`sourceFormat` kicad) is offered its own half alone: it holds a model for that half only, none exists for the
 * other to be mirrored from, and the loader needs one for each half a PCB board lists. Both is refused there by name at the
 * plan and at the endpoint (`halvesRefusalOf`).
 *
 * THE REWRITE (`boardOfHalves`), the one place a board becomes another board's halves; the board write endpoint calls it
 * on the board a save composed, and nothing else writes a half. It answers the board and `notCarried`, the lines naming
 * what the rewrite left out, which the save's outcome carries to the toast ("Not carried:"):
 *  - ONE HALF kept from a two-body board: the other half's switches, seats, moves, thumb setup and shape, marks, assignment
 *    hand and keymap entries go; the parts on the kept half stand on `both` (a one-body board's parts all do), each seat
 *    read for the one body; `topology.bodies` is the half and `isSplit` false.
 *  - BOTH from a one-half board: the kept half is mirrored in X into the other, in the half's own frame: each switch's
 *    `x` negated, its turn and tilt reflected, its welled seat, finger move, thumb move, thumb cluster move and thumb shape
 *    reflected (`reflectPose`, the engine's own reflection), the assignment mapped key for key, the kept parts' `both`
 *    seat the left half's (a right half kept is mirrored into the left's frame). The new half's keymap is EMPTY: no
 *    binding is made for it. The twin of a key is named by swapping its `L_` / `R_` prefix.
 *  - A board that already has the halves chosen comes back as it is; a half the board does not have is refused by name.
 * THE CASE EDITS, MARKS AND PAD NAMES are carried the way the switches are, never refused:
 *  - MARKS: a mirror twins each record of the kept half onto the other: an import's mark and a pad name keep their njosn id
 *    (the mirrored half names the same item), a mark the user made keeps its members, name, face, use and flip under a new id
 *    (`mark-<n>`, the first free one), and a part standing on a mark made is split in two, each on its own half's mark. A kept
 *    half drops the other half's records, and the outcome names them (`droppedByKeeping`).
 *  - PCB RECORDS, per half: a mirror twins the kept half's `geometry.mountingHoles` and `geometry.mcus` (`x` negated, an MCU's
 *    turn too, the njosn id kept, so a twin mark with a mount use has its hole), its `peripherals` (the id twinned by its
 *    `L_` / `R_` prefix, `x`, turn and Y tilt negated) and its body extents. A left half's stored height
 *    (each hand set's `height.halves`) is made for the right: it is held in the build frame, which is the left's own for a right half,
 *    the parts' seats mirrored. A kept half drops the other half's, named.
 *  - CASE EDITS, per half (`<name>Left` / `<name>Right`): a mirror writes the kept half's onto the other: a place (a foot, a
 *    mount leg, a baseplate screw) with `x` negated, a notch map with its keys twinned, a loop's dots as they are (the right
 *    half's dots are in the left's mirrored frame). A kept half keeps its own half's and drops the other half's. A one-body
 *    file's case is read in the Left slot whichever half it is, drawn as the half stands; the faceplate's one screw placement
 *    is in the left half's frame in a file with both halves and in the half's own in a one-body file, so it is mirrored
 *    where the one body is the right half.
 * What cannot be carried across is refused by name, never left out quietly: the loop dots and notch map of a right half
 * between a two-body file and a one-body file (the one body is built in its own frame, the right half in the left's mirror,
 * and the dots are held against the loop's start), a key or peripheral with no side prefix. The right half's stored height
 * across the same line is not refused but not carried, and named: a record is a solve, and the half is solved again
 * when opened.
 *
 * Pure, with relative imports only: the board write endpoint (node side) imports it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export { BoardHalvesError } from './boardHalves.helpers';

export {
  halvesOfBoard,
  matrixHalvesOffered,
  saveHalvesOffered,
  keymapGapLine,
  saveHalvesDefault,
  halvesRefusalOf,
  bodiesDisagreement,
} from './boardHalves.offered';

export { boardOfHalves } from './boardHalves.rewrite';
