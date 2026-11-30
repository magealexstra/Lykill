/**
 * mountToWall.faceplateBase.ts -- A STANDING PART (`standsOnSurface`, its folder's `attach: floor`: the battery holder): a
 * part that is neither printed nor joined. It stands for what will occupy the room between the keys and the baseplate,
 * drawn in place as its model; nothing of it is in any build, it cuts nothing of the case and clips nothing.
 *
 * IT IS A BORED PART OF THE FAMILY THAT STANDS ON ITS SURFACE (`mountToWall.faceplate.ts`, A BORED PART): its band
 * frame's origin is its DOT, the centre of its face (its base), and its z points out of that face, so standing on the
 * base its z is straight down and the surface it faces is the base (`facedSurfaceOf`); its body is on the case side,
 * over the surface, where a heat insert's goes into its surface. It is drawn, moved, snapped, zeroed, saved and read as
 * any part in the faceplate (the gizmo, Snap to Surface, Zero to Board, one half or both), with these differences:
 * - IT IS A FLOOR PART: its seat is a point and a yaw read on THE ANCHOR'S POINT IN PLAN (`FaceplateKeys.floor`: the
 *   half's anchor's x and y, `mountToWall.anchor.ts`, level, in the half's own axes), its height its floor's (below): it
 *   takes the anchor's place and never its tent, so a hand change carries it in plan with the anchor, and a key's move
 *   or delete never moves it.
 * - ITS DOT STANDS ON THE BASE'S INNER FACE AS BUILT (`standingSeatOnBase`, `BaseHoleFrame.innerZ`): where its face
 *   faces the base, its height is the base's top under it, whatever floor the half is built at. Against a wall it is a
 *   placement only: no sleeve, no cut, the walls built as if it were not there; a move stops its body at the walls'
 *   inner face (`mountToWall.wallHold.ts`).
 * - THE LANDING (no seat): at the base's area centroid, its face down, its long side (its mount's x) along the half's x,
 *   the rows.
 * - ITS TIME IS THE HARDWARE STAGE: it exists from the stage that builds the surface it stands on. Until the half has a
 *   base (`FaceplateHalf.base`) none is resolved: not drawn, not a keep-out, not a pair line, not named in the bar.
 * - ITS ONE CUT: the base takes the part's insert hole under its dot, blind from the base's inner face
 *   (`PartBore.cavity`), one of the family's base holes (`holes.cut.ts`): the insert's length (the instance's own on the
 *   Part fit card's Insert, else its folder's `insert.lengthMm`, else the card's) and the 0.4 mm expansion gap past it
 *   (`standingInsertHoleProfile`), at the fastener card's pilot with the Export tab's tolerance. A hole as deep as the
 *   base or deeper opens through its underside: it is named, and cut all the same. A part facing a wall or the plate
 *   cuts nothing.
 * - ITS KEEP-OUT (`standingKeepOutOf`): its own body offset by its box's clearance with the instance's fit (the Part Fit
 *   sliders): `sides` all round it in plan, `below` under its base, `over` over its top; it has no wall end, so `face`
 *   and `back` are not read. The pair check reads it as a body whose strike is a caution, never a stop
 *   (`FaceplatePartReport.keepOut`, `KeyboardCanvas.faceplateBodies.ts`); the bosses plan round its room (`PartBore.room`).
 *
 * Pure: no store, no React.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { LykillPartEngine, LykillPartPlanSeat } from '@/types/lykillBoard';
import type { PartInstance } from '@/types/keyboardTypes.partSeat';
import type { PartBoxMm } from '@/data/peripheralCatalog.part';
import { mountFaceSign } from '@/data/wallParts';
import { INSERT_EXPANSION_GAP_MM, resolveInsertHardware, standingInsertLengthsMm } from '@/data/hardwareCatalog';
import { partNameOf, partOnHalf, partOptionOf, partsInSeatOrder, standsOnSurface } from '@/data/wallPartKinds';
import { standingInsertHoleProfile, type CavityProfile } from '../shell/shellCavity';
import { facedSurfaceOf, type StandingRoom } from '../holes/holes.cut';
import type { BaseHoleFrame } from '../holes/holes.frames';
import { areaCentroidOf } from '../enclosure/baseplateGenerator.legs';
import { convexHull2D, declaredClearanceOf } from './mountToWall.box';
import { declaredInsertLengthOf, fitClearanceOf, fitInsertLengthOf, fitOfEngine } from './mountToWall.fit';
import { isWallSeat, seatForHalf } from './mountToWall.seat';
import { frameNormalOf } from './mountToWall.faceplatePlan';
import type { FaceplateFrame, MountHand } from './mountToWall.types';
import {
  faceplateBandPoseOf, faceplateBodyName, faceplateHoleOf, faceplateSeatOfPose,
  fileToBandOf, inFaceplate, takesFaceplate, type FaceplateHalf, type FaceplateOption, type FaceplatePart,
} from './mountToWall.faceplate';
import { faceplateBoreOf } from './mountToWall.faceplateBore';

/** What the collisions bar calls the body of the part `part` named `name` in the faceplate: a standing part's is its
 * name (it is set in nothing), any other's `faceplateBodyName`. */
export const faceplatePartBodyName = (name: string, part: Pick<PartInstance, 'kind' | 'type'>): string =>
  (standsOnSurface(part) ? name : faceplateBodyName(name));

/** A standing part's turn with its face down on a level surface, its x along the half's x: a half turn about x. */
const FACE_DOWN = new THREE.Matrix4().makeRotationX(Math.PI);

/** THE LANDING POSE of a standing part (see the header): its band frame at the centroid of `base` on its inner face, face
 * down. */
function standingLandingPose(base: BaseHoleFrame): THREE.Matrix4 {
  const c = areaCentroidOf(base.outline);
  return FACE_DOWN.clone().setPosition(c.x, c.y, base.innerZ);
}

/** Whether a band frame posed at `pose` in `frame` faces the base (`facedSurfaceOf`). */
const facesBase = (pose: THREE.Matrix4, frame: FaceplateFrame): boolean =>
  facedSurfaceOf(new THREE.Vector3().setFromMatrixColumn(pose, 2), frameNormalOf(frame)) === 'base';

/**
 * A STANDING PART ON THE BASE AS BUILT (see the header): `seat` in `frame` with its dot carried along the frame's up onto
 * the inner face of `base`, where its face faces the base; `seat` as it is facing anything else, and with no base built.
 */
export function standingSeatOnBase(seat: LykillPartPlanSeat, frame: FaceplateFrame, base: BaseHoleFrame | null): LykillPartPlanSeat {
  if (!base) return seat;
  const pose = faceplateBandPoseOf(seat, frame);
  if (!facesBase(pose, frame)) return seat;
  const up = frameNormalOf(frame);
  if (Math.abs(up.z) < 1e-9) return seat;
  return { ...seat, z: seat.z + (base.innerZ - new THREE.Vector3().setFromMatrixPosition(pose).z) / up.z };
}

/**
 * A STANDING PART'S KEEP-OUT (see the header), in its mount's file frame: its declared body (`bodyBoxMm`) offset by its
 * box's clearance with the instance's fit for the half `hand` and the engine `engine`: `sides` round it along x and y,
 * `below` past its base (its face end) and `over` past its top. A part whose box cannot be made is an error naming it,
 * never a stand-in figure.
 */
function standingKeepOutOf(
  option: FaceplateOption, part: Pick<PartInstance, 'fit'>, hand: MountHand, engine: LykillPartEngine, name: string,
): PartBoxMm {
  const declared = declaredClearanceOf(option);
  if ('missing' in declared) throw new Error(`${name} has no keep-out box: ${declared.missing}`);
  const c = fitClearanceOf(declared.clearance, fitOfEngine(part.fit, hand, engine));
  const { min, max } = option.mount.bodyBoxMm;
  // Its face, its base, is the mount's low z end (`lowZ`) or its high z end.
  const baseLow = mountFaceSign(option.mount) === 1;
  return {
    min: [min[0] - c.sides, min[1] - c.sides, min[2] - (baseLow ? c.below : c.over)],
    max: [max[0] + c.sides, max[1] + c.sides, max[2] + (baseLow ? c.over : c.below)],
  };
}

/** The ROOM of `keepOut` (the mount's file frame) for a band frame posed at `pose`: its corners' outline in plan and how far
 * the box reaches under and over the dot, mm (`StandingRoom`). */
function standingRoomOf(option: FaceplateOption, keepOut: PartBoxMm, pose: THREE.Matrix4): StandingRoom {
  const toHalf = pose.clone().multiply(fileToBandOf(option.mount));
  const dotZ = new THREE.Vector3().setFromMatrixPosition(pose).z;
  const corners = [0, 1].flatMap((i) => [0, 1].flatMap((j) => [0, 1].map((k) => new THREE.Vector3(
    i ? keepOut.max[0] : keepOut.min[0], j ? keepOut.max[1] : keepOut.min[1], k ? keepOut.max[2] : keepOut.min[2],
  ).applyMatrix4(toHalf))));
  const r = (v: number): number => Math.round(v * 1e4) / 1e4;
  return {
    plan: convexHull2D(corners.map((p) => ({ x: r(p.x), y: r(p.y) }))),
    belowMm: r(dotZ - Math.min(...corners.map((p) => p.z))),
    overMm: r(Math.max(...corners.map((p) => p.z)) - dotZ),
  };
}

/** A standing part's insert (see the header, ITS ONE CUT): its length, the instance's own (the Part fit card's Insert)
 * over its folder's (`insert.lengthMm`, else the card's), the lengths its screw comes in, and its hole, that length and
 * the expansion gap at the fastener card's pilot with the Export tab's tolerance. A part that names no insert screw is
 * an error naming it. */
function standingInsertOf(
  option: FaceplateOption, part: Pick<PartInstance, 'fit'>, h: Pick<FaceplateHalf, 'hand' | 'engine' | 'insertBoreToleranceMm'>, name: string,
): { lengthMm: number; lengthsMm: readonly number[]; cavity: CavityProfile } {
  if (option.insertScrew === undefined) throw new Error(`${name} stands on the base and names no insert screw (its folder's part.insert)`);
  const lengthMm = fitInsertLengthOf(declaredInsertLengthOf(option, option.insertScrew), fitOfEngine(part.fit, h.hand, h.engine));
  const spec = resolveInsertHardware(option.insertScrew, h.insertBoreToleranceMm);
  return { lengthMm, lengthsMm: standingInsertLengthsMm(option.insertScrew), cavity: standingInsertHoleProfile(spec, lengthMm) };
}

/** The bar's lines on a standing part's insert hole in `base`: a hole as deep as the baseplate or deeper opens through
 * its underside (it is cut all the same); a length its screw does not come in. None where it is blind at a listed length. */
function insertLines(name: string, insert: ReturnType<typeof standingInsertOf>, base: BaseHoleFrame): string[] {
  const thickMm = base.innerZ - base.z;
  const { lengthMm, lengthsMm, cavity } = insert;
  const gap = `its ${lengthMm.toFixed(1)} mm insert and the ${INSERT_EXPANSION_GAP_MM.toFixed(1)} mm expansion gap`;
  const shorter = lengthsMm.filter((l) => l + INSERT_EXPANSION_GAP_MM < thickMm - 1e-6);
  const opens = cavity.depthMm >= thickMm - 1e-6
    ? [`${name}'s insert hole is ${cavity.depthMm.toFixed(1)} mm deep (${gap}) and the baseplate is ${thickMm.toFixed(1)} mm, so the hole opens through its underside: it is cut all the same; `
      + `${shorter.length ? `choose the ${shorter.at(-1)!.toFixed(1)} mm insert on its Part fit card (Insert), or ` : ''}thicken the baseplate (Baseplate thickness) past ${cavity.depthMm.toFixed(1)} mm to hold it blind`]
    : [];
  const listed = lengthsMm.some((l) => Math.abs(l - lengthMm) < 1e-6)
    ? []
    : [`${name}'s insert is ${lengthMm.toFixed(1)} mm long, a length the fastener card does not list for its screw (${lengthsMm.map((l) => l.toFixed(1)).join(', ')} mm): its hole is cut for it all the same`];
  return [...opens, ...listed];
}

/**
 * ONE STANDING PART on a half (see the header): its seat on the anchor's point in plan (the store's, else its landing),
 * laid on the base as built, its pose, its bore (where it faces the base: its insert hole and its room), its keep-out
 * box, and its lines: a base too thin for its bore, a part that faces the plate.
 */
function standingPartOf(h: FaceplateHalf, base: BaseHoleFrame, part: PartInstance, option: FaceplateOption, name: string): FaceplatePart {
  const own = h.frames.floor;
  const asked = seatForHalf(h.seatsOf(part.id), h.hand, h.oneBody);
  const lines: string[] = [];
  const landed = !asked || isWallSeat(asked);
  const seat = standingSeatOnBase(asked && !isWallSeat(asked) ? asked : faceplateSeatOfPose(standingLandingPose(base), own), own, base);
  const pose = faceplateBandPoseOf(seat, own);
  const hole = faceplateHoleOf(option, name, h.insertBoreToleranceMm);
  const keepOut = standingKeepOutOf(option, part, h.hand, h.engine, name);
  const surface = facedSurfaceOf(new THREE.Vector3().setFromMatrixColumn(pose, 2), frameNormalOf(own));
  const insert = standingInsertOf(option, part, h, name);
  const bore = surface === 'base'
    ? { ...faceplateBoreOf({ part, name, pose, frame: own, hole, cavity: insert.cavity }), room: standingRoomOf(option, keepOut, pose) }
    : null;
  if (bore) lines.push(...insertLines(name, insert, base));
  if (surface === 'plate') lines.push(`${name} faces the plate, upside down: it stands on nothing and its bore cuts nothing; stand it on the base (Snap to Surface)`);
  return {
    part, option, name, seat, landed, frame: own, pose, hole, nearest: null,
    failure: lines.length ? lines.join('; ') : null, leftOut: false, failureBodies: lines.length ? [name] : [], bored: true, bore, keepOut,
  };
}

/** THE HALF'S STANDING PARTS (see the header), in the seat order: each part of the board on the half set in the faceplate
 * whose kind stands on its surface (`standsOnSurface`). None while the half has no base to stand them on
 * (`FaceplateHalf.base`): they exist from the stage that builds it, so before then they are not resolved, drawn, checked
 * or named. */
export function standingPartsOf(h: FaceplateHalf): FaceplatePart[] {
  const base = h.base;
  if (!base) return [];
  const onHalf = partsInSeatOrder(h.parts).filter((p) => partOnHalf(p, h.hand));
  return onHalf.flatMap((part) => {
    if (!inFaceplate(part) || !standsOnSurface(part)) return [];
    const option = partOptionOf(part);
    return option && takesFaceplate(option) ? [standingPartOf(h, base, part, option, partNameOf(part, onHalf))] : [];
  });
}
