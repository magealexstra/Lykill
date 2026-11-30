/**
 * The thumb cluster swap: a loaded hand-wired board with the thumb keys of every hand the cluster carries
 * swapped out for the cluster's keys. Pure: a new board (the given one is never changed), or a typed refusal.
 * What the rest of the app reads follows from the board it returns:
 *
 *  - the keys: one switch per cluster key, id `<L|R>_tc_<cluster id>_<cluster key id>`, size from the file, the
 *    part it holds (`kind`, `part`, `socket`: an encoder) from the file, the legend as its base-layer binding
 *    (the legend resolver shows it), on the body of the thumb keys it takes the place of;
 *  - the assignment: the hand's thumbs, thumb rows (grouped from the swapped-in seats, as the T rule groups
 *    them) and primary thumb are the cluster's; `hardware.primaryThumb` follows;
 *  - the matrix: reuse, then extend (`thumbClusterSwap.matrix.ts`);
 *  - the SEATS: the cluster on the board's anchor (`thumbClusterSwap.anchor.ts`) -- its primary on the board's
 *    primary thumb key, its primary's row along the board's thumb row -- with the height and tilt removed: each key's
 *    in-plane position and heading. Shown flat the anchor is read off the flat seats, shown welled off the well's;
 *  - the WELLED pose: every swapped-in key carries its full file pose (`thumbClusterSwap.marker.ts`), so the
 *    generator places the file's shape as it is from the swapped-in seats, as it places a board's own cluster.
 *
 * Refused: a PCB build or a PCB board (its thumb keys are on the PCB), a board whose file sets its pose, a board
 * with no assignment, a cluster that is not flat on a board shown flat, a hand with no primary thumb key
 * assigned, no hand in common.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import {
  fileSetsPose,
  type LykillAssignment, type LykillBoard, type LykillHand, type LykillHandAssignment, type LykillKeymap, type LykillSwitch,
} from '@/types/lykillBoard';
import type { ThumbClusterFile, ThumbClusterHand } from '@/types/thumbCluster';
import { resolveBoardAssignment } from '@/data/boardLoader.assignment';
import { swapGapsOf } from '@/data/boardLoader.assignmentNeeds';
import { isThumbClusterFlat } from '@/data/thumbClusterLoader';
import { assignSwapMatrixPositions, type MatrixPosition } from './thumbClusterSwap.matrix';
import { swappedThumbKeyPrefix, withThumbClusterSeat } from './thumbClusterSwap.marker';
import { poseRotZRad } from '@/components/viewport/boardWellPose/boardWellPose.evaluate';
import { resolveThumbRows } from '@/components/viewport/boardWellPose/boardWellPose.thumb';
import type { ThumbClusterMember } from '@/components/viewport/boardWellPose/boardWellPose.types';
import { boardThumbRunOf, thumbClusterAnchorOf, type ThumbClusterAnchor } from './thumbClusterSwap.anchor';
import { deletedSwitchesOf, withDeletedSwitches } from '@/types/lykillBoard.deleted';
import type { LykillSide } from '@/types/lykillBoard.side';

/** What the swap needs besides the board and the cluster. */
export interface ThumbClusterSwapContext {
  /** The board is shown flat (not Ergonomic): only a flat cluster may go on, anchored on the flat seats. */
  isFlat: boolean;
  /** A PCB build is shown: never swapped. */
  pcbRendered: boolean;
  /** Switch ids the user deleted on the board: a swapped-in key with one of them is left out, its matrix
   * position empty. */
  removedKeyIds?: readonly string[];
}

type ThumbClusterSwapRefusalReason =
  | 'pcb-build'
  | 'generated-board'
  | 'not-assigned'
  | 'not-flat-cluster'
  | 'no-primary-thumb'
  | 'no-common-hand';

interface ThumbClusterSwapRefusal {
  ok: false;
  reason: ThumbClusterSwapRefusalReason;
  detail: string;
}

/** One swapped hand, for reports and checks. */
interface ThumbClusterSwapHand {
  hand: LykillHand;
  /** The board's thumb keys taken out, in their T order. */
  replacedKeyIds: string[];
  /** The swapped-in keys, in their T order, with the matrix position each took. */
  keys: Array<{ keyId: string; clusterKeyId: string } & MatrixPosition>;
  primaryKeyId: string;
}

interface ThumbClusterSwapSuccess {
  ok: true;
  board: LykillBoard;
  hands: ThumbClusterSwapHand[];
}

export type ThumbClusterSwapResult = ThumbClusterSwapSuccess | ThumbClusterSwapRefusal;

const HANDS: readonly LykillHand[] = ['left', 'right'];
const RAD2DEG = 180 / Math.PI;

const refuse = (reason: ThumbClusterSwapRefusalReason, detail: string): ThumbClusterSwapRefusal =>
  ({ ok: false, reason, detail });

/** A degree angle folded into (-180, 180]. */
const foldDeg = (deg: number): number => {
  const r = ((deg % 360) + 360) % 360;
  return r > 180 ? r - 360 : r;
};

/** The swapped-in switch id of a cluster key: stable per cluster and key, so a project's per-key edits stay
 * with the cluster they were made on. */
export function swappedThumbKeyId(hand: LykillHand, clusterId: string, clusterKeyId: string): string {
  return `${swappedThumbKeyPrefix(hand, clusterId)}${clusterKeyId}`;
}

/** The thumb rows of the swapped-in seats, as the T rule groups them (a right hand read mirrored). */
function rowsOf(members: readonly ThumbClusterMember[], hand: LykillHand): string[][] {
  const leftSpace = hand === 'right' ? members.map((m) => ({ ...m, x: -m.x, rotZRad: -m.rotZRad })) : members;
  return resolveThumbRows(leftSpace).rows.map((row) => [...row]);
}

/** One hand swapped into `switches` (the running list): the new list, the hand's assignment, and the report. */
function swapHand(args: {
  board: LykillBoard; switches: LykillSwitch[]; hand: LykillHand; handAssignment: LykillHandAssignment;
  cluster: ThumbClusterFile; clusterHand: ThumbClusterHand; anchor: ThumbClusterAnchor;
  removedKeyIds: ReadonlySet<string>;
}): { switches: LykillSwitch[]; deleted: LykillSwitch[]; handAssignment: LykillHandAssignment; report: ThumbClusterSwapHand } {
  const { board, switches, hand, handAssignment, cluster, clusterHand, anchor, removedKeyIds } = args;
  const byId = new Map(switches.map((s) => [s.id, s]));
  const replaced = handAssignment.thumbs.flatMap((id) => { const s = byId.get(id); return s ? [s] : []; });
  const bodies = board.topology.bodies;
  const body: LykillSide = replaced[0]?.side ?? (bodies.length === 1 ? bodies[0] : hand);
  const idOf = (clusterKeyId: string): string => swappedThumbKeyId(hand, cluster.id, clusterKeyId);
  const primaryKeyId = idOf(clusterHand.primaryKeyId);

  // The seats: each key's in-plane place and heading with the primary on the anchor.
  const cos = Math.cos(anchor.headingRad);
  const sin = Math.sin(anchor.headingRad);
  const headingDeg = anchor.headingRad * RAD2DEG;
  const seats = clusterHand.keys.map((k) => ({
    k,
    id: idOf(k.keyId),
    x: anchor.x + cos * k.position[0] - sin * k.position[1],
    y: anchor.y + sin * k.position[0] + cos * k.position[1],
    rotationDeg: foldDeg(headingDeg + k.rotationDeg),
  }));
  const rows = rowsOf(seats.map((s) => ({
    keyId: s.id, x: s.x, y: s.y, z: 0, rotZRad: poseRotZRad(s.rotationDeg), unitWidth: s.k.unitWidth,
  })), hand);
  const order = rows.flat();
  const seatOf = new Map(seats.map((s) => [s.id, s]));

  // The matrix: the replaced keys' positions in their T order, then the next free ones.
  const replacedIds = new Set(replaced.map((s) => s.id));
  const occupied = switches.filter((s) => s.side === body && !replacedIds.has(s.id)).map((s) => ({ col: s.col, row: s.row }));
  const positions = assignSwapMatrixPositions(order.length, replaced.map((s) => ({ col: s.col, row: s.row })), occupied);

  const incoming = order.map((id, i): LykillSwitch => {
    const s = seatOf.get(id)!;
    const sw: LykillSwitch = {
      id, side: body, x: s.x, y: s.y, z: 0, rotationDeg: s.rotationDeg,
      col: positions[i].col, row: positions[i].row,
      isThumb: true, thumbGroupId: null, thumbGroupModular: false,
      unitWidth: s.k.unitWidth, unitHeight: s.k.unitHeight,
      ...(s.k.kind ? { kind: s.k.kind } : {}),
      ...(s.k.part ? { part: s.k.part } : {}),
      ...(s.k.socket ? { socket: s.k.socket } : {}),
    };
    return withThumbClusterSeat(sw, {
      primaryKeyId,
      // The hand's lean rides with its shape, on every key.
      ...(clusterHand.leanXDeg !== undefined ? { leanXDeg: clusterHand.leanXDeg } : {}),
      ...(clusterHand.leanYDeg !== undefined ? { leanYDeg: clusterHand.leanYDeg } : {}),
      ...(clusterHand.leanZDeg !== undefined ? { leanZDeg: clusterHand.leanZDeg } : {}),
      key: {
        keyId: id, position: [...s.k.position], rotationDeg: s.k.rotationDeg,
        tiltXDeg: s.k.tiltXDeg, tiltYDeg: s.k.tiltYDeg,
      },
    });
  });
  return {
    // A swapped-in key the user deleted stays out; its matrix position stays empty. It is carried beside the board
    // with the board's own deleted switches (`deleted`), where the pose finds a deleted primary.
    switches: [...switches.filter((s) => !replacedIds.has(s.id)), ...incoming.filter((s) => !removedKeyIds.has(s.id))],
    deleted: incoming.filter((s) => removedKeyIds.has(s.id)),
    handAssignment: { ...handAssignment, thumbs: order, thumbRows: rows, primaryThumb: primaryKeyId },
    report: {
      hand,
      replacedKeyIds: replaced.map((s) => s.id),
      keys: order.map((id, i) => ({ keyId: id, clusterKeyId: seatOf.get(id)!.k.keyId, ...positions[i] })),
      primaryKeyId,
    },
  };
}

/** The keymap with the replaced keys' bindings dropped and each swapped-in key's legend as its base binding. */
function swappedKeymap(
  keymap: LykillKeymap | undefined, removed: ReadonlySet<string>, legends: ReadonlyMap<string, string>,
): LykillKeymap | undefined {
  const base = keymap?.layers[0];
  if (!keymap || !base) return keymap;
  const bindings = Object.fromEntries(Object.entries(base.bindings).filter(([id]) => !removed.has(id)));
  for (const [id, legend] of legends) if (legend !== '') bindings[id] = legend;
  return { ...keymap, layers: [{ ...base, bindings }] };
}

/**
 * `board` with `cluster`'s keys in place of its thumb keys, per hand the cluster and the board's assignment both
 * carry.
 */
export function swapThumbCluster(
  board: LykillBoard, cluster: ThumbClusterFile, ctx: ThumbClusterSwapContext,
): ThumbClusterSwapResult {
  if (ctx.pcbRendered || board.sourceFormat === 'kicad') {
    return refuse('pcb-build', 'a PCB build keeps its thumb keys on the PCB');
  }
  // A board whose file sets its pose is refused: the stored-pose draw (`buildPrebuiltHalfNodes`) never lays a
  // swapped cluster on, so a swap there would change the keys everywhere but the viewport.
  if (fileSetsPose(board)) return refuse('generated-board', `${board.id}'s file sets its pose`);
  const assignment = resolveBoardAssignment(board);
  if (!assignment) return refuse('not-assigned', `${board.id} carries no finger assignment: assign its keys with Homing`);
  // A flat board shows only the flat seats (heights and tilts dropped): a cluster that is not flat is refused there.
  if (ctx.isFlat && !isThumbClusterFlat(cluster)) {
    return refuse('not-flat-cluster', `${cluster.id} is not flat and the board is shown flat`);
  }
  const hands = HANDS.filter((h) => cluster.hands[h] && assignment.hands[h]);
  if (hands.length === 0) return refuse('no-common-hand', `${cluster.id} and ${board.id} share no hand`);

  // Every anchor is read off the board's own thumb keys, before any hand is swapped.
  const anchors = new Map<LykillHand, ThumbClusterAnchor>();
  for (const hand of hands) {
    const gaps = swapGapsOf(hand, assignment.hands[hand]!);
    if (gaps.length > 0) return refuse('no-primary-thumb', gaps[0].line);
    const run = boardThumbRunOf(board, hand, assignment.hands[hand]!, ctx.isFlat);
    if (!run) return refuse('no-primary-thumb', `the ${hand} hand's primary thumb key is not on ${board.id}`);
    anchors.set(hand, thumbClusterAnchorOf(run, cluster.hands[hand]!, hand));
  }

  let switches = board.switches;
  const deleted = [...deletedSwitchesOf(board)];
  const handAssignments: LykillAssignment['hands'] = { ...assignment.hands };
  const reports: ThumbClusterSwapHand[] = [];
  for (const hand of hands) {
    const swapped = swapHand({
      board, switches, hand, handAssignment: assignment.hands[hand]!, cluster,
      clusterHand: cluster.hands[hand]!, anchor: anchors.get(hand)!, removedKeyIds: new Set(ctx.removedKeyIds ?? []),
    });
    switches = swapped.switches;
    deleted.push(...swapped.deleted);
    handAssignments[hand] = swapped.handAssignment;
    reports.push(swapped.report);
  }

  const removed = new Set(reports.flatMap((r) => r.replacedKeyIds));
  const legends = new Map(hands.flatMap((hand) => cluster.hands[hand]!.keys.map(
    (k) => [swappedThumbKeyId(hand, cluster.id, k.keyId), k.legend] as const,
  )));
  const primaryThumb = { ...board.hardware.primaryThumb };
  for (const r of reports) primaryThumb[r.hand] = r.primaryKeyId;

  return {
    ok: true,
    hands: reports,
    board: withDeletedSwitches({
      ...board,
      switches,
      assignment: { ...assignment, hands: handAssignments },
      // The board's own welled shape is for its own thumb keys; a swapped hand's goes.
      ...(board.welled ? {
        welled: {
          ...board.welled,
          thumbShape: board.welled.thumbShape && Object.fromEntries(
            Object.entries(board.welled.thumbShape).filter(([hand]) => !hands.includes(hand as LykillHand)),
          ),
        },
      } : {}),
      hardware: {
        ...board.hardware,
        primaryThumb,
      },
      keymap: swappedKeymap(board.keymap, removed, legends),
    }, deleted),
  };
}
