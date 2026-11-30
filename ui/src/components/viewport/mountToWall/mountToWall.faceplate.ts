/**
 * mountToWall.faceplate.ts -- A PART SET IN THE FACEPLATE. Any part that declares a band (its mount's: the power
 * switches, the joystick's socket, a rotary part's default socket, every part that goes through a wall) and the
 * mounting rule its folder flags (`PartMounting`) takes one choice, wall or faceplate (`LykillPartRecord.faceplate`, the
 * picker's Body toggle beside Mount); a part whose folder flags no rule stays on a wall. In the faceplate the part is a
 * socket of the plate, as a key's is: its mount's GLB is the socket, set in whole, the band's top flush with the
 * faceplate's top and the band's footprint the plate's hole (its corners rounded by the radius the part declares for its cut, `faceplateCutCornerMm`), no clearance added (the band is the socket's outer; a socket
 * is never modified). A heat insert's hole is its round bore (`faceplateHoleOf`). A part that goes through a wall (the TRRS, an MCU, the hub, a USB-C breakout) carries its opening
 * in its mount, so its connector face, its band's face, stands at the faceplate's top. A part set in its socket from
 * below (the joystick, a rotary part) stands with its face on the socket's (`seatFaces`, `partModelInMount`); the line
 * names both heights (`faceplateSeatFacesOf`). The plate meets it by its rule, as a hand-wired board takes it
 * (`SocketCriticalPoints3D.mounting`, `socketSolid.mounting.ts`): top face down, the plate covering it by its own
 * thickness, never past the part's limit, the rest hanging below (the flat plate's pocket where the limit is shallower,
 * `flatPlate.bandDepth.ts`; the sculpted plate's placeholder that cover, `sculptedPlate.band.ts`); a part that goes
 * through a wall by the plate's thickness whatever its band's depth (`plateThickness`). Both
 * engines take a set-in part's socket in their socket list (`faceplatePartsOf`, `faceplateSocketOf`); nothing of it is built on a
 * wall, and the plate's stage is the one it feeds.
 *
 * THE BAND FRAME (`fileToBandOf`): the mount's band face at its origin, centred on the band, z out of the face (the
 * end the mount turns to its wall), x across the band's width, y along its height. In the faceplate the band frame
 * stands on the faceplate's top, its z the faceplate's normal.
 *
 * THE SEAT, ONE FRAME FOR READ, WRITE AND SAVE: a part set in the faceplate RIDES THE HALF'S ANCHOR
 * (`mountToWall.anchor.ts`), never a key. Its seat (`LykillPartPlanSeat`) holds the band frame's pose in THE ANCHOR'S
 * FRAME (`FaceplateFrame`, `FaceplateKeys.anchor`: a welled half's anchor as drawn, the thumb's, tents and board height
 * laid on; a flat half's own frame at the collar datum): the offset `x`, `y`, `z`, and the turn yaw about the frame's
 * z, then pitch about x, then roll about y (`faceplateBandPoseOf` reads a seat as a pose, `faceplateSeatOfPose` a pose
 * as a seat, the anchor stamped on it; one reads back the other exactly). So the part rides the anchor rigidly through
 * every hand size, tent and slider, and a key's move, delete or re-link moves nothing of it: no key is read for its
 * place. A `right` entry is in the right half's own frame on the right half's anchor; `both` is the left half's,
 * mirrored on the right (`mirrorPlanSeat`: x, yaw and roll negated) onto the right half's anchor.
 *
 * ITS Z IS READ ONCE FROM THE ADJACENT SWITCH, AT PLACEMENT: a part with no seat stands at its landing (below), its band
 * laid on the top face of the key nearest the landing as drawn (`FaceplateKeys.planeAt`), and held in the anchor's frame
 * from there; the picker's Add writes that landing as its seat once (`partPicker.addSpacing.ts`). After that nothing
 * reads a key for it: a move is the user's.
 *
 * A MOVE IS A RIGID STEP AND NOTHING ELSE (`faceplateMoved`, `mountToWall.move.ts`): the pose the seat draws in the
 * anchor's frame is carried by the step's shift and turn about the part's seat point and read back in the same frame,
 * so the part is DRAWN where the step puts it. No floor at the key's face: what keeps a part off the
 * other bodies is what holds the move before it is written (the gizmo's drag by its stop, every other move by the step
 * holder, `selectionActions.hold.ts`: the contact stop and, on a welled half, the plate's keep-out).
 *
 * KEPT CLEAR ON A WELLED HALF, READ ON THE PLATE BOXES THE PLAN READS: every socket of the plate, a key's or a part's, is
 * built from a box (its placeholder, `sculptedPlate.band.ts`), and its PLATE BOX is the room that box takes in plan
 * (`bandPlanOf`): a key's its scanned band's top in the band's own frame (`keyPlateBandOf`, `FaceplateKeys.plans`); a
 * part's, A PART'S ROOM READ ON THE PART AS TILTED, its socket body (its band from the face down its depth,
 * `faceplatePlateRectOf`) as posed, so a turn that needs more room than there is meets the keep-out as a move does.
 * Every plate box is read FROM ABOVE ALONG THE HAND'S UP, the frame the plate builds its plan in (the hand's frame with
 * the tent taken out, `sculptedPlate.tent.ts`, `FaceplateKeys.handTent`), so the keep-out reads in the plan's own frame
 * at any tent and a plate that builds at tent 0 builds at any tent. A part's plate box stands at least its key clearance from every key's, the Part Fit box's
 * Sides clearance (`faceplateClearanceMm`, the walls' `fitClearanceOf`), no fixed figure and no fallback: a seat nearer
 * is a place the part cannot take, built where it is asked, and the collisions bar names both bodies. NEVER OVER A KEY,
 * NEVER ON ANOTHER PART: a plate box that meets a key's, or the plate box of a part before it in the seat order that the
 * plate takes, is LEFT OUT of the plate (`FaceplatePart.leftOut`) and nothing else: it is drawn where it
 * stands, the bar's line (a red one, its body lit) says it does not go there, and the plate is built without its socket,
 * exactly as it is without the part, until it moves clear; the plate never holds two boxes that meet in plan. The
 * plate's test of a key's gap (`keyGapRefused`) is the one a part's move and a key's drag are held by (`SelectionGizmo.stop.ts`),
 * exact, so a move stops where the plate would start to name the pair; the line that names a part nearer than its
 * clearance reads the gap to 0.1 mm like every reported clearance (`keyGapReadsShort`).
 *
 * NEVER FAR FROM A KEY: a part whose plate box stands more than one key pitch, 19 mm, in plan from the nearest key's (the
 * gap, `FaceplatePart.nearest`, read for the plate and the bar alone, never for the part's place) is LEFT OUT of the
 * plate as above, and the bar names it. So a pose that leaves a part off the plate's face or too near a key is named
 * where it stands, never re-seated.
 *
 * A BORED PART (`isBoredPart`, its folder's `attach: plate`: a heat insert) IS A HOLE, NOT A SOCKET: it rides its key, lands
 * and moves exactly as above, but it is no socket of the plate (`faceplateBuilt` makes none for it), so it is out of
 * the plan keep-out, the web and the walls, and the plate is built as if it were not there. Its band frame's origin is
 * its FACE's centre, its DOT, and its z points out of its face: the surface it faces (`facedSurfaceOf`: the plate, a
 * wall or the base) is the one its bore is cut into, at the dot, BLIND to its insert's hole (the insert at the Export
 * tab's M3 length and the melt chamber, `boredInsertHoleOf`; `faceplateBoreOf`, laid on the surfaces as built by
 * `holes.frames.ts` `boreHoleOf`), as one more of that surface's holes; a hole deeper than the material opens through it.
 * Nothing of the insert is drawn: it is a hole, not a body. ON THE PLATE ITS DOT STANDS ON THE PLATE AS
 * BUILT: carried along its frame's up onto the plate's top under it, its bore along the plate's normal there
 * (`boredSeatOnPlate`, the readers' seat, `mountToWall.standing.ts` `faceplateStanding`; `boreHoleOf`, the cut's), never
 * on its key's top plane. On the plate it is named only as a pair: its
 * bore's circle over a key's plate box, or meeting another part's (a line, never left out: the bore is cut where it
 * stands, as a Cutter's hole is); a bore off its surface is named by the holes' lines (`holes.issues.ts`). A bored part
 * that STANDS ON its surface (a battery holder) is resolved apart (`mountToWall.faceplateBase.ts`).
 *
 * KEPT CLEAR ON A FLAT HALF, BY ITS OWN KEEP-OUT BOX: the part's plate box (its socket body as posed, read in plan,
 * `bandPlanOf`) stands at least its key clearance in plan from every key's socket outline (its collar's top corners,
 * hulled, `socketOutlinesOf`) and meets no other part's band. A seat nearer, or on another part's band, is a place the
 * part cannot take: it is built where it is asked and the collisions bar names both bodies. NEVER OVER A KEY: a band
 * whose footprint overlaps a key's socket outline in plan is LEFT OUT of the plate, as above.
 *
 * THE LANDING (no seat): a grid over the keys' reach (their plate boxes on a welled half, their socket outlines on a
 * flat one), the band square to
 * the half, the places clear of every key; inside the keys' hull first, else the places hugging the keys; of those the
 * one where the faceplate is most level (to the whole degree: a flat half's is level everywhere), then the one farthest
 * toward the part's landing wall (its folder's `landing`). A right half searches in its mirror, so two mirrored halves
 * land their parts at mirrored places. The landing reads the keys alone, never another part: no part shifts for
 * another, so a part held at its landing stays there while another comes onto it, and two parts on one place are
 * both named (the picker's Add writes a copy's seat beside a part it would land on, `partPicker.addSpacing.ts`).
 *
 * Pure: no store, no React.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { LykillPartEngine, LykillPartPlanSeat } from '@/types/lykillBoard';
import { mountFaceSign, type WallPartMountSpec, type WallPartOption } from '@/data/wallParts';
import { resolveInsertHardware, type InsertBoreTolerances } from '@/data/hardwareCatalog';
import type { PartBoxMm, PartMounting } from '@/data/peripheralCatalog.part';
import { isBoredPart, partNameOf, partOnHalf, partOptionOf, partsInSeatOrder, standsOnSurface } from '@/data/wallPartKinds';
import type { PartBore } from '../holes/holes.cut';
import type { BaseHoleFrame } from '../holes/holes.frames';
import type { SocketCriticalPoints3D, SocketPlanRect } from '../shell/socketSolid';
import { convexHull2D, convexOverlap, declaredClearanceOf, seatBoxOf } from './mountToWall.box';
import { fitClearanceOf, fitOfEngine } from './mountToWall.fit';
import { isWallSeat, mountFileInSeated, partModelInMount, seatForHalf, tiltFields, type PartSeatsNow } from './mountToWall.seat';
import type { FaceplateFrame, FaceplatePartReport, MountHand } from './mountToWall.types';
import type { PartInstance } from '@/types/keyboardTypes.partSeat';
import { socketBandFrameOf, socketBandScanOf, type SocketPlaceholderBoard } from '../sculpted/sculptedPlate/sculptedPlate.band';
import { handTentInverseMatrix } from '../boardWellPose/boardWellPose.tent';
import type { HandTent } from '@/types/keyboardTypes.handTent';
import { frameMatrixOf, frameNormalOf, type FaceplateKey, type P2, landingOf, tiltDegOf, landingSeat, nearestKeyOf } from './mountToWall.faceplatePlan';
import { faceplateBoreOf, boredInsertHoleOf } from './mountToWall.faceplateBore';
import { clearanceReadsShort } from '../validation/clearanceReading';
import { HALF_ORIGIN, anchorMatrixOf, anchorPointOf, anchorStampOf, type AnchorMatrix } from './mountToWall.anchor';

/**
 * THE KEY CLEARANCE of a part: how far in plan its plate box stands off every key's, mm: its keep-out box's
 * Sides clearance, the declared one with the instance's `fit` for the half `hand` and the engine `engine` over it
 * (`fitOfEngine`, `fitClearanceOf`, as the walls' box reads it). Every part has a box: a part whose box cannot be made is an error naming it, never a
 * stand-in figure.
 */
export function faceplateClearanceMm(option: FaceplateOption, part: Pick<PartInstance, 'fit'>, hand: MountHand, engine: LykillPartEngine, name: string): number {
  const declared = declaredClearanceOf(option);
  if ('missing' in declared) throw new Error(`${name} in the faceplate has no keep-out box: ${declared.missing}`);
  return fitClearanceOf(declared.clearance, fitOfEngine(part.fit, hand, engine)).sides;
}

/** What the collisions bar calls the body of the part `name` set in the faceplate: the name a collision lists it by and
 * the part's node lights by. */
export const faceplateBodyName = (name: string): string => `${name} in the faceplate`;
/** An option whose mount declares a band and whose folder flags its mounting rule: what a part set in the faceplate is. */
export type FaceplateOption = WallPartOption & { mount: WallPartMountSpec; mounting: PartMounting };

/** Whether a part of `option` may be set in the faceplate: it declares a band (its mount's) and the rule the plate meets
 * it by (its folder's flag, `PartMounting`). A part whose folder flags no rule stays on a wall until its rule is named. */
export const takesFaceplate = (option: WallPartOption): option is FaceplateOption => option.mount !== null && option.mounting !== undefined;

/** Whether `part` is set in the faceplate. */
export const inFaceplate = (part: Pick<PartInstance, 'faceplate'>): boolean => part.faceplate === true;

/** THE BAND FRAME of a mount (see the header): a point of the mount's file frame to the band frame. */
export function fileToBandOf(spec: WallPartMountSpec): THREE.Matrix4 {
  const s = -mountFaceSign(spec);
  const [cx, cy] = spec.band.centreMm;
  return new THREE.Matrix4().makeScale(s, 1, s).multiply(new THREE.Matrix4().makeTranslation(-cx, -cy, -spec.band.faceZMm));
}

/** The seated frame (`mountToWall.seat.ts`) to the band frame. */
const seatedToBandOf = (option: FaceplateOption): THREE.Matrix4 => fileToBandOf(option.mount).multiply(mountFileInSeated(option));

/** The part's own model's frame to the band frame (its model as its mount holds it, `partModelInMount`). */
export const modelToBandOf = (option: FaceplateOption): THREE.Matrix4 => seatedToBandOf(option).multiply(partModelInMount(option));

/** The band's footprint in the band frame: its width along x, its height along y, centred. */
export function faceplateBandRectOf(spec: WallPartMountSpec): SocketPlanRect {
  const w = spec.band.widthMm / 2;
  const h = spec.band.heightMm / 2;
  return { minXMm: -w, maxXMm: w, minYMm: -h, maxYMm: h };
}

/** The radius `spec`'s part declares for its cut (`WallPartMountSpec.cutCorner`, the folder's one declaration,
 * `bandCutCornerOf`; 0: square). A part whose folder declares none is an error naming it, never a stand-in figure, as
 * its box is. */
function faceplateCutCornerMm(spec: WallPartMountSpec, name: string): number {
  if ('missing' in spec.cutCorner) throw new Error(`${name} in the faceplate cannot cut its opening: ${spec.cutCorner.missing}`);
  return spec.cutCorner.cornerMm;
}

/** The plate's hole for a part, in its band frame: a rectangle centred on the band's axis with the radius of its four corners. */
export type FaceplateHole = SocketPlanRect & { cornerMm: number };

/**
 * THE PLATE'S HOLE for a part: the band's footprint with its four corners rounded by the radius the part declares for its
 * cut (`faceplateCutCornerMm`); the plate cuts it with the section a part's cuts are made of (`roundedRectOf`). A HEAT
 * INSERT's hole is its bore instead (`WallPartOption.insertScrew`): a circle of the fastener card's insert bore for its
 * screw size with the Export tab's tolerance on it (`resolveInsertHardware`), never the band or the box.
 */
export function faceplateHoleOf(option: FaceplateOption, name: string, tolerances: InsertBoreTolerances | undefined): FaceplateHole {
  if (option.insertScrew === undefined) return { ...faceplateBandRectOf(option.mount), cornerMm: faceplateCutCornerMm(option.mount, name) };
  const r = resolveInsertHardware(option.insertScrew, tolerances).pilotDiameter / 2;
  return { minXMm: -r, maxXMm: r, minYMm: -r, maxYMm: r, cornerMm: r };
}

/** A level frame at the height `z` in the half's own frame: the flat engine's faceplate plane at its datum (a flat
 * half's anchor, `HALF_ORIGIN`), and a plane a part is read on with no half (the craft panel's). */
export const levelFaceplateFrame = (z: number): FaceplateFrame =>
  ({ matrix: new THREE.Matrix4().makeTranslation(0, 0, z).elements.slice(), anchor: anchorStampOf(HALF_ORIGIN) });

/** THE ANCHOR'S FRAME a seat is read in (see the header, THE SEAT): `anchor` at its local z `datumZ` (the records' collar
 * top: a flat half's datum, a welled half's 0), the anchor stamped. */
function anchorFaceplateFrame(anchor: AnchorMatrix, datumZ: number): FaceplateFrame {
  const matrix = anchorMatrixOf(anchor).multiply(new THREE.Matrix4().makeTranslation(0, 0, datumZ)).elements.slice();
  return { matrix, anchor: anchorStampOf(anchor) };
}

/** A STANDING PART'S FRAME (`mountToWall.faceplateBase.ts`): the anchor's point in plan at the datum `datumZ`, level, so
 * the part takes the anchor's x and y and its height from the floor, never its tent. */
function floorFaceplateFrame(anchor: AnchorMatrix, datumZ: number): FaceplateFrame {
  const [x, y] = anchorPointOf(anchor);
  return { matrix: new THREE.Matrix4().makeTranslation(x, y, datumZ).elements.slice(), anchor: anchorStampOf(anchor) };
}

/** A key's top face as drawn at its local z `topZ`, the plane a landing is laid on (see the header, ITS Z IS READ ONCE). */
const keyTopFrame = (socket: Pick<SocketCriticalPoints3D, 'worldMatrix'>, topZ: number): FacePlane => ({
  matrix: socket.worldMatrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, topZ)).elements.slice(),
});

/** A plane a band is laid on (a key's top face, the flat engine's level plane): a frame's matrix alone. */
export type FacePlane = Pick<FaceplateFrame, 'matrix'>;

const DEG = THREE.MathUtils.degToRad;

/** A seat's turn in its frame: yaw about the frame's z, then pitch about x, then roll about y. */
const seatTurnInFrame = (seat: LykillPartPlanSeat): THREE.Matrix4 =>
  new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(DEG(seat.pitchDeg ?? 0), DEG(seat.rollDeg ?? 0), DEG(seat.yawDeg), 'ZXY'));

/** THE POSE of the band frame on `seat` in `frame` (see the header, THE SEAT): the frame carried by the offset, then
 * turned. */
export function faceplateBandPoseOf(seat: LykillPartPlanSeat, frame: FaceplateFrame): THREE.Matrix4 {
  return frameMatrixOf(frame).multiply(new THREE.Matrix4().makeTranslation(seat.x, seat.y, seat.z)).multiply(seatTurnInFrame(seat));
}

/** The band frame's turn on `seat` in `frame`: the part's own axes as it stands (the nudge card's Part frame). */
export const faceplateTurnOf = (seat: LykillPartPlanSeat, frame: FaceplateFrame): THREE.Quaternion =>
  new THREE.Quaternion().setFromRotationMatrix(faceplateBandPoseOf(seat, frame));

/** The seat a band frame posed at `pose` holds in `frame` (`faceplateBandPoseOf` read back), in the new form: the
 * frame's anchor stamped on it. */
export function faceplateSeatOfPose(pose: THREE.Matrix4, frame: FaceplateFrame): LykillPartPlanSeat {
  const local = frameMatrixOf(frame).invert().multiply(pose);
  const at = new THREE.Vector3().setFromMatrixPosition(local);
  const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().extractRotation(local), 'ZXY');
  const deg = THREE.MathUtils.radToDeg;
  return { x: at.x, y: at.y, z: at.z, yawDeg: deg(e.z), ...tiltFields(deg(e.x), deg(e.y)), anchor: frame.anchor };
}

/**
 * THE BAND POSE ON A PLANE, for the landing (see the header, ITS Z IS READ ONCE): the pose of a plan seat `(x, y)`:
 * its origin on `plane` (a key's top face, extended) over the plan place, its x the yaw's
 * direction laid in that face, its z the face's normal; then carried `z` along that normal and tilted, pitch about its
 * x, then roll about its y.
 */
function bandPoseOnPlaneOf(seat: Pick<LykillPartPlanSeat, 'x' | 'y' | 'z' | 'yawDeg' | 'pitchDeg' | 'rollDeg'>, plane: FacePlane): THREE.Matrix4 {
  const n = frameNormalOf(plane);
  const o = new THREE.Vector3().setFromMatrixPosition(frameMatrixOf(plane));
  const at = new THREE.Vector3(seat.x, seat.y, Math.abs(n.z) > 1e-9 ? o.z - (n.x * (seat.x - o.x) + n.y * (seat.y - o.y)) / n.z : o.z);
  const dir = new THREE.Vector3(Math.cos(DEG(seat.yawDeg)), Math.sin(DEG(seat.yawDeg)), 0);
  const x = dir.addScaledVector(n, -dir.dot(n)).normalize();
  const tilt = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(DEG(seat.pitchDeg ?? 0), DEG(seat.rollDeg ?? 0), 0, 'ZXY'));
  return new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(n, x), n).setPosition(at)
    .multiply(new THREE.Matrix4().makeTranslation(0, 0, seat.z)).multiply(tilt);
}

/** THE SEAT POINT of a part in the faceplate on `seat` (its seat box's, `seatBoxOf`, as its node draws it): the point a
 * move turns it about, the gizmo's anchor. */
export const faceplatePivotOf = (option: FaceplateOption, seat: LykillPartPlanSeat, frame: FaceplateFrame): THREE.Vector3 =>
  new THREE.Vector3(...seatBoxOf(option).pointMm).applyMatrix4(faceplateSeatedPoseOf(option, seat, frame));

/**
 * `seat` after a move in the half's axes (see the header, A MOVE IS A RIGID STEP): the pose it draws in `frame`, turned
 * by `turn` about `pivot` and carried by `shift`, read back in the same frame. Rigid and nothing else.
 */
export function faceplateMoved(
  seat: LykillPartPlanSeat, frame: FaceplateFrame, pivot: THREE.Vector3, shift: THREE.Vector3, turn: THREE.Quaternion,
): LykillPartPlanSeat {
  const to = pivot.clone().add(shift);
  const about = new THREE.Matrix4().makeTranslation(to.x, to.y, to.z)
    .multiply(new THREE.Matrix4().makeRotationFromQuaternion(turn))
    .multiply(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
  return faceplateSeatOfPose(about.multiply(faceplateBandPoseOf(seat, frame)), frame);
}

/** The pose a part's node draws its seated frame at, in the faceplate on `seat` (the band frame's pose less the
 * seated frame's way into it). */
export const faceplateSeatedPoseOf = (option: FaceplateOption, seat: LykillPartPlanSeat, frame: FaceplateFrame): THREE.Matrix4 =>
  faceplateBandPoseOf(seat, frame).multiply(seatedToBandOf(option));

/**
 * WHAT A HALF'S PARTS IN THE FACEPLATE ARE READ ON, as its engine built them: THE ANCHOR'S FRAME every seat is read in
 * (`anchor`, see the header, THE SEAT) and a standing part's (`floor`, the anchor's point in plan, level); the face a
 * plan place stands on (`planeAt`, see the header, ITS Z IS READ ONCE; the landing reads it): a welled half's key
 * nearest the place, its top as drawn, the flat engine's one plane; and each key's plate box in plan (`plans`, see the
 * header, KEPT CLEAR ON A WELLED HALF), what a welled half's parts and a move's stop (`SelectionGizmo.stop.ts`) keep
 * clear of.
 */
export interface FaceplateKeys {
  anchor: FaceplateFrame;
  floor: FaceplateFrame;
  planeAt: (x: number, y: number) => FacePlane;
  plans: readonly FaceplateKeyBand[];
  /** The tent the plate boxes are read in plan through (see the header, KEPT CLEAR ON A WELLED HALF): a welled half's
   * keys' tent; none on a flat half or at tent 0. */
  handTent: HandTent | null;
}

/** The keys of a half (`FaceplateKeys`) from its key sockets, their tops at the records' local z `datumZ`, each socket's
 * box read for `board` (the board's switch and socket, the half's side and LED orientation) and in plan through
 * `handTent`; the seats read on the half's `anchor` (`mountToWall.anchor.ts`). */
export function faceplateKeysOf(
  sockets: readonly SocketCriticalPoints3D[], datumZ: number, planeKind: 'nearest' | 'level',
  board: SocketPlaceholderBoard, handTent: HandTent | null, anchor: AnchorMatrix,
): FaceplateKeys {
  // The key nearest a plan place, its top face as drawn: the plane a landing is laid on, read once at the placement.
  const nearestTop = (x: number, y: number): FacePlane => {
    let best: SocketCriticalPoints3D | null = null, bestD = Infinity;
    for (const k of sockets) {
      const d = Math.hypot(k.worldPosition.x - x, k.worldPosition.y - y);
      if (d < bestD) { best = k; bestD = d; }
    }
    return best ? keyTopFrame(best, datumZ) : levelFaceplateFrame(datumZ);
  };
  const level = levelFaceplateFrame(datumZ);
  return {
    anchor: anchorFaceplateFrame(anchor, datumZ),
    floor: floorFaceplateFrame(anchor, datumZ),
    planeAt: planeKind === 'level' ? () => level : nearestTop,
    plans: sockets.map((s) => {
      const band = keyPlateBandOf(s, board, datumZ, handTent);
      return { id: s.keyId, plan: bandPlanOf(band.rect, band.pose), band };
    }),
    handTent,
  };
}

/** A LANDING `plan` (a plan seat, `landingSeat`) as its seat: its band frame laid on the face the half has at that place
 * (`planeAt`: its z read once from the key nearest it), held in the anchor's frame from here. */
const faceplateLandingRead = (plan: LykillPartPlanSeat, keys: FaceplateKeys): LykillPartPlanSeat =>
  faceplateSeatOfPose(bandPoseOnPlaneOf(plan, keys.planeAt(plan.x, plan.y)), keys.anchor);

/** Each key's socket outline in plan (its collar's top corners, hulled): what a flat half's parts keep clear of. */
const socketOutlinesOf = (sockets: readonly SocketCriticalPoints3D[]): FaceplateKey[] =>
  sockets.map((s) => ({ id: s.keyId, plan: convexHull2D((s.topCollarLoop ?? s.topCollar).map((v) => ({ x: v.x, y: v.y }))) }));

/** A PLATE BOX in its band's frame: its face's rectangle at z 0 and the depth its body runs below the face (a key's
 * plate box is its band's top, 0 deep; a part's its socket body, `faceplatePlateRectOf`), and the tent it is read in
 * plan through (`FaceplateKeys.handTent`). */
export interface PlateRect extends SocketPlanRect {
  depthMm: number;
  handTent: HandTent | null;
}

/** A PLATE BOX before it is read in plan: the box `rect` of a frame whose z 0 is posed at `pose`. A move carries the
 * pose, so a moved plate box is read from it (`bandPlanOf`). */
export interface PlateBand {
  rect: PlateRect;
  pose: THREE.Matrix4;
}

/** A key's PLATE BOX in plan (`FaceplateKey`) with the band it is read from (`PlateBand`). */
interface FaceplateKeyBand extends FaceplateKey {
  band: PlateBand;
}

/** The box `rect` of a frame whose z 0 is posed at `pose` (the half's frame), read in plan from above along the hand's
 * up (its tent taken out): the outline of its corners, convex, CCW. A part's box is its socket body, so a tilted part
 * takes the room its body covers (see the header, KEPT CLEAR). */
export function bandPlanOf(rect: PlateRect, pose: THREE.Matrix4): P2[] {
  const view = rect.handTent ? handTentInverseMatrix(rect.handTent).multiply(pose) : pose;
  return convexHull2D([0, -rect.depthMm].flatMap((z) =>
    [[rect.minXMm, rect.minYMm], [rect.maxXMm, rect.minYMm], [rect.maxXMm, rect.maxYMm], [rect.minXMm, rect.maxYMm]]
      .map(([u, v]) => new THREE.Vector3(u, v, z).applyMatrix4(view)).map((p) => ({ x: p.x, y: p.y }))));
}

/** A part's PLATE BOX in its band's frame (see the header, KEPT CLEAR): its band's rectangle from its face down its
 * depth, the box its socket record stands on (`faceplateSocketOf`), read in plan through its half's `handTent`. */
export const faceplatePlateRectOf = (spec: WallPartMountSpec, handTent: HandTent | null): PlateRect =>
  ({ ...faceplateBandRectOf(spec), depthMm: spec.band.depthMm, handTent });

/** A key socket's PLATE BOX: the top of the box the plate builds the socket from, its scanned band
 * (`socketBandScanOf`) centred on the band's own frame (`socketBandFrameOf`), at the records' local z `datumZ`, read in
 * plan through `handTent`. */
function keyPlateBandOf(s: SocketCriticalPoints3D, board: SocketPlaceholderBoard, datumZ: number, handTent: HandTent | null): PlateBand {
  const { scan } = socketBandScanOf(s, board);
  const w = scan.widthXMm / 2, l = scan.lengthYMm / 2;
  return {
    rect: { minXMm: -w, maxXMm: w, minYMm: -l, maxYMm: l, depthMm: 0, handTent },
    pose: socketBandFrameOf(s, board).worldMatrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, datumZ)),
  };
}

/** Whether the plate refuses a part whose plate box stands `gapMm` in plan from a key's, its key clearance `clearMm`
 * (see the header, KEPT CLEAR): nearer than the clearance, or on the key (left out). EXACT: it steers the geometry (what
 * a move is held at, `SelectionGizmo.stop.ts`), so the line that names the gap reads `keyGapReadsShort`. */
export const keyGapRefused = (gapMm: number, clearMm: number): boolean => gapMm < clearMm || gapMm <= 0;

/** Whether the line for a part standing `gapMm` from a key's plate box is due, its key clearance `clearMm`: the gap read to
 * 0.1 mm against the clearance, as every reported clearance is (`clearanceReadsShort`). */
export const keyGapReadsShort = (gapMm: number, clearMm: number): boolean => clearanceReadsShort(gapMm, clearMm);

/** Whether two parts' plate boxes meet in plan (see the header, KEPT CLEAR: on a welled half the later one is left
 * out). */
const plateBoxesMeet = (a: readonly P2[], b: readonly P2[]): boolean => convexOverlap(a, b);

/** One part set in the faceplate on a half, as resolved (`faceplatePartsOf`). */
export interface FaceplatePart {
  part: PartInstance;
  option: FaceplateOption;
  /** What the bar calls it: its kind's name (and its place among its kind on the half) and its label. */
  name: string;
  /** Its seat in the anchor's frame (see the header, THE SEAT); with none, its landing. */
  seat: LykillPartPlanSeat;
  /** It holds no faceplate seat: it stands at its landing. */
  landed: boolean;
  /** The frame its seat is read in: the half's anchor's (`FaceplateKeys.anchor`; a standing part's, `FaceplateKeys.floor`). */
  frame: FaceplateFrame;
  /** The band frame in the half's frame. */
  pose: THREE.Matrix4;
  /** The plate's hole for it (`faceplateHoleOf`), in the band frame. */
  hole: FaceplateHole;
  /** The key nearest its plate box (`FaceplateKey`) and the gap between them in plan, mm, for the plate and the bar
   * alone; `null` on a half with no key. */
  nearest: { keyId: string; gapMm: number } | null;
  /** The place it cannot take, as the bar's line; `null` where it stands clear. */
  failure: string | null;
  /** It stands over a key, farther than one key pitch from the nearest, or on a welled half stands on a part the plate
   * takes (see the header, NEVER OVER A KEY, NEVER FAR FROM A KEY): left out of the plate, its socket not built. */
  leftOut: boolean;
  /** The bodies the failure is between, by the names the bar lists them (a key's id, a part's `faceplateBodyName`): this
   * part's, and the key or the part it stands too near; empty where it stands clear. */
  failureBodies: string[];
  /** It is BORED (see the header, A BORED PART): no socket of the plate, its bore (`bore`) one of its surface's holes. */
  bored: boolean;
  /** A bored part's bore (`faceplateBoreOf`); `null` on a set-in part. */
  bore: PartBore | null;
  /** A standing part's keep-out box in its mount's file frame (`mountToWall.faceplateBase.ts`); absent on any other. */
  keepOut?: PartBoxMm;
}

/** What a half's parts in the faceplate are resolved on. */
export interface FaceplateHalf {
  /** The board's list (the store's). */
  parts: readonly PartInstance[];
  /** The body the half is: its own on a split board, else the board's one body (`partHandOf`). */
  hand: MountHand;
  /** Whether the board has one body alone (`hasOneBody`): its parts are seated under `both`. */
  oneBody: boolean;
  /** The engine that resolves the half: the one whose fit figures are read (`welledFaceplateOf`, `flatFaceplateOf` set it). */
  engine: LykillPartEngine;
  /** The seats of the instance `id` as they stand for that engine (the project's over the file's). */
  seatsOf: (id: string) => PartSeatsNow;
  /** The half's keys' sockets. */
  keys: readonly SocketCriticalPoints3D[];
  /** The anchor's frames the parts are read in, and the keys they keep clear of (`faceplateKeysOf`). */
  frames: FaceplateKeys;
  /** The Export tab's insert bore tolerances, which a heat insert's hole is cut with (`faceplateHoleOf`). */
  insertBoreToleranceMm: InsertBoreTolerances | undefined;
  /** The half's base as built, which a standing part stands on; `null` before the Hardware stage and where the half has
   * none: no standing part is resolved (`mountToWall.faceplateBase.ts`). */
  base: BaseHoleFrame | null;
}

/** How far a part's plate box may stand from the nearest key's, in plan, mm: one key pitch. A part farther is left out of
 * the plate (see the header, NEVER FAR FROM A KEY). */
const FAR_FROM_KEYS_MM = 19;

/**
 * THE HALF'S PARTS IN THE FACEPLATE (see the header), in the seat order: each with its seat (the store's faceplate seat
 * for the half, else its landing), the frame it rides and its pose, the key nearest it and the bar's line where it
 * stands nearer than the key clearance, over a key, or on another part (a welled half's: one the plate takes). No part
 * shifts for another: each stands where its seat or its landing puts it, and an overlap is named
 * (on a welled half, and left out), never resolved.
 */
export function faceplatePartsOf(h: FaceplateHalf): FaceplatePart[] {
  const onHalf = partsInSeatOrder(h.parts).filter((p) => partOnHalf(p, h.hand));
  // What the parts keep clear of (see the header, KEPT CLEAR): a welled half's keys' plate boxes, a flat half's socket
  // outlines. A part's plate box is its tilted socket body on a welled half; a flat half reads its band's top alone.
  const welled = h.engine === 'welled';
  const keys = welled ? h.frames.plans : socketOutlinesOf(h.keys);
  const mirror = h.hand === 'right' ? -1 : 1;
  const taken: P2[][] = [];
  const out: FaceplatePart[] = [];
  for (const part of onHalf) {
    if (!inFaceplate(part) || standsOnSurface(part)) continue;
    const option = partOptionOf(part);
    if (!option || !takesFaceplate(option)) continue;
    const rect = welled ? faceplatePlateRectOf(option.mount, h.frames.handTent) : { ...faceplateBandRectOf(option.mount), depthMm: 0, handTent: null };
    const name = partNameOf(part, onHalf);
    const clearMm = faceplateClearanceMm(option, part, h.hand, h.engine, name);
    const asked = seatForHalf(h.seatsOf(part.id), h.hand, h.oneBody);
    const frame = h.frames.anchor;
    let seat: LykillPartPlanSeat;
    let landed = false;
    let failure: string | null = null;
    let failureBodies: string[] = [];
    if (asked && !isWallSeat(asked)) {
      seat = asked;
    } else {
      // The landing, in the left half's frame: a right half's keys mirrored, its landing mirrored back.
      const m = (p: P2): P2 => ({ x: mirror * p.x, y: p.y });
      const at = landingOf(
        rect, clearMm, keys.map((k) => ({ id: k.id, plan: convexHull2D(k.plan.map(m)) })), option.landing ?? 'back',
        (p) => tiltDegOf(h.frames.planeAt(mirror * p.x, p.y)),
        (p) => convexHull2D(bandPlanOf(rect, bandPoseOnPlaneOf(landingSeat(mirror * p.x, p.y), h.frames.planeAt(mirror * p.x, p.y))).map(m)),
      );
      landed = true;
      let plan: LykillPartPlanSeat;
      if (at) plan = landingSeat(mirror * at.x, at.y);
      else {
        const ys = keys.flatMap((k) => k.plan.map((p) => p.y));
        plan = landingSeat(0, (ys.length ? Math.max(...ys) : 0) + clearMm + rect.maxYMm);
        failure = `${name} in the faceplate: no place on the faceplate stands ${clearMm} mm clear of every key; move it (its gizmo)`;
        failureBodies = [faceplateBodyName(name)];
      }
      // The landing laid on the key nearest it, held in the anchor's frame.
      seat = faceplateLandingRead(plan, h.frames);
    }
    const pose = faceplateBandPoseOf(seat, frame);
    const hole = faceplateHoleOf(option, name, h.insertBoreToleranceMm);
    const bored = isBoredPart(part);
    const bore = bored ? faceplateBoreOf({ part, name, pose, frame, hole, cavity: boredInsertHoleOf(option, name, h.insertBoreToleranceMm) }) : null;
    // A bored part's plate box is its bore's circle on the plate, read only where it faces the plate (see the header).
    const onPlate = !bore || bore.surface === 'plate';
    const band = !onPlate ? [] : bandPlanOf(bore ? { ...hole, depthMm: 0, handTent: h.frames.handTent } : rect, pose);
    const nearest = onPlate ? nearestKeyOf(band, keys) : null;
    // `taken` holds each band of `out`, in its order; on a welled half a part left out takes no place in the plate, and
    // a part on another's place is left out, where a flat half builds it and names the pair. A bore never leaves a part
    // out nor is left out: the pair is named.
    const meets = onPlate ? out.find((o, i) => (!welled || !o.leftOut) && taken[i].length > 0 && plateBoxesMeet(band, taken[i])) : undefined;
    const overKey = !!nearest && nearest.gapMm <= 0;
    const farFromKeys = !bored && !!nearest && nearest.gapMm > FAR_FROM_KEYS_MM;
    const leftOut = !bored && (overKey || farFromKeys || (welled && !!meets && !meets.bored));
    if (!failure && bored && nearest && overKey) {
      failure = `${name}'s bore stands over ${nearest.keyId}'s socket in the plate: a bore never cuts a key's socket; move it (its gizmo)`;
      failureBodies = [faceplateBodyName(name), nearest.keyId];
    } else if (!failure && bored && meets) {
      failure = `${name}'s bore stands on the ${meets.name}'s place in the plate; move one of them (its gizmo)`;
      failureBodies = [faceplateBodyName(name), faceplateBodyName(meets.name)];
    } else if (bored) {
      // A bore is named only as a pair (see the header): no key clearance, no reach to a key.
    } else if (!failure && nearest && overKey) {
      failure = `${name} in the faceplate stands over ${nearest.keyId}: a part never stands over a key, so it does not go here; `
        + 'it is left out of the plate, which is built without it, until it stands clear of every key; move it (its gizmo)';
      failureBodies = [faceplateBodyName(name), nearest.keyId];
    } else if (!failure && nearest && farFromKeys) {
      failure = `${name} in the faceplate: no key within ${FAR_FROM_KEYS_MM} mm of it (${nearest.keyId} is ${nearest.gapMm.toFixed(2)} mm away): the plate cannot hold it where it stands, so it does not go here; `
        + 'it is left out of the plate, which is built without it, until a key is within reach; move it (its gizmo)';
      failureBodies = [faceplateBodyName(name), nearest.keyId];
    } else if (!failure && meets?.bored) {
      failure = `${name} in the faceplate stands on the ${meets.name}'s bore; move one of them (its gizmo)`;
      failureBodies = [faceplateBodyName(name), faceplateBodyName(meets.name)];
    } else if (!failure && welled && meets) {
      failure = `${name} in the faceplate stands on the ${meets.name}'s place in the plate: two parts never share it, so it does not go here; `
        + 'it is left out of the plate, which is built without it, until it stands clear; move one of them (its gizmo)';
      failureBodies = [faceplateBodyName(name), faceplateBodyName(meets.name)];
    } else if (!failure && nearest && keyGapReadsShort(nearest.gapMm, clearMm)) {
      failure = `${name} in the faceplate stands ${nearest.gapMm.toFixed(2)} mm from ${nearest.keyId}: its keep-out box keeps ${clearMm} mm clear of every key; move it (its gizmo), or shrink its box (Part Fit)`;
      failureBodies = [faceplateBodyName(name), nearest.keyId];
    } else if (!failure && meets) {
      failure = `${name} in the faceplate meets the ${meets.name}'s band; move one of them (its gizmo)`;
      failureBodies = [faceplateBodyName(name), faceplateBodyName(meets.name)];
    }
    taken.push(band);
    out.push({ part, option, name, seat, landed, frame, pose, hole, nearest, failure, leftOut, failureBodies, bored, bore });
  }
  return out;
}

/** A resolved part's report (`FaceplatePartReport`). */
export const faceplateReportOf = (fp: FaceplatePart): FaceplatePartReport =>
  ({ seat: fp.seat, landed: fp.landed, frame: fp.frame, ...(fp.keepOut ? { keepOut: fp.keepOut } : {}) });

/** THE SEAT FACES of a part set in its socket from below (`seatFaces`), in the half's frame: the z of the part's face
 * (as its model is seated, `modelToBandOf`) and of the socket's face it meets, on the socket's axis; `null` for a part
 * that declares none. */
function faceplateSeatFacesOf(fp: FaceplatePart): { partZ: number; socketZ: number } | null {
  const faces = fp.option.seatFaces;
  if (!faces) return null;
  const zOf = (z: number, into: THREE.Matrix4): number => new THREE.Vector3(0, 0, z).applyMatrix4(fp.pose.clone().multiply(into)).z;
  return { partZ: zOf(faces.partZMm, modelToBandOf(fp.option)), socketZ: zOf(faces.socketZMm, fileToBandOf(fp.option.mount)) };
}

/** A faceplate part's line for the walls' log and the plate check: its seat on the half's anchor and the band frame's
 * place in the half's frame, the key nearest it, its band, its socket's axis as the plate meets it (off its frame's up
 * by its tilt), and where it is set from below, its face's and its socket's face's heights. */
export function faceplatePartLine(fp: FaceplatePart): string {
  const b = fp.option.mount.band;
  const s = fp.seat;
  const near = fp.nearest ? `${fp.nearest.gapMm.toFixed(2)} mm from ${fp.nearest.keyId}, the nearest key`
    : fp.bore && fp.bore.surface !== 'plate' ? `facing the ${fp.bore.surface}, off the plate: no key read` : 'no key on the half';
  const faces = faceplateSeatFacesOf(fp);
  const axis = new THREE.Vector3(0, 0, 1).transformDirection(fp.pose);
  const offDeg = THREE.MathUtils.radToDeg(axis.angleTo(frameNormalOf(fp.frame)));
  const at = new THREE.Vector3().setFromMatrixPosition(fp.pose);
  const x = new THREE.Vector3(1, 0, 0).transformDirection(fp.pose);
  return `faceplate: ${fp.name}: ${fp.landed ? 'landed at' : 'seat'} on the half's anchor (${s.x.toFixed(2)}, ${s.y.toFixed(2)}), z ${s.z.toFixed(2)}, `
    + `yaw ${s.yawDeg.toFixed(1)}, pitch ${(s.pitchDeg ?? 0).toFixed(1)}, roll ${(s.rollDeg ?? 0).toFixed(1)}; `
    + `its band frame at (${at.x.toFixed(3)}, ${at.y.toFixed(3)}), z ${at.z.toFixed(3)} in the half's frame, its x (${x.x.toFixed(4)}, ${x.y.toFixed(4)}, ${x.z.toFixed(4)}); `
    + `its band ${b.widthMm.toFixed(1)} x ${b.heightMm.toFixed(1)} mm; the hole ${(fp.hole.maxXMm - fp.hole.minXMm).toFixed(2)} x ${(fp.hole.maxYMm - fp.hole.minYMm).toFixed(2)} mm r ${fp.hole.cornerMm.toFixed(2)}, ${b.depthMm.toFixed(2)} mm deep; `
    + `its socket's axis (${axis.x.toFixed(3)}, ${axis.y.toFixed(3)}, ${axis.z.toFixed(3)}), ${offDeg.toFixed(1)} deg off its frame's up; ${near}`
    + `${faces ? `; seated from below: the part's face at z ${faces.partZ.toFixed(3)}, the socket's face at z ${faces.socketZ.toFixed(3)}` : ''}`
    + `${fp.bore ? `; bored, no socket: its bore ${fp.bore.sizeMm.toFixed(2)} mm across${fp.bore.cavity ? `, ${fp.bore.cavity.depthMm.toFixed(2)} mm deep (its insert and the melt chamber) into` : ', through'} the ${fp.bore.surface} at its dot (${fp.bore.at.map((v) => v.toFixed(2)).join(', ')})` : ''}`
    + `${fp.failure ? `; ${fp.failure}` : ''}`;
}
