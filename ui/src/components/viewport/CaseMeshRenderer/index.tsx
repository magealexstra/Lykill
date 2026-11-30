/**
 * CaseMeshRenderer -- the case of both halves. The user's mode decides each half's engine where the half is mounted
 * (`useHalfEngine`): a flat half mounts `FlatCaseHalf`, which runs the flat hook (`useEnclosureGeometries`) and draws
 * its bodies (`KeyboardHalfMesh`); a welled half mounts `SculptedHalfMesh`. Each half has its wrist rest
 * (`HalfWristRest`). The materials (the textures', or the thickness heat map) are chosen here.
 *
 * Standard CAD orientation: Z-up (XY = desk plane, +Z = vertical height).
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useMemo, useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useKeyboardStore, selectIsPcbRendered } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { selectFlatTentDeg, selectFlatTiltDeg } from '@/stores/keyboardStore/helpers';
import { caseWallsShown, useGeometryStore } from '@/stores/geometryStore';
import { settling } from '@/stores/projectStore.settling';
import type { KeyNode } from '@/types/keyboardTypes';
import { resolveCaseFloorDatumZ, resolveFlatWallTopZ } from '../enclosure';
import { pcbThicknessMmFor, type LykillBoard } from '@/types/lykillBoard';
import { resolveSocketPlateThicknessMm } from '@/data/switchGeometry';
import type { HalfTent } from './CaseMeshRenderer.tentBody';
import {
  useTextureMaterial,
  useBaseplateTextureMaterial,
  useBrassMaterial,
  useRubberFootMaterial,
} from '../caseMaterials';
import { heatmapThicknessFor, useThicknessHeatmapMaterial } from '../materials/ThicknessHeatmapMaterial';
import { useHalfEngine } from './useEnclosureGeometries';
import type { UseEnclosureGeometriesProps } from './useEnclosureGeometries/useEnclosureGeometries.types';
import { FlatCaseHalf } from './CaseMeshRenderer.flatHalf';
import { HalfWristRest } from './CaseMeshRenderer.halfWristRest';
import { SculptedHalfMesh } from '../sculpted/sculptedShell/sculptedShell.mesh';
import { wallHeightMinFor } from '../flat/flatEdits/flatEdits.caseStack';
import { isSingleBodyBoard } from '../flat/flatEdits/flatEdits.store';
import { sideHasBody } from '../mountToWall/mountToWall.seat';

export interface CaseMeshRendererProps {
  leftNodes: KeyNode[];
  rightNodes: KeyNode[];
  leftTransform: {
    position: [number, number, number];
    rotation: [number, number, number];
    deskRotation: [number, number, number];
    scale?: [number, number, number];
  };
  rightTransform: {
    position: [number, number, number];
    rotation: [number, number, number];
    deskRotation: [number, number, number];
    scale?: [number, number, number];
  };
  showLeft: boolean;
  showRight: boolean;
  minCavityHeightMm?: number;
  boardMetadata?: LykillBoard | null;
}

export const CaseMeshRenderer: React.FC<CaseMeshRendererProps> = ({
  leftNodes,
  rightNodes,
  leftTransform,
  rightTransform,
  showLeft: leftAsked,
  showRight: rightAsked,
  minCavityHeightMm: propMinCavityHeightMm,
  boardMetadata,
}) => {
  // The one place the two halves are enumerated: a side that stands on no body of the board (the other slot of a
  // one-body board) is not in play, so no engine mounts a build for it and nothing is published for it (no stage, no
  // building flag).
  const showLeft = leftAsked && sideHasBody(boardMetadata?.topology.bodies, 'left');
  const showRight = rightAsked && sideHasBody(boardMetadata?.topology.bodies, 'right');
  const {
    viewportMode,
    showWalls,
    showBase,
    showPlate,
    wristRestEnabled,
    wristRestLayerShown,
    showTentingWedge,
    showHardware,
    useStandardPcb,
    caseMaterial,
    plateMaterial,
    baseplateMaterial,
    wristRestMaterial,
    tentingWedgeTexture,
    wallThicknessMm,
    pcbToleranceMarginMm,
    draftAngle,
    switchType,
    hasTripodMount,
    hasRubberFeet,
    storeMinCavityHeightMm,
    socketVariant,
    underPcbClearanceMm,
    baseplateThicknessMm,
    faceplateScrewSize,
    baseplateScrewSize,
    plateZDelta,
    rimThicknessMm,
    fastenerPositions,
    baseplateFastenerPositionsLeft,
    baseplateFastenerPositionsRight,
    faceplateScrewHeadStyle,
    baseplateScrewHeadStyle,
    fastenerMode,
    magnetSize,
    insertBoreToleranceMm,
    magnetSeatToleranceMm,
    bumponDiameterMm,
    bumponDepthMm,
    pcbMountDestination,
    hiddenFaceplateScrews,
    legsEnabled, legHeightMm, legWidthMm, mountLegEnabled, mountLegInsert, mountLegWidthMm, mountLegHeightMm,
    placedFeetLeft, placedFeetRight, mountLegAtLeft, mountLegAtRight,
  } = useKeyboardStore(useShallow((st) => ({
    viewportMode: st.viewportMode, showWalls: st.showWalls, showBase: st.showBase, showPlate: st.showPlate,
    wristRestEnabled: st.wristRestEnabled, wristRestLayerShown: st.showWristRest, showTentingWedge: st.showTentingWedge, showHardware: st.showHardware,
    useStandardPcb: st.useStandardPcb, caseMaterial: st.caseMaterial, plateMaterial: st.plateMaterial,
    baseplateMaterial: st.baseplateMaterial, wristRestMaterial: st.wristRestMaterial, tentingWedgeTexture: st.tentingWedgeTexture, wallThicknessMm: st.wallThicknessMm, pcbToleranceMarginMm: st.pcbToleranceMarginMm, draftAngle: st.draftAngle,
    switchType: st.switchType, hasTripodMount: st.hasTripodMount, hasRubberFeet: st.hasRubberFeet,
    storeMinCavityHeightMm: st.minCavityHeightMm, socketVariant: st.socketVariant, underPcbClearanceMm: st.underPcbClearanceMm, baseplateThicknessMm: st.baseplateThicknessMm,
    faceplateScrewSize: st.faceplateScrewSize, baseplateScrewSize: st.baseplateScrewSize,
    plateZDelta: st.plateZDelta, rimThicknessMm: st.rimThicknessMm, fastenerPositions: st.fastenerPositions,
    baseplateFastenerPositionsLeft: st.baseplateFastenerPositionsLeft, baseplateFastenerPositionsRight: st.baseplateFastenerPositionsRight,
    faceplateScrewHeadStyle: st.faceplateScrewHeadStyle, baseplateScrewHeadStyle: st.baseplateScrewHeadStyle, fastenerMode: st.fastenerMode, magnetSize: st.magnetSize,
    insertBoreToleranceMm: st.insertBoreToleranceMm, magnetSeatToleranceMm: st.magnetSeatToleranceMm, bumponDiameterMm: st.bumponDiameterMm, bumponDepthMm: st.bumponDepthMm, pcbMountDestination: st.pcbMountDestination,
    hiddenFaceplateScrews: st.hiddenFaceplateScrews,
    legsEnabled: st.legsEnabled, legHeightMm: st.legHeightMm, legWidthMm: st.legWidthMm, mountLegEnabled: st.mountLegEnabled,
    mountLegInsert: st.mountLegInsert, mountLegWidthMm: st.mountLegWidthMm, mountLegHeightMm: st.mountLegHeightMm,
    placedFeetLeft: st.placedFeetLeft, placedFeetRight: st.placedFeetRight, mountLegAtLeft: st.mountLegAtLeft, mountLegAtRight: st.mountLegAtRight,
  })));
  // Mounted under the viewport's board canvas only, so a board is open.
  const activeBoardId = useBoardStore((st) => st.activeBoardId ?? '');

  // The one "a PCB is rendered" fact. The PCB mesh (`RealisticPCBSubstrate`), the key-node path and the standoff
  // columns all read it.
  const isPcbRendered = useKeyboardStore(selectIsPcbRendered);

  const minCavityHeightMm = propMinCavityHeightMm ?? storeMinCavityHeightMm;

  // The wedge the flat halves stand on and its two angles while it is on, none with it off.
  const wedgeOn = useKeyboardStore((st) => st.showTentingWedge);
  const tentDeg = useKeyboardStore(selectFlatTentDeg);
  const tiltDeg = useKeyboardStore(selectFlatTiltDeg);
  const tent: HalfTent | null = useMemo(() => (wedgeOn ? { tentDeg, tiltDeg } : null), [wedgeOn, tentDeg, tiltDeg]);

  // Materials
  // Each piece passes its own thickness: the walls', the plate's socket zone, the baseplate's, the wedge's floor, the
  // wrist rest's front height.
  const wedgeFloorMm = useKeyboardStore((st) => st.wedgeFloorMm);
  const wristRestFrontHeightMm = useKeyboardStore((st) => st.wristRestFrontHeightMm);
  const plateThicknessMm = resolveSocketPlateThicknessMm({ socketVariant, switchType });
  const caseMat = useTextureMaterial(caseMaterial, wallThicknessMm);
  const plateMat = useTextureMaterial(plateMaterial, plateThicknessMm);
  const baseplateMat = useBaseplateTextureMaterial(baseplateMaterial, baseplateThicknessMm);
  // The wedge wears the case's texture until it is given its own.
  const wedgeMat = useTextureMaterial(tentingWedgeTexture ?? caseMaterial, wedgeFloorMm);
  const brassMat = useBrassMaterial();
  const rubberFootMat = useRubberFootMaterial();
  const wristMat = useTextureMaterial(wristRestMaterial, wristRestFrontHeightMm);
  // The heat map's thresholds, the same the legend prints (`heatmapThicknessFor`).
  const thicknessMat = useThicknessHeatmapMaterial(heatmapThicknessFor(switchType));

  // A half the sculpted engine builds is one body (faceplate and walls) in the Plate tab's material; the
  // case material is the flat engine's walls only.
  const isThicknessMode = viewportMode === 'thickness';
  const activeMaterials = useMemo(() => ({
    activePlateMat: isThicknessMode ? thicknessMat : plateMat,
    activeCaseMat: isThicknessMode ? thicknessMat : caseMat,
    activeBaseplateMat: isThicknessMode ? thicknessMat : baseplateMat,
    activeWedgeMat: isThicknessMode ? thicknessMat : wedgeMat,
    activeWristMat: isThicknessMode ? thicknessMat : wristMat,
    brassMat,
    rubberFootMat,
  }), [isThicknessMode, thicknessMat, plateMat, caseMat, baseplateMat, wedgeMat, wristMat, brassMat, rubberFootMat]);

  // Ensure local inspection materials are disposed upon unmount or replacement
  useEffect(() => {
    return () => {
      thicknessMat.dispose();
    };
  }, [thicknessMat]);

  // Each half's engine is the user's mode, read here and nowhere else (`useHalfEngine`):
  // - Flat: `FlatCaseHalf` runs the flat hook and draws the flat engine's plate, walls and baseplate. A flat half with a
  //   key off the plane fails its plate and says so in the collisions bar; it stays flat.
  // - Sculpted: a board declaring `geometrySource: "generator"`, or a half the well pose placed, mounts
  //   `SculptedHalfMesh`, the shell built by `sculptedPlate` then `sculptedWalls` (`sculptedShell.hook.ts`), from the
  //   half's nodes. A half the sculpted modules cannot take draws nothing here and says why in the console.
  // - Any other Prebuilt board: keys and sockets only.
  // Keys, keycaps and sockets render per switch elsewhere (`keyModels.switchAndKeycap.tsx`).
  const leftEngine = useHalfEngine(boardMetadata, 'left');
  const rightEngine = useHalfEngine(boardMetadata, 'right');

  // One floor rule, in the rendered frame. With a PCB rendered the cavity floor is the
  // rendered PCB underside (`resolveRenderedPcbDatum`, the Z `RealisticPCBSubstrate` mounts the
  // mesh at) minus `underPcbClearanceMm`, per half (board thickness is per side), taken to the
  // wall/baseplate datum. No PCB: the dynamic floor.
  // Never so high that the screw bosses do not fit under the wall top (`wallHeightMinFor`).
  const wallTopZ = useMemo(
    () => resolveFlatWallTopZ({ useStandardPcb, switchType, plateZDelta, socketVariant, rimThicknessMm }),
    [useStandardPcb, switchType, plateZDelta, socketVariant, rimThicknessMm]
  );
  const wallHeightMinMm = wallHeightMinFor({ faceplateScrewSize, baseplateScrewSize, insertBoreToleranceMm, baseplateScrewHeadStyle, switchType, socketVariant, draftAngle, pcbMountDestination, baseplateFastenerMode: fastenerMode, hasPcb: isPcbRendered, baseplateThicknessMm, faceplateScrewHeadStyle, useStandardPcb, rimThicknessMm, hiddenFaceplateScrews, hasRubberFeet, legsEnabled });

  const leftFloorDatumZ = useMemo(() => resolveCaseFloorDatumZ({
    isPcbRendered, nodes: leftNodes, switchType, pcbThicknessMm: pcbThicknessMmFor(boardMetadata, 'left'),
    underPcbClearanceMm, baseplateThicknessMm,
    minCavityHeightMm, socketVariant, wallHeightMinMm,
    wallTopZ: leftEngine === 'flat' ? wallTopZ : undefined,
  }), [isPcbRendered, leftNodes, switchType, boardMetadata, underPcbClearanceMm, baseplateThicknessMm, minCavityHeightMm, socketVariant, wallTopZ, wallHeightMinMm, leftEngine]);

  const rightFloorDatumZ = useMemo(() => resolveCaseFloorDatumZ({
    isPcbRendered, nodes: rightNodes, switchType, pcbThicknessMm: pcbThicknessMmFor(boardMetadata, 'right'),
    underPcbClearanceMm, baseplateThicknessMm,
    minCavityHeightMm, socketVariant, wallHeightMinMm,
    wallTopZ: rightEngine === 'flat' ? wallTopZ : undefined,
  }), [isPcbRendered, rightNodes, switchType, boardMetadata, underPcbClearanceMm, baseplateThicknessMm, minCavityHeightMm, socketVariant, wallTopZ, wallHeightMinMm, rightEngine]);

  // The flat hook's inputs for the left and right halves. The socket mount Z is computed inside the hook from the
  // PCB catalog thickness.
  const leftGeometryProps: UseEnclosureGeometriesProps = {
    nodes: leftNodes, side: 'left', inPlay: showLeft, useStandardPcb, isPcbRendered, floorDatumZ: leftFloorDatumZ,
    activeBoardId, boardMetadata, effectiveWallThickness: wallThicknessMm, effectivePcbMargin: pcbToleranceMarginMm,
    draftAngle,
    switchType, hasRubberFeet, hasTripodMount,
    minCavityHeightMm,
    underPcbClearanceMm, baseplateThicknessMm,
    faceplateScrewSize, baseplateScrewSize,
    plateZDelta, socketVariant,
    fastenerPositions,
    baseplateFastenerPositions: baseplateFastenerPositionsLeft,
    faceplateScrewHeadStyle, baseplateScrewHeadStyle,
    fastenerMode, magnetSize, insertBoreToleranceMm, magnetSeatToleranceMm,
    bumponDiameterMm, bumponDepthMm, pcbMountDestination,
    legsEnabled, legHeightMm, legWidthMm, mountLegEnabled, mountLegInsert, mountLegWidthMm, mountLegHeightMm,
    placedFeet: placedFeetLeft, mountLegAt: mountLegAtLeft,
  };

  const rightGeometryProps: UseEnclosureGeometriesProps = {
    nodes: rightNodes, side: 'right', inPlay: showRight, useStandardPcb, isPcbRendered, floorDatumZ: rightFloorDatumZ,
    activeBoardId, boardMetadata, effectiveWallThickness: wallThicknessMm, effectivePcbMargin: pcbToleranceMarginMm,
    draftAngle,
    switchType, hasRubberFeet, hasTripodMount,
    minCavityHeightMm,
    underPcbClearanceMm, baseplateThicknessMm,
    faceplateScrewSize, baseplateScrewSize,
    plateZDelta, socketVariant,
    fastenerPositions,
    baseplateFastenerPositions: baseplateFastenerPositionsRight,
    faceplateScrewHeadStyle, baseplateScrewHeadStyle,
    fastenerMode, magnetSize, insertBoreToleranceMm, magnetSeatToleranceMm,
    bumponDiameterMm, bumponDepthMm, pcbMountDestination,
    legsEnabled, legHeightMm, legWidthMm, mountLegEnabled, mountLegInsert, mountLegWidthMm, mountLegHeightMm,
    placedFeet: placedFeetRight, mountLegAt: mountLegAtRight,
  };

  // The rest is drawn only while enabled (add-ons) and its viewport layer is on.
  const showWristRest = wristRestEnabled && wristRestLayerShown;
  // A one-body board may build two rests, a pair under its one body (`wristRestTwoRests`).
  const wristRestTwoRests = useKeyboardStore((st) => st.wristRestTwoRests === true);
  const restPair = wristRestTwoRests && isSingleBodyBoard(boardMetadata);
  const wristRest = useMemo(
    () => ({ isEnabled: wristRestEnabled, isVisible: showWristRest, pair: restPair }),
    [wristRestEnabled, showWristRest, restPair],
  );

  // The HUD's Walls flag follows the walls on screen. It is set when a half comes to show them
  // (the header built them) and cleared when none does; the HUD's Walls button clears it first and drops the stage.
  const wallsShown = useGeometryStore(caseWallsShown);
  // A welled half's walls' bottom outer loop and its floor: what its wrist rest is built from.
  const leftWallsOutline = useGeometryStore((g) => g.sculptedWallsOutlineLeft);
  const rightWallsOutline = useGeometryStore((g) => g.sculptedWallsOutlineRight);
  useEffect(() => {
    settling(() => useKeyboardStore.setState({ showWalls: wallsShown }));
  }, [wallsShown]);

  // A board switch clears every drawn case at once. Until the board file the keys are from is
  // the board asked for (`boardMetadata`, which follows `activeBoardId` one step late, or the other way about), neither
  // engine's mesh stands: the sculpted half unmounts with all it holds, the flat half draws nothing. The new board's
  // case is drawn from its own build, or not at all (a failed build leaves the keys alone).
  const boardLoading = (boardMetadata?.id ?? activeBoardId) !== activeBoardId;
  const leftSculpted = !boardLoading && leftEngine === 'sculpted';
  const rightSculpted = !boardLoading && rightEngine === 'sculpted';

  const sharedVisibility = useMemo(() => ({
    showPlate,
    showWalls,
    showBase,
    showHardware,
    showTentingWedge,
  }), [showPlate, showWalls, showBase, showHardware, showTentingWedge]);

  return (
    <group>
      {leftEngine === 'flat' && (
        <FlatCaseHalf
          geometryProps={leftGeometryProps}
          transform={leftTransform}
          materials={activeMaterials}
          visibility={sharedVisibility}
          tent={tent}
          show={showLeft}
          boardLoading={boardLoading}
          wristRest={wristRest}
        />
      )}
      {showLeft && leftEngine !== 'flat' && (
        <>
          {leftSculpted && (
            <SculptedHalfMesh
              side="left"
              nodes={leftNodes}
              boardId={activeBoardId}
              transform={leftTransform}
              material={activeMaterials.activePlateMat}
              visible={showPlate || showWalls}
              baseplateMaterial={activeMaterials.activeBaseplateMat}
              baseplateVisible={showBase}
              hardwareVisible={showHardware}
              brassMat={activeMaterials.brassMat}
              rubberFootMat={activeMaterials.rubberFootMat}
            />
          )}
          <HalfWristRest
            side="left"
            transform={leftTransform}
            footprint={leftWallsOutline?.points}
            floorDatumZ={leftWallsOutline?.floorZ ?? leftFloorDatumZ}
            material={activeMaterials.activeWristMat}
            isEnabled={wristRestEnabled}
            isVisible={showWristRest}
            pair={restPair}
          />
        </>
      )}
      {rightEngine === 'flat' && (
        <FlatCaseHalf
          geometryProps={rightGeometryProps}
          transform={rightTransform}
          materials={activeMaterials}
          visibility={sharedVisibility}
          tent={tent}
          show={showRight}
          boardLoading={boardLoading}
          wristRest={wristRest}
        />
      )}
      {showRight && rightEngine !== 'flat' && (
        <>
          {rightSculpted && (
            <SculptedHalfMesh
              side="right"
              nodes={rightNodes}
              boardId={activeBoardId}
              transform={rightTransform}
              material={activeMaterials.activePlateMat}
              visible={showPlate || showWalls}
              baseplateMaterial={activeMaterials.activeBaseplateMat}
              baseplateVisible={showBase}
              hardwareVisible={showHardware}
              brassMat={activeMaterials.brassMat}
              rubberFootMat={activeMaterials.rubberFootMat}
            />
          )}
          <HalfWristRest
            side="right"
            transform={rightTransform}
            footprint={rightWallsOutline?.points}
            floorDatumZ={rightWallsOutline?.floorZ ?? rightFloorDatumZ}
            material={activeMaterials.activeWristMat}
            isEnabled={wristRestEnabled}
            isVisible={showWristRest}
            pair={restPair}
          />
        </>
      )}
    </group>
  );
};
