/**
 * KeyboardCanvas key-node generation: both half-node memos, half transforms,
 * and the per-key selection-highlight resolver. On a well every key of a hand carries the hand's anchor
 * (`KeyNode.handAnchor`), which the hand's neither keys and parts ride.
 *
 * `useKeyboardKeyNodes` is called once, from the root component.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo, useRef } from 'react';
import { type KeyboardState, type SelectionScope, useKeyboardStore } from '@/stores/keyboardStore';
import { isHalfInPlay, selectFlatTentDeg, selectFlatTiltDeg } from '@/stores/keyboardStore/helpers';
import { selectIsPcbBoardUnshowable, selectIsPcbRendered } from '@/stores/keyboardStore/keyboardStore.pcbMode';
import {
  KEY_ADJUSTMENT_FIELDS, overridesOfLevel, withCurvedAdjustments,
} from '@/stores/keyboardStore/selectionActions/selectionActions.boardAdjustments';
import { sameLayer } from '@/stores/keyboardStore/selectionActions/selectionActions.scope';
import { moveLevelShown, withKeyPlaces } from '@/stores/keyboardStore/selectionActions/selectionActions.keyPlaces';
import type { BoardHalves } from '@/types/keyboardTypes.boardHalves';
import { resolveRenderBoard } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { generateHalfKeyNodes, withStoredPoseMatrixCells } from '../fingerColumnKinematics';
import { applyKeyOverride } from '../fingerColumnKinematics/fingerColumnKinematics.keyOverride';
import { deletedFingerSwitches } from '../fingerColumnKinematics/fingerColumnKinematics.columnIdentity';
import { effectiveDisparity, effectiveOffsets, liftStages, storedPoseStages } from '../boardWellPose';
import {
  applyThumbUserAdjustments, resolvePrimaryThumbKeys,
} from '../fingerColumnKinematics/fingerColumnKinematics.thumbAssembly';
import {
  computeAssemblyCentering,
  useBuiltHalfOutlines,
  type BuiltHalfOutlines,
  type HalfTransform,
} from '../assemblyViewerTransforms';
import type { KeyNode } from '@/types/keyboardTypes';
import { posedThumbDeltasOf, thumbClusterTiltOf } from '@/stores/keyboardStore/keyboardStore.thumbMoves';
import '@/types/keyboardTypes.switchShape'; // KeyNode.unitHeight / .kind augmentation
import { fileSetsPose, type LykillBoard, type LykillKeyAdjustment } from '@/types/lykillBoard';
import { deletedSwitchesOf } from '@/types/lykillBoard.deleted';
import { poseToEuler, poseBottomToTopOffset } from '@/types/lykillBoard.pose';
import { seatedBoardOf, welledThumbShapeOf } from '@/types/lykillBoard.welled';
import { legendForBinding } from '../keyLegendResolver';
import { keyPartFieldsOf } from '../keyModels/keyModels.keyPart';
import { keymapKeycaps } from '@/data/layouts';
import { withShownThumbCluster, type ShownThumbClusterBoard, type ThumbClusterRefusal } from '@/components/viewport/thumbClusterSwap/thumbClusterSwap.view';
import { useHeldDuringKeyDrag } from '../SelectionGizmo/SelectionGizmo.dragSignal';
import type { BorderSide } from '@/types/keyboardTypes.flatEdits';
import type { ThumbSwitchDelta } from '@/types/keyboardTypes.thumbDeltas';
import type { LykillSide } from '@/types/lykillBoard.side';
import { SHOWN_LAYOUT_STATE_KEYS } from './KeyboardCanvas.stateKeys';
import { neitherPlacesOf } from '../boardWellPose/boardWellPose.neitherPlace';
import { handSetIdOf } from '@/stores/keyboardStore/keyboardStore.handSets';

/**
 * Calculates primary vs secondary scope selection highlight for a key node. `editSide` is the header's edit
 * scope (`activeBorderSide`): a key on a half the scope leaves out does not light up. A row or column lights
 * `scopeMembers`, the store's one set for the scope (`scopeSetIdsOf`), so what is lit is what moves.
 */
export function getSelectionHighlight(
  k: KeyNode,
  selectedKeyId: string | null,
  selectionScope: SelectionScope,
  leftNodes: KeyNode[],
  rightNodes: KeyNode[],
  editSide: BorderSide,
  selectedKeySet: readonly string[],
  scopeMembers: ReadonlySet<string> | null,
): { isSelected: boolean; isSecondary: boolean } {
  if (editSide === 'left' && k.side !== 'left') return { isSelected: false, isSecondary: false };
  if (editSide === 'right' && k.side !== 'right') return { isSelected: false, isSecondary: false };

  // A group lights its selected keys only; the scope buttons do not apply to it.
  if (selectedKeySet.length > 1) return { isSelected: selectedKeySet.includes(k.keyId), isSecondary: false };

  if (!selectedKeyId) return { isSelected: false, isSecondary: false };

  const isExactMatch = selectedKeyId === k.keyId;
  if (selectionScope === 'key') return { isSelected: isExactMatch, isSecondary: false };

  if (selectionScope === 'row' || selectionScope === 'column') {
    return { isSelected: isExactMatch, isSecondary: !isExactMatch && Boolean(scopeMembers?.has(k.keyId)) };
  }

  // The layer lights the keys on the selected key's layer (`sameLayer`), of both halves (the twins move with them
  // under Both), while the selected key is drawn.
  const anchor = leftNodes.find((n) => n.keyId === selectedKeyId) ?? rightNodes.find((n) => n.keyId === selectedKeyId);
  if (!anchor) return { isSelected: isExactMatch, isSecondary: false };
  return { isSelected: isExactMatch, isSecondary: !isExactMatch && sameLayer(k, anchor) };
}

type ShownLayoutState = Pick<KeyboardState, (typeof SHOWN_LAYOUT_STATE_KEYS)[number]>;

/**
 * One half's KeyNodes for a Prebuilt board, verbatim
 * from its stored poses: `[x, y, z]` position, rotation composed by
 * `poseToEuler` from `rotationDeg` / `tiltXDeg` / `tiltYDeg`, `unitWidth` /
 * `unitHeight` and thumb flags carried straight through. No
 * `generateHalfKeyNodes`, no well, no thumb solve, no clearance or drop
 * passes -- this board's design is its rendered shape, and the app's
 * ergonomics do not touch it. Sockets wrap these
 * nodes through the same 6-DOF `computeSocketCriticalPoints` path every
 * other mode uses, since it reads position/rotation
 * generically off a `KeyNode`.
 *
 * It filters by `body`, not by side alone, so a `center`-body single-body
 * Prebuilt board resolves correctly.
 *
 * Position datum: a switch's declared `x, y, z` is
 * the plate's BOTTOM-face centre, but the 6-DOF path every consumer of
 * `KeyNode.position` shares (`computeSocketCriticalPoints`, and every other
 * mode's own z convention) wants the plate TOP -- the switch's own mounting
 * datum. `poseBottomToTopOffset` adds that correction once, here, rotated by
 * the same pose so it follows the key's own tilt.
 *
 * The user's own moves are laid over the stored poses, last, as the
 * generator path lays them over its solved ones: a key's override (`applyKeyOverride`,
 * translation in the half frame, rotation about the key's own centre) and the
 * thumb deltas (`applyThumbUserAdjustments`, the cluster about the primary thumb key).
 * They are edits, not ergonomics, so a gizmo move holds.
 *
 * On a board with an assignment every finger key takes its place in its hand's matrix here
 * (`withStoredPoseMatrixCells`), the file's finger switches the user deleted (`deletedFingerSwitches`) members of their
 * columns as the well reads them; those are not in the half returned. Nor is a primary thumb the user deleted, placed at
 * its stored pose so the cluster's move still turns about it.
 */
function buildPrebuiltHalfNodes(
  body: LykillSide, board: LykillBoard,
  params: Pick<ShownLayoutState, 'keyOverrides' | 'thumbSwitchDeltas' | 'boardThumbMoves'> & { boardHeightMm?: number },
): KeyNode[] {
  const nodeSide: 'left' | 'right' = body === 'right' ? 'right' : 'left';
  const bindings = board.keymap?.layers[0]?.bindings;
  const characters = keymapKeycaps(board.keymap)?.characters ?? null;

  const deleted = deletedFingerSwitches(board, body);
  const bodySwitches = [...board.switches, ...deleted].filter((sw) => sw.side === body);
  // The primary the file names, on the board or deleted: a deleted one is placed with the rest, so the cluster's move
  // turns about its place, and is not in the half returned.
  const primaryKeyId = resolvePrimaryThumbKeys(board).keyId[nodeSide];
  const deletedPrimary = deletedSwitchesOf(board).filter((sw) => sw.id === primaryKeyId && sw.side === body);
  const nodes = [...bodySwitches, ...deletedPrimary]
    .map((sw): KeyNode => {
      const rotationDeg = sw.rotationDeg;
      const tiltXDeg = sw.tiltXDeg ?? 0;
      const tiltYDeg = sw.tiltYDeg ?? 0;
      const [dx, dy, dz] = poseBottomToTopOffset(rotationDeg, tiltXDeg, tiltYDeg);
      const ov = params.keyOverrides[sw.id];
      return applyKeyOverride({
        keyId: sw.id,
        // A sculpted board's height lifts every key alike (`sculptedShell.height.ts`).
        position: [sw.x + dx, sw.y + dy, sw.z + dz + (params.boardHeightMm ?? 0)],
        rotation: poseToEuler(rotationDeg, tiltXDeg, tiltYDeg),
        col: sw.col,
        row: sw.row,
        isThumb: sw.isThumb ?? false,
        unitWidth: ov?.unitWidth ?? sw.unitWidth ?? 1,
        unitHeight: ov?.unitHeight ?? sw.unitHeight ?? 1,
        kind: sw.kind,
        ...keyPartFieldsOf(sw, ov),
        anatomicalCol: sw.anatomicalCol,
        side: nodeSide,
        label: legendForBinding(bindings?.[sw.id], characters) ?? '',
        isTrackball: false,
      }, ov);
    });
  const adjusted = applyThumbUserAdjustments(nodes, nodeSide, primaryKeyId, posedThumbDeltasOf(params)[board.id]);
  const deletedIds = new Set([...deleted, ...deletedPrimary].map((sw) => sw.id));
  return withStoredPoseMatrixCells(adjusted, board, bodySwitches, nodeSide)
    .filter((n) => !deletedIds.has(n.keyId));
}

const THUMB_DELTA_FIELDS = ['offsetX', 'offsetY', 'offsetZ', 'rotX', 'rotY', 'rotZ'] as const;

/** The override fields that move or re-size a key (a legend, keycode or profile leaves it where the file puts it). */
const MOVE_OVERRIDE_FIELDS = ['offsetX', 'offsetY', 'offsetZ', 'rotX', 'rotY', 'rotZ', 'placeX', 'placeY', 'placeDeg', 'handMove', 'unitWidth', 'unitHeight', 'part'] as const;

/**
 * `stock` on each key of a loaded board sitting exactly where its file puts it: no override of the user's
 * that moves or re-sizes it, no thumb delta of the user's (`thumbSwitchDeltas`; the board's own welled thumb moves
 * are not the user's), not user-added, no curved adjustment laid on it (`adjustments`, what the pose lays under the
 * moves: the key stands off its file seat), not a neither key standing on its place on the anchor (`placed`: off its
 * file seat too), and not a thumb key of a moved cluster (`thumbsMoved`: a swapped-in
 * cluster, or off the flat layout a welled shape the project has edited). The pair check holds two stock keys to their
 * gap in the file (`pairwiseBodySolver.ts`).
 */
function withStockMarks(
  nodes: KeyNode[], side: 'left' | 'right', board: LykillBoard,
  params: Pick<ShownLayoutState, 'keyOverrides' | 'thumbSwitchDeltas'>, thumbsMoved: boolean,
  adjustments: Readonly<Record<string, LykillKeyAdjustment>> | undefined,
  placed: Readonly<Record<string, unknown>> = {},
): KeyNode[] {
  const own = params.thumbSwitchDeltas[board.id];
  const moves = (d: ThumbSwitchDelta | undefined): boolean => Boolean(d && THUMB_DELTA_FIELDS.some((f) => d[f] !== 0));
  const clusterMoved = thumbsMoved || moves(own?.clusterBySide[side]);
  return nodes.map((n) => {
    const ov = params.keyOverrides[n.keyId];
    const moved = Boolean(n.userAdded)
      || (!n.isThumb && n.anatomicalCol === undefined && n.keyId in placed)
      || Boolean(ov && MOVE_OVERRIDE_FIELDS.some((f) => ov[f] !== undefined && ov[f] !== 0))
      || Boolean(adjustments?.[n.keyId] && KEY_ADJUSTMENT_FIELDS.some((f) => (adjustments[n.keyId][f] ?? 0) !== 0))
      || (n.isThumb && (clusterMoved || moves(own?.switches[n.keyId])));
    return moved ? n : { ...n, stock: true };
  });
}

/** The shown thumb cluster (the project's) in place of the board's own, with its refusal. The
 * board's own welled shape is already on `renderBoard`, at its pitch (`resolveRenderBoard`), so not laid again. */
function shownThumbClusterOf(
  params: Parameters<typeof buildShownHalfNodes>[2], renderBoard: LykillBoard, isFlatBoard: boolean, isPcbRendered: boolean,
): ShownThumbClusterBoard {
  return withShownThumbCluster(renderBoard, { ...params, boardThumbShapes: undefined }, {
    isFlat: isFlatBoard, pcbRendered: isPcbRendered,
    removedKeyIds: params.removedNativeSwitchIdsByBoard[renderBoard.id] ?? [],
  });
}

/** Why the shown layout carries the board's own thumb cluster in place of the one asked for (`buildShownHalfNodes`'s
 * swap), or null: none asked for, the swap made, or a layout that lays no cluster on (no board, a board whose file
 * sets its pose, a PCB board that shows nothing). */
function shownThumbClusterRefusalOf(
  params: Parameters<typeof buildShownHalfNodes>[2], activeBoard: LykillBoard | null, renderBoard: LykillBoard | null,
): ThumbClusterRefusal | null {
  if (!activeBoard || !renderBoard || fileSetsPose(renderBoard)) return null;
  const isPcbRendered = selectIsPcbRendered(params);
  if (isPcbRendered && selectIsPcbBoardUnshowable(params, activeBoard)) return null;
  return shownThumbClusterOf(params, renderBoard, params.isFlatBoard || isPcbRendered, isPcbRendered).refusal;
}

/**
 * One half of the shown key layout, pure. Every loaded board -- PCB, Custom
 * Flat or Sculpted -- goes through the one kinematic evaluator
 * (`generateHalfKeyNodes`, `renderBoard` on the `body` the half belongs to),
 * flat whenever a PCB is rendered or the shape
 * is Flat. PCB <-> Flat moves no key that carries a user override
 * (renderer contract Section 5, "the evaluator runs
 * the same path in every mode"). No board loaded: nothing; nothing too for a
 * PCB board whose file names no switch standard. `useKeyboardKeyNodes` renders exactly this;
 * `AdjacencyOverlay.freeDirections.ts` regenerates it with a candidate add
 * merged in.
 *
 * `fileBoard` is `resolveRenderBoard`'s board, the keys' places laid on it on the place level (`withKeyPlaces`): the
 * layout board scaled to the current switch's and cap's pitch FIRST, with
 * the project's own welled thumb shape on it, then the off-PCB merge; the
 * thumb cluster swap here comes after. So the flat view, the well pose, the
 * collision and clearance checks and the export read the scaled positions.
 *
 * `activeBoard` is the board file as loaded: its neither places are read from its active set under the hand in use as
 * its load held them (`neitherPlacesOf`), the session's own over them (`neitherPlacesByBoard`, a key made neither in
 * the app).
 */
export function buildShownHalfNodes(
  side: 'left' | 'right',
  body: LykillSide,
  params: ShownHalfParams,
  activeBoard: LykillBoard | null,
  fileBoard: LykillBoard | null,
): KeyNode[] {
  // No board, no keys: a board that is not loaded (still loading, or its load failed) draws nothing, so the
  // screen never shows the project's matrix settings as a board of their own.
  if (!activeBoard || !fileBoard) return [];
  // The level owns the move, each level its own record. Place (flat, no Hand Pose): each key's place (the shift and spin
  // its move gave it) is laid on its switch and welled seat. Hand pose (flat, Hand Pose on) and welled: the board stands
  // as its file has it (the pose reads the switches as its layout) and each key's own move is laid after the pose, the
  // hand pose level's `handMove` over the file's Hand Pose move, the welled level's six fields.
  const level = moveLevelShown(params, fileBoard);
  const renderBoard = level === 'place' ? withKeyPlaces(fileBoard, params.keyOverrides) : fileBoard;
  const levelOverrides = overridesOfLevel(params.keyOverrides, level, params.boardHandPoseMoves);
  const levelParams = { ...params, keyOverrides: levelOverrides };

  // A Prebuilt board (its file sets the pose, `fileSetsPose`) short-
  // circuits every mode below -- flat/ergonomic, PCB, off-PCB merge included
  // (renderBoard already carries any user additions/removals). Checked
  // first because Prebuilt ignores `isFlatBoard`/`isPcbRendered` entirely.
  if (fileSetsPose(renderBoard)) {
    return withStockMarks(buildPrebuiltHalfNodes(body, renderBoard, levelParams), side, activeBoard, levelParams, false, undefined)
      .map((n) => ({ ...n, storedPose: true as const, poseTrace: storedPoseStages(n) }));
  }

  const isPcbRendered = selectIsPcbRendered(params);
  // A PCB board whose file names no switch standard: nothing.
  if (isPcbRendered && selectIsPcbBoardUnshowable(params, activeBoard)) return [];
  const isFlatBoard = params.isFlatBoard || isPcbRendered;
  const useStandardPcb = isPcbRendered;
  const shownBoard = shownThumbClusterOf(params, renderBoard, isFlatBoard, isPcbRendered).board;
  // The generator reads a loaded board's switches by half; a single-body
  // board's body is `center` (read by either half) or its one named hand.
  const evalSide: 'left' | 'right' = body !== 'center' ? body : side;
  // A board the well pose places is lifted by the sculpted board height as a Prebuilt one
  // is (`sculptedBoardHeightOf`, 0 off the sculpted engine).
  const liftMm = params.boardHeightMm ?? 0;
  // The neither keys' places on their hand's anchor (the flat layout reads none).
  const neitherPlaces = isFlatBoard ? {} : { ...neitherPlacesOf(activeBoard, handSetIdOf(params)), ...params.neitherPlacesByBoard[activeBoard.id] };
  // Which keys sit where the file puts them (`withStockMarks`).
  const markStock = (solved: KeyNode[]): KeyNode[] => withStockMarks(
    solved, side, activeBoard, levelParams,
    shownBoard !== renderBoard || (!isFlatBoard
      && JSON.stringify(params.boardThumbShapes[activeBoard.id] ?? welledThumbShapeOf(activeBoard)) !== JSON.stringify(welledThumbShapeOf(activeBoard))),
    // The curved adjustments laid on the keys (the flat layout lays none).
    isFlatBoard ? undefined : params.boardCurvedAdjustments,
    neitherPlaces,
  );
  const disparity = effectiveDisparity(params);
  // The Offsets toggle: off, the tip and arc offsets and the splay read as zero.
  const offsets = effectiveOffsets(params);
  const nodes = markStock(generateHalfKeyNodes(evalSide, {
    tentingAngle: selectFlatTentDeg(params),
    // The curved pose lays the board's adjustments under the user's moves; the flat layout reads the moves alone.
    keyOverrides: isFlatBoard ? levelOverrides : withCurvedAdjustments(levelOverrides, params.boardCurvedAdjustments),
    boardMoves: isFlatBoard ? {} : params.boardCurvedAdjustments,
    neitherPlaces,
    boardMetadata: shownBoard,
    useStandardPcb, handKinematics: params.handKinematics, isFlat: isFlatBoard, flatHandPose: params.flatHandPose,
    hRef: params.hRef,
    // The three Disparity fields alone: `effectiveDisparity` answers the whole state while the section is on, and spread
    // whole it would lay the raw `keyOverrides` (and the other raw fields) over the values set above.
    heightDisparityScale: disparity.heightDisparityScale, staggerDisparityScale: disparity.staggerDisparityScale,
    fingerArcOffsetDeg: offsets.fingerArcOffsetDeg,
    fingerSplayDeg: offsets.fingerSplayDeg, extendedSplayDeg: offsets.extendedSplayDeg,
    tipOffsets: offsets.tipOffsets,
    rowGapMm: params.rowGapMm, columnGapMm: params.columnGapMm,
    thumbRowStepMm: params.thumbRowStepMm,
    thumbClusterTiltDeg: thumbClusterTiltOf(params, activeBoard.id), ergonomicsTentingDeg: params.ergonomicsTentingDeg, ergonomicsTiltDeg: params.ergonomicsTiltDeg, thumbSwitchDeltas: isFlatBoard ? params.thumbSwitchDeltas : posedThumbDeltasOf(params),
    // The box follows the selected switch, keycap profile and socket.
    switchType: params.switchType, keycapProfile: params.defaultKeycapProfile, socketVariant: params.socketVariant,
  }));
  return liftMm === 0
    ? nodes
    : nodes.map((n) => ({
      ...n,
      position: [n.position[0], n.position[1], n.position[2] + liftMm] as [number, number, number],
      ...(n.poseTrace ? { poseTrace: liftStages(n.poseTrace, liftMm) } : {}),
      // The tent's pivot and the hand's anchor ride with the keys.
      ...(n.handTent ? { handTent: { ...n.handTent, pivot: [n.handTent.pivot[0], n.handTent.pivot[1], n.handTent.pivot[2] + liftMm] as [number, number, number] } } : {}),
      ...(n.handAnchor ? { handAnchor: liftedAnchor(n.handAnchor, liftMm) } : {}),
    }));
}

/** A hand's anchor lifted by the board height, as its keys are. */
function liftedAnchor(anchor: NonNullable<KeyNode['handAnchor']>, liftMm: number): NonNullable<KeyNode['handAnchor']> {
  const lift = (p: KeyNode['position']): KeyNode['position'] => [p[0], p[1], p[2] + liftMm];
  return {
    hand: anchor.hand,
    untented: { position: lift(anchor.untented.position), rotation: anchor.untented.rotation },
    drawn: { position: lift(anchor.drawn.position), rotation: anchor.drawn.rotation },
  };
}

/** What one half of the shown layout is built from. */
type ShownHalfParams = ShownLayoutState & {
  isFlatBoard: boolean; boardHeightMm?: number;
  /** The user's deleted switches; a swapped-in key among them is left out. */
  removedNativeSwitchIdsByBoard: KeyboardState['removedNativeSwitchIdsByBoard'];
};

/**
 * Both halves' assembly transforms for the shown layout, pure -- the half
 * frames `useKeyboardKeyNodes` draws with.
 *
 * One frame for every flat layout. The loaded board's MCU bay
 * joins the centering box whenever the layout is flat (PCB mode or Custom
 * Flat), so toggling PCB does not move a half. A sculpted half is
 * framed by its keys alone.
 *
 * The tent and the tilt (`selectFlatTentDeg`, `selectFlatTiltDeg`: the angles while the wedge is on, 0 with it off)
 * turn the whole half, flat layouts included: a flat half stands on its tent body (`enclosure/tentBody`), the keys and
 * the case turned together.
 */
function computeShownHalfTransforms(
  leftHalfNodes: KeyNode[],
  rightHalfNodes: KeyNode[],
  params: Pick<KeyboardState,
    | 'isSplit' | 'splitDistance' | 'splitAngle' | 'columnSpacing' | 'rowSpacing'
    | 'useStandardPcb' | 'isCustomErgoUnlocked' | 'parts'
  > & {
    activeBoardId: string; isFlatBoard: boolean; isPrebuilt: boolean; builtOutlines: BuiltHalfOutlines | null;
    /** The half's tent, degrees (`selectFlatTentDeg`). */
    tentDeg: number;
    /** The half's tilt, degrees (`selectFlatTiltDeg`). */
    tiltDeg: number;
  },
): { leftHalfTransform: HalfTransform; rightHalfTransform: HalfTransform } {
  // A Prebuilt board's case STL shares its switches'
  // own coordinate frame verbatim (it is not recentred on its switch centroid
  // the way the PCB path does) -- the
  // `activeBoardId`-keyed centering below folds in that board's MCU bay/PCB
  // boundary, a shape a Prebuilt board's arbitrary STL case does not share.
  // Prebuilt is treated as a sculpted layout here regardless of
  // `isFlatBoard`/ergonomic mode: plain node-bbox centering, tenting applied.
  const isFlatLayout = !params.isPrebuilt && (params.isFlatBoard || selectIsPcbRendered(params));
  const { leftHalfTransform, rightHalfTransform } = computeAssemblyCentering(
    leftHalfNodes,
    rightHalfNodes,
    params.isSplit,
    params.splitDistance,
    params.splitAngle,
    params.columnSpacing,
    params.rowSpacing,
    isFlatLayout ? params.activeBoardId : undefined,
    params.tentDeg,
    params.tiltDeg,
    // The built case outlines, once published; the keys alone until then.
    params.builtOutlines,
    params.parts,
  );
  return { leftHalfTransform, rightHalfTransform };
}

interface UseKeyboardKeyNodesParams extends ShownLayoutState,
  Pick<KeyboardState, 'isSplit' | 'splitDistance' | 'splitAngle' | 'tiltAngle' | 'offPcbSwitchesByBoard' | 'removedNativeSwitchIdsByBoard'> {
  /** The active board (the board store's): the layout is centred by its id. */
  activeBoardId: string;
  /** A sculpted board's height (`sculptedBoardHeightOf`). */
  boardHeightMm: number;
  isInitialized: boolean;
  activeBoard: LykillBoard | null;
  primaryBody: 'left' | 'right' | 'center';
  isSingleBodyBoard: boolean;
  isFlatBoard: boolean;
  /** The halves in play (`selectHalvesInPlay`); a half that is out gets no nodes. */
  halvesInPlay: BoardHalves;
}

interface UseKeyboardKeyNodesResult {
  /** The halves in play: empty for a half that is out. */
  leftHalfNodes: KeyNode[];
  rightHalfNodes: KeyNode[];
  /**
   * What the left half's flat case hook builds from: `leftHalfNodes`, or with the right half alone in play
   * the left's own nodes, never drawn. A right half's screws are the left's solved set mirrored
   * (`useEnclosureGeometries.fastenerPublish.ts`), so the right half alone gets the screws it gets beside
   * the left only if the left's outline is still solved.
   */
  leftCaseNodes: KeyNode[];
  leftHalfTransform: HalfTransform;
  rightHalfTransform: HalfTransform;
  /** The shown board's switches, whose seats (welled off the flat layout) give a stock pair its gap in the file; absent unloaded. */
  fileSwitches?: LykillBoard['switches'];
  /** Why the halves show the board's own thumb cluster in place of the one asked for (`shownThumbClusterRefusalOf`). */
  thumbClusterRefusal: ThumbClusterRefusal | null;
}

/** One empty list for every half that is out, so a memo downstream keyed on it does not re-run. */
const NO_NODES: KeyNode[] = [];

/** Equal as plain data (primitives, arrays, plain objects: all a key node holds), compared by value. */
function samePlainData(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => Object.prototype.hasOwnProperty.call(b, k)
    && samePlainData((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/**
 * A half's nodes keep their array while their content is equal (key id, pose, flags, label:
 * every field), so an edit on one half does not hand the other half a new array, and every memo keyed on it
 * (the flat case chain, the sculpted sockets) does not rebuild the half that did not change.
 */
function useContentStableNodes(nodes: KeyNode[]): KeyNode[] {
  const last = useRef(nodes);
  if (last.current !== nodes && !(last.current.length === nodes.length && last.current.every((n, i) => samePlainData(n, nodes[i])))) {
    last.current = nodes;
  }
  return last.current;
}

/**
 * Generates both key-node halves and their assembly-centering transforms.
 *
 * Each half's body is the pure `buildShownHalfNodes`, so the layout drawn and
 * the layout a candidate add is evaluated in come from one function.
 */
export function useKeyboardKeyNodes(params: UseKeyboardKeyNodesParams): UseKeyboardKeyNodesResult {
  const {
    isInitialized, activeBoard,
    primaryBody, isSingleBodyBoard, isFlatBoard, halvesInPlay,
    columnSpacing, rowSpacing, activeBoardId, isCustomErgoUnlocked, useStandardPcb,
    switchType, defaultKeycapProfile, remapToSwitchPitch, boardThumbShapes, boardHeightMm,
    isSplit, splitDistance, splitAngle,
    offPcbSwitchesByBoard, removedNativeSwitchIdsByBoard, assignmentEditsByBoard, keymapEditsByBoard,
  } = params;
  // Every shown-layout input, from the one key list (no field list is threaded by hand here). The list's
  // length never changes, so it can stand in a dependency array.
  const shownLayoutInputs = SHOWN_LAYOUT_STATE_KEYS.map((key) => params[key]);
  const tentDeg = selectFlatTentDeg(params);
  const tiltDeg = selectFlatTiltDeg(params);

  // A layout board at the current switch's and cap's pitch FIRST (the project's own welled
  // thumb shape scaled with it), then the user's off-PCB switches
  // added and the deleted ones out. The board object is never mutated; `resolveRenderBoard` is the one place.
  const renderBoard = useMemo(() => {
    if (!activeBoard) return null;
    return resolveRenderBoard({
      offPcbSwitchesByBoard, removedNativeSwitchIdsByBoard, assignmentEditsByBoard, keymapEditsByBoard, switchType, defaultKeycapProfile, remapToSwitchPitch, boardThumbShapes,
    }, activeBoard);
  }, [activeBoard, offPcbSwitchesByBoard, removedNativeSwitchIdsByBoard, assignmentEditsByBoard, keymapEditsByBoard, switchType, defaultKeycapProfile, remapToSwitchPitch, boardThumbShapes]);

  // Which halves generate. The left is built whenever it is in play, and also when the right
  // is in play alone on a two-body board, for the right's case alone (`leftCaseNodes`); it is never drawn then.
  const leftInPlay = isHalfInPlay(halvesInPlay, 'left');
  const rightInPlay = isHalfInPlay(halvesInPlay, 'right') && !isSingleBodyBoard;
  const buildLeft = leftInPlay || rightInPlay;

  // 1. Left half (or the single body): the shared pure builder, so the plus
  // buttons' candidate layouts are generated by the same code as what is drawn.
  // What either half's nodes are built from: the board, the mode flags and every shown-layout input.
  const halfInputs = [
    isInitialized, activeBoard, renderBoard, isFlatBoard,
    boardHeightMm, ...shownLayoutInputs,
  ];
  const leftCaseNodesBuilt = useMemo(() => {
    if (!isInitialized || !buildLeft) return NO_NODES;
    return buildShownHalfNodes('left', primaryBody, { ...params, isFlatBoard }, activeBoard, renderBoard);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `halfInputs` is the dependency set
  }, [buildLeft, primaryBody, ...halfInputs]);
  const leftCaseNodes = useContentStableNodes(leftCaseNodesBuilt);

  const leftHalfNodes = leftInPlay ? leftCaseNodes : NO_NODES;

  // 2. Right half, with bilateral asymmetric addressing; none on a one-body board or when it is out.
  const rightHalfNodesBuilt = useMemo(() => {
    if (!isInitialized || !rightInPlay) return NO_NODES;
    return buildShownHalfNodes('right', 'right', { ...params, isFlatBoard }, activeBoard, renderBoard);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `halfInputs` is the dependency set
  }, [rightInPlay, ...halfInputs]);
  const rightHalfNodes = useContentStableNodes(rightHalfNodesBuilt);
  const thumbClusterRefusal = useMemo(() => {
    if (!isInitialized) return null;
    return shownThumbClusterRefusalOf({ ...params, isFlatBoard }, activeBoard, renderBoard);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `halfInputs` is the dependency set
  }, halfInputs);

  // Threaded to `computeShownHalfTransforms` only, so a
  // Prebuilt board's case STL never picks up the PCB path's board-id-keyed
  // centering (see that function's own comment).
  const isPrebuiltBoard = fileSetsPose(renderBoard);
  // Each half's built case outline, re-centring the halves when it lands.
  const builtOutlines = useBuiltHalfOutlines();

  // 3. The halves' centring and split transforms, from their bounding boxes. Held while a key drag runs
  // (`useHeldDuringKeyDrag`): the centring reads the posed extent, so a dragged thumb cluster would slide both halves,
  // the finger matrix with them, every frame. The release re-centres once.
  const centred = useMemo(() => computeShownHalfTransforms(
    leftHalfNodes, rightHalfNodes, {
      isSplit, splitDistance, splitAngle, columnSpacing, rowSpacing,
      activeBoardId, useStandardPcb, isCustomErgoUnlocked, isFlatBoard, isPrebuilt: isPrebuiltBoard, tentDeg, tiltDeg,
      builtOutlines,
      // The parts as they stand when the centring runs (the controller's bay joins the box); not a dependency.
      parts: useKeyboardStore.getState().parts,
    },
  ), [
    builtOutlines,
    leftHalfNodes,
    rightHalfNodes,
    columnSpacing,
    rowSpacing,
    isSplit,
    splitDistance,
    splitAngle,
    useStandardPcb,
    isCustomErgoUnlocked,
    activeBoardId,
    isFlatBoard,
    isPrebuiltBoard,
    tentDeg,
    tiltDeg,
  ]);
  const { leftHalfTransform, rightHalfTransform } = useHeldDuringKeyDrag(centred);

  // Off the flat layout the file's gaps are the welled seats' (`seatedBoardOf`).
  const fileSwitches = useMemo(() => (renderBoard && !isFlatBoard ? seatedBoardOf(renderBoard) : renderBoard)?.switches, [renderBoard, isFlatBoard]);
  return { leftHalfNodes, rightHalfNodes, leftCaseNodes, leftHalfTransform, rightHalfTransform, fileSwitches, thumbClusterRefusal };
}
