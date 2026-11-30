/**
 * plateCheck.mount.ts -- `plate:check --mcu <type> --trrs <type> --switch <type>`: the board's parts a half's walls are
 * built with, as the app hands them (`usePartMountInputs`): the store's list, the named parts in place of each kind
 * named on the command line (each flag repeatable: each adds an instance), each part's option, its mount's GLB read off disk
 * (`mountAssetFromBytes`), the board file's seat of its id for the half. A part named on the command line is a new
 * instance with no seat, so it lands at its kind's landing point (`mountToWall.wallSeat/`), each half landing it on its
 * own. And the half's line per part.
 *
 * THE CASE THAT PRINTS: the walls of both engines carry their parts' sleeves and arms as built live (a part's line
 * names the roots its arms were built from), a welled half's real solid fuses its bosses on them (`realSolidOf`), and
 * its printed solid is that with the bodies unioned in last (`plateCheckWelledPrinted`, `real.printed`); a flat half's
 * walls are printed as the export prints them (`plateCheckFlatPrints`: the sidewalls and the bosses joined, then every
 * part's body set in, `withPartBodies`, `mountToWall.setIn.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { AskedHole } from './plateCheck.holes';
import type { Manifold, ManifoldToplevel, Mat4 } from 'manifold-3d';
import { Matrix4, Vector3, type BufferGeometry } from 'three';
import type { LykillBoard, LykillPartEngine, LykillPartPlanSeat } from '@/types/lykillBoard';
import { WALL_PART_KINDS, WALL_PART_KIND_SPECS, isPcbPartOption, partNameOf, partOnHalf, partOptionOf, partsInSeatOrder } from '@/data/wallPartKinds';
import type { PartComponents, PartInstance, PartMount, WallPartKind } from '@/types/keyboardTypes.partSeat';
import { mountAssetFromBytes, mountInputOf } from '@/components/viewport/mountToWall/mountToWall.asset';
import type { AnchorMatrix } from '@/components/viewport/mountToWall/mountToWall.anchor';
import { bufferGeometryToManifold } from '@/components/viewport/manifold/manifoldBufferGeometry';
import { checkTopology } from '@/components/viewport/shell/shellChecks';
import { setInPartsOf, withPartBodies, type SetInPart } from '@/components/viewport/mountToWall/mountToWall.setIn';
import type { SculptedRealSolid } from '@/components/viewport/sculpted/sculptedShell';
import { hasOneBody, mergedPartSeats, mountPoseOf, seatForHalf, spannedOnHalf, buildFramePoseOf } from '@/components/viewport/mountToWall/mountToWall.seat';
import type { MountToWallInput, MountToWallReport, WallsMesh } from '@/components/viewport/mountToWall/mountToWall.types';
import { publishPartMounts } from '@/components/viewport/mountToWall/mountToWall.hook';
import { declaredClearanceOf } from '@/components/viewport/mountToWall/mountToWall.box';
import { fitOfEngine, fitsWith, fitWithClearance } from '@/components/viewport/mountToWall/mountToWall.fit';
import { partFlagOf } from '@/components/viewport/mountToWall/mountToWall.partFlags';
import { autoAttachPart } from '@/components/studio/edit/EditPartInfo.attach';
import { useBoardStore } from '@/stores/boardStore';
import { fileSeatOf, partHandOf, shownSeatEngine } from '@/stores/keyboardStore/keyboardStore.partSeat';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useGeometryStore } from '@/stores/geometryStore';
import type { NudgeFrame } from '@/types/keyboardTypes.selectionSet';
import { currentPartSeat } from '@/components/viewport/mountToWall/mountToWall.standing';
import { missingExportParts, missingPartNames } from '@/components/studio/production/production.exportBlock';
import {
  faceplateReportOf, inFaceplate, type FaceplateKeys, type FaceplatePart,
} from '@/components/viewport/mountToWall/mountToWall.faceplate';
import { publishFaceplateKeys } from '@/components/viewport/mountToWall/mountToWall.standing';
import { publishShownKeyPoses, shownSelectionGroupPoses, shownSelectionKeyFrames } from '@/components/viewport/SelectionGizmo/SelectionGizmo.shownKeys';
import { keyMoveLine, type KeyMove } from './plateCheck.ergonomic';
import { publishStopLines, readStopLines } from '@/components/viewport/SelectionGizmo/SelectionGizmo.stopLines';
import type { HalfTransform } from '@/components/viewport/assemblyViewerTransforms';
import type { KeyNode } from '@/types/keyboardTypes';
import { readGlbBounds, type SocketCriticalPoints3D } from '@/components/viewport/shell/socketSolid';
import type { KeyKeepOutBox } from '@/components/viewport/shell/shellKeepOut';
import {
  keyKeepOutBoxOf, keySocketShapeOf, parseKeySocketBodies, type KeyModel, type KeySocketGlb,
} from '@/components/viewport/CaseMeshRenderer/useEnclosureGeometries/useEnclosureGeometries.keySockets';
import { engineSeatsOf } from '@/stores/keyboardStore/keyboardStore.partSeatMap';
import type { LykillBoxClearance, LykillPartFit } from '@/types/lykillBoard.partSeat';
import { faceplateSocketModelOf, flatFaceplateOf } from '@/components/viewport/mountToWall/mountToWall.faceplateSocket';

/** The parts the check was told to build with: each `--mcu`, `--trrs` and `--switch` an instance (`none`: no part of
 * that kind; `null`: the store's, as the app has it), and `--encoder`. */
export interface PlateCheckParts {
  mcu: string[] | null;
  trrs: string[] | null;
  powerSwitch: string[] | null;
  encoder: string | null;
  /** `--part <type>`: each a part of any other kind (the joystick, a rotary part), the kind that lists it. */
  part?: string[] | null;
  /** `--hole`: the Cutter's holes asked (`plateCheck.holes.ts`). */
  holes?: AskedHole[];
  /** `--cut-through`: each MCU named is set to cut the faceplate through all on a PCB's top face. */
  cutThrough?: boolean;
  /** `--faceplate`: each part named is set in the faceplate (its Body choice), not on a wall. */
  faceplate?: boolean;
  /** `--seat`: the MCU named is seated at this pose in place of its landing point. */
  seat?: LykillPartPlanSeat | null;
  /** `--auto-attach <id>`: the part `id` auto attached from where it stands, as the part card's button does. */
  autoAttach?: string | null;
  /** `--wall-edit`: a dot of the plate's outline dragged, in place of the unedited outline. */
  wallEdit?: WallEdit | null;
  /** `--wall-bottom-edit`: a dot of the walls' bottom loop dragged, on top of the plate's outline. */
  wallBottomEdit?: WallEdit | null;
  /** `--mount <id>:<top|bottom>[:<up|down>]`: the part `id` of the list on the PCB's top face or its underside, and its
   * face, as the picker's Mount and Face toggles set them (no face: the part's own). */
  mounts?: { id: string; mount: PartMount; components?: PartComponents }[];
  /** `--fit <partId>:<face>=<mm>`: the part `id`'s clearance on `face` set to `mm`, as the Part Fit card's slider writes it. */
  fits?: AskedFit[];
}

/** One clearance face of the part `id` set to `mm` (`--fit`). */
export interface AskedFit {
  id: string;
  face: keyof LykillBoxClearance;
  mm: number;
}

/** One dot of a half's plate outline, or of its wall bottom loop, dragged as the Walls tab does: the dot nearest (`x`, `y`), `offsetMm` out along the
 * wall's normal and `tangentMm` along it. */
export interface WallEdit {
  x: number;
  y: number;
  offsetMm: number;
  tangentMm: number;
}

/** The store's list with the named parts in place of each kind the command line names: each a new instance on both
 * halves, face up, its cut on, with no seat, on the footprint a `@<footprint>` suffix names (`none` names no part); each part `--mount` names on the face it names. */
export function plateCheckPartList(parts: readonly PartInstance[], named: PlateCheckParts, engine: LykillPartEngine): PartInstance[] {
  // The command line names the three kinds it has flags for, and any other kind by `--part`; a kind it names none of is
  // the store's.
  // `<type>@<footprint>`: the part on that footprint of the board's njosn, as the picker sets it with the zone selected.
  const typeOf = (arg: string): string => arg.split('@')[0];
  const footprintOf = (arg: string): { footprint: string } | Record<string, never> => {
    const footprint = arg.split('@')[1];
    return footprint ? { footprint } : {};
  };
  const listedBy = (arg: string): WallPartKind | undefined => WALL_PART_KINDS.find((k) => WALL_PART_KIND_SPECS[k].optionOf(typeOf(arg)));
  const unknown = (named.part ?? []).find((type) => !listedBy(type));
  if (unknown !== undefined) throw new Error(`--part ${unknown}: no part kind lists it`);
  const namedOf = (kind: WallPartKind): string[] | null => {
    if (kind === 'mcu' || kind === 'trrs' || kind === 'powerSwitch') return named[kind];
    const own = (named.part ?? []).filter((type) => listedBy(type) === kind);
    return own.length > 0 ? own : null;
  };
  const mounted = (p: PartInstance): PartInstance => {
    const asked = named.mounts?.find((m) => m.id === p.id);
    return asked ? { ...p, mount: asked.mount, components: asked.components ?? p.components } : p;
  };
  // `--fit`: the Part fit card's write on the instance's fit (`fitWithClearance` over the declared clearance).
  const fitted = (p: PartInstance): PartInstance => {
    const asked = (named.fits ?? []).filter((f) => f.id === p.id);
    const option = partOptionOf(p);
    if (asked.length === 0 || !option) return p;
    const declared = declaredClearanceOf(option, isPcbPartOption(p.kind, option));
    if ('missing' in declared) throw new Error(`--fit ${p.id}: its box cannot be made: ${declared.missing}`);
    const fit = fitsWith(p.fit, engine, 'both', asked.reduce<LykillPartFit | undefined>((held, f) => fitWithClearance(held, f.face, f.mm, declared.clearance[f.face]), fitOfEngine(p.fit, 'both', engine)));
    const next = { ...p };
    delete next.fit;
    return fit ? { ...next, fit } : next;
  };
  // A type the flag's kind does not list is the kind's that does (a PCB add-on TRRS jack for `--trrs`).
  const kindOf = (kind: WallPartKind, type: string): WallPartKind =>
    (WALL_PART_KIND_SPECS[kind].optionOf(type) ? kind : listedBy(type) ?? kind);
  const list = WALL_PART_KINDS.flatMap((kind): PartInstance[] => {
    const types = namedOf(kind);
    if (types === null) return parts.filter((p) => p.kind === kind);
    return types.filter((type) => type !== 'none').map((arg, i): PartInstance => ({
      id: `check_${kind}_${i + 1}`, kind: kindOf(kind, typeOf(arg)), type: typeOf(arg), halves: 'both', mount: 'top', components: 'up', cut: true,
      ...footprintOf(arg),
      ...(named.cutThrough && kind === 'mcu' ? { cutThrough: true as const } : {}),
      ...(named.faceplate ? { faceplate: true as const } : {}),
    }));
  }).map(mounted).map(fitted);
  const lost = (named.fits ?? []).find((f) => !list.some((p) => p.id === f.id));
  if (lost) throw new Error(`--fit ${lost.id}: no part of that id on the list (${list.map((p) => p.id).join(', ') || 'empty'})`);
  return list;
}

/** `--nudge <id>:<x>,<y>,<z>[:<frame>]`: the part `id` moved by the nudge card's shift, `shift` mm in `frame`. */
export interface PartNudge {
  id: string;
  shift: [number, number, number];
  frame: NudgeFrame;
}

/** `--nudge`'s argument as a `PartNudge` (the frame `part`, the card's default, where none is named). */
export function partNudgeOf(arg: string): PartNudge {
  const [id, xyz, frame = 'part'] = arg.split(':');
  const shift = (xyz ?? '').split(',').map(Number);
  if (!id || shift.length !== 3 || !shift.every(Number.isFinite) || !['part', 'board', 'world'].includes(frame)) {
    throw new Error(`--nudge takes <id>:<x>,<y>,<z>[:part|board|world]; got ${arg}`);
  }
  return { id, shift: [shift[0], shift[1], shift[2]], frame: frame as NudgeFrame };
}

/** The project's seat of the part `id` on `boardId` as the store holds it, as a line. */
const storedSeatOf = (boardId: string, id: string): string => {
  const k = useKeyboardStore.getState();
  return JSON.stringify(engineSeatsOf(k.partSeatsByBoard, boardId, shownSeatEngine(k))?.[id] ?? null);
};

/**
 * `--nudge`, as the app does it: `built` (the half's parts as its walls built them) published as its engine publishes
 * them, the part selected and moved by the store's DOF shift (`translateSelection`, the nudge card's call). The line
 * names the seat the store then holds.
 */
export function nudgedPartLine(boardId: string, side: 'left' | 'right', built: readonly MountToWallReport[], nudge: PartNudge): string {
  publishedOf(side, built);
  const k = useKeyboardStore.getState();
  k.selectPart({ id: nudge.id, side });
  k.translateSelection(nudge.shift, { frame: nudge.frame, frames: () => [] });
  return `nudge: ${nudge.id} shifted (${nudge.shift.join(', ')}) mm in ${nudge.frame}: the stored seat ${storedSeatOf(boardId, nudge.id)}`;
}

/** After `--nudge`'s rebuild: `built` published again, and the seat the store holds and the pose the part stands at. */
export function nudgeSettledLine(boardId: string, side: 'left' | 'right', built: readonly MountToWallReport[], nudge: PartNudge): string {
  publishedOf(side, built);
  const pose = currentPartSeat(useKeyboardStore.getState(), { id: nudge.id, side });
  const at = pose ? `(${pose.x.toFixed(2)}, ${pose.y.toFixed(2)}), ${pose.z.toFixed(2)} mm, yaw ${pose.yawDeg.toFixed(1)}` : 'none';
  return `nudge: after the rebuild, the stored seat ${storedSeatOf(boardId, nudge.id)}; the part stands at ${at}`;
}

/** `--turn <id>:<pitch>,<roll>,<yaw>[:<frame>]`: the part `id` turned by the nudge card's turn, degrees in `frame`. */
export interface PartTurn {
  id: string;
  turnDeg: [number, number, number];
  frame: NudgeFrame;
}

/** `--turn`'s argument as a `PartTurn` (the frame `part`, the card's default, where none is named). */
export function partTurnOf(arg: string): PartTurn {
  const [id, deg, frame = 'part'] = arg.split(':');
  const turn = (deg ?? '').split(',').map(Number);
  if (!id || turn.length !== 3 || !turn.every(Number.isFinite) || !['part', 'board', 'world'].includes(frame)) {
    throw new Error(`--turn takes <id>:<pitch>,<roll>,<yaw>[:part|board|world]; got ${arg}`);
  }
  return { id, turnDeg: [turn[0], turn[1], turn[2]], frame: frame as NudgeFrame };
}

/** The check's list of parts (`parts`) the store's, `faceplate` (the half's parts in the faceplate as resolved) published
 * as its engine publishes them, and the part `id` selected: the store, ready for the nudge card's call. */
function faceplatePartSelected(side: 'left' | 'right', parts: readonly PartInstance[], faceplate: readonly FaceplatePart[], id: string): ReturnType<typeof useKeyboardStore.getState> {
  useKeyboardStore.setState({ parts: [...parts] });
  useGeometryStore.setState({ [side === 'right' ? 'faceplatePartsRight' : 'faceplatePartsLeft']: Object.fromEntries(faceplate.map((fp) => [fp.part.id, faceplateReportOf(fp)])) });
  const k = useKeyboardStore.getState();
  k.selectPart({ id, side });
  return k;
}

/** `--hold`: what a move of a part in the faceplate is held by in the app: the half's key nodes as the canvas shows them
 * (its own frame, the half's transform the identity) and the keys its parts ride as its engine built them. */
export interface PartMoveHolder {
  nodes: KeyNode[];
  keys: FaceplateKeys;
}

/**
 * `act` with `holder` published as the canvas and the engine publish it (`--hold`), so the move runs through its holder
 * (`heldMoveWrites`, the step holder: the contact stop and the plate's keep-out) as in the app; with none, `act` alone, and the
 * holder passes every step. Published for `act` only. The holder's lines (`readStopLines`) after it, `''` with none.
 */
function heldBy(side: 'left' | 'right', holder: PartMoveHolder | null, act: () => void): string {
  if (!holder) {
    act();
    return '';
  }
  const still: HalfTransform = { position: [0, 0, 0], rotation: [0, 0, 0], deskRotation: [0, 0, 0], scale: [1, 1, 1] };
  publishShownKeyPoses({ leftNodes: side === 'left' ? holder.nodes : [], rightNodes: side === 'right' ? holder.nodes : [], leftTransform: still, rightTransform: still });
  publishFaceplateKeys(side, holder.keys);
  publishStopLines([]);
  try {
    act();
    const lines = readStopLines();
    return lines.length ? `; held: ${lines.map((l) => l.message).join(' ')}` : '; the holder passed it';
  } finally {
    publishShownKeyPoses(null);
    publishFaceplateKeys(side, null);
    publishStopLines([]);
  }
}

/**
 * `--key-nudge` or `--key-turn` with `--hold`: the key moved by the nudge card's call (`translateSelection`,
 * `rotateSelection`) with the half's key nodes published as the canvas shows them (`heldBy`), so the step runs through
 * what holds it in the app. The half's parts in the faceplate (`faceplate`) and the store's list (`parts`) published as
 * their engine publishes them, the key selected with both halves in the edit scope (its twin moves too) and the pivot
 * on Group, the step's frames read from the shown keys as the card reads them. The line names what the store then
 * holds for the key and what held it.
 */
export function heldKeyMoveLine(
  boardId: string, side: 'left' | 'right', parts: readonly PartInstance[], faceplate: readonly FaceplatePart[], move: KeyMove, holder: PartMoveHolder,
): string {
  if (!holder.nodes.some((n) => n.keyId === move.id)) return `key ${move.act}: ${move.id} is not a key of the ${side} half: not moved on it`;
  useKeyboardStore.setState({ parts: [...parts] });
  useGeometryStore.setState({ [side === 'right' ? 'faceplatePartsRight' : 'faceplatePartsLeft']: Object.fromEntries(faceplate.map((fp) => [fp.part.id, faceplateReportOf(fp)])) });
  const k = useKeyboardStore.getState();
  k.setActiveBorderSide('both');
  k.setSelectionPivot('group');
  k.setSelectedKey(move.id);
  const aim = { frame: move.frame, frames: shownSelectionKeyFrames };
  const held = heldBy(side, holder, () => {
    if (move.act === 'nudge') useKeyboardStore.getState().translateSelection(move.by, aim);
    else useKeyboardStore.getState().rotateSelection(move.by.map((d) => (d * Math.PI) / 180) as [number, number, number], shownSelectionGroupPoses, aim);
  });
  return keyMoveLine(boardId, move, held);
}

/**
 * `--nudge` on a part set in the faceplate, as the app does it: the faceplate published and the part selected as
 * `--turn` does, then moved by the store's DOF shift (`translateSelection`, the nudge card's call), through its holder
 * with `--hold` (`heldBy`). The line names the seat the store then holds.
 */
export function nudgedFaceplatePartLine(
  boardId: string, side: 'left' | 'right', parts: readonly PartInstance[], faceplate: readonly FaceplatePart[], nudge: PartNudge, holder: PartMoveHolder | null,
): string {
  const k = faceplatePartSelected(side, parts, faceplate, nudge.id);
  const held = heldBy(side, holder, () => k.translateSelection(nudge.shift, { frame: nudge.frame, frames: () => [] }));
  return `nudge: ${nudge.id} shifted (${nudge.shift.join(', ')}) mm in ${nudge.frame}: the stored seat ${storedSeatOf(boardId, nudge.id)}${held}`;
}

/**
 * `--turn`, as the app does it on a part set in the faceplate: the check's list of parts (`parts`) the store's, `faceplate`
 * (the half's parts in the faceplate as resolved) published as its engine publishes them, the part selected and turned
 * by the store's DOF turn (`rotateSelection`, the nudge card's call), through its holder with `--hold` (`heldBy`). The
 * line names the seat the store then holds.
 */
export function turnedPartLine(
  boardId: string, side: 'left' | 'right', parts: readonly PartInstance[], faceplate: readonly FaceplatePart[], turn: PartTurn, holder: PartMoveHolder | null,
): string {
  const k = faceplatePartSelected(side, parts, faceplate, turn.id);
  const rad = turn.turnDeg.map((d) => (d * Math.PI) / 180);
  const held = heldBy(side, holder, () => k.rotateSelection([rad[0], rad[1], rad[2]], undefined, { frame: turn.frame, frames: () => [] }));
  return `turn: ${turn.id} turned (${turn.turnDeg.join(', ')}) deg in ${turn.frame}: the stored seat ${storedSeatOf(boardId, turn.id)}${held}`;
}

/**
 * `--auto-attach`, as the app does it: `built` (the half's parts as its walls built them, `inputs` the rule's inputs they
 * answer) and `walls` (the bare walls they were seated on) published as the engine publishes them, then the part card's
 * Auto Attach on the part `id` (`autoAttachPart`: the seat found once and written through the store's setter, the
 * toast). The lines: the part as it stood (its seat, its cut, the arms the walls carry), the toast and the seat the store
 * then holds.
 */
export function autoAttachedPartLines(
  side: 'left' | 'right', built: readonly MountToWallReport[], walls: WallsMesh | null, inputs: readonly MountToWallInput[], id: string,
): string[] {
  const report = built.find((r) => r.id === id);
  if (!report) throw new Error(`--auto-attach ${id}: no part of that id on the ${side} half's walls`);
  publishPartMounts(side, built, walls);
  const toast = autoAttachPart({ id, side });
  const boardId = useBoardStore.getState().activeBoardId ?? '';
  return [`auto attach: before, ${mountLine(report, inputs.find((i) => i.id === id))}`, `auto attach: the toast "${toast}"; the stored seat ${storedSeatOf(boardId, id)}`];
}

/** `built` into the geometry store, as an engine publishes a half's parts. */
function publishedOf(side: 'left' | 'right', built: readonly MountToWallReport[]): void {
  useGeometryStore.setState({ [side === 'right' ? 'wallMountsRight' : 'wallMountsLeft']: Object.fromEntries(built.map((r) => [r.id, r])) });
}

/** The rule's inputs for `side`'s half of `board`, one per part of `parts` on the half (`plateCheckPartList`) and on a
 * wall (a part set in the faceplate is the plate's), in the seat order, each with its seat as the app reads it (the
 * project's over the file's record of its id) and the half's `anchor` (`partAnchorNow`; the flat engine's, the half's
 * own frame). A part with no seat box (`seatBoxOf`) has none, as in the app. */
export function plateCheckMounts(
  mf: ManifoldToplevel, board: LykillBoard, side: 'left' | 'right', parts: readonly PartInstance[], readAsset: (urlPath: string) => Uint8Array, engine: LykillPartEngine,
  anchor: AnchorMatrix,
): MountToWallInput[] {
  const hand = partHandOf(board.topology.bodies, side);
  const oneBody = hasOneBody(board.topology.bodies);
  const buffer = (bytes: Uint8Array): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const onHalf = partsInSeatOrder(parts).filter((part) => partOnHalf(part, hand));
  return onHalf.flatMap((part) => {
    const option = partOptionOf(part);
    if (!option || inFaceplate(part)) return [];
    const spec = option.mount;
    const seats = mergedPartSeats(fileSeatOf(board, part.id, engine), engineSeatsOf(useKeyboardStore.getState().partSeatsByBoard, board.id, engine)?.[part.id]);
    const spanned = spannedOnHalf(part.halves, seats, hand, oneBody);
    const seat = seatForHalf(seats, hand, oneBody);
    const named = { id: part.id, kind: part.kind, partName: partNameOf(part, onHalf), fit: fitOfEngine(part.fit, hand, engine) };
    const input = mountInputOf(named, option, spec ? mountAssetFromBytes(mf, buffer(readAsset(spec.glbPath)), spec) : null, seat, hand, partFlagOf(part.cut, hand), spanned, anchor);
    return 'missing' in input ? [] : [input];
  });
}

/**
 * THE PARTS SET IN THE FACEPLATE of `side`'s half (`flatFaceplateOf`, as the flat engine resolves them, on the half's
 * key sockets `keys`): each one's socket at its seat in the frame of the key it rides, the keys' faces at `datumZ`,
 * its asset bytes, and its keep-out box as the app reads it (`keyKeepOutBoxOf`).
 */
export function plateCheckFaceplate(
  mf: ManifoldToplevel, board: LykillBoard, side: 'left' | 'right', parts: readonly PartInstance[], keys: readonly SocketCriticalPoints3D[],
  readAsset: (urlPath: string) => Uint8Array, datumZ: number,
): { parts: FaceplatePart[]; sockets: SocketCriticalPoints3D[]; glbs: Map<string, KeySocketGlb>; boxes: Map<string, KeyKeepOutBox> } {
  const { partSeatsByBoard, switchType, socketVariant, ledOrientation, insertBoreToleranceMm } = useKeyboardStore.getState();
  const project = engineSeatsOf(partSeatsByBoard, board.id, 'flat');
  const resolved = flatFaceplateOf({
    parts, hand: partHandOf(board.topology.bodies, side), oneBody: hasOneBody(board.topology.bodies), keys,
    seatsOf: (id) => mergedPartSeats(fileSeatOf(board, id, 'flat'), project?.[id]),
    insertBoreToleranceMm,
    // Resolved before the half is built: no base yet, so a standing part is named standing on none.
    base: null,
  }, datumZ, { switchType, socketVariant, side, ledOrientation: ledOrientation || 'auto_hand' });
  const found = resolved.parts;
  const buffer = (bytes: Uint8Array): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const glbs = new Map<string, KeySocketGlb>();
  const models = new Map<string, KeyModel>();
  const partBounds = new Map<string, ReturnType<typeof readGlbBounds>>();
  for (const fp of found.filter((p) => !p.bored)) {
    const model = faceplateSocketModelOf(fp.option, fp.hole);
    models.set(fp.part.id, model);
    if (!glbs.has(model.socket.path)) glbs.set(model.socket.path, { ...model.socket, url: model.socket.path, buffer: buffer(readAsset(model.socket.path)) });
    if (!partBounds.has(model.box.partPath)) partBounds.set(model.box.partPath, readGlbBounds(buffer(readAsset(model.box.partPath)), model.box.partPath));
  }
  const boxes = new Map<string, KeyKeepOutBox>();
  const bodies = parseKeySocketBodies(mf, glbs);
  try {
    for (const [id, model] of models) boxes.set(id, keyKeepOutBoxOf(mf, model, keySocketShapeOf(model.socket.path, bodies.get(model.socket.path)!), partBounds));
  } finally {
    for (const body of bodies.values()) body.manifold.delete();
  }
  // The sockets the plate takes: a part left out (`FaceplatePart.leftOut`) and a bored part have none.
  return { parts: found, sockets: resolved.sockets, glbs, boxes };
}

/** The export's parts check (`missingExportParts`, the Production tab's stop on a first export) as the store holds the
 * board: `ok`, or the parts it would name as missing. */
export function exportPartsLine(board: LykillBoard, store: { parts: readonly PartInstance[]; isSplit: boolean }): string {
  const missing = missingExportParts(board, store);
  return `export parts check: ${missing.length === 0 ? 'ok, nothing missing' : `BLOCKED, ${missingPartNames(missing)} missing`}`;
}

/** The part's seat point (the middle of its mount's end face, `seatBoxOf`) in plan as posed, and its distance in x from
 * the half's outer edge (the outermost x of the region inside the walls: its least x on a left half, its greatest on a
 * right one). */
function seatPointReading(report: MountToWallReport, input: MountToWallInput | undefined): string {
  if (!report.seat || !input) return '';
  const at = new Vector3(...input.box.pointMm).applyMatrix4(mountPoseOf(report.seat, input.box, report.datumZ));
  const xs = (report.region?.outline ?? []).map((p) => p[0]);
  const edge = input.hand === 'center' || xs.length === 0 ? null : input.hand === 'right' ? Math.max(...xs) : Math.min(...xs);
  return `; seat point at (${at.x.toFixed(2)}, ${at.y.toFixed(2)})${edge === null ? '' : `, ${Math.abs(at.x - edge).toFixed(2)} mm from the half's outer edge`}`;
}

/** One part's line: the part (its kind, and its place among its kind where two or more stand on the half), its seat,
 * its seat point, whether its cut can be made or the bar's line, its openings as the folder declares them. */
function mountLine(report: MountToWallReport, input: MountToWallInput | undefined): string {
  const s = report.seat;
  const tag = `${report.kind}${report.partName.slice(WALL_PART_KIND_SPECS[report.kind].name.length)}`;
  if (!s) return `${tag}: ${report.label}: NO seat: ${report.failure}`;
  const at = `seat (${s.x.toFixed(2)}, ${s.y.toFixed(2)}), ${s.z.toFixed(2)} mm over the baseplate's top (z ${report.datumZ.toFixed(2)}), yaw ${s.yawDeg.toFixed(1)}, pitch ${(s.pitchDeg ?? 0).toFixed(1)}, roll ${(s.rollDeg ?? 0).toFixed(1)}${seatPointReading(report, input)}`;
  const openings = report.openings.map((o) => `${o.name} ${o.shape} ${o.sizeMm[0].toFixed(1)} x ${o.sizeMm[1].toFixed(1)} at (${o.centreMm[0].toFixed(2)}, ${o.centreMm[1].toFixed(2)})`).join(', ');
  const arms = report.sleeve && input?.arms.length ? `; the walls carry ${report.arms.length} of its ${input.arms.length} arms${report.arms.length ? ` (${report.arms.join(', ')})` : ''}` : '';
  return `${tag}: ${report.label}: ${at}; ${report.canCut ? `the cut can be made, openings ${openings || 'none declared'}` : `NOT set in: ${report.failure ?? report.misfit ?? 'its cut is off'}`}${arms}${report.misfit ? `; note: ${report.misfit}` : ''}`;
}

/** The half's lines, one per part (`inputs` the rule's inputs the reports answer). */
export function plateCheckMountLines(reports: readonly MountToWallReport[], inputs: readonly MountToWallInput[]): string[] {
  if (reports.length === 0) return ['parts on the walls: none'];
  return reports.map((report) => mountLine(report, inputs.find((i) => i.id === report.id)));
}

/**
 * A WELLED half's printed solid: its real solid's `printed` (the bands cut, the arms in, the body of every part the live
 * check said can be cut unioned into its sleeve). Its line: the bodies it comes to (asserted: 1), the bodies unioned in,
 * the genus they add (read), and how much of each band's skin the case holds (`bandHeldOf`). `null` with no part set in.
 * `mirrored`: the build frame is the half's own reflected (a right half).
 */
export function plateCheckWelledPrinted(
  mf: ManifoldToplevel, real: SculptedRealSolid, inputs: readonly MountToWallInput[], reports: readonly MountToWallReport[], mirrored: boolean,
): { ok: boolean; line: string } | null {
  const parts = setInPartsOf(inputs, reports);
  if (parts.length === 0) return null;
  const printed = real.printed();
  const solid = new mf.Manifold(new mf.Mesh({ numProp: 3, vertProperties: printed.mesh.vertProperties, triVerts: printed.mesh.triVerts }));
  const holed = real.holed();
  const caseSolid = new mf.Manifold(new mf.Mesh({ numProp: 3, vertProperties: holed.vertProperties, triVerts: holed.triVerts }));
  try {
    const bodies = solid.decompose();
    const count = bodies.length;
    bodies.forEach((b) => b.delete());
    const held = parts.map((p) => bandHeldOf(mf, caseSolid, p, mirrored)).join(', ');
    return {
      ok: count === 1,
      line: `printed case: ${count === 1 ? 'ok' : 'FAIL'} ${count} bod${count === 1 ? 'y' : 'ies'}, bodies unioned in: ${parts.map((p) => p.name).join(', ')}, genus +${printed.genusAdded - real.genusAdded()}, volume ${solid.getProperties().volume.toFixed(1)} mm3; the band's skin held by the case: ${held}`,
    };
  } finally {
    solid.delete();
    caseSolid.delete();
  }
}

/** THE GAP BETWEEN WALL AND MOUNT, read: the band's skin (the band less its sleeve's bore, its whole depth, posed at
 * the sleeve's stop) against the case without the bodies; what the case does not hold of it is the gap. */
function bandHeldOf(mf: ManifoldToplevel, caseSolid: Manifold, p: SetInPart, mirrored: boolean): string {
  if (!p.sleeve) return `${p.name} no sleeve`;
  const { band, sleeve } = p;
  const depth = band.backZ - band.faceZ;
  const handles: Manifold[] = [];
  const keep = (m: Manifold): Manifold => { handles.push(m); return m; };
  try {
    const skin = keep(keep(mf.Manifold.cube([band.widthMm, band.heightMm, depth], true)).subtract(keep(mf.Manifold.cube([sleeve.boreMm[0], sleeve.boreMm[1], depth + 2], true))));
    const pose = buildFramePoseOf(p.seat, p.box, p.datumZ, mirrored)
      .multiply(new Matrix4().makeTranslation(band.centre[0], band.centre[1], sleeve.stopMm + (band.faceZ + band.backZ) / 2));
    const posed = keep(skin.transform(Array.from(pose.elements) as unknown as Mat4));
    const total = posed.getProperties().volume;
    const held = keep(mf.Manifold.intersection(posed, caseSolid)).getProperties().volume;
    return `${p.name} ${held.toFixed(1)} of ${total.toFixed(1)} mm3 (gap ${(total - held).toFixed(1)} mm3)`;
  } finally {
    handles.forEach((m) => m.delete());
  }
}

/**
 * A FLAT half's two prints, each as the export makes it: the walls (the sidewall, its arms in, and the bolsters joined,
 * then the body of every part of `inputs` the live check said can be cut and its walls sleeved set in, `withPartBodies`)
 * and the plate (`plate`, its build's mesh). One line each: the parts set in with the arms their walls carry, the
 * bodies it comes to (asserted: 1). `pass` is both.
 */
export function plateCheckFlatPrints(
  mf: ManifoldToplevel, plate: BufferGeometry, walls: readonly (BufferGeometry | null | undefined)[], inputs: readonly MountToWallInput[],
  reports: readonly MountToWallReport[],
): { pass: boolean; lines: string[] } {
  const read = (kind: 'walls' | 'plate', pieces: readonly (BufferGeometry | null | undefined)[]): { ok: boolean; line: string } => {
    const solids: Manifold[] = pieces.flatMap((g) => (g && g.getAttribute('position')?.count ? [bufferGeometryToManifold(g, mf)] : []));
    const solid = solids.length === 1 ? solids[0] : mf.Manifold.union(solids);
    const parts = kind === 'walls' ? setInPartsOf(inputs, reports).filter((p) => p.sleeve) : [];
    const set = parts.length ? withPartBodies(mf, solid, parts, false) : null;
    const final = set ?? solid;
    try {
      // The bodies as the export's tripwire reads them (`checkTopology`): a zero-volume sheet holds nothing to print.
      const count = checkTopology(mf, final, 0).components;
      const setIn = parts.map((p) => `${p.name} (in its sleeve, ${reports.find((r) => r.id === p.id)?.arms.length ?? 0} of ${p.arms.length} arms in the walls)`);
      return {
        ok: count === 1,
        line: `printed ${kind}: ${count === 1 ? 'ok' : 'FAIL'} ${count} bod${count === 1 ? 'y' : 'ies'}${kind === 'walls' ? `, set in: ${setIn.join(', ') || 'none'}, genus +${set ? set.genus() - solid.genus() : 0}` : ''}, volume ${final.getProperties().volume.toFixed(1)} mm3`,
      };
    } finally {
      set?.delete();
      if (solids.length !== 1) solid.delete();
      solids.forEach((m) => m.delete());
    }
  };
  const w = read('walls', walls), p = read('plate', [plate]);
  return { pass: w.ok && p.ok, lines: [w.line, p.line] };
}
