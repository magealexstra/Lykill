/**
 * plateCheck.main.ts -- `npm run plate:check`: a sculpted stock board's half, the plate alone.
 *
 * Builds the half's sculpted plate as the app builds it below Walls (`buildSculptedCoarseShell` with
 * `stopAfter: 'plate'`, from the inputs `derivePlateCheckHalfInputs` derives as the app does), with no walls,
 * mounting, baseplate or underside above it, and no notch fallback (that search reads the finished case). Prints
 * ONE verdict line per half (components, genus found / expected, self-intersections, the thin-wall reading with
 * its tier, position and nearest socket, the volume, the build's time) and then the plate's notch log lines (the
 * perimeter walk, each notch's verdict, each fill, any bridge). Writes nothing. Exit 1 on a failing verdict, on walls
 * not built (`--walls`) or on a build that throws.
 *
 * Options: `--board <id>` (repeatable; none: every sculpted stock board), `--left` / `--right` (none: every body
 * of the board), `--parent <mx|choc|choc_v1>` (repeatable; none: every parent in `plateCheck.parents.ts`), `--walls` (the
 * SHELL, plate and walls, `stopAfter: 'walls'`, with the walls' genus and stage time; nothing above it).
 * With `--walls` the verdict line ends with the walls' issues (the walls never throw): `walls:
 * <issue>` for a defect they were built with, beside the readings, and `walls: not built: <issue>` when they could not
 * be built at all, the readings then the plate alone's and the verdict FAIL. The plate, or the shell, is the slab
 * (every placeholder subtracted back out, so its genus is one per socket plus the flange's holes).
 * After the verdict, the cover line: the largest height of the loft or the web over any
 * socket's top inside its footprint (`socketCoverOf`, on the case with its placeholders in); over float noise fails.
 * With `--walls` a second line checks the FULL case (the shell with each key's whole socket GLB unioned into its hole, as
 * Hardware and the export build it, `unionSocketBodies`): components, genus, self-intersections, the thin wall the export
 * asserts (each socket's own box grown to its whole GLB's) and the cap strikes, then one line per socket naming its whole
 * GLB unioned. The half passes only when both do.
 *
 * `--ergonomic` (with `--board <id>`, any board, flat or sculpted): the half the app's viewport builds under the
 * ergonomics, posed by the app's own store (`plateCheck.ergonomic.ts`), with `--hand small|medium|large`, `--tent
 * <deg>`, `--ergoTilt <deg>` (the welled tilt) (each absent: the store's default) and
 * `--thumb-cluster <id>` (the
 * cluster file swapped in for the board's own thumb keys, as the Thumb Cluster card sets it); the switch is the board's own.
 * A board that is never welled (a one-body board for two hands, `wellRefusalOf`) is named and left unbuilt, and the run fails.
 * With both halves checked, the bar's cards over the two follow (`barCardsLines`): a line and its twin one card, the
 * bar's figures counting cards.
 * After the half's lines, one line per extended key Edge Meet placed (its `extendedTurn` stage: its meeting edge
 * against its row's parent key), then the collisions bar's key pairs for its posed nodes. `--trace`
 * prints there instead every key's stage record (`KeyNode.poseTrace`, the `[ POSE ]` entry's same lines): one line
 * per key per stage that moved it.
 *
 * `--without <id>[,<id>]` (repeatable; with `--ergonomic` or `--flat`): the half with the named switches deleted, set as
 * the app marks a delete (the store's `removeScopeMembers`; the board file is not touched). The label gains
 * `without <ids>`.
 *
 * The stored height (`sculptedShell.storedHeight.ts`): a welled half reads the board file's own set's under the hand
 * in use (`fileWelledHeightOf`), or with
 * `--stored <path>` the record in that JSON file (a path under the repository root), as the app reads the project's,
 * through the half's read (`halfHeightReadOf`: its own entry, the other half's floor as the meet uses it);
 * with `--walls` its `height:` lines say how the floor was decided, and a build that solved its half prints the record
 * to store as one `stored height: <json>` line (the check writes nothing).
 *
 * `--flat` (with `--board <id>`): the half the app's FLAT engine builds, for a flat-engine board (a hand-wired
 * or PCB board in Flat mode), through `buildFlatPlate` with the params the app assembles (`plateCheck.flat.ts`). Per half the
 * SLAB line (the slab with the band holes: components, genus) and the FULL line (each key's whole socket GLB unioned; the
 * verdict is the export's tripwire: one body, genus against the expected count; the fasteners and the grown outline are
 * named), then one line per socket naming its whole GLB.
 * `--pose-table` (with `--flat`): after each half's outline line, the hand's pose in plan as one table: each finger
 * column's move off the file and the primary thumb key's place, the file's and the posed, with the fit test's push
 * and the hand's pull-away and slide. `--hand-pose` (with `--flat`): the Flat level's Hand Pose switch on (off, the
 * store's default, a flat board is built as its file draws it). `--legs` (with `--flat`): the Desk Interaction card's
 * Legs on, at their floors (off, the store's default, the feet are bare pockets). `--auto-attach <id>` (with `--flat`):
 * the part `id` built where it stands, then auto attached as the part card's button does, and the half built on the seat
 * the store then holds (`autoAttachedPartLines`, `plateCheck.mount.ts`).
 *
 * `--keep` (with `--ergonomic --walls`, one half by `--left` or `--right`, and one `--key-nudge` or `--key-turn`): the
 * app's stage cache across a key's move, in place of the verdict (`plateCheck.keep.ts`): one block, a row per build,
 * each stage kept or built with the build's own reason, and the times.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { holeArgOf, holeRecordsOn, holesLine, type AskedHole } from './plateCheck.holes';
import type { ManifoldToplevel } from 'manifold-3d';
import { BOX_CLEARANCE_FIELDS } from '@/components/viewport/mountToWall/mountToWall.fit';
import type { LykillBoard, LykillPartPlanSeat } from '@/types/lykillBoard';
import type { SocketCriticalPoints3D } from '@/components/viewport/shell/socketSolid';
import type { KeyNode } from '@/types/keyboardTypes';
import { listBoards, loadBoard } from '@/data/boardLoader';
import { wellRefusalOf } from '@/data/boardCurvability';
import { INITIAL_KEYBOARD_STATE } from '@/stores/initialKeyboardState';
import { getManifold } from '@/components/viewport/manifold';
import { DEFAULT_SQUARE_FINE } from '@/components/viewport/sculpted/sculptedEdits';
import { SQUARE_FINE_LIMITS } from '@/components/viewport/sculpted/sculptedPlate';
import type { SquareBarName, SquareFine } from '@/types/keyboardTypes.sculptedEdits';
import { checkCapStrikes, checkIntersections, checkTopology, describeCapStrike } from '@/components/viewport/shell/shellChecks';
import {
  buildSculptedCoarseShell,
  capPartOf,
  checkThicknessIn,
  socketCoverOf,
  thicknessBoxOf,
  unionSocketBodies,
  checkSculptedShellThickness,
  disposeSculptedSocketTemplate,
  isSculptedBoard,
  mirrorMeshX,
  mirrorSocketX,
  nearestSocketOf,
  sculptedExportSolid,
  sculptedExportChecks,
  type SculptedCoarseShell,
  type SculptedCoarseShellInput,
  sculptedHalfHoles,
  type SculptedShellHoles,
  type SculptedSocketTemplate,
} from '@/components/viewport/sculpted/sculptedShell';
import { halfHeightReadOf } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.storedHeight';
import { publishShellChecks } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.publish';
import { forgetKeyWellReach, reportKeyWellReach } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.reach';
import { PLATE_CHECK_PARENTS, type PlateCheckParentId } from './plateCheck.parents';
import type { ThicknessTier } from '@/components/viewport/shell/shellChecks/shellChecks.types';
import {
  barCardsLines, collisionLines, keyMoveOf, poseErgonomic, traceLines, type ErgonomicOptions, type HandSize,
} from './plateCheck.ergonomic';
import { runFlatCheck } from './plateCheck.flat';
import { heightWith, keepBlock } from './plateCheck.keep';
import { screwTableLines } from './plateCheck.screws';
import { plateCheckRest, plateCheckRestPair } from './plateCheck.rest';
import { barSkinLine } from './plateCheck.barSkin';
import { clearHalfBarLines, halfBarLines, publishBuiltBarLines, publishExportBarLines, publishFaceplateBarLines, publishFrameBarLine } from './plateCheck.barLines';
import type { CaseFailure, ClearanceValidationReport } from '@/components/viewport/validation/types';
import {
  exportPartsLine, nudgedPartLine, nudgeSettledLine, partNudgeOf, partTurnOf, plateCheckMountLines, plateCheckMounts, plateCheckPartList, plateCheckWelledPrinted,
  heldKeyMoveLine, nudgedFaceplatePartLine, turnedPartLine, type AskedFit, type PartNudge, type PartTurn, type WallEdit,
} from './plateCheck.mount';
import type { MountToWallInput } from '@/components/viewport/mountToWall/mountToWall.types';
import { partBodiesOf } from '@/components/viewport/mountToWall/mountToWall.box';
import { faceplatePartLine } from '@/components/viewport/mountToWall/mountToWall.faceplate';
import { boreHolesOf } from '@/components/viewport/holes/holes.frames';
import type { KeyBodyObb } from '@/components/viewport/boardWellPose/boardWellPose.bodies';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { derivePlateCheckHalfInputs, makePlateCheckSocket, type PlateCheckHalfDerived, type PlateCheckHalfInput } from './plateCheck.halfInputs';
import { socketKeepOutBox, type KeepOutTier } from '@/components/viewport/shell/shellKeepOut';
import type { LykillSide } from '@/types/lykillBoard.side';
import { BASEPLATE_THICKNESS_RANGE_MM } from '@/components/viewport/shell/shellHeadRecess';
import type { LykillWelledHeight } from '@/types/lykillBoard.welledLayout';
import { fileWelledHeightOf, handSetIdOf } from '@/stores/keyboardStore/keyboardStore.handSets';

interface PlateCheckIo {
  /** Bytes of a file under the repository root, or `null` when there is none. */
  read: (relPath: string) => Uint8Array | null;
  log: (line: string) => void;
}

interface Options {
  boards: string[]; parents: PlateCheckParentId[]; sides: ('left' | 'right')[]; walls: boolean;
  /** `--ergonomic` and its pose options; null without it. */
  ergonomic: ErgonomicOptions | null;
  /** `--flat`: the flat engine's half (`plateCheck.flat.ts`). */
  flat: boolean;
  /** `--pose-table` (with `--flat`): the hand's pose in plan, one table (each column's move, the primary thumb's place). */
  poseTable: boolean;
  /** `--hand-pose` (with `--flat`): the Hand Pose switch on. */
  handPose: boolean;
  /** `--legs` (with `--flat`): the legs on. */
  legs: boolean;
  /** `--rest` (with `--flat`, or `--walls`): the half's wrist rest built from its walls and read as one table
   * (`plateCheck.rest.ts`). */
  rest: boolean;
  /** `--rest-two` (with `--rest` and `--flat` or `--walls`): the rest as the pair of a one-body board's two rests. */
  restTwo: boolean;
  /** `--vault` (with `--rest`): the rest's underside vault on, through the write its switch makes. */
  vault: boolean;
  /** `--pockets` (with `--rest`): the rest's weight pockets on, through the write its switch makes. */
  pockets: boolean;
  /** `--no-square-top`: Square the Top off, whatever the store's default. */
  noSquareTop: boolean;
  /** `--square-ease <0..100>`: the Square the Top Easing, percent (default 50, the store's). */
  squareEase: number;
  /** `--bar-pitch <-30..30>`: the Square the Top Bar Pitch, degrees (default 0, the store's). */
  barPitchDeg: number;
  /** `--pocket-slope <20..90>`: the Square the Top Pocket Slope cap, degrees (default none, the store's 90). */
  pocketSlopeDeg: number | null;
  /** `--departure-disparity <0..100>`: the walls' Departure Disparity, percent (default none, the store's). */
  departureDisparity: number | null;
  /** `--wall-thickness <mm>`: the sculpted walls' thickness (default none, the store's 3). */
  wallThicknessMm: number | null;
  /** `--fine <pinky|middle|pointer>:<ease>,<pitch>,<slope>` (repeatable): a bar's Fine Tune offsets (easing percent -50..50,
   * pitch deg -15..15, pocket slope deg -30..30); default none (all 0). */
  fine: SquareFine;
  /** `--mcu <type>` (repeatable, with `--walls` or `--flat`): each an MCU whose mount the walls are built with, in place
   * of the board's own MCUs (`none`: none); null: the board's list, as the app has it. The first is the controller. */
  mcu: string[] | null;
  /** `--trrs <type>` (repeatable, with `--walls` or `--flat`): each a TRRS jack, in place of the board's own (`none`:
   * none); null: the board's list. */
  trrs: string[] | null;
  /** `--switch <type>` (repeatable, with `--walls` or `--flat`): each a power switch, set in its wall at its landing
   * point, in place of the board's own (`none`: none); null: the board's list. */
  powerSwitch: string[] | null;
  /** `--encoder <part>` (with `--flat`): the rotary part applied to a PCB board's encoder records on both halves, as the part
   * picker applies one (`none`: no part); null: the store's (`encoderType`: none on a fresh store). */
  encoder: string | null;
  /** `--part <type>` (repeatable, with `--walls` or `--flat`): each a part of any other kind (the joystick, a rotary
   * part), the kind that lists it, in place of the board's own of that kind; null: the board's list. */
  part: string[] | null;
  /** `--without <id>[,<id>]` (repeatable; with `--ergonomic` or `--flat`): the switches deleted before the half is built,
   * as the app deletes a key (`deleteSwitches`). Empty: none. */
  without: string[];
  /** `--hardware` (with `--walls`): the build runs on through the Hardware stage, and the verdict reads that shell: the
   * real solid with every part's band cut and arms built (the Walls stage sets none in, by rule), and the printed case
   * line reads it with the bodies unioned in last. */
  hardware: boolean;
  /** `--cut-through` (with `--mcu` and `--flat`): the MCU named is set to cut the faceplate through all on a PCB's top
   * face, its instance's Cut Through. */
  cutThrough: boolean;
  /** `--faceplate` (with `--mcu`, `--trrs`, `--switch` or `--part`): each part named is set in the faceplate, its Body choice, at
   * its landing on the faceplate, in place of a wall. */
  faceplate: boolean;
  /** `--mount <id>:<top|bottom>[:<up|down>]` (repeatable, with `--flat`): the part `id` of the list on the PCB's top face
   * or its underside, and its face, as the picker's Mount and Face toggles set them. Empty: each part's own. */
  mounts: { id: string; mount: 'top' | 'bottom'; components?: 'up' | 'down' }[];
  /** `--fit <partId>:<face>=<mm>` (repeatable, with `--walls` or `--flat`): the part `partId`'s box clearance on `face`
   * (sides, face, back, below, over) set to `mm`, as the Part Fit card's slider writes it. Empty: each part's own. */
  fits: AskedFit[];
  /** `--seat <x>,<y>,<z>,<yaw>[,<pitch>[,<roll>]]` (with `--mcu` and `--flat`, a hand-wired board): the MCU named is seated as a pose in the
   * half's frame, `z` mm over the baseplate's top, `yaw` degrees about the vertical (0: its port end toward the back
   * wall), `pitch` and `roll` the tilt (0 when absent): a seat turned so that a pad looks up at the plate, taken as it is.
   * With `--walls --faceplate` (a welled half): the MCU's faceplate seat on the half checked, a seat with no key (read once
   * on the key nearest its place, as the app reads one), `z` over that key's top. */
  seat: LykillPartPlanSeat | null;
  /** `--auto-attach <id>` (with `--flat`): the part `id` (`check_mcu_1` for the MCU `--mcu` names) built where it stands
   * (its `--seat`, else its landing), then auto attached as the part card's button does, and the half built on the
   * seat the store then holds; `auto attach:` lines name the part before, the toast and the stored seat. Null: none. */
  autoAttach: string | null;
  /** `--stored <path>` (with `--walls`): the stored height read from that JSON file (under the repository root) in
   * place of the board file's own set's stored height. */
  stored: string | null;
  /** `--wall-edit <x>,<y>,<d>[,<s>]` (with `--flat`): the Walls tab's dot nearest the point is dragged `d` mm out along the
   * wall's normal and `s` mm along it, on the plate's outline of each half built. */
  wallEdit: WallEdit | null;
  /** `--hole`: the Cutter's holes (`plateCheck.holes.ts`). */
  holes: AskedHole[];
  /** `--wall-bottom-edit <x>,<y>,<d>[,<s>]` (with `--flat`): the same drag on the walls' bottom loop, the Walls tab's wall bottom dots. */
  wallBottomEdit: WallEdit | null;
  /** `--tent <deg>` and `--tilt <deg>` (with `--flat`, either alone the other 0): the tent body the half stands on is
   * built at those angles and read on a `tent:` line; the case's own lines do not move with it. Null: no tent line. */
  tent: { tentDeg: number; tiltDeg: number } | null;
  /** `--cavity <mm>` (with `--flat`, or `--ergonomic --walls`): the Walls tab's Cavity Depth slider set to that figure through
   * the store's own setter (the flat half's under-PCB clearance, a welled half's `sculptedCavityDepthMm`). Null: the store's. */
  cavityMm: number | null;
  /** `--nudge <id>:<x>,<y>,<z>[:<frame>]` (with `--ergonomic --walls`): the half's walls built, the part `id` moved by
   * the nudge card's shift (the store's `translateSelection`, frame `part` where none is named), and the half built
   * on the seat the store then holds; a `nudge:` line before and after the rebuild. A part set in the faceplate is
   * moved before the half is derived, as `--turn` turns one, with one `nudge:` line. Null: none. */
  nudge: PartNudge | null;
  /** `--turn <id>:<pitch>,<roll>,<yaw>[:<frame>]` (with `--ergonomic --faceplate`): the part `id` set in the faceplate
   * turned by the nudge card's turn (the store's `rotateSelection`, frame `part` where none is named), and the half
   * built on the seat the store then holds; a `turn:` line names it. Null: none. */
  turn: PartTurn | null;
  /** `--hold` (with `--nudge` or `--turn` on a part in the faceplate, or `--key-nudge` or `--key-turn` on a key of the
   * half): the move runs through the step holder as in the app (`heldMoveWrites`), the half's keys published as the
   * canvas and the engine publish them; the line names what held it (`heldKeyMoveLine` for a key, on the half it is
   * on). Off: the part or the key goes where the move asks. */
  hold: boolean;
  /** `--keep` (with `--ergonomic --walls --left` or `--right`, and one `--key-nudge` or `--key-turn`): the half built with the app's
   * stage cache, the key moved, the half built again, and the stages reported kept or built with the build's reasons
   * (`plateCheck.keep.ts`) in place of the verdict. */
  keep: boolean;
}

/** `--seat`'s value, `<x>,<y>,<z>,<yaw>[,<pitch>[,<roll>]]`, as a pose. */
function planSeatOf(text: string): LykillPartPlanSeat {
  const [x, y, z, yawDeg, pitchDeg = 0, rollDeg = 0] = text.split(',').map(Number);
  if ([x, y, z, yawDeg, pitchDeg, rollDeg].some((n) => !Number.isFinite(n))) throw new Error('--seat takes <x>,<y>,<z>,<yaw>[,<pitch>[,<roll>]] (mm, mm, mm over the baseplate, degrees)');
  return { x, y, z, yawDeg, pitchDeg, rollDeg };
}

/** `--wall-edit`'s value, `<x>,<y>,<d>[,<s>]`. */
function wallEditOf(text: string): WallEdit {
  const [x, y, offsetMm, tangentMm = 0] = text.split(',').map(Number);
  if ([x, y, offsetMm, tangentMm].some((n) => !Number.isFinite(n))) throw new Error('--wall-edit takes <x>,<y>,<d>[,<s>] (mm: the dot nearest the point, out along the normal, along the wall)');
  return { x, y, offsetMm, tangentMm };
}

/** `--fit`'s value, `<partId>:<face>=<mm>`. */
function fitOf(text: string): AskedFit {
  const m = /^([^:]+):([a-z]+)=(.+)$/.exec(text);
  const mm = m ? Number(m[3]) : NaN;
  const face = BOX_CLEARANCE_FIELDS.find((f) => f === m?.[2]);
  if (!m || !face || !Number.isFinite(mm) || mm < 0) throw new Error(`--fit takes <partId>:<${BOX_CLEARANCE_FIELDS.join('|')}>=<mm, none below 0> (got '${text}')`);
  return { id: m[1], face, mm };
}

const USAGE = `use --board <id>, --left, --right, --walls, --parent <${Object.keys(PLATE_CHECK_PARENTS).join('|')}>, `
  + '--mcu <type>, --cut-through, --mount <id>:<top|bottom>[:<up|down>] (with --flat), --fit <partId>:<sides|face|back|below|over>=<mm> (with --walls or --flat), --seat <x>,<y>,<z>,<yaw>[,<pitch>[,<roll>]], --auto-attach <id> (with --flat), --wall-edit <x>,<y>,<d>[,<s>], --wall-bottom-edit <x>,<y>,<d>[,<s>], --trrs <type>, --switch <type>, --part <type>, --faceplate, --encoder <part>, --hardware, --flat, --pose-table (with --flat), --hand-pose (with --flat), --legs (with --flat), --rest (with --flat or --walls), --rest-two (with --rest and --flat or --walls), --vault (with --rest), --pockets (with --rest), --without <id>[,<id>], --tent <deg> (with --flat), --tilt <deg> (with --flat), --cavity <mm> (with --flat or --ergonomic), --screws <n> (with --ergonomic, --walls and --hardware), --no-square-top, --square-ease <0..100>, --bar-pitch <-30..30>, --pocket-slope <20..90>, --fine <pinky|middle|pointer>:<ease -50..50>,<pitch -15..15>,<slope -30..30>, --departure-disparity <0..100>, --wall-thickness <mm>, --ergonomic [--hand small|medium|large] [--tent <deg>] [--ergoTilt <deg>] [--thumb-cluster <id>] [--key-nudge <id>:<x>,<y>,<z>[:board|world]] [--key-turn <id>:<pitch>,<roll>,<yaw>[:board|world]] [--trace], --hold (with --nudge or --turn on a part in the faceplate, or --key-nudge or --key-turn), --keep (with --ergonomic, --walls, --left or --right and one --key-nudge or --key-turn)';

function parseArgs(argv: string[]): Options {
  const options: Options = { boards: [], parents: [], sides: [], walls: false, ergonomic: null, flat: false, poseTable: false, handPose: false, legs: false, rest: false, restTwo: false, vault: false, pockets: false, noSquareTop: false, squareEase: 50, barPitchDeg: 0, pocketSlopeDeg: null, departureDisparity: null, wallThicknessMm: null, fine: structuredClone(DEFAULT_SQUARE_FINE), mcu: null, trrs: null, powerSwitch: null, encoder: null, part: null, without: [], hardware: false, cutThrough: false, faceplate: false, mounts: [], fits: [], seat: null, autoAttach: null, wallEdit: null, wallBottomEdit: null, holes: [], stored: null, tent: null, cavityMm: null, nudge: null, turn: null, hold: false, keep: false };
  const pose: ErgonomicOptions = { hand: null, tentDeg: null, tiltDeg: null, trace: false, cavityMm: null, baseplateMm: null, screws: null, thumbCluster: null, keyMoves: [] };
  let ergonomic = false, poseGiven = false, tentGiven = false, screwsGiven = false;
  let tiltDeg: number | null = null;
  const number = (flag: string, value: string | undefined, min: number, max: number): number => {
    const n = Number(value);
    if (value === undefined || !Number.isFinite(n) || n < min || n > max) throw new Error(`${flag} takes a number ${min}..${max} (got '${value ?? ''}')`);
    return n;
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--board' && argv[i + 1]) options.boards.push(argv[++i]);
    else if (argv[i] === '--parent' && argv[i + 1] && argv[i + 1] in PLATE_CHECK_PARENTS) options.parents.push(argv[++i] as PlateCheckParentId);
    else if (argv[i] === '--left') options.sides.push('left');
    else if (argv[i] === '--right') options.sides.push('right');
    else if (argv[i] === '--walls') options.walls = true;
    else if (argv[i] === '--ergonomic') ergonomic = true;
    else if (argv[i] === '--mcu' && argv[i + 1]) options.mcu = [...(options.mcu ?? []), argv[++i]];
    else if (argv[i] === '--cut-through') options.cutThrough = true;
    else if (argv[i] === '--faceplate') options.faceplate = true;
    else if (argv[i] === '--mount') {
      const m = /^([^:]+):(top|bottom)(?::(up|down))?$/.exec(argv[++i] ?? '');
      if (!m) throw new Error(`--mount takes <id>:<top|bottom>[:<up|down>] (got '${argv[i] ?? ''}')`);
      options.mounts.push({ id: m[1], mount: m[2] as 'top' | 'bottom', ...(m[3] ? { components: m[3] as 'up' | 'down' } : {}) });
    }
    else if (argv[i] === '--fit' && argv[i + 1]) options.fits.push(fitOf(argv[++i]));
    else if (argv[i] === '--seat' && argv[i + 1]) options.seat = planSeatOf(argv[++i]);
    else if (argv[i] === '--auto-attach' && argv[i + 1]) options.autoAttach = argv[++i];
    else if (argv[i] === '--wall-edit' && argv[i + 1]) options.wallEdit = wallEditOf(argv[++i]);
    else if (argv[i] === '--hole' && argv[i + 1]) options.holes.push(holeArgOf(argv[++i]));
    else if (argv[i] === '--wall-bottom-edit' && argv[i + 1]) options.wallBottomEdit = wallEditOf(argv[++i]);
    else if (argv[i] === '--trrs' && argv[i + 1]) options.trrs = [...(options.trrs ?? []), argv[++i]];
    else if (argv[i] === '--switch' && argv[i + 1]) options.powerSwitch = [...(options.powerSwitch ?? []), argv[++i]];
    else if (argv[i] === '--part' && argv[i + 1]) options.part = [...(options.part ?? []), argv[++i]];
    else if (argv[i] === '--encoder' && argv[i + 1]) options.encoder = argv[++i];
    else if (argv[i] === '--without' && argv[i + 1]) options.without.push(...argv[++i].split(',').filter(Boolean));
    else if (argv[i] === '--hardware') options.hardware = true;
    else if (argv[i] === '--stored' && argv[i + 1]) options.stored = argv[++i];
    else if (argv[i] === '--nudge' && argv[i + 1]) options.nudge = partNudgeOf(argv[++i]);
    else if (argv[i] === '--hold') options.hold = true;
    else if (argv[i] === '--keep') options.keep = true;
    else if (argv[i] === '--turn' && argv[i + 1]) options.turn = partTurnOf(argv[++i]);
    else if (argv[i] === '--flat') options.flat = true;
    else if (argv[i] === '--pose-table') options.poseTable = true;
    else if (argv[i] === '--hand-pose') options.handPose = true;
    else if (argv[i] === '--legs') options.legs = true;
    else if (argv[i] === '--rest') options.rest = true;
    else if (argv[i] === '--rest-two') options.restTwo = true;
    else if (argv[i] === '--vault') options.vault = true;
    else if (argv[i] === '--pockets') options.pockets = true;
    else if (argv[i] === '--no-square-top') options.noSquareTop = true;
    else if (argv[i] === '--square-ease') options.squareEase = number('--square-ease', argv[++i], 0, 100);
    else if (argv[i] === '--departure-disparity') options.departureDisparity = number('--departure-disparity', argv[++i], 0, 100);
    else if (argv[i] === '--wall-thickness') options.wallThicknessMm = number('--wall-thickness', argv[++i], 1, 10);
    else if (argv[i] === '--bar-pitch') options.barPitchDeg = number('--bar-pitch', argv[++i], -30, 30);
    else if (argv[i] === '--pocket-slope') { const s = number('--pocket-slope', argv[++i], 20, 90); options.pocketSlopeDeg = s >= 90 ? null : s; }
    else if (argv[i] === '--fine') {
      const m = /^(pinky|middle|pointer):([^,]+),([^,]+),([^,]+)$/.exec(argv[++i] ?? '');
      if (!m) throw new Error(`--fine takes <pinky|middle|pointer>:<ease>,<pitch>,<slope> (got '${argv[i] ?? ''}')`);
      const lim = SQUARE_FINE_LIMITS;
      options.fine[m[1] as SquareBarName] = {
        easePct: number('--fine ease', m[2], -lim.easePct, lim.easePct),
        pitchDeg: number('--fine pitch', m[3], -lim.pitchDeg, lim.pitchDeg),
        slopeDeg: number('--fine slope', m[4], -lim.slopeDeg, lim.slopeDeg),
      };
    }
    else if (argv[i] === '--hand' && ['small', 'medium', 'large'].includes(argv[i + 1])) { pose.hand = argv[++i] as HandSize; poseGiven = true; }
    else if (argv[i] === '--tent') { pose.tentDeg = number('--tent', argv[++i], -90, 90); tentGiven = true; }
    else if (argv[i] === '--tilt') tiltDeg = number('--tilt', argv[++i], -90, 90);
    else if (argv[i] === '--ergoTilt') { pose.tiltDeg = number('--ergoTilt', argv[++i], -30, 30); poseGiven = true; }
    else if (argv[i] === '--baseplate') pose.baseplateMm = number('--baseplate', argv[++i], BASEPLATE_THICKNESS_RANGE_MM.min, BASEPLATE_THICKNESS_RANGE_MM.max);
    else if (argv[i] === '--cavity') { options.cavityMm = number('--cavity', argv[++i], 0, 60); pose.cavityMm = options.cavityMm; }
    else if (argv[i] === '--screws') { pose.screws = number('--screws', argv[++i], 0, 200); screwsGiven = true; }
    else if (argv[i] === '--thumb-cluster' && argv[i + 1]) { pose.thumbCluster = argv[++i]; poseGiven = true; }
    else if ((argv[i] === '--key-nudge' || argv[i] === '--key-turn') && argv[i + 1]) { pose.keyMoves.push(keyMoveOf(argv[i] === '--key-nudge' ? 'nudge' : 'turn', argv[++i])); poseGiven = true; }
    else if (argv[i] === '--trace') pose.trace = true;
    else throw new Error(`unknown argument '${argv[i]}' (${USAGE})`);
  }
  if (screwsGiven && !ergonomic) throw new Error("--screws is the Attachment card's Fasteners of a welled half posed under --ergonomic; add it");
  if (pose.baseplateMm !== null && !ergonomic) throw new Error('--baseplate sets the Baseplate Thickness slider of a welled half under --ergonomic; add it');
  if (pose.trace && !ergonomic) throw new Error("--trace prints the pose's stage record under --ergonomic; add it");
  if (poseGiven && !ergonomic) throw new Error('--hand, --ergoTilt, --thumb-cluster, --key-nudge and --key-turn pose the half under --ergonomic; add it');
  if (tentGiven && !ergonomic && !options.flat) throw new Error('--tent poses the half under --ergonomic, or sets the tent body of a flat half under --flat; add one');
  if (tiltDeg !== null && !options.flat) throw new Error('--tilt sets the tent body of a flat half under --flat; add it');
  if (ergonomic && options.boards.length === 0) throw new Error('--ergonomic takes --board <id> (any board, flat or sculpted)');
  if (ergonomic && options.parents.length > 0) throw new Error("--ergonomic builds on the board's own switch, as the app loads it; drop --parent");
  if (options.flat && (ergonomic || options.walls || options.parents.length > 0)) throw new Error('--flat checks the flat engine\'s half as the app builds it; drop --ergonomic, --walls and --parent');
  if ((options.mcu || options.trrs || options.powerSwitch || options.part) && !options.walls && !options.flat) throw new Error('--mcu, --trrs, --switch and --part build a part into the walls; add --walls (or --flat)');
  if (options.faceplate && !options.mcu && !options.trrs && !options.powerSwitch && !options.part) throw new Error('--faceplate sets the parts --mcu, --trrs, --switch and --part name in the faceplate; name one');
  if (options.seat !== null && (!options.mcu || !(options.flat || (options.walls && options.faceplate)))) throw new Error('--seat seats the MCU named by --mcu in a flat half, or in a welled half\'s faceplate; add --mcu and --flat, or --mcu, --walls and --faceplate');
  if (options.autoAttach !== null && !options.flat) throw new Error('--auto-attach runs on a flat half; add --flat');
  if (options.wallBottomEdit !== null && !options.flat) throw new Error('--wall-bottom-edit drags a dot of a flat half\'s wall bottom loop; add --flat');
  if (options.holes.length > 0 && !options.flat && !(ergonomic && options.walls)) throw new Error('--hole cuts a flat half\'s surfaces (--flat) or a welled half\'s (--ergonomic --walls); add one');
  if (options.wallEdit !== null && !options.flat) throw new Error('--wall-edit drags a dot of a flat half\'s plate outline; add --flat');
  if (options.encoder && !options.flat) throw new Error('--encoder builds a PCB board\'s encoder sockets into the plate; add --flat');
  if (options.fits.length > 0 && !options.walls && !options.flat) throw new Error('--fit sets a part\'s box clearance on the list a half is built with; add --walls (or --flat)');
  if (options.mounts.length > 0 && !options.flat) throw new Error('--mount sets a part of a flat half\'s list on the PCB\'s top or underside; add --flat');
  if (options.hardware && !options.walls && !options.flat) throw new Error('--hardware reads the Hardware-stage shell of a welled half; add --walls (a flat half is always checked at Hardware)');
  if (options.stored !== null && !options.walls) throw new Error('--stored reads the stored height, which decides the walls\' floor; add --walls');
  if (options.without.length > 0 && !ergonomic && !options.flat) throw new Error('--without deletes switches in the app\'s store, as the app does; add --ergonomic or --flat');
  if (options.poseTable && !options.flat) throw new Error('--pose-table prints a flat half\'s hand pose in plan; add --flat');
  if (options.handPose && !options.flat) throw new Error('--hand-pose turns on the Flat level\'s Hand Pose; add --flat');
  if (options.legs && !options.flat) throw new Error('--legs turns on the flat baseplate\'s legs; add --flat');
  if (options.rest && !options.flat && !options.walls) throw new Error('--rest builds the wrist rest from the walls; add --flat or --walls');
  if (options.restTwo && !(options.rest && (options.walls || options.flat))) throw new Error('--rest-two builds the one-body board\'s pair of rests; add --rest and --flat or --walls');
  if (options.vault && !options.rest) throw new Error('--vault turns on the wrist rest\'s vault; add --rest');
  if (options.pockets && !options.rest) throw new Error('--pockets turns on the wrist rest\'s weight pockets; add --rest');
  if (options.flat && options.boards.length === 0) throw new Error('--flat takes --board <id>');
  if (options.keep) {
    if (!ergonomic || !options.walls) throw new Error('--keep builds a welled half\'s walls under the stage cache; add --ergonomic and --walls');
    if (options.sides.length !== 1) throw new Error('--keep moves a key once, on one half; add --left or --right');
    if (pose.keyMoves.length !== 1) throw new Error('--keep takes one key move; add one --key-nudge or --key-turn');
    if (options.hold) throw new Error('--keep moves the key on the store as the nudge card does; drop --hold');
  }
  if (ergonomic) options.ergonomic = pose;
  if (options.cavityMm !== null && !ergonomic && !options.flat) throw new Error('--cavity sets the Cavity Depth slider of a flat half (--flat) or a welled one (--ergonomic); add one');
  if (options.flat && (tentGiven || tiltDeg !== null)) options.tent = { tentDeg: pose.tentDeg ?? 0, tiltDeg: tiltDeg ?? 0 };
  return options;
}

/** The plate's map line (its columns, thumbs and "neither" sockets), each socket that reads its own box, and the
 * notch lines: the perimeter walk, each notch / bay and its verdict, each fill, any bridge. The rest of the
 * plate's log (the thumb rule, the joins) stays out. */
const NOTCH_LOG = /^\s*(map|square|socket|plan|perimeter walk|notch|bay|filled|bridges)\b/;

/** The loft's height over a socket's top inside its footprint that fails the half (`socketCoverOf`), mm: float noise. */
const COVER_TOLERANCE_MM = 0.005;

/** With `--walls`, the walls' own summary lines too (the plumb rule, the rim, the columns, the floor, the height). */
const WALLS_LOG = /^\s*(plumb|rim|walls|columns|floor|height|bosses at):|^\s*mount\b/;

/** One thin-wall tier's reading: the minimum, where it is and the socket nearest to it. */
function tierReading(tier: ThicknessTier, sockets: readonly Pick<SocketCriticalPoints3D, 'keyId' | 'worldPosition'>[]): string {
  if (!tier.minAt) return `none (${tier.minAtDescription})`;
  const [x, y, z] = tier.minAt;
  const nearest = nearestSocketOf(sockets, tier.minAt);
  return `${tier.minMm.toFixed(3)} mm at (${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}), nearest socket ${nearest?.keyId ?? '-'} (${(nearest?.distanceMm ?? Infinity).toFixed(1)} mm)`;
}

/** The halves of `board` the options ask for: a split board's two bodies; a one-body board is Left. */
function halvesOf(board: LykillBoard, options: Options): { side: 'left' | 'right'; body: LykillSide }[] {
  const bodies = board.topology.bodies as LykillSide[];
  const all: { side: 'left' | 'right'; body: LykillSide }[] = bodies.includes('left') && bodies.includes('right')
    ? [{ side: 'left', body: 'left' }, { side: 'right', body: 'right' }]
    : [{ side: 'left', body: bodies[0] }];
  const halves = options.sides.length > 0 ? all.filter((h) => options.sides.includes(h.side)) : all;
  if (options.sides.length > 0 && halves.length < new Set(options.sides).size) {
    throw new Error(`${board.id} has no ${options.sides.filter((s) => !halves.some((h) => h.side === s)).join(' or ')} half`);
  }
  return halves;
}

export async function runPlateCheck(argv: string[], io: PlateCheckIo): Promise<number> {
  const options = parseArgs(argv);
  const parents = options.parents.length > 0 ? options.parents : Object.keys(PLATE_CHECK_PARENTS) as PlateCheckParentId[];
  const mf = await getManifold();
  const readAsset = (urlPath: string): Uint8Array => {
    const bytes = io.read(urlPath.replace(/^\//, ''));
    if (!bytes) throw new Error(`asset ${urlPath} not found`);
    return bytes;
  };
  let failed = 0, checked = 0;

  if (options.flat) {
    const run = await runFlatCheck(mf, options.boards, (board) => halvesOf(board, options), io, { mcu: options.mcu, trrs: options.trrs, powerSwitch: options.powerSwitch, encoder: options.encoder, part: options.part, cutThrough: options.cutThrough, faceplate: options.faceplate, mounts: options.mounts, fits: options.fits, ...(options.seat ? { seat: options.seat } : {}), ...(options.autoAttach ? { autoAttach: options.autoAttach } : {}), ...(options.wallEdit ? { wallEdit: options.wallEdit } : {}), ...(options.wallBottomEdit ? { wallBottomEdit: options.wallBottomEdit } : {}), holes: options.holes }, options.without, options.tent, options.cavityMm, options.poseTable, options.handPose, options.legs, options.restTwo ? 'pair' : options.rest, options.vault, options.pockets);
    if (run.checked === 0) { io.log('plate-check: no board matched'); return 1; }
    return run.failed > 0 ? 1 : 0;
  }

  if (options.ergonomic) {
    for (const boardId of options.boards) {
      // A board that is never welled is named and left unbuilt, as the app's mode refuses it (`wellRefusalOf`).
      const refusal = wellRefusalOf(await loadBoard(boardId));
      if (refusal !== null) {
        checked++;
        failed++;
        io.log(`plate-check: ${refusal}`);
        continue;
      }
      // `--hold` moves the keys on their half, through the drag's stop (`checkHalf`), and `--keep` after its first builds, not in the pose.
      const pose = await poseErgonomic(boardId, options.hold || options.keep ? { ...options.ergonomic, keyMoves: [] } : options.ergonomic, options.without);
      for (const line of pose.keyLines) io.log(`  ${line}`);
      // Each half's bar, for the cards over both halves (`barCardsLines`).
      const bars: ClearanceValidationReport[] = [];
      for (const { side, body } of halvesOf(pose.board, options)) {
        const label = `${options.walls ? 'shell-check' : 'plate-check'} ${boardId} ${pose.label} ${side}`;
        checked++;
        if (!pose.sculptedEngine) {
          failed++;
          io.log(`${label}: FAIL  not on the sculpted engine in this pose (an unassigned board, or a standard PCB shown): the flat engine builds its case, not this check`);
          io.log(`  ${exportPartsLine(pose.board, pose.state)}; parts ${pose.state.parts.map((p) => p.id).join(', ') || 'none'}`);
          continue;
        }
        const input: PlateCheckHalfInput = {
          mf, board: pose.renderBoard, side, body, state: pose.state, parent: pose.parent, variant: pose.state.socketVariant, readAsset,
        };
        const { pass, nodes, bar, partBodies } = checkHalf(mf, input, options, label, readAsset, io);
        if (!pass) failed++;
        if (!nodes) continue;
        const lowest = nodes.reduce((a, b) => (b.position[2] < a.position[2] ? b : a));
        io.log(`  keys: the lowest ${lowest.keyId}, its seat at z ${lowest.position[2].toFixed(2)} mm`);
        // Edge Meet: each extended key's meeting edge; `--trace`: every key's stages.
        for (const line of traceLines(nodes, options.ergonomic.trace)) io.log(`  ${line}`);
        // the half's build lines as the bar holds them (`plateCheck.barLines.ts`), counted as the bar counts them
        const collisions = collisionLines(pose, side, nodes, bar ?? [], partBodies);
        io.log(`  ${exportPartsLine(pose.board, pose.state)}`);
        if (!collisions.pass) failed++;
        for (const line of collisions.lines) io.log(`  ${line}`);
        bars.push(collisions.bar);
      }
      // With both halves checked, the bar's cards as the bar shows them: a line and its twin one card.
      if (bars.length === 2) for (const line of barCardsLines(bars, pose.renderBoard.switches)) io.log(`  ${line}`);
    }
    if (checked === 0) { io.log('plate-check: no board matched'); return 1; }
    return failed > 0 ? 1 : 0;
  }

  for (const listing of listBoards()) {
    if (options.boards.length > 0 && !options.boards.includes(listing.id)) continue;
    const board = await loadBoard(listing.id);
    if (!isSculptedBoard(board)) continue;
    const halves = halvesOf(board, options);

    for (const parent of parents) for (const { side, body } of halves) {
      const label = `${options.walls ? 'shell-check' : 'plate-check'} ${board.id} ${parent} ${side}`;
      checked++;
      const input: PlateCheckHalfInput = { mf, board, side, body, state: INITIAL_KEYBOARD_STATE, parent, readAsset };
      if (!checkHalf(mf, input, options, label, readAsset, io).pass) failed++;
    }
  }
  if (checked === 0) { io.log('plate-check: no sculpted board matched'); return 1; }
  return failed > 0 ? 1 : 0;
}

/**
 * The full case of a shell (`--walls`): the slab with each key's whole socket GLB unioned into its hole, as Hardware and
 * the export build it, checked as the slab is (in the solid's frame): one component, the full genus, no
 * self-intersection, no cap strike. Its verdict line (without the label) and the union's lines.
 */
function checkFull(
  mf: ManifoldToplevel, coarse: SculptedCoarseShell, d: PlateCheckHalfDerived, socket: SculptedSocketTemplate,
): { pass: boolean; line: string; log: string[] } {
  const side = coarse.side;
  const full = unionSocketBodies({ mf, mesh: coarse.real.holed(), sockets: d.sockets, board: socket.board, bodies: socket.bodies, slabGenus: coarse.expectedGenus + coarse.real.genusAdded() });
  const solid = new mf.Manifold(new mf.Mesh({ numProp: 3, ...(side === 'right' ? mirrorMeshX(full.mesh) : full.mesh) }));
  try {
    const topology = checkTopology(mf, solid, full.expectedGenus);
    const m = solid.getMesh();
    const intersect = checkIntersections(m.vertProperties, m.numProp, m.triVerts);
    const capStrike = checkCapStrikes(mf, solid, side === 'right' ? d.sockets.map(mirrorSocketX) : d.sockets, capPartOf(socket.board, d.st.defaultKeycapProfile));
    const thin = checkThicknessIn(full.mesh, d.sockets, thicknessBoxOf(d.sockets, socket, 'full'), coarse.real.cuts());
    publishShellChecks(side, 'the full case', d.sockets, { thin, capStrike });
    const pass =topology.pass && intersect.pass && capStrike.pass && thin.pass;
    const strikes = capStrike.strikes.length ? `; ${capStrike.strikes.map(describeCapStrike).join('; ')}` : '; no cap strike';
    return {
      pass,
      line: `${pass ? 'PASS' : 'FAIL'}  components ${topology.components}, genus ${topology.genus} / ${topology.expectedGenus}, self-intersections ${intersect.hits}, `
        + `thin wall ${thin.pass ? 'ok' : 'FAIL'} ${tierReading(thin.fail, d.sockets)}; ridges ${tierReading(thin.report, d.sockets)}, `
        + `volume ${topology.volumeMm3.toFixed(1)} mm3, union ${full.ms.toFixed(0)} ms${strikes}`,
      log: full.log,
    };
  } finally {
    solid.delete();
  }
}

/** A half's coarse shell as the app builds it, with `mounts` on its walls, stopped after `stopAfter`. */
function coarseShellOf(...args: Parameters<typeof coarseInputOf>): ReturnType<typeof buildSculptedCoarseShell> {
  return buildSculptedCoarseShell(coarseInputOf(...args));
}

/**
 * THE LEAST HEIGHT as the app reads it (`sculptedShell.reach.ts`): the half's plate built on `d` (the key well's reach is
 * the same at every height), its reach reported as the board's alone (a half is checked on its own figure, never on
 * another half's or another run's), and the half derived again on it.
 */
function onReportedReach(
  mf: ManifoldToplevel, input: PlateCheckHalfInput, d: PlateCheckHalfDerived, socket: ReturnType<typeof makePlateCheckSocket>, options: Options,
): PlateCheckHalfDerived {
  forgetKeyWellReach(input.board.id);
  const plate = coarseShellOf(mf, input, d, socket, options, [], 'plate', null);
  if (plate.keyWell) reportKeyWellReach(input.board.id, input.side, plate.keyWell);
  return derivePlateCheckHalfInputs(input);
}

/** The input of `coarseShellOf`'s build, which the export's solid reads too. */
function coarseInputOf(
  mf: ManifoldToplevel, input: PlateCheckHalfInput, d: PlateCheckHalfDerived, socket: ReturnType<typeof makePlateCheckSocket>, options: Options,
  mounts: MountToWallInput[], stopAfter: 'walls' | 'plate' | null, heightRecord: LykillWelledHeight | null, holes: SculptedShellHoles | null = null,
): SculptedCoarseShellInput {
  return {
    // The half's read of the record, as the app hands it to the build.
    heightRead: halfHeightReadOf(heightRecord, input.side, d.edits),
    holes,
    mf, socket, sockets: d.sockets, flange: d.flange, baseplate: options.walls ? d.baseplate : null, side: input.side, switchType: d.switchType,
    // Square the Top: the store's toggle, on a board the well pose curves only, as the app reads it
    edits: { ...d.edits, squareTop: !options.noSquareTop && input.state.sculptedSquareTop && !isSculptedBoard(input.board), squareEase: options.squareEase / 100, squareBarPitchDeg: options.barPitchDeg, squarePocketSlopeDeg: options.pocketSlopeDeg, squareFine: options.fine, ...(options.departureDisparity !== null ? { departureDisparity: options.departureDisparity } : {}), ...(options.wallThicknessMm !== null ? { thicknessMm: options.wallThicknessMm } : {}) },
    ...(stopAfter ? { stopAfter } : {}),
    mounts,
  };
}

/** A built half's bosses and feet in one line: each boss where the placement kept it (at its seed, or moved along the
 * ring and inward, mm) and the skipped, then each foot and its reason, any the edge could not clear, and the keys'
 * coverage. */
function mountingLine(coarse: SculptedCoarseShell): string {
  const plan = coarse.bosses;
  if (!plan) return 'mounting: none built';
  const moved = plan.bosses.filter((b) => b.slidMm > 0.05 || b.inwardMm > 0.005);
  const bosses = `bosses ${plan.bosses.length} of at least ${plan.minCount} (${plan.bosses.length - moved.length} at the seed, ${moved.length} moved${moved.length ? ` ${moved.map((b) => `${b.slidMm.toFixed(1)}+${b.inwardMm.toFixed(2)}`).join('/')} mm` : ''}, ${plan.skipped.length} skipped)`;
  const f = coarse.baseplate?.feet ?? [];
  const feet = f.length > 0 ? `feet ${f.length} at the screws, at ${f.map((x) => `(${x.x.toFixed(2)}, ${x.y.toFixed(2)})${x.at === 'screw' && x.pocketAt ? ` pocket slid ${Math.hypot(x.pocketAt.x - x.x, x.pocketAt.y - x.y).toFixed(2)} mm to (${x.pocketAt.x.toFixed(2)}, ${x.pocketAt.y.toFixed(2)})` : ''}`).join(' ')}` : 'no feet';
  return `mounting: ${bosses}; ${feet}`;
}

/** One half built and checked, its verdict line and its log lines printed; its key nodes when the inputs derived. */
function checkHalf(
  mf: ManifoldToplevel, input: PlateCheckHalfInput, options: Options, label: string, readAsset: (urlPath: string) => Uint8Array, io: PlateCheckIo,
): { pass: boolean; nodes: KeyNode[] | null; bar?: CaseFailure[]; partBodies?: KeyBodyObb[] } {
  const { side } = input;
  let nodes: KeyNode[] | null = null;
  // The bar's lines the build writes, as the app's engine writes them; a part on a wall's are shown only at Hardware.
  clearHalfBarLines(side);
  const atHardware = options.walls && options.hardware;
  try {
    // The board's parts (the store's list, the named parts in place of each kind `--mcu`, `--trrs` or `--switch` names):
    // the ones set in the faceplate are sockets of the plate, the rest are joined to the walls.
    const parts = plateCheckPartList(input.state.parts, options, 'welled');
    let state = input.state;
    // `--seat` on a welled half: the MCU's faceplate seat on this half, as the project holds a seat.
    if (options.seat && options.faceplate) {
      const board = input.board.id;
      state = { ...state, partSeatsByBoard: { ...state.partSeatsByBoard, [board]: { ...state.partSeatsByBoard[board], welled: { ...state.partSeatsByBoard[board]?.welled, 'check_mcu_1': { [side]: options.seat } } } } };
    }
    // `--hold` with `--key-nudge` or `--key-turn`: each key moved through the drag's stop on the half as it stands.
    for (const move of options.hold ? options.ergonomic?.keyMoves ?? [] : []) {
      const before = derivePlateCheckHalfInputs({ ...input, state, parts });
      io.log(`  ${heldKeyMoveLine(input.board.id, side, parts, before.faceplate, move, { nodes: before.nodes, keys: before.faceplateKeys })}`);
      const now = useKeyboardStore.getState();
      state = { ...state, keyOverrides: now.keyOverrides, thumbSwitchDeltas: now.thumbSwitchDeltas };
    }
    // `--turn`, and `--nudge` on a part in the faceplate: the part moved by the nudge card's call before the half is derived.
    // `--hold`: the move through its holder, the half's keys published as the app publishes them.
    const moving = options.turn || options.nudge ? derivePlateCheckHalfInputs({ ...input, state, parts }) : null;
    const faceplate = moving?.faceplate ?? [];
    const holder = moving && options.hold ? { nodes: moving.nodes, keys: moving.faceplateKeys } : null;
    const faceplateNudge = options.nudge && faceplate.some((fp) => fp.part.id === options.nudge?.id) ? options.nudge : null;
    if (options.turn) io.log(`  ${turnedPartLine(input.board.id, side, parts, faceplate, options.turn, holder)}`);
    if (faceplateNudge) io.log(`  ${nudgedFaceplatePartLine(input.board.id, side, parts, faceplate, faceplateNudge, holder)}`);
    if (options.turn || faceplateNudge) state = { ...state, partSeatsByBoard: useKeyboardStore.getState().partSeatsByBoard };
    // The stored height, as the app reads it: `--stored`'s file, else the board file's.
    const storedBytes = options.stored !== null ? io.read(options.stored) : null;
    if (options.stored !== null && !storedBytes) throw new Error(`--stored: no file ${options.stored} under the repository root`);
    const heightRecord: LykillWelledHeight | null = storedBytes
      ? JSON.parse(new TextDecoder().decode(storedBytes)) as LykillWelledHeight
      : fileWelledHeightOf(input.board, handSetIdOf(input.state)) ?? null;
    // A socket is placed by the check on the walls the half is first built with. Each half solves its own bosses, as
    // the app does: a right half builds nothing of the left.
    const first = derivePlateCheckHalfInputs({ ...input, state, parts });
    const socket = makePlateCheckSocket(input, first);
    try {
      const d = onReportedReach(mf, { ...input, state, parts }, first, socket, options);
      nodes = d.nodes;
      // The parts in the faceplate as resolved, before the build, so a build that throws still names where they stand.
      for (const fp of d.faceplate) io.log(`  ${faceplatePartLine(fp)}`);
      publishFaceplateBarLines(side, d.faceplate);
      const t0 = performance.now();
      let mounts = options.walls ? plateCheckMounts(mf, input.board, side, parts, readAsset, 'welled', d.anchor) : [];
      // `--nudge`: the walls built, the part moved by the nudge card's shift, and the half built on the seat it stored.
      const nudge = options.nudge && options.walls && !faceplateNudge ? options.nudge : null;
      if (nudge) {
        const pre = coarseShellOf(mf, input, d, socket, options, mounts, options.hardware ? null : 'walls', heightRecord);
        io.log(`  ${nudgedPartLine(input.board.id, side, pre.mounts, nudge)}`);
        mounts = plateCheckMounts(mf, input.board, side, parts, readAsset, 'welled', d.anchor);
      }
      // `--hole`, and the bored parts' bores: the half's surfaces read off its walls built with no hole, each hole placed
      // on them as the chip places it and each bore laid on them as the app lays it (`boreHolesOf`).
      let holes: SculptedShellHoles | null = null;
      const bores = d.faceplate.flatMap((fp) => fp.bore ?? []);
      if (options.holes.length > 0 || bores.length > 0) {
        const bare = coarseShellOf(mf, input, d, socket, options, mounts, 'walls', heightRecord);
        holes = sculptedHalfHoles(holeRecordsOn(options.holes, side, bare.holeFrames), side, boreHolesOf(bores, bare.holeFrames, side));
        io.log(`  ${holesLine(holes?.records ?? [])}`);
      }
      const stopAfter = options.walls && options.hardware ? null : options.walls ? 'walls' : 'plate';
      // `--keep`: the stage cache across the key's move, in place of the verdict; the sockets each build made are disposed with the block.
      if (options.keep && options.ergonomic) {
        const made: SculptedSocketTemplate[] = [];
        try {
          const lines = keepBlock(input.board.id, label, side, options.ergonomic.keyMoves[0], d.nodes, options.hardware, state, heightRecord, (on, record, cache) => {
            const onInput = { ...input, state: on };
            const onDerived = derivePlateCheckHalfInputs({ ...onInput, parts });
            const onSocket = makePlateCheckSocket(onInput, onDerived);
            made.push(onSocket);
            const onMounts = plateCheckMounts(mf, input.board, side, parts, readAsset, 'welled', onDerived.anchor);
            return buildSculptedCoarseShell({ ...coarseInputOf(mf, onInput, onDerived, onSocket, options, onMounts, stopAfter, record, holes), cache, screen: true });
          });
          for (const line of lines) io.log(line);
        } finally {
          for (const template of made) disposeSculptedSocketTemplate(template);
        }
        return { pass: true, nodes: null };
      }
      const coarseInput = coarseInputOf(mf, input, d, socket, options, mounts, stopAfter, heightRecord, holes);
      const coarse = buildSculptedCoarseShell(coarseInput);
      publishBuiltBarLines(side, coarse);
      // The check reads the build's real solid, which the build makes only when asked: its joins are made here, inside
      // the build's time.
      const built = coarse.real.holed();
      const whole = coarse.real.solid();
      const buildMs = performance.now() - t0;
      // The plate (or the shell, `--walls`) is in the build frame; the checks read it in the half's own frame, as the case is checked.
      // Walls not built leave the plate alone, checked as the plate is.
      const wallsBuilt = options.walls && coarse.walls?.built === true;
      const mesh = side === 'right' ? mirrorMeshX(built) : built;
      const solid = new mf.Manifold(new mf.Mesh({ numProp: 3, ...mesh }));
      try {
        const tc = performance.now();
        const topology = checkTopology(mf, solid, coarse.expectedGenus + coarse.real.genusAdded());
        const m = solid.getMesh();
        const intersect = checkIntersections(m.vertProperties, m.numProp, m.triVerts);
        // In the build frame with its sockets, as the app's thickness tier reads it (a mirrored mesh would put a right half's socket boxes on the wrong side).
        // The webbing's thin wall, on the case with its placeholders in (a hole leaves a skin at a step,
        // which the full case fills with the socket's band).
        const thin = checkSculptedShellThickness({ mesh: whole, sockets: d.sockets, socket, cuts: coarse.real.cuts() });
        // The case that prints: the real solid with every part's body unioned in last, as the export does.
        const printed = options.hardware && wallsBuilt ? plateCheckWelledPrinted(mf, coarse.real, mounts, coarse.mounts, side === 'right') : null;
        // The sockets in the solid's frame: a right half's are mirrored with its mesh, as the app's checks read them.
        const capStrike = checkCapStrikes(mf, solid, side === 'right' ? d.sockets.map(mirrorSocketX) : d.sockets, capPartOf(socket.board, d.st.defaultKeycapProfile));
        const checksMs = performance.now() - tc;
        publishShellChecks(side, 'the plate', d.sockets, { thin, capStrike });
        const full =wallsBuilt ? checkFull(mf, coarse, d, socket) : null;
        // Nothing of the loft or the web rises over a socket's top inside its footprint.
        const cover = socketCoverOf(mf, whole, d.sockets, socket.board);
        const pass = topology.pass && intersect.pass && thin.pass && capStrike.pass && (!options.walls || wallsBuilt) && (full?.pass ?? true)
          && cover.maxMm < COVER_TOLERANCE_MM && (printed?.ok ?? true);
        const wallIssues = coarse.walls?.issues.length ? `; walls: ${wallsBuilt ? '' : 'not built: '}${coarse.walls.issues.join('; ')}` : '';
        const strikes = capStrike.strikes.length ? `; ${capStrike.strikes.map(describeCapStrike).join('; ')}` : '; no cap strike';
        io.log(`${label}: ${pass ? 'PASS' : 'FAIL'}  components ${topology.components}, genus ${topology.genus} / ${topology.expectedGenus}, self-intersections ${intersect.hits}, `
          + `thin wall ${thin.pass ? 'ok' : 'FAIL'} ${tierReading(thin.fail, d.sockets)} (opposed faces, asserted at ${thin.minWallMm.toFixed(2)} mm); ridges ${tierReading(thin.report, d.sockets)}, `
          + `volume ${topology.volumeMm3.toFixed(1)} mm3, build ${buildMs.toFixed(0)} ms${options.walls ? ` (plate ${coarse.timings.plateMs.toFixed(0)}, walls ${coarse.timings.wallsMs.toFixed(0)}, mounting ${coarse.timings.mountingMs.toFixed(0)})` : ''} (checks ${checksMs.toFixed(0)} ms)${wallIssues}${strikes}`);
        const skinLine = barSkinLine(coarse.barSkins);
        if (skinLine) io.log(`  ${skinLine}`);
        const outline = coarse.walls?.outline ?? null;
        const restState = { ...input.state, ...(options.vault ? { wristRestVaultEnabled: true } : {}), ...(options.pockets ? { wristRestWeightsEnabled: true } : {}) };
        const restRead = !options.rest ? null
          : options.restTwo ? plateCheckRestPair(mf, restState, outline?.points ?? null, outline?.floorZ ?? 0, outline?.frontHeightMm ?? null, label)
            : plateCheckRest(mf, restState, outline?.points ?? null, outline?.floorZ ?? 0, outline?.frontHeightMm ?? null, label, side);
        for (const line of restRead?.lines ?? []) io.log(line);
        if (options.walls) for (const line of plateCheckMountLines(coarse.mounts, mounts)) io.log(`  ${line}`);
        if (holes) for (const line of coarse.log.filter((l) => l.startsWith('holes: '))) io.log(`  ${line}`);
        if (options.hardware && wallsBuilt) io.log(`  ${mountingLine(coarse)}`);
        if (options.hardware && wallsBuilt && options.ergonomic?.screws != null) for (const line of screwTableLines(coarse, options.ergonomic.screws)) io.log(`  ${line}`);
        if (nudge) io.log(`  ${nudgeSettledLine(input.board.id, side, coarse.mounts, nudge)}`);
        // The real solid's own word on the parts it set in and each arm (`mountToWall.setIn.ts`).
        for (const line of coarse.real.log.filter((l) => l.startsWith('set in: ') && (l.includes(' bod') || l.includes(' arm ')))) io.log(`  ${line}`);
        if (printed) io.log(`  ${printed.line}`);
        // The export's own readings of its one solid (`sculptedExportSolid`): the tripwire and the baseplate's fit.
        if (printed) {
          const exported = sculptedExportSolid({ coarseInput, coarse });
          const t = exported.tripwire;
          publishExportBarLines(side, t, exported.baseplateVerdict);
          const exportChecks = sculptedExportChecks({ coarseInput, coarse, mesh: exported.mesh, keycapProfile: d.st.defaultKeycapProfile });
          io.log(`  export thin wall: ${exportChecks.thin.pass ? 'ok' : 'FAIL'} ${tierReading(exportChecks.thin.fail, d.sockets)}`);
          io.log(`  export: tripwire ${t.pass ? 'ok' : 'FAIL'} ${t.components} bod${t.components === 1 ? 'y' : 'ies'}, genus ${t.genus} / ${t.expectedGenus}; baseplate ${exported.baseplateVerdict ? (exported.baseplateVerdict.pass ? 'ok, shares nothing with the case' : `FAIL ${exported.baseplateVerdict.issues.join('; ')}`) : 'none'}`);
        }
        // The board's height and the floor the build stood at (the bosses' need and the parts' rooms under the keys);
        // a solve's record to store, whole.
        if (options.walls) io.log(`  height: board ${d.boardHeightMm.toFixed(2)} mm, the floor ${coarse.height ? `${coarse.height.depthMm.toFixed(2)} mm under the plate's lowest vertex` : 'as asked (nothing to solve)'}`);
        if (options.walls && coarse.height?.record) {
          io.log(`  stored height: ${JSON.stringify(heightWith(heightRecord, side, coarse.height.record))}`);
        }
        if (options.walls) {
          const box = socketKeepOutBox(socket.board.switchType, socket.board.socketVariant);
          const tier = (t: KeepOutTier): string => `${(2 * t.halfXMm).toFixed(2)} x ${(2 * t.halfYMm).toFixed(2)} to ${t.bottomMm.toFixed(2)}`;
          io.log(`  keep-out: ${socket.board.switchType} ${socket.board.socketVariant}: ${box.socket ? `${tier(box.socket)} (the socket)` : box.refusal}, ${tier(box.switchBody)} (the switch)${box.hanging ? `, ${tier(box.hanging)} (hanging)` : ''}`);
        }
        io.log(`  cover: the largest loft height above any socket's top inside its footprint ${cover.maxMm.toFixed(2)} mm${cover.maxMm >= COVER_TOLERANCE_MM && cover.keyId ? ` (${cover.keyId})` : ''}`);
        for (const line of [...coarse.log, ...coarse.real.log]) if (NOTCH_LOG.test(line) || (options.walls && WALLS_LOG.test(line))) io.log(`  ${line.trimStart()}`);
        if (full) {
          io.log(`${label} full: ${full.line}`);
          for (const line of full.log) io.log(`  ${line}`);
        }
        return { pass: pass && (restRead?.pass ?? true), nodes, bar: halfBarLines(side, atHardware), partBodies: partBodiesOf(Object.fromEntries(coarse.mounts.map((r) => [r.id, r])), parts, side, 'welled') };
      } finally {
        solid.delete();
      }
    } finally {
      disposeSculptedSocketTemplate(socket);
    }
  } catch (err) {
    io.log(`${label}: FAIL  build threw: ${err instanceof Error ? err.message : String(err)}`);
    publishFrameBarLine(side, err);
    return { pass: false, nodes, bar: halfBarLines(side, atHardware) };
  }
}
