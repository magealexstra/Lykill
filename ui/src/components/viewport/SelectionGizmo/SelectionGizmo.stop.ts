/**
 * SelectionGizmo.stop -- a key's drag stops at contact. A key, cluster or group of keys dragged toward another body
 * stops at the last clear place along the drag's own path, and stays there while the pointer keeps pushing; it is
 * never moved along another axis. On a well the pose's push runs over the thumb cluster with the user's moves
 * (`pushThumbClusterAlong`) and holds it to its own test (the plate web and the plan keep-out beside the buffer), so a
 * cluster held at the buffer may be pushed on along the thumb's line; the stop is what holds a drag back.
 *
 * A PART IS NEVER HELD by the stop: its movers are keys alone, by construction (`Mover` is a key). A part, in a collision
 * or out of one, goes wherever the gizmo, the nudge or any other move puts it, as far as its own constraint lets it (the
 * floor under a part on a wall, `mountToWall.move.ts`; the walls round a part standing on the baseplate,
 * `mountToWall.wallHold.ts`); the bar names what it strikes, so a part
 * that strikes can always be moved off. A part the move carries is no static body either: the keys moving with it are
 * not stopped by its place before the move. A group of keys and parts keeps its shape: where its keys are held, the
 * whole group takes the fraction of the move its keys may.
 *
 * The bodies are the collisions bar's own (`pairwiseBodySolver.ts`): each key's keep-out box (`buildKeepOutBox`) at the
 * renderer's stack datum, and each part in the faceplate the move does not carry as its declared body box
 * (`faceplateBodiesOf`); a body that occupies room and is not built (a standing part's keep-out, `KeyBodyObb.caution`)
 * stops nothing, its strike the bar's caution. The test is the bar's: the SAT separation (`keepOutSeparationMm`)
 * against the bar's floor for the pair, the 0.50mm buffer between two keys and contact (`PART_KEY_CLEARANCE_MM`) where
 * a part is one of them, read to 0.1 mm as the bar reads it (`clearanceReadsShort`). A pair clear at the drag's start may not come under its floor; a pair already short of it may
 * not get any closer, so a key that starts in a collision can still be dragged out. Only the anchor half's bodies are
 * tested: the moving keys against every other key and part in the faceplate of that half.
 *
 * The drag is predicted, not read back: every write moves the members rigidly in the half frame, by the drag's
 * shift and its turn about the gizmo (one member about its own pivot, a cluster or group about their centre).
 *
 * ONE STOP FOR EVERY MOVE: the same test and the same march hold every other move of a key (the nudge card, the
 * hotkeys, a Zero, Match, Align, the dev API's drag: `selectionActions.hold.ts`, `holdSteps`), each moving key along
 * its own step, every member the same fraction of the way, so a move is held the same way whoever makes it.
 *
 * THE USER'S STEP: a held move never stands on the boundary. It is cut back to the last clear whole step of its own
 * travel, the least a user moves or turns a key: 0.1 mm of shift, 1 degree of turn. A key's travel is read in
 * whichever of the two takes it more steps, and the move's in the key that takes the most (`userStepsOf`), so a
 * shift alone lands on a whole 0.1 mm, a turn alone on a whole degree, and a group on its members' shared step. The
 * place the move holds is the last of those steps before the first one that would bring a pair under its floor, so
 * it stands clear of the floor by part of a step, and never past it.
 *
 * A stop shows its cause: the pairs the move is held against come back with the cut-back move as held lines
 * (`move_held`) of the collisions bar's own form (`KeycapCollisionResult`), which the view and the step holder publish
 * (`SelectionGizmo.stopLines.ts`), so the bodies light amber and the bar names why the move came up short. The held place
 * is clear, so a held line is never a collision.
 *
 * THE PLATE'S KEEP-OUT ON A WELLED HALF: a key also stops where the plate would start to name it and a part in the
 * faceplate as a pair, by the plate's own test (`mountToWall.faceplate.ts`, KEPT CLEAR: `keyGapRefused`): a moving
 * key's plate box, carried by the drag, against the plate box of every part the drag does not move, the part's key
 * clearance the pair's. All in plan: a key over or under a part stops there too. Two keys are not tested here: a key
 * on a key in plan is the bar's named collision. A pair the plate refuses at the drag's start may not get any closer.
 * A flat half has no such keep-out: its plate names a part on the keys' socket outlines, which the band plate boxes
 * are not, so a flat half's move is held at contact alone and the flat plate names its own collisions in the bar.
 *
 * A sample the direct drag refuses for its grazing ray has its own line (`grazingLineOf`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import { switchGeometrySpecOf } from '@/data/switchGeometry';
import type { PartInstance } from '@/types/keyboardTypes.partSeat';
import { isBoredPart, partOptionOf } from '@/data/wallPartKinds';
import {
  bandPlanOf, faceplateBandPoseOf, faceplateClearanceMm, faceplatePlateRectOf, keyGapRefused, takesFaceplate,
  type PlateBand,
} from '../mountToWall/mountToWall.faceplate';
import { faceplateKeysNow, handNow } from '../mountToWall/mountToWall.standing';
import { shownSeatEngine } from '@/stores/keyboardStore/keyboardStore.partSeat';
import type { SculptedEngineState } from '../sculpted/sculptedShell/sculptedShell.engine';
import type { KeyNode } from '@/types/keyboardTypes';
import {
  aabbsWithin, bodiesAabb, buildKeepOutBox, keepOutSeparationMm, resolveKeepOutSpec,
  type CollisionBody, type KeepOutSpec, type KeyBodyObb, type Vec3,
} from '../boardWellPose/boardWellPose.bodies';
import { keepOutSelectionOfKey } from '../boardWellPose/boardWellPose.keySelection';
import { CLEARANCE_SAFETY_BUFFER_MM, PART_KEY_CLEARANCE_MM, type KeycapCollisionResult } from '../validation/types';
import { clearanceReadsShort, readClearanceMm } from '../validation/clearanceReading';
import { isSculptedEngineHalf } from '../sculpted/sculptedShell/sculptedShell.halfEngine';
import { faceplateBodiesOf } from '../KeyboardCanvas/KeyboardCanvas.faceplateBodies';
import type { FaceplatePartReports } from '../mountToWall/mountToWall.types';
import { planGapMm } from '../mountToWall/mountToWall.faceplatePlan';

/** THE GRAZING LIMIT: a ray meeting the drag plane at less than this is refused for its sample, degrees. */
export const GRAZING_LIMIT_DEG = 10;

/** One drag's change in the half frame: millimetres, and radians of `end * start^-1` as XYZ Euler. */
export interface SelectionGizmoDelta {
  dx: number;
  dy: number;
  dz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
}

type P2 = { x: number; y: number };

/** The longest step (mm of travel at any member's far corner) the march takes before it searches the user's steps. */
const MARCH_STEP_MM = 1;
const MAX_MARCH_STEPS = 200;
/** THE USER'S STEP (see the header): the least shift and the least turn a user gives a part. */
const USER_SHIFT_STEP_MM = 0.1;
const USER_TURN_STEP_RAD = THREE.MathUtils.degToRad(1);
/** Rounding allowed when a fraction of the path is read as a count of the user's steps. */
const STEP_COUNT_ROUNDING = 1e-9;
/** A pair already short of its floor may come this much closer (rounding), no more. */
const WORSE_TOLERANCE_MM = 1e-4;
/** A key's reach from its centre to its keep-out box's far corner, a generous bound for the march's step. */
const KEY_REACH_MM = 25;

interface PlacedBody {
  body: CollisionBody;
  aabb: { min: Vec3; max: Vec3 };
  isKey: boolean;
  /** The name the bar lists the body by: a key's id, a part's body name. */
  id: string;
  /** What the bar's line calls it: a key's label (else its id), a part's body name. */
  label: string;
}

/** A part's plate box as THE PLATE'S KEEP-OUT reads it (see the header): its band when the drag began, and its key
 * clearance (`faceplateClearanceMm`). */
interface PartPlate {
  band: PlateBand;
  clearMm: number;
}

/** One moving key as it stood when the move began, by its id: its node, and its plate box where the engine built one. A
 * part is never one (see the header, A PART IS NEVER HELD). */
interface Mover {
  id: string;
  key: KeyNode;
  plate: PlateBand | null;
}

/** Where one moving member stands a fraction of the way along a move: turned by `q` about `pivot`, then shifted by `d`,
 * all in the half frame. */
interface MoverPose {
  q: THREE.Quaternion;
  d: THREE.Vector3;
  pivot: THREE.Vector3;
}

/** A move as the march reads it: moving member `i`'s pose a fraction `t` of the way along its own path. */
type MovePath = (i: number, t: number) => MoverPose;

/** One moving member's whole step in the half frame (`holdSteps`): its turn about `pivot`, then its shift. Every
 * member takes the same fraction of its own step, so a group keeps its shape and a member alone keeps its line. */
export interface MoverStep {
  pivot: THREE.Vector3;
  shift: THREE.Vector3;
  turn: THREE.Quaternion;
}

/** One part's plate box a moving key's keeps clear of in plan (see the header, THE PLATE'S KEEP-OUT), with the part's key
 * clearance; named as the bar names it. */
interface PlanBody {
  id: string;
  label: string;
  plan: P2[];
  clearMm: number;
}

/** The anchor half as the drag reads its parts set in the faceplate: its side, its engine's reports, the board's list,
 * and the instance ids of the ones the drag moves. */
interface SelectionGizmoStopParts {
  side: 'left' | 'right';
  reports: FaceplatePartReports;
  parts: readonly PartInstance[];
  movingIds: ReadonlySet<string>;
}

/** One drag's contact test, captured when the drag begins. */
export interface SelectionGizmoStop {
  moving: Mover[];
  statics: PlacedBody[];
  /** Per moving member, per static body: the separation the pair may not go under. */
  floorMm: number[][];
  /** The half the bodies stand on, which the lines name. */
  side: 'left' | 'right';
  /** The point a drag turns every member about (`stopAtContact`); a step's members carry their own (`holdSteps`). */
  pivot: THREE.Vector3;
  liftMm: number;
  /** A key's keep-out spec: its own switch and cap (`keepOutSelectionOfKey`), the bar's per key. */
  specOf: (key: KeyNode) => Readonly<KeepOutSpec>;
  /** THE PLATE'S KEEP-OUT (see the header): the parts' plate boxes the move does not carry, and per moving key, per
   * body, the gap in plan its plate box stood at when the drag began and whether the plate refused the pair then. */
  plan: { bodies: PlanBody[]; startGapMm: number[][]; startRefused: boolean[][] };
}

const placed = (body: CollisionBody, isKey: boolean, id: string, label: string): PlacedBody =>
  ({ body, aabb: bodiesAabb([body]), isKey, id, label });

const placePart = (obb: KeyBodyObb): PlacedBody => placed(obb, false, obb.name, obb.name);

const placeKey = (node: Pick<KeyNode, 'position' | 'rotation' | 'unitWidth' | 'unitHeight' | 'keyId' | 'label'>, liftMm: number,
  spec: Readonly<KeepOutSpec>): PlacedBody => placed(buildKeepOutBox(node.position as Vec3, node.rotation[0], node.rotation[1], {
  liftMm, rotZRad: node.rotation[2], unitWidth: node.unitWidth, unitHeight: node.unitHeight, spec,
}), true, node.keyId, node.label || node.keyId);

/** The bar's floor for a pair: the buffer between two keys, contact where a part is one of them. */
const floorOf = (a: PlacedBody, b: PlacedBody): number =>
  (a.isKey && b.isKey ? CLEARANCE_SAFETY_BUFFER_MM : PART_KEY_CLEARANCE_MM);

/** A part in the faceplate as the stop reads it: its body box and, on a welled half, its plate box. */
type PartBox = { id: string; obb: KeyBodyObb; plate: PartPlate | null };

/** The body box of each part of `plates` in the faceplate, by its instance id, with its plate box's reading on a welled
 * half (`engine`), its key clearance the one that engine reads; none on a flat half (see the header). */
function partBoxesOf(
  plates: SelectionGizmoStopParts, engine: ReturnType<typeof shownSeatEngine>,
): PartBox[] {
  return Object.keys(plates.reports).flatMap((id): PartBox[] => {
    const report = plates.reports[id];
    const obb = faceplateBodiesOf({ [id]: report }, plates.parts, plates.side)[0];
    const part = plates.parts.find((p) => p.id === id);
    const option = part ? partOptionOf(part) : null;
    // A body that occupies room and is not built (`KeyBodyObb.caution`, a standing part's) stops no move: its strike is
    // the bar's caution.
    if (!obb || obb.caution || !part || !option || !takesFaceplate(option)) return [];
    // A bored part is no socket of the plate: it has no plate box (`mountToWall.faceplate.ts`, A BORED PART).
    if (engine !== 'welled' || isBoredPart(part)) return [{ id, obb, plate: null }];
    const clearMm = faceplateClearanceMm(option, part, handNow(plates.side), engine, obb.name);
    const band = { rect: faceplatePlateRectOf(option.mount, faceplateKeysNow(plates.side)?.handTent ?? null), pose: faceplateBandPoseOf(report.seat, report.frame) };
    return [{ id, obb, plate: { band, clearMm } }];
  });
}

/** Whether the plate refuses a moving key's plate box `gapMm` from the part's `body` in plan: the plate's own test (see
 * the header, THE PLATE'S KEEP-OUT), a key and a part kept the part's key clearance apart. */
const plateRefuses = (body: PlanBody, gapMm: number): boolean => keyGapRefused(gapMm, body.clearMm);

/** The plate box `band` carried to `pose`, in plan. */
function movedPlateBox(band: PlateBand, { pivot, q, d }: MoverPose): P2[] {
  const to = pivot.clone().add(d);
  const about = new THREE.Matrix4().makeTranslation(to.x, to.y, to.z)
    .multiply(new THREE.Matrix4().makeRotationFromQuaternion(q))
    .multiply(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
  return bandPlanOf(band.rect, about.multiply(band.pose));
}

/**
 * The contact test for a move of the keys `movingIds` among `halfNodes` (the half's keys as shown, half frame) and the
 * half's parts in the faceplate (`plates`), less the parts the move carries (`plates.movingIds`: no mover and no static
 * body, see the header, A PART IS NEVER HELD); a drag turns about `pivot` (the gizmo's place when the drag began). A key's keep-out box is the live check's: its own switch and cap over the store's
 * (`keepOutSelectionOfKey`), lifted to the PCB datum on a standard-PCB board that is not sculpted. The plate boxes are
 * the welled half's as its engine built them (`faceplateKeysNow`); a flat half has none. Null when no key shown moves.
 */
export function captureSelectionGizmoStop(
  state: Pick<KeyboardState, 'switchType' | 'defaultKeycapProfile' | 'socketVariant' | 'useStandardPcb'> & SculptedEngineState,
  halfNodes: readonly KeyNode[], movingIds: ReadonlySet<string>, pivot: readonly [number, number, number],
  plates: SelectionGizmoStopParts,
): SelectionGizmoStop | null {
  const { side } = plates;
  const engine = shownSeatEngine(state);
  const boxes = partBoxesOf(plates, engine);
  const keyPlans = engine === 'welled' ? faceplateKeysNow(side)?.plans ?? [] : [];
  const keyPlateOf = (keyId: string): PlateBand | null => keyPlans.find((k) => k.id === keyId)?.band ?? null;
  // The keys alone move against the rest: a part the move carries is no mover and no static body (A PART IS NEVER HELD).
  const moving: Mover[] = halfNodes.filter((n) => movingIds.has(n.keyId) && !n.isTrackball).map((key) => ({ id: key.keyId, key, plate: keyPlateOf(key.keyId) }));
  if (moving.length === 0) return null;
  const pcbLift = state.useStandardPcb && !isSculptedEngineHalf(side);
  const liftMm = pcbLift ? switchGeometrySpecOf(state.switchType).glbModelOriginOffsetZMm : 0;
  const selection = { switchType: state.switchType, keycapProfile: state.defaultKeycapProfile, useStandardPcb: liftMm > 0 };
  const boardSpec = resolveKeepOutSpec(selection);
  const specOf = (key: KeyNode): Readonly<KeepOutSpec> => {
    const own = keepOutSelectionOfKey(key, selection);
    return own === selection ? boardSpec : resolveKeepOutSpec(own);
  };
  const statics = [
    ...halfNodes.filter((n) => !movingIds.has(n.keyId) && !n.isTrackball).map((n) => placeKey(n, liftMm, specOf(n))),
    ...boxes.filter((b) => !plates.movingIds.has(b.id)).map(({ obb }) => placePart(obb)),
  ];
  const floorMm = moving.map((m) => {
    const start = placeKey(m.key, liftMm, specOf(m.key));
    return statics.map((s) => {
      const floor = floorOf(start, s);
      return aabbsWithin(start.aabb, s.aabb, floor)
        ? Math.min(floor, keepOutSeparationMm(start.body, s.body) - WORSE_TOLERANCE_MM)
        : floor;
    });
  });
  // THE PLATE'S KEEP-OUT: the plate boxes of the parts the drag does not move.
  const bodies: PlanBody[] = boxes.flatMap(({ id, obb, plate }) => (plate && !plates.movingIds.has(id)
    ? [{ id: obb.name, label: obb.name, plan: bandPlanOf(plate.band.rect, plate.band.pose), clearMm: plate.clearMm }] : []));
  const startPlan = moving.map((m) => (m.plate ? bandPlanOf(m.plate.rect, m.plate.pose) : null));
  const startGapMm = startPlan.map((p) => (p ? bodies.map((b) => planGapMm(p, b.plan)) : []));
  const startRefused = startGapMm.map((gaps) => gaps.map((gapMm, j) => plateRefuses(bodies[j], gapMm)));
  return {
    moving, statics, floorMm, side, pivot: new THREE.Vector3(...pivot), liftMm, specOf, plan: { bodies, startGapMm, startRefused },
  };
}

const turnOf = (d: SelectionGizmoDelta): THREE.Quaternion =>
  new THREE.Quaternion().setFromEuler(new THREE.Euler(d.rotX, d.rotY, d.rotZ, 'XYZ'));

/** `delta` taken a fraction `t` of the way: the shift scaled, the turn slerped from none. */
function partOf(delta: SelectionGizmoDelta, t: number): SelectionGizmoDelta {
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().slerp(turnOf(delta), t), 'XYZ');
  return { dx: delta.dx * t, dy: delta.dy * t, dz: delta.dz * t, rotX: e.x, rotY: e.y, rotZ: e.z };
}

/** `m` carried to `pose`. */
function movedBody(stop: SelectionGizmoStop, m: Mover, { pivot, q, d }: MoverPose): PlacedBody {
  const at = (p: Vec3): Vec3 => new THREE.Vector3(...p).sub(pivot).applyQuaternion(q).add(pivot).add(d).toArray();
  const r = new THREE.Euler().setFromRotationMatrix(
    new THREE.Matrix4().makeRotationFromQuaternion(q)
      .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...m.key.rotation, 'XYZ'))), 'XYZ',
  );
  return placeKey({ ...m.key, position: at(m.key.position as Vec3), rotation: [r.x, r.y, r.z] }, stop.liftMm, stop.specOf(m.key));
}

/** The moving member `i` and static body `j` of a pair a move brings under its floor. */
type BlockedPair = readonly [number, number];

/** The pairs `path` brings under their floors a fraction `t` of the way: a moving member against a static body. */
function blockedPairs(stop: SelectionGizmoStop, path: MovePath, t: number, firstOnly: boolean): BlockedPair[] {
  const found: BlockedPair[] = [];
  for (let i = 0; i < stop.moving.length; i++) {
    const moved = movedBody(stop, stop.moving[i], path(i, t));
    for (let j = 0; j < stop.statics.length; j++) {
      const s = stop.statics[j];
      if (!aabbsWithin(moved.aabb, s.aabb, floorOf(moved, s)) || !clearanceReadsShort(keepOutSeparationMm(moved.body, s.body), stop.floorMm[i][j])) continue;
      found.push([i, j]);
      if (firstOnly) return found;
    }
  }
  return found;
}

/** The moving member `i` and plan body `j` of a pair a move brings where the plate refuses it. */
type PlanPair = readonly [number, number];

/**
 * The pairs `path` brings where the plate refuses them a fraction `t` of the way (see the header, THE PLATE'S
 * KEEP-OUT): a moving key's plate box against a part's; a pair the plate refused at the start, where the move brings it
 * closer than it stood.
 */
function planBlocked(stop: SelectionGizmoStop, path: MovePath, t: number, firstOnly: boolean): PlanPair[] {
  const found: PlanPair[] = [];
  for (let i = 0; i < stop.moving.length; i++) {
    const plate = stop.moving[i].plate;
    if (!plate) continue;
    const plan = movedPlateBox(plate, path(i, t));
    for (let j = 0; j < stop.plan.bodies.length; j++) {
      const body = stop.plan.bodies[j];
      const gapMm = planGapMm(plan, body.plan);
      const refused = stop.plan.startRefused[i][j]
        ? gapMm < stop.plan.startGapMm[i][j] - WORSE_TOLERANCE_MM
        : plateRefuses(body, gapMm);
      if (!refused) continue;
      found.push([i, j]);
      if (firstOnly) return found;
    }
  }
  return found;
}

/** Does `path` a fraction `t` of the way bring any moving member under its floor against a static body, or where the
 * plate refuses a pair? */
const blocked = (stop: SelectionGizmoStop, path: MovePath, t: number): boolean =>
  blockedPairs(stop, path, t, true).length > 0 || planBlocked(stop, path, t, true).length > 0;

/** The bar's line for a direct-drag sample refused for its grazing ray (`SelectionGizmo.directDrag.ts`): the angle the
 * ray met the drag plane at and the limit. */
export function grazingLineOf(side: 'left' | 'right', angleDeg: number): KeycapCollisionResult {
  return {
    keyIdA: '', keyIdB: '', labelA: 'the drag', labelB: '', side,
    clearanceMm: 0, penetrationDepthMm: 0, clearanceDeficitMm: 0,
    collisionType: 'act_refused',
    message: `The pointer is not followed: its ray meets the drag's plane at ${angleDeg.toFixed(1)} deg, under the ${GRAZING_LIMIT_DEG} deg limit (the plane is seen nearly edge-on).`,
    recommendation: 'Turn the view to look more squarely onto the plate, then drag on.',
  };
}

/**
 * The bar's line for one pair the move is held against: the two bodies named, how far apart they stand where the move
 * is held (`held`, the moving member's pose there), and the floor the pair may not go under. A held line, so the bodies
 * light amber and the bar names it apart from the collisions.
 */
function lineOf(stop: SelectionGizmoStop, [i, j]: BlockedPair, held: MoverPose): KeycapCollisionResult {
  const moved = movedBody(stop, stop.moving[i], held);
  const other = stop.statics[j];
  const clearanceMm = keepOutSeparationMm(moved.body, other.body);
  const floorMm = stop.floorMm[i][j];
  return {
    keyIdA: moved.id, keyIdB: other.id, labelA: moved.label, labelB: other.label, side: stop.side,
    clearanceMm, penetrationDepthMm: 0, clearanceDeficitMm: 0,
    collisionType: 'move_held',
    message: `The move is held against '${other.label}': '${moved.label}' and '${other.label}' stand ${readClearanceMm(clearanceMm).toFixed(1)}mm apart `
      + `(${readClearanceMm(floorMm).toFixed(1)}mm required), and moving on would bring them under it.`,
    recommendation: `Move away from '${other.label}', or move '${other.label}' first to make room.`,
  };
}

/**
 * The bar's line for one pair the move is held against by THE PLATE'S KEEP-OUT (see the header): the moving key or part
 * and the key or the part it would come too near, how far apart their plate boxes stand in plan where the move is held
 * (`held`, the moving member's pose there), and what the plate keeps.
 */
function planLineOf(stop: SelectionGizmoStop, [i, j]: PlanPair, held: MoverPose): KeycapCollisionResult {
  const m = stop.moving[i];
  const name = m.key.label || m.key.keyId;
  const body = stop.plan.bodies[j];
  const gapMm = m.plate ? planGapMm(movedPlateBox(m.plate, held), body.plan) : 0;
  const clearMm = body.clearMm;
  return {
    keyIdA: m.key.keyId, keyIdB: body.id, labelA: name, labelB: body.label, side: stop.side,
    clearanceMm: gapMm, penetrationDepthMm: 0, clearanceDeficitMm: 0,
    collisionType: 'move_held',
    message: `The move is held at the plate's keep-out round '${body.label}': the plate box of '${name}' stands ${gapMm.toFixed(2)}mm from the plate box of '${body.label}' in plan `
      + `(${clearMm.toFixed(2)}mm required), and moving on would bring them where the plate refuses '${body.label}'.`,
    recommendation: `Move away from '${body.label}', or move '${body.label}' first to make room.`,
  };
}

/** A drag cut back to where it holds, and the pairs it is held against (none when it was not cut back). */
interface SelectionGizmoStopped {
  delta: SelectionGizmoDelta;
  lines: KeycapCollisionResult[];
}

/** The farthest any moving key travels along `path`: its shift, and its turn's angle over its reach from the pivot (its
 * `KEY_REACH_MM` past its centre). */
function travelOf(stop: SelectionGizmoStop, path: MovePath): number {
  return Math.max(0, ...stop.moving.map((m, i) => {
    const { q, d, pivot } = path(i, 1);
    const reachMm = new THREE.Vector3(...m.key.position).distanceTo(pivot) + KEY_REACH_MM;
    return d.length() + 2 * Math.acos(Math.min(1, Math.abs(q.w))) * reachMm;
  }));
}

/** How many of the user's steps `path` takes (see the header, THE USER'S STEP): per moving member, its shift over 0.1
 * mm or its turn over 1 degree, whichever is more; the most any member takes. The path a fraction `k / steps` of the
 * way stands on its `k`-th step. */
function userStepsOf(stop: SelectionGizmoStop, path: MovePath): number {
  return Math.max(0, ...stop.moving.map((_m, i) => {
    const { q, d } = path(i, 1);
    const turnRad = 2 * Math.acos(Math.min(1, Math.abs(q.w)));
    return Math.max(d.length() / USER_SHIFT_STEP_MM, turnRad / USER_TURN_STEP_RAD);
  }));
}

/**
 * THE MARCH: how far along `path` the move holds, and the pairs it is held against. 1 and no line when the whole path
 * is clear; else the path is marched in steps of at most `MARCH_STEP_MM` of travel to the first blocked sample, and the
 * user's steps (`userStepsOf`) between it and the sample before are bisected for the last clear one before the first
 * blocked one (see the header, THE USER'S STEP). The step the march starts the search from is tested too, and
 * stepped back while blocked, since a narrow block can lie between two clear samples. The pairs the move was cut back
 * against, the ones the first blocked step brings under their floors, come back as the bar's lines, read where the
 * move holds.
 */
function marchOf(stop: SelectionGizmoStop, path: MovePath): { t: number; lines: KeycapCollisionResult[] } {
  if (!blocked(stop, path, 1)) return { t: 1, lines: [] };
  const samples = Math.min(MAX_MARCH_STEPS, Math.max(1, Math.ceil(travelOf(stop, path) / MARCH_STEP_MM)));
  let lo = 0;
  let hi = 1;
  for (let i = 1; i <= samples; i++) {
    if (blocked(stop, path, i / samples)) {
      lo = (i - 1) / samples;
      hi = i / samples;
      break;
    }
  }
  const steps = userStepsOf(stop, path);
  const at = (k: number): number => k / steps;
  // The last step at or before the clear sample, and the first at or past the blocked one: every step tested lies
  // between them, so none is past the first blocked sample.
  let kLo = Math.floor(lo * steps + STEP_COUNT_ROUNDING);
  while (kLo > 0 && blocked(stop, path, at(kLo))) kLo--;
  let kHi = Math.ceil(hi * steps - STEP_COUNT_ROUNDING);
  let blockedAt = hi;
  while (kHi - kLo > 1) {
    const mid = Math.floor((kLo + kHi) / 2);
    if (blocked(stop, path, at(mid))) {
      kHi = mid;
      blockedAt = at(mid);
    } else kLo = mid;
  }
  const t = kLo === 0 ? 0 : at(kLo);
  return {
    t,
    lines: [
      ...blockedPairs(stop, path, blockedAt, false).map((pair) => lineOf(stop, pair, path(pair[0], t))),
      ...planBlocked(stop, path, blockedAt, false).map((pair) => planLineOf(stop, pair, path(pair[0], t))),
    ],
  };
}

/**
 * `delta` (the drag since its start, every member carried rigidly about the stop's pivot) cut back to the last clear
 * user's step along its own path (`marchOf`; its steps the drag's shift and turn): the same object when the whole path
 * is clear.
 */
export function stopAtContact(stop: SelectionGizmoStop | null, delta: SelectionGizmoDelta): SelectionGizmoStopped {
  if (!stop) return { delta, lines: [] };
  const q = turnOf(delta);
  const path: MovePath = (_i, t) => ({
    q: new THREE.Quaternion().slerp(q, t), d: new THREE.Vector3(delta.dx, delta.dy, delta.dz).multiplyScalar(t), pivot: stop.pivot,
  });
  const { t, lines } = marchOf(stop, path);
  return t === 1 ? { delta, lines } : { delta: partOf(delta, t), lines };
}

/**
 * How far each moving member may go along its own step (`steps`, by the member's id; a member with none stays) before
 * the move holds (`marchOf`, on the user's steps of the member that takes the most): the fraction every member takes
 * of its step, 1 when the whole move is clear, and the pairs it is held against.
 */
export function holdSteps(stop: SelectionGizmoStop, steps: ReadonlyMap<string, MoverStep>): { t: number; lines: KeycapCollisionResult[] } {
  const still: MoverStep = { pivot: new THREE.Vector3(), shift: new THREE.Vector3(), turn: new THREE.Quaternion() };
  const own = stop.moving.map((m) => steps.get(m.id) ?? still);
  const path: MovePath = (i, t) => ({
    q: new THREE.Quaternion().slerp(own[i].turn, t), d: own[i].shift.clone().multiplyScalar(t), pivot: own[i].pivot,
  });
  return marchOf(stop, path);
}
