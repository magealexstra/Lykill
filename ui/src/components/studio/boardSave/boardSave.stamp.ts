/**
 * boardSave.stamp -- THE DEFAULTS the saved moves are measured from, and the stamps a Save writes on them.
 *
 * A move's default is where the pose puts its key (or its cluster) before any saved move, untented, in the half's
 * frame, at the hand in hand: a finger key's is the welled pose with every finger key's move taken off
 * (`fingerDefaultsOf`), a Hand Pose key's the flat plan pose with every Hand Pose move taken off
 * (`handPoseDefaultsOf`), and a thumb cluster's its pivot and each thumb switch's its shape stage, as the thumb assembly
 * gives them (`thumbMoveDefaultsOf`), the switch's carried by the cluster's translation after the shape (`thumbDefaultsOf`). The defaults are read from the pose the user sees (the state as it stands), so what a Save
 * stamps is what the moves were laid on.
 *
 * A Save stamps every move it writes into the active hand's set with its default (`stampedMovesOf`) and stamps the set
 * with the hand they were read at (`handStampOf`, `LykillHandSet.stamp`). A neither key is written as its place on its hand's anchor, stamped
 * with that anchor (`boardSave.neither.ts`), never as a welled move. A move whose key the pose does not give (a deleted
 * key) keeps the stamp its file carried.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { fileSetsPose, type LykillBoard, type LykillStampedKeyMove, type LykillStampPose, type LykillThumbMoves } from '@/types/lykillBoard';
import { HAND_STAMP_FIELDS, type LykillHandStamp } from '@/types/lykillBoard.stamp';
import type { HandSetDeltas } from '@/types/lykillBoard.handSets';
import { SKRA_FACT_KEYS, type SkraFacts } from '@/types/lykillSkra';
import { effectiveDisparity } from '@/components/viewport/boardWellPose/boardWellPose.disparity';
import { effectiveOffsets } from '@/components/viewport/boardWellPose/boardWellPose.tipOffset';
import type { KeyNode } from '@/types/keyboardTypes';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import type { LykillKeyAdjustment } from '@/types/lykillBoard';
import type { ThumbBoardAdjustments } from '@/types/keyboardTypes.thumbDeltas';
import { resolveRenderBoard, resolveShownBoard } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { resolvePrimaryThumbKeys } from '@/components/viewport/fingerColumnKinematics/fingerColumnKinematics.thumbAssembly/fingerColumnKinematics.thumbAssembly.members';
import { overrideWithoutMoves } from '@/stores/keyboardStore/selectionActions/selectionActions.boardAdjustments';
import { withShownAssignment } from '@/stores/keyboardStore/keyboardStore.assignmentEdits';
import { wellRefusalLineOf } from '@/stores/keyboardStore/keyboardStore.wellRefusal';
import { isPcbTierBoard } from '@/data/boardLoader';
import { stampOf } from '@/stores/keyboardStore/keyboardStore.moveCompose';
import { solveHandKinematicsFromBiometrics } from '@/data/handKinematics';
import { resolveEffectiveBiometrics } from '@/data/handBiometrics.layering';
import { buildShownHalfNodes } from '@/components/viewport/KeyboardCanvas/KeyboardCanvas.keyNodes';
import { thumbMoveDefaultsOf } from '@/components/viewport/fingerColumnKinematics/fingerColumnKinematics.thumbAssembly/fingerColumnKinematics.thumbAssembly.stamp';
import { nearestSizeOfHandLength } from '@/stores/keyboardStore/keyboardStore.biometricActions';
import { welledNodesOf } from './boardSave.riderMoves';

/**
 * THE STAMP OF THE HAND the pose stands at in `state` (`LykillHandStamp`, a copy, its fields in the file's order):
 * everything the pose reads from the hand. The size (a preset's own; a custom hand's, the preset nearest its hand
 * length, the one its missing measurements are taken from), the profile's facts as values, the measurements, the gaps,
 * and the scales, arc offsets, splays and tip offsets as the pose reads them (the Disparity and Offsets switches laid
 * on the values). It names no profile: the set's id does. The one builder of a stamp: a Save writes it into the set,
 * and the load's holds compare a set's stamp with it (`sameHandStamp`) to tell a changed hand.
 */
export function handStampOf(state: KeyboardState): LykillHandStamp {
  const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  const disparity = effectiveDisparity(state);
  const offsets = effectiveOffsets(state);
  const facts: LykillHandStamp['facts'] = {};
  for (const key of SKRA_FACT_KEYS) {
    const fact = state.skraFacts[key];
    if (fact) facts[key] = fact.value;
  }
  const stamp: LykillHandStamp = {
    handSizePreset: state.handSizePreset,
    size: state.handSizePreset === 'custom' ? nearestSizeOfHandLength(state.biometrics.handLength) : state.handSizePreset,
    facts,
    biometrics: copy(state.biometrics),
    ...(state.restingTipOverrides ? { restingTipOverrides: copy(state.restingTipOverrides) } : {}),
    rowGapMm: state.rowGapMm,
    columnGapMm: state.columnGapMm,
    heightDisparityScale: disparity.heightDisparityScale,
    staggerDisparityScale: disparity.staggerDisparityScale,
    fingerArcOffsetDeg: copy(offsets.fingerArcOffsetDeg) as LykillHandStamp['fingerArcOffsetDeg'],
    fingerSplayDeg: copy(offsets.fingerSplayDeg) as LykillHandStamp['fingerSplayDeg'],
    extendedSplayDeg: copy(offsets.extendedSplayDeg),
    tipOffsets: copy(offsets.tipOffsets) as LykillHandStamp['tipOffsets'],
  };
  return Object.fromEntries(HAND_STAMP_FIELDS.flatMap((f) => (stamp[f] === undefined ? [] : [[f, stamp[f]]]))) as unknown as LykillHandStamp;
}

/**
 * `state` at the hand `stamp` records: its fields laid on (the Disparity and Offsets switches on, since the stamp holds
 * the values as the pose read them; its facts as entered values), and the hand's kinematics solved from them as the
 * store solves them (layered resting tips). Every other field of `state` stands. The one posing
 * state of a stamp: the Save's promote and the load's holds of the moves, the neither places and the part seats.
 */
export function stateAtHand(state: KeyboardState, stamp: LykillHandStamp): KeyboardState {
  const skraFacts = Object.fromEntries(SKRA_FACT_KEYS.map((key) => {
    const value = stamp.facts[key];
    return [key, value === undefined ? null : { value, entry: state.skraFacts[key]?.entry ?? 'measured' }];
  })) as SkraFacts;
  const effective = resolveEffectiveBiometrics(stamp.handSizePreset, stamp.biometrics, stamp.restingTipOverrides);
  return {
    ...state,
    handSizePreset: stamp.handSizePreset,
    biometrics: stamp.biometrics,
    restingTipOverrides: stamp.restingTipOverrides,
    skraFacts,
    rowGapMm: stamp.rowGapMm,
    columnGapMm: stamp.columnGapMm,
    disparityOn: true,
    heightDisparityScale: stamp.heightDisparityScale,
    staggerDisparityScale: stamp.staggerDisparityScale,
    offsetsEnabled: true,
    fingerArcOffsetDeg: stamp.fingerArcOffsetDeg,
    fingerSplayDeg: stamp.fingerSplayDeg,
    extendedSplayDeg: stamp.extendedSplayDeg,
    tipOffsets: stamp.tipOffsets,
    handKinematics: solveHandKinematicsFromBiometrics(stamp.biometrics, effective.restingTip, effective.thumbSource),
  };
}

/** The keys of `board`'s neither groups, as the session shows its assignment. */
export function neitherKeysOf(state: Pick<KeyboardState, 'assignmentEditsByBoard'>, board: LykillBoard): Set<string> {
  const hands = withShownAssignment(state.assignmentEditsByBoard, board).assignment?.hands ?? {};
  return new Set(Object.values(hands).flatMap((hand) => hand?.neither ?? []));
}

/** Each node's place as a stamp, by key id. */
const stampsOfNodes = (nodes: readonly KeyNode[]): Map<string, LykillStampPose> => new Map(nodes.map((n) => [n.keyId, stampOf(n.position, n.rotation)]));

/** True when `board` is ever posed welled in `state` (its file does not set the pose and the well is not refused it). */
export const posedWelled = (state: KeyboardState, board: LykillBoard): boolean => !fileSetsPose(board) && wellRefusalLineOf(state, board) === null;

/**
 * Each finger key's default (see the file's head): the welled pose untented with no finger key's saved or own move,
 * the PCB not drawn (a welled move is laid where no PCB is). None for a board never posed welled.
 */
export function fingerDefaultsOf(state: KeyboardState, board: LykillBoard): Map<string, LykillStampPose> {
  if (!posedWelled(state, board)) return new Map();
  const keyOverrides = Object.fromEntries(Object.entries(state.keyOverrides).map(([id, o]) => [id, overrideWithoutMoves(o, true) ?? {}]));
  const nodes = welledNodesOf({ ...state, useStandardPcb: false, boardCurvedAdjustments: {}, keyOverrides }, board, false);
  return stampsOfNodes(nodes.filter((n) => !n.isThumb));
}

/**
 * Each Hand Pose key's default (see the file's head): the flat engine's plan pose with the Hand Pose on, untented, with
 * no Hand Pose move, the file's or the user's. None for a board whose pose its file sets, or a PCB board (the Hand Pose
 * never stands there).
 */
export function handPoseDefaultsOf(state: KeyboardState, board: LykillBoard): Map<string, LykillStampPose> {
  if (fileSetsPose(board) || isPcbTierBoard(board.id)) return new Map();
  const keyOverrides = Object.fromEntries(Object.entries(state.keyOverrides).map(([id, o]) => [id, overrideWithoutMoves(o, true) ?? {}]));
  const posing: KeyboardState = {
    ...state, ergonomicMode: 'flat', flatHandPose: true, useStandardPcb: false, tentingAngle: 0, ergonomicsTentingDeg: 0, ergonomicsTiltDeg: 0,
    boardHandPoseMoves: {}, keyOverrides,
  };
  const renderBoard = resolveRenderBoard(posing, board);
  const params = { ...posing, isFlatBoard: true, boardHeightMm: 0 };
  const bodies = board.topology.bodies;
  const nodes = bodies.length === 1
    ? buildShownHalfNodes('left', bodies[0], params, board, renderBoard)
    : [...buildShownHalfNodes('left', 'left', params, board, renderBoard), ...buildShownHalfNodes('right', 'right', params, board, renderBoard)];
  return stampsOfNodes(nodes);
}

/**
 * The thumb defaults of each half of `board` that has a thumb cluster (`thumbMoveDefaultsOf`); none for a board never
 * posed welled. A switch's default is its shape stage carried by the cluster's translation after it (the drop and the
 * push, which every thumb key of the half shares and which never turns them), so the switches' stamps and the cluster's
 * stand in one frame: a switch's move is held in the cluster's frame (`boardSave.stampHold.ts`), and the translation
 * changes nothing a move lays (an offset and a turn about the key's own centre).
 */
export function thumbDefaultsOf(state: KeyboardState, board: LykillBoard): Partial<Record<'left' | 'right', { cluster: LykillStampPose; switches: Map<string, LykillStampPose> }>> {
  if (!posedWelled(state, board)) return {};
  const posing = { ...state, useStandardPcb: false };
  const primaryOf = resolvePrimaryThumbKeys(resolveShownBoard(posing, board)).keyId;
  const out: Partial<Record<'left' | 'right', { cluster: LykillStampPose; switches: Map<string, LykillStampPose> }>> = {};
  const rad = (deg: readonly [number, number, number]): [number, number, number] => [deg[0] * Math.PI / 180, deg[1] * Math.PI / 180, deg[2] * Math.PI / 180];
  for (const side of ['left', 'right'] as const) {
    const d = thumbMoveDefaultsOf(posing, board, side);
    if (!d) continue;
    // The translation after the shape: the cluster's pivot less the shape stage's (the primary's, else the keys' mean).
    const shapes = Object.values(d.switches);
    const primary = primaryOf[side];
    const shapePivot = primary !== undefined && d.switches[primary]
      ? d.switches[primary].position
      : [0, 1, 2].map((i) => shapes.reduce((sum, p) => sum + p.position[i], 0) / shapes.length);
    const t = [0, 1, 2].map((i) => d.cluster.position[i] - shapePivot[i]);
    out[side] = {
      cluster: stampOf(d.cluster.position, rad(d.cluster.rotationDeg)),
      switches: new Map(Object.entries(d.switches).map(([id, p]) => [
        id, stampOf([p.position[0] + t[0], p.position[1] + t[1], p.position[2] + t[2]], rad(p.rotationDeg)),
      ])),
    };
  }
  return out;
}

/** The probe laid on one thumb switch to read its move's frame: a 1 mm shift along Y and a 0.1 rad turn about X. */
const PROBE_TURN_RAD = 0.1;

/**
 * THE FRAME A THUMB SWITCH'S MOVE IS LAID IN, as a turn into the stamp's terms (the half's untented frame), for the half
 * `side`, read off the pose itself: on a posed cluster a switch's move is laid in the cluster's flat frame before the
 * anchor places it, so the anchor's turn carries it, and every switch of the half shares that turn. The pose is read
 * twice, with no thumb move and with a probe on `probeId` (`PROBE_TURN_RAD`): the probe's shift is the frame's Y, the
 * probe's turn axis its X (the stages after the shape only translate the cluster, untented). Null where the pose does
 * not give the key.
 */
export function thumbMoveFrameOf(state: KeyboardState, board: LykillBoard, side: 'left' | 'right', probeId: string): THREE.Quaternion | null {
  const keyOverrides = Object.fromEntries(Object.entries(state.keyOverrides).map(([id, o]) => [id, overrideWithoutMoves(o, true) ?? {}]));
  const tilt = state.boardThumbMoves[board.id]?.clusterTiltDeg;
  const bare = (switches: ThumbBoardAdjustments['switches']): KeyboardState => ({
    ...state, useStandardPcb: false, keyOverrides, boardCurvedAdjustments: {},
    thumbSwitchDeltas: { ...state.thumbSwitchDeltas, [board.id]: { switches: {}, clusterBySide: {} } },
    boardThumbMoves: { ...state.boardThumbMoves, [board.id]: { switches, clusterBySide: {}, ...(tilt !== undefined ? { clusterTiltDeg: tilt } : {}) } },
  });
  const find = (nodes: KeyNode[]): KeyNode | undefined => nodes.find((n) => n.keyId === probeId && n.side === side);
  const before = find(welledNodesOf(bare({}), board, false));
  const after = find(welledNodesOf(bare({ [probeId]: { offsetX: 0, offsetY: 1, offsetZ: 0, rotX: PROBE_TURN_RAD, rotY: 0, rotZ: 0 } }), board, false));
  if (!before || !after) return null;
  const y = new THREE.Vector3(...after.position).sub(new THREE.Vector3(...before.position)).normalize();
  const qOf = (n: KeyNode): THREE.Quaternion => new THREE.Quaternion().setFromEuler(new THREE.Euler(...n.rotation, 'XYZ'));
  const turn = qOf(after).multiply(qOf(before).invert());
  const s = Math.sqrt(Math.max(0, 1 - turn.w * turn.w));
  const x = new THREE.Vector3(turn.x / s, turn.y / s, turn.z / s);
  // The two read axes held square to each other (the probe reads them to the pose's own precision).
  const xs = x.sub(y.clone().multiplyScalar(x.dot(y))).normalize();
  const z = new THREE.Vector3().crossVectors(xs, y);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xs, y, z));
}

/** The moves a Save writes (`movesToSave`, `handPoseMovesToSave`), in the store's shapes. */
export interface MovesToStamp {
  keyOverrides: Record<string, LykillKeyAdjustment>;
  handPoseMoves: Record<string, LykillKeyAdjustment>;
  thumb: ThumbBoardAdjustments;
}

/** The moves stamped: each with its default, or the stamp the file carried where the pose gives none. */
export interface StampedMoves {
  keyOverrides: Record<string, LykillStampedKeyMove>;
  handPoseMoves: Record<string, LykillStampedKeyMove>;
  thumb: LykillThumbMoves;
}

/**
 * `moves` as a Save writes them into the active hand's set, each stamped with its default as `state` (the state at the
 * active hand) poses it (see the file's head). A neither key's welled move never comes here (its place holds it,
 * `boardSave.neither.ts`); its Hand Pose move is left unstamped. A move whose default the pose does not give keeps the
 * stamp `file` (the deltas the file gives the active hand, `resolveHandSet`) carried, if it carried one.
 */
export function stampedMovesOf(state: KeyboardState, board: LykillBoard, moves: MovesToStamp, file: HandSetDeltas | undefined): StampedMoves {
  const neither = neitherKeysOf(state, board);
  const fileKeys = file?.adjustments?.keyOverrides ?? {};
  const fileHand = file?.handPoseMoves ?? {};
  const fileThumb = file?.thumb;
  const stamped = <M extends object>(move: M, fresh: LykillStampPose | undefined, kept: LykillStampPose | undefined): M & { stamp?: LykillStampPose } => {
    const stamp = fresh ?? kept;
    return stamp ? { ...move, stamp } : { ...move };
  };
  const fingers = Object.keys(moves.keyOverrides).length > 0 ? fingerDefaultsOf(state, board) : new Map<string, LykillStampPose>();
  const keyOverrides = Object.fromEntries(Object.entries(moves.keyOverrides).map(([id, move]) => [
    id, stamped(move, fingers.get(id), fileKeys[id]?.stamp),
  ]));
  const plan = Object.keys(moves.handPoseMoves).length > 0 ? handPoseDefaultsOf(state, board) : new Map<string, LykillStampPose>();
  const handPoseMoves = Object.fromEntries(Object.entries(moves.handPoseMoves).map(([id, move]) => [
    id, neither.has(id) ? { ...move } : stamped(move, plan.get(id), fileHand[id]?.stamp),
  ]));
  const anyThumb = Object.keys(moves.thumb.switches).length > 0 || Object.keys(moves.thumb.clusterBySide).length > 0;
  const thumbs = anyThumb ? thumbDefaultsOf(state, board) : {};
  const switchDefault = (id: string): LykillStampPose | undefined => thumbs.left?.switches.get(id) ?? thumbs.right?.switches.get(id);
  const clusterBySide: LykillThumbMoves['clusterBySide'] = {};
  for (const side of ['left', 'right'] as const) {
    const move = moves.thumb.clusterBySide[side];
    if (move) clusterBySide[side] = stamped(move, thumbs[side]?.cluster, fileThumb?.clusterBySide[side]?.stamp);
  }
  const thumb: LykillThumbMoves = {
    switches: Object.fromEntries(Object.entries(moves.thumb.switches).map(([id, move]) => [id, stamped(move, switchDefault(id), fileThumb?.switches[id]?.stamp)])),
    clusterBySide,
    ...(moves.thumb.clusterTiltDeg !== undefined ? { clusterTiltDeg: moves.thumb.clusterTiltDeg } : {}),
  };
  return { keyOverrides, handPoseMoves, thumb };
}
