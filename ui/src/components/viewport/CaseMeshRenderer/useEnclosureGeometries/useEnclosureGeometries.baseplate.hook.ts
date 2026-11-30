/**
 * useEnclosureGeometries.baseplate.hook -- the baseplate stage: the PCB holes the baseplate drills, the baseplate
 * (`useHalfBaseplate`) held with the walls, on the floor they were built on, its feet published for the parts count,
 * and the case stage's publish.
 */
import { useEffect, useMemo } from 'react';
import { useGeometryStore } from '@/stores/geometryStore';
import type { ManifoldModule } from '../../manifold';
import { isFullFlatPlate } from '../../flat/flatPlate';
import type { UseEnclosureGeometriesProps } from './useEnclosureGeometries.types';
import { useHalfBaseplate } from './useEnclosureGeometries.baseplate';
import { useFlatCaseStagePublish } from './useEnclosureGeometries.caseStages';
import { useHeldWhile } from './useEnclosureGeometries.dragHold';
import type { HalfSettings } from './useEnclosureGeometries.settings.hook';
import type { HalfPerimeter } from './useEnclosureGeometries.perimeter.hook';
import type { HalfEnclosureInput } from './useEnclosureGeometries.halfInput.hook';
import type { HalfGrownOutline } from './useEnclosureGeometries.outlineGrowth.hook';
import type { HalfFastenerInputs } from './useEnclosureGeometries.fasteners.hook';
import type { HalfWalls } from './useEnclosureGeometries.walls.hook';
import type { HalfPlateSolid } from './useEnclosureGeometries.plate.hook';
import type { FlatStages } from './useEnclosureGeometries.stageKeys';
import type { HalfWallsJoin } from './useEnclosureGeometries.wallsJoin.hook';

export type HalfBaseplateStage = ReturnType<typeof useHalfBaseplateStage>;

export function useHalfBaseplateStage(props: UseEnclosureGeometriesProps, stages: {
  settings: HalfSettings; perimeter: HalfPerimeter; input: HalfEnclosureInput; grown: HalfGrownOutline;
  fasteners: HalfFastenerInputs; walls: HalfWalls; plate: HalfPlateSolid; mfModule: ManifoldModule | null;
  wallsJoin: HalfWallsJoin; stages: FlatStages;
}) {
  const { inPlay = true, side } = props;
  const { baseScrewSize, baseHeadStyle, magnetJoint, pcbColumnDatum, pcbMountDestination } = stages.settings;
  const { pcbBoundary } = stages.perimeter;
  const { mfModule } = stages;
  const { halfFloorDatumZ } = stages.input;
  const { caseStage, boardLoading, boardKey } = stages.grown;
  const { enclosure, caseHeld, awaitingScrews, wallsFailed } = stages.walls;
  const { flatPlateStamp, flatPlate, plateFailed } = stages.plate;

  // PCB screw holes are drilled only where a PCB column stands (a PCB is rendered).
  const pcbDrilledHoles = useMemo(
    () => (pcbColumnDatum && pcbMountDestination !== 'faceplate' ? pcbBoundary.mountingHoles.map((h) => ({ x: h.x, y: h.y })) : []),
    [pcbColumnDatum, pcbMountDestination, pcbBoundary.mountingHoles]
  );
  // Below Hardware no baseplate and no feet (they build on the walls' bottom loop).
  const hardwareEnclosure = useMemo(() => (caseStage.hardware ? enclosure : { ...enclosure, bottomOuterContour: [] }), [caseStage.hardware, enclosure]);

  // The baseplate stands on the floor the walls were built on (lower where a boss raised them).
  const heldBaseplateInput = useHeldWhile({
    props: { ...props, floorDatumZ: enclosure.floorDatumZ ?? halfFloorDatumZ },
    half: { enclosure: hardwareEnclosure, screwSize: baseScrewSize, headStyle: baseHeadStyle, pcbDrilledHoles, mfModule, magnetJoint },
  }, caseHeld, boardKey);
  const { rawBaseplate, drilledBaseplateGeometry, baseplateFailed, baseplate, feet, legWidthMm, centre } = useHalfBaseplate(heldBaseplateInput.props, heldBaseplateInput.half, stages.stages);

  // The feet the baseplate is built with and where they stand, for the parts count, the Desk Interaction card and the
  // feet's gizmo; none without a baseplate. The slots are shared with the other engine's half and with a half that
  // leaves (their clears write null), so the half follows its own slot: when it stands apart from this value, whatever
  // moved it, it is written again, and a built baseplate is never left over a null frame. Cleared with the half.
  const publishedFeet = rawBaseplate === null ? null : feet;
  const publishedFrame = rawBaseplate === null || centre === null ? null : { floorZ: heldBaseplateInput.props.floorDatumZ, centre };
  const feetKey = JSON.stringify([publishedFeet, publishedFrame]);
  const storedFrame = useGeometryStore((g) => (side === 'right' ? g.feetFrameRight : g.feetFrameLeft));
  useEffect(() => {
    const st = useGeometryStore.getState();
    const stored = side === 'right' ? [st.feetRight, st.feetFrameRight] : [st.feetLeft, st.feetFrameLeft];
    if (JSON.stringify(stored) === feetKey) return;
    useGeometryStore.setState(side === 'right'
      ? { feetRight: publishedFeet, feetFrameRight: publishedFrame }
      : { feetLeft: publishedFeet, feetFrameLeft: publishedFrame });
    // `feetKey` is the value's identity; the slot's frame is read so a write over it runs this again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [side, feetKey, storedFrame]);
  useEffect(() => () => {
    useGeometryStore.setState(side === 'right' ? { feetRight: null, feetFrameRight: null } : { feetLeft: null, feetFrameLeft: null });
  }, [side]);
  useFlatCaseStagePublish({
    side, active: inPlay && !boardLoading, stage: caseStage.stage,
    // With Hardware the plate is not built until it is the full one (a slab stands in while the keys are held).
    plateStale: flatPlateStamp !== null && (flatPlate?.stamp !== flatPlateStamp || (caseStage.hardware && !isFullFlatPlate(flatPlate))), awaitingScrews,
    // A stage that threw (the walls, the plate, the join of the walls, the baseplate) is a failed
    // build, never one still under way.
    failed: wallsFailed || plateFailed || baseplateFailed || stages.wallsJoin.joinFailed,
    rawBaseplate, drilledBaseplate: drilledBaseplateGeometry,
  });

  return { rawBaseplate, drilledBaseplateGeometry, baseplateFailed, baseplate, feet: publishedFeet, legWidthMm };
}
