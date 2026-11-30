/**
 * sculptedShell.hook.ts -- one sculpted half in the viewport, built as far as the header's stage pills ask
 * (`geometryStore.caseBuildStage`): the plate always; with Walls the walls on it; with Hardware the bosses and the
 * baseplate after the walls. Live frames leave the mounting out. The export's solid is made only when an export asks.
 *
 * What is drawn. While the user edits, the case is its PARTS, a geometry each (`SculptedCaseParts`, which every build
 * result carries): the plate with its sockets' holes, the walls' own triangles, each boss, and the baseplate. Laid
 * over one another they stand where the one solid stands; nothing is joined for the screen, and the one solid the
 * worker also builds is not sent here. The stage pills decide which parts there are, because the build stops where
 * they ask: Plate, the plate; Walls, the plate and the walls; Hardware, the bosses and the baseplate with them (a
 * build that holds bosses is drawn without them below Hardware, as it is drawn without its baseplate). A part on the
 * walls is drawn by its node; the walls part is the bare walls at every stage. The EXPORT'S SOLID (step 4: the one
 * real solid, the parts' bodies in their sleeves, the sockets in) is made only while an export waits; it takes the
 * parts' place when it lands and is drawn alone with the baseplate, and the picture returns to the parts the moment an edit
 * makes it stale. Each part's geometry is made, replaced and disposed
 * on its own, and a part a build did not build again keeps its geometry: the worker's build hands such a part back as
 * the object it was (the walls, the bosses and the baseplate while what they read stands within the screen's tolerance
 * of what they were built for, `sculptedShell.build.ts`), it is not sent again (`sculptedShell.workerClient.ts` hands
 * the same arrays on), and the same arrays keep the geometry made from them (`coarseState`). The export's job builds
 * every part for exactly the stamp's inputs, from scratch (`geometryStore.caseFromScratch`), and hands that shell back.
 *
 * Every build runs in the half's own worker (`sculptedShell.workerClient.ts`; one per half, so the halves build in
 * parallel), so the interface never waits on one: the hook asks for jobs and applies their results. The worker holds
 * the half's socket template (made from the GLB bytes `sculptedShell.socketAsset.ts` fetches), its stage cache and its
 * last builds; it runs one job at a time, keeps at most one waiting (the latest), and is terminated and started afresh
 * on a board switch (`attach`), which frees its WASM heap. What stays here, on the main thread: every store write, the
 * geometries made from the arrays and their disposal, and the console with the side named. No Manifold call is made
 * here.
 *
 * The state version is the stamp (`sculptedShell.stamp.ts`) of every input the shell is built from. Every job
 * names its stamp and the template it is asked against; a result whose stamp or template is not the current
 * one is let go where it lands, except a frame (step 2). A running job is never cancelled; the next request takes a
 * waiting one's place.
 *   1. Any input changes the stamp. The stamp is no edit: a build's own writes (the stored height, the reach and the
 *      raise it re-solves, the mounts and holes it publishes) and the export's flags move it too. A board edit is a
 *      change of the design (`projectStore.ts`), which drops a stage a pill's name built once
 *      (`geometryStore.dropCaseOnce`), so the half returns to the stages whose boxes are checked.
 *   2. Frame: 10 ms after the stamp changes (a slider frame superseded within that is never asked for), the live
 *      build, drawn flat-shaded, tagged with its stamp: `sculptedPlate` on the standard's band alone, or with Walls
 *      `sculptedWalls` on it (and never the mounting stage, even a cached one). The frame is asked again when the
 *      stage asked for crosses between the plate and the walls (a click, a box). With Hardware the build is
 *      incremental: the half's stage cache in the worker reruns only the stages an input reaches (the thickness: the
 *      walls on; a key move: the plate on). In the baseplate mode the frame leaves out the mounting stage (the
 *      bosses, their holes, the baseplate) unless the cache already holds it, and is marked incomplete; the last
 *      complete build's baseplate stays drawn meanwhile. Below Hardware no baseplate is drawn.
 *      A KEY DRAG keeps its frames: while the selection gizmo drags keys alone (`geometryStore.activeDrag` `keys`,
 *      `SelectionGizmo.dragSignal.ts`), each stamp's frame is asked for as above; the client keeps the latest waiting
 *      and sends it when the worker is free for the half, so the case follows the key at the build's own rate. A
 *      frame is drawn when it lands even if its stamp has moved on (frames of a half land in the order they were
 *      asked, so it is the newest the half has); it is let go only if its template is not the current one or the
 *      half stopped building live since it was asked (no sockets, a template being made) and its stamp has moved on
 *      too. A frame that lands for a stamp that is not the current one is drawn and the current stamp is asked at once (unless the
 *      debounce is about to ask it); a job the worker client let go (`discarded`: a recycle, the half leaving) is no
 *      longer an outstanding ask. The drag's start and its release move the stamp (the drag state, which the floor's
 *      margin reads), so each asks its frame as any stamp does; the release's frame solves the least floor. A half with nothing of its own to draw keeps the
 *      case it last drew through a key drag, until its first frame lands. Every hold is for the same board only: a
 *      board switch drops the coarse shell, the export's solid and the last drawn one at once.
 *      A PART DRAG FREEZES THE CASE: while the gizmo drags a set that holds a part (`activeDrag`
 *      `parts`), nothing of the case is rebuilt: what the half builds from is held through the drag (the faceplate's
 *      sockets and the wall parts' inputs, `mountToWall.hook.ts`), and no frame is asked while it runs. The part moves
 *      alone over the case as last built; the drop is the one rebuild, its frame asked at the release. The DOF card's
 *      steps are no drag: the case follows them live.
 *   3. Mounting, with Hardware only: once an incomplete frame with walls of the current stamp is on screen, nothing
 *      newer waits for the half and no viewport drag is in progress, the complete build (the walls from the cache,
 *      the mounting stage on them) is asked for after the mounting hold (`MOUNTING_HOLD_MS`), and is drawn in the frame's place.
 *      The hold is a quiet period: a new stamp (whose frame is asked 10 ms later) restarts it, so a slider or a
 *      drag paused between moves does not queue its next frame behind the mounting. The queue is the idle signal.
 *      Nothing heavy is asked for while any viewport drag is in progress: the mounting and the export's solid wait for
 *      the release, the mounting then for its hold, and a drag's start withdraws the half's waiting job.
 *   4. Export, with Hardware only and only while an export waits (`geometryStore.caseFromScratch`, set by
 *      `studio/production/production.finishBeforeExport.ts`): once a complete shell of the current stamp is on screen
 *      and no drag is in progress, the export's solid is asked for (`sculptedExportSolid`: every frame and coarse shell
 *      is the slab, the composite with a hole per socket, and the export's solid is full, each part's body in its sleeve
 *      and each key's whole socket GLB in its hole, `sculptedShell.composite.ts`). When it lands it is drawn and bound
 *      with the tripwire's reading of it (one body, genus against the expected count) and the baseplate's fit, which
 *      are published to the collisions bar. A failed export job is not asked again for its stamp until the next click
 *      (`geometryStore.caseRequest`). `bound` is what the component binds to the export gate. The half publishes what
 *      it shows (`geometryStore.caseShown{Side}`) for the pills and the export, and the plan footprint of what it
 *      draws for the spacing of the halves and the tenting (`publishFootprint`): the footprint of the export's solid,
 *      or of the plate and the walls (the bosses stand inside them), which the worker walks where it makes their
 *      vertices and hands back with each result (`sculptedShell.footprint.ts`). Nothing is walked here; the store is
 *      written only when the footprint changed.
 * Each notch fill's mode is the plate's own pick from the fill's step and gap (`sculptedPlate.map.ts`), the same in
 * every build of a stamp; a user's toggle (any entry of the stored notch map) wins over it.
 * The baseplate mode (flange off): the complete build fuses the bosses and builds the baseplate, drawn flat-shaded from
 * then on (the export does not touch it), and the export checks its fit against the solid. Each half solves its own
 * bosses from its own walls and picks its own feet from its own keys and walls; nothing of one half's mounting reaches
 * the other's build. The left half publishes its screw count for the Attachment card
 * (`geometryStore.sculptedScrewCountLeft`).
 * THE STORED HEIGHT (`sculptedShell.storedHeight.ts`): of the board's record (`keyboardStore.welledHeightsByBoard`,
 * over the board file's own set's under the hand in use) every build is handed the half's read (`halfHeightReadOf`): its own entry, and
 * the other half's floor only as the meet uses it. The read is named in the stamp, as a
 * build's result. A build that solves its half's height hands back the record to store
 * (`SculptedShellOnScreen.height.record`), and the half writes it (`publishHeightRecord`); the next build reads it and
 * builds its walls once. This half's write moves the other half's stamp only where this half's stored floor stands,
 * or stood, more than `HALVES_MEET_MM` over the floor that half reads it against. While a live drag runs (a viewport
 * drag, `activeDrag`, or an edit held open, `isTransactionActive`) the builds keep the drag's floor margin; the drag
 * state is named in the stamp, so the release asks the build that solves the least floor again, and the record it
 * stores is what a save writes.
 * The joint is the store's `fastenerMode` and `magnetSize`, at the Export tab's tolerances: in the magnets mode the bosses
 * are magnet bosses with their case pockets and the baseplate drills the magnet pockets, at the screws' places; the
 * joint is named in the stamp.
 * The edit layer: the half reads the wall sliders and its notch map (`sculptedShell.editInputs.ts`), all named in the
 * stamp. The map holds only the user's toggles: the plate's rules decide every build from the current sockets, and no
 * build writes the store.
 * The board height (`sculptedShell.height.ts`): the nodes arrive lifted by it; the half resolves the same height from
 * the same fields and the same read of the least (`useWelledLeast`) and hands it to the build with the edits (so the
 * stamp names it), and the walls keep their floor where it is at height 0. Each build hands back the key well's reach
 * the least is read from, and the half reports it (`publishKeyWellReach`) from every build that lands while no live
 * drag runs; a reach that moves the least moves the height, and the next build is asked at it.
 * Every geometry is drawn flat-shaded, a part's or the export's solid. The solid is the triangles the export writes; the
 * parts are the screen's alone, and are never bound to the export gate.
 * A drawn case from an earlier stamp is the half's BUILDING, never its built: the half publishes `building` until its
 * current stamp's frame lands (or `failed` if that stamp's job failed), the held case staying drawn meanwhile.
 * A job that fails is a line in the collisions bar with the side and the stage named (`build_failed`, an error, for a job
 * that threw on the board's geometry; `component_withheld` for a lost worker, `publish.stageFailureLine`,
 * `caseFailures.setBuildFailures`; the error itself stays a `console.debug` trace), and the half reads failed for its
 * stamp (`CaseShown.failed` stops a waiting export). Nothing the failed job would have built is drawn: a failed frame
 * leaves the case last drawn where it was, of the stamp it was built for, its parts where they were last seated, until a
 * frame lands; a failed export job leaves the coarse shell's parts (never exportable). Walls that cannot be built are no
 * failed job: the frame is the plate alone, the half shows it with the Walls stage not on screen (the pills show only
 * that the stage is not up) and the bar names the walls' failure as an error (`walls_failed`); a defect the walls were built with is a `walls_issue`
 * line. A half whose worker died is a withheld line, and reads failed, the case last drawn kept: its template is unmade, and
 * the frame running in it fails with the death named; a job waiting for the half, or else its next ask (an edit, a
 * stage click), gives it a new worker, which makes the template again and builds.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type * as THREE from 'three';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useShallow } from 'zustand/react/shallow';
import { feetSettingsOf } from '../../enclosure/baseplateGenerator.legs';
import { caseBuildStage, caseStageReaches, useGeometryStore, type CaseBuildStage, type SculptedFootprintLoop } from '@/stores/geometryStore';
import { socketModelHeightMmOf } from '@/data/switchGeometry';
import type { KeyNode } from '@/types/keyboardTypes';
import { computeSocketCriticalPoints } from '../../shell/socketSolid';
import { useBoardStore } from '@/stores/boardStore';
import { fileWelledHeightOf, handSetIdOf } from '@/stores/keyboardStore/keyboardStore.handSets';
import { SCULPTED_SOCKET_DATUM_Z } from './sculptedShell.build';
import { publishHoleFrame, useBoreHoles } from '../../holes/holes.frames';
import { halfHeightReadOf } from './sculptedShell.storedHeight';
import { flatShadedGeometry } from './sculptedShell.geometry';
import { computeSculptedShellStamp } from './sculptedShell.stamp';
import { useSculptedEditInputs } from './sculptedShell.editInputs';
import { resolveSculptedBoardHeightMm } from './sculptedShell.height';
import { expectReach, useWelledLeast } from './sculptedShell.reach';
import { useSculptedSocketAssets } from './sculptedShell.socketAsset';
import { publishCaseFailures, solidFailuresOf, setBuildFailures, clearBuildFailures, wallsReportFailures } from '../../validation/caseFailures';
import { reportMounting, publishLeftScrewCount, publishFeet, publishFootprint, publishShown, publishHeightRecord, publishKeyWellReach, publishWallsOutline, publishPerimeter, publishBuildLog, stageFailureLine } from './sculptedShell.publish';
import { sculptedShellWorker, type SculptedJobHandlers } from './sculptedShell.workerClient';
import { partMountsKey, publishPartMounts, useFaceplateParts, usePartMountInputs } from '../../mountToWall';
import {
  encodeSculptedSockets,
  type SculptedJob,
  type SculptedShellOnScreen,
  type SculptedTemplateMade,
  type SculptedWireBuildInput,
} from './sculptedShell.workerProtocol';
import { sculptedHalfHoles, sculptedHalfInputParts } from './sculptedShell.halfInputs';
import { registerSculptedFaceplateSource } from './sculptedShell.faceplate';
import type { SculptedShellFlange } from './sculptedShell.buildTypes';
import { type SculptedShellState, type SculptedCoarseState, type SculptedBoundBuild, coarseState, geometriesHeld, type SculptedDrawnCase } from './sculptedShell.hookState';

/** Wait after a stamp change before the frame is asked for, ms (as the flat plate's build waits). */
const COARSE_DEBOUNCE_MS = 10;
/** The mounting hold: the quiet period, ms, after the last stamp change and the landing of its
 * frame before the complete build is asked for. */
const MOUNTING_HOLD_MS = 150;

export function useSculptedShell(args: { side: 'left' | 'right'; nodes: KeyNode[]; boardId: string }): SculptedShellState {
  const { side, nodes, boardId } = args;
  const switchType = useKeyboardStore((st) => st.switchType);
  const socketVariant = useKeyboardStore((st) => st.socketVariant);
  const defaultKeycapProfile = useKeyboardStore((st) => st.defaultKeycapProfile);
  const ledOrientation = useKeyboardStore((st) => st.ledOrientation);
  const flangeEnabled = useKeyboardStore((st) => st.flangeEnabled);
  const flangeWidthMm = useKeyboardStore((st) => st.flangeWidthMm);
  const flangeThicknessMm = useKeyboardStore((st) => st.flangeThicknessMm);
  const flangeScrewCount = useKeyboardStore((st) => st.flangeScrewCount);
  const flangeDropMm = useKeyboardStore((st) => st.flangeDropMm);
  // The plate is the case top and its screws join the baseplate, so the baseplate joint's screw.
  const standoffScrewSize = useKeyboardStore((st) => st.baseplateScrewSize);
  const baseplateThicknessMm = useKeyboardStore((st) => st.baseplateThicknessMm);
  const screwHeadStyle = useKeyboardStore((st) => st.baseplateScrewHeadStyle);
  // The baseplate joint (screws, or magnets of a size and seat clearance).
  const fastenerMode = useKeyboardStore((st) => st.fastenerMode);
  const fastenerMinCount = useKeyboardStore((st) => st.fastenerMinCount);
  const magnetSize = useKeyboardStore((st) => st.magnetSize);
  const insertBoreToleranceMm = useKeyboardStore((st) => st.insertBoreToleranceMm);
  const magnetSeatToleranceMm = useKeyboardStore((st) => st.magnetSeatToleranceMm);
  // The board's stored height: the project's solve, else the board file's own set's under the hand in use (a cache,
  // never lent by another hand's set).
  const projectHeight = useKeyboardStore((st) => st.welledHeightsByBoard[boardId]);
  const handSetId = useKeyboardStore(handSetIdOf);
  const fileHeight = useBoardStore((st) => (st.activeBoard?.id === boardId ? fileWelledHeightOf(st.activeBoard, handSetId) : undefined));
  const heightRecord = projectHeight ?? fileHeight ?? null;
  // The Desk Interaction card's fields, and this half's placed feet and mount leg's place.
  const feet = useKeyboardStore(useShallow(feetSettingsOf));
  const placedFeet = useKeyboardStore((st) => (side === 'right' ? st.placedFeetRight : st.placedFeetLeft));
  const mountLegAt = useKeyboardStore((st) => (side === 'right' ? st.mountLegAtRight : st.mountLegAtLeft));
  const boardHeightRaiseMm = useKeyboardStore((st) => st.boardHeightRaiseMm);
  // How far the stage pills ask the half to be built; every change of this half's inputs lets a once-built stage go
  // (below). `caseRequest` moves with every click, which asks a failed export job again.
  const stage = useGeometryStore(caseBuildStage);
  const caseRequest = useGeometryStore((st) => st.caseRequest);
  // An export is waiting: the export's solid is asked for, and only then.
  const fromScratch = useGeometryStore((st) => st.caseFromScratch);
  const hardware = stage === 'hardware';
  // A viewport drag in progress. Any drag holds the mounting and the export's solid until the release; a key
  // drag also keeps the case last drawn on a half with nothing of its own.
  const activeDrag = useGeometryStore((st) => st.activeDrag);
  const keyDrag = activeDrag === 'keys';
  // A part drag freezes the case (step 2): no frame is asked until the drop.
  const partDrag = activeDrag === 'parts';
  const dragging = activeDrag !== null;
  // A live drag for the floor's margin: a viewport drag, or an edit held open as one undo step (a slider dragged or
  // typed into). Named in the stamp, so its release asks the build that solves the least floor again.
  const editing = useKeyboardStore((st) => st.isTransactionActive);
  const liveDrag = dragging || editing;
  // The wall sliders, the maps, and the board height, which the nodes already carry (`sculptedShell.height.ts`); the
  // walls keep their floor where it is at height 0.
  const editInputs = useSculptedEditInputs(side, boardId);
  const cavityDepthMm = editInputs.inputs.cavityDepthMm;
  const least = useWelledLeast(boardId);
  const boardHeightMm = resolveSculptedBoardHeightMm({ least, raiseMm: boardHeightRaiseMm, baseplateThicknessMm, flangeEnabled, cavityDepthMm });
  // The half reports its key well's reach for the least (`publishKeyWellReach`): the board's open load waits for it.
  useEffect(() => expectReach(boardId, side), [boardId, side]);
  const editsKey = `${editInputs.key} height ${boardHeightMm}`;

  // ---- the half's worker: this board's (a board switch recycles it), then the half's socket template in it
  const client = sculptedShellWorker();
  useEffect(() => client.attach(side, boardId), [client, side, boardId]);
  const socketDepthMm = useMemo(() => socketModelHeightMmOf(socketVariant, switchType), [socketVariant, switchType]);
  // The sockets at the board file's own heights (`SCULPTED_SOCKET_DATUM_Z`): a sculpted board has no
  // PCB, so neither the PCB flag nor the plate offset moves them, and the switches and sockets drawn
  // on it sit at the same datum (`keyModels.switchAndKeycap.tsx`). Their rotary sockets name the GLBs the template takes.
  // Each record is its key's own switch and cap, which the plate's lean and web clip read.
  const keySockets = useMemo(
    () => nodes.map((n) => computeSocketCriticalPoints(n, { switchType, socketVariant, keycapProfile: defaultKeycapProfile }, SCULPTED_SOCKET_DATUM_Z)),
    [nodes, switchType, socketVariant, defaultKeycapProfile],
  );
  // The parts set in the faceplate (`mountToWall.faceplate.ts`): a set-in part a socket of the plate on the half's
  // anchor, which the parts on the walls are read on too.
  const faceplate = useFaceplateParts(side, keySockets, { engine: 'welled' }, true);
  const sockets = useMemo(
    () => (faceplate.sockets.length ? [...keySockets, ...faceplate.sockets] : keySockets),
    [keySockets, faceplate.sockets],
  );
  const assets = useSculptedSocketAssets({
    side, switchType, socketVariant, ledOrientation: ledOrientation || 'auto_hand', socketDepthMm, sockets,
  });
  const { socketUrl, spec: templateSpec, glbs } = assets;
  const [made, setMade] = useState<SculptedTemplateMade | null>(null);
  // The template could not be made, or its worker died and took it: the half reads failed until it is made again.
  const [templateFailed, setTemplateFailed] = useState(false);
  useEffect(() => {
    if (!templateSpec || !glbs) return;
    client.setTemplate(side, templateSpec, glbs, (m, err) => {
      setTemplateFailed(err !== null);
      setBuildFailures(side, 'template', err ? [stageFailureLine(side, `the socket template (${templateSpec.key})`, err)] : []);
      if (err) console.debug(`sculpted shell (${side}): the socket template (${templateSpec.key}) failed:`, err);
      setMade((prev) => (m && prev && prev.key === m.key ? prev : m));
    });
  }, [client, side, templateSpec, glbs]);
  // Only a template of the current assets builds: while a new one is made, the last shell stays on screen.
  const template = made && templateSpec && made.key === templateSpec.key ? made : null;

  // ---- the inputs and their stamp
  const flange: SculptedShellFlange = useMemo(
    () => ({ enabled: flangeEnabled, heightMm: flangeDropMm, widthMm: flangeWidthMm, thicknessMm: flangeThicknessMm, holeCount: flangeScrewCount }),
    [flangeEnabled, flangeDropMm, flangeWidthMm, flangeThicknessMm, flangeScrewCount],
  );
  // The baseplate mode (flange off): the flat board's standoff screw (the count is the screw rule's, on this half's
  // own walls).
  // The edits and the baseplate come from the one derivation the plate check also calls, so the app and the
  // check build from the same inputs.
  const { edits, baseplate } = useMemo(
    () => sculptedHalfInputParts({
      edits: { ...editInputs.inputs, boardHeightMm },
      flangeEnabled,
      standoffScrewSize,
      baseplateThicknessMm,
      screwHeadStyle,
      feet,
      placedFeet,
      mountLegAt,
      fastenerMinCount,
      fastenerMode,
      magnetSize,
      insertBoreToleranceMm,
      magnetSeatToleranceMm,
    }),
    [editInputs.inputs, boardHeightMm, flangeEnabled, standoffScrewSize, baseplateThicknessMm, screwHeadStyle, feet, placedFeet, mountLegAt, fastenerMinCount, fastenerMode, magnetSize, insertBoreToleranceMm, magnetSeatToleranceMm],
  );
  // The parts on the walls (the MCU, the TRRS), seated and checked in the worker, set in by its real solid. Every part
  // is part of the stamp, one whose mount has no solid too: the build seats it and reports it (the part node draws on
  // that report, the bar names why it is not set in), so a part without a solid still asks for a build.
  const mounts = usePartMountInputs(side, true, 'welled', faceplate.anchor);
  const mountStamp = useMemo(() => (mounts.length ? partMountsKey(mounts) : null), [mounts]);
  // The Cutter's holes of the half and its bored parts' bores: the holes stage, the mounting and the plate part read them.
  const [allHoles, bores] = [useKeyboardStore((st) => st.holes), useBoreHoles(side)] as const;
  const holes = useMemo(() => sculptedHalfHoles(allHoles, side, bores), [allHoles, side, bores]);
  const holesStamp = useMemo(() => (holes ? JSON.stringify(holes) : null), [holes]);
  // What the build reads of the stored height: its own entry, and the other half's floor only as the meet uses it. The
  // build is handed this read and the stamp is made from it, so the other half's write that leaves this half's met
  // floor where it was moves neither.
  const heightRead = useMemo(() => halfHeightReadOf(heightRecord, side, edits), [heightRecord, side, edits]);
  const stampInput = useMemo(
    () => ({ boardId, side, socketAssetUrl: socketUrl, socketDepthMm, sockets, flange, baseplate, edits: editsKey, height: heightRead, dragging: liveDrag, ...(mountStamp ? { mount: mountStamp } : {}), ...(holesStamp ? { holes: holesStamp } : {}) }),
    [boardId, side, socketUrl, socketDepthMm, sockets, flange, baseplate, editsKey, heightRead, liveDrag, mountStamp, holesStamp],
  );
  const stamp = useMemo(() => (sockets.length === 0 ? null : computeSculptedShellStamp(stampInput)), [sockets, stampInput]);
  // Any ask of the half (an edit, a stage click) gives it a worker if its own died; the template is made there again
  // and the builds follow it. A death starts no worker by itself.
  useEffect(() => {
    client.wake(side);
  }, [client, side, stamp, stage, caseRequest]);

  // The jobs are keyed on the stamp and the template alone and read the inputs they name through `inputsRef`, so a
  // re-render that hands in equal inputs (a new `nodes` array with the same poses) asks for nothing. Declared before
  // the jobs, so they read the refs fresh in the same commit.
  const stampRef = useRef<string | null>(stamp);
  const templateKeyRef = useRef<string | null>(template?.key ?? null);
  const inputsRef = useRef({ sockets, flange, baseplate, switchType, defaultKeycapProfile, edits, boardId, mounts, heightRead, holes, liveDrag });
  useEffect(() => {
    inputsRef.current = { sockets, flange, baseplate, switchType, defaultKeycapProfile, edits, boardId, mounts, heightRead, holes, liveDrag };
  }, [sockets, flange, baseplate, switchType, defaultKeycapProfile, edits, boardId, mounts, heightRead, holes, liveDrag]);
  useEffect(() => {
    stampRef.current = stamp;
    templateKeyRef.current = template?.key ?? null;
  }, [stamp, template]);
  // The frame's reach (step 2): the plate alone, the walls without the mounting, or with Hardware the live frame.
  const frameStopAfter: 'plate' | 'walls' | null = stage === 'plate' ? 'plate' : stage === 'walls' ? 'walls' : null;
  const frameStopAfterRef = useRef(frameStopAfter);
  useEffect(() => { frameStopAfterRef.current = frameStopAfter; }, [frameStopAfter]);
  const frameWithWalls = stage !== 'plate';

  // ---- the half's one outstanding request (the client keeps one waiting for the half; the newest takes its place)
  const outstandingRef = useRef<{ key: string; frame: boolean; withdraw: () => boolean } | null>(null);
  const isCurrent = (jobStamp: string, templateKey: string): boolean => stampRef.current === jobStamp && templateKeyRef.current === templateKey;
  /** Asks for `job` against this stamp and template, unless the same request is already outstanding. */
  const ask = <K extends SculptedJob['kind']>(
    jobStamp: string,
    templateKey: string,
    job: Extract<SculptedJob, { kind: K }>,
    handlers: SculptedJobHandlers<K>,
  ): void => {
    const any: SculptedJob = job;
    const frame = any.kind === 'build' && any.live;
    const key = `${any.kind}${any.kind === 'build' ? `${frame ? ' live' : ' full'} ${any.stopAfter ?? 'mounting'}` : ''}${jobStamp} ${templateKey}`;
    if (outstandingRef.current?.key === key) return;
    const entry = { key, frame, withdraw: () => false };
    const settle = () => { if (outstandingRef.current === entry) outstandingRef.current = null; };
    entry.withdraw = client.request(side, templateKey, job, {
      done: (r) => { settle(); handlers.done(r); },
      fail: (err) => { settle(); handlers.fail(err); },
      // The client let the job go with no answer (a recycle, the half leaving): the ask is not outstanding any more, so
      // the same ask can be made again.
      discarded: settle,
    });
    outstandingRef.current = entry;
  };
  const wireInput = (): SculptedWireBuildInput => {
    const { sockets: ss, flange: fl, baseplate: bp, switchType: st, defaultKeycapProfile: kp, edits: ed, mounts: mt, heightRead: hr, holes: ho } = inputsRef.current;
    return { sockets: encodeSculptedSockets(ss), flange: fl, baseplate: bp, switchType: st, keycapProfile: kp, edits: ed, mounts: mt, heightRead: hr, holes: ho };
  };
  /** A build's solved height into the board's record, when it solved one, and its key well's reach for the least height,
   * except while a live drag runs: the least moves the whole board, so it follows the drag at its release. */
  const storeHeight = (built: SculptedShellOnScreen): void => {
    if (built.height?.record) publishHeightRecord(inputsRef.current.boardId, side, built.height.record);
    if (!inputsRef.current.liveDrag) publishKeyWellReach(inputsRef.current.boardId, side, built.keyWell);
  };
  // A drag's start withdraws the half's waiting heavy job (a frame stays: it is of an input before the drag); the
  // jobs withdrawn are asked for again at the release. One already running lands as usual.
  useEffect(() => {
    const waiting = outstandingRef.current;
    if (!dragging || !waiting || waiting.frame) return;
    if (waiting.withdraw()) outstandingRef.current = null;
  }, [dragging]);
  // Print Faceplate for Sizing reads the half's current inputs when it asks (`sculptedShell.faceplate.ts`); its bar line
  // holds for the stamp it was made for.
  useEffect(() => registerSculptedFaceplateSource(side, () => {
    const templateKey = templateKeyRef.current;
    const at = stampRef.current;
    return templateKey !== null && at !== null ? { stamp: at, templateKey, input: wireInput() } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [side]);
  useEffect(() => { setBuildFailures(side, 'faceplate', []); }, [side, stamp]);
  // The half leaving: its waiting job goes and a running one's answer is not handed over.
  useEffect(() => () => {
    client.forget(side);
    outstandingRef.current = null;
    clearBuildFailures(side);
  }, [client, side]);

  // ---- 2. the frame, once per stamp
  const [coarse, setCoarse] = useState<SculptedCoarseState | null>(null);
  // The walls stage's report of the frame on screen into the collisions bar. Walls that could not be built are an
  // error (`walls_failed`: the plate alone is on screen); a defect they were built with is a walls issue. It follows the
  // frame drawn, whatever stamp it was built for, and the next frame's landing swaps it whole: a new stamp
  // leaves the lines of the case still drawn in place.
  const drawnWalls = coarse?.walls ?? null;
  useEffect(() => {
    setBuildFailures(side, 'walls', wallsReportFailures(side, drawnWalls));
  }, [drawnWalls, side]);
  // The parts as the last frame built them, for the part nodes and the collisions bar.
  // The half's surfaces as the last frame built them, for the Cutter's dots and the bar's lines on a hole.
  const holeFrames = coarse?.holeFrames ?? null;
  useEffect(() => {
    publishHoleFrame(side, 'plate', holeFrames?.plate ?? null);
    publishHoleFrame(side, 'wall', holeFrames?.wall ?? null);
    publishHoleFrame(side, 'base', holeFrames?.base ?? null);
  }, [side, holeFrames]);
  useEffect(() => () => {
    publishHoleFrame(side, 'plate', null);
    publishHoleFrame(side, 'wall', null);
    publishHoleFrame(side, 'base', null);
  }, [side]);
  const builtMounts = coarse?.mounts ?? null;
  const builtMountWalls = coarse?.partsWalls ?? null;
  useEffect(() => { publishPartMounts(side, builtMounts, builtMountWalls); }, [side, builtMounts, builtMountWalls]);
  const [finished, setFinished] = useState<SculptedBoundBuild | null>(null);
  // The stamp whose export job threw, with the click it was asked under: the coarse shell stays on screen and the
  // job is not asked for again for that stamp until the next click (`caseRequest`).
  const [finishFailed, setFinishFailed] = useState<{ stamp: string; request: number } | null>(null);
  const finishFailedNow = finishFailed !== null && finishFailed.stamp === stamp && finishFailed.request === caseRequest;
  // The stamp whose frame failed: the case last drawn stays on screen and the half reads failed until a frame lands.
  const [frameFailed, setFrameFailed] = useState<string | null>(null);
  const frameFailedNow = frameFailed !== null && frameFailed === stamp;
  // The stamp whose Hardware mounting failed: the frame with walls stays on screen and the half reads failed, not
  // building, until a mounting of a later stamp lands (the bar names why).
  const [mountingFailed, setMountingFailed] = useState<string | null>(null);
  const mountingFailedNow = mountingFailed !== null && mountingFailed === stamp;
  // The export's solid of this stamp.
  const finishedNow = finished !== null && finished.stamp === stamp ? finished : null;
  // The case on screen is held until the next build lands for the SAME board only. A board
  // switch drops every case this half holds, in the render that sees the new board id: nothing draws until the new
  // board's own frame lands, and none does if it fails.
  const [builtForBoardId, setBuiltForBoardId] = useState(boardId);
  if (builtForBoardId !== boardId) {
    setBuiltForBoardId(boardId);
    setCoarse(null);
    setFinished(null);
    setFinishFailed(null);
    setFrameFailed(null);
    setMountingFailed(null);
  }
  // Whether a key drag asked for a frame that has not arrived yet (the view keeps the last case drawn meanwhile). The
  // live run is advanced whenever the half stops building live, so a frame asked before that is not drawn when it
  // arrives.
  const heldByDragRef = useRef(false);
  const liveRunRef = useRef(0);
  // The frame's debounce while it waits to ask (step 2): it asks for the then-current stamp itself.
  const frameTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The frame the worker answered with no template for, asked again once: a second such answer waits for the template
  // that is being made, whose landing asks again.
  const noTemplateFrameRef = useRef<string | null>(null);
  /** Asks for the frame of the stamp and template now current, when nothing else is going to: not while a part drag
   * freezes the case, and not while the debounce still waits to ask (it asks for this stamp itself). The same ask
   * already outstanding is not made twice (`ask`), so a stamp is never built twice for this. */
  const askCurrentFrame = (): void => {
    const at = stampRef.current;
    const templateKey = templateKeyRef.current;
    if (at === null || templateKey === null || frameTimerRef.current !== null) return;
    if (useGeometryStore.getState().activeDrag === 'parts') return;
    askFrame(at, templateKey, liveRunRef.current);
  };
  /** Asks for the live frame of `frameStamp` against `templateKey` and draws it when it lands (step 2). A frame whose
   * stamp is not the current one is drawn and the current stamp is asked at once (`askCurrentFrame`), so every landing
   * ends with the current stamp asked or already waiting. */
  const askFrame = (frameStamp: string, templateKey: string, run: number): void => {
    const stopAfter = frameStopAfterRef.current;
    ask(frameStamp, templateKey, { kind: 'build', live: true, dragging: inputsRef.current.liveDrag, stopAfter, input: wireInput() }, {
      done: (built) => {
        // A template made since is the current one's job: its landing asks for the frame again.
        if (templateKeyRef.current !== templateKey) return;
        const current = stampRef.current === frameStamp;
        if (!built) {
          // The worker held no template for the ask: asked once more while it is the current stamp.
          const again = `${frameStamp} ${templateKey}`;
          if (current && noTemplateFrameRef.current !== again) {
            noTemplateFrameRef.current = again;
            askFrame(frameStamp, templateKey, run);
          }
          return;
        }
        noTemplateFrameRef.current = null;
        // Let go when the half stopped building live since it was asked and the stamp has moved on too (no sockets, a
        // template being made). A stamp still current under the same template is the frame wanted whatever ran between.
        if (run !== liveRunRef.current && !current) {
          askCurrentFrame();
          return;
        }
        // Drawn even when the stamp has moved on (step 2).
        heldByDragRef.current = false;
        if (built.complete) reportMounting(side, built);
        storeHeight(built);
        setBuildFailures(side, 'frame', []);
        setFrameFailed(null);
        // An incomplete frame asked with Hardware keeps the last complete build's baseplate on screen (never bound);
        // below Hardware there is none, nor under a plate whose walls could not be built.
        setCoarse((prev) => {
          const next = coarseState(built, frameStamp, templateKey, prev);
          if (built.complete || stopAfter !== null || !next.withWalls) return next;
          return { ...next, baseplateGeometry: prev?.baseplateGeometry ?? null, baseplateSource: prev?.baseplateSource ?? null };
        });
        setFinished(null);
        // The stamp moved on while this one was built: the current one is asked now, not left to a request that may
        // have been lost.
        if (!current) askCurrentFrame();
      },
      fail: (err) => {
        console.debug(`sculpted shell build (${side}) failed:`, err);
        if (!isCurrent(frameStamp, templateKey)) {
          askCurrentFrame();
          return;
        }
        setBuildFailures(side, 'frame', [stageFailureLine(side, 'the case frame', err)]);
        heldByDragRef.current = false;
        setFrameFailed(frameStamp);
      },
    });
  };
  useEffect(() => {
    if (stamp === null) {
      liveRunRef.current++;
      heldByDragRef.current = false;
      setCoarse(null);
      setFinished(null);
      return;
    }
    // A new socket template still being made: the last shell stays on screen until it lands.
    if (!template) {
      liveRunRef.current++;
      heldByDragRef.current = false;
      return;
    }
    if (partDrag) return;
    if (keyDrag) heldByDragRef.current = true;
    const templateKey = template.key;
    const run = liveRunRef.current;
    const timer = setTimeout(() => {
      frameTimerRef.current = null;
      askFrame(stamp, templateKey, run);
    }, COARSE_DEBOUNCE_MS);
    frameTimerRef.current = timer;
    return () => {
      clearTimeout(timer);
      if (frameTimerRef.current === timer) frameTimerRef.current = null;
    };
    // `askFrame` reads refs only (as `ask`, `wireInput` and `isCurrent` do). `keyDrag` is read, not a dependency: a key drag's release asks
    // through the stamp, which names the drag state (step 2); a part drag's release asks the drop's frame (`partDrag` is one). `frameWithWalls` asks the
    // frame again when the walls come or go; the step from the walls to Hardware asks nothing here (the mounting below
    // builds on the walls frame).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template, stamp, side, frameWithWalls, partDrag]);

  // ---- 3. with Hardware, the bosses, their holes and the baseplate, once an incomplete frame with walls of the
  // current stamp is on screen, nothing newer waits for the half and no drag is in progress, after the mounting hold:
  // a new stamp, the frame's landing or a drag reruns this and restarts the hold.
  useEffect(() => {
    if (dragging || !hardware || !template || !coarse || coarse.stamp !== stamp || coarse.templateKey !== template.key || coarse.complete || !coarse.withWalls) return;
    const jobStamp = coarse.stamp;
    const templateKey = template.key;
    const timer = setTimeout(() => {
      if (client.hasPending(side) || !isCurrent(jobStamp, templateKey)) return;
      ask(jobStamp, templateKey, { kind: 'build', live: false, dragging: inputsRef.current.liveDrag, stopAfter: null, input: wireInput() }, {
        done: (built) => {
          if (!built || !isCurrent(jobStamp, templateKey)) return;
          setBuildFailures(side, 'mounting', []);
          setMountingFailed(null);
          reportMounting(side, built);
          storeHeight(built);
          setCoarse((prev) => coarseState(built, jobStamp, templateKey, prev));
        },
        fail: (err) => {
          console.debug(`sculpted shell mounting (${side}) failed:`, err);
          setBuildFailures(side, 'mounting', [stageFailureLine(side, 'the Hardware mounting', err)]);
          setMountingFailed(jobStamp);
        },
      });
    }, MOUNTING_HOLD_MS);
    return () => { clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, template, coarse, stamp, side, dragging, hardware]);

  // ---- 4. with Hardware, while an export waits and no drag is in progress, the export's solid
  // (`sculptedShell.exportSolid.ts`); a new stamp, a new complete shell or a drag reruns this.
  useEffect(() => {
    if (!fromScratch || dragging || !hardware || !template || !coarse || coarse.stamp !== stamp || coarse.templateKey !== template.key || !coarse.complete) return;
    if (finishedNow || finishFailedNow) return;
    const jobStamp = coarse.stamp;
    const templateKey = template.key;
    const request = caseRequest;
    ask(jobStamp, templateKey, { kind: 'export', input: wireInput() }, {
      done: (r) => {
        if (!r || !isCurrent(jobStamp, templateKey)) return;
        setBuildFailures(side, 'export', []);
        // The export's shell becomes the coarse shell on screen (its walls, mounting and baseplate, each made for exactly
        // this stamp's inputs: a part the screen had kept within its tolerance gives way to the exact one).
        reportMounting(side, r.shell);
        storeHeight(r.shell);
        setCoarse((prev) => coarseState(r.shell, jobStamp, templateKey, prev));
        setFinished({ stamp: jobStamp, geometry: flatShadedGeometry(r.mesh), footprint: r.footprint, tripwire: r.tripwire, baseplateVerdict: r.baseplateVerdict, checks: r.checks });
      },
      fail: (err) => {
        console.debug(`sculpted shell export (${side}) failed:`, err);
        if (!isCurrent(jobStamp, templateKey)) return;
        setBuildFailures(side, 'export', [stageFailureLine(side, 'the export\'s solid', err)]);
        setFinishFailed({ stamp: jobStamp, request });
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template, coarse, stamp, hardware, finishedNow, finishFailedNow, side, dragging, caseRequest, fromScratch]);

  // ---- disposal: each geometry, a part's or the export's solid, once neither the coarse shell nor the export's solid
  // holds it (a geometry one state hands on to the next, as a kept baseplate is, lives on), and all of them on unmount
  const heldRef = useRef<Set<THREE.BufferGeometry>>(new Set());
  useEffect(() => {
    const held = geometriesHeld(coarse, finished);
    for (const geometry of heldRef.current) if (!held.has(geometry)) geometry.dispose();
    heldRef.current = held;
  }, [coarse, finished]);
  useEffect(() => () => {
    for (const geometry of heldRef.current) geometry.dispose();
    heldRef.current = new Set();
  }, []);
  // The left half's screw count leaves the store with the half, and each half's feet with it.
  useEffect(() => () => {
    if (side === 'left') publishLeftScrewCount(null);
    publishFeet(side, null);
    publishCaseFailures(side, []);
    publishShown(side, null);
    publishFootprint(side, null);
    publishWallsOutline(side, null);
    publishPerimeter(side, null);
    publishBuildLog(side, null);
    publishPartMounts(side, null, null);
  }, [side]);
  const current = finishedNow;
  // What this stamp's export solid fails, for the collisions bar: the tripwire and the baseplate's fit. A new build, a
  // stamp the export has not reached and a board change publish none.
  const caseFailures = useMemo(() => (current ? solidFailuresOf(side, current.tripwire, current.baseplateVerdict, current.checks) : []), [current, side]);
  useEffect(() => {
    publishCaseFailures(side, caseFailures);
  }, [side, caseFailures]);
  // What is on screen, as far as the stages go: Hardware is the complete shell of this stamp (the mounting on the
  // walls) or the export's solid; a shorter shell is the walls or the plate alone. The export's solid only with
  // Hardware; the coarse shell's parts otherwise, never bound, their bosses and baseplate only with Hardware.
  const smooth = hardware ? current : null;
  const onScreen: CaseBuildStage = smooth || (hardware && coarse?.withWalls && coarse.complete && coarse.stamp === stamp) ? 'hardware' : coarse?.withWalls ? 'walls' : 'plate';
  const smoothGeometry = smooth?.geometry ?? null;
  const coarseParts = coarse?.parts ?? null;
  const own = useMemo((): SculptedDrawnCase | null => {
    if (smoothGeometry) return { finished: smoothGeometry, parts: null };
    if (!coarseParts) return null;
    return { finished: null, parts: hardware ? coarseParts : { ...coarseParts, bosses: [] } };
  }, [smoothGeometry, coarseParts, hardware]);
  let view: Pick<SculptedShellState, 'displayed' | 'bound' | 'baseplate'> = {
    displayed: own,
    bound: smooth,
    baseplate: hardware && coarse?.baseplateGeometry ? { geometry: coarse.baseplateGeometry, stamp: coarse.stamp } : null,
  };
  // This stamp's walls could not be built (the plate alone on screen) fails the stage as a failed export job does; so do
  // a failed frame or a failed Hardware mounting of this stamp and a template that is not made (the bar names why),
  // whatever is on screen.
  const failed = finishFailedNow || frameFailedNow || mountingFailedNow || templateFailed || (coarse !== null && coarse.stamp === stamp && coarse.walls?.built === false);
  // A coarse shell held from an earlier stamp is drawn and is not this stamp's build: the half reads building until the
  // current stamp's frame lands, or failed if its job failed (above).
  const heldFromEarlierStamp = coarse !== null && coarse.stamp !== stamp;
  const building = !failed && (own === null || heldFromEarlierStamp || !caseStageReaches(onScreen, stage));
  // A layout effect, so the header's pills read the new build in the commit that draws it, not a paint later.
  useLayoutEffect(() => {
    publishShown(side, { engine: 'sculpted', stage: onScreen, building, failed });
  }, [side, onScreen, building, failed]);
  // During a key drag, and until its release frame lands, a half with nothing of its own to draw keeps the case and
  // baseplate it last drew. Display only: nothing held is bound, and the published `shown` says what the half has of
  // its own. The export's solid is the full case, every other case drawn the slab; a held case keeps its own.
  let full = smooth !== null;
  let footprint: SculptedFootprintLoop[] | null = smooth ? smooth.footprint : coarse ? coarse.footprint : null;
  const lastDrawnRef = useRef<{ displayed: SculptedDrawnCase; baseplate: SculptedShellState['baseplate']; boardId: string; full: boolean; footprint: SculptedFootprintLoop[] | null } | null>(null);
  const holding = (keyDrag || heldByDragRef.current) && view.displayed === null && lastDrawnRef.current !== null && lastDrawnRef.current.boardId === boardId;
  if (holding && lastDrawnRef.current) {
    view = { ...view, displayed: lastDrawnRef.current.displayed, baseplate: view.baseplate ?? lastDrawnRef.current.baseplate };
    full = lastDrawnRef.current.full;
    footprint = lastDrawnRef.current.footprint;
  } else {
    lastDrawnRef.current = view.displayed ? { displayed: view.displayed, baseplate: view.baseplate, boardId, full, footprint } : null;
  }
  // The footprint the viewport spaces the halves by is the drawn case's, as the worker walked it; the store is written
  // only when it changed.
  useEffect(() => {
    publishFootprint(side, footprint);
  }, [side, footprint]);
  // The walls' bottom outer loop the wrist rest is built from; none while the shell on screen has no walls.
  const wallsOutline = coarse?.walls?.outline ?? null;
  useEffect(() => {
    publishWallsOutline(side, wallsOutline);
  }, [side, wallsOutline]);
  // The plate's perimeter and the build's log as the shell on screen built them, for the dev API's reads.
  const perimeter = coarse?.perimeter ?? null;
  const buildLog = coarse?.log ?? null;
  useEffect(() => {
    publishPerimeter(side, perimeter);
    publishBuildLog(side, buildLog);
  }, [side, perimeter, buildLog]);
  return { stamp, ...view, holdsSocketBodies: full };
}
