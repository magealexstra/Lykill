/**
 * useEnclosureGeometries.outlineGrowth.hook -- the outline growth and edits stage: the
 * board-loading and halves keys, the case stage pills, the derived outline grown for the screws
 * (`useHalfOutlineGrowth`) and the user's dot edits applied on it, published for the gizmos.
 */
import { useEffect, useMemo } from 'react';
import type { ManifoldModule } from '../../manifold';
import { useGeometryStore } from '@/stores/geometryStore';
import { resolveEditedPlateOutline } from '../../flat/flatEdits/flatEdits.outline';
import { usePartMountInputs } from '../../mountToWall';
import { HALF_ORIGIN } from '../../mountToWall/mountToWall.anchor';
import type { UseEnclosureGeometriesProps } from './useEnclosureGeometries.types';
import { useHalfOutlineGrowth } from './useEnclosureGeometries.outlineGrowth';
import { useFlatCaseStage } from './useEnclosureGeometries.caseStages';
import type { HalfSettings } from './useEnclosureGeometries.settings.hook';
import type { HalfPlateDatums } from './useEnclosureGeometries.plateDatums.hook';
import type { HalfFlatOutline } from './useEnclosureGeometries.flatOutline.hook';
import type { HalfEnclosureInput } from './useEnclosureGeometries.halfInput.hook';
import type { FlatStages } from './useEnclosureGeometries.stageKeys';

export type HalfGrownOutline = ReturnType<typeof useHalfGrownOutline>;

export function useHalfGrownOutline(
  props: UseEnclosureGeometriesProps,
  settings: HalfSettings,
  datums: HalfPlateDatums,
  outline: HalfFlatOutline,
  input: HalfEnclosureInput,
  mfModule: ManifoldModule | null,
  stages: FlatStages,
) {
  const {
    side, activeBoardId, boardMetadata, useStandardPcb, isPcbRendered, effectiveWallThickness, effectivePcbMargin,
    draftAngle, switchType, socketVariant, plateZDelta, baseplateThicknessMm,
    fastenerMode, magnetSize, insertBoreToleranceMm, magnetSeatToleranceMm,
  } = props;
  const {
    plateRimMm, ledOrientation, faceScrewSize, faceHeadStyle, baseScrewSize, baseHeadStyle, pcbMountDestination,
    screwPerimeterMode, hiddenFaceplateScrews, fastenerMinCount, storedPlateLoopEdits, borderDotCount, storedWallBottomEdits,
  } = settings;
  const { storedRimThicknessMm } = datums;
  const { flatOutline } = outline;
  const { halfInput } = input;

  // In Grow Outline mode the derived outline grows by one round offset, board-level, until every faceplate boss clears
  // the socket footprints (`useEnclosureGeometries.outlineGrowth.ts`). The screws are solved from the Hardware stage on
  // (`useEnclosureGeometries.caseStages.ts`), after the PCB parts' box and port cuts exist, so no boss is placed in the
  // path of a cutter; below it nothing is solved and the walls stand on the derived outline.
  // The keys are the board `boardMetadata` is, which follows `activeBoardId` once its file is in; until
  // then they are the previous board's, and no walls are built for them.
  const boardLoading = (boardMetadata?.id ?? activeBoardId) !== activeBoardId;
  // What a hold below is held for: the board whose keys are in. Every hold drops its held result when this changes.
  const boardKey = boardLoading ? null : activeBoardId;
  // What the two halves' growth and screws are solved from alike: the board and every setting both halves are given;
  // not a half's own keys, floor or placements. A need or a check published under another key is stale,
  // so a half never builds against the previous board's or the previous setting's.
  const halvesKey = JSON.stringify([
    activeBoardId, useStandardPcb, isPcbRendered, effectiveWallThickness, effectivePcbMargin, plateRimMm,
    draftAngle, switchType, socketVariant, ledOrientation, plateZDelta, storedRimThicknessMm, props.underPcbClearanceMm,
    props.minCavityHeightMm, baseplateThicknessMm, faceScrewSize, faceHeadStyle,
    baseScrewSize, baseHeadStyle, pcbMountDestination, fastenerMode, magnetSize, insertBoreToleranceMm, magnetSeatToleranceMm, screwPerimeterMode,
    hiddenFaceplateScrews, fastenerMinCount,
  ]);
  const caseStage = useFlatCaseStage();
  // The parts on the walls (the MCU, the TRRS) of a flat half that generates: the growth reads their boxes seated on each
  // trial outline, and the walls build takes the same inputs.
  const mounts = usePartMountInputs(side, props.inPlay !== false && flatOutline !== null, 'flat', HALF_ORIGIN);
  const growth = useHalfOutlineGrowth({
    side, boardId: activeBoardId, halvesKey, mode: screwPerimeterMode, mf: mfModule, flatOutline, halfInput, mounts, solve: caseStage.hardware && !boardLoading, stages,
  });
  const grownOutline = growth.outline;

  // deriveFlatOutline -> (the growth for the screws) -> applyLoopEdits. The edited outer
  // loop is the one plate perimeter: the plate section and the walls are built from it, so a dot drag grows
  // plate and walls together. The stored edits are seeded against the current `derivationKey` first, so a
  // rim, wall, margin, growth or key change re-applies them by `t` to the new loop rather than clearing them.
  // The outline handed to the plate build carries a key that includes the edits, so its export stamp
  // changes with an edit. A half the flat engine does not build gets no perimeter at all, and
  // `buildSideEnclosure` returns empty geometry for it.
  const editedPlateOutline = useMemo(
    () => (grownOutline ? resolveEditedPlateOutline(grownOutline, storedPlateLoopEdits, side, borderDotCount) : null),
    [grownOutline, storedPlateLoopEdits, side, borderDotCount]
  );
  const plateOutline = editedPlateOutline?.outline ?? null;
  const plateOuterContour2D = plateOutline?.outer;
  // The screw holes are chosen on the derived outline and follow the edited one.
  const plateFastenerInput = editedPlateOutline?.fastenerInput ?? null;
  // The bottom loop's key starts from the plate's own (with its edits), so plate edits ride down to it.
  const wallBottomInput = useMemo(
    () => (plateOutline ? { edits: storedWallBottomEdits, plateDerivationKey: plateOutline.derivationKey, dotCount: borderDotCount } : null),
    [plateOutline, storedWallBottomEdits, borderDotCount]
  );

  // Published for the dots and screw gizmos (`geometryStore.plateOutline{Side}`), and cleared when this half has no
  // flat outline, so no gizmo draws on a stale loop.
  useEffect(() => {
    const published = boardLoading ? null : editedPlateOutline?.published ?? null;
    useGeometryStore.setState(side === 'right' ? { plateOutlineRight: published } : { plateOutlineLeft: published });
  }, [editedPlateOutline, side, boardLoading]);

  return {
    boardLoading, boardKey, halvesKey, caseStage, growth, mounts,
    plateOutline, plateOuterContour2D, plateFastenerInput, wallBottomInput,
  };
}
