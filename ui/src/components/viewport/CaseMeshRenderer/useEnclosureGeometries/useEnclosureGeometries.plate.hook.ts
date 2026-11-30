/**
 * useEnclosureGeometries.plate.hook -- the flat plate solid stage:
 * the plate's fasteners and PCB mount, the stamp of its inputs, the build (`useHalfFlatPlate`) and its failures. A key
 * off the board's plane refuses the build (`flatPlaneRefusal`).
 */
import { holesOn, planHoleCuts } from '../../holes/holes.cut';
import { publishHoleFrame, useBoreHoles } from '../../holes/holes.frames';
import type { HoleRecord } from '@/types/keyboardTypes.holes';
import { useEffect, useMemo } from 'react';
import type { ManifoldModule } from '../../manifold';
import { resolveInsertHardware } from '@/data/hardwareCatalog';
import { keySocketAssetsSignature } from '../../shell/socketSolid';
import { insertHoleProfile } from '../../shell/shellCavity';
import {
  computeFlatPlateStamp,
  resolveFlatPlateFasteners,
  socketOffTopLine,
  type FlatPlateFasteners,
  type FlatPlatePcbMount,
} from '../../flat/flatPlate';
import { setBuildFailures } from '../../validation/caseFailures';
import { keysInPcbBoxCut, pcbCutsOf, type PcbCuts } from '../../mountToWall/mountToWall.pcbCut';
import { isPcbTierBoard } from '@/data/boardLoader';
import { useKeyboardStore } from '@/stores/keyboardStore';
import type { UseEnclosureGeometriesProps } from './useEnclosureGeometries.types';
import { stampWithSocketModel, useHalfFlatPlate } from './useEnclosureGeometries.plate';
import { flatPlaneRefusal } from './useEnclosureGeometries.flatTest';
import type { HalfSettings } from './useEnclosureGeometries.settings.hook';
import type { HalfPerimeter } from './useEnclosureGeometries.perimeter.hook';
import type { HalfFlatOutline } from './useEnclosureGeometries.flatOutline.hook';
import type { HalfPlateDatums } from './useEnclosureGeometries.plateDatums.hook';
import type { HalfSocketBody } from './useEnclosureGeometries.socketBody.hook';
import type { HalfGrownOutline } from './useEnclosureGeometries.outlineGrowth.hook';
import type { HalfFastenerInputs } from './useEnclosureGeometries.fasteners.hook';
import type { HalfWalls } from './useEnclosureGeometries.walls.hook';
import { halfName } from '../../validation/halfName';

export type HalfPlateSolid = ReturnType<typeof useHalfPlateSolid>;

export function useHalfPlateSolid(props: UseEnclosureGeometriesProps, stages: {
  settings: HalfSettings; perimeter: HalfPerimeter; outline: HalfFlatOutline; datums: HalfPlateDatums;
  socketBody: HalfSocketBody; grown: HalfGrownOutline; fasteners: HalfFastenerInputs; walls: HalfWalls;
  mfModule: ManifoldModule | null;
}) {
  const { side, activeBoardId, useStandardPcb, switchType, socketVariant, inPlay = true } = props;
  const { faceScrewSize, faceHeadStyle, pcbColumnDatum, pcbMountDestination, insertBoreToleranceMm } = stages.settings;
  const { pcbBoundary, socketMountZ } = stages.perimeter;
  const { flatSockets, keySockets } = stages.outline;
  const { slabDepthMm, rimThicknessMm, plateEdgeStyle, storedRimThicknessMm } = stages.datums;
  const { socketGlb, socketGlbUrl } = stages.socketBody;
  const { caseStage, boardLoading } = stages.grown;
  const { explicitFasteners } = stages.fasteners;
  const { enclosure, builtPlateOutline, keysHeld } = stages.walls;
  const mfModule = stages.mfModule;

  // ---- The flat plate solid -----------------------------------------------
  // A flat board is flat: a key off the plane (its height, pitch or roll) is a plate that cannot be built, and the bar
  // names the key, the axis and the amount. The half keeps the flat engine.
  const planeRefusal = useMemo(() => flatPlaneRefusal(props.nodes), [props.nodes]);
  // The plate's fastener through-holes: the faceplate bosses' own centres, so each hole sits over its
  // boss -- the solved set (carried left to right), or the user's placement of the plate's
  // screw holes as `buildSideEnclosure` builds it (each on its line, `placedHolesOnLine`; no mirror, no split).
  // With hidden screws the plate takes an insert at each stadium, on the flat the stadiums were
  // built under (`enclosure.hiddenScrews`), and no hole or recess in its top.
  const hiddenScrews = enclosure.hiddenScrews ?? null;
  const plateFasteners: FlatPlateFasteners = useMemo(
    () => resolveFlatPlateFasteners(
      enclosure.faceplateFasteners,
      faceScrewSize,
      explicitFasteners && explicitFasteners.length > 0 ? 'user' : 'solved',
      {
        style: faceHeadStyle,
        hidden: hiddenScrews
          ? { flatZ: hiddenScrews.flatZ, columnRadiusMm: hiddenScrews.rule.columnRadiusMm, cavity: hiddenScrews.rule.cavity }
          : null,
      },
    ),
    [explicitFasteners, enclosure.faceplateFasteners, faceScrewSize, faceHeadStyle, hiddenScrews]
  );
  // With the PCB mounted to the faceplate, the plate takes a column and insert at each PCB mounting
  // hole, down to the PCB's top (the rendered datum the baseplate columns would end on).
  const platePcbMount: FlatPlatePcbMount | null = useMemo(() => {
    const holes = pcbBoundary.mountingHoles;
    if (!caseStage.hardware || !pcbColumnDatum || pcbMountDestination !== 'faceplate' || holes.length === 0) return null;
    // The faceplate's screw, as its bosses read it, the pilot at the user's bore tolerance.
    const spec = resolveInsertHardware(faceScrewSize, insertBoreToleranceMm);
    return {
      holes: holes.map((h) => ({ x: h.x, y: h.y })),
      insert: { flatZ: pcbColumnDatum.topZ, columnRadiusMm: spec.bossOuterDiameter / 2, cavity: insertHoleProfile(spec) },
    };
  }, [caseStage.hardware, pcbColumnDatum, pcbMountDestination, pcbBoundary.mountingHoles, faceScrewSize, insertBoreToleranceMm]);

  // A PCB board's parts cut the faceplate by their boxes (a pocket, or through all on the top face) and their ports
  // (`mountToWall.pcbCut.ts`), from the hardware stage on: below it no part is read, so the bare faceplate carries no
  // pocket and the bar no part line.
  const { boardMetadata, isPcbRendered } = props;
  const parts = useKeyboardStore((s) => s.parts);
  const partSeatsByBoard = useKeyboardStore((s) => s.partSeatsByBoard);
  const pcbCut = useMemo((): PcbCuts => {
    if (!caseStage.hardware) return { cuts: [], failures: [] };
    const pcbBoard = isPcbRendered || isPcbTierBoard(activeBoardId);
    return pcbCutsOf(boardMetadata, side, { parts, partSeatsByBoard }, pcbBoard, switchType, socketMountZ);
  }, [caseStage.hardware, boardMetadata, side, parts, partSeatsByBoard, isPcbRendered, activeBoardId, switchType, socketMountZ]);
  const pcbCuts = pcbCut.cuts;
  // A box that cannot be made, and the sockets each cut takes, in the bar; each line carries its part.
  useEffect(() => {
    setBuildFailures(side, 'pcbPartCut', [
      ...pcbCut.failures.map(({ message, partId }) => ({ kind: 'part_misfit' as const, message, keyIds: [], ...(partId ? { partId } : {}) })),
      ...pcbCuts.flatMap((cut) => {
        const keys = flatSockets ? keysInPcbBoxCut(cut, flatSockets, switchType, socketVariant) : [];
        return keys.length
          ? [{ kind: 'part_misfit' as const, message: `${cut.name}: its box's cut in the faceplate takes the socket of ${keys.join(', ')}`, keyIds: keys, ...(cut.partId ? { partId: cut.partId } : {}) }]
          : [];
      }),
    ]);
  }, [side, pcbCut, pcbCuts, flatSockets, switchType, socketVariant]);

  // The stamp of the inputs a plate built right now would be built from. The gate compares it with
  // the stamp the displayed mesh carries, so a mesh from a superseded input set can never be
  // exported (`shell/shellExport`); it is also the plate's state version. A half that is out
  // (`inPlay`) has no plate, so no stamp either.
  // The Cutter's plate holes of this half and its bored parts' bores in the plate, by value.
  const allHoles = useKeyboardStore((s) => s.holes);
  const bores = useBoreHoles(side);
  const plateHolesKey = JSON.stringify([...holesOn(allHoles, 'plate', side), ...holesOn(bores, 'plate', side)]);
  const holeCuts = useMemo(() => planHoleCuts(JSON.parse(plateHolesKey) as HoleRecord[]), [plateHolesKey]);
  // The plate as built, for the holes' dots and the bar's lines on a plate hole.
  const plateOuterNow = builtPlateOutline?.outer ?? null;
  useEffect(() => publishHoleFrame(side, 'plate', plateOuterNow ? { z: socketMountZ, outline: plateOuterNow.map((p) => ({ x: p.x, y: p.y })) } : null), [side, plateOuterNow, socketMountZ]);
  useEffect(() => () => publishHoleFrame(side, 'plate', null), [side]);

  const flatPlateStamp = useMemo(() => {
    if (!inPlay || planeRefusal !== null || !builtPlateOutline || !flatSockets || flatSockets.length === 0) return null;
    return stampWithSocketModel(computeFlatPlateStamp({
      boardId: activeBoardId,
      side,
      derivationKey: builtPlateOutline.derivationKey,
      fasteners: plateFasteners,
      pcbMount: platePcbMount,
      pcbCuts: pcbCuts,
      slabDepthMm,
      rimThicknessMm,
      plateTopZMm: socketMountZ,
      edgeStyle: plateEdgeStyle,
      holeCuts,
      switchType,
      socketCount: flatSockets.length,
      keySocketAssets: keySocketAssetsSignature(flatSockets),
    }), socketGlbUrl);
  }, [inPlay, planeRefusal, builtPlateOutline, flatSockets, activeBoardId, side, plateFasteners, platePcbMount, pcbCuts, slabDepthMm, rimThicknessMm, socketMountZ, plateEdgeStyle, switchType, socketGlbUrl, holeCuts]);

  // The plate itself, built off the render (`useEnclosureGeometries.plate.ts`).
  const { flatPlate, fullPlate, failure: plateFailure } = useHalfFlatPlate({
    side, boardId: activeBoardId, active: inPlay && !boardLoading, refusal: planeRefusal, mf: mfModule, outline: builtPlateOutline,
    wallThicknessMm: props.effectiveWallThickness, sockets: flatSockets,
    socketGlb, socketModelUrl: socketGlbUrl, keySocketGlbs: keySockets.glbs, fasteners: plateFasteners, pcbMount: platePcbMount, pcbCuts: pcbCuts, holeCuts, plateTopZMm: socketMountZ,
    storedRimThicknessMm, hasPcb: useStandardPcb, edgeStyle: plateEdgeStyle, switchType, socketVariant,
    keysHeld, hardware: caseStage.hardware, stamp: flatPlateStamp,
  });
  // A stored rim or edge the build did not take as stored, and a socket whose top is off the plate's top (a key on a
  // socket of another seat than the board's: the level plate meets the board socket's top, `socketsOffTop`): the plate
  // is built, not as asked, so each is a caution (`plate_degraded`) and none stops an export.
  const plateNotesKey = JSON.stringify(flatPlate ? [flatPlate.heldSettings, flatPlate.socketsOffTop] : [[], []]);
  useEffect(() => {
    const half = halfName(side);
    const [held, offTop] = JSON.parse(plateNotesKey) as [string[], { keyId: string; offMm: number }[]];
    setBuildFailures(side, 'plateBuilt', [
      ...held.map((note) => ({ kind: 'plate_degraded' as const, message: `${half}: plate: ${note}`, keyIds: [] })),
      ...offTop.map((s) => ({ kind: 'plate_degraded' as const, message: `${half}: plate: ${socketOffTopLine(s)}`, keyIds: [s.keyId] })),
    ]);
  }, [side, plateNotesKey]);
  useEffect(() => () => setBuildFailures(side, 'plateBuilt', []), [side]);
  return { flatPlateStamp, flatPlate, fullPlate, plateFailed: plateFailure !== null };
}
