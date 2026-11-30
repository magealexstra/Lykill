/**
 * mountToWall.move.ts -- THE PART CONSTRAINTS: what one move of a part leaves its seat at, by its category
 * (`partCategoryOf`). A part is a member of the one selection and moves by the keys' path: the store's one writer
 * (`groupMoveWrites`) composes the step in the member's frames and hands its part arm a shift and a turn in the part's
 * half frame, the turn about the part's seat point (`partPivotOf`); `partStepSeat` answers with the seat to store.
 *
 * ON A WALL (the MCU, the TRRS, any part a folder seats on a wall): A PLAIN MOVE NEVER SNAPS, AND IT IS RIGID. The pose
 * the part's seat stands at (the seat's own pose, never the drawn one moved in to its sleeve's stop, so no move creeps
 * by the stop) is carried by the shift and turned by the turn about its seat point (`draggedPose`), and that pose is read
 * back as the seat to store, in the seat's own terms (its place measured from the half's anchor), so the part is drawn
 * exactly where the move puts it, in whichever frame the move was read, turned or not, near its wall or far from it, and
 * stays with the gizmo; the seat keeps following its wall when the case changes. A drag's every sample is its total
 * from the press, a nudge's one step from where the last left it. THE FLOOR HOLDS IT: where the moved pose would bring
 * the part's box under the baseplate's top (the floor datum), or under where its box already stood if that is lower,
 * the pose is raised to it, so a drag slides the part along the floor and never takes it through; a step it raised names the hold in the bar (`floorHeldLineOf`, `publishPartHold`).
 *
 * A SEAT ON ITS WALL (`isOnWallSeat`: snapped, or turned there; a part at its landing moves from the wall seat its
 * landing gave it) IS READ BACK ON A WALL (`seatOnWallAt`). Its seat point stands at its square's seat point pushed
 * level along the square's push direction by its `proudMm`, whatever its tilt (`wallSquareOf`, `mountToWall.snap/`),
 * so its place along the wall and its height are solved on the walls as built until its square stands level with the
 * moved seat point and square under it (`footOnWall`); its push is how far the point stands off that square, and its
 * tilt the moved pose's turn off it (`tiltOffSquare`). It is read on its own wall while that wall holds it; where it
 * does not (a part moved off its wall past the end of that wall's run: one far in from the back wall carried toward a
 * side wall has no place on the back wall square under it), on the other wall that holds it with the least push, so a
 * part dragged up to another wall meets it. A FREE WALL SEAT is read back against its own wall (`readWallSeat`), else
 * against the nearest. A pose no wall reads back (a part moved out past every wall) is stored as the pose, a plan seat.
 * A PLAN SEAT (a part dropped off its wall) is the pose moved and turned, a plan seat still. Only Snap to Surface and
 * the Alt drop snap (`partSnapSeat`): it seats a part on the wall it faces.
 *
 * ZERO on a wall part: to Board it is laid level about its seat point (pitch and roll 0, the yaw kept): a part on its
 * wall is stored squared level (`LykillPartWallSeat.level`, so a rebuild round it stands it level too), and THE HOLD
 * RIDES EVERY TRANSLATE (a slide, a height, a push out: the seat is written with the hold and no tilt, so the part
 * stays level where the user puts it, as the schema says); A TURN THE USER GIVES IT (a pitch or a roll by the gizmo) is
 * the end of the hold, and the seat is written as moved, tilt and all, as is Snap to Surface's (a hold let go at every
 * move would tip the part back flush to its leaning wall at the first slide). To World its up goes
 * onto the desk's by the writer's level turn. Only the Zero to Board step itself levels a part (`levelledSeat`); a free
 * part is stored as `partSeatToStore` reads its levelled pose.
 *
 * ON A PCB (`mountToWall.pcbSeat.ts`): a shift carries its seat in plan, a turn turns it about its seat point by the
 * turn's twist about the vertical (`planeMoved`); it never leaves the PCB (no height, no tilt, no wall), so a Zero
 * leaves it as it is.
 *
 * ON ITS BAY (a PCB board's controller): the file's bay places it, so it takes no move and no turn, a Zero included.
 *
 * SET IN THE FACEPLATE (`mountToWall.faceplate.ts`): free, six degrees, as a key: the shift carries it and the turn
 * turns it about its seat point, and nothing else changes. THE STEP IS RIGID (`faceplateMoved`): the pose the seat draws
 * in the half's anchor's frame (`faceplatePartNow`, the seat the move STARTS from) is
 * carried by the shift and turn, and read back in the same frame in the new form, so the part is drawn where the step
 * puts it, never somewhere else, and a reload of the saved seat shows the same pose. A step
 * that would bring its body against another body, or where the plate would name it, is stopped at the last clear place
 * along its own path before it reaches this writer (the gizmo's drag by its stop, every other move by the step holder,
 * `selectionActions.hold.ts`); there is no floor at its key's face. Nothing of the write is read back into the move: the base seat is the move's start,
 * so a drag's every sample is the same function of the pointer, whatever the last one wrote.
 *
 * A BORED PART (a heat insert, `mountToWall.faceplate.ts`) MOVES ALONG THE SURFACE IT FACES (`boredStepSeat`): the
 * shift's part along that surface's normal is taken out, and on a wall the part is laid back on the wall's outer face at
 * its new place; a turn is rigid, so a part turned to face another surface faces it, and Snap to Surface lays it there
 * (`boredSnapSeat`). Zero to Board levels it as it levels any part in the faceplate. A STANDING part
 * (`mountToWall.faceplateBase.ts`) on the base moves along the base the same way, and Zero to Board stands it upright on
 * it (its own up is its top, `currentPartTurn`). THE WALL HOLDS IT (`mountToWall.wallHold.ts`): it mounts in no wall, so
 * a move that would carry its body past the walls' inner face is pushed back in, level, to that face, and slides along
 * the wall; the bar names the hold. A part that mounts in or through a wall (every other category, and a part set in
 * the faceplate) passes into the wall as the move takes it.
 *
 * Every constraint reads the part's seat from the seats map it is handed (a move's base: the store's now, or a drag's
 * start), so a move starts where the move began.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { LykillPartPlanSeat, LykillPartSeat, LykillPartWallSeat } from '@/types/lykillBoard';
import type { ZeroTarget } from '@/types/keyboardTypes.selectionSet';
import type { SelectedPart } from '@/types/keyboardTypes.partSeat';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import type { WallFace } from '@/data/wallParts';
import { PART_WALLS, type PartWall } from '@/data/peripheralCatalog.part';
import { isWallSeat, movedSeat, proudFields } from './mountToWall.seat';
import { faceplateBandPoseOf, faceplateMoved, faceplatePivotOf, faceplateSeatOfPose } from './mountToWall.faceplate';
import {
  askedSeatOf, boredPartNow, currentPartSeat, faceplatePartNow, handNow, partBuiltNow, partCategoryOf, partOnWallNow, partOptionNow,
  partSeatToStore, partWallNow, partWallsNow, pcbPartSeatNow, type PartSeatsByBoard,
} from './mountToWall.standing';
import { frameNormalOf } from './mountToWall.faceplatePlan';
import { useHoleFrames, wallPlaceOf } from '../holes/holes.frames';
import { attachFaceOf, isOnWallSeat, levelledSeat, onWallPose, tiltOffSquare, wallSquareOf, wallTrisOf } from './mountToWall.snap';
import type { WallTris } from './mountToWall.rays';
import { readWallSeat, regionAnchorField, regionAnchorOf, resolveWallSeat, shiftOnWall } from './mountToWall.wallSeat';
import { anchorFieldOf, anchorPointOf } from './mountToWall.anchor';
import { placedBodyOf, seatBoxOf } from './mountToWall.box';
import type { MountHand, SeatBoxMm, WallRegion } from './mountToWall.types';
import type { PartInstance } from '@/types/keyboardTypes.partSeat';
import { partNameOf, partOnHalf, standsOnSurface } from '@/data/wallPartKinds';
import { floorHeldLineOf, heldAtWalls, wallHeldLineOf } from './mountToWall.wallHold';
import { publishPartHold } from '../SelectionGizmo/SelectionGizmo.stopLines';
import { readClearanceMm } from '../validation/clearanceReading';

// ---- the wall constraint

/** What a move of a part on a wall reads: its box, its face, the region inside the walls its engine last built, its
 * floor datum, its hand and the wall seat its landing gave it (with no seat of its own). */
interface PartMoveContext {
  box: SeatBoxMm;
  face: WallFace | null;
  region: WallRegion | null;
  /** The bare walls the engine last seated its parts on; `null` before it has. */
  tris: WallTris | null;
  datumZ: number;
  hand: MountHand;
  landed: LykillPartWallSeat | null;
  /** How far the floor raised the pose of this step (`draggedPose`), mm; 0 when the move stood clear of it. Written
   * by the step, read by `wallStepSeat` for the bar's line. */
  floorHeldMm: number;
}

function contextOf(k: KeyboardState, part: SelectedPart): PartMoveContext | null {
  const built = partBuiltNow(part);
  const option = partOptionNow(k, part.id);
  const box = option ? seatBoxOf(option) : null;
  if (!built || !option || !box || 'missing' in box) return null;
  const walls = partWallsNow(part.side);
  return {
    box, face: option.mount?.wallFace ?? null, region: built.region, tris: walls ? wallTrisOf(walls) : null, datumZ: built.datumZ,
    hand: handNow(part.side), landed: built.landed, floorHeldMm: 0,
  };
}

const isIdentity = (q: THREE.Quaternion): boolean => Math.abs(q.w) >= 1 - 1e-12;

/** `pose` moved by `shift` and turned by `turn` about its seat point (the half's frame). */
function movedPose(ctx: PartMoveContext, pose: LykillPartPlanSeat, shift: THREE.Vector3, turn: THREE.Quaternion): LykillPartPlanSeat {
  const f = attachFaceOf(pose, ctx.box, ctx.datumZ);
  return movedSeat(pose, ctx.datumZ, f.centre, f.centre.clone().add(shift), turn);
}

/** The lowest point of the part's box on `pose`, in the half's frame (the floor's hold, `draggedPose`). */
const lowestOf = (ctx: PartMoveContext, pose: LykillPartPlanSeat): number => placedBodyOf(ctx.box, ctx.box, pose, ctx.datumZ, false).zMin;

/** THE RIGID MOVE (see the header): `start` (the pose the part's seat stands at) moved by `shift` and turned by `turn`
 * about its seat point, raised where its box would stand under the floor datum, or under where it stood if lower. */
function draggedPose(ctx: PartMoveContext, start: LykillPartPlanSeat, shift: THREE.Vector3, turn: THREE.Quaternion): LykillPartPlanSeat {
  const moved = movedPose(ctx, start, shift, turn);
  const underMm = Math.min(ctx.datumZ, lowestOf(ctx, start)) - lowestOf(ctx, moved);
  ctx.floorHeldMm = Math.max(0, underMm);
  return underMm > 0 ? { ...moved, z: moved.z + underMm } : moved;
}

/** A seat on its wall's place and height are solved this many times at most (`footOnWall`). */
const FOOT_READS = 12;
/** A square whose seat point stands this near level with the moved seat point and square under it holds it, mm (a
 * micron). */
const FOOT_TOL_MM = 1e-3;

/** The square a SEAT ON ITS WALL stands on (`wallSquareOf`), on what the move reads; `null` where it does not read. */
const squareNow = (ctx: PartMoveContext, seat: LykillPartWallSeat) =>
  (ctx.region && ctx.tris && ctx.face ? wallSquareOf(ctx.region, ctx.tris, seat, ctx.box, ctx.datumZ, ctx.face, ctx.hand) : null);

/** `seat` with its push set to `proudMm` (none at flush). */
function withProud(seat: LykillPartWallSeat, proudMm: number): LykillPartWallSeat {
  const out: LykillPartWallSeat = { ...seat };
  delete out.proudMm;
  return { ...out, ...proudFields(proudMm) };
}

/**
 * THE FOOT of `point` on `seat`'s wall (see the header): `seat` (no tilt, no push) with its place along its wall and its
 * height solved on the walls as built until its square's seat point stands level with `point` and square under it, its
 * push then how far `point` stands off the square along its level push direction; with that square. Each read moves the
 * place by the point's offset across the square (the wall's run carries the square along it) and the height by its
 * offset up (a leaning wall carries the square in or out as it rises). `null` where the wall does not hold a place
 * square under `point` (its run ends short of it, or the reads do not settle: a place on a round whose squares turn
 * away from a point far in from it).
 */
function footOnWall(ctx: PartMoveContext, seat: LykillPartWallSeat, point: THREE.Vector3): { seat: LykillPartWallSeat; square: NonNullable<ReturnType<typeof squareNow>> } | null {
  let at = seat;
  for (let read = 0; read < FOOT_READS; read++) {
    const square = squareNow(ctx, at);
    if (!square) return null;
    const off = point.clone().sub(square.centre);
    const across = new THREE.Vector3(-square.out.y, square.out.x, 0);
    const sideMm = off.dot(across);
    if (Math.abs(sideMm) < FOOT_TOL_MM && Math.abs(off.z) < FOOT_TOL_MM) return { seat: withProud(at, off.dot(square.out)), square };
    at = { ...at, alongMm: at.alongMm + shiftOnWall(at.wall, ctx.hand, across.x * sideMm, across.y * sideMm).alongMm, heightMm: at.heightMm + off.z };
  }
  return null;
}

/** Where a read of `point` on another wall starts (`seatOnWallAt`): the place on `wall` at the point's own frame x (a
 * place is measured from the half's anchor along the wall's frame x, `mountToWall.wallSeat/`), inside the case or out
 * past the wall alike; the reads then carry it to the place square under the point. */
function placeUnder(ctx: PartMoveContext, region: WallRegion, wall: PartWall, point: THREE.Vector3): LykillPartWallSeat {
  const [ax, ay] = anchorPointOf(regionAnchorOf(region));
  return { wall, alongMm: shiftOnWall(wall, ctx.hand, point.x - ax, point.y - ay).alongMm, gapMm: 0, turnDeg: 0, heightMm: 0, ...regionAnchorField(region) };
}

/**
 * A SEAT ON ITS WALL standing the part on `target` (see the header): its foot on `seat`'s own wall where that wall holds
 * it, else on the other wall that holds it with the least push, its tilt the turn that stands its square on `target`.
 * `level`: the seat's squares are held level (Zero to Board's hold, kept through a translate). `upMm`: how far the
 * target's seat point stands over the seat's, the height a read starts from. `null` where no wall holds it.
 */
function seatOnWallAt(ctx: PartMoveContext, seat: LykillPartWallSeat, target: LykillPartPlanSeat, level: boolean, upMm: number): LykillPartWallSeat | null {
  const point = attachFaceOf(target, ctx.box, ctx.datumZ).centre;
  const bare = (from: LykillPartWallSeat): LykillPartWallSeat => ({
    wall: from.wall, alongMm: from.alongMm, gapMm: seat.gapMm, turnDeg: 0, heightMm: seat.heightMm + upMm,
    ...(level ? { level: true as const } : {}), ...anchorFieldOf(from),
  });
  let foot = footOnWall(ctx, bare(seat), point);
  const region = ctx.region;
  if (!foot && region) {
    for (const wall of PART_WALLS) {
      const guess = wall === seat.wall ? null : placeUnder(ctx, region, wall, point);
      const there = guess ? footOnWall(ctx, bare(guess), point) : null;
      if (there && (!foot || Math.abs(there.seat.proudMm ?? 0) < Math.abs(foot.seat.proudMm ?? 0))) foot = there;
    }
  }
  return foot ? tiltOffSquare(foot.seat, foot.square.pose, target) : null;
}

/** A SEAT ON ITS WALL moved by `shift` and `turn` (see the header): its pose moved rigidly and read back on a wall, or
 * the moved pose itself where no wall reads it. `from`: the pose it is drawn at, where its own pose does not resolve. */
function draggedOnWall(ctx: PartMoveContext, seat: LykillPartWallSeat, from: LykillPartPlanSeat, shift: THREE.Vector3, turn: THREE.Quaternion): LykillPartSeat {
  const posed = ctx.region && ctx.tris && ctx.face ? onWallPose(ctx.region, ctx.tris, seat, ctx.box, ctx.datumZ, ctx.face, ctx.hand) : null;
  const start = posed ?? from;
  const target = draggedPose(ctx, start, shift, turn);
  const upMm = attachFaceOf(target, ctx.box, ctx.datumZ).centre.z - attachFaceOf(start, ctx.box, ctx.datumZ).centre.z;
  return seatOnWallAt(ctx, seat, target, seat.level === true && isIdentity(turn), upMm) ?? target;
}

/** A FREE WALL SEAT moved by `shift` and `turn` (see the header): its pose moved rigidly and read back against its own
 * wall, else the nearest, else the moved pose itself. `from`: the pose it is drawn at, where its own does not resolve. */
function draggedFree(ctx: PartMoveContext, seat: LykillPartWallSeat, from: LykillPartPlanSeat, shift: THREE.Vector3, turn: THREE.Quaternion): LykillPartSeat {
  const region = ctx.region;
  const target = draggedPose(ctx, (region ? resolveWallSeat(region, seat, ctx.box, ctx.hand) : null) ?? from, shift, turn);
  if (!region) return target;
  return readWallSeat(region, target, ctx.box, ctx.hand, seat.wall) ?? readWallSeat(region, target, ctx.box, ctx.hand) ?? target;
}

const UP = new THREE.Vector3(0, 0, 1);

/** `turn`'s twist about `axis` (`turn = swing * twist`). */
function twistAbout(turn: THREE.Quaternion, axis: THREE.Vector3): THREE.Quaternion {
  const along = turn.x * axis.x + turn.y * axis.y + turn.z * axis.z;
  const twist = new THREE.Quaternion(axis.x * along, axis.y * along, axis.z * along, turn.w);
  return twist.lengthSq() < 1e-12 ? twist.identity() : twist.normalize();
}

/** A PCB part's seat moved by `shift` and `turn` (the half's frame) about its seat point, in plan (see the header). */
function planeMoved(seat: LykillPartPlanSeat, shift: THREE.Vector3, turn: THREE.Quaternion): LykillPartPlanSeat {
  const yaw = new THREE.Euler().setFromQuaternion(twistAbout(turn, UP), 'ZXY').z;
  return { x: seat.x + shift.x, y: seat.y + shift.y, z: 0, yawDeg: seat.yawDeg + THREE.MathUtils.radToDeg(yaw) };
}

/** THE WALL CONSTRAINT (see the header): the seat to store after `shift` and `turn`, or a Zero to `zero`. */
function wallStepSeat(
  k: KeyboardState, part: SelectedPart, shift: THREE.Vector3, turn: THREE.Quaternion, zero: ZeroTarget | undefined, seats: PartSeatsByBoard,
): LykillPartSeat | null {
  const from = currentPartSeat(k, part, seats);
  if (!from) return null;
  const ctx = contextOf(k, part);
  if (zero === 'board') {
    // A seat on its wall keeps its place, its turn off the wall and its push out, its pitch and roll gone; a free part
    // is laid level where it stands. This step alone levels it: the hold is the seat's, and the next move lets it go.
    const onWall = partOnWallNow(k, part, seats);
    if (onWall) {
      return {
        wall: onWall.wall, alongMm: onWall.alongMm, gapMm: onWall.gapMm, turnDeg: onWall.turnDeg, heightMm: onWall.heightMm, level: true,
        ...proudFields(onWall.proudMm), ...anchorFieldOf(onWall),
      };
    }
    return ctx ? partSeatToStore(k, part, levelledSeat(from, ctx.box, ctx.datumZ), partWallNow(k, part, seats), true) : null;
  }
  if (!ctx) return null;
  // A part at its landing moves from the wall seat its landing gave it.
  const asked = askedSeatOf(k, part, seats) ?? ctx.landed;
  const stepped = !asked || !isWallSeat(asked) ? draggedPose(ctx, asked ?? from, shift, turn) : wallSeatStepped(ctx, asked, from, shift, turn);
  // The floor's hold names itself in the bar (`publishPartHold`); a step the floor did not raise takes its line away.
  const instance = k.parts.find((p) => p.id === part.id);
  const name = instance ? partNameOf(instance, k.parts.filter((p) => partOnHalf(p, handNow(part.side)))) : part.id;
  publishPartHold(part.id, part.side, readClearanceMm(ctx.floorHeldMm) > 0 ? floorHeldLineOf(name, part.side, ctx.floorHeldMm) : null);
  return stepped;
}

/** A seat on a wall moved by `shift` and `turn` (see `wallStepSeat`). */
function wallSeatStepped(ctx: PartMoveContext, seat: LykillPartWallSeat, from: LykillPartPlanSeat, shift: THREE.Vector3, turn: THREE.Quaternion): LykillPartSeat {
  const moved = isOnWallSeat(seat, ctx.face) ? draggedOnWall(ctx, seat, from, shift, turn) : draggedFree(ctx, seat, from, shift, turn);
  // The level hold rides a translate (see the header); a turn the user gives the part is the end of it.
  return seat.level && isIdentity(turn) && isWallSeat(moved) ? levelHeld(moved) : moved;
}

/** `seat` held level (Zero to Board's hold): no pitch, no roll. */
function levelHeld(seat: LykillPartWallSeat): LykillPartWallSeat {
  const held: LykillPartWallSeat = { ...seat, level: true };
  delete held.pitchDeg;
  delete held.rollDeg;
  return held;
}

/**
 * THE PART ARM's constraint: the seat `part` is stored at after a move of `shift` (mm) and `turn`, both in its half's
 * frame, the turn about its seat point, by its category (see the header); `zero` names a Zero's target (a wall part
 * is laid level, once, by Board). `k` is the keyboard state the move writes from; `seats` is the move's base. `null`
 * when the part takes nothing: not seated yet, a PCB part's Zero, a free part's empty move.
 */
export function partStepSeat(
  k: KeyboardState, part: SelectedPart, shift: THREE.Vector3, turn: THREE.Quaternion, zero: ZeroTarget | undefined, seats: PartSeatsByBoard,
): LykillPartSeat | null {
  const category = partCategoryOf(k, part);
  if (category === 'bay' || (!zero && isIdentity(turn) && shift.lengthSq() === 0)) return null;
  if (category === 'wall') return wallStepSeat(k, part, shift, turn, zero, seats);
  if (isIdentity(turn) && shift.lengthSq() === 0) return null;
  if (category === 'pcb') {
    const pcb = pcbPartSeatNow(k, part, seats)?.seat;
    return pcb && !zero ? planeMoved(pcb, shift, turn) : null;
  }
  const bored = boredPartNow(k, part, seats);
  if (bored) return boredStepSeat(k, bored, part, shift, turn);
  const inPlate = faceplatePartNow(k, part, seats);
  if (!inPlate) return null;
  const { option, seat, frame } = inPlate;
  return faceplateMoved(seat, frame, faceplatePivotOf(option, seat, frame), shift, turn);
}

// ---- the bored constraint

/**
 * A BORED PART's step (see the header): the shift's part along the normal of the surface it faces taken out, so it moves
 * along that surface and keeps its standing off it; the rest as any part in the faceplate, rigid, the turn about its
 * seat point. On a wall the moved dot is then laid back on the wall's outer face as built at its new place, as far off
 * it as it stood and turned with the wall's normal there (`wallPlaceOf`), so it walks a bowed or cornered wall as a wall
 * part walks its wall. A wall its half has not built: the shift taken whole. A part STANDING on the base is held at the
 * walls' inner face (`standingStepSeat`).
 */
function boredStepSeat(
  k: KeyboardState, bored: NonNullable<ReturnType<typeof boredPartNow>>, part: SelectedPart, shift: THREE.Vector3, turn: THREE.Quaternion,
): LykillPartPlanSeat {
  const { option, seat, frame, pose, surface } = bored;
  const pivot = faceplatePivotOf(option, seat, frame);
  const instance = k.parts.find((p) => p.id === part.id);
  if (surface === 'base' && instance && standsOnSurface(instance)) return standingStepSeat(k, instance, bored, part, shift, turn);
  const wall = surface === 'wall' ? useHoleFrames.getState()[part.side].wall : null;
  const dotOf = (p: THREE.Matrix4): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(p);
  const placeAt = (dot: THREE.Vector3) => (wall ? wallPlaceOf(wall, { x: dot.x, y: dot.y, heightMm: dot.z - wall.floorZ }) : null);
  const from = dotOf(pose);
  const start = placeAt(from);
  const normal = surface === 'plate' ? frameNormalOf(frame) : surface === 'base' ? UP.clone()
    : start ? new THREE.Vector3(start.out.x, start.out.y, 0) : null;
  const along = normal ? shift.clone().addScaledVector(normal, -shift.dot(normal)) : shift;
  const moved = faceplateMoved(seat, frame, pivot, along, turn);
  if (!start) return moved;
  // Laid back on the wall at its new place, as far off its face as it stood, turned with the wall's normal there.
  const movedPose = faceplateBandPoseOf(moved, frame);
  const dot = dotOf(movedPose);
  const end = placeAt(dot);
  if (!end) return moved;
  const offMm = (from.x - start.at.x) * start.out.x + (from.y - start.at.y) * start.out.y;
  const yaw = Math.atan2(start.out.x * end.out.y - start.out.y * end.out.x, start.out.x * end.out.x + start.out.y * end.out.y);
  const to = new THREE.Vector3(end.at.x + end.out.x * offMm, end.at.y + end.out.y * offMm, dot.z);
  const laid = new THREE.Matrix4().makeTranslation(to.x, to.y, to.z)
    .multiply(new THREE.Matrix4().makeRotationZ(yaw))
    .multiply(new THREE.Matrix4().makeTranslation(-dot.x, -dot.y, -dot.z))
    .multiply(movedPose);
  return faceplateSeatOfPose(laid, frame);
}

/**
 * A STANDING PART's step on the base (see the header, THE WALL HOLDS IT): the shift's part along the vertical taken out,
 * rigid otherwise, then held at the walls' inner face (`heldAtWalls`): pushed back in level where its body would pass
 * it, the rest of the move kept. A hold names itself in the bar (`publishPartHold`), and a clear step takes its line
 * away.
 */
function standingStepSeat(
  k: KeyboardState, instance: PartInstance, bored: NonNullable<ReturnType<typeof boredPartNow>>, part: SelectedPart,
  shift: THREE.Vector3, turn: THREE.Quaternion,
): LykillPartPlanSeat {
  const { option, seat, frame } = bored;
  const pivot = faceplatePivotOf(option, seat, frame);
  const along = shift.clone().setZ(0);
  const held = heldAtWalls(option, frame, useHoleFrames.getState()[part.side], seat, (push) => faceplateMoved(seat, frame, pivot, along.clone().add(push), turn));
  const name = partNameOf(instance, k.parts.filter((p) => partOnHalf(p, handNow(part.side))));
  publishPartHold(part.id, part.side, readClearanceMm(held.heldMm) > 0 ? wallHeldLineOf(name, part.side, held.heldMm) : null);
  return held.seat;
}
