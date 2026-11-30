/**
 * mountToWall.standing.ts -- the seat of a part on a wall as the app's stores hold it, read outside React, for any
 * instance of the board's list (`wallPartKinds.ts`): the pose a stored seat stands at on what the half's engine last built (`standingPose`,
 * `currentPartSeat`), whether the part is held level (`partLevelNow`), the wall
 * it stands on (`partWallNow`), a moved pose as the project stores it (`partSeatToStore`), the seat Snap to Surface
 * gives it (`partSnapSeat`; a bored part's, its face laid flush on the surface it faces, `boredSnapSeat`), whether the
 * project moved the part off the file's seat (`partSeatOffFile`), the pose it
 * lands at with no seat (`partLandingSeat`: the telemetry's reference where the file has none), a PCB
 * part's seat on its PCB (`pcbPartSeatNow`, `mountToWall.pcbSeat.ts`), a part's seat in the faceplate and the frame
 * it is read in (`faceplatePartNow`, `mountToWall.faceplate.ts`: the half's anchor's, as its engine built it,
 * `publishFaceplateKeys`), the part's own axes as it stands (`currentPartTurn`,
 * the gizmo's, the compass's and the nudge card's Part frame), its frames as a member of the one selection
 * (`partMemberFrameOf`; on a welled half a part in the faceplate takes the half's tent as its Board and its moves
 * carried from that Board into its half, `partBoardTurnOf`) and its seat point in its half and in the scene (`partPivotOf`, `partScenePointOf`: where a
 * group turn places it), the footprints of the other parts on its half (`othersTakenNow`), and the seats the picker's
 * Add steps a copy to beside the part it clears (`partStepBase`, `partStepSeat`). A wall seat is the part's seat point's (`seatBoxOf`, `mountToWall.seat.ts`).
 *
 * THE STATE READ: every reader takes the keyboard state it reads as its first argument (`k`), the state its caller acts
 * on: a store action hands the state it writes from, a component the store's state, so the mount layer never reads the
 * keyboard store itself (the store's writers call these readers).
 *
 * THE SEATS READ: every reader of a stored seat takes the project's seats map it reads (`PartSeatsByBoard`), the
 * state's by default; a move written over a base (a drag from its start) hands its base's, so the part moves from
 * where the move began. A seat is per engine: a reader outside an engine's own build reads the seats of the engine that
 * builds the board shown (`shownSeatEngine`), and a part with no seat for it is at its landing. No React, no mount
 * asset: the keyboard store's one writer reaches it through the part constraints (`mountToWall.move.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { WallFace, WallPartOption } from '@/data/wallParts';
import { isBoredPart, partOptionOf, standsOnSurface } from '@/data/wallPartKinds';
import { mcuBayPoseOf, mcuStandOf, partOnBody } from './mountToWall.mcuBayFit';
import type { LykillBoard, LykillPartEngine, LykillPartPlanSeat, LykillPartSeat, LykillPartWallSeat } from '@/types/lykillBoard';
import type { BoardPartSeats, SelectedPart } from '@/types/keyboardTypes.partSeat';
import * as THREE from 'three';
import type { SelectionMemberFrame } from '@/types/keyboardTypes.selectionSet';
import { type FaceplateFrame, type FaceplatePartReport, type MountHand, type MountToWallReport, type WallRegion, type WallsMesh, type SeatBoxMm } from './mountToWall.types';
import { hasOneBody, isWallSeat, mergedPartSeats, mountPoseOf, PCB_SEAT_ENGINE, sameSeat, seatForHalf, seatTurnOf, tiltFields, type PartSeatsNow } from './mountToWall.seat';
import { readWallSeat, resolveWallSeat } from './mountToWall.wallSeat';
import {
  READ_BACK_MM, attachFaceOf, facedWallOf, isOnWallRead, isOnWallSeat, onWallPose, pushedOut, seatOnWalls, seatedFootprintOf,
  snappedFacingSeat, snappedWallSeat, tiltOffSquare, wallTrisOf,
} from './mountToWall.snap';
import { seatedBandOf } from './mountToWall.band';
import { fileSeatOf, partHandOf, shownSeatEngine } from '@/stores/keyboardStore/keyboardStore.partSeat';
import { useBoardStore } from '@/stores/boardStore';
import { useGeometryStore } from '@/stores/geometryStore';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import { selectIsPcbRendered } from '@/stores/keyboardStore/keyboardStore.pcbMode';
import { isPcbTierBoard } from '@/data/boardLoader';
import { pcbMcuSeatOf, pcbPartSeatsOf } from './mountToWall.pcbSeat';
import {
  faceplateBandPoseOf, faceplateBandRectOf, faceplateMoved, faceplatePivotOf, faceplateSeatOfPose,
  faceplateTurnOf, inFaceplate, takesFaceplate, type FaceplateKeys, type FaceplateOption,
} from './mountToWall.faceplate';
import { frameNormalOf } from './mountToWall.faceplatePlan';
import { standingSeatOnBase } from './mountToWall.faceplateBase';
import { facedSurfaceOf } from '../holes/holes.cut';
import { boreFlushPose, useHoleFrames, type HalfHoleFrames } from '../holes/holes.frames';
import type { HoleSurface } from '@/types/keyboardTypes.holes';
import { seatBoxOf } from './mountToWall.box';
import { declaredWallFitOf, fitOfEngine, fitWallOf } from './mountToWall.fit';
import type { PartWall } from '@/data/peripheralCatalog.part';
import { engineSeatsOf } from '@/stores/keyboardStore/keyboardStore.partSeatMap';
import type { LykillWallFit } from '@/types/lykillBoard.partSeat';
import { readShownKeyPoses } from '../SelectionGizmo/SelectionGizmo.shownKeys';
import { boredSeatOnPlate } from './mountToWall.faceplateBore';
import { anchorFieldOf } from './mountToWall.anchor';

/** The project's seats, by board id and then by instance id (the store's `partSeatsByBoard`, or a move's base). */
export type PartSeatsByBoard = Readonly<Record<string, BoardPartSeats>>;

/** The seats of the instance `id` as they stand on `board` for `engine`: the project's (`projectSeats`: the store's
 * `partSeatsByBoard`) over the file's record of that id, a wall seat or, for a part in the faceplate, a plan seat. The
 * other engine's seats are not read. */
export function partSeatsNow(id: string, board: LykillBoard | null | undefined, projectSeats: PartSeatsByBoard, engine: LykillPartEngine): PartSeatsNow {
  return mergedPartSeats(fileSeatOf(board, id, engine), board ? engineSeatsOf(projectSeats, board.id, engine)?.[id] : undefined);
}

/** Whether the engine's build `built` answers the seat `asked` (with none asked, its landing). */
export const answeredBy =(asked: LykillPartSeat | null, built: MountToWallReport): boolean =>
  !asked || (!!built.asked && sameSeat(asked, built.asked));

/**
 * The pose `asked` (the store's seat for a half; `null`: none, the landing point) stands at, given what the half's
 * engine last built: the engine's own pose once it has answered that seat (or with none asked); before it has (a
 * release, a step, before the rebuild lands) a pose as it is, and a wall seat resolved on the region and the walls the
 * engine last built, a seat on its wall squared and turned on them (`onWallPose`; the engine's pose where it does not
 * resolve there). `face`: the part's (`WallFace`). `null` where the engine found no seat.
 */
export function standingPose(
  asked: LykillPartSeat | null, built: MountToWallReport, walls: WallsMesh | null, box: SeatBoxMm, hand: MountHand, face: WallFace | null,
): LykillPartPlanSeat | null {
  if (answeredBy(asked, built)) return built.seat;
  if (!asked || !isWallSeat(asked)) return asked;
  // A seat on its wall resolves its place with no tilt, as the rule resolves it (`onWallPose`, `seatOnWalls`).
  if (face && walls && built.region && isOnWallSeat(asked, face)) return onWallPose(built.region, wallTrisOf(walls), asked, box, built.datumZ, face, hand) ?? built.seat;
  return (built.region ? resolveWallSeat(built.region, asked, box, hand) : null) ?? built.seat;
}

/** The bare walls `side`'s half last built its parts on (the half's own frame); `null` before it has. */
export const partWallsNow = (side: 'left' | 'right'): WallsMesh | null =>
  useGeometryStore.getState()[side === 'right' ? 'partWallsRight' : 'partWallsLeft'];

/** The hand `side`'s parts are seated by on the active board: its body. */
export function handNow(side: 'left' | 'right'): MountHand {
  return partHandOf(useBoardStore.getState().activeBoard?.topology.bodies, side);
}

/** Whether the active board has one body alone (`hasOneBody`): its parts are seated under `both`. */
export const oneBodyNow = (): boolean => hasOneBody(useBoardStore.getState().activeBoard?.topology.bodies);

/** What `part`'s engine last built for it; `null` before it has. */
export const partBuiltNow = ({ id, side }: SelectedPart): MountToWallReport | null =>
  useGeometryStore.getState()[side === 'right' ? 'wallMountsRight' : 'wallMountsLeft'][id] ?? null;

/** The option of the instance `id` in `k`; `null` where the list holds no such instance. */
export function partOptionNow(k: KeyboardState, id: string): WallPartOption | null {
  const part = k.parts.find((p) => p.id === id);
  return part ? partOptionOf(part) : null;
}

/** The room `part` keeps on a wall in `k`: its folder's figures with the instance's own for its half and the engine
 * shown over them (`fitOfEngine`); `null` for an id with no part. */
export function partWallFitNow(k: KeyboardState, { id, side }: SelectedPart): LykillWallFit | null {
  const instance = k.parts.find((p) => p.id === id);
  const option = instance ? partOptionOf(instance) : null;
  return instance && option ? fitWallOf(declaredWallFitOf(option), fitOfEngine(instance.fit, handNow(side), shownSeatEngine(k))) : null;
}

/** The loaded board where the app draws a PCB board's PCB parts and controller in `k`; `null` off a PCB board, with
 * the board not yet loaded. */
function pcbBoardNow(k: KeyboardState): LykillBoard | null {
  const { activeBoard: board, activeBoardId } = useBoardStore.getState();
  if (!board || board.id !== activeBoardId) return null;
  return selectIsPcbRendered(k) || isPcbTierBoard(board.id) ? board : null;
}

/** The MCU `part` where it stands on a footprint, a mark or the outline of a PCB board now, at its seat in `seats` (the
 * MCU's board middle and its yaw, `pcbMcuSeatOf`, the pose its node draws); `null` for any other part, an MCU on a bay
 * of the file (it does not move, `isOnFootprintNow`), and off a PCB board. */
function mcuSeatNow(k: KeyboardState, { id, side }: SelectedPart, seats: PartSeatsByBoard): { seat: LykillPartPlanSeat } | null {
  const board = pcbBoardNow(k);
  const instance = k.parts.find((p) => p.id === id);
  if (!board || instance?.kind !== 'mcu') return null;
  const body = board.topology.bodies.includes(side) ? side : 'center';
  if (mcuStandOf(board, body, instance.footprint)?.bay !== undefined) return null;
  const mcu = pcbMcuSeatOf(board, side, instance, engineSeatsOf(seats, board.id, PCB_SEAT_ENGINE), k.switchType);
  return mcu ? { seat: mcu.seat } : null;
}

/** `part` where it is a PCB part on a PCB board now, at its seat in `seats` (`pcbPartSeatsOf`), or an MCU on a footprint, a
 * mark or the outline (`mcuSeatNow`); `null` for any other part, off a PCB board. */
export function pcbPartSeatNow(
  k: KeyboardState, part: SelectedPart, seats: PartSeatsByBoard = k.partSeatsByBoard,
): { seat: LykillPartPlanSeat } | null {
  const board = pcbBoardNow(k);
  const seated = board ? pcbPartSeatsOf(board, part.side, k.parts, engineSeatsOf(seats, board.id, PCB_SEAT_ENGINE), k.switchType).find((p) => p.part.id === part.id) : undefined;
  return seated ?? mcuSeatNow(k, part, seats);
}

/** Whether `part` is an MCU on a bay of the file on its half now (`mcuBayPoseOf`: the bay it names, else the first, and an
 * MCU that fits it); false for any other part, a PCB part or an MCU on a footprint or mark included (it moves,
 * `pcbPartSeatNow`), and off a PCB board. */
function isOnFootprintNow(k: KeyboardState, part: SelectedPart): boolean {
  const board = pcbBoardNow(k);
  const instance = k.parts.find((p) => p.id === part.id);
  if (!board || instance?.kind !== 'mcu') return false;
  const body = board.topology.bodies.includes(part.side) ? part.side : 'center';
  return partOnBody(board, 'mcu', instance, body) && mcuStandOf(board, body, instance.footprint)?.bay !== undefined
    && mcuBayPoseOf(board, body, instance.type, instance) !== null;
}

/** A part set in the faceplate as it stands now: its option, its seat (the new form) and the frame it is read in. */
export interface FaceplatePartNow {
  option: FaceplateOption;
  seat: LykillPartPlanSeat;
  frame: FaceplateFrame;
}

/** Each half's anchor frames and keys its parts in the faceplate are read on, as its engine built them
 * (`useFaceplateParts`); `null` while none does. */
const faceplateKeysAt: Record<'left' | 'right', FaceplateKeys | null> = { left: null, right: null };

/** The frames and keys of `side`'s half, published by the engine that resolves its parts (`null`: none). */
export function publishFaceplateKeys(side: 'left' | 'right', keys: FaceplateKeys | null): void {
  faceplateKeysAt[side] = keys;
}

/** The frames and keys of `side`'s half as its engine built them; `null` while none does. */
export const faceplateKeysNow = (side: 'left' | 'right'): FaceplateKeys | null => faceplateKeysAt[side];

/**
 * The seat a faceplate seat `asked` stands at on its half, and the frame it is read in (the half's anchor's, the
 * engine's `report.frame`): the seat as it is; with no seat the engine's own answer, `report` (its landing). A bored
 * part's (`laid`: its half's surfaces as last built, and whether it stands on its surface): its seat on the plate as
 * built (`boredSeatOnPlate`), a standing part's on the base's inner face as built (`standingSeatOnBase`).
 */
export function faceplateStanding(
  asked: LykillPartSeat | null, report: FaceplatePartReport,
  laid?: { frames: HalfHoleFrames; stands: boolean } | null,
): { seat: LykillPartPlanSeat; frame: FaceplateFrame } {
  const frame = report.frame;
  const onSurface = (seat: LykillPartPlanSeat): LykillPartPlanSeat => {
    if (!laid) return seat;
    if (laid.stands) return standingSeatOnBase(seat, frame, laid.frames.base);
    return laid.frames.plate ? boredSeatOnPlate(seat, frame, laid.frames.plate) : seat;
  };
  return { seat: onSurface(!asked || isWallSeat(asked) ? report.seat : asked), frame };
}

/**
 * `part` where it is set in the faceplate and its engine resolved it (`mountToWall.faceplate.ts`): the seat `seats`
 * hold for its half read on the half's anchor (`faceplateStanding`), else its engine's answer (its landing).
 * A move's base is the seat it starts from. `null` for any other part, and before its
 * engine resolved it.
 */
export function faceplatePartNow(k: KeyboardState, part: SelectedPart, seats: PartSeatsByBoard = k.partSeatsByBoard): FaceplatePartNow | null {
  const instance = k.parts.find((p) => p.id === part.id);
  const resolved = useGeometryStore.getState()[part.side === 'right' ? 'faceplatePartsRight' : 'faceplatePartsLeft'][part.id];
  const option = instance ? partOptionOf(instance) : null;
  if (!instance || !inFaceplate(instance) || !resolved || !option || !takesFaceplate(option)) return null;
  const laid = isBoredPart(instance) ? { frames: useHoleFrames.getState()[part.side], stands: standsOnSurface(instance) } : null;
  return { option, ...faceplateStanding(askedSeatOf(k, part, seats), resolved, laid) };
}

/** A part's category, the constraint every move of it goes through: on a wall, on its PCB (in plan: a PCB part, or an MCU
 * on a footprint, a mark or the outline), an MCU on a bay of a PCB board's file (no move, no turn), or set in the
 * faceplate (free, six degrees, as a key). */
export type PartCategory = 'wall' | 'pcb' | 'bay' | 'faceplate';

/** Why an MCU on its bay does not move: the bay places it, and the card, the gizmo and the group act say so. */
export const BAY_LOCK_REASON = "Set by its footprint on the PCB";

/** `part`'s category now (see `PartCategory`): the faceplate where its instance is set in it, the bay where it stands
 * on a bay of a PCB board's file (`isOnFootprintNow`), the PCB where it stands on a PCB board's PCB (`pcbPartSeatNow`),
 * else a wall. */
export function partCategoryOf(k: KeyboardState, part: SelectedPart): PartCategory {
  const instance = k.parts.find((p) => p.id === part.id);
  if (instance && inFaceplate(instance)) return 'faceplate';
  if (isOnFootprintNow(k, part)) return 'bay';
  return pcbPartSeatNow(k, part) ? 'pcb' : 'wall';
}

/** The seat of `part`'s half in `seats` (the project's over the file's); `null`: none. */
export function askedSeatOf(k: KeyboardState, part: SelectedPart, seats: PartSeatsByBoard): LykillPartSeat | null {
  const board = useBoardStore.getState().activeBoard;
  return seatForHalf(partSeatsNow(part.id, board?.id === useBoardStore.getState().activeBoardId ? board : null, seats, shownSeatEngine(k)), handNow(part.side), oneBodyNow());
}

/** How far in from its seat `part` is drawn (`partStopNow`): its sleeve's stop once its engine answered its seat, mm
 * along its axis; 0 before it has, or with no sleeve. */
export function partStopNow(k: KeyboardState, part: SelectedPart, seats: PartSeatsByBoard = k.partSeatsByBoard): number {
  const built = partBuiltNow(part);
  return built && answeredBy(askedSeatOf(k, part, seats), built) ? built.sleeve?.stopMm ?? 0 : 0;
}

/**
 * The pose of `part` as it stands, in the half's own frame, WHERE IT IS DRAWN: its seat in `seats` (the project's over
 * the file's) as `standingPose` reads it on what its engine built, moved in to its sleeve's stop (`partStopNow`, as the
 * part node draws it); `null` before the engine built it, or where it found no seat. A PCB part on a PCB board: its seat
 * on the PCB (`pcbPartSeatNow`). Every move of it starts here, so a move starts where the user sees the part.
 */
export function currentPartSeat(k: KeyboardState, part: SelectedPart, seats: PartSeatsByBoard = k.partSeatsByBoard): LykillPartPlanSeat | null {
  const pcb = pcbPartSeatNow(k, part, seats);
  if (pcb) return pcb.seat;
  const inPlate = faceplatePartNow(k, part, seats);
  if (inPlate) return inPlate.seat;
  const asked = askedSeatOf(k, part, seats);
  const built = partBuiltNow(part);
  const option = partOptionNow(k, part.id);
  if (!built || !option) return asked && !isWallSeat(asked) ? asked : null;
  const box = seatBoxOf(option);
  if ('missing' in box) return null;
  const pose = standingPose(asked, built, partWallsNow(part.side), box, handNow(part.side), option.mount?.wallFace ?? null);
  return pose ? pushedOut(pose, box, built.datumZ, -partStopNow(k, part, seats)) : null;
}

/** A half turn about x: a standing part's band frame (its z out of its base, down) to its own axes (its z up, out of its
 * top). */
const STANDING_UP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);

/** `part`'s own axes as it stands now, a turn in the half's frame (the nudge card's Part frame): a part in the
 * faceplate, its band frame's on its plane (`faceplateTurnOf`), a standing part's turned so its up is its top, so Zero
 * to Board stands it on the base; any other, its seat's turn (`seatTurnOf`). `null` where `currentPartSeat` has none. */
function currentPartTurn(k: KeyboardState, part: SelectedPart): THREE.Quaternion | null {
  const inPlate = faceplatePartNow(k, part);
  const instance = k.parts.find((p) => p.id === part.id);
  if (inPlate && instance && standsOnSurface(instance)) return faceplateTurnOf(inPlate.seat, inPlate.frame).multiply(STANDING_UP);
  if (inPlate) return faceplateTurnOf(inPlate.seat, inPlate.frame);
  const seat = currentPartSeat(k, part);
  return seat ? seatTurnOf(seat) : null;
}

/** The rotation of `side`'s half into the scene as the canvas shows it (split angle and wedge tent); the identity while
 * no canvas is mounted. */
function halfTurnOf(side: 'left' | 'right'): THREE.Quaternion {
  const shown = readShownKeyPoses();
  if (!shown) return new THREE.Quaternion();
  const t = side === 'right' ? shown.rightTransform : shown.leftTransform;
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(...t.rotation, 'XYZ'));
}

/**
 * THE BOARD TURN of `part` as `seats` place it: the turn taking its Board into its half, the frame its seat is written
 * in. A part set in a welled half's faceplate stands on the tented plate and takes the half's tent (`FaceplateKeys.handTent`,
 * the tent every key of the half carries, turned as a key's frame reads it: about x, then y), so its Board is the
 * Board a key of the half has; a standing part and any other, the identity (its Board is its half's own axes). Read
 * no key: the tent is the half's.
 */
export function partBoardTurnOf(k: KeyboardState, part: SelectedPart, seats: PartSeatsByBoard = k.partSeatsByBoard): THREE.Quaternion {
  const instance = k.parts.find((p) => p.id === part.id);
  const tent = instance && !standsOnSurface(instance) && faceplatePartNow(k, part, seats) ? faceplateKeysNow(part.side)?.handTent : null;
  if (!tent) return new THREE.Quaternion();
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), tent.aboutXRad)
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), tent.aboutYRad));
}

/**
 * `part` as a member of the one selection reads its frames (`SelectionMemberFrame`, `frameQuaternionOf`): its own axes
 * as it stands (`currentPartTurn`), its half's rotation, and its Board turn (`partBoardTurnOf`: on a welled half's
 * faceplate the key's it rides, else the identity, its Board its half's own axes). `null` where it has no seat yet.
 */
export function partMemberFrameOf(k: KeyboardState, part: SelectedPart): SelectionMemberFrame | null {
  const turn = currentPartTurn(k, part);
  if (!turn) return null;
  const half = halfTurnOf(part.side);
  const board = partBoardTurnOf(k, part);
  return {
    id: part.id, kind: 'part', side: part.side,
    rotation: [turn.x, turn.y, turn.z, turn.w], half: [half.x, half.y, half.z, half.w], poseTurn: [board.x, board.y, board.z, board.w],
  };
}

/**
 * THE SEAT POINT of `part` in its half's frame, the point every turn of it is about: set in the faceplate, its seat box's
 * point as posed there (`faceplatePivotOf`); on a wall, its attachment face's centre (`attachFaceOf`); on a PCB, its seat
 * in plan. `null` where it has no seat yet.
 */
function partPivotOf(k: KeyboardState, part: SelectedPart): THREE.Vector3 | null {
  const pcb = pcbPartSeatNow(k, part);
  if (pcb) return new THREE.Vector3(pcb.seat.x, pcb.seat.y, 0);
  const inPlate = faceplatePartNow(k, part);
  if (inPlate) return faceplatePivotOf(inPlate.option, inPlate.seat, inPlate.frame);
  const seat = currentPartSeat(k, part);
  const built = partBuiltNow(part);
  const option = partOptionNow(k, part.id);
  const box = option ? seatBoxOf(option) : null;
  return seat && built && box && !('missing' in box) ? attachFaceOf(seat, box, built.datumZ).centre : null;
}

/** `side`'s half placed in the scene as the canvas shows it (its transform); the identity while no canvas is mounted. */
function halfMatrixOf(side: 'left' | 'right'): THREE.Matrix4 {
  const shown = readShownKeyPoses();
  if (!shown) return new THREE.Matrix4();
  const t = side === 'right' ? shown.rightTransform : shown.leftTransform;
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...t.position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...t.rotation, 'XYZ')),
    new THREE.Vector3(...t.scale),
  );
}

/** A point of `side`'s half frame in the scene (the canvas's placing of the half). */
export const halfPointInScene = (point: THREE.Vector3, side: 'left' | 'right'): THREE.Vector3 =>
  point.clone().applyMatrix4(halfMatrixOf(side));

/** `part`'s seat point (`partPivotOf`) in the scene: where a group turn places it among the other members. */
export function partScenePointOf(k: KeyboardState, part: SelectedPart): THREE.Vector3 | null {
  const pivot = partPivotOf(k, part);
  return pivot ? halfPointInScene(pivot, part.side) : null;
}

/** The seat `seats` hold for `part` where it is a seat on its wall (`isOnWallSeat`: snapped, or turned there); else `null`. */
export function partOnWallNow(k: KeyboardState, part: SelectedPart, seats: PartSeatsByBoard = k.partSeatsByBoard): LykillPartWallSeat | null {
  const asked = askedSeatOf(k, part, seats);
  return asked && isWallSeat(asked) && isOnWallSeat(asked, partOptionNow(k, part.id)?.mount?.wallFace ?? null) ? asked : null;
}

/** Whether `part` is held level (Zero to Board's hold, `LykillPartWallSeat.level`): its wall seat in `seats` says so. */
export function partLevelNow(k: KeyboardState, part: SelectedPart, seats: PartSeatsByBoard = k.partSeatsByBoard): boolean {
  const asked = askedSeatOf(k, part, seats);
  return !!asked && isWallSeat(asked) && asked.level === true;
}

/** The wall `part` stands on: its wall seat's in `seats`, else its landing's wall (its folder's landing wall where
 * it is posed at its landing point); `null` for a part stored as a pose. */
export function partWallNow(k: KeyboardState, part: SelectedPart, seats: PartSeatsByBoard = k.partSeatsByBoard): PartWall | null {
  const asked = askedSeatOf(k, part, seats);
  if (asked) return isWallSeat(asked) ? asked.wall : null;
  return partBuiltNow(part)?.landed?.wall ?? partOptionNow(k, part.id)?.landing ?? null;
}

/**
 * Whether the wall seat `read` (a pose read against its nearest wall, `readWallSeat`) is where the part IS, on its wall:
 * its end's point at the part's own distance or past it (`isOnWallRead`), and the seat resolves back, on the walls as
 * built, to a seat point within `READ_BACK_MM` of the pose. A
 * part short of its wall stands off it, and a wall seat for it would stand it where the case's next build moves its
 * wall to, not where it was put.
 */
function wallSeatHolds(
  read: LykillPartWallSeat, face: WallFace, pose: LykillPartPlanSeat, region: WallRegion, box: SeatBoxMm, hand: MountHand,
): boolean {
  if (!isOnWallRead(read, face)) return false;
  const back = resolveWallSeat(region, read, box, hand);
  if (!back) return false;
  const pointOf = (p: LykillPartPlanSeat): THREE.Vector3 => new THREE.Vector3(...box.pointMm).applyMatrix4(mountPoseOf(p, box, 0));
  return pointOf(back).distanceTo(pointOf(pose)) <= READ_BACK_MM;
}

/**
 * A pose of `part` as the project stores it, on the region and the walls its engine last built: read against `wall`
 * where it is named (a part turned where it stands keeps its wall), else against the wall nearest its end's point
 * (`readWallSeat`) where the part stands ON that wall (`wallSeatHolds`); a `level` part's wall seat carries the hold. A
 * read at the part's own distance is a seat on its wall, whose tilt is relative to its square: its pitch and roll are
 * read off that square (`tiltOffSquare`), never the pose's own against the board, which would count the wall's lean
 * twice. The pose itself, a PLAN seat, where it stands off its wall (a part dropped off its wall stays where it was
 * dropped), where the square of a seat on its wall cannot be read, or before an engine built the half. The Alt drop's
 * first read, before its snap (`partSnapSeat`), and Zero to Board's on a free part.
 */
export function partSeatToStore(k: KeyboardState, part: SelectedPart, pose: LykillPartPlanSeat, wall: PartWall | null, level: boolean): LykillPartSeat {
  const built = partBuiltNow(part);
  const option = partOptionNow(k, part.id);
  const face = option?.mount?.wallFace ?? null;
  const box = option ? seatBoxOf(option) : null;
  if (!built?.region || !box || 'missing' in box) return pose;
  const hand = handNow(part.side);
  const walls = partWallsNow(part.side);
  const read = face ? readWallSeat(built.region, pose, box, hand, wall) : null;
  if (!read || !face || !wallSeatHolds(read, face, pose, built.region, box, hand)) return pose;
  const seat: LykillPartWallSeat = { ...read, ...(level ? { level: true as const } : {}) };
  if (!isOnWallSeat(seat, face)) return seat;
  const square = walls ? onWallPose(built.region, wallTrisOf(walls), { ...seat, turnDeg: 0, pitchDeg: 0, rollDeg: 0 }, box, built.datumZ, face, hand) : null;
  return square ? tiltOffSquare(seat, square, pose) : pose;
}

/**
 * SNAP TO SURFACE on `part` (and the Alt drop's snap): THE SNAPPED SEAT, flush every time: its gap the part's own
 * distance, square to its wall (leaning with it at resolve), its ROLL (its turn about the axis through its face) kept,
 * no push out, no level hold, no other tilt. IT SNAPS TO THE WALL THE PART FACES, read where it is drawn
 * (`facedWallOf`: a part at its own wall turned more than half a right angle off it, or a part moved off its wall,
 * faces the wall its axis meets ahead of it; a part never drawn, from its landing, `partLandingSeat`), whichever wall
 * its seat names. A part facing another wall than
 * its own is snapped onto that wall, square, where its axis meets it (`snappedFacingSeat`), and `null` where that wall
 * does not hold it: the snap never falls back onto the wall the part turned away from. A part facing its own wall (or
 * facing none it can read): a seat on its wall keeps its place along it
 * and its height where that seat stands on the walls as built; any other part (a free one, a refused seat held where it
 * was drawn, a seat on its wall the walls as built do not hold) is snapped where it is drawn (`snappedWallSeat`), on
 * its own wall, else the nearest. All of it runs once, at the click. The seat is made only where it resolves and squares
 * on the walls as built, so the snap is never refused on its release. `null` before its engine built it, for a part
 * with no face, one standing on end, or one no wall holds.
 */
export function partSnapSeat(k: KeyboardState, part: SelectedPart): LykillPartWallSeat | null {
  const built = partBuiltNow(part);
  const option = partOptionNow(k, part.id);
  const face = option?.mount?.wallFace;
  const box = option ? seatBoxOf(option) : null;
  const walls = partWallsNow(part.side);
  if (!built?.region || !face || !box || 'missing' in box || !walls) return null;
  const hand = handNow(part.side);
  const tris = wallTrisOf(walls);
  // A part never drawn (its seat refused before any build drew it) snaps from its landing, searched once here.
  const from = currentPartSeat(k, part) ?? partLandingSeat(k, part);
  const own = partWallNow(k, part);
  const faced = from ? facedWallOf(built.region, from, box, built.datumZ, hand, own) : null;
  if (from && faced) return snappedFacingSeat(built.region, tris, from, faced, box, built.datumZ, face, hand);
  const onWall = partOnWallNow(k, part);
  if (onWall) {
    const seat: LykillPartWallSeat = {
      wall: onWall.wall, alongMm: onWall.alongMm, gapMm: -face.intoMm, turnDeg: 0, heightMm: onWall.heightMm, ...tiltFields(undefined, onWall.rollDeg),
      ...anchorFieldOf(onWall),
    };
    if (onWallPose(built.region, tris, seat, box, built.datumZ, face, hand)) return seat;
  }
  if (!from) return null;
  return snappedWallSeat(built.region, tris, from, box, built.datumZ, face, hand, own)
    ?? (own ? snappedWallSeat(built.region, tris, from, box, built.datumZ, face, hand, null) : null);
}

/** A bored part as it stands now (`faceplatePartNow`), its face frame's pose in its half and the surface it faces
 * (`facedSurfaceOf`); `null` for any other part, and before its engine resolved it. */
export function boredPartNow(k: KeyboardState, part: SelectedPart, seats: PartSeatsByBoard = k.partSeatsByBoard): (FaceplatePartNow & { pose: THREE.Matrix4; surface: HoleSurface }) | null {
  const instance = k.parts.find((p) => p.id === part.id);
  const inPlate = instance && isBoredPart(instance) ? faceplatePartNow(k, part, seats) : null;
  if (!inPlate) return null;
  const pose = faceplateBandPoseOf(inPlate.seat, inPlate.frame);
  return { ...inPlate, pose, surface: facedSurfaceOf(new THREE.Vector3().setFromMatrixColumn(pose, 2), frameNormalOf(inPlate.frame)) };
}

/**
 * SNAP TO SURFACE on a BORED part (`mountToWall.faceplate.ts`, A BORED PART): its face laid flush on the surface it
 * faces, read where it is drawn, at its dot on that surface as its half last built it (`boreFlushPose`), its turn about
 * its own axis kept, written in the frame it is read in. A STANDING part (`mountToWall.faceplateBase.ts`) is stood
 * on the base whatever it faces: its base flat on the base's inner face under its dot, face down. `null` for any other
 * part, before its engine resolved it, and where its half has not built the surface it faces (a standing part's, the
 * base).
 */
export function boredSnapSeat(k: KeyboardState, part: SelectedPart): LykillPartPlanSeat | null {
  const bored = boredPartNow(k, part);
  if (!bored) return null;
  const stands = standingNow(k, part);
  const flush = boreFlushPose(bored.pose, stands ? 'base' : bored.surface, useHoleFrames.getState()[part.side], frameNormalOf(bored.frame), stands);
  return flush ? faceplateSeatOfPose(flush, bored.frame) : null;
}

/** Whether `part` is an instance of `k` that stands on its surface (`standsOnSurface`). */
const standingNow = (k: KeyboardState, part: SelectedPart): boolean => {
  const instance = k.parts.find((p) => p.id === part.id);
  return !!instance && standsOnSurface(instance);
};

/**
 * Why `partSnapSeat` (or `boredSnapSeat`) answered `null` for `part`, in the words of the collisions bar's line (after
 * the part's name): a bored part's half has not built the surface it faces; its box cannot be made (the figure the file
 * lacks), it has no face to set on a wall, its half's walls are not built yet, else no wall holds it where it faces.
 */
export function partSnapRefusalOf(k: KeyboardState, part: SelectedPart): string {
  const bored = boredPartNow(k, part);
  if (bored && standingNow(k, part)) return 'its half has not built the base it stands on yet, so there is nothing to stand it on';
  if (bored?.surface === 'plate' && useHoleFrames.getState()[part.side].plate) {
    return 'no top of the plate stands under its dot (it is over a key\'s socket, or off the plate), so there is nothing to lay it on';
  }
  if (bored) return `its half has not built the ${bored.surface} its face faces yet, so there is nothing to lay it on`;
  const option = partOptionNow(k, part.id);
  if (!option?.mount?.wallFace) return 'it has no face to set on a wall';
  const box = seatBoxOf(option);
  if ('missing' in box) return `its box cannot be made: ${box.missing}`;
  if (!partBuiltNow(part)?.region || !partWallsNow(part.side)) return 'its half\'s walls are not built yet, so no wall can be read';
  return 'no wall holds it where it faces';
}

/** Whether the project moves `part` off the board file's seat (the file's, or with none the landing point). */
export function partSeatOffFile(k: KeyboardState, part: SelectedPart): boolean {
  const board = useBoardStore.getState().activeBoard;
  const hand = handNow(part.side);
  const engine = shownSeatEngine(k);
  const now = seatForHalf(partSeatsNow(part.id, board, k.partSeatsByBoard, engine), hand, oneBodyNow());
  const filed = seatForHalf(partSeatsNow(part.id, board, {}, engine), hand, oneBodyNow());
  return now === null || filed === null ? now !== filed : !sameSeat(now, filed);
}

/** The landing searched for each build of a part (`partLandingSeat`), with the walls and the other parts' footprints it was
 * searched on. */
const landings = new WeakMap<MountToWallReport, { walls: WallsMesh; takenKey: string; seat: LykillPartPlanSeat | null }>();

/**
 * THE LANDING of `part`: the pose it stands at with no seat, the reference its offset is read from where the board file
 * holds none. On a wall with no seat in the stores, the pose its engine built (the engine's landing, never searched for
 * again); with a seat in the project, the engine's landing on the region and the walls its half last built, clear of
 * the other parts as they stand there, searched once per build (`landings`) and never per render. On a PCB, its
 * seat on the PCB with no project seat (its record's). Set in the faceplate, its engine's pose while it stands at its
 * landing; once moved, `null` (the faceplate's landing reads the half's key sockets, which only its engine holds).
 * `null` before its engine built it, or where nothing holds it (the part card then shows n/a for its Board and Offset rows).
 */
export function partLandingSeat(k: KeyboardState, part: SelectedPart): LykillPartPlanSeat | null {
  const category = partCategoryOf(k, part);
  if (category === 'pcb') return pcbPartSeatNow(k, part, {})?.seat ?? null;
  const geometry = useGeometryStore.getState();
  if (category === 'faceplate') {
    const report = geometry[part.side === 'right' ? 'faceplatePartsRight' : 'faceplatePartsLeft'][part.id];
    return report?.landed ? report.seat : null;
  }
  const built = partBuiltNow(part);
  const instance = k.parts.find((p) => p.id === part.id);
  const option = instance ? partOptionOf(instance) : null;
  const box = option ? seatBoxOf(option) : null;
  if (!built || !instance || !option || !box || 'missing' in box) return null;
  if (askedSeatOf(k, part, k.partSeatsByBoard) === null) return built.seat;
  const walls = partWallsNow(part.side);
  if (!built.region || !walls) return null;
  const taken = othersTakenNow(k, part);
  const takenKey = JSON.stringify(taken);
  const known = landings.get(built);
  if (known && known.walls === walls && known.takenKey === takenKey) return known.seat;
  const input = {
    kind: instance.kind, label: option.label, landing: option.landing ?? null, seat: null, face: option.mount?.wallFace ?? null,
    box, band: option.mount ? seatedBandOf(option.mount) : null, hand: handNow(part.side), leaveUnposed: true, wallFit: fitWallOf(declaredWallFitOf(option), fitOfEngine(instance.fit, handNow(part.side), shownSeatEngine(k))),
  };
  const seat = seatOnWalls(input, built.region, wallTrisOf(walls), built.datumZ, built.seatFloorZ, taken).seat;
  landings.set(built, { walls, takenKey, seat });
  return seat;
}

/** The plan footprints of the other parts on `part`'s half as its engine last built them (`seatedFootprintOf`): what
 * a landing, and Auto Attach's slide (`mountToWall.attach.ts`), keep clear of. */
export function othersTakenNow(k: KeyboardState, part: SelectedPart): { x: number; y: number }[][] {
  const others = Object.values(useGeometryStore.getState()[part.side === 'right' ? 'wallMountsRight' : 'wallMountsLeft']);
  return others.flatMap((r) => {
    const o = r.id !== part.id && r.seat ? partOptionNow(k, r.id) : null;
    const seated = o ? seatBoxOf(o) : null;
    return seated && !('missing' in seated) && r.seat ? [seatedFootprintOf(seated, r.seat)] : [];
  });
}

/** The room Add leaves between a copy and the part beside it when it steps aside, mm. */
const ADD_STEP_GAP_MM = 2;

/**
 * THE SEAT ADD STEPS ASIDE FROM: where `part` stands at its landing, as the seat a step is measured from. A part in the
 * faceplate, the plan seat of its landing; a part on a wall, the wall seat of its landing, else (posed at its
 * landing point for want of a free place) the snapped wall seat of the pose it stands in (`partSnapSeat`). `null` for a
 * part on a PCB, and before its engine built it.
 */
export function partStepBase(k: KeyboardState, part: SelectedPart): LykillPartSeat | null {
  const category = partCategoryOf(k, part);
  if (category === 'pcb') return null;
  if (category === 'faceplate') return faceplatePartNow(k, part)?.seat ?? null;
  return partBuiltNow(part)?.landed ?? partSnapSeat(k, part);
}

/**
 * THE SEAT of the `n`th place Add tries beside `base` (`partStepBase`), n from 1: its own width plus a small gap from
 * it, to the right (n odd: along the half's x in the faceplate, the base read on the half's anchor, further along the
 * wall), then to the left, then two widths out each side, and so on. `null` for n under 1, for
 * a part whose option is not listed or has no seat box, and for a part in the faceplate its engine has not resolved.
 */
export function partStepSeat(k: KeyboardState, part: SelectedPart, base: LykillPartSeat, n: number): LykillPartSeat | null {
  const option = partOptionNow(k, part.id);
  if (!option || n < 1) return null;
  const rect = takesFaceplate(option) ? faceplateBandRectOf(option.mount) : null;
  const box = seatBoxOf(option);
  if ('missing' in box) return null;
  const widthMm = isWallSeat(base) || !rect ? box.max[0] - box.min[0] : rect.maxXMm - rect.minXMm;
  const stepMm = (n % 2 === 1 ? 1 : -1) * Math.ceil(n / 2) * (widthMm + ADD_STEP_GAP_MM);
  if (isWallSeat(base)) return { ...base, alongMm: base.alongMm + stepMm };
  if (!rect) return { ...base, x: base.x + stepMm };
  const inPlate = faceplatePartNow(k, part);
  if (!inPlate) return null;
  return faceplateMoved(base, inPlate.frame, new THREE.Vector3(), new THREE.Vector3(stepMm, 0, 0), new THREE.Quaternion());
}
