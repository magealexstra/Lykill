// lykillBoard.ts
// The lykill-board.json schema: these types are it. Coordinates: right-handed, Z-up, mm, per-body origin,
// flat plane (z 0, no tilt in a flat board's file).

import type { KeycapProfile, LedSide } from './keyboardTypes.catalogEnums';
import type { LykillPartFitsByEngine, LykillPartFlags, LykillPartSeatsByEngine } from './lykillBoard.partSeat';
import type { LykillKeyPart, LykillKeySocket, LykillKeySpec, LykillRotaryFamily } from './lykillBoard.keyPart';
import type { AnatomicalColumnType } from './keyboardTypes.anatomicalColumn';
import type { LykillFlatLayout } from './lykillBoard.stamp';
export type {
  LykillBoardHeight, LykillFlatLayout, LykillHandStamp, LykillKeyAdjustment, LykillStampPose, LykillStampedKeyMove,
  LykillStampedThumbMove, LykillThumbMoves,
} from './lykillBoard.stamp';
import type { LykillHandSetId, LykillHandSets } from './lykillBoard.handSets';
export type { LykillHandSet, LykillHandSetId, LykillHandSets } from './lykillBoard.handSets';
export type { LykillNeitherPlace, NeitherPlace } from './lykillBoard.neither';
import type { LykillTextures } from './lykillBoard.textures';
import type { LykillHoleUse, LykillMarkRecord, LykillPadNameRecord, LykillUserMarkRecord } from './lykillBoard.marks';
import type { LykillSide } from './lykillBoard.side';
import type { LykillAcceptedCaution } from './lykillBoard.cautions';
import type { BoardFields } from '../stores/projectStore.fields';
import type { LykillWelledLayout } from './lykillBoard.welledLayout';

export type { LykillAcceptedCaution } from './lykillBoard.cautions';

/** The board file's `case` block (`LykillBoard.case`): the board's case fields by the store's names. */
export type LykillCase = BoardFields;
export type {
  LykillMarkRecord, LykillMarkUse, LykillPadNameRecord, LykillUserMarkRecord,
} from './lykillBoard.marks';
export type {
  LykillPartEngine, LykillPartFits, LykillPartFitsByEngine, LykillPartFlags, LykillPartPlanSeat, LykillPartSeat, LykillPartSeats, LykillPartSeatsByEngine, LykillPartWallSeat,
} from './lykillBoard.partSeat';

// ---------------------------------------------------------------------------
// Topology
// ---------------------------------------------------------------------------

interface LykillTopology {
  isSplit: boolean;
  bodies: LykillSide[];
  isReversible?: boolean;
  /** On a PCB board whose PCB draws one half: the half it draws. The other half's records are its mirror. Never on a
   * layout board (the loader refuses it there). */
  pcbNativeHalf?: LykillSide;
}

// ---------------------------------------------------------------------------
// What was picked from the PCB
// ---------------------------------------------------------------------------

/**
 * Carried by every controller, part and hole a board file takes from its PCB. The board file holds what was picked;
 * `lykill-njosn.json` holds all the PCB has (`lykillNjosn.ts`). A record of a board with no PCB carries none of it.
 *
 * - `njosn`: the id of the item in the njosn this record was picked from. A record on the mirrored half names the
 *   same item as its twin on the drawn half.
 * - `decidedBy`: `kicad`, the KiCad file names it; `import`, the import concluded it from shape or place; `user`,
 *   the user chose or changed it.
 * - `confirmed`: the user has looked at it and agreed. The import writes what it is confident of unconfirmed.
 */
interface LykillPicked {
  njosn?: string;
  decidedBy?: 'kicad' | 'import' | 'user';
  confirmed?: boolean;
  /** The njosn ids of the other records that share this one's place on the PCB (a controller bay and an
   * encoder drawn at one spot). Each is written; none is chosen for the user, who says where each goes. */
  overlaps?: string[];
}

// ---------------------------------------------------------------------------
// Switch
// ---------------------------------------------------------------------------

export interface LykillSwitch {
  id: string;
  side: LykillSide;
  x: number;
  y: number;
  z: number;
  /** The key's turn about its own up axis, degrees. Required in every file (a missing one refuses the load). */
  rotationDeg: number;
  /** On a board with a PCB: the id of the switch's footprint in the njosn (`lykillNjosn.ts`). */
  njosn?: string;
  /**
   * The side of the switch's own footprint its pin holes are drilled on, read from the PCB source at ingest
   * (`Scripts/board_import/board_import_kicad_pins.py`), in the key's frame that `rotationDeg` turns: `'north'`, the Choc V1
   * model's own pin side (drawn unturned); `'south'`, the model turned 180 degrees. On a PCB board rendered as the PCB
   * the switch's turn follows it; hand-wired boards carry none and take the LED rule (`resolveEffectiveLedOrientation`).
   * Required on every switch with a footprint (`njosn`) of a `kicad` board that lists `ChocV1`; a key added in the
   * app has no footprint and carries none.
   */
  pinsLed?: LedSide;
  /**
   * Mount tilt about the key-up local X axis, degrees.
   * Non-zero ONLY valid when the file sets the pose (`posedBy: "file"`) -- any other
   * board's switches are rejected by `validateLykillBoard` if either tilt
   * field is present and non-zero. Composed with `tiltYDeg` and
   * `rotationDeg` via `poseToEuler` (`lykillBoard.pose.ts`); never read
   * directly by a renderer.
   */
  tiltXDeg?: number;
  /** Mount tilt about the key-up local Y axis, degrees. Same rule as `tiltXDeg`. */
  tiltYDeg?: number;
  /**
   * The user took the switch off the board: left out of the viewport and the plate, so the plate prints with its spot
   * empty. Everything else stays: its id, its place, its cell and its assignment. Nothing moves and no id changes, and
   * the well and the table read it as they read any key.
   */
  removed?: true;
  col: number;
  row: number;
  /** Set by the loader from the board's `assignment` (`applyBoardAssignment`), with `anatomicalCol`; NEVER written in a
   * file (the load validation rejects a file that carries it). Absent on a board with no assignment. */
  isThumb?: boolean;
  thumbGroupId?: string | null;
  thumbGroupModular?: boolean;
  unitWidth?: number;
  /**
   * Key height in units. 1.0 standard; omitted when 1.0
   * (the "absent, not empty" convention, same as `kind` below).
   * Distinct from `unitWidth`: a dactyl-manuform upper thumb key is 1.0 wide
   * and 1.5 tall (KLE's `h`, never `w`).
   */
  unitHeight?: number;
  /**
   * The keycap profile this key wears. Absent: the file's `keycapProfile`, else the board's switch family's
   * (`defaultKeycapProfileOf`). Read through `resolveKeyPart` (`keyModels.keyPart.ts`) by the draw, the keep-outs and the picker.
   */
  keycapProfile?: KeycapProfile;
  /** Set by the loader from the board's `assignment`, like `isThumb`; NEVER written in a file. */
  anatomicalCol?: AnatomicalColumnType;
  /**
   * Set to `"encoder"` for a switch id declared under `## Encoders`
   * (intake standard Section 12) -- a rotary encoder occupying a matrix
   * position, not an ordinary key. Absent for every ordinary switch. Never
   * co-occurs with `isThumb: true` or `anatomicalCol` (an encoder position
   * resolves like an unclaimed position: no finger identity). What the key
   * holds is its `part`; an encoder key naming none is drawn as a switch and
   * named in the collisions bar. `kind` keeps the intake's declaration.
   */
  kind?: 'encoder';
  /**
   * The part this key holds: any entry of the parts' one list,
   * a switch standard (a key of `KEY_PARTS`, `partCatalog.ts`) or a rotary part (the
   * peripheral catalog's family id, `KEY_ROTARY_PARTS`, `partCatalog.ts`). Absent: the board-wide switch.
   * Resolved by `resolveKeyPart` (`keyModels.keyPart.ts`).
   */
  part?: LykillKeyPart;
  /**
   * The socket this key's part sits in: one its part allows (a switch: its standard's socket
   * variants, `socketVariants.ts`; a rotary part: its `fits`). Absent, or one the part does not allow: a switch
   * takes the board's socket variant where its standard takes it, else its standard's default; a rotary part its
   * first fit, the socket it is made for.
   */
  socket?: LykillKeySocket;
  /**
   * File only: the index of this key's entry in the board's `keySpecs`, whose `part`, `socket`, `keycapProfile` and cap
   * size the key takes where it names none of its own. Absent: the table's first entry (the most common). The loader
   * lays the fields into the key and drops this (`expandKeySpecs`); it is never set on a loaded board.
   */
  spec?: number;
}

// ---------------------------------------------------------------------------
// Peripheral
// ---------------------------------------------------------------------------

type LykillPeripheralType =
  | "encoder"
  | "oled"
  | "display"
  | "trackball"
  | "trackpad"
  | "joystick"
  | "buzzer"
  | "connector";

/**
 * The kind of a connector record, found by the import from its footprint's name and value (one table of patterns, never
 * a rule per board): the TRRS and audio jacks, USB Type-C, Micro USB, any other USB receptacle, RJ45 and JST.
 */
type LykillConnectorKind = "trrs" | "usb-c" | "micro-usb" | "usb" | "rj45" | "jst";

interface LykillPeripheralBase extends LykillPicked {
  id: string;
  side: LykillSide;
  x: number;
  y: number;
  z: number;
  rotationDeg: number;
  /**
   * Mount tilt about the part's local X axis. 0.0 = flush.
   *
   * Two fields, one per axis, because `tiltYDeg` negates under a YZ mirror and
   * `tiltXDeg` does not. A mirror carrying `tiltYDeg` through unchanged would cant
   * the peripheral the wrong way on the generated half.
   */
  tiltXDeg: number;
  /** Mount tilt about the part's local Y axis. Negates under a mirror. */
  tiltYDeg: number;
  socketFile: string;
  /** The rotary part chosen for an encoder record. Absent until a board is saved with one selected; a PCB board's
   * import writes none. */
  part?: LykillRotaryFamily;
  /** The part soldered at a connector record: its folder in the peripheral catalog (`assets/peripherals/<folder>`), a
   * PCB part whose file names its box and ports (`pcbPartBoxOf`). The record is THE SEAT of an instance of that part in
   * `parts` (`mountToWall.pcbSeat.ts`): it stands on the record's footprint (`njosn`, its plan in `geometry.footprintPlans`),
   * on the PCB face the instance's `mount` names; a record no instance takes carries nothing. Absent: the record seats
   * no part. */
  pcbPart?: string;
}

type LykillPeripheral =
  | (LykillPeripheralBase & { type: "connector"; connectorKind: LykillConnectorKind })
  | (LykillPeripheralBase & { type: Exclude<LykillPeripheralType, "connector"> });

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------

interface LykillDimensions {
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
}

/**
 * The pin rows a controller bay is drilled with, as the PCB has them. A controller is known by its rows, never by
 * a name in the file: the app fits the MCUs whose own pins (`pinHolesMm` in each MCU's `dimensions.json`) stand on
 * these rows. The rows run along the bay's turned Y axis (`rotationDeg`), the USB end toward +Y.
 */
interface LykillMcuBay {
  /** Each row: its pins and their pitch, in the order the rows stand across the bay. */
  rows: { pins: number; pitchMm: number }[];
  /** The two rows' distance apart, centre to centre. */
  rowSpacingMm: number;
}

interface LykillMcu extends LykillPicked {
  side: LykillSide;
  /** The middle of the bay's rows. */
  x: number;
  y: number;
  /** The bay's turn about its up axis, degrees: its rows along its Y, the USB end toward +Y, the end facing the
   * nearest edge of the board that lines up with the rows. Negates under a mirror. */
  rotationDeg: number;
  /** A PCB board's bay; a hand-wired board's controller has none. */
  bay?: LykillMcuBay;
  /** The module the PCB was drawn for at the bay, as its footprint names it (the KiCad value, `RP2040-Zero`): the
   * import's reading, which the app reads through the MCU registry's names (`mcuOfHint`). Absent: the footprint names
   * none. */
  hint?: string;
  /** The face of the PCB the controller sits on, as the PCB has it. */
  face?: 'front' | 'back';
}

/**
 * A hole of the PCB that is USED. A file lists the chosen ones only; every other hole stays in the njosn.
 * `use`: `board-mount`, the PCB is fastened through it; `cover-mount`, a cover over a part is.
 */
interface LykillMountingHole extends LykillPicked {
  side: LykillSide;
  x: number;
  y: number;
  diameterMm: number;
  use?: LykillHoleUse;
  plated?: boolean;
}

/** A footprint as it lies on a body, in plan: what a part standing on it is set by. */
export interface LykillFootprintPlan {
  /** The box it covers: min x, min y, max x, max y. */
  box: [number, number, number, number];
  /** The turn of its own axes: its KiCad rotation; on a mirrored body, negated (the same lines mirrored). */
  rotationDeg: number;
  /** The face its pads are drawn for as the body has it: its KiCad face, the other on a mirrored body. */
  face: 'front' | 'back';
  /** Its pad named "1", where it has exactly one. */
  pin1?: [number, number];
  /** On a mark the user made (`LykillUserMarkRecord`): its members' places as the body has them. */
  members?: [number, number][];
  /** On a mark the user made: the record's `flip`, which a fit takes where the members' pattern is the same turned half a turn. */
  flip?: true;
}

export interface LykillGeometry {
  /**
   * Per-body extents, keyed by side to match `contours`.
   *
   * Keyed rather than flat: a split board has no whole-assembly dimensions, because the distance between
   * its halves is application state the user changes at will. A single number spanning both would describe an
   * arrangement, not the board.
   */
  dimensions?: Partial<Record<LykillSide, LykillDimensions>>;
  /**
   * The outline of each body. The loader's alone: set at load from the njosn's edge (the drawn half as read, the other
   * half its mirror), never read from a board file, which a file carrying it is refused for.
   */
  contours?: Partial<Record<LykillSide, [number, number][]>>;
  /**
   * Each footprint of the njosn as it lies on each body, by its njosn id. The loader's alone, as `contours`: set at load
   * from the njosn's footprints and pads (the drawn half as read, the other half its mirror), never read from a board
   * file.
   */
  footprintPlans?: Partial<Record<LykillSide, Record<string, LykillFootprintPlan>>>;
  mcus?: LykillMcu[];
  mountingHoles?: LykillMountingHole[];
}

/** The standard PCB thickness, mm: the PCB a board file declares none for (every layout board) is drawn at it. */
const STANDARD_PCB_THICKNESS_MM = 1.6;

/**
 * PCB thickness for one body: the file's (`pcbThicknessOrNull`), else the standard 1.6 mm. `geometry.dimensions` is
 * keyed by side; this one helper keeps the keying in a single place.
 */
export function pcbThicknessMmFor(board: { geometry?: LykillGeometry } | null | undefined, side: LykillSide): number {
  return pcbThicknessOrNull(board?.geometry, side) ?? STANDARD_PCB_THICKNESS_MM;
}

/** One body's PCB thickness from the file; a unibody's `center` serves both halves. Null when the file has none. */
function pcbThicknessOrNull(geometry: LykillGeometry | undefined, side: LykillSide): number | null {
  const dims = geometry?.dimensions;
  return dims?.[side]?.thicknessMm ?? dims?.center?.thicknessMm ?? null;
}

// ---------------------------------------------------------------------------
// Hardware
// ---------------------------------------------------------------------------

/**
 * The switch standards a PCB is drilled for, each the store's spelling of its standard, the hotswap ones with their
 * socket suffix. `ChocV2` and `ChocV2-hotswap` are Kailh Choc v2 (PG1353, the MX-stem part); `ChocV1` is Kailh Choc v1
 * (PG1350: 3 mm hotswap holes 5 mm either side of the axis, no 5.1 mm centre-post hole, no offset-peg hole; the
 * Lily58 Pro and the Pinky4 are MX plus Choc v1, which a Choc v2 does not fit). `KS33` is the Gateron KS-33 low profile
 * (MX pitch, MX cross stem).
 */
export const LYKILL_SWITCH_COMPATIBILITY = ["MX", "MX-hotswap", "ChocV2", "ChocV2-hotswap", "ChocV1", "KS33"] as const;
export type LykillSwitchCompatibility = (typeof LYKILL_SWITCH_COMPATIBILITY)[number];

interface LykillHardware {
  /** Primary thumb key id per side. Set by the loader from the board's `assignment` per hand
   * (`applyBoardAssignment`); NEVER written in a file (the load validation rejects a file that carries it). Absent
   * on a board with no assignment, which then takes the application's default derivation
   * (`fingerColumnKinematics.thumbAssembly.ts`). */
  primaryThumb?: Partial<Record<LykillSide, string>>;
  columnCount?: number;
  rowCount?: number;
  switchCompatibility?: LykillSwitchCompatibility[];
  hotswap?: boolean;
}

// ---------------------------------------------------------------------------
// Assets
// ---------------------------------------------------------------------------

interface LykillBodyAsset {
  glbPath: string;
}

interface LykillAssets {
  /** The board's `lykill-njosn.json`, relative like `glbPath`. Present on a board with a PCB, absent on every other. */
  njosnPath?: string;
  left?: LykillBodyAsset;
  right?: LykillBodyAsset;
  center?: LykillBodyAsset;
}

// ---------------------------------------------------------------------------
// Catalog (optional)
// ---------------------------------------------------------------------------

interface LykillCatalog {
  category?: "split" | "unibody";
  tags?: string[];
  author?: string;
  repoUrl?: string;
  description?: string;
  /** Upstream license, as declared in the board's info.md. */
  license?: string;
  /** Exact upstream revision the board was harvested from. */
  commitSha?: string;
  /** The PCB's own revision, as its title block writes it. */
  pcbRevision?: string;
  /**
   * Switch compatibility as the board's own drill geometry supports it, e.g.
   * "MX (4 of 32 positions dual-standard)". Reported per position rather than as
   * a flat label, because it is not uniform on every board.
   */
  switchCompatibility?: string;
}

// ---------------------------------------------------------------------------
// Keymap (optional firmware binding map)
// ---------------------------------------------------------------------------

type LykillKeymapSourceFormat = "qmk" | "via" | string;

interface LykillKeymapLayer {
  name: string;
  bindings: Record<string, string>;
}

export interface LykillKeymap {
  sourceFormat: LykillKeymapSourceFormat;
  /**
   * The keymap's layers: exactly ONE, the layer the keycaps print (`keymapProblem` refuses any other count).
   */
  layers: LykillKeymapLayer[];
  /**
   * The typing language the keymap is written for (`TypingLanguage.id`, `data/layouts`): the characters its keys print
   * on the keycaps. Absent: the keymap names no language and a key prints QMK's
   * own legend.
   */
  language?: string;
  /**
   * The arrangement the base layer's keys are laid in (`TypingArrangement.id`), one of the language's. Set only with
   * `language`. Absent: the keymap names no arrangement, and choosing one reads the keys as laid in it, rewriting none.
   */
  arrangement?: string;
  /**
   * The base layer's switches whose key was assigned by hand in the keymap editor. Converting the keymap to another
   * layout rewrites the base layer's layout keys and leaves these as they are.
   */
  handAssigned?: string[];
}

// ---------------------------------------------------------------------------
// Assignment: which keys belong to which finger, made by hand
// per board in the Assign panel and saved with it, whole or in part
// ---------------------------------------------------------------------------

/** A hand. A split board's left body is the left hand; a one-body board carries both hands in one body. */
export type LykillHand = 'left' | 'right';

/**
 * One hand's assignment, whole or in part. A key is listed at most once, in `columns`, `thumbs` or `neither`; a key
 * listed nowhere is not yet assigned.
 * Keys are switch ids. On a board with more than one body, a hand's keys all sit on the body of the same name.
 */
export interface LykillHandAssignment {
  /** Every finger key of the hand, by finger column; a column's keys in any order. */
  columns: Partial<Record<AnatomicalColumnType, string[]>>;
  /**
   * The home key of each column in `columns` that has one, a member of it. The pointer's is the one
   * clicked; the others are proposed by row count from the column's top and corrected; all are saved.
   */
  homeKeys: Partial<Record<AnatomicalColumnType, string>>;
  /**
   * The thumb cluster's rows. Every thumb key sits in exactly one row. The stored order of the rows and of the keys
   * in a row means nothing: the pose and the names read them by where they stand (rows from the user, keys along the
   * row from the primary thumb).
   */
  thumbRows: string[][];
  /** The thumb cluster's keys: `thumbRows` concatenated in order. The pose reads this. */
  thumbs: string[];
  /** The primary thumb key, which is also the thumb's home key. A member of `thumbs`; absent while none is chosen. */
  primaryThumb?: string;
  /** Keys that belong to neither the finger matrix nor the thumb cluster. They take no finger identity. */
  neither: string[];
}

/**
 * The saved assignment: the only source of a key's finger column, thumb membership, thumb order, primary thumb
 * and home keys once a board carries it. One block rather than fields on every switch, so the file reads as
 * the assignment it is (a column lists its keys), and saving it never rewrites a switch.
 */
export interface LykillAssignment {
  /** At least one hand. A one-handed board (a gamepad) carries one. */
  hands: Partial<Record<LykillHand, LykillHandAssignment>>;
}

// ---------------------------------------------------------------------------
// The board's parts
// ---------------------------------------------------------------------------

/** The kind of a part a board carries in its list: a `kind` id some part folder declares (`mcu` and `trrs` on their
 * mounts, `powerSwitch` as a socket the wall is cut for, any other a folder's own). */
export type LykillPartKind = string;

/**
 * One part of the board (`LykillBoard.parts`): one instance, any number of each kind.
 *
 * - `id`: the instance's own, unique in the file; the project keys the part's seat and its reports by it.
 * - `kind`, `type`: its kind and its option's id in the part folders (`partCatalog.ts`).
 * - `halves`: the halves it goes to (a one-body board: `both`).
 * - `mount`: the face of a PCB it mounts to.
 * - `components`: which way the part's own top (its components) points in the world (`up`: toward the sky; `down`:
 *   toward the desk).
 * - `cut`: its openings are cut through the case (the Walls tab's chip for the part), per half as `seat` is
 *   (`LykillPartFlags`): a part on both halves is two parts for its cut, each half reading its own entry, else `both`'s.
 * - `cutThrough`: on a PCB's top face, its box cuts the faceplate through all on its top face, where a pocket would
 *   hold (the user's choice to expose it); absent, the pocket, swapped to through all only where it cannot hold. Per
 *   half as `cut` is; `true` reads as `both`.
 * - `faceplate`: a part with a band (its mount's) set in the faceplate, the band's top flush with the faceplate's top
 *   and its footprint the plate's hole; absent, it stands on a wall.
 * - `fit`: this instance's own numbers over its declared ones, per engine and then per half as `seat` is
 *   (`LykillPartFitsByEngine`); absent, the declared numbers.
 * - `socket`: the socket a rotary part is set in, one of the part's `fits`; absent, the socket the part is made for (its
 *   first fit).
 * - `seat`: where it stands, per engine and then per half (`LykillPartSeatsByEngine`); absent, or with no entry for an
 *   engine, that engine lands it at its kind's landing point, to be placed by hand.
 * - `footprint`: on a PCB board, the njosn id of the footprint or the id of the mark it stands on (an MCU: any, a
 *   controller bay of `geometry.mcus` among them; a PCB part: any), the same id on every half it goes to; it stands at
 *   that half's record's or plan's place and turn, on the face `mount` names, and a `seat` moves it off, except an MCU on
 *   a bay of the file, which no move takes off. Absent, an MCU stands on the half's first bay, else the outline's middle,
 *   and a PCB part on the first record naming its folder (or its seat).
 *
 * The first MCU in the list is the board's controller (the export reads it); any other is hardware.
 */
export interface LykillPartRecord {
  id: string;
  kind: LykillPartKind;
  type: string;
  halves: 'left' | 'both' | 'right';
  mount: 'top' | 'bottom';
  components: 'up' | 'down';
  cut: boolean | LykillPartFlags;
  cutThrough?: true | LykillPartFlags;
  faceplate?: true;
  fit?: LykillPartFitsByEngine;
  socket?: string;
  seat?: LykillPartSeatsByEngine;
  footprint?: string;
}

// ---------------------------------------------------------------------------
// Top-level board
// ---------------------------------------------------------------------------

type LykillSourceFormat =
  | "kicad"
  | "kle"
  | "via"
  | "vial"
  | "ergogen"
  | "manual";

/**
 * Where a board's true 3D geometry came from: the RECORD of its source and nothing else.
 * Who sets the board's pose is `LykillBoard.posedBy` (`fileSetsPose`); nothing infers it from
 * this field being present.
 *
 * - `generator`: derived from a cited procedural source (e.g. `dactyl.clj`).
 * - `baked`: the app's own pose of another board, written as this file's stored pose (the dev API's `bake`): a
 *   reference layout the hand model never moves again.
 */
type LykillGeometrySource = 'generator' | 'baked';

/**
 * Who sets a board's pose: one flag. Declared in every board file.
 *
 * - `file`: the switches stand where the file puts them, their stored 3D pose (`z`, `tiltXDeg`, `tiltYDeg`); the
 *   hand model does not pose the board. The dactyls.
 * - `ergonomics`: the hand model poses the board (flat seats in the file, the well pose in Ergonomic mode).
 *
 * Every other thing about the board is the same: it is a board file like all the others.
 */
type LykillPosedBy = 'file' | 'ergonomics';

/**
 * THE one answer to "does the file set this board's pose?": its `posedBy` is `"file"`. Every
 * reader that asks it calls this; none reads `geometrySource` for it.
 */
export function fileSetsPose(board: Pick<LykillBoard, 'posedBy'> | null | undefined): boolean {
  return board?.posedBy === 'file';
}

/**
 * What a board file says about the pose it opens in: the BOARD's own settings, all optional, a missing field read as
 * none and written at the next save. A board needs no hand: it takes whatever profile (skra) is selected when it is
 * welded, and the person's settings (the height, stagger and thumb disparities, the arc offsets) come from that
 * profile (`SkraPreferences`), never from the board.
 *
 * - `tentDeg` is the ergonomics tent (the store's `ergonomicsTentingDeg`), -30 to +30 (absent: the tent's declared
 *   value); `tiltDeg` the ergonomics tilt (the store's `ergonomicsTiltDeg`), -30 to +30, 0 where the file has none.
 * - `handSet` is THE DEFAULT FLAG, on every board: the hand the board opens under in a fresh app (`LykillHandSetId`, a
 *   size preset or a profile's id), and the last step of the placements' chain (`resolveHandSet`). A set under it is
 *   not required: with none, the hand is computed. A profile it names that is not on this machine is the loader's to
 *   name.
 * - `rowGapMm` and `columnGapMm` (0 to 6 mm) are the board's own: every
 *   save writes them, a load reads them first, then the selected profile's preference where the file has none, then the
 *   store's default.
 */
export interface LykillPoseDefaults {
  tentDeg?: number;
  tiltDeg?: number;
  rowGapMm?: number;
  columnGapMm?: number;
  handSet: LykillHandSetId;
}

export interface LykillBoard {
  id: string;
  name: string;
  sourceFormat: LykillSourceFormat;
  generatedAt: string;
  /** Who sets the pose, the file or the hand model. See `LykillPosedBy`, `fileSetsPose`. */
  posedBy: LykillPosedBy;
  /**
   * The record of where the board's 3D geometry came from. See `LykillGeometrySource`. Never
   * inferred from geometry -- declared in `info.md`'s `Geometry Source` field (intake standard) and copied here
   * verbatim by ingestion. It does not say who sets the pose (`posedBy` does).
   */
  geometrySource?: LykillGeometrySource;
  /** The board is never welled (`assessCurvability`); its file carries no `welled` block. */
  flatOnly?: true;
  /** The board's own pose settings and the hand it opens under (the default flag). See `LykillPoseDefaults`. */
  poseDefaults: LykillPoseDefaults;
  topology: LykillTopology;
  switches: LykillSwitch[];
  /** File only: the spec table the keys share, its first entry the most common (`LykillSwitch.spec`). Dropped at load (`expandKeySpecs`). */
  keySpecs?: LykillKeySpec[];
  peripherals: LykillPeripheral[];
  geometry: LykillGeometry;
  hardware: LykillHardware;
  assets: LykillAssets;
  catalog?: LykillCatalog;
  keymap?: LykillKeymap;
  /** The saved finger assignment. Absent = not assigned. See `LykillAssignment`. */
  assignment?: LykillAssignment;
  /** The board's own welled layout (seats, thumb shape), hand-free, apart from the flat one. See `LykillWelledLayout`. */
  welled?: LykillWelledLayout;
  /**
   * Everything posed under a hand, one set per hand a Save wrote it under, by set id (`LykillHandSets`,
   * `lykillBoard.handSets.ts`): the moves, the neither places, the parts' welled seats, the flat Hand Pose moves, the
   * cached heights, each set stamped with the hand's content. Read through `resolveHandSet` alone. Absent: none (every
   * hand computed).
   */
  handSets?: LykillHandSets;
  /** The flat engine's own section (`LykillFlatLayout`: its board height). Absent: none. */
  flat?: LykillFlatLayout;
  /** The board's parts, one record per instance. See `LykillPartRecord`. Absent: the board has none. */
  parts?: LykillPartRecord[];
  /** On a PCB board, the import's marks the user named or set aside, one record per half and njosn id. See `LykillMarkRecord`. Absent: none. */
  marks?: LykillMarkRecord[];
  /** On a PCB board, the marks the user made from pads and holes. See `LykillUserMarkRecord`. Absent: none made. */
  userMarks?: LykillUserMarkRecord[];
  /**
   * On a PCB board, the names the user gave pads of its njosn: the named pads only, never a copy of the njosn and never a
   * history. See `LykillPadNameRecord`. Absent: no pad is named.
   */
  padNames?: LykillPadNameRecord[];
  /** The keycap profile of every key that names none (`LykillSwitch.keycapProfile`). Absent: the board's switch family's (`defaultKeycapProfileOf`). */
  keycapProfile?: KeycapProfile;
  /** What the board wears when opened (`LykillTextures`). Absent: every piece at the app's default. */
  textures?: LykillTextures;
  /**
   * Everything that shapes the board's case, as the keyboard store holds it, by the store's own field names: the
   * sculpted walls, the rim and flange, the flat case, the fasteners, the feet and legs, the wrist rest and the
   * materials. The list is the `board` places of `projectStore.fields.ts`, the one list a Save writes it from, an open
   * reads it with and the board write endpoint and the loader check it against. A Save writes it whole; an open sets
   * the store's knobs from it. Absent (a file saved before the block): the knobs stay as the project has them and the
   * next Save writes the block.
   */
  case?: LykillCase;
  /** The collisions bar's cautions the user accepted, at the figure each read (`LykillAcceptedCaution`): they stay in
   * the bar, marked, and light no key and hold no tone. A flat board's too. Absent: none accepted. */
  acceptedCautions?: LykillAcceptedCaution[];
}

