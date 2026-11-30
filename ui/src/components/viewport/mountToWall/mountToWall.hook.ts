/**
 * mountToWall.hook.ts -- the board's parts on a half's walls in the app: the rule's inputs for a half as the store and
 * the board have them (`usePartMountInputs`, one per instance of the list on the half; both engines' hooks hand the
 * list to their builders), what an engine publishes once it built a half (`publishPartMounts`: the geometry store for
 * the nodes and the gizmo, the reports keyed by the instance's id and the bare walls they were seated on once a half;
 * the collisions bar for a part whose cut cannot be made or does not fit, the app's log for a wall seat refused and the
 * test that refused it; a part's drawn place is its build's own, never held from an earlier build), and the pose a part's node is drawn at
 * (`usePartSeatPose`). The seats' readers outside React are
 * `mountToWall.standing.ts`'s.
 *
 * THE PART DRAG FREEZES THE CASE: while the selection gizmo drags a set that holds a part (`geometryStore.activeDrag`
 * `parts`, `SelectionGizmo.dragSignal.ts`), what the engines build from (the faceplate's sockets, the wall parts' inputs)
 * is held as it stood when the drag began (`useHeldDuringPartDrag`), so neither engine rebuilds; the parts' reports, their
 * poses and their bar lines stay live, so the part moves alone over the case as last built. The drop is the one rebuild.
 *
 * The parts are the store's list (`parts`; the picker adds, swaps and removes instances), on a hand-wired build
 * only (no PCB rendered; a PCB board's MCUs and PCB parts stand on its PCB, `mountToWall.pcbSeat.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import type { WallPartOption } from '@/data/wallParts';
import type { PartBoxMm } from '@/data/peripheralCatalog.part';
import { isBoredPart, partNameOf, partOnHalf, partOptionOf, partsInSeatOrder, standsOnSurface } from '@/data/wallPartKinds';
import { isPcbTierBoard } from '@/data/boardLoader';
import type { LykillBoard, LykillPartEngine } from '@/types/lykillBoard';
import { useKeyboardStore, selectIsPcbRendered } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { useGeometryStore, caseBuildStage } from '@/stores/geometryStore';
import { partHandOf, seatEngineOf, shownSeatEngine } from '@/stores/keyboardStore/keyboardStore.partSeat';
import { setBuildFailures } from '../validation/caseFailures';
import { appendLog } from '@/stores/logStore';
import { seatBoxOf } from './mountToWall.box';
import { proudLine } from './mountToWall.band';
import { failedMountAsset, loadPartMountAsset, mountInputOf, type PartMountAsset } from './mountToWall.asset';
import { hasOneBody, mountPoseOf, PCB_SEAT_ENGINE, sameSeat, seatForHalf, sideHasBody, spannedOnHalf } from './mountToWall.seat';
import { fitOfEngine } from './mountToWall.fit';
import { partFlagOf } from './mountToWall.partFlags';
import {
  NO_FACEPLATE_PARTS, NO_WALL_PART_REPORTS, type FaceplateFrame, type FaceplatePartReport, type MountToWallInput, type MountToWallReport,
  type SeatBoxMm, type WallPartReports, type WallsMesh,
} from './mountToWall.types';
import {
  faceplateReportOf, faceplateSeatedPoseOf, inFaceplate, takesFaceplate, type FaceplateKeys, type FaceplatePart,
} from './mountToWall.faceplate';
import type { SocketCriticalPoints3D } from '../shell/socketSolid';
import { answeredBy, faceplateStanding, oneBodyNow, partSeatsNow, publishFaceplateKeys, standingPose } from './mountToWall.standing';
import { useHeldDuringPartDrag } from '../SelectionGizmo/SelectionGizmo.dragSignal';
import { pcbMcuSeatOf, pcbPartSeatsOf, pcbSeatPoseOf, type PcbPartStance } from './mountToWall.pcbSeat';
import type { PartInstance } from '@/types/keyboardTypes.partSeat';
import { engineSeatsOf } from '@/stores/keyboardStore/keyboardStore.partSeatMap';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import { HALF_ORIGIN, type AnchorMatrix } from './mountToWall.anchor';
import { halfAnchorOf } from '../boardWellPose/boardWellPose.anchor';
import { publishPartBores, useHoleFrames, type HalfHoleFrames } from '../holes/holes.frames';
import { flatFaceplateOf, welledFaceplateOf } from './mountToWall.faceplateSocket';

/** Whether the board is a PCB board (its tier, or its PCB drawn): its MCUs and its PCB parts stand on its PCB at
 * their seats, with no mount, seat or joins, and no other part of the list is built. */
export function useIsPcbMcuBoard(): boolean {
  const isPcbRendered = useKeyboardStore(selectIsPcbRendered);
  const boardId = useBoardStore((s) => s.activeBoardId);
  return isPcbRendered || (!!boardId && isPcbTierBoard(boardId));
}

/** The engine that builds the board shown (`seatEngineOf` over the loaded board): the one whose seats and fit figures a
 * node, a card or a reader outside an engine's own build takes. */
export function useSeatEngine(): LykillPartEngine {
  const board = useBoardStore((s) => s.activeBoard);
  return useKeyboardStore((s) => seatEngineOf(s, board));
}

/** Whether the half carries its parts on mounts: a hand-wired build (not a PCB board). */
function usePartsInPlay(): boolean {
  return !useIsPcbMcuBoard();
}

const NO_INPUTS: MountToWallInput[] = [];

/** The instances of `parts` on `side`'s half of `board` and on a wall (a part set in the faceplate is the plate's,
 * `useFaceplateParts`), in the seat order (`partsInSeatOrder`), each with its option; an instance whose registry lists
 * no such part is left out (the loader refuses such a file). */
function partsOnSide(parts: readonly PartInstance[], board: { topology: { bodies: readonly string[] } } | null, side: 'left' | 'right'): { part: PartInstance; option: WallPartOption }[] {
  // A one-body board is built once: its other slot stands on no body and takes no part.
  if (!sideHasBody(board?.topology.bodies, side)) return [];
  const body = board?.topology.bodies.includes(side) ? side : 'center';
  return partsInSeatOrder(parts).flatMap((part) => {
    const option = partOptionOf(part);
    return option && partOnHalf(part, body) && !inFaceplate(part) ? [{ part, option }] : [];
  });
}

/** A half's parts in the faceplate as resolved: each part, its socket (index for index) and the keys they ride (`null`
 * with none resolved). */
interface FaceplateResolved {
  parts: FaceplatePart[];
  sockets: SocketCriticalPoints3D[];
  frames: FaceplateKeys | null;
}

const NO_FACEPLATE: FaceplateResolved = { parts: [], sockets: [], frames: null };

/**
 * THE HALF'S PARTS SET IN THE FACEPLATE in the app (`mountToWall.faceplate.ts`), on the half's anchor and its key
 * sockets `keys` (`null` while they are not made): each resolved on the store's list and seats, its socket in the plate's
 * frame (`faceplate`: the flat engine's faceplate, the half's own frame at `plateTopZ`; `welled`: a welled half's, on its
 * thumb anchor), published for the part nodes and the gizmo (`faceplatePartsLeft` / `faceplatePartsRight`, and the frames
 * and keys a move's and a stop's reads take, `publishFaceplateKeys`) with each place a part cannot take in the
 * collisions bar. The sockets handed back leave out a part over a key or far from every key
 * (`FaceplatePart.leftOut`, a red line of its own that blocks the export: the plate is built without it) and a bored
 * part (its bore published for the builders instead, `publishPartBores`), and are held through a part drag (see the
 * header), with the half's anchor (`partAnchorNow`), which the half's parts on its walls are read on too
 * (`usePartMountInputs`). None on a PCB board, or on a half `enabled` leaves to another engine; cleared with the half.
 */
export function useFaceplateParts(
  side: 'left' | 'right', keys: readonly SocketCriticalPoints3D[] | null, faceplate: { engine: 'flat'; plateTopZ: number } | { engine: 'welled' }, enabled: boolean,
): { parts: FaceplatePart[]; sockets: SocketCriticalPoints3D[]; anchor: AnchorMatrix } {
  const parts = useKeyboardStore((s) => s.parts);
  const projectSeats = useKeyboardStore((s) => s.partSeatsByBoard);
  const switchType = useKeyboardStore((s) => s.switchType);
  const socketVariant = useKeyboardStore((s) => s.socketVariant);
  const ledOrientation = useKeyboardStore((s) => s.ledOrientation);
  const insertBoreToleranceMm = useKeyboardStore((s) => s.insertBoreToleranceMm);
  // The base as the half's builder last built it, which a standing part stands on (`mountToWall.faceplateBase.ts`): read
  // only under the Hardware stage, where the surface is built; before it the half has none to stand on. The stage ASKED
  // (the pills', `caseBuildStage`), never the one drawn: the drawn stage follows the stamp, the stamp carries the
  // part's bore, and the bore stands where the base puts it, so a gate on the drawn stage fed itself.
  const atHardware = useGeometryStore(caseBuildStage) === 'hardware';
  const builtBase = useHoleFrames((s) => s[side].base);
  const base = atHardware ? builtBase : null;
  const board = useBoardStore((s) => s.activeBoard);
  const boardId = useBoardStore((s) => s.activeBoardId);
  // A one-body board's other slot stands on no body (`sideHasBody`): the faceplate parts are placed once, in the slot of its one body.
  const inPlay = usePartsInPlay() && enabled && sideHasBody(board?.topology.bodies, side);
  const engine = faceplate.engine;
  const plateTopZ = faceplate.engine === 'flat' ? faceplate.plateTopZ : null;
  // The half's anchor (`partAnchorNow`), read again whenever the half's keys are posed again (a hand, a tent, a slider:
  // whatever moves the anchor poses the keys again), the same array while it stands where it stood.
  const anchor = useMemo(
    () => (keys && board && board.id === boardId ? partAnchorNow(useKeyboardStore.getState(), board, side, engine) : HALF_ORIGIN),
    [keys, board, boardId, side, engine],
  );
  const resolved = useMemo((): FaceplateResolved => {
    if (!inPlay || !keys || !board || board.id !== boardId || !parts.some(inFaceplate)) return NO_FACEPLATE;
    const half = {
      parts, hand: partHandOf(board.topology.bodies, side), oneBody: hasOneBody(board.topology.bodies), keys, seatsOf: (id: string) => partSeatsNow(id, board, projectSeats, engine),
      insertBoreToleranceMm,
      base,
    };
    // The board the keys' plate boxes are read for, as the plate reads its sockets.
    const sockets = { switchType, socketVariant, side, ledOrientation: ledOrientation || 'auto_hand' };
    return plateTopZ === null ? welledFaceplateOf(half, sockets, anchor) : flatFaceplateOf(half, plateTopZ, sockets);
  }, [inPlay, keys, board, boardId, parts, projectSeats, side, plateTopZ, switchType, socketVariant, ledOrientation, engine, insertBoreToleranceMm, base, anchor]);
  // Published by the engine that builds the half alone; cleared when it stops (a board switch, the half leaving it).
  useEffect(() => {
    if (!inPlay) return undefined;
    const key = side === 'right' ? 'faceplatePartsRight' : 'faceplatePartsLeft';
    const next = resolved.parts.length ? Object.fromEntries(resolved.parts.map((fp) => [fp.part.id, faceplateReportOf(fp)])) : NO_FACEPLATE_PARTS;
    if (JSON.stringify(useGeometryStore.getState()[key]) !== JSON.stringify(next)) useGeometryStore.setState({ [key]: next });
    publishFaceplateKeys(side, resolved.frames);
    // A bored part's bore, one more hole of its surface for the builders (`holes.frames.ts` `useBoreHoles`).
    publishPartBores(side, resolved.parts.flatMap((fp) => fp.bore ?? []));
    // A part left out of the plate (over a key, riding a key the half lacks): a red line, its body lit; any other place
    // it cannot take is built into the plate all the same and is an amber line at every build stage (the plate's, not
    // the Hardware stage's).
    // A standing part's line (no base under it, a base too thin for its bore) is about the part, which is built into
    // nothing, so its line says what to do in its own words.
    setBuildFailures(side, 'faceplateParts', resolved.parts.flatMap((fp) => (fp.failure
      ? [{
          kind: fp.leftOut ? 'part_failed' as const : 'faceplate_misfit' as const, message: fp.failure, keyIds: fp.failureBodies,
          ...(standsOnSurface(fp.part) ? { partId: fp.part.id, recommendation: 'The part is drawn where it stands and is built into nothing; the line says what it lacks. It does not stop an export.' } : {}),
        }]
      : [])));
    return () => {
      useGeometryStore.setState({ [key]: NO_FACEPLATE_PARTS });
      publishFaceplateKeys(side, null);
      publishPartBores(side, []);
      setBuildFailures(side, 'faceplateParts', []);
    };
  }, [resolved, side, inPlay]);
  const built = useMemo(() => ({ parts: resolved.parts, sockets: resolved.sockets, anchor }), [resolved, anchor]);
  return useHeldDuringPartDrag(built);
}

/** The anchor each half last read (`partAnchorNow`), so an anchor that stands where it stood is the same array. */
const anchorsRead: Record<'left' | 'right', AnchorMatrix> = { left: HALF_ORIGIN, right: HALF_ORIGIN };

/**
 * THE HALF'S ANCHOR its parts are read on (`mountToWall.anchor.ts`) for the engine `engine` that builds `side`'s half of
 * `board` in `state`: the thumb's anchor as drawn on the welled engine (`halfAnchorOf`; the half's own frame where the
 * well refuses the board), the half's own frame on the flat one. The array the half last read where it stands the same.
 */
export function partAnchorNow(state: KeyboardState, board: LykillBoard, side: 'left' | 'right', engine: LykillPartEngine): AnchorMatrix {
  const next = engine === 'welled' ? halfAnchorOf(state, board, side).drawn : HALF_ORIGIN;
  const last = anchorsRead[side];
  if (next.length === last.length && next.every((v, i) => v === last[i])) return last;
  anchorsRead[side] = next;
  return next;
}

/**
 * The rule's inputs for `side`'s half: one per instance of the list on the half, in the seat order, each with its
 * mount once loaded, its seat (the project's over the file's record of its id for `engine`, as the half reads it,
 * `seatForHalf`; `null`: none, the half lands the part itself, on its own, and never from the other half's or the other
 * engine's seat), its fit figures (the half's for `engine`, `fitOfEngine`), the bar's name for it (`partNameOf`) and
 * the half's `anchor` its place along a welled wall is measured from (`useFaceplateParts`' anchor; the flat engine
 * hands the half's own frame, `HALF_ORIGIN`). Empty when the half carries no part (`enabled` false: not this engine's half);
 * a part whose mount is still loading is left out (the half builds without it, then again with it). A part with no
 * seat box (`seatBoxOf`: no mount, and its file lacks its outline's figures) has no input: the bar names it. Held
 * through a part drag (see the header).
 */
export function usePartMountInputs(side: 'left' | 'right', enabled: boolean, engine: LykillPartEngine, anchor: AnchorMatrix): MountToWallInput[] {
  const parts = useKeyboardStore((s) => s.parts);
  const boardId = useBoardStore((s) => s.activeBoardId);
  const projectSeats = useKeyboardStore((s) => s.partSeatsByBoard);
  const board = useBoardStore((s) => s.activeBoard);
  const inPlay = usePartsInPlay();
  const live = enabled && inPlay;
  const options = useMemo(() => partsOnSide(parts, board, side), [parts, board, side]);
  // Each mount as loaded, by its GLB's path (a failed load is an asset with its reason).
  const [loaded, setLoaded] = useState<Readonly<Record<string, PartMountAsset>>>({});
  useEffect(() => {
    if (!live) return undefined;
    let alive = true;
    for (const { option } of options) {
      const spec = option.mount;
      if (!spec || loaded[spec.glbPath]) continue;
      loadPartMountAsset(spec)
        .catch((err: unknown) => failedMountAsset(`its mount could not be read (${err instanceof Error ? err.message : String(err)})`))
        .then((asset) => { if (alive) setLoaded((now) => (now[spec.glbPath] ? now : { ...now, [spec.glbPath]: asset })); });
    }
    return () => { alive = false; };
  }, [live, options, loaded]);
  const built = useMemo(() => {
    if (!live || !board || board.id !== boardId) return { inputs: NO_INPUTS, unseated: [] };
    const hand = partHandOf(board.topology.bodies, side);
    const oneBody = hasOneBody(board.topology.bodies);
    const onHalf = options.map((o) => o.part);
    const unseated: { id: string; message: string }[] = [];
    const inputs = options.flatMap(({ part, option }) => {
      const asset = option.mount ? loaded[option.mount.glbPath] ?? null : null;
      if (option.mount && !asset) return [];
      const seats = partSeatsNow(part.id, board, projectSeats, engine);
      const named = { id: part.id, kind: part.kind, partName: partNameOf(part, onHalf), fit: fitOfEngine(part.fit, hand, engine) };
      const spanned = spannedOnHalf(part.halves, seats, hand, oneBody);
      const input = mountInputOf(named, option, asset, seatForHalf(seats, hand, oneBody), hand, partFlagOf(part.cut, hand), spanned, anchor);
      if ('missing' in input) unseated.push({ id: part.id, message: `${named.partName}: not seated: its box cannot be made: ${input.missing}` });
      return 'missing' in input ? [] : [input];
    });
    return { inputs: inputs.length ? inputs : NO_INPUTS, unseated };
  }, [live, options, board, boardId, loaded, projectSeats, side, engine, anchor]);
  // Named by the engine that builds the half; cleared when it stops.
  useEffect(() => {
    if (!live) return undefined;
    setBuildFailures(side, 'partSeats', built.unseated.map(({ id, message }) => ({ kind: 'part_unmounted' as const, message, keyIds: [], partId: id })));
    return () => setBuildFailures(side, 'partSeats', []);
  }, [built, side, live]);
  return useHeldDuringPartDrag(built.inputs);
}

/** The inputs as one string, for an engine's stamp and stage keys (`none` with no part). */
export const partMountsKey = (inputs: readonly MountToWallInput[] | null | undefined): string =>
  (inputs && inputs.length ? inputs.map((i) => i.key).join('||') : 'none');

/** The report's fields the nodes and the bar read (its log left out), for the publish's compare. */
const reportKey = (r: MountToWallReport): string =>
  JSON.stringify([r.id, r.kind, r.partName, r.label, r.seat, r.asked, r.landed, r.region, r.datumZ, r.seatFloorZ, r.canCut, r.sleeve, r.failure, r.misfit, r.proud]);

const reportsKey = (rs: WallPartReports): string => Object.keys(rs).sort().map((id) => reportKey(rs[id])).join('|') || 'none';

/** `report` with the sleeve `prior` held where the frame is INCOMPLETE: the live check said the part can be cut (`canCut`)
 * but the sleeve stage is not built in this frame (`sleeve` null), and `prior` answered the same seat with a sleeve. A
 * frame that built its sleeve, and one whose check says no cut can be made, stand as they are. An incomplete frame never
 * clears a stop the complete build restores. */
function withHeldSleeve(report: MountToWallReport, prior: MountToWallReport | undefined): MountToWallReport {
  if (report.sleeve || !report.canCut || !prior?.sleeve || !prior.asked || !report.asked || !sameSeat(prior.asked, report.asked)) return report;
  return { ...report, sleeve: prior.sleeve };
}

/** The refusal last written to the log for each half's part (`side:id`), so a refusal is logged once, and again only
 * when it changes. */
const refusalsLogged = new Map<string, string>();

/** Each report's wall seat refusal (`MountToWallReport.seatRefusal`) into the app's log, naming the part and the half,
 * once per refusal. */
function logSeatRefusals(side: 'left' | 'right', reports: readonly MountToWallReport[]): void {
  for (const r of reports) {
    const key = `${side}:${r.id}`;
    if (!r.seatRefusal) { refusalsLogged.delete(key); continue; }
    if (refusalsLogged.get(key) === r.seatRefusal) continue;
    refusalsLogged.set(key, r.seatRefusal);
    appendLog({ level: 'note', source: 'engine', message: `mount: ${r.partName} (${r.id}) on the ${side}: its wall seat refused: ${r.seatRefusal}` });
  }
}

/** The board each half's reports were last published for (`publishPartMounts`). */
const reportsBoard: Record<'left' | 'right', string | null> = { left: null, right: null };

/** An engine's reports of `side`'s parts and the bare walls they were seated on (`walls`) into the geometry store, and
 * the reports into the collisions bar (`null` or empty: the half has none) and a wall seat's refusal into the app's log
 * (`logSeatRefusals`). An incomplete frame keeps the sleeve the same asked seat had (`withHeldSleeve`), until a complete
 * frame comes in: a part's drawn place is its build's own, never an earlier build's. */
export function publishPartMounts(side: 'left' | 'right', reports: readonly MountToWallReport[] | null, walls: WallsMesh | null): void {
  const key = side === 'right' ? 'wallMountsRight' : 'wallMountsLeft';
  const wallsKey = side === 'right' ? 'partWallsRight' : 'partWallsLeft';
  // A sleeve held for a part is the board's it was built on: another board's part of the same id holds nothing of it.
  const boardId = useBoardStore.getState().activeBoardId;
  const prior = reportsBoard[side] === boardId ? useGeometryStore.getState()[key] : NO_WALL_PART_REPORTS;
  reportsBoard[side] = boardId;
  const next: WallPartReports = reports && reports.length
    ? Object.fromEntries(reports.map((r) => [r.id, withHeldSleeve(r, prior[r.id])]))
    : NO_WALL_PART_REPORTS;
  if (reportsKey(useGeometryStore.getState()[key]) !== reportsKey(next)) useGeometryStore.setState({ [key]: next });
  if (useGeometryStore.getState()[wallsKey] !== walls) useGeometryStore.setState({ [wallsKey]: walls });
  logSeatRefusals(side, reports ?? []);
  // A part not set in, a part that does not fit (a section that meets no wall, a part taller than its cavity) and a part
  // the wall is too low for (it stands proud, with the figures) each show.
  setBuildFailures(side, 'partMounts', (reports ?? []).flatMap((report) => [
    ...(report.failure ? [{ kind: 'part_unmounted' as const, message: report.failure, keyIds: [], partId: report.id }] : []),
    ...(report.misfit ? [{ kind: 'part_misfit' as const, message: report.misfit, keyIds: [], partId: report.id }] : []),
    ...(report.proud ? [{ kind: 'part_proud' as const, message: proudLine(`${report.partName} on the ${oneBodyNow() ? 'board' : side}`, report.proud), keyIds: [], partId: report.id }] : []),
  ]));
}

/** Where a node draws a half's part: the instance, the mount's pose in the half's frame, its box and the option. A PCB
 * part (`pcb`): its PCB frame's pose on its seat (`pcbSeatPoseOf`), its box in that frame about its frame's origin (the
 * seat point), how it stands and its model into that frame. */
export interface PartSeatPose {
  part: PartInstance;
  option: WallPartOption;
  box: SeatBoxMm;
  pose: THREE.Matrix4;
  /** How far in along its axis the part is drawn from `pose`, mm: its sleeve's stop, taken only from the build that
   * answered the seat the pose stands on (`answeredBy`), else 0; 0 for a PCB part and a part in the faceplate. THE ONE
   * SOURCE of the drawn stop: the node, the gizmo's pivot and Fit to Mount read it here. */
  stopMm: number;
  /** A part on a PCB board's PCB (a PCB part or an MCU): how it stands and its model into the frame `pose` places. */
  pcb?: { stance: PcbPartStance; toPcb: THREE.Matrix4 };
  /** A part set in the faceplate: the frame it is read in, the half's anchor's (its pose is its seated frame in it,
   * `faceplateSeatedPoseOf`). */
  faceplate?: { frame: FaceplateFrame };
}

/**
 * THE POSE A PART IS DRAWN AT (the node's, the gizmo's pivot's and Fit to Mount's, one answer): the seat's pose moved in
 * along the mount's axis (its seated +z) to its sleeve's stop (`PartSeatPose.stopMm`, guarded by the seat the build
 * answered); a PCB part's on its PCB and a part in the faceplate on its plane as they stand. `null` before the part has
 * a pose.
 */
export function drawnPartPose(seated: PartSeatPose | null): THREE.Matrix4 | null {
  if (!seated) return null;
  if (seated.pcb || seated.faceplate || seated.stopMm === 0) return seated.pose;
  return seated.pose.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, seated.stopMm));
}

/** The box of an MCU whose folder gives no board box: no size, so the part is drawn at its pose and can be moved. */
const NO_BOARD_BOX: PartBoxMm = Object.freeze({ min: [0, 0, 0], max: [0, 0, 0] }) as PartBoxMm;

/** What a part's pose is read from: the stores' slices, as the hook and the plain reader both gather them. */
interface PartSeatPoseInputs {
  built: MountToWallReport | null;
  walls: WallsMesh | null;
  inPlate: FaceplatePartReport | null;
  parts: readonly PartInstance[];
  part: PartInstance | null;
  projectSeats: ReturnType<typeof useKeyboardStore.getState>['partSeatsByBoard'];
  engine: LykillPartEngine;
  switchType: ReturnType<typeof useKeyboardStore.getState>['switchType'];
  board: LykillBoard | null;
  pcbBoard: boolean;
  side: 'left' | 'right';
  /** The half's surfaces as last built, for a bored part (on the plate, `boredSeatOnPlate`; a standing part on the base,
   * `standingSeatOnBase`); `null` for any other. */
  frames: HalfHoleFrames | null;
}

/** The pose of the part `inputs` name (see `usePartSeatPose`). */
function partSeatPoseOf({ built, walls, inPlate, parts, part, projectSeats, engine, switchType, board, pcbBoard, side, frames }: PartSeatPoseInputs): PartSeatPose | null {
  if (pcbBoard) {
    if (!part || !board) return null;
    const project = engineSeatsOf(projectSeats, board.id, PCB_SEAT_ENGINE);
    if (part.kind === 'mcu') {
      // The MCU on its PCB: its board's frame is its model's, so the pose alone sets it.
      const mcu = pcbMcuSeatOf(board, side, part, project, switchType);
      if (!mcu) return null;
      // Its bare outline, as a PCB part's. An MCU whose folder gives no board box is drawn at its pose with a box of no
      // size, so it can still be moved; the bar names it, with the folder's own words (`mcuCutOf`: "its box cannot be
      // made", `part_misfit` from the Hardware stage, where a part is dragged).
      const box = mcu.outline ?? NO_BOARD_BOX;
      return {
        part, option: mcu.option, box: { ...box, pointMm: [0, 0, 0] }, pose: mcu.pose, stopMm: 0,
        pcb: { stance: mcu.stance, toPcb: new THREE.Matrix4() },
      };
    }
    const pcb = pcbPartSeatsOf(board, side, parts, project, switchType).find((p) => p.part.id === part.id);
    if (!pcb || 'failure' in pcb.made) return null;
    const { outline } = pcb.made.box;
    const box: SeatBoxMm = { min: outline.min, max: outline.max, pointMm: [0, 0, 0] };
    return { part, option: pcb.option, box, pose: pcbSeatPoseOf(pcb.seat, pcb.stance), stopMm: 0, pcb: { stance: pcb.stance, toPcb: pcb.made.toPcb } };
  }
  const option = part ? partOptionOf(part) : null;
  if (part && option && inFaceplate(part)) {
    // In the faceplate: the store's seat on the half's anchor (its landing, as its engine answered), so the pose follows
    // the seat in the render that writes it; a bored part on the plate as built, a standing part on the base.
    if (!inPlate || !board || !takesFaceplate(option)) return null;
    const asked = seatForHalf(partSeatsNow(part.id, board, projectSeats, engine), partHandOf(board.topology.bodies, side), hasOneBody(board.topology.bodies));
    const laid = isBoredPart(part) && frames ? { frames, stands: standsOnSurface(part) } : null;
    const { seat, frame } = faceplateStanding(asked, inPlate, laid);
    return { part, option, box: seatBoxOf(option), pose: faceplateSeatedPoseOf(option, seat, frame), stopMm: 0, faceplate: { frame } };
  }
  if (!built || !part || !option || !board) return null;
  const hand = partHandOf(board.topology.bodies, side);
  if (!sideHasBody(board.topology.bodies, side) || !partOnHalf(part, hand)) return null;
  const box = seatBoxOf(option);
  if ('missing' in box) return null;
  const asked = seatForHalf(partSeatsNow(part.id, board, projectSeats, engine), hand, hasOneBody(board.topology.bodies));
  const seat = standingPose(asked, built, walls, box, hand, option.mount?.wallFace ?? null);
  if (!seat) return null;
  // The stop is the sleeve of the build that answered the seat asked, as `partStopNow` reads it.
  return { part, option, box, pose: mountPoseOf(seat, box, built.datumZ), stopMm: answeredBy(asked, built) ? built.sleeve?.stopMm ?? 0 : 0 };
}

/**
 * The pose of `side`'s part `id` (an instance of the list), over the floor datum its engine built on (`standingPose`).
 * `null` until an engine built it on the half, and with no such instance on the half. On a PCB board, a PCB part's at its
 * seat (`pcbPartSeatsOf`) and an MCU's where it stands (`pcbMcuSeatOf`), nothing where its box cannot be made; any other
 * part has none there.
 */
export function usePartSeatPose(id: string | null, side: 'left' | 'right'): PartSeatPose | null {
  const built = useGeometryStore((s) => (id ? (side === 'right' ? s.wallMountsRight : s.wallMountsLeft)[id] ?? null : null));
  const walls = useGeometryStore((s) => (side === 'right' ? s.partWallsRight : s.partWallsLeft));
  const inPlate = useGeometryStore((s) => (id ? (side === 'right' ? s.faceplatePartsRight : s.faceplatePartsLeft)[id] ?? null : null));
  const parts = useKeyboardStore((s) => s.parts);
  const part = useKeyboardStore((s) => (id ? s.parts.find((p) => p.id === id) ?? null : null));
  const projectSeats = useKeyboardStore((s) => s.partSeatsByBoard);
  const engine = useSeatEngine();
  const switchType = useKeyboardStore((s) => s.switchType);
  const board = useBoardStore((s) => s.activeBoard);
  const pcbBoard = useIsPcbMcuBoard();
  const bored = !!part && isBoredPart(part);
  const frames = useHoleFrames((s) => (bored ? s[side] : null));
  return useMemo(
    () => partSeatPoseOf({ built, walls, inPlate, parts, part, projectSeats, engine, switchType, board, pcbBoard, side, frames }),
    [built, walls, inPlate, parts, part, projectSeats, engine, switchType, board, pcbBoard, side, frames],
  );
}

/** The same pose as `usePartSeatPose`, read outside React from the stores as they stand now. */
export function partSeatPoseNow(id: string, side: 'left' | 'right'): PartSeatPose | null {
  const k = useKeyboardStore.getState();
  const g = useGeometryStore.getState();
  const { activeBoard, activeBoardId } = useBoardStore.getState();
  const part = k.parts.find((p) => p.id === id) ?? null;
  return partSeatPoseOf({
    built: (side === 'right' ? g.wallMountsRight : g.wallMountsLeft)[id] ?? null,
    walls: side === 'right' ? g.partWallsRight : g.partWallsLeft,
    inPlate: (side === 'right' ? g.faceplatePartsRight : g.faceplatePartsLeft)[id] ?? null,
    parts: k.parts,
    part,
    projectSeats: k.partSeatsByBoard,
    engine: shownSeatEngine(k),
    switchType: k.switchType,
    board: activeBoard,
    pcbBoard: selectIsPcbRendered(k) || (!!activeBoardId && isPcbTierBoard(activeBoardId)),
    side,
    frames: part && isBoredPart(part) ? useHoleFrames.getState()[side] : null,
  });
}
