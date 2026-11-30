/**
 * boardSwitchStandard.ts -- the switch standard a board is at.
 *
 * The file is the source: `hardware.switchCompatibility`, the typed list (`MX`, `MX-hotswap`, `ChocV2`,
 * `ChocV2-hotswap`, `ChocV1`, `KS33`: the store's spelling of each standard), written into the PCB files from the catalog
 * string and carried into every hand-wired copy by the save. The hotswap variants name the same standard as their
 * plain form; the socket variant is the project's own choice.
 *
 * Two readers. `boardSwitchTypes` is what the file lists, as the app's switch types, in the file's order, empty
 * when it lists nothing: a PCB-tier board in PCB mode shows one of these or nothing at all (the
 * fail-loudly rule: no default, no fallback). `nativeSwitchOf` is the standard a board's stored positions are at: the
 * first the file lists; for a file that lists none, the one its key pitch is drawn at (`spacingStandardOf`): MX at
 * 19.05 mm, Choc V1 at 17 mm along the column. A file that lists none and whose pitch fits neither is refused at load
 * (`switchStandardRefusal`). The pitch a layout board is scaled from.
 *
 * The load rule. `switchOnLoad` is the one answer to "which switch does this board load
 * with": a PCB-tier board takes MX when its file lists MX and its key spacing (`pcbSpacingStandardOf`, the first
 * listed standard) fits MX caps (`capFitsSpacing`), else its first listed standard, and NOTHING when it lists none
 * (null: the board is unshowable in PCB mode, no default and no fallback); a layout-tier board takes
 * `nativeSwitchOf`, and with it the cap its standard defaults to (MX: XDA; Choc V1: Choc). The project's current switch
 * does not enter into it. `pickableSwitchTypes` is what the pickers offer, `defaultKeycapProfileOf` the one keycap rule.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */
import type { LykillBoard, LykillSwitch, LykillSwitchCompatibility } from '@/types/lykillBoard';
import type { KeycapProfile, SwitchType } from '@/types/keyboardTypes.catalogEnums';
import { keySwitchPartOf } from './partCatalog';
import { ALL_SWITCH_TYPES } from './partCatalog.keyParts';
import { BoardValidationError } from './boardLoader.validation.fail';

/**
 * The keycap profile a switch family defaults to (the default profile follows the switch
 * family): the `defaultProfile` of the cap its folder declares (`KEY_PARTS`). The one rule: the store's opening value, a
 * board's load and every switch change read it; a profile the user picks stands until the switch family changes, then
 * this one takes its place. Throws, naming it, for a standard whose part takes no keycap.
 */
export function defaultKeycapProfileOf(switchType: SwitchType): KeycapProfile {
  const { cap } = keySwitchPartOf(switchType).key;
  if (cap.kind !== 'keycap') throw new Error(`switch standard ${switchType}: its part takes no keycap (${cap.kind})`);
  return cap.defaultProfile;
}

/** The picker's name for each standard. */
export const SWITCH_TYPE_LABEL: Record<SwitchType, string> = {
  MX: 'Cherry MX',
  ChocV2: 'Kailh Choc v2',
  ChocV1: 'Kailh Choc v1',
  KS33: 'Gateron KS-33',
};

/** The standard each file value names (the hotswap variants name the standard of their plain form). */
const SWITCH_TYPE_OF: Record<LykillSwitchCompatibility, SwitchType> = {
  'MX': 'MX',
  'MX-hotswap': 'MX',
  'ChocV2': 'ChocV2',
  'ChocV2-hotswap': 'ChocV2',
  'ChocV1': 'ChocV1',
  'KS33': 'KS33',
};

type BoardStandards = Pick<LykillBoard, 'hardware'> | null | undefined;

/** A board as the native standard reads it: its listed standards and its keys. */
type NativeStandardBoard = Pick<LykillBoard, 'hardware' | 'switches'>;

/** The switch types the file lists, in its order, each once; empty when it lists none or none the app knows. */
export function boardSwitchTypes(board: BoardStandards): SwitchType[] {
  const listed = board?.hardware.switchCompatibility ?? [];
  const types: SwitchType[] = [];
  for (const entry of listed) {
    const type = SWITCH_TYPE_OF[entry];
    if (type && !types.includes(type)) types.push(type);
  }
  return types;
}

/** How far a key's nearest step may lie from a standard's column step and still read as it, mm. */
const COLUMN_STEP_ROOM_MM = 0.4;

/**
 * The standards a key pitch is read as. Choc V1 stands for both Choc standards: the pitch does not tell them apart,
 * and Choc V2 takes the XDA cap, which is wider than a 17 mm step.
 */
const SPACING_STANDARDS: readonly SwitchType[] = ['MX', 'ChocV1'];

/** Each switch list's read, kept per list: the read is the same for the same keys. */
const spacingReads = new WeakMap<readonly LykillSwitch[], SwitchType | null>();

/**
 * The standard a board's keys are spaced at, or null when the pitch fits none. A key's nearest step to a key of its
 * own body is its step along its column; the standard whose column step (its pitch's y) more than half the keys take
 * is the board's.
 */
function spacingStandardOf(board: Pick<LykillBoard, 'switches'>): SwitchType | null {
  const held = spacingReads.get(board.switches);
  if (held !== undefined) return held;
  const nearest: number[] = [];
  for (const key of board.switches) {
    let step = Infinity;
    for (const other of board.switches) {
      if (other !== key && other.side === key.side) step = Math.min(step, Math.hypot(other.x - key.x, other.y - key.y));
    }
    if (Number.isFinite(step)) nearest.push(step);
  }
  const read = SPACING_STANDARDS.find((standard) => {
    const columnStep = keySwitchPartOf(standard).key.pitchMm.y;
    return nearest.filter((step) => Math.abs(step - columnStep) < COLUMN_STEP_ROOM_MM).length > nearest.length / 2;
  }) ?? null;
  spacingReads.set(board.switches, read);
  return read;
}

/**
 * The board file's switch standard check, after `validateBoardFile` in the loader and the validate script: a file
 * that lists none and whose keys are spaced for none is refused by a `BoardValidationError`. It reads the catalog's
 * pitches, so it lives here and not in the validation module the board-write server loads on the node side.
 */
export function validateSwitchStandard(board: LykillBoard, source: string): void {
  if (boardSwitchTypes(board).length > 0 || spacingStandardOf(board)) return;
  const pitches = SPACING_STANDARDS.map((standard) => `${SWITCH_TYPE_LABEL[standard]} ${keySwitchPartOf(standard).key.pitchMm.y} mm`);
  throw new BoardValidationError(board.id, source, 'hardware.switchCompatibility',
    `lists no standard and the keys' pitch along a column fits none (${pitches.join(', ')}): the file must list its standard`);
}

/**
 * The standard a board's stored positions are at: the first the file lists, else the one its key pitch reads as
 * (`spacingStandardOf`). Throws for a board that lists none and is spaced for none, which the load refuses first
 * (`validateSwitchStandard`).
 */
export function nativeSwitchOf(board: NativeStandardBoard): SwitchType {
  const listed = boardSwitchTypes(board)[0];
  if (listed) return listed;
  const read = spacingStandardOf(board);
  if (!read) throw new Error("a board that lists no switch standard and whose keys' pitch fits none is read for its standard");
  return read;
}

/**
 * The standard whose spacing a PCB's keys sit at: the first the file lists (a Choc-pitch board lists Choc first, an
 * MX-pitch board MX first). None when the keys are not on a PCB in PCB mode (`pcbBoardInPcbMode`), where they are
 * placed to the picked switch, or when the file lists none.
 */
export function pcbSpacingStandardOf(board: BoardStandards, pcbBoardInPcbMode: boolean): SwitchType | undefined {
  return pcbBoardInPcbMode ? boardSwitchTypes(board)[0] : undefined;
}

/**
 * Whether a cap of the `capStandard` switch fits keys spaced at the `spacingStandard`'s pitch: its pitch is no wider on
 * either axis. The one test behind a key's cap refusal (`capRefusalOf`) and a board's load switch (`switchOnLoad`).
 */
export function capFitsSpacing(capStandard: SwitchType, spacingStandard: SwitchType): boolean {
  const cap = keySwitchPartOf(capStandard).key.pitchMm;
  const keys = keySwitchPartOf(spacingStandard).key.pitchMm;
  return cap.x <= keys.x + 1e-9 && cap.y <= keys.y + 1e-9;
}

/**
 * The switch a board loads with, or null when it has none to take. `pcbTier`: the board is a `pcbs`-tier board
 * (`isPcbTierBoard`). PCB tier: MX when the file lists MX and the board's key spacing fits MX caps, else the first
 * listed standard; null when it lists nothing. Layout tier: `nativeSwitchOf`.
 */
export function switchOnLoad(board: NativeStandardBoard, pcbTier: boolean): SwitchType | null {
  if (!pcbTier) return nativeSwitchOf(board);
  const types = boardSwitchTypes(board);
  if (types.length === 0) return null;
  return types.includes('MX') && capFitsSpacing('MX', types[0]) ? 'MX' : types[0];
}

/** The switch types a picker offers: the file's list on a PCB-tier board in PCB mode (empty when it lists none), else every standard. */
export function pickableSwitchTypes(board: BoardStandards, pcbTierInPcbMode: boolean): SwitchType[] {
  return pcbTierInPcbMode ? boardSwitchTypes(board) : [...ALL_SWITCH_TYPES];
}
