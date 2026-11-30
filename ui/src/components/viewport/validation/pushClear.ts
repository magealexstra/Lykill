/**
 * pushClear.ts -- THE PUSH CLEAR of the collisions bar: a thumb cluster the user's saved thumb moves put into the
 * finger keys, slid rigidly, as it stands with every move, along the thumb's line until every thumb key clears every
 * finger key. Only the user's click moves it (`pushClear.store.ts`); the board never runs it on its own.
 *
 * WHERE IT IS OFFERED (`withPushClearFixes`): on a pair's line (a strike or a clearance deficit) between a thumb key and
 * a finger key of a welled hand that carries a saved thumb move (its cluster move, or a move of one of its thumb keys,
 * the board's and the user's read as one, `posedThumbDeltasOf`). The pose's own push runs along the same line after the
 * moves, over the cluster with them, on every load; with no move it is the only push there is, and a line it leaves is
 * not offered a second one. The cluster's own keys against one another are not this.
 *
 * THE LINE (`thumbLineOf`): in plan, through the posed pointer home key and the hand's anchor, read off the pose with no
 * saved move, away from the pointer home; flat (no Z), so every turn, tilt and per-key move rides with the cluster.
 *
 * THE SOLVE (`pushClearSolveOf`): the pose's own push (`solveThumbClusterClearance`) along that line, on the hand as it
 * stands untented (the tents turn the half rigidly after the pose and the moves, so they change no gap): the keep-out
 * boxes against the buffer and the plate web, the placeholder footprints against the plan keep-out, the finger keys
 * boxed at 1u as the push boxes them; it jumps by the shortfall and closes to `PLACEMENT_TOLERANCE_MM` on the clear side.
 * Where it finds no place where all of it holds within its limit, it says so and nothing moves.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyNode } from '@/types/keyboardTypes';
import type { LykillBoard } from '@/types/lykillBoard';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import type { ThumbBoardAdjustments } from '@/types/keyboardTypes.thumbDeltas';
import { isNoMove } from '@/stores/keyboardStore/keyboardStore.moveCompose';
import { resolveRenderBoard, resolveShownBoard } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { buildShownHalfNodes } from '@/components/viewport/KeyboardCanvas/KeyboardCanvas.keyNodes';
import { thumbLineOf } from '../boardWellPose/boardWellPose.anchor';
import { resolveKeepOutSpec } from '../boardWellPose/boardWellPose.bodies';
import type { PlanKeepOut } from '../boardWellPose/boardWellPose.footprint';
import type { ThumbClearanceKey } from '../boardWellPose/boardWellPose.types';
import {
  solveThumbClusterClearance, THUMB_CLEARANCE_SEARCH_LIMIT_MM, thumbClearanceFingersOf,
} from '../boardWellPose/boardWellPose.thumbClearance';
import { socketPlaceholderPlan } from '../shell/shellKeepOut/shellKeepOut.box';
import { isUserAddedSwitch } from '../fingerColumnKinematics/fingerColumnKinematics.columnIdentity';
import type { ClearanceValidationReport, KeycapCollisionResult } from './types';

type Hand = 'left' | 'right';

/** A thumb key the cluster's solves read (a trackball is no key of the push). */
const isClusterKey = (n: KeyNode): boolean => n.isThumb && !n.isTrackball;
/** A finger key the cluster is cleared from: a board key of a finger column. */
const isFingerKey = (n: KeyNode): boolean => !n.isThumb && !n.isTrackball && !n.userAdded && n.anatomicalCol !== undefined;

/** The hand whose thumb cluster `node` is a key of, on a welled half (its anchor's hand); none off the well. */
const clusterHandOf = (node: KeyNode): Hand | undefined => (isClusterKey(node) ? node.handAnchor?.hand : undefined);

/** Whether the hand carries a saved thumb move: its cluster move, or a move of one of `thumbIds` (its thumb keys). */
function handMoved(moves: Readonly<ThumbBoardAdjustments> | undefined, hand: Hand, thumbIds: readonly string[]): boolean {
  if (!moves) return false;
  return !isNoMove(moves.clusterBySide[hand]) || thumbIds.some((id) => !isNoMove(moves.switches[id]));
}

/**
 * The report with the Push clear on each pair's line it is offered on (see the file's head): `fix` `push_clear`, the
 * thumb key's hand. `moves` is the shown board's thumb moves as the pose reads them (`posedThumbDeltasOf`); the nodes
 * are the halves as shown. A report with none to offer is handed back as it is.
 */
export function withPushClearFixes(
  report: ClearanceValidationReport, leftHalfNodes: readonly KeyNode[], rightHalfNodes: readonly KeyNode[],
  moves: Readonly<ThumbBoardAdjustments> | undefined,
): ClearanceValidationReport {
  if (!moves) return report;
  const byId = { left: new Map(leftHalfNodes.map((n) => [n.keyId, n])), right: new Map(rightHalfNodes.map((n) => [n.keyId, n])) };
  const moved = new Map<string, boolean>();
  const movedOf = (side: Hand, hand: Hand): boolean => {
    const slot = `${side}|${hand}`;
    let is = moved.get(slot);
    if (is === undefined) {
      const thumbIds = [...byId[side].values()].filter((n) => clusterHandOf(n) === hand).map((n) => n.keyId);
      is = handMoved(moves, hand, thumbIds);
      moved.set(slot, is);
    }
    return is;
  };
  let offered = false;
  const fixed = (line: KeycapCollisionResult): KeycapCollisionResult => {
    if (line.fix || (line.collisionType !== 'rest_intersection' && line.collisionType !== 'clearance_deficit')) return line;
    const a = byId[line.side].get(line.keyIdA);
    const b = byId[line.side].get(line.keyIdB);
    if (!a || !b) return line;
    const [thumb, finger] = isClusterKey(a) ? [a, b] : [b, a];
    const hand = clusterHandOf(thumb);
    if (!hand || !isFingerKey(finger) || !movedOf(line.side, hand)) return line;
    offered = true;
    return { ...line, fix: { kind: 'push_clear', hand } };
  };
  const collisions = report.collisions.map(fixed);
  return offered ? { ...report, collisions } : report;
}

/** What a Push clear of one hand finds: the slide in plan (the half's frame, untented, mm) and its distance along the
 * line, or nothing to push (the pose's test reads the cluster clear), or why no slide clears it. */
export type PushClearSolve =
  | { kind: 'slide'; slideMm: [number, number]; distanceMm: number; direction: [number, number] }
  | { kind: 'clear' }
  | { kind: 'refused'; why: string };

/** `state` as the solve reads the hand: welled, no PCB, untented. The pose is not handed the tents, so the keys stand
 * where the pose and the moves put them before the half is turned. */
function untentedState(state: KeyboardState): KeyboardState {
  return { ...state, ergonomicMode: 'ergonomic', useStandardPcb: false, ergonomicsTentingDeg: 0, ergonomicsTiltDeg: 0, tentingAngle: 0 };
}

/** The half that holds the hand `hand` of `board`, as the pose places it with every move, untented. */
function untentedHalfOf(state: KeyboardState, board: LykillBoard, hand: Hand): KeyNode[] {
  const posing = untentedState(state);
  const bodies = board.topology.bodies;
  const oneBody = bodies.length === 1;
  const params = { ...posing, isFlatBoard: false, boardHeightMm: 0 };
  return buildShownHalfNodes(oneBody ? 'left' : hand, oneBody ? bodies[0] : hand, params, board, resolveRenderBoard(posing, board));
}

const clearanceKeyOf = (n: KeyNode): ThumbClearanceKey => ({
  keyId: n.keyId, label: n.label || n.keyId, position: n.position, rotation: n.rotation, unitWidth: n.unitWidth, unitHeight: n.unitHeight,
});

/** The Push clear's solve for the hand `hand` of the loaded `board` under `state` (see the file's head). */
export function pushClearSolveOf(state: KeyboardState, board: LykillBoard, hand: Hand): PushClearSolve {
  const line = thumbLineOf(state, board, hand);
  if (!line) return { kind: 'refused', why: `the ${hand} hand has no thumb's line (no welled anchor or no posed pointer home key)` };
  const nodes = untentedHalfOf(state, board, hand);
  // The cluster's keys as the push reads them: an added thumb key only where the cluster is made of added keys.
  const cluster = nodes.filter((n) => clusterHandOf(n) === hand);
  const thumbs = cluster.filter((n) => !n.userAdded || cluster.every((o) => o.userAdded));
  const fingers = nodes.filter(isFingerKey);
  if (thumbs.length === 0 || fingers.length === 0) return { kind: 'refused', why: `the ${hand} hand has no thumb key or no finger key to clear` };
  const spec = resolveKeepOutSpec({ switchType: state.switchType, keycapProfile: state.defaultKeycapProfile, useStandardPcb: false });
  const planKeepOut: PlanKeepOut = {
    plan: socketPlaceholderPlan(state.switchType, state.socketVariant),
    fileSeats: new Map(resolveShownBoard(state, board).switches.filter((s) => !isUserAddedSwitch(s))
      .map((s) => [s.id, { x: s.x, y: s.y, rotZRad: (s.rotationDeg * Math.PI) / 180 }])),
  };
  // No PCB on the welled engine: the stack stands on datum 0. The finger keys are boxed at 1u, as the push boxes them.
  const capDatumLiftMm = 0;
  const fingerBoxes = thumbClearanceFingersOf(
    fingers.map((n) => ({ ...clearanceKeyOf(n), unitWidth: 1, unitHeight: 1 })), capDatumLiftMm, spec, planKeepOut,
  );
  const result = solveThumbClusterClearance(thumbs.map(clearanceKeyOf), fingerBoxes, capDatumLiftMm, spec, planKeepOut, line.direction);
  if (!result.cleared || result.webShortMm !== undefined) {
    return { kind: 'refused', why: `no place along the thumb's line within ${THUMB_CLEARANCE_SEARCH_LIMIT_MM} mm clears every thumb key from every finger key; nothing moved` };
  }
  if (result.offsetMm === 0) return { kind: 'clear' };
  const [dx, dy] = line.direction;
  return { kind: 'slide', slideMm: [dx * result.offsetMm, dy * result.offsetMm], distanceMm: result.offsetMm, direction: [dx, dy] };
}
