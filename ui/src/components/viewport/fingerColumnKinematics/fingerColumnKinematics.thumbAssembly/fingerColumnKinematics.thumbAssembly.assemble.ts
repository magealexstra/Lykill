/**
 * The thumb cluster assembly: the members the pose reads, the assembly itself (the rigid cluster posed on the thumb tip), and the assigned thumb solve input.
 * Public API through `index.ts`.
 */

import * as THREE from 'three';
import type { LykillBoard, LykillSwitch } from '@/types/lykillBoard';
import type { HandKinematicsSolution, ThumbClusterPlacement } from '@/data/handKinematics';
import { assignedThumbCluster, buildThumbClusterShape, keyCapUnitsOf, placeThumbClusterShape, resolveThumbRows, splitBodyByAssignedHand, thumbMembersOnShape } from '../../boardWellPose';
import { resolvePosedThumbAnchor, resolvePosedThumbOrigin, stepThumbRows, thumbRowsFromAssignment } from '../../boardWellPose/boardWellPose.thumb';
import { readShapeLeanOf, thumbClusterKeysOnOrigin, thumbGhostSeats, type ThumbShapeLean } from '../../boardWellPose/boardWellPose.thumbShape';
import type { ThumbSwitchDelta } from '@/types/keyboardTypes.thumbDeltas';
import { adjustPose } from './fingerColumnKinematics.thumbAssembly.adjust';
import { ringRowsFromUser } from '../../boardWellPose/boardWellPose.thumbRing';
import { switchPitchMm } from '@/data/keyPitch';
import { nativeSwitchOf } from '@/data/boardSwitchStandard';
import type { TipOffsetMm } from '@/types/lykillSkra';
import { deletedSwitchesOf } from '@/types/lykillBoard.deleted';
import { seatedBoardOf } from '@/types/lykillBoard.welled';
import { thumbClusterSeatShapeOf } from '@/components/viewport/thumbClusterSwap/thumbClusterSwap.marker';
import type { KeyOverride } from '@/types/keyboardTypes.keyOverride';
import type { ThumbClusterLayoutInput, ThumbClusterMember, ThumbShapeKeyDelta, WellPose } from '../../boardWellPose';
import type { ThumbClusterShape } from '@/types/thumbCluster.shape';
import { pointerHomePosition } from '../fingerColumnKinematics.columnIdentity';
import {
  collectThumbMembers, matrixDepthOf, resolvePrimaryThumbKeys, resolveThumbIndices, thumbHomeOffsetOf, thumbMemberOf,
} from './fingerColumnKinematics.thumbAssembly.members';
import type { ThumbAssemblyResult, ThumbSide } from './fingerColumnKinematics.thumbAssembly.types';

const DEG2RAD = Math.PI / 180;

/**
 * The members the welled pose reads for one hand, and the shape their full poses come from. A swapped-in cluster
 * (`swappedSeat`, `thumbClusterSeatShapeOf`): its seats and its file's shape. Else the board's own welled shape
 * when it has one (`LykillBoard.welled.thumbShape`): the members laid out by it (`thumbMembersOnShape`), so the
 * flat layout is not read. Else the flat members, rebuilt from flat.
 */
export function thumbPoseMembers(
  board: Pick<LykillBoard, 'welled'>, hand: ThumbSide, flatMembers: readonly ThumbClusterMember[],
  swappedSeat?: ThumbClusterShape,
): { members: ThumbClusterMember[]; seatShape?: ThumbClusterShape } {
  const own = swappedSeat ? undefined : board.welled?.thumbShape?.[hand];
  if (own) return { members: thumbMembersOnShape(flatMembers, own, own.primaryRotationDeg), seatShape: own };
  return { members: [...flatMembers], seatShape: swappedSeat };
}

export interface ThumbAssemblyParams {
  board: LykillBoard;
  side: ThumbSide;
  pointerHomeKeyPos: [number, number, number];
  /** How far the pose carries the pointer home key from `pointerHomeKeyPos`, as it places the key (its tip offset
   * included): the anchor follows it. Zero where the well places no finger. */
  pointerHomeMove: readonly [number, number, number];
  /**
   * `HandKinematicsSolution.thumb.placement`: `home` is the primary's home against the pointer home key, back and
   * across (`thumbHomeOffsetOf`); `tipPath` is the thumb tip's forward-kinematic path, whose leaving direction sets
   * the axis the cluster's tilt leans the cluster across. The origin is not read here (it reaches `home` for a fact
   * the profile does not hold). Not read in plan. Undefined on a well (no hand model thumb solution, or a hand the
   * pose does not place) places nothing: `poses` comes back empty and the caller keeps its own flat pose.
   */
  thumbPlacement?: Pick<ThumbClusterPlacement, 'tipPath' | 'home'>;
  /** The hand's matrix depth (`matrixDepthOf`), which sets the primary's height on a well. A well without it throws. */
  matrixDepthMm?: number;
  /**
   * A flat board: the cluster is laid as its file lays it (its flat seats, or a swapped-in flat cluster's own shape;
   * never the board's welled shape), on its primary's own seat in the file: no anchor on the thumb tip, no setback
   * against the pointer home, untilted and its rows unstepped (the cluster's tilt and Thumb Row Step are not read).
   * The hand's ladder (`planLadderMm`) is laid on after the fit test.
   */
  inPlan: boolean;
  /** In plan, this hand's thumb ladder off the file's cluster (`flatThumbLadderOf`), board frame, mm. Undefined (a
   * hand the pose does not place) places nothing in plan. */
  planLadderMm?: { xMm: number; yMm: number };
  /** The board's cluster tilt (`thumbClusterTiltOf`), degrees off vertical. */
  thumbClusterTiltDeg: number;
  /** Store field `thumbRowStepMm`, the bleacher step of a welled cluster's rows. */
  thumbRowStepMm: number;
  /** The thumb's tip offset (`TipOffsets.digits.thumb`), on a well, before the user's moves: its height raises the
   * primary's place on the thumb tip; its spread and setback join the hand's own move (`handShiftMm`), laid on with the
   * drop, before the moves and the pose's push. Not read in plan. Absent: none. */
  tipOffset?: Readonly<TipOffsetMm>;
  /** The hand has no measured or borrowed thumb rest against its middle tip, and the thumb chain's forward kinematics
   * stands in: on a well the cluster's home is read from it, in plan the thumb ladder is its base step alone. Carried to
   * the collisions bar (`ThumbAssemblyResult.thumbRestUnknown`). */
  thumbRestUnknown?: boolean;
  /**
   * The per-key adjustments the cluster's shape carries, by keyId: the thumb switch deltas
   * (`thumbSwitchDeltas[board].switches`) and the key moves (`keyOverrides`), the board's and the user's, laid on
   * in that order in the flat half frame (`buildThumbClusterShape`). A caller that passes them does not lay them on
   * the posed keys again.
   */
  keyAdjustments?: {
    switches?: Readonly<Record<string, ThumbShapeKeyDelta | undefined>>;
    keyOverrides?: Readonly<Record<string, ThumbShapeKeyDelta | undefined>>;
  };
  /**
   * An assigned hand's cluster (`assignedThumbCluster` on a split hand's
   * switches). When given, the members, their rows and the primary come from it alone; the declared flags, the T
   * rule and the geometric row grouping are not read. The members reach the solve in the
   * assigned order. A key the user deleted is a member as it is on the board: the cluster is anchored on the
   * primary, shaped and cleared with every member, and a deleted one comes back in `poses` for the stages after the
   * assembly that read it. The T numbering counts the keys on the board, T1 first: a deleted key takes none.
   */
  assigned?: {
    switches: readonly LykillSwitch[];
    order: readonly string[];
    rows: ReadonlyArray<ReadonlyArray<string>>;
    primaryKeyId: string | undefined;
    /** A swapped-in cluster file's shape (`thumbClusterSeatShapeOf`): its keys are placed from the file's full
     * pose, not rebuilt from their flat seats (`buildThumbClusterShape`). */
    seatShape?: ThumbClusterShape;
  };
}

/**
 * Resolve the primary, number the cluster, and place every thumb key on one half: the cluster's shape
 * (`buildThumbClusterShape`) put rigidly on the primary's pose on the resting tip (`resolveThumbClusterAnchor`), or
 * in plan on the primary's own seat in the file, with the hand's own move for the clearance to lay on (`handShiftMm`).
 * On a well the rows are stepped and then the stored shape's lean is laid on (`leanedCluster`).
 * A welled assigned hand with no primary stands on the half's origin (`onOriginCluster`).
 * One call per half, per board: the generator makes it once and then looks poses up per key.
 */
export function assembleThumbCluster(params: ThumbAssemblyParams): ThumbAssemblyResult {
  const { board, side, thumbPlacement, assigned, inPlan } = params;
  const byId = assigned ? new Map(assigned.switches.map((s) => [s.id, s])) : undefined;
  const flatMembers = assigned && byId
    ? assigned.order.flatMap((id) => { const s = byId.get(id); return s ? [thumbMemberOf(s)] : []; })
    : collectThumbMembers(board, side);
  // The board's own welled shape, when it has one, lays a welled cluster out (not the flat layout); in plan the
  // cluster is the flat one, or the swapped-in cluster's.
  const { members: declaredMembers, seatShape } = !assigned
    ? { members: flatMembers, seatShape: undefined }
    : inPlan
      ? { members: flatMembers, seatShape: assigned.seatShape }
      : thumbPoseMembers(board, side, flatMembers, assigned.seatShape);
  // An assigned cluster is numbered in its order over the keys on the board: a member the user deleted (posed
  // and not built) takes no number, so the keys left are numbered as every other reader counts them.
  const deletedIds = new Set(deletedSwitchesOf(board).map((s) => s.id));
  const thumbIndexByKeyId = assigned
    ? new Map(declaredMembers.filter((m) => !deletedIds.has(m.keyId)).map((m, i) => [m.keyId, i + 1]))
    : resolveThumbIndices(declaredMembers, side);
  const primaryKeyId = assigned
    ? assigned.primaryKeyId
    : resolvePrimaryThumbKeys(board).keyId[side];
  const ladder = inPlan ? params.planLadderMm : undefined;
  const wellPlacement = inPlan ? undefined : thumbPlacement;
  // The key whose row the row axis reads on a tie: the stored shape's primary, which no change of primary moves, so
  // the cluster's tilt is its own (`ThumbAnchorInput.rowKeyId`); else the primary.
  const shapeRead = seatShape !== undefined && declaredMembers.some((m) => m.keyId === seatShape.primaryKeyId);
  const rowKeyId = seatShape && shapeRead ? seatShape.primaryKeyId : primaryKeyId;
  // A stored shape whose primary is no thumb key of the hand cannot be read (`thumbMembersOnShape`, `clusterKeysIn`):
  // the cluster is laid from the flat layout, and the collisions bar says so. So does a thumb rest the hand model
  // only has from its chain.
  const shapeNotRead = seatShape && !shapeRead ? seatShape.primaryKeyId : undefined;
  const notes: Pick<ThumbAssemblyResult, 'shapeNotRead' | 'thumbRestUnknown'> = {
    ...(shapeNotRead !== undefined ? { shapeNotRead } : {}), ...(params.thumbRestUnknown ? { thumbRestUnknown: true as const } : {}),
  };
  if (declaredMembers.length > 0 && !primaryKeyId && wellPlacement && assigned) {
    return onOriginCluster(params, declaredMembers, flatMembers, assigned, seatShape, rowKeyId, wellPlacement, thumbIndexByKeyId);
  }
  if (declaredMembers.length === 0 || !primaryKeyId || (!ladder && !wellPlacement)) {
    return { poses: new Map(), thumbIndexByKeyId, primaryKeyId };
  }
  // On a well the primary goes on the hand's home against the posed pointer home key, the cluster moved there rigidly;
  // in plan it stays on its seat in the file, and the hand's ladder is its own move.
  if (wellPlacement && params.matrixDepthMm === undefined) {
    throw new Error(`assembleThumbCluster: the ${side} hand's cluster is placed on a well with no matrix depth to set its height.`);
  }
  const home = wellPlacement && thumbHomeOffsetOf(wellPlacement.home, params.matrixDepthMm ?? 0);
  const anchor = wellPlacement && home ? resolvePosedThumbAnchor({
    members: declaredMembers,
    rows: assigned?.rows,
    primaryKeyId,
    rowKeyId,
    pointerHomeKeyX: params.pointerHomeKeyPos[0],
    pointerHomeKeyY: params.pointerHomeKeyPos[1],
    pointerHomeKeyZ: params.pointerHomeKeyPos[2],
    pointerHomeMove: params.pointerHomeMove,
    homeOffsetX: home.xMm,
    homeOffsetY: home.yMm,
    homeOffsetZ: home.zMm + (params.tipOffset?.heightMm ?? 0),
    clusterTiltDeg: params.thumbClusterTiltDeg,
    tipPath: wellPlacement.tipPath,
    side,
  }) : seatAnchorOf(declaredMembers, primaryKeyId);
  // The thumb's tip offset rides the hand's own move, laid on with the drop before the pose's push: its setback, and
  // its spread (toward the board's centre, so mirrored on a right hand).
  const tipSpreadMm = (params.tipOffset?.spreadMm ?? 0) * (side === 'right' ? -1 : 1);
  const handShiftMm = home ? { xMm: tipSpreadMm, yMm: params.tipOffset?.setbackMm ?? 0 } : ladder;
  // On a well a key the user added stands in its ghost cell, read from the keys around it as they stand, in the frame of
  // the stored shape's primary (`rowKeyId`), so no change of primary moves it.
  const ghosts = assigned && !inPlan
    ? thumbGhostSeats(flatMembers, assigned.rows, rowKeyId ?? primaryKeyId, switchPitchMm(nativeSwitchOf(board)).x / 2)
    : undefined;
  const shape = anchor && buildThumbClusterShape(
    declaredMembers, anchor.primaryKeyId, [params.keyAdjustments?.switches, params.keyAdjustments?.keyOverrides],
    seatShape, ghosts,
  );
  const flatPoses = anchor && shape ? placeThumbClusterShape(shape, anchor.pose) : new Map<string, WellPose>();
  // The cluster as it stands with no per-key move: the drop's and the anchor's input (a user's move never moves them).
  const baseShape = anchor && buildThumbClusterShape(declaredMembers, anchor.primaryKeyId, [], seatShape, ghosts);
  const basePoses = anchor && baseShape ? placeThumbClusterShape(baseShape, anchor.pose) : undefined;
  if (!anchor || !basePoses) {
    return { poses: flatPoses, thumbIndexByKeyId, primaryKeyId, clearancePoses: basePoses, handShiftMm, anchor, ...notes };
  }
  // A welled cluster's rows step like bleachers, on the posed cluster only (the board file stays flat; a cluster in
  // plan is not stepped). The rows are the cluster's own; their order is read from the placed cluster with no per-key
  // move.
  const stepMm = !inPlan ? Math.max(0, params.thumbRowStepMm) : 0;
  const rows = assigned?.rows
    ? thumbRowsFromAssignment(declaredMembers, assigned.rows, anchor.primaryKeyId).rows
    : resolveThumbRows(declaredMembers).rows;
  // A ring hand's rows rise toward the ring's centre, in the order its table reads them from the flat keys.
  const flatOf = new Map(flatMembers.map((m) => [m.keyId, m]));
  const ringRows = ringRowsFromUser(rows, (id) => {
    const m = flatOf.get(id);
    return m && { x: m.x, y: m.y, turnRad: m.rotZRad };
  }, anchor.primaryKeyId);
  const [poses, clearancePoses] = stepThumbRows([flatPoses, basePoses], basePoses, rows, anchor.primaryKeyId, stepMm, ringRows);
  // The shape's lean, on a well, about the primary's posed centre: a cluster in plan is laid flat as its file lays it.
  const lean = inPlan ? undefined : leanedCluster(poses, clearancePoses, shape, anchor.primaryKeyId);
  return { poses, thumbIndexByKeyId, primaryKeyId, clearancePoses, handShiftMm, anchor, ...notes, ...lean };
}

/**
 * THE TURN a placed cluster carries from the half's flat frame, the frame its shape's per-key moves are laid in
 * (`buildThumbClusterShape`), into the half's frame as the assembly lays it: the primary's own flat turn undone (the shape
 * is expressed in `flatOf(primary)`), the anchor's pose (`placeThumbClusterShape`), then the shape's lean
 * (`leanedCluster`, the same turn). The row step, the drop and the push are translations and turn nothing. A per-key
 * move read in the half frame is carried into the flat frame by its inverse (`thumbShapeFrameTurn`).
 */
function shapeTurnInHalf(anchorPose: WellPose, primaryRotZRad: number, lean: ThumbShapeLean | undefined): THREE.Matrix4 {
  const turn = leanTurnOf(lean);
  const leaned = turn
    ? new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(turn.rotX, turn.rotY, turn.rotZ, 'XYZ'))
    : new THREE.Matrix4();
  return leaned
    .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...anchorPose.rotation, 'XYZ')))
    .multiply(new THREE.Matrix4().makeRotationZ(-primaryRotZRad));
}

/** The lean of `shape` (`ThumbClusterShape.leanXDeg`, `leanYDeg`, `leanZDeg`, degrees) as the turn `adjustPose` lays on
 * (radians, no offset); undefined where it turns nothing. */
function leanTurnOf(shape: ThumbShapeLean | undefined): ThumbSwitchDelta | undefined {
  const { leanXDeg = 0, leanYDeg = 0, leanZDeg = 0 } = shape ?? {};
  if (leanXDeg === 0 && leanYDeg === 0 && leanZDeg === 0) return undefined;
  return { offsetX: 0, offsetY: 0, offsetZ: 0, rotX: leanXDeg * DEG2RAD, rotY: leanYDeg * DEG2RAD, rotZ: leanZDeg * DEG2RAD };
}

/**
 * THE LEAN laid on a placed cluster (`ThumbClusterShape`): every key of `poses` turned by
 * `Euler(leanXDeg, leanYDeg, leanZDeg, 'XYZ')` in the half's frame about the primary's posed centre (`pivotKeyId` as
 * `clearancePoses` places it, the rows stepped), by the cluster move's own math (`adjustPose`). The lean sits on the
 * same side of the clearance as a cluster move: `clearancePoses` stays unleaned, so the drop and the hand's own move
 * are solved on the cluster with no lean and laid on as translations, and a turn about the primary followed by them is
 * the turn about the moved primary after them (`applyThumbUserAdjustments`); on a well the pose's push then reads the
 * cluster with the lean and the move alike (`pushThumbClusterAlong`). So a cluster move folded into the lean poses the
 * cluster where it stood. The hand's anchor and its push are read from `clearancePoses` too, so a lean turns no neither
 * key and no part seat. A lean is the shape's, never a user move. Nothing where the shape has no lean.
 */
function leanedCluster(
  poses: Map<string, WellPose>, clearancePoses: ReadonlyMap<string, WellPose>, shape: ThumbShapeLean | undefined,
  pivotKeyId: string,
): Pick<ThumbAssemblyResult, 'poses'> | undefined {
  const turn = leanTurnOf(shape);
  if (!turn) return undefined;
  const pivot = clearancePoses.get(pivotKeyId)?.position;
  if (!pivot) throw new Error(`assembleThumbCluster: the cluster's lean turns about ${pivotKeyId}, which the cluster does not place.`);
  return { poses: new Map([...poses].map(([id, pose]) => [id, { ...pose, ...adjustPose(pose, turn, pivot) }])) };
}

/**
 * A welled hand with no primary: its cluster on the half's origin (`resolvePosedThumbOrigin`), the shape in the half's
 * own frame (`thumbClusterKeysOnOrigin`), its rows stepped from the row nearest the user. There is no thumb tip to
 * clear from and no hand's own move: the cluster move's offsets hold the keys where they stood (the Assign act
 * re-solves them at every change of primary). A key the user added stands in its ghost cell, read in the frame of the
 * stored shape's primary (`rowKeyId`). The stored shape's lean turns about that shape's own primary.
 */
function onOriginCluster(
  params: ThumbAssemblyParams, members: readonly ThumbClusterMember[], flatMembers: readonly ThumbClusterMember[],
  assigned: NonNullable<ThumbAssemblyParams['assigned']>, seatShape: ThumbClusterShape | undefined, rowKeyId: string | undefined,
  wellPlacement: NonNullable<ThumbAssemblyParams['thumbPlacement']>, thumbIndexByKeyId: Map<string, number>,
): ThumbAssemblyResult {
  const origin = resolvePosedThumbOrigin({
    members,
    rows: assigned.rows,
    rowKeyId,
    pointerHomeKeyX: params.pointerHomeKeyPos[0],
    pointerHomeKeyY: params.pointerHomeKeyPos[1],
    pointerHomeKeyZ: params.pointerHomeKeyPos[2],
    pointerHomeMove: params.pointerHomeMove,
    homeOffsetX: 0,
    homeOffsetY: 0,
    homeOffsetZ: 0,
    clusterTiltDeg: params.thumbClusterTiltDeg,
    tipPath: wellPlacement.tipPath,
    side: params.side,
  });
  const frameKeyId = rowKeyId ?? members[0].keyId;
  const ghosts = thumbGhostSeats(flatMembers, assigned.rows, frameKeyId, switchPitchMm(nativeSwitchOf(params.board)).x / 2);
  const adjustments = [params.keyAdjustments?.switches, params.keyAdjustments?.keyOverrides];
  const flatPoses = placeThumbClusterShape({ keys: thumbClusterKeysOnOrigin(members, adjustments, seatShape, ghosts) }, origin);
  const basePoses = placeThumbClusterShape({ keys: thumbClusterKeysOnOrigin(members, [], seatShape, ghosts) }, origin);
  const rows = thumbRowsFromAssignment(members, assigned.rows, rowKeyId).rows;
  const flatOf = new Map(flatMembers.map((m) => [m.keyId, m]));
  const ringRows = ringRowsFromUser(rows, (id) => {
    const m = flatOf.get(id);
    return m && { x: m.x, y: m.y, turnRad: m.rotZRad };
  }, frameKeyId);
  const [poses, clearancePoses] = stepThumbRows([flatPoses, basePoses], basePoses, rows, undefined, Math.max(0, params.thumbRowStepMm), ringRows);
  // The stored shape's lean, about its own primary's posed centre: the hand names no primary of its own.
  const lean = seatShape && leanedCluster(poses, clearancePoses, readShapeLeanOf(members, seatShape), seatShape.primaryKeyId);
  return { poses, thumbIndexByKeyId, primaryKeyId: undefined, clearancePoses, onOrigin: true, ...lean };
}

/** A flat board's anchor: the primary on its own seat in the file, untilted (its turn read modulo 180, as the shape
 * reads it). */
function seatAnchorOf(
  members: readonly ThumbClusterMember[], primaryKeyId: string,
): { primaryKeyId: string; pose: WellPose } | undefined {
  const primary = members.find((m) => m.keyId === primaryKeyId);
  return primary && { primaryKeyId, pose: { position: [primary.x, primary.y, 0], rotation: [0, 0, primary.rotZRad] } };
}

/**
 * One assigned hand's thumb cluster as the generator reads it (`poseAssignedHand`): its members in the assigned
 * order, the anchor and the sweep suggestion's own inputs, for the Suggest arrangement button
 * (`suggestThumbArrangement` takes `members` from it). `bodySide` is the half the hand is drawn in (a split board:
 * the hand itself; a one-body board: `'left'`). The members and the primary are the pose's: a key the user
 * deleted is among them, at its place in the file (`splitBodyByAssignedHand`). Undefined when the board carries no
 * assignment, the hand no thumb, or the hand model no thumb solution.
 */
export function assignedThumbSolveInput(args: {
  board: LykillBoard;
  bodySide: ThumbSide;
  hand: ThumbSide;
  handKinematics: HandKinematicsSolution | undefined;
  keyOverrides?: Readonly<Record<string, KeyOverride>>;
  /** As `ThumbAssemblyParams`. */
  thumbClusterTiltDeg: number;
}): ThumbClusterLayoutInput | undefined {
  return assignedThumbHand(args)?.input;
}

/**
 * One assigned hand's cluster as the welled pose turns it (`shapeTurnInHalf`): the turn from the half's flat frame, where
 * a thumb key's own move is laid inside the cluster's shape, into the half's frame, with no cluster move; and the keys
 * the shape holds. The anchor, the primary and the lean are the ones the assembly reads (`assignedThumbSolveInput`,
 * `thumbPoseMembers`). Undefined where `assignedThumbSolveInput` is, or where the anchor places no primary.
 */
export function assignedThumbShapeTurn(
  args: Parameters<typeof assignedThumbSolveInput>[0],
): { keyIds: string[]; turn: THREE.Matrix4 } | undefined {
  const hand = assignedThumbHand(args);
  const anchor = hand && resolvePosedThumbAnchor(hand.input);
  const primary = anchor && hand.input.members.find((m) => m.keyId === anchor.primaryKeyId);
  if (!hand || !anchor || !primary) return undefined;
  return {
    keyIds: hand.input.members.map((m) => m.keyId),
    turn: shapeTurnInHalf(anchor.pose, primary.rotZRad, readShapeLeanOf(hand.input.members, hand.seatShape)),
  };
}

/** `assignedThumbSolveInput`'s input and the stored shape its members are laid out by (`thumbPoseMembers`). */
function assignedThumbHand(
  args: Parameters<typeof assignedThumbSolveInput>[0],
): { input: ThumbClusterLayoutInput; seatShape: ThumbClusterShape | undefined } | undefined {
  const placement = args.handKinematics?.thumb.placement;
  // The hand's switches at their welled seats, as the generator poses them.
  const board = seatedBoardOf(args.board);
  const bodySwitches = board.switches.filter((s) => s.side === args.bodySide || s.side === 'center');
  const found = splitBodyByAssignedHand(board, bodySwitches, args.bodySide)
    ?.find((h) => h.identity.hand === args.hand);
  if (!placement || !found) return undefined;
  const cluster = assignedThumbCluster(found.identity, found.switches);
  const byId = new Map(found.switches.map((s) => [s.id, s]));
  const flatMembers = cluster.order.flatMap((id) => { const s = byId.get(id); return s ? [thumbMemberOf(s)] : []; });
  // Laid out by the board's own welled shape when it has one, as `assembleThumbCluster` does; each key boxed at its
  // own cap size, the drawn key's.
  const { members: posed, seatShape } = thumbPoseMembers(args.board, args.hand, flatMembers, thumbClusterSeatShapeOf(found.switches));
  const members = posed.map((m) => ({ ...m, ...keyCapUnitsOf(byId.get(m.keyId)!, args.keyOverrides?.[m.keyId]) }));
  if (members.length === 0 || !cluster.primaryKeyId) return undefined;
  // The pointer home key at its place in the file, on the board or deleted (the hand split holds both), as the
  // generator reads it.
  const home = pointerHomePosition(found.identity, found.switches);
  const homeOffset = thumbHomeOffsetOf(placement.home, matrixDepthOf(found.identity, found.switches));
  const input: ThumbClusterLayoutInput = {
    members,
    rows: cluster.rows,
    primaryKeyId: cluster.primaryKeyId,
    pointerHomeKeyX: home?.[0] ?? 0,
    pointerHomeKeyY: home?.[1] ?? 0,
    pointerHomeKeyZ: 0,
    // The suggestion lays the cluster out relative to its anchor, so the pointer is read where the file puts it.
    pointerHomeMove: [0, 0, 0],
    // The hand's own home, as the pose's anchor takes it (no fit test here).
    homeOffsetX: homeOffset.xMm,
    homeOffsetY: homeOffset.yMm,
    homeOffsetZ: homeOffset.zMm,
    clusterTiltDeg: args.thumbClusterTiltDeg,
    tipPath: placement.tipPath,
    side: args.hand,
  };
  return { input, seatShape };
}
