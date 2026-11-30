/**
 * The half key node generator: one half's `KeyNode[]`, from a loaded board (its switches, curved by
 * the well in Ergonomic mode when the board carries a saved assignment, staggered by the hand in plan on a flat custom
 * board with the Hand Pose on). The user's own key moves
 * (`keyOverrides`) are laid over the placed poses last, in every mode (`applyKeyOverride`), so a moved
 * key lands exactly where it was dragged.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import {
  evaluateWellPose, evaluatePlanPose, isWellActive,
  WellParams, resolveKeepOutSpec, keyCapUnitsOf,
  splitBodyByAssignedHand, assignedKeyRole, assignedThumbCluster,
  solveNeitherHeights, poseRotZRad, flipTurnRad, tentPoses, tentPoint, makeHandTent, offsetTurn,
  stageNode, turnStages, withReading, writeStage, NO_TIP_OFFSETS, hasTipOffsets, RowWalks,
} from '../boardWellPose';
import type { AssignedHandIdentity, CurvedKeyRef, PoseStageRecord, WellPose } from '../boardWellPose';
import * as THREE from 'three';
import { handTentMatrix, uprightTurnAboutYRad } from '../boardWellPose/boardWellPose.tent';
import { poseOnAnchor } from '../boardWellPose/boardWellPose.neitherPlace';
import { assignedPointerHomeKey } from '../boardWellPose/boardWellPose.assignment';
import { isPcbTierBoard } from '@/data/boardLoader';
import type { PlanKeepOut } from '../boardWellPose/boardWellPose.footprint';
import { socketPlaceholderPlan } from '../shell/shellKeepOut/shellKeepOut.box';
import {
  applyThumbUserAdjustments, assembleThumbCluster, clearThumbClusterInPlan, fingerRowsFromHome, flatThumbLadderOf,
  hasThumbTip, matrixDepthOf, seatThumbClusterOnWell, type ThumbPushSolve,
} from './fingerColumnKinematics.thumbAssembly';
import { isUserAddedSwitch, pointerHomePosition } from './fingerColumnKinematics.columnIdentity';
import type { FingerKey } from '@/data/handKinematics';
import type { LykillBoard, LykillSwitch } from '@/types/lykillBoard';
import type { KeyNode } from '@/stores/keyboardStore';
import { resolveKeyLegend } from '../keyLegendResolver';
import { keymapKeycaps, type KeymapKeycaps } from '@/data/layouts';
import { switchGeometrySpecOf } from '@/data/switchGeometry';
import { effectivePitchMm } from '@/data/keyPitch';
import { HalfKeyNodesParams, anatomicalColumnFamily } from '../fingerColumnTypes';
import {
  fingerRiderAnchors, resolveColumnHomes, resolveColumnPlacement, withFingerRidersCarried,
} from './fingerColumnKinematics.columnPlacement';
import { holdingCentreGap } from './fingerColumnKinematics.generator.centreGap';
import { hasOneBody } from '../mountToWall/mountToWall.seat';
import { applyKeyOverride } from './fingerColumnKinematics.keyOverride';
import { contentKeyOf, createKept, posedOverrides } from './fingerColumnKinematics.keptPose';
import { thumbClusterSeatOf, thumbClusterSeatShapeOf } from '@/components/viewport/thumbClusterSwap/thumbClusterSwap.marker';
import { seatedBoardOf } from '@/types/lykillBoard.welled';
import { withMatrixCells } from '../sculpted/sculptedPlate/sculptedPlate.matrixCells';
import { keyPartFieldsOf } from '../keyModels/keyModels.keyPart';
import { type PitchMm } from '@/data/keyPitch.footprints';
import { columnFingerOf, isExtendedColumn, type AnatomicalColumnType } from '@/types/keyboardTypes.anatomicalColumn';
import type { TipTarget } from '@/types/lykillSkra';
import { placeThumbCluster } from './fingerColumnKinematics.generator.thumbPush';

/** A thumb origin the hand model measured, or borrowed and scaled; any other (the chain's own) is no measured rest. */
const isMeasuredRest = (source: 'measured' | 'scaled' | 'fk' | undefined): boolean => source === 'measured' || source === 'scaled';

/**
 * One half's key nodes: the loaded board's own switches, never regenerated (renderer contract Section 1).
 * `params.boardMetadata` is the board the half is built from.
 */
export function generateHalfKeyNodes(side: 'left' | 'right', params: HalfKeyNodesParams): KeyNode[] {
  return generateLoadedBoardHalfNodes(params, params.boardMetadata, side, params.isFlat);
}

/** The authored seat of a switch: its welled seat in the well (the board the well poses is
 * `seatedBoardOf`'s), its flat seat in flat. Z is never read from the board file (renderer contract
 * Section 5). The user's move is not in it: it is laid on last. */
const flatOf = (sw: LykillSwitch): [number, number, number] => [sw.x, sw.y, 0];

/** A switch at its authored flat seat, untilted. */
const flatPoseOf = (sw: LykillSwitch): WellPose => ({
  position: flatOf(sw),
  rotation: [0, 0, sw.rotationDeg * Math.PI / 180],
});

/**
 * A loaded board's half. A board with a saved assignment is posed hand by hand from it
 * (a one-body board carries both hands); a board with none is
 * not curved, in any mode: its keys sit at their authored seats.
 *
 * The well reads every switch at its WELLED seat (`seatedBoardOf`: the board's `welled.seats`), so each
 * read of a switch's place below (`flatOf`, `flatPoseOf`, the plan keep-out's file seats, the row-from-home Y, the
 * "neither" keys' seats, the 180 degree turn, the thumb cluster's members and every read inside the column
 * placement and the hand split) is the seat. A board with no welled layout is posed from flat (the first build). A
 * file switch with no seat (added in flat after the first save) is posed from its flat seat and tagged `unseated`.
 *
 * A DELETED KEY STAYS IN THE POSE: every switch of a hand the user deleted, the file's or an added one, is a full
 * member of its column, its thumb rows or `neither` (`splitBodyByAssignedHand` puts it with the hand's switches), so
 * the pose with a key deleted is the pose with it on the board, and a delete moves no other key. The nodes of the
 * switches that are not on the board are left out: the half returned holds the keys on the board alone.
 */
function generateLoadedBoardHalfNodes(
  mergedParams: HalfKeyNodesParams, shown: LykillBoard, side: 'left' | 'right', isFlat: boolean,
): KeyNode[] {
  const board = isFlat ? shown : seatedBoardOf(shown);
  const seats = isFlat ? undefined : shown.welled?.seats;
  const unseated = (s: LykillSwitch): boolean => Boolean(seats && !seats[s.id] && !isUserAddedSwitch(s) && !thumbClusterSeatOf(s));
  const bodySwitches = board.switches.filter((s) => s.side === side || s.side === 'center');
  const hands = splitBodyByAssignedHand(board, bodySwitches, side);
  if (!hands) return unassignedHalfNodes(mergedParams, board, side, bodySwitches);
  const order = new Map(bodySwitches.map((s, i) => [s.id, i]));
  const unseatedIds = new Set(bodySwitches.filter(unseated).map((s) => s.id));
  // A KEY IN NO GROUP IS NO HAND'S: a key the assignment lists in no column, no thumb and not `neither` (a hand the
  // assignment does not carry among them) is posed by no hand. It stands where the flat layout puts it, with no
  // finger or thumb role, and the collisions bar names it (`handUnassignedGapsOf`). It takes the tent of the half's
  // hand, as an upright key of that hand (`tentNoGroupNodes`), so the half's plate carries it.
  const inGroup = hands.map(({ identity, switches }) => ({
    identity, switches: inHandOrder(switches),
  }));
  const posed = new Set(inGroup.flatMap(({ switches }) => switches.map((s) => s.id)));
  const flatSeatOf = new Map(shown.switches.map((s) => [s.id, s]));
  const ofNoGroup = bodySwitches.filter((s) => !posed.has(s.id)).map((s) => withoutRole(flatSeatOf.get(s.id) ?? s));
  // A one-body board's hands are each posed on their own, so on the flat Hand Pose each is held its file's gap off the
  // centre line afterwards (`holdingCentreGap`).
  const holdsCentreGap = isFlat && mergedParams.flatHandPose && hasOneBody(board.topology.bodies);
  const handNodes = inGroup.map(({ identity, switches }) => {
    const posed = poseAssignedHand(mergedParams, board, side, isFlat, switches, identity);
    return { hand: identity.hand, nodes: holdsCentreGap ? holdingCentreGap(posed, flatSeatOf) : posed };
  });
  const noGroupNodes = ofNoGroup.length > 0
    ? tentNoGroupNodes(unassignedHalfNodes(mergedParams, shown, side, ofNoGroup), handNodes, mergedParams.tentingAngle)
    : [];
  return [...handNodes.flatMap(({ nodes }) => nodes), ...noGroupNodes]
    .filter((n) => order.has(n.keyId))
    .map((n) => (unseatedIds.has(n.keyId) ? { ...n, unseated: true as const } : n))
    .sort((a, b) => (order.get(a.keyId) ?? 0) - (order.get(b.keyId) ?? 0));
}

/**
 * A hand's switches in the one order the pose reads them in, which no delete changes: the board's own keys as given,
 * then the keys the user added, the one nearest a board key of the hand first (by the seats `flatOf` reads; a tie
 * keeps the given order). An add stands beside its parent, so a chain of adds reads in the order it was made, and a
 * deleted key, which the hand split puts after the rest, reads where it stood (the rider rule, `fingerRiderAnchors`,
 * and a column made of added keys alone, `resolveColumnHomes`, read this order).
 */
function inHandOrder(switches: readonly LykillSwitch[]): LykillSwitch[] {
  const board = switches.filter((s) => !isUserAddedSwitch(s));
  const added = switches.filter(isUserAddedSwitch);
  if (added.length === 0) return [...switches];
  const reach = (s: LykillSwitch): number => board.reduce(
    (best, o) => Math.min(best, Math.hypot(flatOf(o)[0] - flatOf(s)[0], flatOf(o)[1] - flatOf(s)[1])), Number.POSITIVE_INFINITY,
  );
  const reachOf = new Map(added.map((s) => [s.id, reach(s)]));
  return [...board, ...added.sort((a, b) => reachOf.get(a.id)! - reachOf.get(b.id)!)];
}

/**
 * The keys in no group tented with the half's hand, as an upright key of that hand is (`tentHandNodes`): its position
 * turns with the hand about the hand's pivot, its rotation stays upright to the world (the counter-turn of the half's
 * own tent, `halfTentDeg`), and it carries the hand's tent and anchor, so the sculpted plate takes it as a lone piece of
 * the half (`handTentOf` reads one tent on the half) and the bar's no-group line stands alone. No key is read: a split
 * half has one hand; a one-body board's half has two, and the key takes the hand whose anchor stands nearer its seat
 * in plan. A hand that carries no tent (tent and tilt 0, or a flat board) leaves it as it stands.
 */
function tentNoGroupNodes(
  noGroup: KeyNode[], hands: readonly { hand: 'left' | 'right'; nodes: readonly KeyNode[] }[], halfTentDeg: number,
): KeyNode[] {
  const anchored = hands.flatMap((h) => {
    const anchor = h.nodes.find((n) => n.handAnchor)?.handAnchor;
    return anchor ? [{ hand: h.hand, anchor, tent: h.nodes.find((n) => n.handTent)?.handTent }] : [];
  });
  if (anchored.length === 0) return noGroup;
  const reach = (h: (typeof anchored)[number], n: KeyNode): number =>
    Math.hypot(h.anchor.untented.position[0] - n.position[0], h.anchor.untented.position[1] - n.position[1]);
  return noGroup.map((n) => {
    const near = anchored.reduce((best, h) => (reach(h, n) < reach(best, n) ? h : best));
    if (!near.tent) return { ...n, handAnchor: near.anchor };
    const poseTurnAboutYRad = uprightTurnAboutYRad(near.hand, halfTentDeg);
    const position = new THREE.Vector3(...n.position).applyMatrix4(handTentMatrix(near.tent));
    const own = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...n.rotation, 'XYZ'));
    const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeRotationY(poseTurnAboutYRad).multiply(own), 'XYZ');
    return stageNode({
      ...n, position: [position.x, position.y, position.z], rotation: [e.x, e.y, e.z], poseTurnAboutYRad, handTent: near.tent,
      handAnchor: near.anchor,
    }, 'tent', n);
  });
}

/** `sw` with no finger column and no thumb flag: a key in no group of the assignment. */
function withoutRole(sw: LykillSwitch): LykillSwitch {
  const plain: LykillSwitch = { ...sw };
  delete plain.anatomicalCol;
  delete plain.isThumb;
  return plain;
}

/** The settings the pose is made from: the params less the two tents and the tilt, and the saved moves the riders
 * carry, which all come after it. */
type PoseSettings = Omit<HalfKeyNodesParams, 'ergonomicsTentingDeg' | 'ergonomicsTiltDeg' | 'tentingAngle' | 'boardMoves'>;

/** One switch's node at `pose`, with its identity and legend. */
function nodeOf(
  mergedParams: PoseSettings, side: 'left' | 'right', s: LykillSwitch, pose: WellPose,
  isThumb: boolean, anatomicalCol: AnatomicalColumnType | undefined, thumbIndex: number | undefined,
  binding: string | undefined, keycaps: KeymapKeycaps | null,
): KeyNode {
  const own = mergedParams.keyOverrides[s.id];
  return {
    keyId: s.id,
    // A single-body board's `center` switches report the half they are drawn as.
    side: (s.side === 'center' ? side : s.side) as 'left' | 'right',
    col: s.col,
    row: s.row,
    position: pose.position,
    rotation: pose.rotation,
    ...keyCapUnitsOf(s, own),
    kind: s.kind,
    ...keyPartFieldsOf(s, own),
    pinsLed: s.pinsLed,
    isTrackball: false,
    isThumb,
    label: resolveKeyLegend(binding, keycaps),
    anatomicalCol,
    thumbIndex: isThumb ? thumbIndex : undefined,
    ...(isUserAddedSwitch(s) ? { userAdded: true as const } : {}),
  };
}

/**
 * A body of a board with no saved assignment, or the keys of one in no group of its assignment: flat at the authored
 * seats, identity as the switches declare it (no finger is guessed). The thumbs keep their declared T numbering and primary for the
 * legend and the user's thumb deltas; the user's key moves are laid on last.
 */
function unassignedHalfNodes(
  mergedParams: HalfKeyNodesParams, board: LykillBoard, side: 'left' | 'right', switches: LykillSwitch[],
): KeyNode[] {
  const keyOverrides = mergedParams.keyOverrides;
  const thumbs = assembleThumbCluster({
    board, side, pointerHomeKeyPos: [0, 0, 0], pointerHomeMove: [0, 0, 0], inPlan: mergedParams.isFlat,
    thumbClusterTiltDeg: mergedParams.thumbClusterTiltDeg, thumbRowStepMm: mergedParams.thumbRowStepMm,
  });
  const bindings = board.keymap?.layers[0]?.bindings;
  const keycaps = keymapKeycaps(board.keymap);
  const nodes = switches.map((s) => {
    const isThumb = Boolean(s.isThumb);
    return nodeOf(
      mergedParams, side, s, flatPoseOf(s), isThumb, isThumb ? undefined : s.anatomicalCol,
      thumbs.thumbIndexByKeyId.get(s.id), bindings?.[s.id], keycaps,
    );
  });
  const adjusted = applyThumbUserAdjustments(
    nodes, side, thumbs.primaryKeyId, mergedParams.thumbSwitchDeltas[board.id],
  );
  return adjusted.map((n) => applyKeyOverride(n, keyOverrides[n.keyId]));
}

/** A key that is neither a finger's nor a thumb's. */
const isNeither = (n: KeyNode): boolean => !n.isThumb && n.anatomicalCol === undefined;

/** A hand's pose before the user's key moves: the keys as posed (the thumb cluster's own moves in its shape, its
 * cluster move and the pose's push laid on), the keys that shape posed, every finger key's row from its column's home
 * datum, whether the well posed the hand, the middle home key as it stood before the tip offsets
 * (`middleHomeBeforeTips`), the point the tent turns about, and the hand's anchor untented (`placeThumbCluster`; on a
 * well only). */
interface HandPoseBeforeMoves {
  adjusted: KeyNode[];
  shaped: ReadonlySet<string>;
  rowFromHome: ReadonlyMap<string, number>;
  wellActive: boolean;
  tentPivot?: [number, number, number];
  anchor?: WellPose;
}

/** The poses kept (`fingerColumnKinematics.keptPose.ts`): a few states of each hand. */
const keptPoses = createKept<HandPoseBeforeMoves>(12);

/** A hand's finger matrix as placed: the plan keep-out its walks hold, its row walks (each step solved, read again by
 * every finger key) and the columns' placement; absent on a flat hand the pose does not place. */
interface KeptMatrix {
  planKeepOut: PlanKeepOut;
  rowWalks: RowWalks;
  placement: ReturnType<typeof resolveColumnPlacement> | undefined;
}

/** The finger matrices kept, by everything they are placed from: a few states of each hand. */
const keptMatrices = createKept<KeptMatrix>(12);

/** `board` without its keymap: what the pose is kept under (the keymap is no input of the pose). */
const withoutKeymap = (board: LykillBoard): LykillBoard => ({ ...board, keymap: undefined });

/**
 * One assigned hand of a body, posed (`poseHandBeforeMoves`) and the user's key moves laid on it. THE HAND IS POSED
 * ONCE and that pose stands until something it is made from changes: it is kept under everything it was made from,
 * the moves taken off first, so a key's move finds the pose it was laid on the time before. The thumb cluster's shape reads its own keys' moves, so those stay among what the pose is made from.
 * THE KEYMAP IS NOT AMONG WHAT THE POSE IS MADE FROM: a hand's primary thumb and rows come from its assignment, and the
 * keymap reaches the pose only as the legend each key prints, so the key reads the board without it and every key's
 * legend is laid on the kept pose from the board's keymap as it stands. A keymap edit poses nothing again.
 * Before the moves, each finger key the user added is carried by the saved welled move of the key it rides
 * (`fingerRiderAnchors`, `withFingerRidersCarried`; the saved moves are held back from the pose, as the tent is).
 * After the legends and the moves: the tent, about the pose's own centre key (the pose is not handed the tent, so
 * a tent change poses nothing again), and every finger key's place in the hand's matrix. On a well every key carries
 * the hand's anchor, untented and with the tent laid on (`KeyNode.handAnchor`).
 */
function poseAssignedHand(
  mergedParams: HalfKeyNodesParams, board: LykillBoard, side: 'left' | 'right', isFlat: boolean,
  handSwitches: LykillSwitch[], assigned: AssignedHandIdentity,
): KeyNode[] {
  const keyOverrides = mergedParams.keyOverrides;
  const thumbIds = new Set(handSwitches.filter((s) => assignedKeyRole(assigned, s).role === 'thumb').map((s) => s.id));
  // The tent and the riders' carry come after the pose: the two tents, the tilt and the saved moves are held back from
  // it, so a change finds the pose kept.
  const { ergonomicsTentingDeg, ergonomicsTiltDeg, tentingAngle, boardMoves, ...settings } = mergedParams;
  const posedFrom: PoseSettings = {
    ...settings, boardMetadata: withoutKeymap(settings.boardMetadata), keyOverrides: posedOverrides(keyOverrides, thumbIds),
  };
  const pose = (): HandPoseBeforeMoves => poseHandBeforeMoves(posedFrom, board, side, isFlat, handSwitches, assigned);
  const key = contentKeyOf([posedFrom, withoutKeymap(board), side, isFlat, handSwitches, assigned]);
  const { adjusted, shaped, rowFromHome, wellActive, tentPivot, anchor } = key === null ? pose() : keptPoses.take(key, pose);
  // The legends, from the keymap, which the pose was not handed.
  const bindings = board.keymap?.layers[0]?.bindings;
  const keycaps = keymapKeycaps(board.keymap);
  const lettered = adjusted.map((n) => ({ ...n, label: resolveKeyLegend(bindings?.[n.keyId], keycaps) }));
  // A finger key the user added rides a key of its column, carried by that key's saved welled move, its own on top.
  const carried = withFingerRidersCarried(lettered, fingerRiderAnchors(assigned, handSwitches, flatOf), boardMoves);
  const posed = carried.map((n) => (shaped.has(n.keyId) ? n : applyKeyOverride(n, keyOverrides[n.keyId])));
  // A "neither" key stays upright to the world through the ergonomics tent and the half's own (wedge) tent.
  const tented = wellActive
    ? tentHandNodes(posed, adjusted, assigned, assigned.hand, ergonomicsTentingDeg, ergonomicsTiltDeg, { is: isNeither, halfTentDeg: tentingAngle }, tentPivot)
    : posed;
  // The anchor rides the hand's tent rigidly, as a finger key does.
  const handAnchor = wellActive && anchor ? {
    hand: assigned.hand, untented: anchor,
    drawn: tentPoses([anchor], tentPivotOf(adjusted, assigned, tentPivot), assigned.hand, ergonomicsTentingDeg, ergonomicsTiltDeg)[0],
  } : undefined;
  const anchored = handAnchor ? tented.map((n) => ({ ...n, handAnchor })) : tented;
  return withMatrixCells(anchored, assigned.hand, assigned.homeKeyOf, rowFromHome);
}

/**
 * The pose of one assigned hand of a body before the user's key moves: every key's finger column, thumb membership, thumb order and rows,
 * primary thumb and each column's home key come from `assigned`, and the hand is posed as `assigned.hand` (a one-body board's right hand mirrored like a
 * right half). The well (Ergonomic mode) supplies the out-of-plane part, then the thumb cluster's seat (its drop and
 * the hand's own move), the thumb moves, and the pose's push along the thumb's line over the cluster with them, in that
 * order (`placeThumbCluster`). A flat board with the Hand Pose on takes the same
 * column placement and thumb assembly in plan alone (`inPlan`: the columns' X and Y; the file's own thumb cluster,
 * cleared from the fingers and moved by the hand's ladder before the thumb moves; no height, tilt or roll); with it
 * off, or for a hand the pose does not place, the authored seat.
 *
 * `handSwitches` holds the hand's switches, the ones the user deleted among them, in the hand's order
 * (`inHandOrder`); a node comes back for each (the caller drops the deleted ones). Every stage reads a deleted key as
 * it reads a key on the board.
 *
 * Every finger key comes back with its place in the hand's matrix (`withMatrixCells`), in flat too: its column the
 * one resolved here, its row counted from the column's home key as posed, or, in a column with no home key among its
 * keys, the row counted here from the column's home datum (`fingerRowsFromHome` with the placement's `columnHomeY`). A
 * key's id is never read for its row.
 */
function poseHandBeforeMoves(
  mergedParams: PoseSettings, board: LykillBoard, side: 'left' | 'right', isFlat: boolean,
  handSwitches: LykillSwitch[], assigned: AssignedHandIdentity,
): HandPoseBeforeMoves {
  const hand = assigned.hand;
  const keyOverrides = mergedParams.keyOverrides;

  // The pointer's own home key: every column's row reach and the thumb cluster's placement measure
  // against this one key, at its place in the file (`pointerHomePosition`). The origin only for a hand
  // with no finger home key.
  const pointerHomeKeyPos = pointerHomePosition(assigned, handSwitches) ?? [0, 0, 0];

  // THE FLAT GATE. A flat board has a starting position, the one its file draws, and is left at it until the user
  // turns the Hand Pose on (`flatHandPose`): off, nothing of the pose runs on it (no column offset, no thumb, no
  // clearance push, no drop) and every key stands where the file puts it. On, the hand applies in plan alone
  // (`inPlan`), to a board and hand it may pose: never a PCB board (a fixed board, known by its tier, whatever the
  // mode), and only a hand whose assignment names its pointer home key, the datum the columns measure from. The thumb
  // is placed in plan from its primary thumb key alone. A flat hand the pose does not place keeps every key at its
  // place in the file; with the Hand Pose on the collisions bar names the missing key (`flatPoseGapsOf`).
  const handInPlan = isFlat && mergedParams.flatHandPose && !isPcbTierBoard(board.id)
    && assignedPointerHomeKey(assigned, handSwitches) !== undefined ? mergedParams.handKinematics : undefined;
  const inPlan = handInPlan !== undefined;
  const thumbPlaced = !isFlat || (inPlan && assigned.primaryThumb !== undefined);

  // The switch/cap stack datum, from the same spec `keyModels.switchAndKeycap.tsx` reads for its
  // mount offset, so the clearance solves and the render agree.
  const capDatumLiftMm = mergedParams.useStandardPcb
    ? switchGeometrySpecOf(mergedParams.switchType).glbModelOriginOffsetZMm
    : 0;
  // The keep-out box follows the selected switch and keycap (never the socket), in the column
  // model, the row block and the thumb clearance alike.
  const keepOutSelection = {
    switchType: mergedParams.switchType,
    keycapProfile: mergedParams.keycapProfile,
    useStandardPcb: mergedParams.useStandardPcb,
  };
  const keepOutSpec = resolveKeepOutSpec(keepOutSelection);
  // THE FINGER MATRIX, placed once and kept under everything it is placed from (`keptMatrices`): a move of a thumb key,
  // which the cluster's shape reads, poses the hand again and finds the matrix as it stood.
  const matrix = (): KeptMatrix => {
    // Every pair's placeholder footprints held apart in plan, in the row, column and cluster walks alike: the
    // board's socket's placeholder, and every board key's seat in the file (a pair the file puts closer than the web
    // minimum is held at its file gap; a user-added key has no seat there).
    const planKeepOut: PlanKeepOut = {
      plan: socketPlaceholderPlan(mergedParams.switchType, mergedParams.socketVariant),
      fileSeats: new Map(handSwitches.filter((s) => !isUserAddedSwitch(s))
        .map((s) => [s.id, { x: s.x, y: s.y, rotZRad: (s.rotationDeg * Math.PI) / 180 }])),
    };
    // The hand's row walks: the column model's rows and every finger key's are one walk, each step solved once.
    const rowWalks = new RowWalks();
    // Per-column zeroing, X/Y placement and the column clearance walk, once per hand: a welled hand's, or a flat
    // hand's in plan. A flat hand the pose does not place reads its columns' home datums alone, for its rows.
    const placement = isFlat && !inPlan ? undefined : resolveColumnPlacement(
      assigned, handSwitches, flatOf, pointerHomeKeyPos, mergedParams.handKinematics,
      inPlan,
      planKeepOut,
      mergedParams.heightDisparityScale,
      mergedParams.staggerDisparityScale,
      capDatumLiftMm,
      mergedParams.columnGapMm,
      mergedParams.hRef,
      mergedParams.rowGapMm,
      keepOutSelection,
      mergedParams,
      rowWalks,
    );
    return { planKeepOut, rowWalks, placement };
  };
  const matrixKey = contentKeyOf([
    assigned, handSwitches, isFlat, inPlan, mergedParams.handKinematics, keepOutSelection, mergedParams.socketVariant,
    mergedParams.heightDisparityScale, mergedParams.staggerDisparityScale, mergedParams.columnGapMm, mergedParams.hRef,
    mergedParams.rowGapMm, mergedParams.fingerArcOffsetDeg, mergedParams.fingerSplayDeg, mergedParams.extendedSplayDeg,
    mergedParams.tipOffsets,
  ]);
  const { planKeepOut, rowWalks, placement } = matrixKey === null ? matrix() : keptMatrices.take(matrixKey, matrix);
  const { columnHomeY, homeGivenAway } = placement ?? resolveColumnHomes(assigned, handSwitches, flatOf, pointerHomeKeyPos);

  const wellParams: WellParams | undefined = placement && {
    capDatumLiftMm,
    keepOutSpec,
    planKeepOut,
    rowGapMm: mergedParams.rowGapMm,
    handKinematics: mergedParams.handKinematics,
    hRef: mergedParams.hRef,
    pointerHomeKeyY: pointerHomeKeyPos[1],
    columnRowYs: placement.columnRowYs,
    columnHomeY,
    nativeHomeYShift: placement.nativeHomeYShift,
    nativeHomeXShift: placement.nativeHomeXShift,
    columnXOffsetMm: placement.columnXOffsetMm,
    columnYOffsetMm: placement.columnYOffsetMm,
    columnWalkTrace: placement.columnWalkTrace,
    heightDisparityScale: mergedParams.heightDisparityScale,
    staggerDisparityScale: mergedParams.staggerDisparityScale,
    fingerArcOffsetDeg: mergedParams.fingerArcOffsetDeg,
    tipOffsets: mergedParams.tipOffsets,
    columnSplayTurn: placement.columnSplayTurn, extendedOwnMove: placement.extendedOwnMove,
    extendedKeyTurn: placement.extendedKeyTurn,
    rowWalks,
  };
  // The well poses a welled hand's finger keys; a flat hand's are posed in plan by the same placement
  // (`evaluatePlanPose`), or not at all.
  const well = !isFlat && wellParams && isWellActive(wellParams) ? wellParams : undefined;
  const plan = inPlan ? wellParams : undefined;
  const wellActive = well !== undefined;

  // The thumb cluster: primary key, T numbering and every thumb key's placed pose, once per hand
  // looked up per key below. The cluster is one rigid shape carrying the per-key adjustments; they are not
  // laid on the posed thumbs again below. A swapped-in cluster is placed from its file's full shape, which its
  // keys carry.
  const seatShape = thumbClusterSeatShapeOf(handSwitches);
  const pointerHomeMove = well ? pointerHomeMoveOf(well, assigned, handSwitches, pointerHomeKeyPos, hand) : [0, 0, 0] as const;
  const thumbAssembly = assembleThumbCluster({
    board,
    side: hand,
    assigned: { switches: handSwitches, ...assignedThumbCluster(assigned, handSwitches), seatShape },
    pointerHomeKeyPos,
    pointerHomeMove,
    // Undefined for a hand whose thumb the pose does not place: no thumb pose is placed. On a well the thumb tip's
    // placement; in plan the hand's ladder off the file's own cluster.
    thumbPlacement: thumbPlaced && !isFlat ? mergedParams.handKinematics?.thumb.placement : undefined,
    matrixDepthMm: matrixDepthOf(assigned, handSwitches),
    inPlan: isFlat,
    planLadderMm: thumbPlaced && handInPlan ? flatThumbLadderOf(handInPlan, hand) : undefined,
    thumbClusterTiltDeg: mergedParams.thumbClusterTiltDeg,
    thumbRowStepMm: mergedParams.thumbRowStepMm,
    tipOffset: mergedParams.tipOffsets.digits.thumb,
    // A thumb rest the hand model has only from its chain: on a well its origin is the chain's, in plan no thumb tip
    // to step the ladder by.
    thumbRestUnknown: thumbPlaced && (isFlat
      ? handInPlan !== undefined && !hasThumbTip(handInPlan)
      : !isMeasuredRest(mergedParams.handKinematics?.thumb.placement.originSource)),
    keyAdjustments: { switches: mergedParams.thumbSwitchDeltas[board.id]?.switches, keyOverrides },
  });

  const bindings = board.keymap?.layers[0]?.bindings;
  const keycaps = keymapKeycaps(board.keymap);
  const switchOf = new Map(handSwitches.map((s) => [s.id, s]));

  const halfNodes: KeyNode[] = handSwitches.map((s) => {
    const role = assignedKeyRole(assigned, s);
    const isThumb = role.role === 'thumb';
    const anatomicalCol = role.role === 'finger' ? role.anatomicalCol : undefined;
    const [flatX, flatY, flatZ] = flatOf(s);
    // The pose reads the rotation modulo 180 (a 180 degree turn); the remainder is added back below.
    const flatRotZ = poseRotZRad(s.rotationDeg);
    const thumbPose = isThumb ? thumbAssembly.poses.get(s.id) : undefined;
    // The key's stage record, written as the pose runs (the well's stages in `evaluateWellPose`).
    const flatPose: WellPose = { position: [flatX, flatY, flatZ], rotation: [0, 0, flatRotZ] };
    const trace: PoseStageRecord = {};
    // A finger key takes the well, or on a flat board the hand in plan; a "neither" key sits flat (its
    // place on the anchor, or its height, is set below). The matrix col/row arguments are unread for a key with an anatomical column.
    const fingerPose = (): WellPose => {
      if (!anatomicalCol) return flatPose;
      const finger = anatomicalColumnFamily(anatomicalCol) as FingerKey;
      if (well) return evaluateWellPose(flatX, flatY, flatZ, flatRotZ, 0, 0, well, hand, finger, anatomicalCol, s.id, trace);
      return plan ? evaluatePlanPose(flatX, flatY, flatZ, flatRotZ, plan, hand, finger, anatomicalCol) : flatPose;
    };
    const pose = thumbPose ?? fingerPose();
    // A posed thumb: its primary on the tip (`anchor`; in plan its seat in the file), then the cluster laid on it
    // (`shape`).
    if (thumbPose) {
      const tip = thumbAssembly.anchor?.primaryKeyId === s.id ? thumbAssembly.anchor.pose : undefined;
      writeStage(trace, 'shape', tip ? writeStage(trace, 'anchor', flatPose, tip) : flatPose, thumbPose);
    }
    // The fingertip dots: each finger column's home key and, on a well, the primary thumb, where the pose places them.
    const tipDot: TipTarget | undefined = anatomicalCol && (well || plan) && assigned.homeKeyOf.get(anatomicalCol) === s.id
      ? (isExtendedColumn(anatomicalCol) ? anatomicalCol : columnFingerOf(anatomicalCol))
      : isThumb && well && thumbPose && s.id === thumbAssembly.primaryKeyId ? 'thumb' : undefined;
    const node = {
      ...nodeOf(mergedParams, side, s, pose, isThumb, anatomicalCol, thumbAssembly.thumbIndexByKeyId.get(s.id), bindings?.[s.id], keycaps),
      ...(tipDot ? { tipDot } : {}),
    };
    // An extended key's meeting edge (Edge Meet), its `extendedTurn` stage's reading: the plate check
    // prints it, the collisions bar names a key one of Edge Meet's searches placed at its limit (`poseLimitsOf`).
    const meet = well ? placement?.extendedKeyReading[s.id] : undefined;
    const meetFirst = meet && (({ parentKeyId, ...rest }) => ({ parentKeyId, ...rest }))(meet);
    const poseTrace = meetFirst ? withReading(trace, 'extendedTurn', meetFirst, pose) : trace;
    return Object.keys(poseTrace).length > 0 ? { ...node, poseTrace } : node;
  });
  // The posed cluster seated against the finger well (on a well its drop and the hand's own move; in plan pushed in
  // board -Y and moved by the hand's ladder); the "neither" keys are not finger keys and take no part in it. Then the
  // hand's anchor and the neither keys on it (or, with no place, at the facing-edge rule's height), then the user's
  // thumb moves and, on a well, the pose's push over the cluster with them (`placeThumbCluster`). The rows from home
  // are counted among the finger keys, from each column's home datum.
  const rowFromHome = fingerRowsFromHome(
    halfNodes.flatMap((n) => (n.anatomicalCol
      ? [{ keyId: n.keyId, column: n.anatomicalCol, y: flatOf(switchOf.get(n.keyId)!)[1] }]
      : [])),
    columnHomeY, homeGivenAway,
  );
  // The seat and the push write the cluster's `drop`, `clearance` and `planKeepOut` stages.
  const clusterKeys = halfNodes.filter((n) => !isNeither(n));
  const seated: { nodes: KeyNode[]; push?: ThumbPushSolve } = well
    ? seatThumbClusterOnWell(clusterKeys, thumbAssembly, capDatumLiftMm, rowFromHome, keepOutSpec, planKeepOut)
    : clearThumbClusterInPlan(clusterKeys, thumbAssembly, capDatumLiftMm, rowFromHome, keepOutSpec, planKeepOut);
  const fromFile = new Set(seatShape?.keys.filter((k) => thumbAssembly.poses.has(k.keyId)).map((k) => k.keyId));
  // The thumb's line starts at the posed pointer home key, as the bar's Push clear reads it.
  const pointerHome = halfNodes.find((n) => n.tipDot === 'pointer')?.position
    ?? [0, 1, 2].map((i) => pointerHomeKeyPos[i] + pointerHomeMove[i]) as [number, number, number];
  // The hand's anchor, on a well: the thumb cluster's default placement, which a neither key with a place rides.
  const { nodes: cluster, anchor } = placeThumbCluster({
    hand, assembly: thumbAssembly, seated, well: well !== undefined, switchOf, fromFile, pointerHome,
    moves: mergedParams.thumbSwitchDeltas[board.id],
  });
  const neitherNodes = halfNodes.filter(isNeither);
  // A "neither" key with a place stands on the anchor at it (its `anchor` stage), its full turn in the place; one with
  // none is seated by the facing-edge rule (its `shape` stage), the place a Save writes.
  const places = mergedParams.neitherPlaces;
  const riding = new Set(anchor ? neitherNodes.filter((n) => places[n.keyId]).map((n) => n.keyId) : []);
  const ruled = neitherNodes.filter((n) => !riding.has(n.keyId));
  const seatedByRule = well
    ? seatNeitherKeys(ruled, cluster, switchOf, capDatumLiftMm + keepOutSpec.capTopZMm, keepOutSpec.capTopWidthMm,
      { x: keepOutSpec.pitchXMm, y: keepOutSpec.pitchYMm }, effectivePitchMm(mergedParams.switchType, mergedParams.keycapProfile))
      .map((n, i) => stageNode(n, 'shape', ruled[i]))
    : ruled;
  const onAnchor = anchor
    ? neitherNodes.filter((n) => riding.has(n.keyId)).map((n) => stageNode({ ...n, ...poseOnAnchor(anchor, places[n.keyId]) }, 'anchor', n))
    : [];
  // A 180 degree turn: the half turns the pose did not read, about each key's own normal, in place --
  // the full rotation reaches what draws the switch, socket and cap. A key posed from a cluster file's
  // shape, or standing on its place on the anchor, already carries its full rotation.
  // The turn is a key's own, after every move: it commutes with the moves laid before it.
  const adjusted = [...cluster, ...seatedByRule, ...onAnchor].map((n) => {
    const turn = fromFile.has(n.keyId) || riding.has(n.keyId) ? 0 : flipTurnRad(switchOf.get(n.keyId)!.rotationDeg);
    return turn === 0 ? n : {
      ...n, rotation: [n.rotation[0], n.rotation[1], n.rotation[2] + turn] as [number, number, number],
      ...(n.poseTrace ? { poseTrace: turnStages(n.poseTrace, turn) } : {}),
    };
  });
  const shaped = new Set(thumbAssembly.poses.keys());
  const tentPivot = well && placement ? middleHomeBeforeTips(well, placement.columnXOffsetUnspreadMm, assigned, switchOf, hand) : undefined;
  return { adjusted, shaped, rowFromHome, wellActive, ...(tentPivot ? { tentPivot } : {}), ...(anchor ? { anchor } : {}) };
}

/**
 * How far the well carries the pointer home key from its place in the file: the key posed as the well poses it, its tip
 * offset included (the pointer's own and any push from a neighbour's), less where it stands flat. The thumb cluster's
 * anchor follows the key so placed: the hand's thumb home is measured against it. A hand whose assignment names no
 * pointer home key has the slot `pointerHomePosition` derives, posed as the pointer column's.
 */
function pointerHomeMoveOf(
  well: WellParams, assigned: AssignedHandIdentity,
  handSwitches: readonly LykillSwitch[], home: [number, number, number], hand: 'left' | 'right',
): [number, number, number] {
  const key = assignedPointerHomeKey(assigned, handSwitches);
  const role = key ? assignedKeyRole(assigned, key) : undefined;
  const anatomicalCol: AnatomicalColumnType = role?.role === 'finger' ? role.anatomicalCol : 'po';
  const finger = anatomicalColumnFamily(anatomicalCol) as FingerKey;
  const posed = evaluateWellPose(
    home[0], home[1], home[2], key ? poseRotZRad(key.rotationDeg) : 0, 0, 0, well, hand, finger, anatomicalCol, key?.id,
  ).position;
  return [posed[0] - home[0], posed[1] - home[1], posed[2] - home[2]];
}

/**
 * The middle finger's home key as the well places it with no tip offset (every column at its X with no spread of its
 * own, `columnXOffsetUnspreadMm`): a tip offset moves its own column, never the point the tent turns about. Undefined
 * when the hand has no tip offset (the key as posed is that point) or no home key in its middle column.
 */
function middleHomeBeforeTips(
  well: WellParams, columnXOffsetUnspreadMm: Record<string, number>, assigned: AssignedHandIdentity,
  switchOf: ReadonlyMap<string, LykillSwitch>, hand: 'left' | 'right',
): [number, number, number] | undefined {
  if (!hasTipOffsets(well.tipOffsets)) return undefined;
  const homeId = assigned.homeKeyOf.get('mi');
  const home = homeId === undefined ? undefined : switchOf.get(homeId);
  if (!home) return undefined;
  const role = assignedKeyRole(assigned, home);
  if (role.role !== 'finger' || role.anatomicalCol !== 'mi') return undefined;
  const [x, y, z] = flatOf(home);
  // The column's splay turns it about its home key where the walk placed it; with the column at its X with no spread,
  // the turn is taken about the key there, so the splay leaves the key where it stands.
  const splay = well.columnSplayTurn.mi;
  const dxMm = (columnXOffsetUnspreadMm.mi ?? 0) - (well.columnXOffsetMm.mi ?? 0);
  const columnSplayTurn = splay && dxMm !== 0
    ? { ...well.columnSplayTurn, mi: offsetTurn(splay, [dxMm, 0, 0]) }
    : well.columnSplayTurn;
  const before: WellParams = { ...well, tipOffsets: NO_TIP_OFFSETS, columnXOffsetMm: columnXOffsetUnspreadMm, columnSplayTurn };
  return evaluateWellPose(x, y, z, poseRotZRad(home.rotationDeg), 0, 0, before, hand, 'middle', 'mi', home.id).position;
}

/**
 * A stored pose's nodes (one body's, each at the pose its file stores) with every finger key's place in its hand's
 * matrix (`withMatrixCells`), hand by hand from the board's assignment; the nodes as they are on a board with none.
 * `bodySwitches` are the body's switches at their places in the file; the ones the user deleted are members of their
 * columns, as the well reads them (`splitBodyByAssignedHand`). A column's home datum is the well's
 * (`resolveColumnHomes`), read at the file's places: a column with no home key among its keys (a column added in the
 * app) counts its rows from it, as on a board the well poses.
 */
export function withStoredPoseMatrixCells(
  nodes: KeyNode[], board: LykillBoard, bodySwitches: readonly LykillSwitch[], side: 'left' | 'right',
): KeyNode[] {
  return (splitBodyByAssignedHand(board, bodySwitches, side) ?? []).reduce((placed, { identity, switches }) => {
    const handSwitches = inHandOrder(switches);
    const { fingers, columnHomeY, homeGivenAway } = resolveColumnHomes(
      identity, handSwitches, flatOf, pointerHomePosition(identity, handSwitches) ?? [0, 0, 0],
    );
    const rowFromHome = fingerRowsFromHome(
      fingers.map(({ sw, anatomicalCol }) => ({ keyId: sw.id, column: anatomicalCol, y: flatOf(sw)[1] })), columnHomeY, homeGivenAway,
    );
    return withMatrixCells(placed, identity.hand, identity.homeKeyOf, rowFromHome);
  }, nodes);
}

/**
 * Ergonomics tenting, the last step of a curved hand's pose: every key of the hand and the
 * point its thumb cluster's move turns about are turned as one rigid piece through the matrix's centre key, the middle
 * finger's home key as posed in its column before the tip offsets, on the board or deleted (`nodes` holds both): the tent about board Y, the
 * inner side up, then the tilt about board X, the far edge up. A hand with no such key posed there (no middle column, or its place in the middle column holds no posed key) turns about the mean of its finger keys, the deleted ones among them.
 * The point it turns about is read from `beforeMoves`, the same keys before the user's own moves were laid on them: a
 * key the user moved never moves the piece.
 * A "neither" key (`upright`) moves with the piece but stays upright to the world (`tentPoses`).
 */
function tentHandNodes(
  nodes: KeyNode[], beforeMoves: readonly KeyNode[], assigned: AssignedHandIdentity, hand: 'left' | 'right', tentDeg: number,
  tiltDeg: number, upright: { is: (n: KeyNode) => boolean; halfTentDeg: number },
  /** The middle home key as it stood before the tip offsets (`middleHomeBeforeTips`); absent: as posed. */
  homeBeforeTips?: [number, number, number],
): KeyNode[] {
  if ((tentDeg === 0 && tiltDeg === 0 && upright.halfTentDeg === 0) || nodes.length === 0) return nodes;
  const pivot = tentPivotOf(beforeMoves, assigned, homeBeforeTips);
  // An upright key carries the turn `tentPoses` gave it (the counter-turn), not the hand's tent.
  const poseTurnAboutYRad = uprightTurnAboutYRad(hand, upright.halfTentDeg);
  // Each key's `tent` stage (`tentPoses` keeps the order).
  const tilted = tentPoses(nodes, pivot, hand, tentDeg, tiltDeg, upright)
    .map((n, i) => stageNode(upright.is(n) ? { ...n, poseTurnAboutYRad } : n, 'tent', nodes[i]));
  if (tentDeg === 0 && tiltDeg === 0) return tilted;
  // Each key carries the turn, so the sculpted plate is built in the hand's frame and turned back by it.
  const handTent = makeHandTent(hand, tentDeg, tiltDeg, pivot);
  return tilted.map((n) => (n.thumbClusterPivot
    ? { ...n, handTent, thumbClusterPivot: tentPoint(n.thumbClusterPivot, pivot, hand, tentDeg, tiltDeg) }
    : { ...n, handTent }));
}

/** The point a hand's tent turns about (`tentHandNodes`), read from the keys before the user's own moves. */
function tentPivotOf(
  beforeMoves: readonly KeyNode[], assigned: AssignedHandIdentity, homeBeforeTips: [number, number, number] | undefined,
): [number, number, number] {
  const home = beforeMoves.find((n) => n.keyId === assigned.homeKeyOf.get('mi') && n.anatomicalCol === 'mi');
  if (home) return homeBeforeTips ?? home.position;
  const fingers = beforeMoves.filter((n) => n.anatomicalCol !== undefined);
  const around = fingers.length > 0 ? fingers : beforeMoves;
  const mean = (axis: 0 | 1 | 2): number => around.reduce((sum, n) => sum + n.position[axis], 0) / around.length;
  return [mean(0), mean(1), mean(2)];
}

/**
 * Each "neither" key with no place on the anchor flat, at its own X/Y, at the height the table beside it gives
 * (`solveNeitherHeights`), measured against the hand's placed FINGER keys only, the matrix (the rule reads the flat
 * layout; a thumb key never enters it, so moving a thumb key or the cluster does not change a "neither" key's height).
 * The landing place of a key made neither: the next Save writes it as the key's place on the anchor, read no more.
 */
function seatNeitherKeys(
  neitherNodes: KeyNode[], placed: KeyNode[], switchOf: ReadonlyMap<string, LykillSwitch>,
  topZMm: number, capTopWidthMm: number, capPitch: PitchMm, pitch: PitchMm,
): KeyNode[] {
  // The board's own finger keys, each at 1u as the walks box it: a finger key added, resized or given its own part
  // moves no "neither" key.
  const curved: CurvedKeyRef[] = placed.filter((n) => n.anatomicalCol !== undefined && !n.userAdded).map((n) => {
    const s = switchOf.get(n.keyId)!;
    return {
      keyId: n.keyId, x: s.x, y: s.y, rotZRad: poseRotZRad(s.rotationDeg),
      unitWidth: 1, unitHeight: 1, pose: { position: n.position, rotation: n.rotation },
    };
  });
  const heights = solveNeitherHeights({
    neither: neitherNodes.map((n) => ({ keyId: n.keyId, x: switchOf.get(n.keyId)!.x, y: switchOf.get(n.keyId)!.y })),
    curved,
    pitch,
    topZMm,
    capTopWidthMm,
    capPitch,
  });
  return neitherNodes.map((n) => {
    const z = heights.get(n.keyId);
    return z === undefined ? n : { ...n, position: [n.position[0], n.position[1], z] as [number, number, number] };
  });
}
