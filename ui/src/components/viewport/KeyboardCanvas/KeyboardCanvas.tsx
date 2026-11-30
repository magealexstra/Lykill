/**
 * The viewport: the loaded board's two halves (or its one body) as key nodes, flat or welled, under their assembly
 * transforms, with the case, the validation report and the overlays.
 *
 * The family-prefixed modules: `KeyboardCanvas.keyNodes.ts` (key-node generation), `KeyboardCanvas.validation/`
 * (clearance validation + the desk lift), `KeyboardCanvas.headerBar.tsx` (telemetry header),
 * `KeyboardCanvas.scene.tsx` (the keyboard in the shell's R3F `<Canvas>`). This root keeps the store reads,
 * the effects and hook composition, and puts the header bar, the scene and the edit toolbar in the canvas shell's
 * frame (`canvasShell/canvasShell.frame.tsx`: the lost-context overlay and the view selector).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useMemo, useEffect } from 'react';
import { invalidate } from '@react-three/fiber';
import { useShallow } from 'zustand/react/shallow';
import { type KeyboardState, useKeyboardStore, selectIsPcbRendered } from '@/stores/keyboardStore';
import { fileSetsPose } from '@/types/lykillBoard';
import type { BadgeShown } from '../../common/boardBadges';
import { isHalfInPlay, selectHalvesInPlay } from '@/stores/keyboardStore/helpers';
import { keyCountOnSides, keyCountsOf } from '@/stores/keyboardStore/keyboardStore.keyCounts';
import type { KeyCounts } from '@/data/boardKeyCounts';
import { shownAssignmentOf } from '@/stores/keyboardStore/keyboardStore.assignmentEdits';
import { selectIsPcbBoardUnshowable, unshowablePcbBoardReason } from '@/stores/keyboardStore/keyboardStore.pcbMode';
import { useSeedBoardThumbShape } from './KeyboardCanvas.thumbShapeSeed';
import { useGeometryStore } from '@/stores/geometryStore';
import { useBoardStore } from '@/stores/boardStore';
import { keymapLayoutProblem } from '@/data/layouts';
import { keymapGapLine } from '@/data/boardHalves';
import { shownKeymapOf } from '@/stores/keyboardStore/keyboardStore.keymapShown';
import { flatCaseLineShown } from '@/stores/keyboardStore/keyboardStore.floorClamps';
import { isPcbTierBoard } from '@/data/boardLoader';
import { flatPoseGapsOf } from '@/data/boardLoader.assignmentNeeds';
import { assignmentGapsNamedOf, isLoadedBoardShownFlat } from '../sculpted/sculptedShell/sculptedShell.engine';
import { FloatingTransformToolbar } from '../FloatingTransformToolbar';
import { KeyboardCanvasHintLine } from './KeyboardCanvas.hintLine';
import { KeyEditLayer } from '../KeyEditWindow';
import { useKeyboardKeyNodes } from './KeyboardCanvas.keyNodes';
import { useViewportValidation } from './KeyboardCanvas.validation';
import { KeyboardCanvasHeaderBar } from './KeyboardCanvas.headerBar';
import { KeyboardCanvasScene } from './KeyboardCanvas.scene';
import { usePublishShownKeyPoses } from '../SelectionGizmo';
import { isSingleBodyBoard } from '../flat/flatEdits/flatEdits.store';
import { sculptedBoardHeightOf } from '../sculpted/sculptedShell/sculptedShell.height';
import { useWelledLeast } from '../sculpted/sculptedShell/sculptedShell.reach';
import { setLivePoseSource } from '../validation/poseReadout';
import { CanvasShell } from '../canvasShell/canvasShell.frame';
import { SHOWN_LAYOUT_STATE_KEYS, pickStateKeys } from './KeyboardCanvas.stateKeys';

/**
 * The store fields the key nodes are generated and centred from: the shown layout's (`SHOWN_LAYOUT_STATE_KEYS`), the
 * halves' split and tilt (the centring's alone), and the user's off-PCB switch edits. A new store input of `useKeyboardKeyNodes` is added here only.
 */
const KEY_NODE_STATE_KEYS = [
  ...SHOWN_LAYOUT_STATE_KEYS,
  'isSplit', 'splitDistance', 'splitAngle', 'tiltAngle', 'offPcbSwitchesByBoard', 'removedNativeSwitchIdsByBoard',
] as const satisfies ReadonlyArray<keyof KeyboardState>;

/** The store fields the canvas itself reads. */
const CANVAS_STATE_KEYS = [
  'isInitialized', 'formFactor', 'boardHalves', 'ergonomicMode',
  'isCustomErgoUnlocked', 'useStandardPcb', 'activeBorderSide',
  'columnSpacing', 'rowSpacing',
  'switchType', 'defaultKeycapProfile', 'remapToSwitchPitch',
  'selectedKeyId', 'setSelectedKey', 'selectedMembers', 'toggleSelectedKey', 'selectionScope',
  'transformTool', 'showSwitches', 'showKeycaps',
  'offPcbSwitchesByBoard', 'removedNativeSwitchIdsByBoard', 'assignmentEditsByBoard', 'keymapEditsByBoard',
  'thumbClusterId', 'boardThumbShapes',
  'viewportMode', 'openEditMenu',
] as const satisfies ReadonlyArray<keyof KeyboardState>;

/** The viewport: one line pointing at the board dropdown until a board is picked, then the board's canvas. */
export const KeyboardCanvas: React.FC = () => {
  const activeBoardId = useBoardStore((s) => s.activeBoardId);
  if (activeBoardId === null) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-void">
        <p className="text-wool font-mono text-sm">Pick a board to start</p>
      </div>
    );
  }
  return <BoardCanvas activeBoardId={activeBoardId} />;
};

const BoardCanvas: React.FC<{ activeBoardId: string }> = ({ activeBoardId }) => {
  const {
    isInitialized, formFactor, boardHalves, ergonomicMode,
    isCustomErgoUnlocked, useStandardPcb, activeBorderSide,
    columnSpacing, rowSpacing,
    switchType, defaultKeycapProfile, remapToSwitchPitch,
    selectedKeyId, setSelectedKey, selectedMembers: selectedKeyIds, toggleSelectedKey, selectionScope,
    transformTool, showSwitches, showKeycaps,
    offPcbSwitchesByBoard, removedNativeSwitchIdsByBoard, assignmentEditsByBoard, keymapEditsByBoard,
    thumbClusterId, boardThumbShapes,
    viewportMode, openEditMenu,
  } = useKeyboardStore(useShallow((s) => pickStateKeys(CANVAS_STATE_KEYS, s)));
  // The key nodes' store inputs, read from the one list.
  const keyNodeState = useKeyboardStore(useShallow((s) => pickStateKeys(KEY_NODE_STATE_KEYS, s)));

  const mountingHolesMissingLeft = useGeometryStore((g) => g.mountingHolesMissingLeft);
  const mountingHolesMissingRight = useGeometryStore((g) => g.mountingHolesMissingRight);

  // The board open's lines, written where the board was picked (a failed load's message among them); they reach the
  // geometry health banner as a board warning.
  const boardMetadataError = useKeyboardStore((s) => s.boardMetadataError);

  // The file the pick loaded; the viewport draws it and loads nothing. While a newly picked board loads, the store
  // still holds the previous file under the new id: no nodes are built from it, and the keys and the case follow once
  // the new board's file and its facts land together.
  const activeBoard = useBoardStore((s) => (s.activeBoard !== null && s.activeBoard.id === s.activeBoardId ? s.activeBoard : null));
  // The keymap the board shows: the session's edit over the file's.
  const shownKeymap = shownKeymapOf(keymapEditsByBoard, activeBoard);
  // The flat case's line (what the flat floors raised of the saved case), the flat engine's: in the bar only while the
  // board is on it, after the open's other lines.
  const flatCaseLine = useKeyboardStore((s) => flatCaseLineShown(s, activeBoard));
  const openLines = [boardMetadataError, flatCaseLine].filter((line): line is string => Boolean(line)).join(' ') || null;

  // "A PCB is rendered" is the one fact the key-node path, the PCB
  // mesh (`RealisticPCBSubstrate`) and the baseplate standoff columns (`CaseMeshRenderer`) read.
  // A side with no PCB GLB draws no mesh inside `RealisticPCBSubstrate`; no asset gate here.
  const isPcbMode = useKeyboardStore(selectIsPcbRendered);

  // ---------------------------------------------------------------------------
  // Demand-Driven Viewport Rendering Triggers (frameloop="demand")
  // ---------------------------------------------------------------------------

  // Invalidate on store state mutations (keyboard parameters, transforms, etc.)
  useEffect(() => {
    const unsubscribe = useKeyboardStore.subscribe(() => {
      invalidate();
    });
    return unsubscribe;
  }, []);

  // Flatness is the applied mode's property, not the board's: radii have no meaning, so flat = not Ergonomic
  // mode, full stop, the engine's one answer (`isLoadedBoardShownFlat`). One derived value, used everywhere: the key
  // nodes' `isFlatBoard`, the header's shape label, and the validation engine's `isFlatBoard` option. No gap in the
  // assignment makes a board flat; the bar names the gaps (`assignmentGaps` below).
  const isFlatBoard = isLoadedBoardShownFlat({ ergonomicMode });
  // A board shown flat is posed by the hand in plan when the Hand Pose is on and it is a custom board (not a PCB board,
  // not one whose file sets its pose) whose assignment has the pointer home key, and the primary thumb key for the
  // thumb; the bar says what to set. With the Hand Pose off nothing is posed and nothing is asked.
  const flatHandPose = keyNodeState.flatHandPose;
  const flatPoseGaps = useMemo(
    () => (flatHandPose && (isFlatBoard || isPcbMode) && activeBoard && !fileSetsPose(activeBoard) && !isPcbTierBoard(activeBoard.id)
      ? flatPoseGapsOf(shownAssignmentOf(assignmentEditsByBoard, activeBoard))
      : []),
    [flatHandPose, isFlatBoard, isPcbMode, assignmentEditsByBoard, activeBoard],
  );
  // A board with one body renders once, in the left slot: the kinematics filter matches `center`
  // switches for any requested side, so a second call would draw it twice.
  const boardBodies = activeBoard?.topology.bodies;
  const isSingleBody = isSingleBodyBoard(activeBoard);
  // Which halves generate (the Matrix tab's choice; a one-body board is always Both). A half
  // that is out gets no nodes, so nothing below draws or builds it; its data is kept, and Both brings it back.
  const halvesInPlay = selectHalvesInPlay({ boardHalves, formFactor }, activeBoard);
  // The body to read when there is only one. Usually "center", but a one-handed
  // board is single-bodied and named "left" or "right" (canonical spec 6.2).
  const primaryBody = (boardBodies && boardBodies.length === 1 ? boardBodies[0] : 'left') as
    'left' | 'right' | 'center';
  // A sculpted board's height, carried by its key nodes, on the read of its least (the reach its builds land).
  const welledLeast = useWelledLeast(activeBoard?.id);
  const boardHeightMm = useKeyboardStore((st) => sculptedBoardHeightOf(st, activeBoard, welledLeast));

  // A hand shown welled with no own thumb shape gets one, seeded from flat.
  useSeedBoardThumbShape();

  const { leftHalfNodes, rightHalfNodes, leftCaseNodes, leftHalfTransform, rightHalfTransform, fileSwitches, thumbClusterRefusal } = useKeyboardKeyNodes({
    ...keyNodeState,
    activeBoardId,
    isInitialized, activeBoard,
    primaryBody, isSingleBodyBoard: isSingleBody, isFlatBoard, halvesInPlay, boardHeightMm,
  });
  // What the welled board's assignment lacks, named in the bar: a pointer column, a column's home key, a key in no
  // group among the shown board's keys.
  const assignmentGaps = useMemo(
    () => assignmentGapsNamedOf({ ergonomicMode, useStandardPcb, assignmentEditsByBoard }, activeBoard, fileSwitches ?? []),
    [ergonomicMode, useStandardPcb, assignmentEditsByBoard, activeBoard, fileSwitches],
  );
  // The shown keys, for the group turns made outside the gizmo (Q / E, the nudge card): the store holds no poses.
  usePublishShownKeyPoses(leftHalfNodes, rightHalfNodes, leftHalfTransform, rightHalfTransform);

  const { geometryHealthBoardWarnings, validationReport, globalZShift, minCavityHeightMm } = useViewportValidation({
    isInitialized, isFlatBoard, leftHalfNodes, rightHalfNodes, fileSwitches, leftHalfTransform, rightHalfTransform, halvesInPlay,
    assignmentGaps, flatPoseGaps, mountingHolesMissingLeft, mountingHolesMissingRight, thumbClusterRefusal,
    // A PCB board whose file names no switch standard is shown as nothing, and a keymap naming a layout the app does
    // not have prints QMK's legends; this says why, and names a half of the board with no keymap (a Save As of both
    // halves from one leaves the new half's layer empty).
    boardLoadError: openLines
      ?? (selectIsPcbBoardUnshowable({ useStandardPcb, isCustomErgoUnlocked }, activeBoard)
        ? unshowablePcbBoardReason(activeBoard?.name ?? activeBoardId)
        : keymapLayoutProblem(shownKeymap) ?? keymapGapLine(activeBoard, shownKeymap)),
    switchType, defaultKeycapProfile, columnSpacing, rowSpacing, useStandardPcb,
  });

  const isUnibodyPcb = useStandardPcb && activeBoard ? activeBoard.topology.isSplit === false : false;
  const showLeft = isHalfInPlay(halvesInPlay, 'left');
  const showRight = !isUnibodyPcb && isHalfInPlay(halvesInPlay, 'right');

  // The nodes the viewport draws, for the collisions bar's POSE entry (read, never solved).
  const poseSource = useMemo(() => ({
    nodes: [...(showLeft ? leftHalfNodes : []), ...(showRight ? rightHalfNodes : [])],
    fileSwitches,
  }), [showLeft, showRight, leftHalfNodes, rightHalfNodes, fileSwitches]);
  // The same source for the pose's readers outside the entry (the dev channel's sendPose).
  useEffect(() => { setLivePoseSource(poseSource); return () => setLivePoseSource(null); }, [poseSource]);

  // The keys and thumb keys the board shows, by body: the store's one count (`keyCountsOf`), so it never drifts from
  // what the render itself shows.
  const keyCounts = useMemo((): KeyCounts | null => {
    if (!activeBoard) return null;
    return keyCountsOf(activeBoard, {
      offPcbSwitchesByBoard, removedNativeSwitchIdsByBoard, assignmentEditsByBoard, keymapEditsByBoard, thumbClusterId,
      ergonomicMode, useStandardPcb, isCustomErgoUnlocked, boardThumbShapes,
      switchType, defaultKeycapProfile, remapToSwitchPitch,
    });
  }, [
    activeBoard, offPcbSwitchesByBoard, removedNativeSwitchIdsByBoard, assignmentEditsByBoard, keymapEditsByBoard,
    thumbClusterId, ergonomicMode, useStandardPcb, isCustomErgoUnlocked,
    boardThumbShapes, switchType, defaultKeycapProfile, remapToSwitchPitch,
  ]);

  // How the board is shown, handed to the badge generator: the applied mode, the switch in use and the keys counted.
  const shownBadges = useMemo((): BadgeShown => ({
    shape: isFlatBoard ? 'flat' : 'welled',
    switchType,
    ...(activeBoard && keyCounts ? {
      keyCount: keyCountOnSides(keyCounts, activeBoard, [...(showLeft ? ['left' as const] : []), ...(showRight ? ['right' as const] : [])]),
      thumbCounts: keyCounts.thumbs,
    } : {}),
    keymap: shownKeymap,
  }), [isFlatBoard, switchType, activeBoard, keyCounts, showLeft, showRight, shownKeymap]);

  return (
    <CanvasShell
      hud={isInitialized && (
        // Unified Top Viewport Flex Header Bar
        <KeyboardCanvasHeaderBar
          board={activeBoard}
          shown={shownBadges}
          viewportMode={viewportMode}
          validationReport={validationReport}
          geometryHealthBoardWarnings={geometryHealthBoardWarnings}
          poseSource={poseSource}
          onSelectKeyForHealth={(id) => {
            setSelectedKey(id);
            openEditMenu();
          }}
        />
      )}
      scene={(shell) => (
      <KeyboardCanvasScene
        {...shell}
        globalZShift={globalZShift}
        isInitialized={isInitialized}
        leftHalfNodes={leftHalfNodes}
        rightHalfNodes={rightHalfNodes}
        leftCaseNodes={leftCaseNodes}
        leftHalfTransform={leftHalfTransform}
        rightHalfTransform={rightHalfTransform}
        showLeft={showLeft}
        showRight={showRight}
        minCavityHeightMm={minCavityHeightMm}
        activeBoard={activeBoard}
        isPcbMode={isPcbMode}
        switchType={switchType}
        selectedKeyId={selectedKeyId}
        selectionScope={selectionScope}
        // The header's edit scope lights only the keys it names; a one-body board has no halves to tell apart.
        editSide={isSingleBody ? 'both' : activeBorderSide}
        validationReport={validationReport}
        showSwitches={showSwitches}
        showKeycaps={showKeycaps}
        setSelectedKey={setSelectedKey}
        selectedMembers={selectedKeyIds}
        toggleSelectedKey={toggleSelectedKey}
        openEditMenu={openEditMenu}
        transformTool={transformTool}
      />
      )}
      // Floating edit toolbar (tool, scope, snap, change switch, Edit menu). Shown in every
      // 3D-canvas mode (3D, thickness), not only '3d'. The heat-map
      // legend is a popout of the header bar (`KeyboardCanvas.hudPopout.tsx`). The hint line at the bottom centre, and
      // the right-click's menu and key edit window.
      overlay={isInitialized && (
        <>
          <FloatingTransformToolbar />
          <KeyboardCanvasHintLine />
          <KeyEditLayer />
        </>
      )}
    />
  );
};
