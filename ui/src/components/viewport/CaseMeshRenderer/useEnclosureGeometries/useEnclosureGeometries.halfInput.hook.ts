/**
 * useEnclosureGeometries.halfInput.hook -- the side walls' input stage: the encoders' keep-out and floor drop,
 * and what the half's walls, bosses and columns are built from, less the outline and its edits.
 */
import { useMemo } from 'react';
import type { ManifoldModule } from '../../manifold';
import { screwHeadDiameterMm, screwsOnLegs } from '../../enclosure';
import { resolveScrewHardware } from '@/data/hardwareCatalog';
import { encoderFloorDropMm, underPcbClearanceMinFor } from '../../flat/flatEdits/flatEdits.caseStack';
import { partsUnderPcbOf } from '../../flat/flatEdits/flatEdits.partsUnderPcb';
import { selectIsPcbRendered, useKeyboardStore } from '@/stores/keyboardStore';
import { faceplateHeadPadOf } from '../../flat/flatPlate/flatPlate.headPad';
import { halfKeepOutPrisms, keyBoxBottomZs } from '../../shell/shellKeepOut';
import { deepestKeySocketMm } from '../../keyModels/keyModels.keyPart';
import { pcbCutsOf } from '../../mountToWall/mountToWall.pcbCut';
import { screwEncodersOf } from '../../sculpted/sculptedShell/sculptedShell.mounting';
import { useFlatCaseStage } from './useEnclosureGeometries.caseStages';
import { isPcbTierBoard } from '@/data/boardLoader';
import type { UseEnclosureGeometriesProps } from './useEnclosureGeometries.types';
import type { SideEnclosureInput } from './useEnclosureGeometries.sideBuilder';
import { keyCapFloorsOf } from './useEnclosureGeometries.sideBuilder/useEnclosureGeometries.sideBuilder.capRule';
import type { HalfSettings } from './useEnclosureGeometries.settings.hook';
import type { HalfPerimeter } from './useEnclosureGeometries.perimeter.hook';
import type { HalfFlatOutline } from './useEnclosureGeometries.flatOutline.hook';
import type { HalfPlateDatums } from './useEnclosureGeometries.plateDatums.hook';
import type { HalfSocketBody } from './useEnclosureGeometries.socketBody.hook';

export type HalfEnclosureInput = ReturnType<typeof useHalfEnclosureInput>;

export function useHalfEnclosureInput(
  props: UseEnclosureGeometriesProps,
  settings: HalfSettings,
  perimeter: HalfPerimeter,
  outline: HalfFlatOutline,
  datums: HalfPlateDatums,
  socketBody: HalfSocketBody,
  mfModule: ManifoldModule | null,
) {
  const {
    side, floorDatumZ, boardMetadata, effectiveWallThickness, draftAngle, switchType, baseplateThicknessMm,
    socketVariant,
  } = props;
  const {
    faceScrewSize, faceHeadStyle, baseScrewSize, baseHeadStyle, headRecess, pcbMountDestination, magnetJoint, pcbColumnDatum,
    screwPerimeterMode, hiddenFaceplateScrews, fastenerMinCount, insertBoreToleranceMm,
  } = settings;
  const { pcbBoundary, socketMountZ } = perimeter;
  const { flatSockets, keySockets } = outline;
  const { faceplateZDatums, slabDepthMm, rimThicknessMm } = datums;
  const { socketFootprints } = socketBody;

  // A key's own keep-out box on its own socket in the switch box's place
  // (`useEnclosureGeometries.keySockets.ts`): its bottom per footprint for the bosses, and this half's floor dropped
  // so the baseplate's top is never above it (`encoderFloorDropMm`; 0 with no such key, or
  // where the floor is already deep enough).
  const keepOutBoxes = keySockets.keepOutBoxes;
  const encoderKeepOut = useMemo(() => {
    if (!flatSockets || keepOutBoxes.size === 0) return null;
    const bottomZs = keyBoxBottomZs(flatSockets, keepOutBoxes);
    const floorZs = bottomZs.filter((z): z is number => z !== null);
    const baseplateTopZ = floorDatumZ + baseplateThicknessMm;
    return { bottomZs, dropMm: encoderFloorDropMm(baseplateTopZ, floorZs) };
  }, [flatSockets, keepOutBoxes, floorDatumZ, baseplateThicknessMm]);
  const halfFloorDatumZ = floorDatumZ - (encoderKeepOut?.dropMm ?? 0);
  // Every key's keep-out tiers at its pose, for the baseplate bosses' webs and the MCU's room.
  const keepOutPrisms = useMemo(
    () => (flatSockets
      ? halfKeepOutPrisms({ sockets: flatSockets, switchType, socketVariant, keyBoxes: keepOutBoxes })
      : null),
    [flatSockets, switchType, socketVariant, keepOutBoxes],
  );

  // The half's encoders as the screw rule reads them, the welled engine's definition (`screwEncodersOf`).
  const screwEncoders = useMemo(() => (flatSockets ? screwEncodersOf(flatSockets) : []), [flatSockets]);

  // Every key's swept cap box floor, which THE CAP RULE at the walls step compares the case's tops with.
  const defaultKeycapProfile = useKeyboardStore((s) => s.defaultKeycapProfile);
  const capFloors = useMemo(
    () => (flatSockets ? keyCapFloorsOf(flatSockets, props.nodes, { switchType, socketVariant, keycapProfile: defaultKeycapProfile }) : null),
    [flatSockets, props.nodes, switchType, socketVariant, defaultKeycapProfile],
  );

  // The pad the plate grows under each faceplate screw where it is too thin to hold the head.
  const faceplateHeadPad = useMemo(
    () => faceplateHeadPadOf({ screwSize: faceScrewSize, headStyle: faceHeadStyle, zoneMm: slabDepthMm, rimMm: rimThicknessMm, hidden: hiddenFaceplateScrews }),
    [faceScrewSize, faceHeadStyle, slabDepthMm, rimThicknessMm, hiddenFaceplateScrews],
  );

  // A PCB board's parts on the PCB's top face: the walls they reach are cut by their boxes and ports, and the screws
  // keep their bosses' boxes off them. Nothing of a part is read before the hardware stage: there are no bosses to
  // keep off and nothing is cut until then.
  const parts = useKeyboardStore((s) => s.parts);
  const partSeatsByBoard = useKeyboardStore((s) => s.partSeatsByBoard);
  const hardware = useFlatCaseStage().hardware;
  const pcbCuts = useMemo(
    () => (hardware ? pcbCutsOf(boardMetadata, side, { parts, partSeatsByBoard }, props.isPcbRendered || isPcbTierBoard(props.activeBoardId), switchType, socketMountZ).cuts : []),
    [hardware, boardMetadata, side, parts, partSeatsByBoard, props.isPcbRendered, props.activeBoardId, switchType, socketMountZ],
  );

  // The Cavity Depth slider over its minimum (the store's floor for it, `underPcbClearanceMinFor`): the parts' room
  // is read on the minimum's floor, so the slider deepens the case past the parts' need.
  const clearanceMinMm = useKeyboardStore((s) => underPcbClearanceMinFor({
    ...s, baseplateFastenerMode: s.fastenerMode, hasPcb: selectIsPcbRendered(s), partsUnderPcb: partsUnderPcbOf(boardMetadata, s),
  }));
  const depthOverMinimumMm = Math.max(0, (props.underPcbClearanceMm ?? clearanceMinMm) - clearanceMinMm);

  // A leg under every baseplate screw: the joint's column is off.
  const baseplateScrewsOnLegs = screwsOnLegs(props);
  // The deepest socket body the half's keys sit in, which the faceplate bosses clear.
  const socketDepthMm = useMemo(
    () => deepestKeySocketMm(props.nodes, { switchType, socketVariant }),
    [props.nodes, switchType, socketVariant],
  );
  // What this half's walls, bosses and columns are built from, less the outline and its edits (the walls stage).
  const halfInput: SideEnclosureInput = useMemo(() => ({
    side, wallThicknessMm: effectiveWallThickness, draftAngleDeg: draftAngle,
    switchType, floorDatumZ: halfFloorDatumZ, depthOverMinimumMm, boardMetadata,
    socketMountZ,
    faceplateBottomZ: faceplateZDatums.ringZBot, faceplateTopZ: faceplateZDatums.ringZTop,
    baseplateThicknessMm, pcbBoundary, pcbMountDestination,
    faceplateScrewSize: faceScrewSize, baseplateScrewSize: baseScrewSize, insertBoreToleranceMm, pcbColumnDatum,
    socketFootprints, socketKeepOutBottomZs: encoderKeepOut?.bottomZs ?? null, screwEncoders, keepOutPrisms, capFloors, socketVariant, socketDepthMm,
    baseplateRecessMouthRadiusMm: headRecess.mouthRadiusMm,
    baseplateHeadDiameterMm: screwHeadDiameterMm(resolveScrewHardware(baseScrewSize), baseHeadStyle),
    baseplateRecessDepthMm: headRecess.depthMm,
    magnetJoint,
    baseplateScrewsOnLegs,
    mf: mfModule,
    screwPerimeterMode,
    hiddenFaceplateScrews,
    fastenerMinCount,
    faceplateHeadPad,
    pcbCuts,
  }), [pcbCuts, faceplateHeadPad, side, effectiveWallThickness, draftAngle, switchType, halfFloorDatumZ, depthOverMinimumMm, boardMetadata, socketMountZ, faceplateZDatums, baseplateThicknessMm, pcbBoundary, pcbMountDestination, faceScrewSize, baseScrewSize, insertBoreToleranceMm, pcbColumnDatum, socketFootprints, encoderKeepOut, screwEncoders, keepOutPrisms, capFloors, socketVariant, socketDepthMm, headRecess, baseHeadStyle, magnetJoint, baseplateScrewsOnLegs, mfModule, screwPerimeterMode, hiddenFaceplateScrews, fastenerMinCount]);

  return { encoderKeepOut, halfFloorDatumZ, halfInput };
}
