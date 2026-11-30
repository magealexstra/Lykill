/**
 * KeyboardCanvas R3F scene subtree: the keyboard in the canvas shell's scene (`canvasShell/canvasShell.scene.tsx`, the
 * `<Canvas>`, the lights and the camera's controls): the case shell, PCB substrate, switches/keycaps for both halves,
 * and the three interactive gizmos, then the key-moving hotkeys and the axis compass after the
 * controls, and the removed switches' ghosts (`KeyboardCanvas.ghosts.tsx`) in each half's frame. A missed click or tap
 * clears the key selection and ends the ghost view; a missed right-click closes the right-click menu. `KeyboardCanvas.tsx` holds the
 * store reads and passes them down; the scene subscribes to what only it reads (the plate toggle, the
 * row / column scope set's inputs).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { useShallow } from 'zustand/react/shallow';

import { useKeyboardStore, type KeyboardState } from '@/stores/keyboardStore';
import { loadedBoardOf } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { useBoardStore } from '@/stores/boardStore';
import type { LykillBoard } from '@/types/lykillBoard';
import { RealisticSwitchAndKeycap } from '../keyModels';
import { KeyNode } from '@/types/keyboardTypes';
import { CaseMeshRenderer } from '../CaseMeshRenderer';
import { RealisticPCBSubstrate } from '../RealisticPCBSubstrate';
import { AdjacencyOverlay } from '../AdjacencyOverlay';
import { ViewportHotkeysController } from '../useViewportHotkeys';
import type { ClearanceValidationReport } from '../validation/types';
import { useHoveredAcceptedBodies } from '../validation/acceptedCautions.store';
import { RestGizmo, SelectionGizmo, isGizmoClickGuarded } from '../SelectionGizmo';
import { KeyboardCanvasPartNodes } from './KeyboardCanvas.partNode';
import { KeyboardCanvasGhosts } from './KeyboardCanvas.ghosts';
import { KeyboardCanvasTipDots } from './KeyboardCanvas.tipDots';
import { FlatEditsDotsGizmo, FlatEditsFastenerGizmo, FlatEditsFootGizmo, FlatEditsHoleGizmo } from '../flat/flatEdits';
import { ViewportAxisCompass } from '../ViewportAxisCompass';
import type { HalfTransform } from '../assemblyViewerTransforms';
import { getSelectionHighlight } from './KeyboardCanvas.keyNodes';
import { scopeSetIdsOf, selectedKeySetOf } from '@/stores/keyboardStore/selectionActions';
import type { BorderSide } from '@/types/keyboardTypes.flatEdits';
import { type CanvasShellHandles, CanvasShellScene } from '../canvasShell/canvasShell.scene';
import { FIT_EXCLUDED } from '../CameraController.fit';
import { useKeyEditWindowStore } from '../KeyEditWindow';
import { pickStateKeys, EFFECTIVE_SWITCH_STATE_KEYS } from './KeyboardCanvas.stateKeys';

interface KeyboardCanvasSceneProps extends CanvasShellHandles, Pick<KeyboardState,
  | 'selectedKeyId' | 'selectionScope'
  | 'showSwitches' | 'showKeycaps' | 'setSelectedKey' | 'selectedMembers' | 'toggleSelectedKey'
  | 'openEditMenu' | 'transformTool'
  | 'switchType'
> {
  /** Which half's keys may light up as selected: the header's edit scope (`activeBorderSide`). */
  editSide: BorderSide;
  globalZShift: number;
  isInitialized: boolean;
  /** The halves in play: a half that is out has none. */
  leftHalfNodes: KeyNode[];
  rightHalfNodes: KeyNode[];
  /** What the left case hook builds from (`UseKeyboardKeyNodesResult.leftCaseNodes`); drawn only with `showLeft`. */
  leftCaseNodes: KeyNode[];
  leftHalfTransform: HalfTransform;
  rightHalfTransform: HalfTransform;
  showLeft: boolean;
  showRight: boolean;
  minCavityHeightMm: number;
  activeBoard: LykillBoard | null;
  isPcbMode: boolean;
  validationReport: ClearanceValidationReport;
}

export const KeyboardCanvasScene: React.FC<KeyboardCanvasSceneProps> = ({
  setWebglContextLost,
  controlsRef,
  targetView,
  setTargetView,
  globalZShift,
  isInitialized,
  leftHalfNodes,
  rightHalfNodes,
  leftCaseNodes,
  leftHalfTransform,
  rightHalfTransform,
  showLeft,
  showRight,
  minCavityHeightMm,
  activeBoard,
  isPcbMode,
  switchType,
  selectedKeyId,
  selectionScope,
  editSide,
  validationReport,
  showSwitches,
  showKeycaps,
  setSelectedKey,
  selectedMembers: selectedKeyIds,
  toggleSelectedKey,
  openEditMenu,
  transformTool,
}) => {
  const showPlate = useKeyboardStore((s) => s.showPlate);
  // The group the camera fits to: the board's own drawing (case, PCB, both halves' keys, parts), none of the gizmos or overlays.
  const fitContentRef = useRef<Group | null>(null);
  // The keys a row / column scope holds: read over the effective switches (every store field they are made from), the
  // loaded board, each subscribed.
  const scopeSetState = useKeyboardStore(useShallow((s) => pickStateKeys(EFFECTIVE_SWITCH_STATE_KEYS, s)));
  const loadedBoard = useBoardStore(loadedBoardOf);
  const scopeMembers = useMemo(() => {
    const ids = scopeSetIdsOf({ ...scopeSetState, selectedKeyId, selectionScope }, loadedBoard);
    return ids ? new Set(ids) : null;
  }, [scopeSetState, selectedKeyId, selectionScope, loadedBoard]);
  // Ctrl-click (Cmd-click) adds a key to the selection or removes it.
  const selectedKeySet = selectedKeySetOf({ selectedKeyId, selectedMembers: selectedKeyIds });
  const hideRemovedGhosts = useKeyboardStore((s) => s.hideRemovedGhosts);
  // An accepted caution lights no key (`withAcceptedCautions`): its keys are marked faintly only while its card is hovered.
  const hoveredAccepted = useHoveredAcceptedBodies();
  const acceptedMarks = useMemo(() => new Set(hoveredAccepted), [hoveredAccepted]);
  const selectKey = (id: string, isCtrl: boolean | undefined) => {
    hideRemovedGhosts();
    // A key picked in the keymap overlay is placed on the keycap clicked (or waits there for its arguments), and the
    // click selects nothing.
    if (useKeyboardStore.getState().assignKeymapKey(id)) return;
    if (isCtrl) toggleSelectedKey(id);
    else setSelectedKey(id);
    openEditMenu();
  };

  return (
    <CanvasShellScene
      setWebglContextLost={setWebglContextLost}
      controlsRef={controlsRef}
      targetView={targetView}
      setTargetView={setTargetView}
      // The open is the loaded board's file, which the nodes are made from.
      fit={{ contentRef: fitContentRef, openKey: activeBoard?.id ?? null }}
      onPointerMissed={(e) => {
        // A right-click on empty canvas closes the right-click menu (Fiber calls this for a contextmenu too).
        if (e.button === 2) useKeyEditWindowStore.getState().closeMenu();
        // Only a left click clears (Fiber also calls this for a double-click), and never during a gizmo press, drag or
        // release.
        if (e.button !== 0 || isGizmoClickGuarded()) return;
        setSelectedKey(null);
        hideRemovedGhosts();
      }}
      // A finger tap on empty canvas clears the selection, as a mouse click does.
      onTapMiss={() => {
        setSelectedKey(null);
        hideRemovedGhosts();
      }}
      tail={
        <>
          {/* The viewport's hotkeys: the step keys' cluster, the scope and tool keys */}
          <ViewportHotkeysController />

          {/* Bottom-Left Camera-Aligned Axis Compass: Board for the selected key, World with none */}
          <ViewportAxisCompass
            selectedKeyId={selectedKeyId}
            leftHalfTransform={leftHalfTransform}
            rightHalfTransform={rightHalfTransform}
            leftNodes={leftHalfNodes}
            rightNodes={rightHalfNodes}
          />
        </>
      }
    >
    <group position={[0, 0, globalZShift]}>
      {isInitialized && (
        <>
          <group ref={fitContentRef}>
          {/* 3D Real-Time Case Shell, Plate Webbing, Sidewalls, & Baseplate */}
          <CaseMeshRenderer
            leftNodes={leftCaseNodes}
            rightNodes={rightHalfNodes}
            leftTransform={leftHalfTransform}
            rightTransform={rightHalfTransform}
            showLeft={showLeft}
            showRight={showRight}
            minCavityHeightMm={minCavityHeightMm}
            boardMetadata={activeBoard}
          />

          {/* The PCB substrate and its sockets while a PCB is rendered */}
          {isPcbMode && (
            <RealisticPCBSubstrate
              leftTransform={leftHalfTransform}
              rightTransform={rightHalfTransform}
              showLeft={showLeft}
              showRight={showRight}
            />
          )}

          {/* Left Keyboard Half Switches & Keycaps */}
          {showLeft && (showSwitches || showKeycaps || showPlate) && (
            <group
              position={leftHalfTransform.position}
              rotation={leftHalfTransform.rotation}
              scale={leftHalfTransform.scale}
            >
              {leftHalfNodes.map((k) => {
                const highlight = getSelectionHighlight(
                  k, selectedKeyId, selectionScope, leftHalfNodes, rightHalfNodes, editSide, selectedKeySet, scopeMembers,
                );
                const isColliding = validationReport.collidingKeyIds.has(k.keyId);
                const isClearanceDeficit = validationReport.deficitKeyIds.has(k.keyId);
                const isThinWeb = validationReport.thinWebKeyIds.has(k.keyId);
                const isAcceptedMark = acceptedMarks.has(k.keyId);

                return (
                  <RealisticSwitchAndKeycap
                    key={k.keyId}
                    keyNode={k}
                    switchType={switchType}
                    isSelected={highlight.isSelected}
                    isSecondarySelected={highlight.isSecondary}
                    isColliding={isColliding}
                    isClearanceDeficit={isClearanceDeficit}
                    isThinWeb={isThinWeb}
                    isAcceptedMark={isAcceptedMark}
                    showKeycaps={showKeycaps}
                    showSwitches={showSwitches}
                    onSelect={(id, isCtrl) => selectKey(id, isCtrl)}
                  />
                );
              })}
              <group userData={FIT_EXCLUDED}>
                <AdjacencyOverlay
                  side="left"
                  leftNodes={leftHalfNodes}
                  rightNodes={rightHalfNodes}
                />
                <KeyboardCanvasGhosts side="left" switchType={switchType} showKeycaps={showKeycaps} showSwitches={showSwitches} />
              </group>
            </group>
          )}

          {/* Right Keyboard Half Switches & Keycaps */}
          {showRight && (showSwitches || showKeycaps || showPlate) && (
            <group
              position={rightHalfTransform.position}
              rotation={rightHalfTransform.rotation}
              scale={rightHalfTransform.scale}
            >
              {rightHalfNodes.map((k) => {
                const highlight = getSelectionHighlight(
                  k, selectedKeyId, selectionScope, leftHalfNodes, rightHalfNodes, editSide, selectedKeySet, scopeMembers,
                );
                const isColliding = validationReport.collidingKeyIds.has(k.keyId);
                const isClearanceDeficit = validationReport.deficitKeyIds.has(k.keyId);
                const isThinWeb = validationReport.thinWebKeyIds.has(k.keyId);
                const isAcceptedMark = acceptedMarks.has(k.keyId);

                return (
                  <RealisticSwitchAndKeycap
                    key={k.keyId}
                    keyNode={k}
                    switchType={switchType}
                    isSelected={highlight.isSelected}
                    isSecondarySelected={highlight.isSecondary}
                    isColliding={isColliding}
                    isClearanceDeficit={isClearanceDeficit}
                    isThinWeb={isThinWeb}
                    isAcceptedMark={isAcceptedMark}
                    showKeycaps={showKeycaps}
                    showSwitches={showSwitches}
                    onSelect={(id, isCtrl) => selectKey(id, isCtrl)}
                  />
                );
              })}
              <group userData={FIT_EXCLUDED}>
                <AdjacencyOverlay
                  side="right"
                  leftNodes={leftHalfNodes}
                  rightNodes={rightHalfNodes}
                />
                <KeyboardCanvasGhosts side="right" switchType={switchType} showKeycaps={showKeycaps} showSwitches={showSwitches} />
              </group>
            </group>
          )}

          {/* Each half's parts on its walls (the MCU, the TRRS), each on its seat (the selection gizmo below moves the selected one) */}
          <KeyboardCanvasPartNodes
            leftTransform={leftHalfTransform}
            rightTransform={rightHalfTransform}
            showLeft={showLeft}
            showRight={showRight}
            leftNodes={leftHalfNodes}
            rightNodes={rightHalfNodes}
            report={validationReport}
          />
          </group>

          {/* Interactive 6-DOF Transform Gizmo attached to active Selection Datum */}
          <SelectionGizmo
            selectedKeyId={selectedKeyId}
            selectionScope={selectionScope}
            transformTool={transformTool}
            leftNodes={leftHalfNodes}
            rightNodes={rightHalfNodes}
            leftTransform={leftHalfTransform}
            rightTransform={rightHalfTransform}
            orbitControlsRef={controlsRef}
          />

          {/* The border dots: the plate outline's edits and the wall-bottom contour */}
          <FlatEditsDotsGizmo
            leftNodes={leftHalfNodes}
            rightNodes={rightHalfNodes}
            leftTransform={leftHalfTransform}
            rightTransform={rightHalfTransform}
            orbitControlsRef={controlsRef}
          />

          {/* The screw holes (slid along the wall) */}
          <FlatEditsFastenerGizmo
            leftNodes={leftHalfNodes}
            rightNodes={rightHalfNodes}
            leftTransform={leftHalfTransform}
            rightTransform={rightHalfTransform}
            orbitControlsRef={controlsRef}
          />

          {/* The placed feet and the mount legs, both engines */}
          <FlatEditsFootGizmo
            leftTransform={leftHalfTransform}
            rightTransform={rightHalfTransform}
            orbitControlsRef={controlsRef}
          />

          {/* The selected wrist rest: moved in plan and turned about its pivot, both engines */}
          <RestGizmo
            leftTransform={leftHalfTransform}
            rightTransform={rightHalfTransform}
            orbitControlsRef={controlsRef}
          />

          {/* The fingertip dots, while the overlay is shown */}
          <KeyboardCanvasTipDots
            leftNodes={leftHalfNodes}
            rightNodes={rightHalfNodes}
            leftTransform={leftHalfTransform}
            rightTransform={rightHalfTransform}
            showLeft={showLeft}
            showRight={showRight}
            orbitControlsRef={controlsRef}
          />

          {/* The Cutter's holes' dots, both engines */}
          <FlatEditsHoleGizmo
            leftTransform={leftHalfTransform}
            rightTransform={rightHalfTransform}
            orbitControlsRef={controlsRef}
          />
        </>
      )}
    </group>
  </CanvasShellScene>
  );
};
