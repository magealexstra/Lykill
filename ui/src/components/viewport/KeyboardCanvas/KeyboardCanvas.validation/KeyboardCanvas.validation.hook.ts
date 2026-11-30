/**
 * KeyboardCanvas geometric validation: mounting-hole warnings, the clearance validation report, and the desk lift (the
 * scene raised so the case's lowest point stands on the grid).
 *
 * `useViewportValidation` is called once from the root component, after `useKeyboardKeyNodes` (it consumes that hook's
 * node/transform output): it gathers every line the bar lists and hands them to `withCaseFailures`.
 *
 * The public API is re-exported from `index.ts`.
 */

import { partBodiesOf } from '../../mountToWall/mountToWall.box';
import { encoderSameFaceAsMcu, isPcbBoardFile } from '@/components/viewport/mountToWall/mountToWall.mcuBayFit';
import { controllerHalfLink, isLinkJack, needlessJackLine } from '@/data/halfLink';
import { partOnHalf } from '@/data/wallPartKinds';
import { partsUnderPcbOf } from '../../flat/flatEdits/flatEdits.partsUnderPcb';
import { setBuildFailures } from '../../validation/caseFailures';
import { useGaugeMisses } from '../../hardwareGauge/hardwareGauge.misses';
import { useAddRefusal } from '../../validation/addRefusal';
import { useKeymapRefusal } from '../../validation/keymapRefusal';
import { useSaveRefusal, useSaveWarning } from '../../validation/saveRefusal';
import { useBoardStore } from '@/stores/boardStore';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { invalidThumbClusterFiles, readThumbClusterFilesVersion, subscribeThumbClusterFiles } from '@/data/thumbClusterLoader';
import type { ThumbClusterRefusal } from '@/components/viewport/thumbClusterSwap/thumbClusterSwap.view';
import { readRefusedGroupAct, standingRefusedGroupAct, subscribeRefusedGroupAct } from '@/stores/keyboardStore/selectionActions';
import { type KeyboardState, useKeyboardStore } from '@/stores/keyboardStore';
import { boardHeightFailures, shownBoardHeightProblem } from '@/stores/keyboardStore/keyboardStore.boardHeight';
import { useWelledLeast } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.reach';
import { useShallow } from 'zustand/react/shallow';
import { useSeatEngine } from '../../mountToWall/mountToWall.hook';
import { keySwitchSocketsOf } from '../../keyModels/keyModels.keyPart';
import { isHalfInPlay, selectFlatTentDeg, selectFlatTiltDeg } from '@/stores/keyboardStore/helpers';
import { keyLeanFailures } from '../../validation/keyLean';
import type { BoardHalves } from '@/types/keyboardTypes.boardHalves';
import type { AssignmentGap } from '@/data/boardLoader.assignmentNeeds';
import { caseBuildStage, useGeometryStore } from '@/stores/geometryStore';
import type { KeyNode } from '@/types/keyboardTypes';
import type { HalfTransform } from '../../assemblyViewerTransforms';
import { validateKeyboardClearance } from '../../validation';
import { publishBarReport } from '../../validation/exportRule';
import { isHardwareStageKind, type CaseFailure, type ClearanceValidationReport, type ValidationEngineOptions } from '../../validation/types';
import { switchGeometrySpecOf } from '@/data/switchGeometry';
import { useIsSculptedEngineHalf } from '../../sculpted/sculptedShell/sculptedShell.halfEngine';
import { useHeldDuringKeyDrag } from '../../SelectionGizmo/SelectionGizmo.dragSignal';
import { useStopLines, withStopLines } from '../../SelectionGizmo/SelectionGizmo.stopLines';
import { resolveSocketModelPath } from '../../keyModels/keyModels.socketPaths';
import { faceplateBodiesOf } from '../KeyboardCanvas.faceplateBodies';
import { assignmentGapFailure, encoderNoPartFailures, flatPoseGapFailure, unknownCapProfileFailures, unknownSocketFailures } from './KeyboardCanvas.validation.nodeLines';
import { withCaseFailures } from './KeyboardCanvas.validation.report';
import { withAcceptedCautions } from '../../validation/acceptedCautions';
import { withPushClearFixes } from '../../validation/pushClear';
import { posedThumbDeltasOf } from '@/stores/keyboardStore/keyboardStore.thumbMoves';
import { shownTwinOf, useAcceptedCautions } from '../../validation/acceptedCautions.store';
import { withBarCards } from '../../validation/barCards';
import { useAssignStore } from '@/stores/assignStore';
import { logGaugeMisses, logInvalidClusterFiles, logInvalidCraftFiles } from '../../validation/logReadout/logReadout.appFaults';
import { invalidCraftFiles } from '@/data/smidLoader';
import { addRefusalFailures, assignLineFailures, keymapRefusalFailures, onEveryHalf, placedScrewFailures, refusalFailures, refusedActFailures, saveWarningFailures, thumbClusterFailures } from './KeyboardCanvas.validation.storeLines';

/** The half transform the pair report is given on a flat board, where the throat check is skipped and never reads it. */
const UNREAD_HALF_TRANSFORM: HalfTransform = { position: [0, 0, 0], rotation: [0, 0, 0], deskRotation: [0, 0, 0], scale: [1, 1, 1] };

export interface UseViewportValidationParams extends Pick<KeyboardState,
  | 'switchType' | 'defaultKeycapProfile'
  | 'columnSpacing' | 'rowSpacing' | 'useStandardPcb'
> {
  isInitialized: boolean;
  isFlatBoard: boolean;
  leftHalfNodes: KeyNode[];
  rightHalfNodes: KeyNode[];
  /** The shown board's switches (`useKeyboardKeyNodes`), a stock pair's gap in the file; absent unloaded. */
  fileSwitches?: ValidationEngineOptions['fileSwitches'];
  leftHalfTransform: HalfTransform;
  rightHalfTransform: HalfTransform;
  /** The halves in play (`selectHalvesInPlay`); a half that is out adds no warning and sets no floor. */
  halvesInPlay: BoardHalves;
  /** What the welled board's assignment lacks (`assignmentGapsNamedOf`): a line each in the bar. */
  assignmentGaps: readonly AssignmentGap[];
  /** What the hand's pose in plan needs of the shown flat board's assignment and it lacks (`flatPoseGapsOf`): a line
   * each in the bar. */
  flatPoseGaps: readonly AssignmentGap[];
  mountingHolesMissingLeft: boolean;
  mountingHolesMissingRight: boolean;
  /** The board open's lines (store `boardMetadataError`, then the flat case's line on the flat engine,
   * `flatCaseLineShown`), else the board's other open notes (`KeyboardCanvas.tsx`), or null. */
  boardLoadError?: string | null;
  /** Why the halves show the board's own thumb cluster in place of the one asked for (`useKeyboardKeyNodes`), or null. */
  thumbClusterRefusal?: ThumbClusterRefusal | null;
}

/**
 * What the hook returns: the board warnings list, the clearance report, and the desk lift that raises
 * the whole scene group. `minCavityHeightMm` is also returned because the
 * scene subtree (CaseMeshRenderer) needs the same value.
 */
export interface UseViewportValidationResult {
  geometryHealthBoardWarnings: string[];
  validationReport: ClearanceValidationReport;
  globalZShift: number;
  minCavityHeightMm: number;
}

export function useViewportValidation(params: UseViewportValidationParams): UseViewportValidationResult {
  const {
    isInitialized, isFlatBoard, leftHalfNodes, rightHalfNodes, fileSwitches, leftHalfTransform, rightHalfTransform,
    halvesInPlay, assignmentGaps, flatPoseGaps, mountingHolesMissingLeft, mountingHolesMissingRight, boardLoadError, thumbClusterRefusal,
    switchType, defaultKeycapProfile, columnSpacing, rowSpacing, useStandardPcb,
  } = params;

  const socketVariant = useKeyboardStore(s => s.socketVariant);
  // A sculpted-engine board has no PCB (a welled half takes the engine only with no standard PCB shown,
  // `isWellPosedBoard`), so its caps sit on datum 0 whatever `useStandardPcb` says. The
  // renderer (`RealisticSwitchAndKeycap`) and the add-key check (`AdjacencyOverlay.freeDirections`) skip the
  // PCB lift for it; the keep-out boxes here must stand where those draw the keys.
  // The halves' engine: one lift for both, since a board's halves share the engine.
  const sculptedLeft = useIsSculptedEngineHalf('left');
  const sculptedRight = useIsSculptedEngineHalf('right');
  const isSculpted = sculptedLeft || sculptedRight;
  const hasPcbLift = useStandardPcb && !isSculpted;
  // What each half's finished case fails (`validation/caseFailures.ts`).
  const caseFailuresLeft = useGeometryStore(s => s.caseFailuresLeft);
  // Each half's parts on its walls (the MCU, the TRRS), each on its mount, as its engine built them.
  const wallMountsLeft = useGeometryStore(s => s.wallMountsLeft);
  const wallMountsRight = useGeometryStore(s => s.wallMountsRight);
  // Each half's parts set in the faceplate, as its engine resolved them.
  const faceplatePartsLeft = useGeometryStore(s => s.faceplatePartsLeft);
  const faceplatePartsRight = useGeometryStore(s => s.faceplatePartsRight);
  const parts = useKeyboardStore(s => s.parts);
  const partSeatsByBoard = useKeyboardStore(s => s.partSeatsByBoard);
  const encoderType = useKeyboardStore(s => s.encoderType);
  const encoderSocket = useKeyboardStore(s => s.encoderSocket);
  const encoderPlacement = useKeyboardStore(s => s.encoderPlacement);
  const isSplit = useKeyboardStore(s => s.isSplit);
  const seatEngine = useSeatEngine();
  const activeBoard = useBoardStore(s => s.activeBoard);
  // The body each half's parts are named on: its own on a split board, the one body else.
  const leftBody = activeBoard?.topology.bodies.includes('left') ? 'left' : 'center';
  const rightBody = activeBoard?.topology.bodies.includes('right') ? 'right' : 'center';
  // A part on a wall is hardware: it is a body the keys are checked against at the Hardware stage
  // only, where it is drawn and moved; never at the plate or the Walls stage.
  const partsAtHardware = useGeometryStore(s => caseBuildStage(s) === 'hardware');
  const caseFailuresRight = useGeometryStore(s => s.caseFailuresRight);

  // A half that is out still solves unseen (the right half's screws come from the left's solve),
  // and what it publishes is not the user's to read.
  const leftInPlay = isHalfInPlay(halvesInPlay, 'left');
  const rightInPlay = isHalfInPlay(halvesInPlay, 'right');

  const geometryHealthBoardWarnings = useMemo(() => {
    const warnings: string[] = [];
    if (boardLoadError) warnings.push(boardLoadError);
    if (leftInPlay && mountingHolesMissingLeft) {
      warnings.push('Cannot generate PCB mount columns (left) -- missing mounting hole data');
    }
    if (rightInPlay && mountingHolesMissingRight) {
      warnings.push('Cannot generate PCB mount columns (right) -- missing mounting hole data');
    }
    // The plate is built from the socket bodies: a socket a key sits in (its own, `keySwitchSocketsOf`) with no
    // resolvable model leaves no plate for its half (`useEnclosureGeometries`). Say so here, once per socket.
    if (isInitialized) {
      for (const held of keySwitchSocketsOf([...leftHalfNodes, ...rightHalfNodes], { switchType, socketVariant })) {
        if (resolveSocketModelPath(held.socketVariant, held.switchType, 'left')) continue;
        warnings.push(
          `No socket model for socketVariant "${held.socketVariant}" + switchType "${held.switchType}" -- faceplate cannot build`
        );
      }
    }
    return warnings;
  }, [boardLoadError, leftInPlay, rightInPlay, mountingHolesMissingLeft, mountingHolesMissingRight, isInitialized, leftHalfNodes, rightHalfNodes, socketVariant, switchType]);

  // A flat board skips the throat check: it has no webs between tilted sockets. Every other board runs it, a
  // file-posed one too, whose sculpted plate the app builds and prints. The half transforms are read by the throat
  // check alone, so the report takes them only where it runs and is not solved again when a half is re-centred where
  // it does not.
  const throatSkipped = isFlatBoard;
  const throatLeftTransform = throatSkipped ? UNREAD_HALF_TRANSFORM : leftHalfTransform;
  const throatRightTransform = throatSkipped ? UNREAD_HALF_TRANSFORM : rightHalfTransform;

  // The pair clearance report: each key's keep-out box against every other on its half.
  const pairReport = useMemo(() => {
    if (!isInitialized) {
      return {
        collidingKeyIds: new Set<string>(),
        deficitKeyIds: new Set<string>(),
        thinWebKeyIds: new Set<string>(),
        isValid: true,
        hasCollisions: false,
        totalErrors: 0,
        totalDeficits: 0,
        totalWarnings: 0,
        collisions: [],
        thinWebs: [],
        summary: 'Awaiting the board.',
        evaluatedPairsCount: 0,
        executionTimeMs: 0,
      };
    }
    // A loaded board is checked like any other: its keys are re-placed by the finger well, and each is built from
    // `buildKeepOutBox` at the renderer's own datums.
    return validateKeyboardClearance(
      leftHalfNodes,
      rightHalfNodes,
      throatLeftTransform,
      throatRightTransform,
      {
        switchType,
        keycapProfile: defaultKeycapProfile,
        // The keep-out box is resolved for the board's actual socket variant (`resolveKeepOutSpec`).
        socketVariant,
        columnSpacing,
        rowSpacing,
        // The bodies stand at the stack datum the renderer mounts them at: `glbModelOriginOffsetZMm` on a standard PCB,
        // 0 when hand-wired (`keyModels.switchAndKeycap.tsx`'s `switchZOffset`).
        capDatumLiftMm: hasPcbLift
          ? switchGeometrySpecOf(switchType).glbModelOriginOffsetZMm
          : 0,
        isFlatBoard: throatSkipped,
        // Two stock keys are held to their gap in the file.
        fileSwitches,
        // Each part on its mount, where its engine built it, is a body the keys keep clear of: at
        // the Hardware stage, and only on a real seat (one with no place is drawn at the fallback, unchecked).
        // The parts set in the faceplate are bodies under the plate beside them.
        partBodies: partsAtHardware ? {
          left: [...partBodiesOf(wallMountsLeft, parts, leftBody, seatEngine), ...faceplateBodiesOf(faceplatePartsLeft, parts, leftBody)],
          right: [...partBodiesOf(wallMountsRight, parts, rightBody, seatEngine), ...faceplateBodiesOf(faceplatePartsRight, parts, rightBody)],
        } : {},
      },
    );
  }, [
    wallMountsLeft,
    wallMountsRight,
    faceplatePartsLeft,
    faceplatePartsRight,
    leftBody,
    seatEngine,
    rightBody,
    parts,
    partsAtHardware,
    isInitialized,
    hasPcbLift,
    throatSkipped,
    leftHalfNodes,
    rightHalfNodes,
    fileSwitches,
    throatLeftTransform,
    throatRightTransform,
    switchType,
    defaultKeycapProfile,
    socketVariant,
    columnSpacing,
    rowSpacing,
  ]);
  // A half that is out of play shows no failure. A part's lines (not mounted, its misfit,
  // its standing proud) are hardware's (`isHardwareStageKind`): before the Hardware stage there is no part on a wall and the bar says nothing of it. A part in
  // the faceplate is the plate's, so its misfit (`faceplate_misfit`) is listed at every stage.
  // An MCU and an encoder socket on the same face of the PCB at one place are a collision of their own, listed per half.
  // A part on the PCB's underside whose model gives no height figure has no room held under the PCB: a line of its own.
  // A link jack on a split hand-wired board whose controller links the halves itself is not needed (`data/halfLink.ts`,
  // the rule the export's stop reads): a caution on each half that holds the jack, which the user may accept to keep it.
  const sameFaceFailures = useMemo(() => {
    const link = activeBoard && isSplit && !isPcbBoardFile(activeBoard) ? controllerHalfLink(parts) : null;
    const underPcb = partsUnderPcbOf(activeBoard, { parts, partSeatsByBoard, switchType });
    const mcus = parts.filter((part) => part.kind === 'mcu');
    const ofSide = (side: 'left' | 'right'): CaseFailure[] => {
      const body = activeBoard?.topology.bodies.includes(side) ? side : 'center';
      return [
        ...encoderSameFaceAsMcu(activeBoard, body, mcus, encoderType, encoderPlacement, encoderSocket).map(({ id, mcuId }) => ({
          kind: 'parts_same_face' as const,
          message: `The ${side} half's encoder ${id} and its MCU are both on the top face of the PCB, where the two share their place`,
          keyIds: [],
          partId: mcuId,
        })),
        ...(link === null ? [] : parts.filter((part) => isLinkJack(part) && partOnHalf(part, body)).map((part) => ({
          kind: 'link_not_needed' as const,
          message: `The ${side} half's ${needlessJackLine(part, link)}`,
          keyIds: [],
          partId: part.id,
        }))),
        ...underPcb.filter((part) => part.body === body && part.missing !== null).map((part) => ({
          kind: 'part_misfit' as const,
          message: `The ${side} half's ${part.name} under the PCB has no box (${part.missing}): no room is held for it under the PCB`,
          keyIds: [],
          ...(part.id ? { partId: part.id } : {}),
        })),
      ];
    };
    return { left: ofSide('left'), right: ofSide('right') };
  }, [activeBoard, isSplit, parts, partSeatsByBoard, switchType, encoderType, encoderSocket, encoderPlacement]);
  // What a welled board's assignment lacks (a pointer column, a column's home key, a key in no group), or a flat hand
  // the hand's pose does not place (its pointer home key or its primary thumb key not yet set): one line a gap, on the
  // hand's own half, or on the half in play when the hand's is out or the gap belongs to a one-body board.
  const wellGapFailures = useMemo(() => {
    const bodies = activeBoard?.topology.bodies ?? [];
    const sideOf = (hand: 'left' | 'right' | null): 'left' | 'right' =>
      (hand !== null && bodies.includes(hand) && isHalfInPlay(halvesInPlay, hand) ? hand : leftInPlay ? 'left' : 'right');
    const failures = [
      ...assignmentGaps.map((g) => ({ hand: g.hand, failure: assignmentGapFailure(g) })),
      ...flatPoseGaps.map((g) => ({ hand: g.hand, failure: flatPoseGapFailure(g) })),
    ];
    const ofSide = (side: 'left' | 'right'): CaseFailure[] => failures.filter((f) => sideOf(f.hand) === side).map((f) => f.failure);
    return { left: ofSide('left'), right: ofSide('right') };
  }, [activeBoard, halvesInPlay, leftInPlay, assignmentGaps, flatPoseGaps]);
  // The board's height where it cannot stand (under the least the board needs, past its slider's range): built as it
  // stands, the board's line and no half's, one card of every half in play (`onEveryHalf`).
  const welledLeast = useWelledLeast(activeBoard?.id);
  const heightProblem = useKeyboardStore(useShallow((s) => shownBoardHeightProblem(s, activeBoard, welledLeast)));
  const heightFailures = useMemo(() => onEveryHalf(boardHeightFailures(heightProblem), [
    ...(leftInPlay ? ['left' as const] : []), ...(rightInPlay ? ['right' as const] : []),
  ]), [heightProblem, leftInPlay, rightInPlay]);
  // A key whose keycap profile is no profile of the app is drawn with no cap: a line each profile, per half.
  const unknownCapFailures = useMemo(() => {
    const board = { switchType, socketVariant, keycapProfile: defaultKeycapProfile };
    return { left: unknownCapProfileFailures('left', leftHalfNodes, board), right: unknownCapProfileFailures('right', rightHalfNodes, board) };
  }, [leftHalfNodes, rightHalfNodes, switchType, socketVariant, defaultKeycapProfile]);
  // A key on a socket the catalog does not know is kept out of nothing for its socket: a line each refusal, per half.
  const unknownSocketLines = useMemo(() => {
    const board = { switchType, socketVariant };
    return { left: unknownSocketFailures('left', leftHalfNodes, board), right: unknownSocketFailures('right', rightHalfNodes, board) };
  }, [leftHalfNodes, rightHalfNodes, switchType, socketVariant]);
  // A key whose switch axis leans past the limit, as its half stands on the desk, builds a broken case: a red line each
  // key, read from the pose the bar already has (the plus reads the same angle for a key it would add). The angles are
  // the store's `selectFlatTentDeg` and `selectFlatTiltDeg`, the ones the half transforms and the case are built from
  // (`KeyboardCanvas.keyNodes.ts`); the half transform holds the splay, which the throat check's distances do not turn by.
  const tentDeg = useKeyboardStore(s => selectFlatTentDeg(s));
  const tiltDeg = useKeyboardStore(s => selectFlatTiltDeg(s));
  const keyLeanLines = useMemo(
    () => ({ left: keyLeanFailures('left', leftHalfNodes, tentDeg, tiltDeg), right: keyLeanFailures('right', rightHalfNodes, tentDeg, tiltDeg) }),
    [leftHalfNodes, rightHalfNodes, tentDeg, tiltDeg],
  );
  // An encoder key naming no part is drawn as a switch: a line per half naming the keys.
  const encoderNoPartLines = useMemo(
    () => ({ left: encoderNoPartFailures('left', leftHalfNodes), right: encoderNoPartFailures('right', rightHalfNodes) }),
    [leftHalfNodes, rightHalfNodes],
  );
  // The thumb cluster asked for and not shown.
  const clusterFailures = useMemo(() => thumbClusterFailures(
    thumbClusterRefusal, [...(leftInPlay ? ['left' as const] : []), ...(rightInPlay ? ['right' as const] : [])],
  ), [thumbClusterRefusal, leftInPlay, rightInPlay]);
  // The faults that belong to no board go to the log, never to a half (`logReadout.appFaults.ts`): the cluster files
  // left out of the list, written on each board load and each change of the files; the last written gauge's misses, on
  // each board load and each gauge written.
  const shownBoardId = useBoardStore((s) => s.activeBoardId);
  const clusterFilesVersion = useSyncExternalStore(subscribeThumbClusterFiles, readThumbClusterFilesVersion);
  useEffect(() => logInvalidClusterFiles(invalidThumbClusterFiles()), [shownBoardId, clusterFilesVersion]);
  useEffect(() => logInvalidCraftFiles(invalidCraftFiles()), [shownBoardId]);
  const gaugeMisses = useGaugeMisses();
  useEffect(() => logGaugeMisses(gaugeMisses), [shownBoardId, gaugeMisses]);
  // A refused Group act, while the selection it was refused on stands.
  const lastRefusedAct = useSyncExternalStore(subscribeRefusedGroupAct, readRefusedGroupAct);
  const refusedAct = useKeyboardStore((s) => standingRefusedGroupAct(lastRefusedAct, s));
  // Each half's placed screws standing on a socket or the PCB, in the store as the case's failures (the export reads them).
  const fastenerLayoutLeft = useGeometryStore((g) => g.fastenerLayoutLeft);
  const fastenerLayoutRight = useGeometryStore((g) => g.fastenerLayoutRight);
  const socketFootprintsLeft = useGeometryStore((g) => g.plateSocketFootprintsLeft);
  const socketFootprintsRight = useGeometryStore((g) => g.plateSocketFootprintsRight);
  const screwLinesLeft = useMemo(() => placedScrewFailures('left', fastenerLayoutLeft, socketFootprintsLeft), [fastenerLayoutLeft, socketFootprintsLeft]);
  const screwLinesRight = useMemo(() => placedScrewFailures('right', fastenerLayoutRight, socketFootprintsRight), [fastenerLayoutRight, socketFootprintsRight]);
  useEffect(() => setBuildFailures('left', 'placedScrews', screwLinesLeft), [screwLinesLeft]);
  useEffect(() => setBuildFailures('right', 'placedScrews', screwLinesRight), [screwLinesRight]);
  // The last Save or Save As that was refused, for the board shown.
  const saveRefusal = useSaveRefusal();
  const saveWarning = useSaveWarning();
  const keymapRefusal = useKeymapRefusal();
  const addRefusal = useAddRefusal();
  // The Assign panel's act waiting for a yes, why the last one did not happen, and the thumb keys the last one moved.
  const assignAsk = useAssignStore((s) => s.ask);
  const assignRefusal = useAssignStore((s) => s.refusal);
  const assignMoved = useAssignStore((s) => s.moved);
  const assignBoardId = useAssignStore((s) => s.board?.id ?? null);
  const fileRefusalLines = useMemo(() => {
    const inPlay = [...(leftInPlay ? ['left' as const] : []), ...(rightInPlay ? ['right' as const] : [])];
    const refused = refusalFailures(saveRefusal, shownBoardId, inPlay);
    const warned = saveWarningFailures(saveWarning, shownBoardId, inPlay);
    const keymap = keymapRefusalFailures(keymapRefusal, shownBoardId, inPlay);
    const added = addRefusalFailures(addRefusal, shownBoardId, inPlay);
    const assign = assignLineFailures(assignAsk, assignRefusal, assignMoved, assignBoardId, shownBoardId, inPlay);
    return {
      left: [...refused.left, ...warned.left, ...keymap.left, ...added.left, ...assign.left],
      right: [...refused.right, ...warned.right, ...keymap.right, ...added.right, ...assign.right],
    };
  }, [saveRefusal, saveWarning, keymapRefusal, addRefusal, assignAsk, assignRefusal, assignMoved, assignBoardId, shownBoardId, leftInPlay, rightInPlay]);
  // The stop's lines: a held move's line on its own times, and the pairs a drag is held against while it pushes.
  const stopLines = useStopLines();
  // The cautions the user accepted (`acceptedCautions.ts`): the one place a line leaves the counts and the lit keys.
  const acceptedCautions = useAcceptedCautions();
  // The shown board's thumb moves as the pose reads them: a pair's line between a thumb key and a finger key of a hand
  // that carries one offers the Push clear (`pushClear.ts`).
  const shownThumbMoves = useKeyboardStore((s) => (shownBoardId ? posedThumbDeltasOf(s)[shownBoardId] : undefined));
  const pushOffered = useMemo(
    () => withPushClearFixes(pairReport, leftHalfNodes, rightHalfNodes, shownThumbMoves),
    [pairReport, leftHalfNodes, rightHalfNodes, shownThumbMoves],
  );
  const barReport = useMemo(
    () => {
      const shown = (failures: CaseFailure[]): CaseFailure[] =>
        (partsAtHardware ? failures : failures.filter((f) => !isHardwareStageKind(f.kind)));
      return withAcceptedCautions(withCaseFailures(
        pushOffered,
        leftInPlay ? [...heightFailures.left, ...wellGapFailures.left,...unknownCapFailures.left, ...unknownSocketLines.left, ...keyLeanLines.left, ...encoderNoPartLines.left, ...shown(caseFailuresLeft), ...sameFaceFailures.left, ...clusterFailures.left, ...fileRefusalLines.left, ...refusedActFailures(refusedAct, 'left')] : [],
        rightInPlay ? [...heightFailures.right, ...wellGapFailures.right,...unknownCapFailures.right, ...unknownSocketLines.right, ...keyLeanLines.right, ...encoderNoPartLines.right, ...shown(caseFailuresRight), ...sameFaceFailures.right, ...clusterFailures.right, ...fileRefusalLines.right, ...refusedActFailures(refusedAct, 'right')] : [],
      ), acceptedCautions);
    },
    [pushOffered, heightFailures, leftInPlay, rightInPlay, caseFailuresLeft, caseFailuresRight, partsAtHardware, sameFaceFailures, wellGapFailures, unknownCapFailures, unknownSocketLines, keyLeanLines, encoderNoPartLines, clusterFailures, fileRefusalLines, refusedAct, acceptedCautions],
  );
  // The bar's cards, one a fault: a line and its twin on the other half one card (`barCards.ts`). The twins are read off
  // the shown board's keys as they stand when the lines change; an edit that changes a key's twin changes the keys'
  // nodes, and so the lines.
  const validationReport = useMemo(() => withBarCards(withStopLines(barReport, stopLines), shownTwinOf()), [barReport, stopLines]);

  // The export reads the bar: every line it lists but the stop's is published for it, and leaves with the line.
  // Before the board is ready there is no report (an empty one would read as no failures), and none once the viewport
  // is gone.
  useEffect(() => {
    publishBarReport(isInitialized ? barReport : null);
  }, [barReport, isInitialized]);
  useEffect(() => () => publishBarReport(null), []);

  const minCavityHeightMm = useKeyboardStore(s => s.minCavityHeightMm);

  // The desk lift: the lowest point any half in play has built (its floor, the feet if built; at the plate stage the
  // plate), each under its own half transform, stands on the grid, for every engine and stage. While no half in play
  // has built a case the store keeps the last one, so the lift holds.
  const caseLowestZ = useGeometryStore((g) => Math.min(
    (leftInPlay ? g.caseLowestZLeft : null) ?? Infinity,
    (rightInPlay ? g.caseLowestZRight : null) ?? Infinity,
  ));
  // Held while a key drag runs, as the halves' centring is (`useHeldDuringKeyDrag`): a dragged key or cluster
  // re-poses the case, which would lift or drop the whole scene every frame. The release re-seats it once.
  const liveZShift = Number.isFinite(caseLowestZ) ? -caseLowestZ : 0;
  const globalZShift = useHeldDuringKeyDrag(liveZShift);

  // The report as the collisions bar has it, and the board warnings beside it, for the dev channel's `collisions` and
  // `bar` commands.
  useEffect(() => {
    useGeometryStore.setState({ validationReport });
  }, [validationReport]);
  useEffect(() => {
    useGeometryStore.setState({ boardWarnings: geometryHealthBoardWarnings });
  }, [geometryHealthBoardWarnings]);

  return { geometryHealthBoardWarnings, validationReport, globalZShift, minCavityHeightMm };
}
