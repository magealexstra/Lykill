/**
 * The welled thumb cluster's two shape tools on Matrix's Thumb view, both acting on the shown board's OWN cluster in the
 * welled view, each ONE undo step (one keyboard-store transaction, as the gizmo's edits are), for the hands the
 * header's half selector puts in scope (Both Halves: each hand with thumb keys):
 *
 *  - Suggest arrangement: the cluster's solve input as the generator reads it (`assignedThumbSolveInput`, the same
 *    values `poseAssignedHand` passes), laid out along the thumb's sweep (`suggestThumbArrangement`, only a
 *    suggestion) and stored as the board's own welled thumb shape (`setBoardThumbShape`), keeping the shape's
 *    heading and its lean. The cluster's keys' per-key welled adjustments are cleared; the whole-cluster move is left as it is.
 *  - Re-seed from flat: `seedOwnThumbShape` from the cluster's seats (the welled seats; the flat arrangement on a
 *    board with no welled layout), stored the same way, the cluster's per-key welled adjustments cleared.
 *
 * Neither writes the flat layout. The board is read at the file's own pitch, as the held shape is
 * (`useSeedBoardThumbShape`). The viewport kinematics are called here, not from the store.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { resolveKeepOutSpec, suggestThumbArrangement } from '@/components/viewport/boardWellPose';
import { readShapeLeanOf } from '@/components/viewport/boardWellPose/boardWellPose.thumbShape';
import { assignedThumbSolveInput } from '@/components/viewport/fingerColumnKinematics/fingerColumnKinematics.thumbAssembly';
import { seedOwnThumbShape } from '@/components/viewport/fingerColumnKinematics/fingerColumnKinematics.thumbOwnShape';
import { borderSidesOf } from '@/components/viewport/flat/flatEdits/flatEdits.store';
import { isErgonomicMode } from '@/data/shapePresets';
import { switchGeometrySpecOf } from '@/data/switchGeometry';
import { thumbClusterSeatOf } from '@/components/viewport/thumbClusterSwap/thumbClusterSwap.marker';
import { selectIsPcbRendered, useKeyboardStore } from '@/stores/keyboardStore';
import { resolveLoadedBoard, resolveShownBoard } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { overrideWithoutMoves } from '@/stores/keyboardStore/selectionActions/selectionActions.boardAdjustments';
import { thumbClusterTiltOf, withThumbMovesChanged, withoutThumbSwitches } from '@/stores/keyboardStore/keyboardStore.thumbMoves';
import { fileSetsPose, type LykillBoard, type LykillHand } from '@/types/lykillBoard';
import type { KeyboardState } from '@/types/keyboardTypes';
import type { LykillThumbShape } from '@/types/lykillBoard.welledLayout';

/** One hand's new shape and the thumb keys whose per-key welled adjustments it clears. */
interface HandShape {
  hand: LykillHand;
  memberIds: string[];
  shape: LykillThumbShape;
}

/** The shape with its primary written at exactly the identity pose (it is, to rounding). */
function withExactPrimary(shape: LykillThumbShape): LykillThumbShape {
  return {
    ...shape,
    keys: shape.keys.map((key) => (key.keyId === shape.primaryKeyId
      ? { ...key, position: [0, 0, 0], rotationDeg: 0, tiltXDeg: 0, tiltYDeg: 0 }
      : key)),
  };
}

/**
 * Store `shapes` as the board's own welled thumb shapes and clear their keys' per-key welled adjustments, in one
 * transaction (one undo step). The whole-cluster move (`clusterBySide`) is left as it is.
 */
function writeHandShapes(boardId: string, shapes: readonly HandShape[]): void {
  const k = useKeyboardStore.getState();
  const keyOverrides = { ...k.keyOverrides };
  const ids = shapes.flatMap(({ memberIds }) => memberIds);
  for (const keyId of ids) {
    const next = overrideWithoutMoves(keyOverrides[keyId], true);
    if (next && Object.keys(next).length > 0) keyOverrides[keyId] = next;
    else delete keyOverrides[keyId];
  }
  k.startTransaction();
  for (const { hand, shape } of shapes) k.setBoardThumbShape(boardId, hand, shape);
  k.updateParams({ keyOverrides, ...withThumbMovesChanged(k, boardId, withoutThumbSwitches(ids), withoutThumbSwitches(ids)) });
  k.commitTransaction();
}

/** The board the tools act on and the hands in scope, or why the tools are off. */
type ToolTarget = { board: LykillBoard; hands: LykillHand[] } | { blocked: string };

/** Why the tools cannot apply to the shown board at all (no board, a PCB build, a file that sets its pose, a board shown flat), or null. */
export function thumbShapeToolsNotApplicable(state: KeyboardState): string | null {
  const loaded = resolveLoadedBoard();
  if (!loaded) return 'no board is loaded.';
  if (selectIsPcbRendered(state) || loaded.sourceFormat === 'kicad') return 'a PCB build keeps its thumb keys on the PCB.';
  if (fileSetsPose(loaded)) return "the board's file sets where its keys stand.";
  if (!isErgonomicMode(state.ergonomicMode)) return 'the board is shown flat; show it welled first.';
  return null;
}

/** What the tools act on now, from `state` (the keyboard store): the shown board, so its `assignment` is the assignment as shown. */
export function thumbShapeToolTarget(state: KeyboardState): ToolTarget {
  const notApplicable = thumbShapeToolsNotApplicable(state);
  if (notApplicable !== null) return { blocked: notApplicable };
  const loaded = resolveLoadedBoard();
  if (!loaded) return { blocked: 'no board is loaded.' };
  const board = resolveShownBoard(state, loaded, { atFilePitch: true });
  if (!board.assignment) return { blocked: 'the board has no finger assignment; assign its keys with Homing.' };
  const singleBody = board.topology.bodies.length === 1;
  const hands = borderSidesOf(state.activeBorderSide, singleBody)
    .filter((hand) => (board.assignment?.hands[hand]?.thumbs.length ?? 0) > 0);
  if (hands.length === 0) return { blocked: 'this hand has no thumb keys.' };
  const swapped = hands.some((hand) => board.switches.some(
    (sw) => board.assignment?.hands[hand]?.thumbs.includes(sw.id) && thumbClusterSeatOf(sw) !== undefined,
  ));
  if (swapped) return { blocked: "a swapped-in cluster is shown; pick the board's own in the Thumb Cluster card first." };
  return { board, hands };
}

/** Returns an error message, or null when the arrangement was written. */
export function suggestThumbShape(): string | null {
  const k = useKeyboardStore.getState();
  const target = thumbShapeToolTarget(k);
  if ('blocked' in target) return `Suggest arrangement is off: ${target.blocked}`;
  const { board, hands } = target;
  const multiBody = board.topology.bodies.length > 1;
  const capDatumLiftMm = selectIsPcbRendered(k) ? switchGeometrySpecOf(k.switchType).glbModelOriginOffsetZMm : 0;
  const keepOutSpec = resolveKeepOutSpec({
    switchType: k.switchType,
    keycapProfile: k.defaultKeycapProfile,
    useStandardPcb: selectIsPcbRendered(k),
  });

  const shapes: HandShape[] = [];
  for (const hand of hands) {
    const input = assignedThumbSolveInput({
      board,
      bodySide: multiBody ? hand : 'left',
      hand,
      handKinematics: k.handKinematics,
      keyOverrides: k.keyOverrides,
      thumbClusterTiltDeg: thumbClusterTiltOf(k, board.id),
    });
    if (!input) return `The ${hand} hand has no thumb cluster to arrange (no thumb keys, or no thumb solution for this hand).`;
    const arranged = suggestThumbArrangement({ ...input, keepOutSpec, capDatumLiftMm });
    if (!arranged) return `The sweep gave no arrangement for the ${hand} hand.`;
    // The shape's heading is the cluster's own: the stored one, else what its seats seed.
    const heading = board.welled?.thumbShape?.[hand]?.primaryRotationDeg ?? seedOwnThumbShape(board, hand)?.primaryRotationDeg;
    if (heading === undefined) return `The ${hand} hand's cluster heading could not be read.`;
    // The stored shape's lean stays: it turns the whole cluster about its primary, so it is laid on the suggested keys
    // as it was on the old ones. A stored shape on another primary would turn about another key, so it is refused.
    const stored = board.welled?.thumbShape?.[hand];
    if (stored && stored.primaryKeyId !== arranged.primaryKeyId) {
      return `The ${hand} hand's shape stands on ${stored.primaryKeyId} but the suggestion on ${arranged.primaryKeyId}; its lean would turn about another key. Re-seed from flat first.`;
    }
    shapes.push({
      hand,
      memberIds: input.members.map((m) => m.keyId),
      shape: withExactPrimary({ ...arranged, ...readShapeLeanOf(input.members, stored), primaryRotationDeg: heading }),
    });
  }
  writeHandShapes(board.id, shapes);
  return null;
}

/** Returns an error message, or null when the welled thumb cluster was re-seeded from its seats. */
export function reseedThumbShape(): string | null {
  const target = thumbShapeToolTarget(useKeyboardStore.getState());
  if ('blocked' in target) return `Re-seed from flat is off: ${target.blocked}`;
  const { board, hands } = target;
  const shapes: HandShape[] = [];
  for (const hand of hands) {
    const shape = seedOwnThumbShape(board, hand);
    if (!shape) return `The ${hand} hand has no thumb cluster to seed from the flat layout.`;
    shapes.push({ hand, memberIds: shape.keys.map((key) => key.keyId), shape: withExactPrimary(shape) });
  }
  writeHandShapes(board.id, shapes);
  return null;
}
