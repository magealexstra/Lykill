/**
 * projectStore.fields -- which fields of the keyboard store are the project's, and which are the session's.
 *
 * ONE LIST: `FIELD_PLACES` says where every data field of the keyboard store belongs, once, and the kind of value each
 * saved field holds. A save writes the project's fields and nothing else (`projectFieldsOf`), a load refuses a file
 * whose fields are not the list's, by name (`projectProblems`: a field missing, unknown or of another kind) and takes
 * the project's fields from it (`projectFieldsFromFile`), leaving the rest as a fresh session has them, and the project
 * is unsaved only when one of the project's fields changed (`projectFieldsDiffer`). The list is typed against the
 * store: a field added to the store that is not placed here, or placed here and not in the store, or placed with a kind
 * that is not the store's, fails the typecheck.
 *
 * The same list names the fields that shape a board's case: the `board` places. They are the board's own: a Save
 * writes them whole into the board file's `case` block (`caseBlockOfState`), an open reads the block back into the
 * store (`caseFieldsOfBoard`), the board write endpoint and the loader check the block against it
 * (`caseBlockProblem`), and each carries the kind of value the store holds there, which the typecheck holds to the
 * store's own type. They are the project's too (the project holds what a new board starts from), so a project save,
 * a project load and the unsaved mark treat them as `project` fields.
 *
 * A leaf (types only from the store; relative imports only, as the board write endpoint reads it), so `projectStore`
 * and the store's hydration can both read it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { keymapProblem } from '../types/lykillBoard.keymap';
import type { KeyboardState } from './keyboardStore/types';

/**
 * The kind of value a saved field holds, as a JSON value: a number, a boolean, a text, a list or a record, each also
 * as `OrNull` where the store's type allows `null`. A field's kind is typed against the store's own type for it, so a
 * kind that is not the store's fails the typecheck; a file's value of another kind is refused by field name.
 */
type BaseKind<T> = [T] extends [number] ? 'number' : [T] extends [boolean] ? 'boolean' : [T] extends [string] ? 'text' : [T] extends [readonly unknown[]] ? 'list' : 'record';
type KindOf<T> = null extends T ? `${BaseKind<NonNullable<T>>}OrNull` : BaseKind<NonNullable<T>>;
type FieldKind = 'number' | 'boolean' | 'text' | 'list' | 'record' | 'numberOrNull' | 'booleanOrNull' | 'textOrNull' | 'listOrNull' | 'recordOrNull';

/** A field saved with the project, holding a value of `kind`. */
const project = <K extends FieldKind>(kind: K) => ({ place: 'project', kind }) as const;

/** As `project`, for a field whose type includes `undefined` (it means "derive from the other settings"): a file may omit it. */
const projectIfSet = <K extends FieldKind>(kind: K) => ({ place: 'projectIfSet', kind }) as const;

/** A field of the board's case, saved with the board file and the project, holding a value of `kind`. */
const board = <K extends FieldKind>(kind: K) => ({ place: 'board', kind }) as const;

/** As `board`, for a field whose type includes `undefined` (it means "derive from the other settings"): the block omits it when unset. */
const boardIfSet = <K extends FieldKind>(kind: K) => ({ place: 'boardIfSet', kind }) as const;

/**
 * Where a field belongs.
 *  - `project` (`project(kind)`): saved with the project; a file without it, or with a value of another kind, is
 *    refused by field name (`projectProblems`).
 *  - `projectIfSet` (`projectIfSet(kind)`): saved with the project when it holds a value; its type includes
 *    `undefined` (it means "derive from the other settings"), so a file may omit it and it loads as `undefined`.
 *  - `board` (`board(kind)`): the board's case. Saved with the project as `project` is, and written whole into the
 *    board file's `case` block at a Save; an open reads the block back, and a file without the block takes the
 *    store's initial value (`caseFieldsOfBoard`).
 *  - `boardIfSet` (`boardIfSet(kind)`): as `board` and as `projectIfSet`: the block omits it while it is unset, and
 *    an open of a file with the block leaves it unset when the block omits it.
 *  - `openBoard`: a map by board id (a record), saved with the open board's entry only; required as `project` is.
 *  - `session`: the running session's, never saved; a load leaves it as a fresh session has it.
 *  - `boardFile`: a working copy of the board file's own data, never saved; the load puts it back from the board file,
 *    which the project file already carries.
 */
type Place = 'project' | 'projectIfSet' | 'openBoard' | 'session' | 'boardFile' | 'board' | 'boardIfSet';

/** The store's data fields: every member of the keyboard store that is not an action. */
type DataKey = {
  [K in keyof KeyboardState]-?: NonNullable<KeyboardState[K]> extends (...args: never[]) => unknown ? never : K;
}[keyof KeyboardState];

/**
 * A field typed with `undefined` is `projectIfSet` or `boardIfSet` or not saved; any other is saved as `project`,
 * `openBoard` or `board`, or not saved. A saved field's entry names the kind of the store's own type for it.
 */
type PlaceOf<K extends DataKey> = undefined extends KeyboardState[K]
  ? Exclude<Place, 'project' | 'projectIfSet' | 'openBoard' | 'board' | 'boardIfSet'> | { readonly place: 'boardIfSet' | 'projectIfSet'; readonly kind: KindOf<KeyboardState[K]> }
  : Exclude<Place, 'project' | 'projectIfSet' | 'board' | 'boardIfSet'> | { readonly place: 'board' | 'project'; readonly kind: KindOf<KeyboardState[K]> };

const FIELD_PLACES = {
  // --- Which board, which mode, which halves ---
  topologyMode: project('text'),
  formFactor: project('text'),
  boardHalves: project('text'),
  hardwareCategory: project('text'),
  isCustomErgoUnlocked: project('boolean'),
  useStandardPcb: project('boolean'),
  isSplit: project('boolean'),
  splitDistance: project('number'),
  splitAngle: project('number'),
  ergonomicMode: project('text'),
  flatHandPose: project('boolean'),

  // --- The matrix and the well ---
  columnCount: project('number'),
  rowCount: project('number'),
  columnSpacing: project('number'),
  rowSpacing: project('number'),
  // The board's too, like the tent and the tilt below: its file carries them in `poseDefaults` (not the `case` block),
  // which a board open reads and Reset to Board Defaults restores; the project holds the running values.
  rowGapMm: project('number'),
  columnGapMm: project('number'),
  fingerArcOffsetDeg: project('record'),
  fingerSplayDeg: project('record'),
  extendedSplayDeg: project('record'),
  tipOffsets: project('record'),
  offsetsEnabled: project('boolean'),
  tipOverlayShown: 'session',
  selectedTipDot: 'session',

  // --- The thumb cluster ---
  thumbKeyCount: project('number'),
  hasTrackball: project('boolean'),
  thumbRowStepMm: project('number'),
  ergonomicsTentingDeg: project('number'),
  ergonomicsTiltDeg: project('number'),
  // The user's thumb deltas over the board's welled moves, by board id (a board change clears the others').
  thumbSwitchDeltas: project('record'),
  thumbClusterId: project('textOrNull'),

  // --- Switches, sockets, parts ---
  switchType: project('text'),
  defaultKeycapProfile: project('text'),
  remapToSwitchPitch: project('boolean'),
  socketVariant: project('text'),
  ledOrientation: projectIfSet('text'),
  plateEdgeStyle: project('text'),
  parts: project('list'),
  encoderType: project('text'),
  encoderSocket: project('text'),
  encoderPicked: project('boolean'),
  encoderPlacement: project('record'),
  pcbMountDestination: project('text'),

  // --- The case, the plate, the walls, the baseplate ---
  wallThicknessMm: board('number'),
  plateRimMm: board('number'),
  pcbToleranceMarginMm: board('number'),
  screwPerimeterMode: board('text'),
  underPcbClearanceMm: board('number'),
  baseplateThicknessMm: board('number'),
  draftAngle: board('number'),
  tentingAngle: board('number'),
  tiltAngle: board('number'),
  wedgeFloorMm: board('number'),
  minCavityHeightMm: board('number'),
  caseMaterial: board('text'),
  plateMaterial: board('text'),
  baseplateMaterial: board('text'),
  wristRestMaterial: board('text'),
  tentingWedgeTexture: boardIfSet('text'),

  // --- Screws, magnets, feet and their places ---
  fastenerMode: board('text'),
  faceplateScrewSize: board('text'),
  faceplateScrewHeadStyle: board('text'),
  baseplateScrewSize: board('text'),
  baseplateScrewHeadStyle: board('text'),
  magnetSize: board('text'),
  insertBoreToleranceMm: boardIfSet('record'),
  magnetSeatToleranceMm: boardIfSet('record'),
  hiddenFaceplateScrews: board('boolean'),
  fastenerMinCount: board('number'),
  fastenerSize: board('text'),
  fastenerPositions: board('listOrNull'),
  baseplateFastenerPositionsLeft: board('listOrNull'),
  baseplateFastenerPositionsRight: board('listOrNull'),
  hasTripodMount: board('boolean'),
  hasRubberFeet: board('boolean'),
  bumponDiameterMm: boardIfSet('number'),
  bumponDepthMm: boardIfSet('number'),
  legsEnabled: board('boolean'),
  legHeightMm: boardIfSet('number'),
  legWidthMm: boardIfSet('number'),
  placedFeetLeft: board('list'),
  placedFeetRight: board('list'),
  mountLegEnabled: board('boolean'),
  mountLegInsert: board('text'),
  mountLegWidthMm: boardIfSet('number'),
  mountLegHeightMm: boardIfSet('number'),
  mountLegAtLeft: board('recordOrNull'),
  mountLegAtRight: board('recordOrNull'),

  // --- The wrist rest (that it exists and how it is built; whether it is drawn is the session's) ---
  wristRestEnabled: board('boolean'),
  wristRestDepthMm: board('number'),
  wristRestWidthMm: board('number'),
  wristRestFrontHeightMm: board('number'),
  wristRestRearHeightMm: boardIfSet('number'),
  wristRestCupDepthMm: board('number'),
  wristRestCupWidthMm: board('number'),
  wristRestCupOffsetMm: board('number'),
  wristRestCrestHeightMm: board('number'),
  wristRestWaterfallStartPercent: board('number'),
  wristRestRubberFeet: board('boolean'),
  wristRestSlopeEnabled: board('boolean'),
  wristRestWaveEnabled: board('boolean'),
  wristRestCupEnabled: board('boolean'),
  wristRestEdgeStyle: board('text'),
  wristRestEdgeRadiusMm: board('number'),
  wristRestVaultEnabled: board('boolean'),
  wristRestVaultWidthPct: board('number'),
  wristRestVaultHeightPct: board('number'),
  wristRestWeightsEnabled: board('boolean'),
  wristRestWeightsDiameterPct: board('number'),
  // Unset is no pose; a file without it opens with none.
  wristRestPose: boardIfSet('record'),
  // Unset is one rest on a one-body board; a file without it opens with one.
  wristRestTwoRests: boardIfSet('boolean'),

  // --- The hand ---
  handSizePreset: project('text'),
  biometrics: project('record'),
  restingTipOverrides: projectIfSet('record'),
  skraId: project('text'),
  skraFacts: project('record'),
  hRef: project('number'),
  disparityOn: project('boolean'),
  heightDisparityScale: project('number'),
  staggerDisparityScale: project('number'),

  // --- Key edits, and the plate and wall edge edits ---
  keyOverrides: project('record'),
  borderDotCount: board('number'),
  plateLoopEditsLeft: board('recordOrNull'),
  plateLoopEditsRight: board('recordOrNull'),
  wallBottomEditsLeft: board('recordOrNull'),
  wallBottomEditsRight: board('recordOrNull'),
  flangeEnabled: board('boolean'),
  flangeWidthMm: board('number'),
  flangeThicknessMm: board('number'),
  flangeScrewCount: board('number'),
  flangeDropMm: board('number'),
  rimThicknessMm: board('numberOrNull'),
  sculptedNotchMapLeft: board('recordOrNull'),
  sculptedNotchMapRight: board('recordOrNull'),
  sculptedWallThicknessMm: board('number'),
  sculptedShoulderRadiusMm: board('number'),
  sculptedGlideDeg: board('number'),
  sculptedDepartureDisparity: board('number'),
  sculptedWallSmoothingPasses: board('number'),
  sculptedFloorSmoothingMm: board('number'),
  sculptedCavityDepthMm: board('number'),
  // The Plate tab's Square the Top settings.
  sculptedSquareTop: board('boolean'),
  sculptedSquareEase: board('number'),
  sculptedSquareBarPitchDeg: board('number'),
  sculptedSquarePocketSlopeDeg: board('number'),
  sculptedSquareFine: board('record'),

  // --- Edits kept per board: a save writes the open board's ---
  offPcbSwitchesByBoard: 'openBoard',
  removedNativeSwitchIdsByBoard: 'openBoard',
  partSeatsByBoard: 'openBoard',
  unbuiltHolesByBoard: 'openBoard',
  addedHolesByBoard: 'openBoard',
  markNamesByBoard: 'openBoard',
  markEditsByBoard: 'openBoard',
  assignmentEditsByBoard: 'openBoard',
  neitherPlacesByBoard: 'openBoard',
  keymapEditsByBoard: 'openBoard',
  welledHeightsByBoard: 'openBoard',

  // --- The board file's own data, held in the store ---
  boardCurvedAdjustments: 'boardFile',
  boardHandPoseMoves: 'boardFile',
  boardThumbMoves: 'boardFile',
  boardThumbShapes: 'boardFile',
  // The board's height over its least, each engine's own: read from the board file at its load
  // (`keyboardStore.boardHeight.ts`).
  boardHeightRaiseMm: 'boardFile',
  plateZDelta: 'boardFile',
  // The open board's working copies of the hands not in use, and the hands edited since the open or a Save: the
  // session's (`keyboardStore.handSetCopies.ts`).
  heldHandSetCopies: 'session',
  editedHandSets: 'session',

  // --- The view: what is shown ---
  showWristRest: 'session',
  showTentingWedge: 'session',
  showKeycaps: 'session',
  showPlate: 'session',
  showWalls: 'session',
  showBase: 'session',
  showSwitches: 'session',
  showPCB: 'session',
  showHardware: 'session',
  markupLayers: 'session',
  markupShowClean: 'session',
  markupFace: 'session',
  showParts: 'session',
  showHat: 'session',
  showSbc: 'session',
  armedKeymapKey: 'session',
  armedMatch: 'session',
  viewportMode: 'session',
  activeStudioTab: 'session',
  editMenuOpen: 'session',
  assignOpen: 'session',
  ergonomicsCardShown: 'session',
  matrixLevel: 'session',
  matrixLevelTab: 'session',

  // --- Edit modes and what is picked inside them ---
  isEditingFasteners: 'session',
  selectedFastenerIndex: 'session',
  selectedFoot: 'session',
  selectedWristRest: 'session',
  removedGhostsShown: 'session',
  selectedGhostId: 'session',
  fastenerEditTarget: 'session',
  borderEditTarget: 'session',
  selectedBorderDotIndex: 'session',
  activeBorderSide: 'session',
  selectedKeyId: 'session',
  selectedMembers: 'session',
  selectionScope: 'session',
  transformTool: 'session',
  selectedZone: 'session',
  ghostPart: 'session',
  stepTickTranslation: 'session',
  stepTickRotation: 'session',
  // The step keys' cluster, the hotkey table's override map, and the layout the user types on.
  fixWasd: project('boolean'),
  hotkeyOverrides: project('record'),
  userKeyboardLayout: project('textOrNull'),
  nudgeFrame: 'session',
  selectionPivot: 'session',
  hoveredEditTool: 'session',

  // --- Safeties switched off ---
  exportBlockBypassedBoards: 'session',

  // --- What the session derives and remembers ---
  // The hand's solution is solved from the hand again on every load.
  handKinematics: 'session',
  lastPcbBoardId: 'session',
  lastCustomBoardId: 'session',
  launchBoardId: 'session',
  isInitialized: 'session',
  boardMetadataError: 'session',
  flatCaseLine: 'session',
  isTransactionActive: 'session',
  transactionBaseSnapshot: 'session',
  past: 'session',
  future: 'session',

  // --- The Cutter's holes: the project's, their clearance, the chip's next one and the selection ---
  holes: project('list'),
  holeDraft: 'session',
  selectedHole: 'session',
} as const satisfies { readonly [K in DataKey]: PlaceOf<K> };

type PlacedKey = keyof typeof FIELD_PLACES;

/** The place a `FIELD_PLACES` entry names: the entry itself, or the `place` of a `board` entry. */
type PlaceName<V> = V extends { readonly place: infer P } ? P : V;

/** The keys of `FIELD_PLACES` that are placed at one of `P`. */
type KeysAt<P extends Place> = { [K in PlacedKey]: PlaceName<(typeof FIELD_PLACES)[K]> extends P ? K : never }[PlacedKey];

/** The store fields a project file carries. */
type ProjectKey = KeysAt<'project' | 'projectIfSet' | 'openBoard' | 'board' | 'boardIfSet'>;

/** The store fields of a board's case: the `case` block's keys. */
type BoardKey = KeysAt<'board' | 'boardIfSet'>;

/**
 * The fields a project file carries: the store's project fields, and the board the project was saved on (the board
 * store owns that id, so a save is handed it and a load hands it back).
 */
export type ProjectFields = Pick<KeyboardState, ProjectKey> & { activeBoardId: string | null };

const placeOf = (key: PlacedKey): Place => {
  const entry: Place | { readonly place: Place } = FIELD_PLACES[key];
  return typeof entry === 'string' ? entry : entry.place;
};

const keysAt = (...places: readonly Place[]): PlacedKey[] =>
  (Object.keys(FIELD_PLACES) as PlacedKey[]).filter((key) => places.includes(placeOf(key)));

/** The kind of value the store holds at each field a project file carries, in the list's order (a per-board map is a record). */
const KINDS: { readonly [K in ProjectKey]: FieldKind } = Object.fromEntries(
  keysAt('project', 'projectIfSet', 'openBoard', 'board', 'boardIfSet').map((key) => {
    const entry = FIELD_PLACES[key];
    return [key, typeof entry === 'string' ? 'record' : (entry as { readonly kind: FieldKind }).kind];
  }),
) as { readonly [K in ProjectKey]: FieldKind };

/** The kind of value the store holds at each field of the board's case: the `case` block's keys. */
const BOARD_KINDS: { readonly [K in BoardKey]: FieldKind } = Object.fromEntries(
  keysAt('board', 'boardIfSet').map((key) => [key, KINDS[key as ProjectKey]]),
) as { readonly [K in BoardKey]: FieldKind };

/** The board's case fields that are unset while the store holds `undefined` (the block omits them). */
const BOARD_IF_SET_KEYS = keysAt('boardIfSet') as BoardKey[];

/** The board's case fields as the store holds them (the `case` block's value, and what an open writes). */
export type BoardFields = Partial<Pick<KeyboardState, BoardKey>>;

/**
 * What an open writes into the store from a file's `case` block, each value a copy so the store never shares the board
 * file's objects. Every field of the case is written, from `initial` (the store's initial state) where the block lacks
 * it or the file has no block, and a `boardIfSet` one unset: a board opens the same whatever was open before it. The
 * open then holds a field the block lacks to the floors, with no line (`caseHeldOnOpen`).
 */
export function caseFieldsOfBoard(block: BoardFields | undefined, initial: Pick<KeyboardState, BoardKey>): BoardFields {
  const source = (block ?? {}) as Record<string, unknown>;
  const fallback = initial as unknown as Record<string, unknown>;
  const fields: Record<string, unknown> = {};
  for (const key of Object.keys(BOARD_KINDS) as BoardKey[]) {
    if (key in source) fields[key] = structuredClone(source[key]);
    else if (BOARD_IF_SET_KEYS.includes(key)) fields[key] = undefined;
    else fields[key] = structuredClone(fallback[key]);
  }
  return fields as BoardFields;
}

/** The `case` block a Save writes: every field of the board's case as the store holds it (an unset one omitted). */
export function caseBlockOfState(state: KeyboardState): BoardFields {
  const block: Record<string, unknown> = {};
  for (const key of Object.keys(BOARD_KINDS) as BoardKey[]) {
    if (state[key] !== undefined) block[key] = state[key];
  }
  return block as BoardFields;
}

/** Whether `value` is of `kind` as JSON: a finite number, a boolean, a string, an array, or a plain object (`null` only for an `OrNull` kind). */
function isOfKind(value: unknown, kind: FieldKind): boolean {
  if (value === null) return kind.endsWith('OrNull');
  switch (kind.replace('OrNull', '')) {
    case 'number': return typeof value === 'number' && Number.isFinite(value);
    case 'boolean': return typeof value === 'boolean';
    case 'text': return typeof value === 'string';
    case 'list': return Array.isArray(value);
    default: return typeof value === 'object' && !Array.isArray(value);
  }
}

/** Why `value` is not of `kind`, as the sentence that follows the field's name; null when it is. */
const kindProblem = (value: unknown, kind: FieldKind): string | null =>
  isOfKind(value, kind) ? null : `must be a ${kind.replace('OrNull', '')}${kind.endsWith('OrNull') ? ' or null' : ''}; got ${JSON.stringify(value)}`;

/**
 * Why `block` is not a `case` block, by the field it names, or null when it is one: an object whose every key is a field of the
 * board's case (`BOARD_KINDS`) and whose every value is the kind the store holds there. A field the block lacks is no
 * problem (it opens as the store's initial one held to the floors, and a Save writes it only once it differs from that). The board write endpoint and the loader
 * both ask this.
 */
export function caseBlockProblem(block: unknown): { field: string; detail: string } | null {
  if (typeof block !== 'object' || block === null || Array.isArray(block)) return { field: 'case', detail: 'must be an object' };
  for (const [key, value] of Object.entries(block)) {
    if (!Object.prototype.hasOwnProperty.call(BOARD_KINDS, key)) return { field: `case.${key}`, detail: 'is not a field of the board\'s case' };
    const problem = kindProblem(value, (BOARD_KINDS as Record<string, FieldKind>)[key]);
    if (problem !== null) return { field: `case.${key}`, detail: problem };
  }
  return null;
}

const WHOLE_KEYS = keysAt('project', 'projectIfSet', 'board', 'boardIfSet') as ProjectKey[];
/** The fields a load writes `undefined` for when the file lacks them (`projectFieldsFromFile`). */
const IF_SET_KEYS = keysAt('projectIfSet', 'boardIfSet') as ProjectKey[];

/** The per-board maps a project carries the open board's entry of (keyed by board id; a project loaded beside is
 * re-pointed through them, `projectStore.beside`). */
export const OPEN_BOARD_KEYS = keysAt('openBoard') as ProjectKey[];
/** Is `name` a field a project file carries, whole or as the open board's entry of a per-board map (the dev channel's
 * `param` writes those and nothing else)? */
export const isProjectField = (name: string): name is ProjectKey =>
  ([...WHOLE_KEYS, ...OPEN_BOARD_KEYS] as readonly string[]).includes(name);

/**
 * The fields a save writes: the project's fields, the per-board maps cut to the open board's entry (`activeBoardId`,
 * the board store's).
 */
export function projectFieldsOf(state: KeyboardState, activeBoardId: string | null): ProjectFields {
  const fields: Record<string, unknown> = { activeBoardId };
  for (const key of WHOLE_KEYS) fields[key] = state[key];
  for (const key of OPEN_BOARD_KEYS) {
    const entry = openBoardEntry(state, key, activeBoardId);
    fields[key] = entry === undefined || activeBoardId === null ? {} : { [activeBoardId]: entry };
  }
  return fields as unknown as ProjectFields;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Whether `value` is one finger's arc offset: a near and a far figure (`ArcOffsetDeg`), the shape the store holds. */
const isArcOffset = (value: unknown): boolean => isRecord(value) && typeof value.near === 'number' && typeof value.far === 'number';

/**
 * Every way the `state` of a project file is not a project's, by field name (empty for a sound one): a field the file
 * lacks (an `IfSet` one may be left out), a field the store does not carry, a value of another kind than the store holds
 * there, a finger's arc offset that is not a near and a far figure, a keymap that is not one layer
 * (`keymapProblem`), and a marks entry that is not whole.
 */
export function projectProblems(state: unknown): Array<{ field: string; detail: string }> {
  if (!isRecord(state)) return [{ field: 'state', detail: 'must be an object' }];
  const problems: Array<{ field: string; detail: string }> = [];
  const known: readonly string[] = [...WHOLE_KEYS, ...OPEN_BOARD_KEYS, 'activeBoardId'];
  for (const key of Object.keys(state)) {
    if (!known.includes(key)) problems.push({ field: key, detail: 'is not a field of a project' });
  }
  if (!('activeBoardId' in state)) problems.push({ field: 'activeBoardId', detail: 'is missing' });
  else if (state.activeBoardId !== null && typeof state.activeBoardId !== 'string') problems.push({ field: 'activeBoardId', detail: `must be a text or null; got ${JSON.stringify(state.activeBoardId)}` });
  for (const key of [...WHOLE_KEYS, ...OPEN_BOARD_KEYS]) {
    if (!(key in state) || state[key] === undefined) {
      if (!(IF_SET_KEYS as readonly string[]).includes(key)) problems.push({ field: key, detail: 'is missing' });
      continue;
    }
    const problem = kindProblem(state[key], KINDS[key]);
    if (problem !== null) problems.push({ field: key, detail: problem });
  }
  const arcs = state.fingerArcOffsetDeg;
  if (isRecord(arcs)) {
    for (const [finger, arc] of Object.entries(arcs)) {
      if (!isArcOffset(arc)) problems.push({ field: `fingerArcOffsetDeg.${finger}`, detail: 'must hold a near and a far figure' });
    }
  }
  if (isRecord(state.keymapEditsByBoard)) {
    for (const [boardId, keymap] of Object.entries(state.keymapEditsByBoard)) {
      const problem = keymapProblem(keymap, `keymapEditsByBoard.${boardId}`);
      if (problem !== null) problems.push(problem);
    }
  }
  if (isRecord(state.markEditsByBoard)) {
    for (const [boardId, entry] of Object.entries(state.markEditsByBoard)) {
      for (const list of ['userMarks', 'uses', 'padNames'] as const) {
        if (!isRecord(entry) || !Array.isArray(entry[list])) problems.push({ field: `markEditsByBoard.${boardId}.${list}`, detail: 'must be a list' });
      }
    }
  }
  return problems;
}

/**
 * What a load writes into the keyboard store from a file's state: the project's fields and nothing else (the board
 * goes to the board store, from `state.activeBoardId`). The state has passed `projectProblems`; an `IfSet` field the file
 * lacks is written as `undefined`, so the project that was open before leaves no value behind.
 */
export function projectFieldsFromFile(state: ProjectFields): Partial<KeyboardState> {
  const source = state as unknown as Record<string, unknown>;
  const fields: Record<string, unknown> = {};
  for (const key of [...WHOLE_KEYS, ...OPEN_BOARD_KEYS]) {
    if (key in source) fields[key] = source[key];
    else fields[key] = undefined;
  }
  return fields as Partial<KeyboardState>;
}

/** The open board's entry of a per-board map. */
const openBoardEntry = (state: KeyboardState, key: ProjectKey, activeBoardId: string | null): unknown =>
  activeBoardId === null ? undefined : (state[key] as Record<string, unknown>)[activeBoardId];

/**
 * Whether a field a save writes changed between two states of the keyboard store; a per-board map is compared by the
 * open board's entry (`activeBoardId`, the board store's).
 */
export function projectFieldsDiffer(prev: KeyboardState, next: KeyboardState, activeBoardId: string | null): boolean {
  for (const key of WHOLE_KEYS) if (!Object.is(prev[key], next[key])) return true;
  for (const key of OPEN_BOARD_KEYS) {
    if (!Object.is(openBoardEntry(prev, key, activeBoardId), openBoardEntry(next, key, activeBoardId))) return true;
  }
  return false;
}
