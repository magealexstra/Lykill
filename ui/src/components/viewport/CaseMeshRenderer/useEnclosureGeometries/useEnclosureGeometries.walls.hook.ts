/**
 * useEnclosureGeometries.walls.hook -- the side walls stage with its holds: the case input held while the keys are
 * dragged or the growth waits, the pre-build read on it (`readHalf`), the halves' meet, the half's screws on the met
 * floor, the side built once on the answer (`buildSideEnclosure`), the plate's stepped outline, and what the walls
 * publish (floor raise, the drop the half's own read asked, the keep-out check, the screw layout, bottom loop).
 *
 * The order (`useEnclosureGeometries.sideBuilder.read.ts`): each half's asked read gives its need before anything is
 * built; when the other half of the board needs more than 1 mm more, the half is met at the other's need
 * (`useEnclosureGeometries.halfLift.ts`, `meetHalf`); each half solves its own screws on its own outline on its met
 * floor (`planMetHalf`, `useEnclosureGeometries.boardScrews.hook.ts`); their bosses' keep-out raise is read on each met
 * floor, and where either half asks one the halves meet again on it and each plans once more there, a raise still
 * asked then a red line; the side is built once on that answer. A half whose other half's check is not in for its key
 * holds the case on screen (none at a first build) and builds nothing meanwhile. Each is a stage under the key of what it
 * reads (`useEnclosureGeometries.stageKeys.ts`): the read, the meet, the answer (and the meet again and its answer),
 * the walls step, the hardware step and the side assembled; a stage whose key holds hands back what it built, so the
 * stages after it, which take it as it is, are not run again.
 */
import { useKeyboardStore } from '@/stores/keyboardStore';
import { holesOn } from '../../holes/holes.cut';
import { publishHoleFrame, useBoreHoles, type WallHoleFrameOf } from '../../holes/holes.frames';
import { flatWallHoleFrame } from '../../holes/holes.flatFrame';
import { useEffect, useMemo, useRef } from 'react';
import { useGeometryStore } from '@/stores/geometryStore';
import { sideHasBody } from '../../mountToWall/mountToWall.seat';
import { publishPartMounts } from '../../mountToWall';
import { NO_WALL_PART_REPORTS, type WallPartReports } from '../../mountToWall/mountToWall.types';
import { wallPartsKey, type WallsStamp } from '../../shell/shellExport';
import { wallStepsSignature } from '../../flat/flatEdits/flatEdits.wallSteps';
import type { WallBottomOutline } from '../../flat/flatEdits/flatEdits.types';
import { errorText, setBuildFailures, wallsFailedLine } from '../../validation/caseFailures';
import type { UseEnclosureGeometriesProps } from './useEnclosureGeometries.types';
import {
  emptySideEnclosure, readLines, type HalfMeet, type HalfRead, type SideEnclosureInput, type SideEnclosureResult,
} from './useEnclosureGeometries.sideBuilder';
import { usePublishHalfLayout } from './useEnclosureGeometries.fastenerPublish';
import { useHalfBoardScrews, type Asked } from './useEnclosureGeometries.boardScrews.hook';
import { halfLiftMm, halfNeedMm } from './useEnclosureGeometries.halfLift';
import { useHeldWhile, useKeyDragHold } from './useEnclosureGeometries.dragHold';
import { meetStage, readStage, sideInputKeyOf, sideStages, type FlatStages } from './useEnclosureGeometries.stageKeys';
import type { HalfEnclosureInput } from './useEnclosureGeometries.halfInput.hook';
import type { HalfGrownOutline } from './useEnclosureGeometries.outlineGrowth.hook';
import type { HalfFastenerInputs } from './useEnclosureGeometries.fasteners.hook';
import { halfName } from '../../validation/halfName';

export type HalfWalls = ReturnType<typeof useHalfWalls>;

/** The side as the walls stage hands it on, and its bottom loop. */
interface SideAsked {
  enclosure: SideEnclosureResult;
  wallBottomOutline: WallBottomOutline | null;
  failure: string | null;
  /** The wall the holes are cut through, as built (`holes/holes.frames.ts`). */
  wallFrame?: WallHoleFrameOf | null;
}

/** No answer yet (a first build waiting for the other half's check): nothing built, nothing failed. */
const NOTHING_ANSWERED: Asked<HalfRead> = { value: null, failure: null };
const NO_LINES: string[] = [];

export function useHalfWalls(
  props: UseEnclosureGeometriesProps,
  input: HalfEnclosureInput,
  grown: HalfGrownOutline,
  fasteners: HalfFastenerInputs,
  stages: FlatStages,
) {
  const { side } = props;
  const { halfInput, encoderKeepOut } = input;
  const { caseStage, growth, boardLoading, boardKey, plateOutline, plateOuterContour2D, plateFastenerInput, wallBottomInput, mounts } = grown;
  const { carryKey, explicitFasteners, explicitBaseplateFasteners } = fasteners;

  // The stage pills (`caseStage`, the outline growth stage): no walls below Walls, and the walls alone below Hardware
  // (no screw solve, so no check to wait for).
  // While the keys are dragged, and for the hold after the release (`useEnclosureGeometries.dragHold.ts`), the case is
  // not rebuilt; the plate follows the keys alone and the case is built once for the final positions. Nor is it read
  // while the growth waits for the other half's need: the case on screen stays (none at a first build).
  const keysHeld = useKeyDragHold();
  const inputHeld = keysHeld || !growth.settled;
  // The parts on the walls (the MCU, the TRRS) of a flat half that generates (one the flat engine builds has a plate
  // outline).
  const partsHalf = props.inPlay !== false && plateOuterContour2D !== undefined;
  // The half's wall holes and its bored parts' bores in a wall: no other hole moves the read.
  const allHoles = useKeyboardStore((s) => s.holes);
  const bores = useBoreHoles(side);
  const wallHoles = useMemo(() => [...holesOn(allHoles, 'wall', side), ...holesOn(bores, 'wall', side)], [allHoles, bores, side]);
  const wallHolesKey = JSON.stringify(wallHoles);
  // The holes by value: a write to another surface's hole hands a new list with the same wall holes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const heldWallHoles = useMemo(() => wallHoles, [wallHolesKey]);
  const enclosureInput: SideEnclosureInput = useMemo(() => ({
    ...halfInput,
    faceplateContour2D: !caseStage.walls || boardLoading ? undefined : plateOuterContour2D,
    wallBottom: wallBottomInput, fasteners: explicitFasteners, baseplateFasteners: explicitBaseplateFasteners, plateEdit: plateFastenerInput,
    hardware: caseStage.hardware, screwOuter: growth.screwOuter, outlineGrowthFailure: growth.failure,
    mounts,
    ...(heldWallHoles.length ? { wallHoles: heldWallHoles } : {}),
  }), [halfInput, plateOuterContour2D, wallBottomInput, explicitFasteners, explicitBaseplateFasteners, plateFastenerInput, caseStage.walls, caseStage.hardware, boardLoading, growth.screwOuter, growth.failure, mounts, heldWallHoles]);
  // The input and the key the halves' checks are made under, held together. A half held from its first render holds
  // no walls.
  const caseInput = useMemo(() => ({ input: enclosureInput, carryKey }), [enclosureInput, carryKey]);
  const heldCase = useHeldWhile(inputHeld ? { input: { ...enclosureInput, faceplateContour2D: undefined }, carryKey } : caseInput, inputHeld, boardKey);
  // A read, a meet, a plan or a build that throws is the empty enclosure (the one a half with no outline gets: nothing
  // built, nothing solved) and its message; the collisions bar names the stage and no wall, boss or hole is shown in
  // its place.
  const asked = useMemo((): Asked<HalfRead> => {
    try {
      return { value: readStage(stages, heldCase.input).value, failure: null };
    } catch (err) {
      console.debug(`walls read (${side}) failed:`, err);
      return { value: null, failure: errorText(err) };
    }
  }, [heldCase.input, side, stages]);
  const readKey = asked.value ? readLines(asked.value).join('\n') : '';
  useEffect(() => {
    if (readKey) readKey.split('\n').forEach((line) => console.info(`buildSideEnclosure (${side}): ${line}`));
  }, [side, readKey]);

  // THE MEET: the two halves stand within 1 mm of each other (`useEnclosureGeometries.halfLift.ts`). This half's need is
  // the drop its read asked with its encoders' drop, published whatever the other half needs; a half with no walls has
  // none, nor does one whose read failed. The other half's need is read against it, and a half more than 1 mm under
  // the other's is met at the other's need.
  const hasWalls = heldCase.input.faceplateContour2D !== undefined && asked.failure === null;
  const encoderDropMm = encoderKeepOut?.dropMm ?? 0;
  const needMm = hasWalls ? halfNeedMm(asked.value?.raiseMm, encoderDropMm) : 0;
  // The board mounts the other half only where `sideHasBody` says so (the rule that gates the mount): a half with none
  // has no other need, no other keep-outs and no other check to wait for.
  const hasOtherHalf = sideHasBody(props.boardMetadata?.topology.bodies, side === 'right' ? 'left' : 'right');
  const storedOtherNeedMm = useGeometryStore((st) => (side === 'right' ? st.wallRaiseNeedMmLeft : st.wallRaiseNeedMmRight));
  const otherNeedMm = hasOtherHalf ? storedOtherNeedMm : 0;
  const liftMm = hasWalls ? halfLiftMm(needMm, otherNeedMm, encoderDropMm) : null;
  const met = useMemo((): Asked<HalfMeet> => {
    if (!asked.value) return { value: null, failure: asked.failure };
    try {
      return { value: meetStage(stages, asked.value, liftMm).value, failure: null };
    } catch (err) {
      console.debug(`walls meet (${side}) failed:`, err);
      return { value: null, failure: errorText(err) };
    }
  }, [asked, liftMm, side, stages]);

  // THE SCREWS ON THE BOARD'S FLOOR (`useEnclosureGeometries.boardScrews.hook.ts`): the first plan on this meet, the
  // keep-out check and the meet again where it asks one. The half's check is published only for its current input
  // (not held, not a board still loading), so the other half never takes a held or a loading half's check for the key;
  // a right half with no outline publishes its check of nothing, so the left never waits on a half that has no walls.
  const solving = caseStage.hardware && hasWalls && met.value !== null;
  const current = !inputHeld && !boardLoading && caseStage.hardware && (side === 'right' || heldCase.input.faceplateContour2D !== undefined);
  const board = useHalfBoardScrews({
    side, stages, read: asked.value, met, carryKey: heldCase.carryKey,
    needs: { leftMm: side === 'left' ? needMm : otherNeedMm, rightMm: side === 'left' ? otherNeedMm : needMm },
    encoderDropMm, solving, current, hasOtherHalf,
  });
  const awaitingScrews = board === null;
  const caseHeld = keysHeld || !growth.settled || awaitingScrews;
  // While the other half's check is awaited the answer on screen stays (none at a first build).
  const heldBoard = useHeldWhile(board, awaitingScrews, boardKey);
  // THE WALLS' STAMP: what the answer on screen was built from, held exactly as the answer is held (the input the case
  // is built on, the key the halves' checks are made under and the two halves' needs the meet reads), and what
  // the walls ask now (the same four on the input unheld). The export gate compares the two beside the part reports
  // (`shell/shellExport`), so walls that are held, rebuilding, or built for earlier inputs are never written.
  const builtFor = useHeldWhile(
    useMemo(() => ({ input: heldCase.input, carryKey: heldCase.carryKey, needMm, otherNeedMm }), [heldCase.input, heldCase.carryKey, needMm, otherNeedMm]),
    awaitingScrews, boardKey,
  );
  const builtInputsKey = useMemo(
    () => sideInputKeyOf(builtFor.input, [builtFor.carryKey, builtFor.needMm, builtFor.otherNeedMm]),
    [builtFor],
  );
  const currentInputsKey = useMemo(
    () => sideInputKeyOf(enclosureInput, [carryKey, needMm, otherNeedMm]),
    [enclosureInput, carryKey, needMm, otherNeedMm],
  );
  const answered: Asked<HalfRead> = heldBoard?.answered ?? NOTHING_ANSWERED;
  const shortLines = heldBoard?.shortLines ?? NO_LINES;
  // A boss whose keep-out raise the meet again left short: a red line each, the case built as it stands.
  const shortKey = shortLines.join('\n');
  useEffect(() => {
    setBuildFailures(side, 'boardScrewShort', shortKey ? shortKey.split('\n').map((line) => ({
      kind: 'screw_blocked' as const, message: `${halfName(side)}: walls: ${line}`, keyIds: [],
    })) : []);
  }, [side, shortKey]);
  useEffect(() => () => setBuildFailures(side, 'boardScrewShort', []), [side]);

  const asShown = useMemo((): SideAsked => {
    const answer = answered.value;
    if (!answer) return { enclosure: emptySideEnclosure(), wallBottomOutline: null, failure: answered.failure };
    try {
      const { enclosure } = sideStages(stages, answer);
      return { enclosure, wallBottomOutline: answer.rings?.rings.published ?? null, failure: null, wallFrame: flatWallHoleFrame(answer) };
    } catch (err) {
      console.debug(`walls build (${side}) failed:`, err);
      return { enclosure: emptySideEnclosure(), wallBottomOutline: null, failure: errorText(err) };
    }
  }, [answered, side, stages]);
  const { enclosure, wallBottomOutline } = asShown;
  const wallsFailure = asShown.failure;
  // The wall as built, for the holes' dots and the bar's lines on a wall hole.
  const wallFrame = asShown.wallFrame ?? null;
  useEffect(() => publishHoleFrame(side, 'wall', wallFrame), [side, wallFrame]);
  useEffect(() => () => publishHoleFrame(side, 'wall', null), [side]);
  useEffect(() => {
    setBuildFailures(side, 'sideWalls', wallsFailure === null ? [] : [wallsFailedLine(side, wallsFailure)]);
  }, [side, wallsFailure]);
  useEffect(() => () => setBuildFailures(side, 'sideWalls', []), [side]);

  // The plate is built on the outline with the wall's steps round the bosses, keyed by them. A held
  // case: the steps belong to the case not rebuilt, so the plate takes the outline as the keys have it.
  const builtPlateOutline = useMemo(
    () => (plateOutline && enclosure.plateOuter && !caseHeld
      ? { ...plateOutline, outer: enclosure.plateOuter, derivationKey: `${plateOutline.derivationKey}|step:${wallStepsSignature(enclosure.wallSteps)}` }
      : plateOutline),
    [plateOutline, enclosure.plateOuter, enclosure.wallSteps, caseHeld]
  );
  // The stepped outline for the plate dots, as the plate takes it.
  const builtPlateOuter = keysHeld ? null : enclosure.plateOuter;
  useEffect(() => {
    useGeometryStore.setState(side === 'right' ? { plateBuiltOuterRight: builtPlateOuter } : { plateBuiltOuterLeft: builtPlateOuter });
  }, [builtPlateOuter, side]);

  // How far this half's floor stands under the floor rule's as built (its bosses' and parts' raise, or the other half's
  // need it was lifted to; with it the drop for its encoders), for the desk lift and the gizmos' floor.
  const wallRaiseMm = halfNeedMm(enclosure.wallRaiseMm, encoderDropMm);
  useEffect(() => {
    useGeometryStore.setState(side === 'right' ? { wallRaiseMmRight: wallRaiseMm } : { wallRaiseMmLeft: wallRaiseMm });
  }, [side, wallRaiseMm]);
  // What the other half compares: the need, published from the read asked for. Cleared with the half.
  useEffect(() => {
    useGeometryStore.setState(side === 'right' ? { wallRaiseNeedMmRight: needMm } : { wallRaiseNeedMmLeft: needMm });
  }, [side, needMm]);
  useEffect(() => () => {
    useGeometryStore.setState(side === 'right' ? { wallRaiseNeedMmRight: 0 } : { wallRaiseNeedMmLeft: 0 });
  }, [side]);

  // Each half's screw layout for the gizmos.
  usePublishHalfLayout(side, enclosure);

  // The walls' bottom loop, edited and derived, for the wall-bottom dots, published
  // like `plateOutline{Side}` and `null` on a half with no wall.
  useEffect(() => {
    useGeometryStore.setState(side === 'right' ? { wallBottomOutlineRight: wallBottomOutline } : { wallBottomOutlineLeft: wallBottomOutline });
  }, [wallBottomOutline, side]);

  // How high the wall stands over the floor (its top is one level on a flat half): where the wrist rest's back starts.
  const frontHeightMm = enclosure.wallTopZ !== undefined && enclosure.floorDatumZ !== undefined ? enclosure.wallTopZ - enclosure.floorDatumZ : null;
  useEffect(() => {
    useGeometryStore.setState(side === 'right' ? { caseFrontHeightRight: frontHeightMm } : { caseFrontHeightLeft: frontHeightMm });
  }, [frontHeightMm, side]);

  // The parts as built, for the part nodes and the collisions bar; this half's own publication cleared when
  // the flat engine stops building it (the sculpted hook publishes its own).
  const builtMounts = partsHalf ? enclosure.mounts ?? null : null;
  const builtMountWalls = partsHalf ? enclosure.mountWalls ?? null : null;
  const publishedRef = useRef<WallPartReports | null>(null);
  useEffect(() => {
    const key = side === 'right' ? 'wallMountsRight' : 'wallMountsLeft';
    if (partsHalf) {
      publishPartMounts(side, builtMounts, builtMountWalls);
      // Its own publication to clear later: none when it published no part (the shared empty value is no one's).
      const now = useGeometryStore.getState()[key];
      publishedRef.current = now === NO_WALL_PART_REPORTS ? null : now;
    } else if (publishedRef.current && useGeometryStore.getState()[key] === publishedRef.current) {
      publishPartMounts(side, null, null);
      publishedRef.current = null;
    }
  }, [side, partsHalf, builtMounts, builtMountWalls]);

  // The stamp the walls bind with, and the inputs they ask now (the gate reads the reports now itself).
  const wallsStamp = useMemo((): WallsStamp => ({ inputs: builtInputsKey, reports: wallPartsKey(builtMounts) }), [builtInputsKey, builtMounts]);

  return {
    keysHeld, awaitingScrews, caseHeld, enclosure, builtPlateOutline, wallsFailed: wallsFailure !== null,
    wallsStamp, currentWallsInputs: currentInputsKey,
  };
}
