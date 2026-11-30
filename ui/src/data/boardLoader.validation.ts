/**
 * The board file's checks at load time (`validateBoardFile`, the one entry the loader and `npm run board:validate`
 * call): its required fields, its switches, its pose and thumb declarations, its assignment, its welled layout, its
 * parts and its controller records. A board failing any check is refused by a named `BoardValidationError`; the
 * board-write server reads several of the checks on its own.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { fileSetsPose, LYKILL_SWITCH_COMPATIBILITY, type LykillBoard, type LykillSwitch } from '../types/lykillBoard';
import { KEYCAP_FOOTPRINT_MM } from './keyPitch.footprints';
import { TEXTURES } from '../types/keyboardTypes.texture';
import { LYKILL_TEXTURE_KEYS } from '../types/lykillBoard.textures';
import { markRecordProblem } from './boardLoader.validation.marks';
import { acceptedCautionsProblem } from '../types/lykillBoard.cautions';
import { keymapProblem } from '../types/lykillBoard.keymap';
import { fail, isRecord } from './boardLoader.validation.fail';
import { type PartKindOptions, validateBoardParts } from './boardLoader.validation.parts';
import { validateBoardKeySpecs } from './boardLoader.validation.keySpecs';
import type { LykillSide } from '../types/lykillBoard.side';
import { caseBlockProblem } from '../stores/projectStore.fields';
import { validateBoardFlat } from './boardLoader.validation.stamp';
import { validateBoardAssignment } from './boardLoader.validation.assignment';
import { validateBoardWelled } from './boardLoader.validation.welled';
import { validateBoardHandSets, validateNoOldPoseShape } from './boardLoader.validation.handSets';

/** The app's keycap profiles, the ones a file's `keycapProfile` may name (a save's too, `boardBuild.checks.ts`). */
export const KEYCAP_PROFILE_IDS = Object.keys(KEYCAP_FOOTPRINT_MM);
export const isKeycapProfile = (value: unknown): boolean => typeof value === 'string' && KEYCAP_PROFILE_IDS.includes(value);

/**
 * The board's checks at load time:
 *  - switches[] is a non-empty array
 *  - every switch has side present in topology.bodies
 *  - every switch has x, y, rotationDeg as finite numbers
 *  - every switch has col, row as non-negative integers
 *  - no two switches share the same id
 *  - Tier 1 (sourceFormat: kicad): assets.njosnPath is present (the njosn holds the outline), and assets.<side>.glbPath is present
 *    for every body listed in topology.bodies
 *  - `posedBy` is declared, `file` or `ergonomics` (`validateBoardPosedBy`); a file without it
 *    is refused.
 *  - A switch's `z`, `tiltXDeg` or `tiltYDeg` may be
 *    non-zero ONLY when the file sets the pose (`fileSetsPose`). A board the
 *    ergonomics pose is rejected by name if any switch carries a non-zero
 *    `z`, `tiltXDeg` or `tiltYDeg` -- those fields are a stored 3D pose, and
 *    the hand model's pose assumes z = 0 and no tilt for every switch.
 *  - An `assignment`, when present, passes `validateBoardAssignment`.
 *  - `poseDefaults`, when present, passes `validateBoardPoseDefaults`; a board with none is valid.
 *  - A `flatOnly` board carries no `welled` block (`validateBoardFlatOnly`).
 *  - The board's parts, when present, pass `validateBoardParts` against `partKinds`.
 *  - the controller records, when present, pass `validateBoardControllers` (a PCB board's carry a bay).
 *  - a switch's `keycapProfile` and the board's, when present, name a keycap profile of the app.
 *  - `keySpecs`, when present, and each switch's `spec` pass `validateBoardKeySpecs`.
 *  - `textures`, when present, passes `validateBoardTextures`.
 *  - `case`, when present, passes `validateBoardCase`; a board with none is valid.
 *  - a file of the old shape (a top-level `handPoseMoves`; `poseDefaults.handSize`, `skra` or `stampHand`; the welled
 *    block's moves, heights or neither places; a part's welled seat) is refused by name (`validateNoOldPoseShape`,
 *    `validateBoardWelled`, `validateBoardParts`).
 *  - `handSets`, when present, and the default flag (`poseDefaults.handSet`) pass `validateBoardHandSets`: each set's
 *    hand stamp, its moves (each `stamp` passing `stampProblem`), its neither places, its parts' welled seats, its
 *    heights.
 *  - `flat`, when present, passes `validateBoardFlat` (its board height).
 *  - `marks`, `userMarks` and `padNames`, when present, pass `markRecordProblem`.
 *  - `acceptedCautions`, when present, passes `acceptedCautionsProblem`.
 *  - `keymap`, when present, passes `keymapProblem` (one layer).
 *  - `hardware.switchCompatibility`, when present, is a non-empty list of the standards of `LYKILL_SWITCH_COMPATIBILITY`.
 *
 * `source` is a human-readable label for the offending file (a path, or the
 * board id when no path is available) named in the thrown error. Never
 * returns a defaulted or partially-accepted board: any failure throws
 * `BoardValidationError` and the caller must not store the board.
 */
export function validateLykillBoard(board: LykillBoard, source: string, partKinds: PartKindOptions): void {
  const id = board.id ?? '(missing id)';
  const bodies = new Set<LykillSide>(board.topology?.bodies ?? []);

  if (!Array.isArray(board.switches) || board.switches.length === 0) {
    fail(id, source, 'switches[]', 'must be a non-empty array');
  }
  validateBoardPosedBy(board, source);
  validateNoOldPoseShape(board, source);
  validateBoardPoseDefaults(board, source);
  validateBoardFlatOnly(board, source);
  validateBoardTextures(board, source);
  validateBoardCase(board, source);
  validateBoardFlat(board, source);
  const marksProblem = markRecordProblem(board);
  if (marksProblem) fail(id, source, marksProblem.field, marksProblem.detail);
  const cautionsProblem = acceptedCautionsProblem(board.acceptedCautions);
  if (cautionsProblem) fail(id, source, cautionsProblem.field, cautionsProblem.detail);
  const compatibility: unknown = board.hardware?.switchCompatibility;
  if (compatibility !== undefined && (!Array.isArray(compatibility) || compatibility.length === 0
    || !compatibility.every((entry) => (LYKILL_SWITCH_COMPATIBILITY as readonly unknown[]).includes(entry)))) {
    fail(id, source, 'hardware.switchCompatibility', `must be a non-empty list of ${LYKILL_SWITCH_COMPATIBILITY.join(', ')} when present; got ${JSON.stringify(compatibility)}`);
  }
  const keymapIssue = board.keymap === undefined ? null : keymapProblem(board.keymap);
  if (keymapIssue) fail(id, source, keymapIssue.field, keymapIssue.detail);
  if (board.keycapProfile !== undefined && !isKeycapProfile(board.keycapProfile)) {
    fail(id, source, 'keycapProfile', `must be one of ${KEYCAP_PROFILE_IDS.join(', ')} when present; got ${JSON.stringify(board.keycapProfile)}`);
  }

  const seenIds = new Set<string>();
  (board.switches as LykillSwitch[]).forEach((sw, index) => {
    const label = sw?.id ?? `(index ${index}, missing id)`;

    if (!sw.side || !bodies.has(sw.side)) {
      fail(
        id,
        source,
        `switches[${label}].side`,
        `must be one of topology.bodies (${[...bodies].join(', ')}); got ${JSON.stringify(sw.side)}`,
      );
    }

    if (typeof sw.x !== 'number' || !Number.isFinite(sw.x)) {
      fail(id, source, `switches[${label}].x`, `must be a finite number; got ${JSON.stringify(sw.x)}`);
    }
    if (typeof sw.y !== 'number' || !Number.isFinite(sw.y)) {
      fail(id, source, `switches[${label}].y`, `must be a finite number; got ${JSON.stringify(sw.y)}`);
    }

    if (typeof sw.rotationDeg !== 'number' || !Number.isFinite(sw.rotationDeg)) {
      fail(id, source, `switches[${label}].rotationDeg`, `must be a finite number; got ${JSON.stringify(sw.rotationDeg)}`);
    }

    if (sw.pinsLed !== undefined && sw.pinsLed !== 'north' && sw.pinsLed !== 'south') {
      fail(id, source, `switches[${label}].pinsLed`, `must be "north" or "south" when present; got ${JSON.stringify(sw.pinsLed)}`);
    }

    if (sw.keycapProfile !== undefined && !isKeycapProfile(sw.keycapProfile)) {
      fail(id, source, `switches[${label}].keycapProfile`, `must be one of ${KEYCAP_PROFILE_IDS.join(', ')} when present; got ${JSON.stringify(sw.keycapProfile)}`);
    }

    if (typeof sw.col !== 'number' || !Number.isInteger(sw.col) || sw.col < 0) {
      fail(id, source, `switches[${label}].col`, `must be a non-negative integer; got ${JSON.stringify(sw.col)}`);
    }
    if (typeof sw.row !== 'number' || !Number.isInteger(sw.row) || sw.row < 0) {
      fail(id, source, `switches[${label}].row`, `must be a non-negative integer; got ${JSON.stringify(sw.row)}`);
    }

    // z / tiltXDeg / tiltYDeg are a stored 3D pose, valid only on a board whose file sets the pose. The hand model's
    // pose assumes every switch is z = 0 with no tilt.
    if (!fileSetsPose(board)) {
      if (typeof sw.z === 'number' && sw.z !== 0) {
        fail(
          id,
          source,
          `switches[${label}].z`,
          `must be 0 on a board the ergonomics pose (posedBy is not "file"); got ${JSON.stringify(sw.z)}`,
        );
      }
      if (typeof sw.tiltXDeg === 'number' && sw.tiltXDeg !== 0) {
        fail(
          id,
          source,
          `switches[${label}].tiltXDeg`,
          `must be absent or 0 on a board the ergonomics pose (posedBy is not "file"); got ${JSON.stringify(sw.tiltXDeg)}`,
        );
      }
      if (typeof sw.tiltYDeg === 'number' && sw.tiltYDeg !== 0) {
        fail(
          id,
          source,
          `switches[${label}].tiltYDeg`,
          `must be absent or 0 on a board the ergonomics pose (posedBy is not "file"); got ${JSON.stringify(sw.tiltYDeg)}`,
        );
      }
    }

    if (sw.id != null) {
      if (seenIds.has(sw.id)) {
        fail(id, source, 'switches[].id', `duplicate id ${JSON.stringify(sw.id)}`);
      }
      seenIds.add(sw.id);
    }
  });

  if (board.sourceFormat === 'kicad') {
    if (!board.assets?.njosnPath) {
      fail(id, source, 'assets.njosnPath', 'is required on a kicad board: the njosn holds its outline');
    }

    // A PCB board that can carry a Choc V1 says, per switch on a footprint, which side the footprint drills the pins
    // on; the switch's turn follows it, with no guess for a footprint switch that lacks it. A key added in the app has
    // no footprint and no pins, and takes the LED rule as a hand-wired key does.
    if (board.hardware?.switchCompatibility?.includes('ChocV1')) {
      for (const sw of board.switches as LykillSwitch[]) {
        if (sw.njosn !== undefined && sw.pinsLed === undefined) {
          fail(id, source, `switches[${sw.id}].pinsLed`, 'is required on a footprint switch of a kicad board that lists ChocV1: the pin side of its footprint, read at ingest');
        }
      }
    }

    for (const body of bodies) {
      const glbPath = board.assets?.[body]?.glbPath;
      if (!glbPath) {
        fail(
          id,
          source,
          `assets.${body}.glbPath`,
          `is required for Tier 1 (sourceFormat: kicad) body "${body}"; got ${JSON.stringify(glbPath)}`,
        );
      }
    }
  }

  if (board.assignment !== undefined) validateBoardAssignment(board, source);
  if (board.welled !== undefined) validateBoardWelled(board, source);
  if (board.parts !== undefined) validateBoardParts(board, source, partKinds);
  validateBoardHandSets(board, source);
  validateBoardKeySpecs(board, source, KEYCAP_PROFILE_IDS);
  validateBoardControllers(board, source);
}

/** The pose defaults' numbers, with the range each holds when present (the sliders: tent and tilt -30 to 30, gaps 0 to 6 mm). */
const POSE_NUMBER_RANGES = [
  ['tentDeg', -30, 30], ['tiltDeg', -30, 30], ['rowGapMm', 0, 6], ['columnGapMm', 0, 6],
] as const;

/**
 * The board's pose defaults (`poseDefaults`), when the file has the block: every field optional and checked where
 * present. The board's own are the tent and tilt, the row and column gaps, and the default flag (`handSet`, checked
 * against the hand sets, `validateBoardHandSets`). Each number is held to its slider's range. Any other field is
 * refused by name.
 */
export function validateBoardPoseDefaults(board: LykillBoard, source: string): void {
  const id = board.id ?? '(missing id)';
  const block: unknown = board.poseDefaults;
  if (block === undefined) return;
  if (!isRecord(block)) fail(id, source, 'poseDefaults', 'must be an object');
  const known = new Set<string>(['handSet', ...POSE_NUMBER_RANGES.map(([f]) => f)]);
  for (const key of Object.keys(block)) {
    if (!known.has(key)) fail(id, source, `poseDefaults.${key}`, 'is not a pose default');
  }
  for (const [field, min, max] of POSE_NUMBER_RANGES) {
    const v = block[field];
    if (v === undefined) continue;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) {
      fail(id, source, `poseDefaults.${field}`, `must be a number from ${min} to ${max}; got ${JSON.stringify(v)}`);
    }
  }
}

/**
 * The board's `case` block, when present (`LykillBoard.case`): an object whose keys are fields of the board's case
 * (the `board` places of `projectStore.fields.ts`) and whose values are each the kind the store holds there. Any other
 * key, or a value of another kind, is refused by name; a field the block lacks is no fault.
 */
export function validateBoardCase(board: LykillBoard, source: string): void {
  const id = board.id ?? '(missing id)';
  const block: unknown = board.case;
  if (block === undefined) return;
  const problem = caseBlockProblem(block);
  if (problem !== null) fail(id, source, problem.field, problem.detail);
}

/**
 * The board's `textures` block, when present (`LykillTextures`): an object whose keys are the five pieces and whose
 * values are each a texture of the app (`TEXTURES`). Any other key, or a value that is no texture, is refused by name.
 */
export function validateBoardTextures(board: LykillBoard, source: string): void {
  const id = board.id ?? '(missing id)';
  const block: unknown = board.textures;
  if (block === undefined) return;
  if (!isRecord(block)) fail(id, source, 'textures', 'must be an object when present');
  const known: readonly string[] = LYKILL_TEXTURE_KEYS;
  const ids = TEXTURES.map((t) => t.id);
  for (const [key, value] of Object.entries(block)) {
    if (!known.includes(key)) fail(id, source, `textures.${key}`, `is not a piece that wears a texture (${known.join(', ')})`);
    if (typeof value !== 'string' || !(ids as readonly string[]).includes(value)) {
      fail(id, source, `textures.${key}`, `must be one of ${ids.join(', ')}; got ${JSON.stringify(value)}`);
    }
  }
}

/** Who may set a board's pose (`LykillPosedBy`). */
const POSED_BY: readonly string[] = ['file', 'ergonomics'];

/**
 * The top-level `posedBy`, who sets the board's pose, declared in every file: `file` or
 * `ergonomics`. No default: a file without it is refused.
 */
function validateBoardPosedBy(board: LykillBoard, source: string): void {
  const posedBy: unknown = board.posedBy;
  if (typeof posedBy !== 'string' || !POSED_BY.includes(posedBy)) {
    fail(board.id ?? '(missing id)', source, 'posedBy', `must be one of ${POSED_BY.join(', ')} (who sets the board's pose: its file, or the hand model); got ${JSON.stringify(posedBy)}`);
  }
}

/** `flatOnly`, which when present is `true` and stands in a file with no `welled` block (the board is never welled). */
function validateBoardFlatOnly(board: LykillBoard, source: string): void {
  const id = board.id ?? '(missing id)';
  if (!('flatOnly' in board)) return;
  if ((board.flatOnly as unknown) !== true) fail(id, source, 'flatOnly', `must be true when present; got ${JSON.stringify(board.flatOnly)}`);
  if (board.welled !== undefined) fail(id, source, 'welled', 'must not be in the file of a flatOnly board: the board is never welled');
}

/**
 * Everything a board FILE must pass before it is accepted, in order: its required top-level fields (the schema's,
 * `LykillBoard`; `topology.bodies` a non-empty list), the board's checks (`validateLykillBoard`) and the file's own
 * declarations (`validateBoardFileDeclarations`). The one entry the loader and `npm run board:validate` both call;
 * both follow it with the switch standard's check (`validateSwitchStandard`, `boardSwitchStandard.ts`), which reads
 * the peripheral catalog and so stays out of this module, which the board-write server loads on the node side.
 */
export function validateBoardFile(board: LykillBoard, source: string, partKinds: PartKindOptions): void {
  const id = board.id ?? '(missing id)';
  for (const field of ['id', 'name', 'sourceFormat', 'generatedAt', 'topology', 'hardware', 'peripherals', 'geometry', 'assets'] as const) {
    if (!board[field]) fail(id, source, field, 'is required');
  }
  if (!Array.isArray(board.topology.bodies) || board.topology.bodies.length === 0) {
    fail(id, source, 'topology.bodies', `must be a non-empty list; got ${JSON.stringify(board.topology.bodies)}`);
  }
  validateLykillBoard(board, source, partKinds);
  validateBoardFileDeclarations(board, source);
}

/**
 * A board FILE never carries `isThumb`, `anatomicalCol` or `hardware.primaryThumb`; the loader
 * sets them in memory from the assignment (`applyBoardAssignment`), the one place a key's finger, thumb role and
 * primary thumb live; nor `hardware.totalKeys`, `keysPerBody` or `thumbKeysPerBody`, the key counts being read off the
 * switches (`keyCountsOf`); nor, on a layout board (no njosn), `topology.pcbNativeHalf`, the half a PCB draws. Run on
 * the file as read, before the assignment is applied (the in-memory board carries them).
 */
export function validateBoardFileDeclarations(board: LykillBoard, source: string): void {
  const id = board.id ?? '(missing id)';
  for (const sw of board.switches) {
    for (const field of ['isThumb', 'anatomicalCol'] as const) {
      if (field in sw) {
        fail(id, source, `switches[${sw.id}].${field}`, `must not be in the file: a key's finger and thumb role come from the board's assignment only`);
      }
    }
  }
  if (board.hardware && 'primaryThumb' in board.hardware) {
    fail(id, source, 'hardware.primaryThumb', `must not be in the file: the primary thumb comes from the board's assignment only`);
  }
  for (const field of ['totalKeys', 'keysPerBody', 'thumbKeysPerBody']) {
    if (board.hardware && field in board.hardware) {
      fail(id, source, `hardware.${field}`, `must not be in the file: the key counts come from the board's switches only`);
    }
  }
  // The half a PCB draws is a PCB board's fact (its file points to an njosn); a layout board has no PCB.
  if (board.topology && 'pcbNativeHalf' in board.topology && !board.assets?.njosnPath) {
    fail(id, source, 'topology.pcbNativeHalf', 'must not be in the file of a layout board: it names the half a PCB draws, and a layout board has no PCB');
  }
}

const isPositive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;

/**
 * A board's controller records (`geometry.mcus`): each names a side the board has and carries `x`, `y` and `rotationDeg`
 * as finite numbers. A PCB board (its file points to an njosn)
 * carries a bay on every record: at least one row, each of whole `pins` and a positive `pitchMm`, and a positive
 * `rowSpacingMm`.
 */
function validateBoardControllers(board: LykillBoard, source: string): void {
  const records = board.geometry?.mcus;
  if (records === undefined) return;
  if (!Array.isArray(records)) fail(board.id ?? '(missing id)', source, 'geometry.mcus', 'must be an array');
  const bodies = new Set<string>(board.topology?.bodies ?? []);
  const pcb = Boolean(board.assets?.njosnPath);
  records.forEach((record, i) => {
    const at = `geometry.mcus[${i}]`;
    if (!bodies.has(record.side)) fail(board.id ?? '(missing id)', source, `${at}.side`, `must be one of topology.bodies; got ${JSON.stringify(record.side)}`);
    for (const field of ['x', 'y', 'rotationDeg'] as const) {
      if (typeof record[field] !== 'number' || !Number.isFinite(record[field])) fail(board.id ?? '(missing id)', source, `${at}.${field}`, `must be a finite number; got ${JSON.stringify(record[field])}`);
    }
    if (record.bay === undefined) {
      if (pcb) fail(board.id ?? '(missing id)', source, `${at}.bay`, 'is required on a PCB board (its pin rows)');
      return;
    }
    const { rows, rowSpacingMm } = record.bay;
    if (!Array.isArray(rows) || rows.length === 0) fail(board.id ?? '(missing id)', source, `${at}.bay.rows`, 'must be a non-empty array');
    rows.forEach((row, r) => {
      if (!Number.isInteger(row.pins) || row.pins < 1) fail(board.id ?? '(missing id)', source, `${at}.bay.rows[${r}].pins`, `must be a whole number of at least 1; got ${JSON.stringify(row.pins)}`);
      if (!isPositive(row.pitchMm)) fail(board.id ?? '(missing id)', source, `${at}.bay.rows[${r}].pitchMm`, `must be a positive number; got ${JSON.stringify(row.pitchMm)}`);
    });
    if (!isPositive(rowSpacingMm)) fail(board.id ?? '(missing id)', source, `${at}.bay.rowSpacingMm`, `must be a positive number; got ${JSON.stringify(rowSpacingMm)}`);
  });
}
