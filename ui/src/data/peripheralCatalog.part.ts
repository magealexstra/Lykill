/**
 * peripheralCatalog.part -- THE `part` BLOCK of a part folder's `dimensions.json`, as the catalog carries it: what the
 * app needs to list the part, seat it and keep room for it. The Vite plugin (`vite.peripheralCatalog/`) checks every
 * block against these types when it builds the catalog, so a block that reaches the app is whole.
 *
 * A folder that is several options (the lemon's wired and wireless) carries one entry per option under `variants`, the
 * fields they share once at the top; `resolvedPartsOf` lays each variant over the shared fields, so every option reads
 * as a flat part.
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure 7-bit ASCII.
 */

import type { SocketBandScan } from '../types/keyboardTypes.catalogEnums';
import type { StandoffScrewSize } from '../types/keyboardTypes.fastenerMode';
import type { SwitchHousingBottomFeature } from './modelDimensions';

/** The walls a part may declare as its landing wall. */
export const PART_WALLS: readonly PartWall[] = ['back', 'innerSide', 'outerSide', 'front'];

/** How a part's mount meets the case: `wall` a part set through a wall; `floor` a part that stands on the baseplate
 * (`standsOnSurface`); `plate` a bored hole cut into the plate (`isBoredPart`); `screw` and `free` are declared and
 * refused until they are built; `none` is a part with no mount, drawn and never mounted. */
export type PartAttach = 'wall' | 'floor' | 'plate' | 'screw' | 'free' | 'none';

/** How a PCB part may face (`PartFields.faced`): `double`, either face toward the PCB (an MCU's board on its header:
 * face up or face down on its seat); `single`, the one way it is made to mount (its pins on one side: a jack, a toggle,
 * a terminal block), its declared stance alone. Either mounts on the PCB's top or its underside. */
export type PartFaced = 'single' | 'double';

/** The frame a part's model is in: `board` (an MCU's), `mount` (the mount's own axes), for a key or encoder socket
 * `socket` (its top face at z 0, its body below), or, for a part in a key's place, `key` (the model about its own
 * origin, seated on the plate's top by its `key.placement`). */
type PartModelFrame = 'board' | 'mount' | 'socket' | 'key';

/** One window or bore a mount's model carries, in the mount frame, for the record and the collisions bar. */
export interface PartOpeningDeclaration {
  name: string;
  shape: 'rect' | 'round';
  sizeMm: [number, number];
  centreMm: [number, number];
  /** The frame `centreMm` is in. */
  frame: string;
}

/** THE BAND, the uniform rectangle round a mount at its end face, read off the model, in the mount frame: its width
 * along x and its height along y about its centre on the face (`faceZMm`), and its depth along the mount from the
 * face into the case. The wall is cut for the band, never for the mount's outline. A part's cut is rounded by ONE
 * declaration (`bandCutCornerOf`): the folder's port profiles where it has them (the hole's corner the port cutter
 * makes), else `cornerMm` here, the corner radius of the cut through the wall as cut (0: square). */
export interface PartBandDeclaration {
  widthMm: number;
  heightMm: number;
  depthMm: number;
  centreMm: [number, number];
  faceZMm: number;
  /** The corner radius of the cut through the wall, mm; declared only by a folder with no port profile. */
  cornerMm?: number;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Two corner radii that are one figure, mm. */
const SAME_CORNER_MM = 1e-9;

/**
 * THE CORNER RADIUS OF THE CUT a part's mount band makes through its wall (the sleeve's bore), from its folder's
 * `dimensions.json` (`dimensions`, less the `part` block) and the band: ONE DECLARATION A PART. A folder with port
 * profiles (`portProfiles`) declares it there, as the hole the port cutter makes from them (each profile's `cornerMm`
 * plus its `clearanceMm`: every profile of the folder the same figure) and the band carries none; a folder with no
 * profile declares `cornerMm` on the band (0: a square cut). The reason, naming the field, where the folder declares
 * none, declares it twice, or declares a corner that does not fit the band; `missing` is true where the reason is that the
 * folder declares none (the cut is named missing where it is made, nothing stands in for it), false for a file that
 * contradicts itself.
 */
export function bandCutCornerOf(dimensions: Readonly<Record<string, unknown>> | undefined, band: PartBandDeclaration): { cornerMm: number } | { refusal: string; missing: boolean } {
  const declared = dimensions?.portProfiles;
  const profiles = isRecord(declared) ? Object.entries(declared) : [];
  let cornerMm: number;
  if (profiles.length > 0) {
    if (band.cornerMm !== undefined) return { refusal: 'declares part.mount.band.cornerMm and portProfiles: the cut is rounded once, by the port profile', missing: false };
    const holes: number[] = [];
    for (const [type, p] of profiles) {
      if (!isRecord(p) || !isFiniteNumber(p.cornerMm) || p.cornerMm < 0 || !isFiniteNumber(p.clearanceMm) || p.clearanceMm < 0) {
        return { refusal: `portProfiles.${type} needs cornerMm and clearanceMm, none below 0`, missing: true };
      }
      holes.push(p.cornerMm + p.clearanceMm);
    }
    if (holes.some((h) => Math.abs(h - holes[0]) > SAME_CORNER_MM)) return { refusal: 'portProfiles disagree on the hole\'s corner: the mount\'s cut takes one', missing: false };
    cornerMm = holes[0];
  } else {
    if (!isFiniteNumber(band.cornerMm) || band.cornerMm < 0) return { refusal: 'declares no rounding for its cut: part.mount.band.cornerMm (0 for a square cut) or a portProfiles entry', missing: true };
    cornerMm = band.cornerMm;
  }
  if (2 * cornerMm > Math.min(band.widthMm, band.heightMm)) return { refusal: `the cut's corner ${cornerMm} mm does not fit its band ${band.widthMm} x ${band.heightMm} mm`, missing: false };
  return { cornerMm };
}

/** A heat insert's declaration: the fastener card's screw size it is the insert of (`SCREW_HARDWARE_SPECS`); on a part
 * that stands on the baseplate, `lengthMm`, the insert length its base is cut for until the user chooses another on the
 * part's card (one of `standingInsertLengthsMm`; absent: the card's length). */
interface PartInsertDeclaration {
  screw: StandoffScrewSize;
  lengthMm?: number;
}

/** A MOUNT'S SECOND FACE, on a part that meets two walls at once (a box's corner seat): the face at one x end of the
 * mount, in the mount frame, with its band and its openings read on it, across along z and up along y. The mount's end
 * face (`faceEnd`) is its first. */
export interface PartSecondFaceDeclaration {
  /** What the picker calls the face (`back`). */
  name: string;
  /** The x end of the mount the face is at. */
  faceEnd: 'lowX' | 'highX';
  /** The band at the face: its width along z and its height along y about its centre `[z, y]` on the face (`faceXMm`),
   * and its depth along the mount from the face. The wall the face meets is cut for it. */
  band: { widthMm: number; heightMm: number; depthMm: number; centreMm: [number, number]; faceXMm: number };
  /** Each window or bore on the face, its centre `[z, y]`. */
  openings: PartOpeningDeclaration[];
  /** Where the figures were read, for the reader. */
  note?: string;
}

/** AN ARM ROOT: a face of the mount a block is built from to the shell, in the mount frame: the face's centre, its
 * outward normal (an axis) and its two sides along `rectAxes`. */
export interface PartArmDeclaration {
  name: string;
  normal: [number, number, number];
  centreMm: [number, number, number];
  rectMm: [number, number];
  rectAxes: ['x' | 'y' | 'z', 'x' | 'y' | 'z'];
}

/** THE SEAT FACES of a part set in its socket from below (the joystick's board, a rotary part's body or board): the z of
 * the part's face that meets the socket, in the part's model frame, and the z of the socket's face it meets, in the
 * socket's (the mount's) file frame, both along the socket's axis. The faces set the seat: the part is raised by their
 * difference (`partModelInMount`). */
export interface PartSeatFaces {
  partZMm: number;
  socketZMm: number;
}

/** THE MOUNTING RULE a part's socket takes, how the plate meets it:
 * - `topFaceDown` (a normal socket): its top face flush with the plate's top; the plate covers it from that face down by
 *   the plate's own thickness, not past the limit (`limitMm`, else the socket's band depth); the rest hangs below.
 * - `bandTop`: its band's top flush with the plate's top, the socket over the band standing proud; the plate covers the
 *   band from its top down by the plate's thickness, not past the band.
 * - `bottomUp`: its bottom face flush with the plate's bottom face, the plate covering its band upward by the plate's
 *   thickness; a plate taller than the band keeps the socket's width through the rest of the plate.
 * - `bandDepthBoss`: the plate held at the socket's band depth, a boss under a deeper band, a pocket under a shallower.
 * - `plateThickness` (a part that goes through a wall, set in the faceplate): its connector face (its band's face) flush
 *   with the plate's top; the plate covers it from that face down by its own thickness, whatever the band's depth: a
 *   top face down socket whose limit is the plate's thickness; the rest hangs below. */
export type PartMountingRule = 'topFaceDown' | 'bandTop' | 'bottomUp' | 'bandDepthBoss' | 'plateThickness';

/** The rule a socket takes (`PartMounting` without its note). */
export interface PartMountingOnBoard {
  rule: PartMountingRule;
  /** `topFaceDown` only: how far down from the socket's top face the plate may cover it, mm (the HW-504's 5.5, where
   * its pins leave the socket); absent: the socket's band depth. */
  limitMm?: number;
}

/** THE FLAG, a part's mounting rule as its folder declares it. */
export interface PartMounting extends PartMountingOnBoard {
  /** Whose rule it is, and why, for the reader. */
  note?: string;
}

/** The rule `m` declares, without its note. */
export const mountingOnBoard = (m: PartMounting): PartMountingOnBoard =>
  ({ rule: m.rule, ...(m.limitMm !== undefined ? { limitMm: m.limitMm } : {}) });

/** The mount a part sits on, in the mount frame: x across, y up from the mount's floor, z along. */
interface PartMountDeclaration {
  /** The mount's GLB in the part's folder. */
  file: string;
  /** The socket's cap, a printed piece set on the mount over the part (the joystick's bezel round its stick), its GLB in
   * the part's folder in the mount's file frame; absent where the mount has none. */
  cap?: string;
  /** The file's bounds. */
  boxMm: PartBoxMm;
  /** The y of the face the part's board sits on. */
  boardSeatYMm: number;
  /** The x across the mount of the board model's origin, in the file's frame; absent: 0. */
  boardSeatXMm?: number;
  /** The z along the mount of the board model's origin, in the file's frame; absent: 0. */
  boardSeatZMm?: number;
  /** The end of the file that meets the wall. */
  faceEnd: 'lowZ' | 'highZ';
  /** A mount SET INTO ITS WALL FROM THE INSIDE and merged with it, never cut through: its end face this far into the
   * wall past the wall's inner face, never past its outer face (on a wall thinner than this the face stops at the outer
   * face). No opening and no sleeve: the wall is not cut, the mount's body and its arms join the wall. Such a mount
   * declares no opening and no second face. Absent: the mount is set through its wall, its end face flush with the
   * wall's outer face and the wall cut for its band. */
  embedMm?: number;
  /** What the picker calls the end face (`side`); absent: the end. */
  faceName?: string;
  /** The mount's second face, on a part that meets two walls; absent on a part with one face. */
  secondFace?: PartSecondFaceDeclaration;
  openings?: PartOpeningDeclaration[];
  /** The part's body behind the end face: the keep-out. */
  bodyBoxMm: PartBoxMm;
  /** The band at the end face: the wall is cut for it. */
  band: PartBandDeclaration;
  /** The arm roots: a block is built from each to the shell. Empty where the mount has none. */
  arms: PartArmDeclaration[];
}

/** The facts of a microcontroller (kind `mcu`). */
interface PartMcuDeclaration {
  architecture: string;
  connectivity: 'wired' | 'wireless';
  /** A wired controller that links a split board's halves through a port of its own (the Lemon Wired's second USB-C),
   * so the board needs no link jack. Absent: it links nothing; a wireless controller needs no link and names none. */
  halfLink?: 'usb';
  pinCount: number;
  /** How far its header holds the board off the PCB it is soldered to. */
  headerStandoffMm: number;
  /** The footprint names that name it, as KiCad writes them. */
  footprintNames: string[];
  /** The board's width x length. */
  boardMm?: [number, number];
  /** The part's height over its board's underside. */
  boardHeightMm?: number;
}

/** What every socket declares. */
interface PartSocketBase {
  /** The switch or encoder standards it takes; empty only for a blank key socket, which takes no switch. */
  takes: string[];
  /** Made for a PCB: it has no seat on a hand-wired board. */
  pcbOnly: boolean;
  /** The band of each model the socket mounts, written by `npm run sockets:measure -- --bands`; empty until the
   * script has run on a new folder. */
  band: SocketBandScan[];
}

/** A key socket (kind `keySocket`). The model is the part's `model`, or `ledSides`. */
export interface PartKeySocketDeclaration extends PartSocketBase {
  /** The picker's second line. */
  sublabel: string;
  /** Made for hand wiring: it has no seat on a PCB. */
  handWiredOnly: boolean;
  /** The keep-out distance the socket needs, mm (a different number from its model height). */
  clearanceMm: number;
  /** The socket's physical depth, top face to bottom, mm. */
  modelHeightMm: number;
  /** How far the switch's base stands above the socket's seat, mm. */
  seatAboveMm: number;
  /** Offered only on a board whose key pitch is at least this, mm. */
  minBoardPitchMm?: number;
  /** A model per LED side, in place of the part's `model`. */
  ledSides?: { north: string; south: string };
}

/** An encoder socket (kind `encoderSocket`). */
interface PartEncoderSocketDeclaration extends PartSocketBase {
  /** How deep its body reaches below the plate's top where it meets the plate, mm. */
  depthBelowPlateTopMm: number;
  /** The corner radius of the cut a rotary part set in this socket makes through a wall, mm (0: square); absent where the
   * folder declares none. */
  cutCornerMm?: number;
}

/** A key or encoder socket (a part with a `socket` block and no `attach`). */
export type PartSocketDeclaration = PartKeySocketDeclaration | PartEncoderSocketDeclaration;

/** Whether `socket` is a key socket's block. */
export const isKeySocketDeclaration = (socket: PartSocketDeclaration): socket is PartKeySocketDeclaration => 'modelHeightMm' in socket;

/** A plan size, mm: along x and along y. */
interface PartPlanMm {
  x: number;
  y: number;
}

/** What a key's cap is: a keycap (with the profile the part takes by default), a knob, or nothing. */
type PartKeyCap = { kind: 'keycap'; defaultProfile: string } | { kind: 'knob' } | { kind: 'none' };

/** THE KEY BLOCK, the measured facts of a part that takes a key's place (kind `keySwitch`), about the plate's top (the
 * switch's flange underside) unless named otherwise. The rules that read them stay in code. */
export interface PartKeyDeclaration {
  /** The switch standard, as the store spells it (`MX`, `ChocV1`, `ChocV2`, `KS33`): the part's `id`. */
  standard: string;
  /** Where the model's own origin sits: how far below the plate's top (`originBelowPlateMm`), and the z it is drawn
   * at about the plate's top (`seatLiftMm`). */
  placement: { originBelowPlateMm: number; seatLiftMm: number };
  /** The standard's own key spacing. */
  pitchMm: PartPlanMm;
  /** The plate's opening for the switch, written by `npm run sockets:measure` off the standard's parent socket. */
  cutoutMm: PartPlanMm;
  /** The file, hash and date `cutoutMm` was measured from; absent where it was not measured. */
  cutoutMeasured?: { path: string; sha256: string; measured: string };
  /** The switch's flange (shoulder) in plan and its thickness. */
  flangeMm: PartPlanMm & { thickness: number };
  /** The switch's body under the plate, in plan. */
  bodyMm: PartPlanMm;
  /** How far the housing's bottom stands below the plate's top. */
  housingBottomBelowPlateMm: number;
  /** How the load check reads the housing's bottom off the model (`modelDimensions.ts`). */
  housingBottomFeature: SwitchHousingBottomFeature;
  /** The model's own figures about its origin, where they differ from the switch's: the load check reads these. */
  modelFigures?: { housingBottomZMm: number; stemPeakZMm: number; source: string };
  /** The plate stock the switch's clips are made to catch on. */
  plateThicknessNominalMm: number;
  /** The heights and depths of the stack. */
  datums: {
    plateToPcbGapMm: number;
    clearanceAirGapMm: number;
    /** How far a PCB lifts the switch: the model's origin to the PCB's top. */
    pcbLiftMm: number;
    /** The surface a cap rests on. */
    upperHousingAbovePlateMm: number;
    stemAtRestAbovePlateMm: number;
    keycapDatumAbovePlateMm: number;
    totalHeightAbovePcbMm: number;
    handwireSocketTopMm: number;
    pcbSocketTopMm: number;
  };
  /** How far the centre post and the solder pins reach below the PCB's top. */
  pinsBelowPcbMm: { centre: number; solder: number };
  travel: { preMm: number; totalMm: number };
  /** The outer footprint of the standard's socket cup, where measured. */
  socketCollarMm?: PartPlanMm;
  cap: PartKeyCap;
  /** The LED side the model's pins are drawn for (`null`: the model is never turned). */
  pinsForLed: 'north' | 'south' | null;
  /** Whether the key shows a legend, and whether a finger presses it. */
  legend: boolean;
  finger: boolean;
  /** Where a figure comes from, by field, for the reader. */
  notes?: Record<string, string>;
}

/** One socket a rotary part may sit in, and its seat there. */
export interface PartRotaryFit {
  /** The id of an encoder socket (kind `encoderSocket`). */
  socket: string;
  /** How far the part's model origin is raised above the plate's top to sit in that socket, mm. */
  seatAbovePlateTopMm: number;
  /** What the seat rests on. */
  note?: string;
  /** The faces that set the seat (their difference is `seatAbovePlateTopMm`, the socket's frame its plate top at z 0);
   * required on the default fit, which the part takes as a part of the board. */
  faces?: PartSeatFaces;
  /** The part's model moved across the socket's plane to centre it there, x and y in the socket's frame, mm (the part's
   * model and the socket's are drawn apart, so the fit carries the offset); absent: the model stands at the socket's
   * origin. */
  centreMm?: [number, number];
  /** How the plate meets that socket with this part in it (`PartMounting`). */
  mounting: PartMounting;
}

/** THE ROTARY BLOCK, the measured facts of a rotary part (an encoder, a potentiometer, a roller; kind `keyRotary`): the
 * part takes a key's place, its model about the shaft axis at the origin (z up). */
interface PartRotaryDeclaration {
  /** The sockets it may take with each seat, its default (the hand-wired one) first. */
  fits: PartRotaryFit[];
  /** How far the body's underside is below the model's origin, mm; absent where it has not been read. On a PCB the body
   * stands with its underside on the PCB's top, whichever socket holds it. */
  bodyUndersideBelowOriginMm?: number;
  /** The model's bounds in its own frame, read off the GLB. */
  modelBoundsMm: PartBoxMm;
  /** Where a figure comes from, by field, for the reader. */
  notes?: Record<string, string>;
}

/** The fields a part sets, at the top of its block or in one variant. */
interface PartFields {
  id: string;
  label: string;
  /** A variant's name in the picker's dropdown (a folder with `variants` is one card; the dropdown lists its variants
   * in the order `variants` declares them, so declare them in the order they should read). Absent: the variant's `label`. */
  variantLabel?: string;
  desc: string;
  /** The part's own GLB in the folder; '' for none. */
  model: string;
  modelFrame: PartModelFrame;
  /** The picker's thumbnail in the folder (`npm run parts:thumbs`). */
  thumb?: string;
  /** The part's height over its board's underside, where `mcu` does not give it. */
  boardHeightMm?: number;
  attach?: PartAttach;
  /** A PCB PART's faces (a part soldered on a PCB: kind `mcu`, or `attach: none`; required there, absent on any
   * other part): `double` takes face up or face down on its seat, `single` its declared stance alone. */
  faced?: PartFaced;
  /** A part with a mount set in it from below (`modelFrame: 'mount'`): the faces that set its seat. */
  seatFaces?: PartSeatFaces;
  /** A threaded heat insert (kind `heatInsert`): the screw size of the fastener card whose insert it is. The plate takes its
   * round bore from the card's figure for that size, with the Export tab's tolerance on it, in place of the band. */
  insert?: PartInsertDeclaration;
  /** The wall the part lands on when it has no seat: required with `attach: wall` and on a rotary part (a part of the
   * board too, in its default socket), absent otherwise. An MCU lands at
   * the back wall's inner end (its port facing away from the user), the power switch beside it, the TRRS on the inner
   * side wall facing the other half; never the outer end, which has the least room and is the farthest from the other half. */
  landing?: PartWall;
  /** Absent with `attach: none` and on a socket. */
  mount?: PartMountDeclaration;
  /** A part with a mount: how the plate meets its mount, its socket, set in the faceplate (`PartMounting`); absent where
   * the folder declares none, and such a part is not set in the faceplate. */
  mounting?: PartMounting;
  /** Kind `mcu` only. */
  mcu?: PartMcuDeclaration;
  /** A key or encoder socket only. */
  socket?: PartSocketDeclaration;
  /** A part in a key's place only (kind `keySwitch`). */
  key?: PartKeyDeclaration;
  /** A rotary part in a key's place only (kind `keyRotary`). */
  rotary?: PartRotaryDeclaration;
}

/** The `part` block of a folder. */
export interface PartDeclaration extends Partial<PartFields> {
  /** A short id of the kind: `mcu`, `trrs`, `powerSwitch`, `button`, `usbHub`, `keySocket`, `encoderSocket`, `keySwitch`, `keyRotary`. */
  kind: string;
  /** What the bar and the cards call a part of this kind. Folders of one kind agree on it. */
  kindName: string;
  /** The categories the part is listed under (`partCatalog.categories.ts`), by id, shared by its variants: the picker's
   * chips. A key or encoder socket names none (it is never listed); a part that attaches to nothing but a PCB is also in
   * the PCB add-ons category, which it never names. */
  categories?: string[];
  /** One entry per option where the folder is several, by option id. */
  variants?: Record<string, Partial<PartFields>>;
  /** What the variants are, where the folder has them: `sizes` (the default; the lemon's wired and wireless) are picked in
   * a dropdown under the card, `mountings` (the faces one part is mounted by, each variant's `variantLabel` its name) in
   * the picker's bottom bar, the card holding no dropdown. */
  variantsAre?: 'sizes' | 'mountings';
}

/** One option of a folder: the block's shared fields with a variant laid over them, or the block itself. */
export interface ResolvedPart extends PartFields {
  kind: string;
  kindName: string;
  /** The categories the record declares, by id; absent on a socket. The PCB add-ons come from `attach`
   * (`categoriesOfPart`). */
  categories?: readonly string[];
  /** The variant's key where the folder has variants; absent on a flat part. */
  variant?: string;
  /** Whether the variant sets its own mount. */
  ownMount: boolean;
}

/**
 * Every option `part` declares: one per variant where it has variants (each variant's fields over the shared ones),
 * else the block itself. Whole only for a block the plugin has validated; the plugin calls it on the raw block to
 * validate each option.
 */
export function resolvedPartsOf(part: PartDeclaration): ResolvedPart[] {
  const { variants, ...shared } = part;
  if (variants === undefined) return [{ ...shared, ownMount: false } as ResolvedPart];
  return Object.entries(variants).map(([variant, own]) => ({ ...shared, ...own, variant, ownMount: own.mount !== undefined }) as ResolvedPart);
}

/** A box in a part's own frame, mm. */
export interface PartBoxMm {
  min: [number, number, number];
  max: [number, number, number];
}

/** A wall of the case a part lands on when it has no seat. */
export type PartWall = 'back' | 'innerSide' | 'outerSide' | 'front';
