/**
 * mountToWall.types.ts -- the mount rule's data: what an engine hands the rule for a part (`MountToWallInput`, one per
 * instance of the board's list on the half) and what the rule reports (`MountToWallReport`, keyed by the instance's
 * id), the rule's numbers, a PCB part's ports as its `dimensions.json` records them (`PortProfile`,
 * `MountOpening`: the PCB door's cutter, `mountToWall.pcbCut.ts`), the bare walls the parts were seated on
 * (`WallsMesh`, published once a half), and what an engine publishes of a part set in the faceplate
 * (`FaceplatePartReport`). It also holds the shapes the rule's own steps pass between them (a seat's box, a seated band,
 * an arm's root, a PCB part's box cut), so the steps and the engines read them without reading each other.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillPartPlanSeat, LykillPartSeat, LykillPartWallSeat, LykillStampPose } from '@/types/lykillBoard';
import type { AnchorMatrix } from './mountToWall.anchor';
import type { WallFace } from '@/data/wallParts';
import type { PartOpeningDeclaration, PartBoxMm, PartWall } from '@/data/peripheralCatalog.part';
import type { WallPartKind } from '@/types/keyboardTypes.partSeat';
import type { LykillWallFit } from '@/types/lykillBoard.partSeat';

/** THE REACH: how far from a part's face the rays look for its wall, mm. */
export const MOUNT_REACH_MM = 25;

/** The seat floor over the baseplate's top, never touching, mm (a case with no ridge chamfer; with one,
 * `CHAMFER_CLEARANCE_MM`). */
export const SEAT_FLOOR_CLEARANCE_MM = 1.0;

/** ABOVE THE CHAMFER: the mount's bottom stands at least this far over the walls' ridge chamfer's top
 * edge, so there is room under it; the chamfer is never wall, mm. */
export const CHAMFER_CLEARANCE_MM = 3.0;

/** ABOVE THE CHAMFER on a FLAT board: the flat mount's bottom at least this far over the chamfer's top edge, mm. */
export const FLAT_CHAMFER_CLEARANCE_MM = 1.0;

/** THE REGION'S HEIGHT on a WELLED half: the region inside the walls a wall seat is read on is sliced this far under the
 * plate's lowest vertex, where the walls hold no part of the plate and stand where they stand whatever the floor's
 * depth, mm. */
export const REGION_UNDER_PLATE_MM = 1.0;

/**
 * A CONNECTION TYPE'S PROFILE (the port cutter's, `mountToWall.cutter.ts`), as a part's `dimensions.json` declares it
 * under `portProfiles`: the plug's housing, one shape the whole way through. The hole as cut is the shape offset by
 * `clearanceMm` on every side.
 */
export interface PortProfile {
  /** The connection type, as the file keys the profile (`usb-c`, `trrs-jack`). */
  type: string;
  shape: 'rect' | 'round';
  /** Across and tall, mm; a round's diameter twice. */
  sizeMm: [number, number];
  /** The shape's own corner radius, mm (a round: half its diameter). */
  cornerMm: number;
  clearanceMm: number;
}

/**
 * One way out of the case a PCB part carries (a port: an MCU's USB-C on a PCB board, a connector's), in the part's
 * frame: the connector's face (its centre, the axis out of it, the direction the profile's width lies along), its
 * connection type's profile, and where the hole starts behind the face.
 */
export interface MountOpening {
  name: string;
  profile: PortProfile;
  faceCentreMm: [number, number, number];
  axis: [number, number, number];
  widthAxis: [number, number, number];
  /** The hole starts this far behind the face along its axis, mm: a declared number, so nothing between the face and
   * the hole's start is left outside the cutter. */
  holeStartBehindFaceMm: number;
  /** The connector's own section at its face (the receptacle's shell, the jack's barrel), mm: the part's size, not
   * cut to (the hole is the profile's). */
  shellMm: [number, number];
}

/** A half as the rule sees it: which way its base turn faces (`mountToWall.seat.ts`). */
export type MountHand = 'left' | 'right' | 'center';

/** A wall's two corners in plan, the half's own frame: where its place is 0 (`start`) and where it runs out (`far`). */
export interface WallCorners {
  start: [number, number];
  far: [number, number];
}

/** THE REGION A WALL SEAT IS READ ON (`mountToWall.wallSeat/`), the half's own frame: the region inside the walls
 * (`outline`) and where its walls' corners are read. The welled engine's from the key sockets' plan (`KeyWallRegion`);
 * the flat engine's on the outline itself (`OutlineWallRegion`). */
export type WallRegion = KeyWallRegion | OutlineWallRegion;

/** The welled engine's region (`wallRegionOf`): each wall's corners read once where the region is read, from the key
 * sockets' plan (`null` for a wall the keys give no corner), the ends a place stands between; and the half's anchor
 * (`anchor`, `mountToWall.anchor.ts`), the point a place along a wall is measured from. A place is read on the ring
 * both walls share. */
export interface KeyWallRegion {
  cornersFrom: 'keys';
  outline: [number, number][];
  corners: Record<PartWall, WallCorners | null>;
  anchor: AnchorMatrix;
}

/** The flat engine's region: each wall's corners read on the outline, a place on the outline's top edge in the wall's
 * frame, measured from the half's own origin (a flat half's anchor). */
interface OutlineWallRegion {
  cornersFrom: 'outline';
  outline: [number, number][];
}

/**
 * What an engine hands the rule for one part on one half: the instance's id and kind, the mount (its solid in the
 * seated frame, its box, its band, its arm roots and its declared openings), the seat (the file's or the project's,
 * resolved for the half; `null`: none, the part lands at its kind's landing point) and the half. Plain data, so it
 * crosses to the sculpted worker as it is. An engine takes a LIST of these, one per instance the half carries, in the
 * seat order (`partsInSeatOrder`): the live path seats and checks them all by the one rule (`partsOnWalls`), reading
 * only; the walls take each one's sleeve (`mountToWall.sleeve.ts`) and the export sets them in once
 * (`mountToWall.setIn.ts`).
 */
export interface MountToWallInput {
  /** The instance's id (`PartInstance.id`): the report and the bar's line answer it. */
  id: string;
  kind: WallPartKind;
  /** What the bar calls the part (`partNameOf`: its label, `Pro Micro`, and `Pro Micro 2` where two alike stand on the
   * half): its line reads it as it is. */
  partName: string;
  label: string;
  /** The mount's solid, welded, in the seated frame; `null` when the part has no mount, or its mesh is not one solid. */
  mesh: { vertProperties: Float32Array; triVerts: Uint32Array } | null;
  /** Why `mesh` is `null` when the part has a mount (the mesh failed to load or is not a closed solid). */
  meshFailure: string | null;
  /** The box the seat places, with its seat point (`seatBoxOf`). */
  box: SeatBoxMm;
  /** The mount's band in the seated frame (`seatedBandOf`, `mountToWall.band.ts`): the face outline the live check
   * reads and the sleeve is built on; `null` with no mount. */
  band: SeatedBand | null;
  /** The mount's arm roots in the seated frame (`seatedArmsOf`, `mountToWall.arms.ts`): the bosses may merge into them,
   * the real solid builds a block from each to the shell; empty with none. */
  arms: readonly MountArmRoot[];
  /** THE PARENT'S BOX in the seated frame (`parentBoxOf`, `mountToWall.box.ts`): the part's keep-out and the room the
   * case makes for it; `null` where it cannot be made. */
  keepOut: PartBoxMm | null;
  /** THE BARE BODY in the seated frame (`bareBodyOf`, `mountToWall.box.ts`): the mount's box and the part's declared body
   * behind it, no clearance: what a screw keeps off. `null` with no mount. */
  body: PartBoxMm | null;
  /** The figure the part's files lack for its box, where `keepOut` is `null` (the bar's misfit line names it). */
  keepOutFailure: string | null;
  /** The room the part keeps on a wall: its folder's figures with the instance's own over them (`fitWallOf`,
   * `mountToWall.fit.ts`). */
  wallFit: LykillWallFit;
  /** Each window or bore the mount's model carries, as its folder declares it (the report carries them). */
  openings: readonly PartOpeningDeclaration[];
  /** The instance's cut (its chip on the Walls tab's card): off, the part is drawn and not set in. */
  setIn: boolean;
  /** The seat in the half's own frame, relative to its wall or a pose; `null`: none, the part lands at its kind's
   * landing point (`mountToWall.wallSeat/`). */
  seat: LykillPartSeat | null;
  /** The half's anchor (`mountToWall.anchor.ts`), the half's own frame: a place along a welled wall is measured from it
   * (`KeyWallRegion.anchor`); the flat engine reads the half's own origin and takes none from here. */
  anchor: AnchorMatrix;
  /** The face and the distance the part registers to its wall by (its folder's); `null`: it declares none (a part
   * with no mount), so it has no landing point and never snaps. */
  face: WallFace | null;
  /** The wall the part lands on when it has no seat (its folder's `landing`); `null` with no mount. */
  landing: PartWall | null;
  hand: MountHand;
  /** Whether a wall seat the walls refuse, or a part no free place holds, takes no pose (true: a reader of the landing
   * answers `null` for it) or is posed at its landing point, unmounted (false: every build, so the picture is the
   * inputs' alone and never what an earlier build drew; `seatOnWalls`). */
  leaveUnposed: boolean;
  /** The part stands on both halves under one seat (`spannedOnHalf`, `mountToWall.seat.ts`): its room and its landing
   * read its span, its body with its mirror about the seat point's line. */
  spanned: boolean;
  /** Set once the seat is resolved on the walls (`resolvePartSeats`: by the rule before it checks the parts, or by an
   * engine before its screw bosses stand in the region): the pose the mount stands at (`null`: none holds), the region
   * it was resolved on, why it found no pose, the log's line for how it was resolved, and for a wall seat that did not
   * resolve the test that refused it with its numbers. The rule takes it as it is, and checks the part on the same walls
   * the seat was resolved on. */
  resolved?: {
    seat: LykillPartPlanSeat | null; landed: LykillPartWallSeat | null; region: WallRegion | null; failure: string | null; lines: string[];
    refusal: string | null;
  };
  /** Everything above as one string, for the engines' stamps and stage keys. */
  key: string;
}

/**
 * A part's arms as the fill reads them (`mountToWall.fill.ts`), in the BUILD frame (the frame the case stands in where
 * the parts are set in: a right half's is its own reflected in x on the sculpted engine): each arm's block by its
 * root's centre, its normal (out of the root, toward the wall), its up (the block's side nearest the vertical) and half
 * its thickness along that up; and the eight corners of the part's seat box as posed.
 */
export interface MountArms {
  arms: { name: string; centreMm: [number, number, number]; normal: [number, number, number]; up: [number, number, number]; halfThickMm: number }[];
  boxCorners: [number, number, number][];
}

/** The bare walls a half's parts were seated on, in the half's own frame: the snap reads them with rays during a drag
 * (`mountToWall.snap/`), so a drag never rebuilds the case. An engine publishes one a half beside its reports
 * (`publishPartMounts`); a report carries none. */
export interface WallsMesh {
  vertProperties: Float32Array;
  triVerts: Uint32Array;
}

/** What the rule did for one part on one half. */
export interface MountToWallReport {
  /** The instance's id the report answers. */
  id: string;
  kind: WallPartKind;
  partName: string;
  label: string;
  /** The seat the mount stands on, as a pose in the half's own frame: a wall seat resolved on the walls as built (a
   * snapped one squared to its wall at its face's distance), a pose as it is, the kind's landing point with none;
   * `null` where none holds (the bar names the part, nothing is drawn or built for it). */
  seat: LykillPartPlanSeat | null;
  /** The seat the engine was asked for (the input's), so the app knows which seat this answers. */
  asked: LykillPartSeat | null;
  /** The wall seat a part with no seat stands at, its landing (`seatOnWalls`); where no landing place held it, the first
   * place it is posed at (`failure` says so, and it is not mounted there); `null`: it was given a seat that holds, or no
   * place gave it a pose. Each half's own answer: a half never takes the other's landing. */
  landed: LykillPartWallSeat | null;
  /** The region inside the walls the seat was resolved on, with its walls' corners (`WallRegion`; `mountToWall.wallSeat/`
   * reads a moved pose against it; a welled half's one region for all its parts, `REGION_UNDER_PLATE_MM`); `null` where
   * the walls gave none. */
  region: WallRegion | null;
  /** The floor datum the seat's `z` is measured from (the baseplate's top), in the half's own frame. */
  datumZ: number;
  /** The seat floor over that datum: `CHAMFER_CLEARANCE_MM` over the ridge chamfer's top edge, or `SEAT_FLOOR_CLEARANCE_MM`
   * on walls with no chamfer. A landing point stands on it; a seat the user placed is not held to it. */
  seatFloorZ: number;
  /** THE CUT CAN BE MADE (`checkBandOnWalls`, `mountToWall.band.ts`, rays over the band on the bare walls): the wall
   * takes the part's sleeve (`mountToWall.sleeve.ts`) and the export sets the part in (`mountToWall.setIn.ts`). */
  canCut: boolean;
  /** The sleeve the part stands in, where the engine built it with the walls (both engines, from the Hardware stage);
   * `null` where none is built with the walls. */
  sleeve: MountSleeve | null;
  /** The roots whose arms the walls carry, built with the sleeve (`wallsWithArms`, `mountToWall.setIn.ts`); empty where
   * none reached a wall or none was built. */
  arms: readonly string[];
  /** The windows and bores of a part whose cut can be made, as its folder declares them, for the record and the bar;
   * empty when it cannot. */
  openings: readonly PartOpeningDeclaration[];
  /** Why the cut cannot be made, as the bar's line (null when it can): no seat, no wall under the band, the band
   * through the baseplate, no mount. */
  failure: string | null;
  /** The bar's line for a part that stands where it does not fit: taller than the cavity under a flat plate, a wall
   * that does not reach the whole band (the part stands proud of it). `null` when it fits. */
  misfit: string | null;
  /** How far the band stands proud of a wall too low for it, where the wall's top at the band's centre reads (the bar's
   * `part_proud` line is built from it, `proudLine`); `null` when the wall holds the band. */
  proud: WallProud | null;
  /** The seat and the check, line by line, for the walls' log. */
  log: string[];
  /** For a wall seat that did not resolve (`failure` names it in the bar), the test that refused it with its numbers
   * (`resolveWallSeatOn`): the app's log carries it, and the app holds the part where it was last drawn
   * (`publishPartMounts`). `null` otherwise. */
  seatRefusal: string | null;
}

/** A band standing proud of the wall under it, mm over the floor datum: the wall's top at the band's centre, the band's
 * highest corner, and the difference (`bandProudOf`, `mountToWall.band.ts`). */
export interface WallProud {
  wallMm: number;
  bandMm: number;
  proudMm: number;
}

/** A part's sleeve as built (`mountToWall.sleeve.ts`), mm: how far the mount stops in from its seat along its axis (at
 * the wall's nearest point over the opening; negative: out), the bore across and tall, and its shortest and longest
 * run along the axis from the wall's outer face to its inner end past the band. */
export interface MountSleeve {
  stopMm: number;
  boreMm: [number, number];
  lengthMm: [number, number];
}

/** A half's parts as its engine built them, by the instance's id (the geometry store's `wallMountsLeft` /
 * `wallMountsRight`). */
export type WallPartReports = Readonly<Record<string, MountToWallReport>>;

/** No part built. One object, so a store compare by identity reads "none" as unchanged. */
export const NO_WALL_PART_REPORTS: WallPartReports = Object.freeze({});

/** THE FRAME a part set in the faceplate is seated in (`mountToWall.faceplate.ts`): THE HALF'S ANCHOR as a matrix in
 * the half's frame (column-major, `THREE.Matrix4.elements`): a welled half's anchor as drawn; a flat half's own frame at
 * the faceplate's datum; a standing part's, the anchor's point in plan at the faceplate's datum, level. `anchor`: the
 * anchor it stands on, as the stamp a seat read in it carries (`LykillPartSeat.anchor`). */
export interface FaceplateFrame {
  matrix: number[];
  anchor: LykillStampPose;
}

/** What a half's engine publishes of a part set in the faceplate (the geometry store's `faceplatePartsLeft` /
 * `faceplatePartsRight`, by the instance's id): its seat (in its anchor's frame; a part with no seat, its landing), whether
 * it stands at its landing, and the frame the seat is read in; a standing part's keep-out box in its mount's file frame
 * (`keepOut`, `mountToWall.faceplateBase.ts`), the body the pair check reads for it. */
export interface FaceplatePartReport {
  seat: LykillPartPlanSeat;
  landed: boolean;
  frame: FaceplateFrame;
  keepOut?: PartBoxMm;
}

/** A half's parts set in the faceplate as its engine resolved them, by the instance's id. */
export type FaceplatePartReports = Readonly<Record<string, FaceplatePartReport>>;

/** No part in the faceplate. One object, so a store compare by identity reads "none" as unchanged. */
export const NO_FACEPLATE_PARTS: FaceplatePartReports = Object.freeze({});

/** The box a part is seated by, in the seated frame, with THE SEAT POINT in it (see the header): its mount's box, or
 * with no mount its own outline (`seatBoxOf`, `mountToWall.box.ts`). */
export interface SeatBoxMm extends PartBoxMm {
  pointMm: [number, number, number];
}

/** The band in the seated frame (see the header), mm. */
export interface SeatedBand {
  widthMm: number;
  heightMm: number;
  depthMm: number;
  /** The corner radius of the cut through the wall for the band, mm (0: square), or the reason the folder gives none. */
  corner: { cornerMm: number } | { missing: string };
  /** The band's centre on the end face, x and y. */
  centre: [number, number];
  /** The end face's z and the band's back's z (the face's plus the depth). */
  faceZ: number;
  backZ: number;
}

/** One arm root, a face of the mount in the seated frame: its outward normal (an axis), its centre and its two sides
 * along `rectAxes`, mm. */
export interface MountArmRoot {
  name: string;
  normal: [number, number, number];
  centreMm: [number, number, number];
  rectMm: [number, number];
  rectAxes: ['x' | 'y' | 'z', 'x' | 'y' | 'z'];
}

/**
 * The case cut by a part on a PCB's top face, in the half's frame: the box's outline and its clearance per side of each
 * axis (the part turned over already, so its +z is up), its place (the turn about the vertical and the outline's
 * origin), its top, whether it cuts the faceplate through all, the line that says how and why, and its ports in the
 * outline's frame (each with the instance's own profile numbers).
 */
export interface PcbBoxCut {
  name: string;
  /** The part instance the cut is about, so the lines built from it carry it in their fields. */
  partId?: string;
  outline: PartBoxMm;
  lo: [number, number, number];
  hi: [number, number, number];
  x: number;
  y: number;
  z: number;
  rotationRad: number;
  topZ: number;
  /** The PCB's face the part stands on (its underside, for a part on the underside), z in the half's frame. */
  floorZ: number;
  throughAll: boolean;
  /** A PCB part on the PCB's underside: only its ports are cut (through the walls, at its turned-over pose), never its
   * box: the case keeps its room below the PCB instead (`flatEdits.partsUnderPcb.ts`). */
  portOnly: boolean;
  line: string;
  openings: MountOpening[];
  /** A PCB part's facing as it stands, in its PCB frame turned (`PcbPartMade.facing`); absent on the MCU's cut. */
  facing?: [number, number, number] | null;
  /** THE RUN: how the box runs out through the case. A PCB part's measured mouth, in the outline's frame, where it
   * declares no port, and the corner radius of the run's section (`portFacts.cornerMm`, the folder's declaration);
   * absent or `null` with a declared port or no mouth. */
  run?: { mouth: [number, number, number]; cornerMm: number } | null;
}
